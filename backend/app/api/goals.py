"""Authenticated student preparation goal and plan management endpoints.

Provides endpoints to create, retrieve, and update student preparation goals,
and generate deterministic, explainable preparation roadmaps aligned with target
company assessment formats and available study hours.
"""
import logging
from fastapi import APIRouter, Depends, HTTPException, status

from backend.app.api.knowledge import fetch_all_student_attempts
from backend.app.core.bkt import (
    DEFAULT_REGISTRY,
    reconstruct_student_knowledge_states,
)
from backend.app.core.planner import generate_preparation_plan
from backend.app.core.rate_limit import rate_limit_authenticated
from backend.app.dependencies.repositories import (
    get_attempt_repository,
    get_goal_repository,
    get_problem_repository,
)
from backend.app.repositories.base import (
    AttemptRepository,
    GoalRepository,
    ProblemRepository,
)
from backend.app.schemas.attempt import AttemptStatus, SubmissionOutcome
from backend.app.schemas.auth import UserClaims
from backend.app.schemas.goal import (
    StudentPreparationGoalCreate,
    StudentPreparationGoalResponse,
    StudentPreparationPlanResponse,
)

logger = logging.getLogger(__name__)

goals_router = APIRouter()


@goals_router.get(
    "/me",
    response_model=StudentPreparationGoalResponse,
    summary="Retrieve Authenticated Student Preparation Goal",
    description="Fetch the active placement preparation goal for the authenticated student.",
)
async def get_my_goal(
    current_user: UserClaims = Depends(
        rate_limit_authenticated(limit=60, window_seconds=60, scope="goals:get")
    ),
    goal_repo: GoalRepository = Depends(get_goal_repository),
) -> StudentPreparationGoalResponse:
    """Retrieve active goal. Authoritative identity is derived strictly from current_user.uid."""
    student_id = current_user.uid
    try:
        goal = goal_repo.get_for_student(student_id)
    except Exception as err:
        logger.error("Failed to retrieve preparation goal for student %s: %s", student_id, err)
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Database persistence service is currently unavailable",
        )

    if goal is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="No active preparation goal found for student.",
        )

    return goal


@goals_router.post(
    "/me",
    response_model=StudentPreparationGoalResponse,
    status_code=status.HTTP_200_OK,
    summary="Create or Update Student Preparation Goal",
    description=(
        "Set or update target company, target role, deadline date, and study availability "
        "for the authenticated student. Automatically updates any existing active goal."
    ),
)
async def create_or_update_my_goal(
    goal_data: StudentPreparationGoalCreate,
    current_user: UserClaims = Depends(
        rate_limit_authenticated(limit=30, window_seconds=60, scope="goals:create")
    ),
    goal_repo: GoalRepository = Depends(get_goal_repository),
) -> StudentPreparationGoalResponse:
    """Create or update preparation goal. Authoritative identity is derived strictly from current_user.uid."""
    student_id = current_user.uid
    try:
        saved_goal = goal_repo.create_or_update_for_student(
            student_id=student_id,
            goal_data=goal_data,
        )
        return saved_goal
    except Exception as err:
        logger.error("Failed to save preparation goal for student %s: %s", student_id, err)
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Database persistence service is currently unavailable",
        )


@goals_router.get(
    "/me/plan",
    response_model=StudentPreparationPlanResponse,
    summary="Generate Preparation Roadmap and Daily Agenda",
    description=(
        "Synthesize current preparation goal, target company assessment profile, "
        "BKT knowledge mastery states, attempt behavioral signals, and curated problem catalog "
        "into a phased, deterministic multi-week preparation roadmap."
    ),
)
async def get_my_preparation_plan(
    current_user: UserClaims = Depends(
        rate_limit_authenticated(limit=30, window_seconds=60, scope="goals:plan")
    ),
    goal_repo: GoalRepository = Depends(get_goal_repository),
    attempt_repo: AttemptRepository = Depends(get_attempt_repository),
    problem_repo: ProblemRepository = Depends(get_problem_repository),
) -> StudentPreparationPlanResponse:
    """Generate adaptive preparation plan for authenticated student."""
    student_id = current_user.uid

    # 1. Retrieve active goal
    try:
        goal = goal_repo.get_for_student(student_id)
    except Exception as err:
        logger.error("Failed to retrieve preparation goal for plan generation: %s", err)
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Database persistence service is currently unavailable",
        )

    if goal is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Cannot generate plan: no active preparation goal found. Please create a preparation goal first.",
        )

    # 2. Retrieve student attempt evidence
    try:
        all_attempts = fetch_all_student_attempts(
            attempt_repo=attempt_repo,
            student_id=student_id,
        )
    except Exception as err:
        logger.error("Failed to retrieve attempt history for plan generation: %s", err)
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Database persistence service is currently unavailable",
        )

    # 3. Retrieve problem catalog items
    try:
        problems_list, _ = problem_repo.get_all(limit=500)
        problems_map = {p.id: p for p in problems_list}
    except Exception as err:
        logger.error("Failed to fetch problem catalog for plan: %s", err)
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Database persistence service is currently unavailable",
        )

    # 4. Reconstruct BKT cognitive knowledge states from eligible completed attempts
    evaluable_outcomes = {
        SubmissionOutcome.ACCEPTED,
        SubmissionOutcome.WRONG_ANSWER,
        SubmissionOutcome.TIME_LIMIT_EXCEEDED,
        SubmissionOutcome.MEMORY_LIMIT_EXCEEDED,
        SubmissionOutcome.RUNTIME_ERROR,
    }
    eligible_attempts = [
        a for a in all_attempts
        if a.status == AttemptStatus.COMPLETED and a.outcome in evaluable_outcomes
    ]

    try:
        knowledge_states_list = reconstruct_student_knowledge_states(
            student_id=student_id,
            attempts=eligible_attempts,
            problems_by_id=problems_map,
            registry=DEFAULT_REGISTRY,
        )
        knowledge_states_map = {ks.skill_id: ks for ks in knowledge_states_list}
    except Exception as err:
        logger.error("Failed to reconstruct knowledge states for plan: %s", err)
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Failed to reconstruct cognitive knowledge states",
        )

    # 5. Generate plan via pure deterministic planner
    try:
        plan = generate_preparation_plan(
            goal=goal,
            student_id=student_id,
            knowledge_states=knowledge_states_map,
            attempts=all_attempts,
            problems_by_id=problems_map,
        )
        return plan
    except Exception as err:
        logger.error("Plan generation calculation failed for student %s: %s", student_id, err)
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Failed to generate preparation plan",
        )
