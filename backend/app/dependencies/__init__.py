"""FastAPI dependency injection utilities."""
from backend.app.dependencies.auth import get_current_user
from backend.app.dependencies.repositories import (
    get_problem_repository,
    get_attempt_repository,
    get_goal_repository,
    get_auth_repository,
    reset_auth_repository_singletons,
)

__all__ = [
    "get_current_user",
    "get_problem_repository",
    "get_attempt_repository",
    "get_goal_repository",
    "get_auth_repository",
    "reset_auth_repository_singletons",
]
