"""Curated problem catalog endpoints."""
from typing import Optional
from fastapi import APIRouter, Depends, HTTPException, Query, status

from backend.app.dependencies.repositories import get_problem_repository
from backend.app.repositories.base import ProblemRepository
from backend.app.schemas.problem import (
    ProblemDifficulty,
    ProblemListResponse,
    ProblemResponse,
    ProblemStatus,
)

problems_router = APIRouter()


@problems_router.get(
    "",
    response_model=ProblemListResponse,
    summary="Retrieve Curated Problem Catalog",
    description="Retrieve paginated curated algorithmic problems with optional difficulty and skill filtering.",
)
async def list_problems(
    difficulty: Optional[ProblemDifficulty] = Query(
        None, description="Filter by difficulty level"
    ),
    skill_id: Optional[str] = Query(
        None, alias="skillId", description="Filter by mapped skill ID (e.g., skill_two_pointers)"
    ),
    problem_status: Optional[ProblemStatus] = Query(
        None, alias="status", description="Filter by problem lifecycle status (default: active)"
    ),
    limit: int = Query(20, ge=1, le=50, description="Items per page (max 50)"),
    offset: int = Query(0, ge=0, description="Offset for pagination"),
    repo: ProblemRepository = Depends(get_problem_repository),
) -> ProblemListResponse:
    """List problems matching optional query criteria."""
    items, total = repo.get_all(
        difficulty=difficulty,
        skill_id=skill_id,
        status=problem_status,
        limit=limit,
        offset=offset,
    )
    return ProblemListResponse(
        items=items,
        total=total,
        limit=limit,
        offset=offset,
    )


@problems_router.get(
    "/{problem_id}",
    response_model=ProblemResponse,
    summary="Retrieve Problem Details",
    description="Retrieve full metadata, normalized difficulty, and skill mappings for an individual problem.",
)
async def get_problem(
    problem_id: str,
    repo: ProblemRepository = Depends(get_problem_repository),
) -> ProblemResponse:
    """Retrieve an individual problem by its stable identifier."""
    problem = repo.get_by_id(problem_id)
    if problem is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Problem '{problem_id}' not found",
        )
    return problem
