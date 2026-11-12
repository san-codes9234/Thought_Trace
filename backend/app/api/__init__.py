"""Thought Trace API router package."""
from fastapi import APIRouter
from backend.app.api.health import health_router
from backend.app.api.auth import auth_router
from backend.app.api.problems import problems_router
from backend.app.api.attempts import attempts_router
from backend.app.api.knowledge import knowledge_router
from backend.app.api.recommendations import recommendations_router
from backend.app.api.goals import goals_router
from backend.app.api.companies import companies_router
from backend.app.api.assessments import assessments_router

api_v1_router = APIRouter()
api_v1_router.include_router(health_router, tags=["Health"])
api_v1_router.include_router(auth_router, prefix="/auth", tags=["Authentication"])
api_v1_router.include_router(problems_router, prefix="/problems", tags=["Problems"])
api_v1_router.include_router(attempts_router, prefix="/attempts", tags=["Attempts"])
api_v1_router.include_router(knowledge_router, prefix="/knowledge", tags=["Knowledge"])
api_v1_router.include_router(recommendations_router, prefix="/recommendations", tags=["Recommendations"])
api_v1_router.include_router(goals_router, prefix="/goals", tags=["Goals"])
api_v1_router.include_router(companies_router, prefix="/companies", tags=["Companies"])
api_v1_router.include_router(assessments_router, prefix="/assessments", tags=["Assessments"])

__all__ = [
    "api_v1_router",
    "health_router",
    "auth_router",
    "problems_router",
    "attempts_router",
    "knowledge_router",
    "recommendations_router",
    "goals_router",
    "companies_router",
    "assessments_router",
]

