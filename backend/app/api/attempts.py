"""Student coding attempt management endpoints."""
from typing import Optional
from fastapi import APIRouter, Depends, HTTPException, Query, status

from backend.app.core.rate_limit import rate_limit_authenticated
from backend.app.dependencies.auth import get_current_user
from backend.app.dependencies.repositories import (
    get_attempt_repository,
    get_problem_repository,
)
from backend.app.repositories.base import (
    ActiveAttemptConflictError,
    AttemptRepository,
    ProblemRepository,
)
from backend.app.schemas.auth import UserClaims
from backend.app.schemas.attempt import (
    AttemptCreateRequest,
    AttemptListResponse,
    AttemptResponse,
    AttemptStatus,
    AttemptUpdateRequest,
    SubmissionOutcome,
)
from backend.app.schemas.problem import ProblemStatus

attempts_router = APIRouter()


@attempts_router.post(
    "",
    response_model=AttemptResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Create or Start Coding Attempt Session",
    description="Initialize an in-progress attempt session for the authenticated student against an active problem.",
)
async def create_attempt(
    create_data: AttemptCreateRequest,
    current_user: UserClaims = Depends(
        rate_limit_authenticated(limit=30, window_seconds=60, scope="attempts:create")
    ),
    problem_repo: ProblemRepository = Depends(get_problem_repository),
    attempt_repo: AttemptRepository = Depends(get_attempt_repository),
) -> AttemptResponse:
    """Create a new attempt session. Authoritative identity is derived strictly from current_user.uid."""
    # Verify that the problem exists and is active
    problem = problem_repo.get_by_id(create_data.problem_id)
    if problem is None or problem.status != ProblemStatus.ACTIVE:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Active problem '{create_data.problem_id}' not found",
        )

    # Enforce one active attempt rule: verify caller does not already have an in-progress attempt
    existing_active = attempt_repo.get_active_for_student(current_user.uid)
    if existing_active is not None:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=f"An active attempt ({existing_active.id}) is already in progress. Complete or abandon it before starting a new one.",
        )

    # Repository assigns server-side ID, timestamps, verifies student UID ownership,
    # and enforces single-active constraint atomically where supported.
    try:
        attempt = attempt_repo.create(
            student_id=current_user.uid,
            create_data=create_data,
            enforce_single_active=True,
        )
    except ActiveAttemptConflictError as err:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=f"An active attempt ({err.active_attempt_id}) is already in progress. Complete or abandon it before starting a new one.",
        )
    return attempt


@attempts_router.patch(
    "/{attempt_id}",
    response_model=AttemptResponse,
    summary="Update or Complete Coding Attempt",
    description=(
        "Update attempt timings, self-reported metrics, or submit final completion evidence. "
        "Enforces ownership: students can update only their own attempts."
    ),
)
async def update_attempt(
    attempt_id: str,
    update_data: AttemptUpdateRequest,
    current_user: UserClaims = Depends(
        rate_limit_authenticated(limit=60, window_seconds=60, scope="attempts:update")
    ),
    attempt_repo: AttemptRepository = Depends(get_attempt_repository),
) -> AttemptResponse:
    """Update attempt session progress and validate lifecycle state transitions."""
    # Fetch existing attempt enforcing tenant isolation (returns None if not owned by caller)
    existing = attempt_repo.get_by_id(
        student_id=current_user.uid,
        attempt_id=attempt_id,
    )
    if existing is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Attempt '{attempt_id}' not found",
        )

    target_status = update_data.status if update_data.status is not None else existing.status
    target_outcome = update_data.outcome if update_data.outcome is not None else existing.outcome

    # Lifecycle validation for already completed attempts
    if existing.status == AttemptStatus.COMPLETED:
        if update_data.status in (AttemptStatus.IN_PROGRESS, AttemptStatus.ABANDONED):
            raise HTTPException(
                status_code=getattr(status, "HTTP_422_UNPROCESSABLE_CONTENT", 422),
                detail="Cannot transition an already completed attempt back to in_progress or abandoned",
            )
        if update_data.outcome == SubmissionOutcome.UNVERIFIED:
            raise HTTPException(
                status_code=getattr(status, "HTTP_422_UNPROCESSABLE_CONTENT", 422),
                detail="Cannot set unverified outcome on an already completed attempt",
            )

    # Invariant: Transition to or remaining in completed requires an explicit evaluated outcome (not unverified)
    if target_status == AttemptStatus.COMPLETED:
        if target_outcome is None or target_outcome == SubmissionOutcome.UNVERIFIED:
            raise HTTPException(
                status_code=getattr(status, "HTTP_422_UNPROCESSABLE_CONTENT", 422),
                detail="Transitioning attempt to 'completed' requires an explicit evaluated outcome (cannot be unverified)",
            )

    # Invariant: IN_PROGRESS attempts cannot declare terminal evaluated outcomes
    if target_status == AttemptStatus.IN_PROGRESS:
        if target_outcome not in (None, SubmissionOutcome.UNVERIFIED):
            raise HTTPException(
                status_code=getattr(status, "HTTP_422_UNPROCESSABLE_CONTENT", 422),
                detail="In-progress attempts cannot declare final evaluated outcomes",
            )

    # Cross-field timing check between incoming updates and existing record
    new_elapsed = (
        update_data.elapsed_time_seconds
        if update_data.elapsed_time_seconds is not None
        else existing.elapsed_time_seconds
    )
    new_active = (
        update_data.active_time_seconds
        if update_data.active_time_seconds is not None
        else existing.active_time_seconds
    )
    if new_active is not None and new_active > new_elapsed:
        raise HTTPException(
            status_code=getattr(status, "HTTP_422_UNPROCESSABLE_CONTENT", 422),
            detail=f"activeTimeSeconds ({new_active}) cannot exceed elapsedTimeSeconds ({new_elapsed})",
        )

    try:
        updated = attempt_repo.update(
            student_id=current_user.uid,
            attempt_id=attempt_id,
            update_data=update_data,
        )
    except ValueError as err:
        raise HTTPException(
            status_code=getattr(status, "HTTP_422_UNPROCESSABLE_CONTENT", 422),
            detail=str(err),
        )

    if updated is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Attempt '{attempt_id}' not found",
        )

    return updated


@attempts_router.get(
    "",
    response_model=AttemptListResponse,
    summary="Retrieve Student Attempt History",
    description="List attempt history strictly scoped to the authenticated student.",
)
async def list_attempts(
    problem_id: Optional[str] = Query(
        None, alias="problemId", description="Filter by problem ID"
    ),
    attempt_status: Optional[AttemptStatus] = Query(
        None, alias="status", description="Filter by attempt lifecycle status"
    ),
    limit: int = Query(20, ge=1, le=100, description="Items per page (max 100)"),
    offset: int = Query(0, ge=0, description="Offset for pagination"),
    current_user: UserClaims = Depends(get_current_user),
    attempt_repo: AttemptRepository = Depends(get_attempt_repository),
) -> AttemptListResponse:
    """List attempt history strictly restricted to current_user.uid."""
    items, total = attempt_repo.list_by_student(
        student_id=current_user.uid,
        problem_id=problem_id,
        status=attempt_status,
        limit=limit,
        offset=offset,
    )
    return AttemptListResponse(
        items=items,
        total=total,
        limit=limit,
        offset=offset,
    )


@attempts_router.get(
    "/{attempt_id}",
    response_model=AttemptResponse,
    summary="Retrieve Single Attempt",
    description="Retrieve attempt details by ID. Scoped strictly to the authenticated student.",
)
async def get_attempt(
    attempt_id: str,
    current_user: UserClaims = Depends(get_current_user),
    attempt_repo: AttemptRepository = Depends(get_attempt_repository),
) -> AttemptResponse:
    """Retrieve an attempt by ID, enforcing tenant ownership."""
    attempt = attempt_repo.get_by_id(
        student_id=current_user.uid,
        attempt_id=attempt_id,
    )
    if attempt is None:
        # Cross-tenant denial returns 404 without disclosing whether the attempt exists
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Attempt '{attempt_id}' not found",
        )
    return attempt
