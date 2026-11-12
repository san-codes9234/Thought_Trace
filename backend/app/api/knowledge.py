"""Authenticated student knowledge state management endpoints.

Provides on-demand Bayesian Knowledge Tracing (BKT) reconstruction across
all supported algorithmic skills based on authenticated student attempt evidence.
"""
import logging
from typing import Dict, List
from fastapi import APIRouter, Depends, HTTPException, status

from backend.app.core.bkt import (
    DEFAULT_REGISTRY,
    reconstruct_student_knowledge_states,
)
from backend.app.data.skills import SUPPORTED_SKILL_IDS
from backend.app.core.rate_limit import rate_limit_authenticated
from backend.app.dependencies.repositories import (
    get_attempt_repository,
    get_problem_repository,
)
from backend.app.repositories.base import AttemptRepository, ProblemRepository
from backend.app.schemas.attempt import AttemptResponse
from backend.app.schemas.auth import UserClaims
from backend.app.schemas.knowledge import KnowledgeStateListResponse
from backend.app.schemas.problem import ProblemResponse

logger = logging.getLogger(__name__)

knowledge_router = APIRouter()


def fetch_all_student_attempts(
    attempt_repo: AttemptRepository,
    student_id: str,
    page_size: int = 100,
) -> List[AttemptResponse]:
    """Retrieve all historical attempts for the student across all repository pages.

    Guarantees that knowledge state reconstruction does not silently truncate
    history to the default page size (e.g. 20 items).
    """
    all_attempts: List[AttemptResponse] = []
    offset = 0
    while True:
        page_items, total_count = attempt_repo.list_by_student(
            student_id=student_id,
            limit=page_size,
            offset=offset,
        )
        all_attempts.extend(page_items)
        if len(all_attempts) >= total_count or not page_items:
            break
        offset += len(page_items)
    return all_attempts


@knowledge_router.get(
    "/me",
    response_model=KnowledgeStateListResponse,
    summary="Retrieve Authenticated Student Knowledge States",
    description=(
        "On-demand computation of Bayesian Knowledge Tracing (BKT) latent cognitive mastery beliefs "
        "across all supported skills based on the authenticated student's historical attempt evidence."
    ),
)
async def get_my_knowledge_states(
    current_user: UserClaims = Depends(
        rate_limit_authenticated(limit=30, window_seconds=60, scope="knowledge:me")
    ),
    attempt_repo: AttemptRepository = Depends(get_attempt_repository),
    problem_repo: ProblemRepository = Depends(get_problem_repository),
) -> KnowledgeStateListResponse:
    """Compute and return BKT knowledge states for the authenticated student.

    Identity is derived strictly from verified token claims (current_user.uid).
    No student UID is accepted in query parameters or request body.
    """
    student_id = current_user.uid

    # 1. Retrieve complete attempt history with pagination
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

    # 2. Build problem metadata lookup for attempted problems
    problem_ids = {a.problem_id for a in all_attempts}
    problems_by_id: Dict[str, ProblemResponse] = {}
    for p_id in problem_ids:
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

    # 3. Compute knowledge states on-demand using pure BKT calculation engine
    states = reconstruct_student_knowledge_states(
        student_id=student_id,
        attempts=all_attempts,
        problems_by_id=problems_by_id,
        supported_skill_ids=SUPPORTED_SKILL_IDS,
        registry=DEFAULT_REGISTRY,
    )

    return KnowledgeStateListResponse(
        studentId=student_id,
        states=states,
    )
