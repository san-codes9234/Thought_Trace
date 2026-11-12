"""Authenticated student recommendation management endpoints.

Provides on-demand, deterministic, explainable problem practice recommendations
derived from the student's Bayesian Knowledge Tracing (BKT) cognitive mastery states
and expert-curated problem catalog metadata.
"""
import logging
from typing import Optional
from fastapi import APIRouter, Depends, HTTPException, Query, status

from backend.app.api.knowledge import fetch_all_student_attempts
from backend.app.core.bkt import (
    DEFAULT_REGISTRY,
    reconstruct_student_knowledge_states,
)
from backend.app.core.recommendation import (
    DEFAULT_CONFIG,
    generate_recommendations,
)
from backend.app.data.skills import SUPPORTED_SKILL_IDS, SUPPORTED_SKILLS_MAP
from backend.app.core.rate_limit import rate_limit_authenticated
from backend.app.dependencies.repositories import (
    get_attempt_repository,
    get_problem_repository,
)
from backend.app.repositories.base import AttemptRepository, ProblemRepository
from backend.app.schemas.attempt import AttemptStatus, SubmissionOutcome
from backend.app.schemas.auth import UserClaims
from backend.app.schemas.problem import ProblemResponse, ProblemStatus
from backend.app.schemas.recommendation import (
    RecommendationListResponse,
)

logger = logging.getLogger(__name__)

recommendations_router = APIRouter()


@recommendations_router.get(
    "",
    response_model=RecommendationListResponse,
    summary="Retrieve Personalized Recommendations",
    description=(
        "On-demand generation of explainable, pedagogical coding practice recommendations "
        "tailored to the authenticated student's current Bayesian Knowledge Tracing (BKT) "
        "mastery state and prerequisite graph invariants."
    ),
)
async def get_my_recommendations(
    limit: Optional[int] = Query(
        default=None,
        ge=1,
        le=20,
        description="Maximum number of recommendations to return (1-20, default: 5).",
    ),
    current_user: UserClaims = Depends(
        rate_limit_authenticated(limit=30, window_seconds=60, scope="recommendations:get")
    ),
    attempt_repo: AttemptRepository = Depends(get_attempt_repository),
    problem_repo: ProblemRepository = Depends(get_problem_repository),
) -> RecommendationListResponse:
    """Generate and return ranked practice recommendations for the authenticated student.

    Guarantees:
    - Identity is derived strictly from verified token claims (current_user.uid).
    - No client-supplied student UID, mastery beliefs, or attempt history are accepted.
    - Read-only: no attempts or persisted knowledge states are mutated.
    """
    student_id = current_user.uid

    # 1. Retrieve complete attempt history with pagination (prevents silent truncation)
    try:
        all_attempts = fetch_all_student_attempts(
            attempt_repo=attempt_repo,
            student_id=student_id,
        )
    except HTTPException:
        raise
    except Exception as err:
        logger.error("Failed to retrieve attempts for student %s: %s", student_id, err)
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Database persistence service is currently unavailable",
        )

    # 2. Retrieve active problem catalog for recommendation candidate selection
    try:
        active_problems, _ = problem_repo.get_all(
            status=ProblemStatus.ACTIVE,
            limit=500,
            offset=0,
        )
    except HTTPException:
        raise
    except Exception as err:
        logger.error("Failed to retrieve problem catalog: %s", err)
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Problem catalog service is currently unavailable",
        )

    # 3. Build problem lookup for attempted problems (needed for BKT skill mapping resolution)
    problem_ids = {a.problem_id for a in all_attempts}
    problems_by_id: Dict[str, ProblemResponse] = {
        p.id: p for p in active_problems if p.id in problem_ids
    }
    missing_ids = problem_ids - set(problems_by_id.keys())
    for p_id in missing_ids:
        try:
            problem = problem_repo.get_by_id(p_id)
            if problem is not None:
                problems_by_id[p_id] = problem
        except HTTPException:
            raise
        except Exception as err:
            logger.error("Failed to retrieve problem metadata for %s: %s", p_id, err)
            raise HTTPException(
                status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
                detail="Problem catalog service is currently unavailable",
            )

    # 4. Reconstruct student knowledge states using pure BKT calculation engine
    try:
        knowledge_states = reconstruct_student_knowledge_states(
            student_id=student_id,
            attempts=all_attempts,
            problems_by_id=problems_by_id,
            supported_skill_ids=SUPPORTED_SKILL_IDS,
            registry=DEFAULT_REGISTRY,
        )
    except Exception as err:
        logger.error("Failed to reconstruct knowledge states for %s: %s", student_id, err)
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Failed to reconstruct student knowledge states",
        )

    # 5. Extract completed problem IDs to prioritize uncompleted problems
    completed_problem_ids: Set[str] = {
        a.problem_id
        for a in all_attempts
        if a.status == AttemptStatus.COMPLETED or a.outcome == SubmissionOutcome.ACCEPTED
    }

    # 6. Generate explainable, deterministic recommendations
    try:
        recommendations = generate_recommendations(
            student_id=student_id,
            knowledge_states=knowledge_states,
            problems=active_problems,
            skills_map=SUPPORTED_SKILLS_MAP,
            completed_problem_ids=completed_problem_ids,
            config=DEFAULT_CONFIG,
            assessment_profile_id="prof_diagnostic_baseline_core",
            limit=limit,
            attempts=all_attempts,
        )
    except Exception as err:
        logger.error("Failed to generate recommendations for %s: %s", student_id, err)
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Failed to generate recommendations",
        )

    return RecommendationListResponse(
        items=recommendations,
        total=len(recommendations),
    )
