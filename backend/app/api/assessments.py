"""Student timed coding-round assessment simulator endpoints."""
from datetime import datetime, timedelta, timezone
from typing import Dict, List, Optional
import uuid

from fastapi import APIRouter, Depends, HTTPException, Query, status

from backend.app.core.assessment_simulator import (
    calculate_assessment_summary,
    select_assessment_problems,
)
from backend.app.core.bkt import reconstruct_student_knowledge_states
from backend.app.core.rate_limit import rate_limit_authenticated
from backend.app.data.problems import SEED_PROBLEMS, SEED_PROBLEMS_MAP
from backend.app.dependencies.auth import get_current_user
from backend.app.dependencies.repositories import (
    get_assessment_repository,
    get_attempt_repository,
    get_problem_repository,
)
from backend.app.repositories.base import (
    ActiveAssessmentConflictError,
    AssessmentRepository,
    AttemptRepository,
    ProblemRepository,
)
from backend.app.schemas.assessment import (
    AssessmentCreateRequest,
    AssessmentCompleteRequest,
    AssessmentListResponse,
    AssessmentProblemSelection,
    AssessmentProblemSubmission,
    AssessmentResponse,
    AssessmentStatus,
    AssessmentSummary,
)
from backend.app.schemas.attempt import (
    AttemptCreateRequest,
    AttemptStatus,
    AttemptUpdateRequest,
    SubmissionOutcome,
)
from backend.app.schemas.auth import UserClaims
from backend.app.schemas.knowledge import KnowledgeState

assessments_router = APIRouter()


@assessments_router.post(
    "",
    response_model=AssessmentResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Start a New Timed Coding Assessment",
    description="Configures and launches a timed coding-round assessment session for the authenticated student.",
)
async def start_assessment(
    request: AssessmentCreateRequest,
    current_user: UserClaims = Depends(
        rate_limit_authenticated(limit=20, window_seconds=60, scope="assessments:start")
    ),
    assessment_repo: AssessmentRepository = Depends(get_assessment_repository),
    attempt_repo: AttemptRepository = Depends(get_attempt_repository),
    problem_repo: ProblemRepository = Depends(get_problem_repository),
) -> AssessmentResponse:
    """Initialize a timed assessment session."""
    # 1. Check if an active assessment is already in progress
    active_assessment = assessment_repo.get_active_for_student(current_user.uid)
    if active_assessment is not None:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=f"An active assessment session ({active_assessment.id}) is already in progress. Complete or abandon it before starting a new one.",
        )

    # 2. Fetch student's attempt history to avoid recently completed problems
    student_attempts = attempt_repo.get_all_for_student(current_user.uid)
    recent_attempt_ids = {a.problem_id for a in student_attempts if a.status == AttemptStatus.COMPLETED}

    # 3. Reconstruct student knowledge states for adaptive difficulty & topic need matching
    problems_all, _ = problem_repo.get_all(limit=500)
    problems_by_id = {p.id: p for p in problems_all}
    ks_list = reconstruct_student_knowledge_states(current_user.uid, student_attempts, problems_by_id)
    knowledge_states = {k.skill_id: k for k in ks_list}

    # 4. Select assessment problems
    target_count = request.problem_count or 2
    selections = select_assessment_problems(
        problems=problems_all,
        problem_count=target_count,
        difficulty_mix=request.difficulty_mix,
        target_company_id=request.target_company_id,
        target_skill_ids=request.target_skill_ids,
        recent_attempted_problem_ids=recent_attempt_ids,
        knowledge_states=knowledge_states,
    )

    if not selections:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Unable to select valid problems matching the specified difficulty and topic constraints.",
        )

    # 5. Build assessment session
    now = datetime.now(timezone.utc)
    now_iso = now.strftime("%Y-%m-%dT%H:%M:%SZ")
    duration = request.duration_minutes or 60
    expires = now + timedelta(minutes=duration)
    expires_iso = expires.strftime("%Y-%m-%dT%H:%M:%SZ")

    asmt_id = f"asmt_{uuid.uuid4().hex[:12]}"
    title = request.title or f"{duration}-Minute Coding Assessment ({len(selections)} Problems)"

    asmt_obj = AssessmentResponse(
        id=asmt_id,
        studentId=current_user.uid,
        title=title,
        status=AssessmentStatus.IN_PROGRESS,
        preset=request.preset.value if request.preset else None,
        targetCompanyId=request.target_company_id,
        durationMinutes=duration,
        startedAt=now_iso,
        expiresAt=expires_iso,
        completedAt=None,
        problemIds=[s.problem_id for s in selections],
        problemSelections=selections,
        submittedProblemIds=[],
        summary=None,
        createdAt=now_iso,
        updatedAt=now_iso,
    )

    try:
        saved = assessment_repo.create(current_user.uid, asmt_obj)
        return saved
    except ActiveAssessmentConflictError as err:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=f"An active assessment session ({err.active_assessment_id}) is already in progress.",
        )


@assessments_router.get(
    "/active",
    response_model=AssessmentResponse,
    summary="Get Current Active Assessment Session",
)
async def get_active_assessment(
    current_user: UserClaims = Depends(get_current_user),
    assessment_repo: AssessmentRepository = Depends(get_assessment_repository),
) -> AssessmentResponse:
    """Retrieve the student's currently active assessment session, if any."""
    active = assessment_repo.get_active_for_student(current_user.uid)
    if active is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="No active assessment session found for the authenticated student.",
        )
    return active


@assessments_router.get(
    "/{assessment_id}",
    response_model=AssessmentResponse,
    summary="Get Assessment Session by ID",
)
async def get_assessment_by_id(
    assessment_id: str,
    current_user: UserClaims = Depends(get_current_user),
    assessment_repo: AssessmentRepository = Depends(get_assessment_repository),
) -> AssessmentResponse:
    """Retrieve a specific assessment session owned by the authenticated student."""
    asmt = assessment_repo.get_by_id(current_user.uid, assessment_id)
    if asmt is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Assessment session '{assessment_id}' not found.",
        )
    return asmt


@assessments_router.post(
    "/{assessment_id}/submit-problem",
    response_model=AssessmentResponse,
    summary="Submit Attempt Reflection for an Assessment Problem",
)
async def submit_assessment_problem(
    assessment_id: str,
    submission: AssessmentProblemSubmission,
    current_user: UserClaims = Depends(
        rate_limit_authenticated(limit=30, window_seconds=60, scope="assessments:submit")
    ),
    assessment_repo: AssessmentRepository = Depends(get_assessment_repository),
    attempt_repo: AttemptRepository = Depends(get_attempt_repository),
) -> AssessmentResponse:
    """Record an evaluated problem reflection within an active assessment."""
    asmt = assessment_repo.get_by_id(current_user.uid, assessment_id)
    if asmt is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Assessment session '{assessment_id}' not found.",
        )

    if asmt.status != AssessmentStatus.IN_PROGRESS:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Cannot submit problems for assessment with status '{asmt.status.value}'.",
        )

    if submission.problem_id not in asmt.problem_ids:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Problem '{submission.problem_id}' is not part of this assessment session.",
        )

    # Record the completed attempt in the standard AttemptRepository so BKT and readiness update naturally!
    # Normalize assessment profile ID so it is not double-prefixed
    profile_id = asmt.id if asmt.id.startswith("asmt_") else f"asmt_{asmt.id}"

    # Check if an attempt was already recorded for this problem within this assessment session (Idempotency guarantee)
    student_attempts = attempt_repo.get_all_for_student(current_user.uid)
    existing_asmt_attempt = next(
        (
            a for a in student_attempts
            if a.assessment_profile_id in (asmt.id, profile_id)
            and a.problem_id == submission.problem_id
            and a.status == AttemptStatus.COMPLETED
        ),
        None,
    )

    if existing_asmt_attempt:
        # Idempotent update: update existing attempt reflection without creating duplicate attempt records
        attempt_repo.update(
            student_id=current_user.uid,
            attempt_id=existing_asmt_attempt.id,
            update_data=AttemptUpdateRequest(
                status=AttemptStatus.COMPLETED,
                outcome=submission.outcome,
                elapsed_time_seconds=submission.active_time_seconds,
                active_time_seconds=submission.active_time_seconds,
                failed_submissions=submission.failed_submissions,
                confidence_rating=submission.confidence_rating,
                ai_assistance_level=submission.ai_assistance_level,
                student_notes=submission.student_notes,
            ),
        )
    else:
        # Check if there is an active in-progress attempt to avoid lease conflicts
        existing_active = attempt_repo.get_active_for_student(current_user.uid)
        if existing_active:
            # If the active attempt matches this problem AND this assessment session, complete it directly
            if (
                existing_active.problem_id == submission.problem_id
                and existing_active.assessment_profile_id in (asmt.id, profile_id)
            ):
                attempt_repo.update(
                    student_id=current_user.uid,
                    attempt_id=existing_active.id,
                    update_data=AttemptUpdateRequest(
                        status=AttemptStatus.COMPLETED,
                        outcome=submission.outcome,
                        elapsed_time_seconds=submission.active_time_seconds,
                        active_time_seconds=submission.active_time_seconds,
                        failed_submissions=submission.failed_submissions,
                        confidence_rating=submission.confidence_rating,
                        ai_assistance_level=submission.ai_assistance_level,
                        student_notes=submission.student_notes,
                    ),
                )
            else:
                # Abandon unrelated active attempt to record assessment attempt cleanly
                attempt_repo.update(
                    student_id=current_user.uid,
                    attempt_id=existing_active.id,
                    update_data=AttemptUpdateRequest(status=AttemptStatus.ABANDONED),
                )
                created_att = attempt_repo.create(
                    student_id=current_user.uid,
                    create_data=AttemptCreateRequest(
                        problem_id=submission.problem_id,
                        assessment_profile_id=profile_id,
                    ),
                )
                attempt_repo.update(
                    student_id=current_user.uid,
                    attempt_id=created_att.id,
                    update_data=AttemptUpdateRequest(
                        status=AttemptStatus.COMPLETED,
                        outcome=submission.outcome,
                        elapsed_time_seconds=submission.active_time_seconds,
                        active_time_seconds=submission.active_time_seconds,
                        failed_submissions=submission.failed_submissions,
                        confidence_rating=submission.confidence_rating,
                        ai_assistance_level=submission.ai_assistance_level,
                        student_notes=submission.student_notes,
                    ),
                )
        else:
            created_att = attempt_repo.create(
                student_id=current_user.uid,
                create_data=AttemptCreateRequest(
                    problem_id=submission.problem_id,
                    assessment_profile_id=profile_id,
                ),
            )
            attempt_repo.update(
                student_id=current_user.uid,
                attempt_id=created_att.id,
                update_data=AttemptUpdateRequest(
                    status=AttemptStatus.COMPLETED,
                    outcome=submission.outcome,
                    elapsed_time_seconds=submission.active_time_seconds,
                    active_time_seconds=submission.active_time_seconds,
                    failed_submissions=submission.failed_submissions,
                    confidence_rating=submission.confidence_rating,
                    ai_assistance_level=submission.ai_assistance_level,
                    student_notes=submission.student_notes,
                ),
            )

    # Track submitted problem ID
    submitted_ids = list(asmt.submitted_problem_ids)
    if submission.problem_id not in submitted_ids:
        submitted_ids.append(submission.problem_id)

    updated_asmt = asmt.model_copy(
        update={
            "submitted_problem_ids": submitted_ids,
            "updated_at": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
        }
    )
    result = assessment_repo.update(current_user.uid, updated_asmt)
    return result or updated_asmt


@assessments_router.post(
    "/{assessment_id}/complete",
    response_model=AssessmentResponse,
    summary="Complete Assessment and Generate Performance Analytics",
)
async def complete_assessment(
    assessment_id: str,
    payload: Optional[AssessmentCompleteRequest] = None,
    current_user: UserClaims = Depends(
        rate_limit_authenticated(limit=20, window_seconds=60, scope="assessments:complete")
    ),
    assessment_repo: AssessmentRepository = Depends(get_assessment_repository),
    attempt_repo: AttemptRepository = Depends(get_attempt_repository),
) -> AssessmentResponse:
    """Finalize the assessment session, compute objective summary metrics, and release active lock."""
    asmt = assessment_repo.get_by_id(current_user.uid, assessment_id)
    if asmt is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Assessment session '{assessment_id}' not found.",
        )

    if asmt.status == AssessmentStatus.COMPLETED and asmt.summary is not None:
        return asmt

    if asmt.status == AssessmentStatus.ABANDONED:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Cannot complete an abandoned assessment session.",
        )

    now_iso = datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")

    # Map problem submissions from student's attempt history matching this assessment
    student_attempts = attempt_repo.get_all_for_student(current_user.uid)
    assessment_profile_tag = asmt.id if asmt.id.startswith("asmt_") else f"asmt_{asmt.id}"
    relevant_attempts = [
        a for a in student_attempts
        if a.assessment_profile_id in (asmt.id, assessment_profile_tag, f"asmt_{asmt.id}")
        and a.status == AttemptStatus.COMPLETED
    ]

    submissions_map: Dict[str, AssessmentProblemSubmission] = {}
    for att in relevant_attempts:
        submissions_map[att.problem_id] = AssessmentProblemSubmission(
            problemId=att.problem_id,
            outcome=att.outcome,
            activeTimeSeconds=att.active_time_seconds or att.elapsed_time_seconds,
            confidenceRating=att.confidence_rating or 3,
            aiAssistanceLevel=att.ai_assistance_level,
            failedSubmissions=att.failed_submissions or 0,
            studentNotes=att.student_notes,
        )

    if payload and payload.submissions_override:
        for sub in payload.submissions_override:
            submissions_map[sub.problem_id] = sub

    # Calculate objective summary
    summary = calculate_assessment_summary(
        problem_selections=asmt.problem_selections,
        submissions=submissions_map,
        duration_minutes=asmt.duration_minutes,
        started_at_iso=asmt.started_at,
        completed_at_iso=now_iso,
    )

    submitted_ids = list(submissions_map.keys())

    completed_asmt = asmt.model_copy(
        update={
            "status": AssessmentStatus.COMPLETED,
            "completed_at": now_iso,
            "submitted_problem_ids": submitted_ids,
            "summary": summary,
            "updated_at": now_iso,
        }
    )
    result = assessment_repo.update(current_user.uid, completed_asmt)
    return result or completed_asmt


@assessments_router.post(
    "/{assessment_id}/abandon",
    response_model=AssessmentResponse,
    summary="Abandon Active Assessment Session",
)
async def abandon_assessment(
    assessment_id: str,
    current_user: UserClaims = Depends(get_current_user),
    assessment_repo: AssessmentRepository = Depends(get_assessment_repository),
) -> AssessmentResponse:
    """Abandon an in-progress assessment session."""
    asmt = assessment_repo.get_by_id(current_user.uid, assessment_id)
    if asmt is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Assessment session '{assessment_id}' not found.",
        )

    if asmt.status == AssessmentStatus.COMPLETED:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Cannot abandon an already completed assessment session.",
        )

    if asmt.status == AssessmentStatus.ABANDONED:
        return asmt

    now_iso = datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
    abandoned_asmt = asmt.model_copy(
        update={
            "status": AssessmentStatus.ABANDONED,
            "completed_at": now_iso,
            "updated_at": now_iso,
        }
    )
    result = assessment_repo.update(current_user.uid, abandoned_asmt)
    return result or abandoned_asmt


@assessments_router.get(
    "",
    response_model=AssessmentListResponse,
    summary="List Student Assessment History",
)
async def list_assessments(
    limit: int = Query(20, ge=1, le=50),
    offset: int = Query(0, ge=0),
    current_user: UserClaims = Depends(get_current_user),
    assessment_repo: AssessmentRepository = Depends(get_assessment_repository),
) -> AssessmentListResponse:
    """Retrieve paginated assessment sessions for the authenticated student."""
    items, total = assessment_repo.list_by_student(
        student_id=current_user.uid,
        limit=limit,
        offset=offset,
    )
    return AssessmentListResponse(
        items=items,
        total=total,
        offset=offset,
        limit=limit,
    )

