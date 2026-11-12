"""Repository dependency injection providers."""
import logging
from typing import Optional
from fastapi import HTTPException, status

from backend.app.core.config import settings
from backend.app.repositories.base import AttemptRepository, GoalRepository, ProblemRepository, AuthRepository, AssessmentRepository
from backend.app.repositories.problem_repository import CuratedProblemRepository
from backend.app.repositories.in_memory_attempt_repository import InMemoryAttemptRepository
from backend.app.repositories.sqlite_attempt_repository import SqliteAttemptRepository
from backend.app.repositories.in_memory_goal_repository import InMemoryGoalRepository
from backend.app.repositories.sqlite_goal_repository import SqliteGoalRepository
from backend.app.repositories.in_memory_auth_repository import InMemoryAuthRepository
from backend.app.repositories.sqlite_auth_repository import SqliteAuthRepository
from backend.app.repositories.in_memory_assessment_repository import InMemoryAssessmentRepository
from backend.app.repositories.sqlite_assessment_repository import SqliteAssessmentRepository

logger = logging.getLogger(__name__)

# Singleton problem catalog repository using the curated seed data
_curated_problem_repo = CuratedProblemRepository()

# Singleton in-memory attempt repository instance for local development / testing
_in_memory_attempt_repo_singleton: Optional[InMemoryAttemptRepository] = None

# Singleton SQLite attempt repository instance for durable local persistence
_sqlite_attempt_repo_singleton: Optional[SqliteAttemptRepository] = None

# Singleton in-memory goal repository instance for local development / testing
_in_memory_goal_repo_singleton: Optional[InMemoryGoalRepository] = None

# Singleton SQLite goal repository instance for durable local persistence
_sqlite_goal_repo_singleton: Optional[SqliteGoalRepository] = None


def get_problem_repository() -> ProblemRepository:
    """Dependency provider for problem catalog repository."""
    return _curated_problem_repo


def get_sqlite_attempt_repository() -> SqliteAttemptRepository:
    """Dependency provider for singleton SQLite attempt repository."""
    global _sqlite_attempt_repo_singleton
    if _sqlite_attempt_repo_singleton is None:
        try:
            db_path = settings.SQLITE_DB_PATH
            logger.info("Initializing singleton SqliteAttemptRepository (path: %s)", db_path or "default")
            _sqlite_attempt_repo_singleton = SqliteAttemptRepository(db_path=db_path)
        except Exception as err:
            logger.error("Failed to initialize SqliteAttemptRepository: %s", err)
            raise HTTPException(
                status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
                detail="Database persistence service is currently unavailable",
            )
    return _sqlite_attempt_repo_singleton


def get_attempt_repository() -> AttemptRepository:
    """Dependency provider for student attempt persistence repository.

    Resolution:
    1. If USE_IN_MEMORY_REPOSITORIES is True: returns InMemoryAttemptRepository singleton.
    2. Default: returns SqliteAttemptRepository singleton.
    """
    global _in_memory_attempt_repo_singleton

    if settings.USE_IN_MEMORY_REPOSITORIES:
        if _in_memory_attempt_repo_singleton is None:
            logger.info("Initializing singleton InMemoryAttemptRepository for isolated in-memory execution")
            _in_memory_attempt_repo_singleton = InMemoryAttemptRepository()
        return _in_memory_attempt_repo_singleton

    try:
        return get_sqlite_attempt_repository()
    except HTTPException:
        raise
    except Exception as err:
        logger.error("Attempt repository database service unavailable: %s", err)
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Database persistence service is currently unavailable",
        )


def reset_in_memory_attempt_repository_singleton() -> None:
    """Reset the singleton in-memory attempt repository (for test isolation)."""
    global _in_memory_attempt_repo_singleton
    _in_memory_attempt_repo_singleton = None


def reset_sqlite_attempt_repository_singleton() -> None:
    """Reset the singleton SQLite attempt repository (for test isolation)."""
    global _sqlite_attempt_repo_singleton
    if _sqlite_attempt_repo_singleton is not None:
        _sqlite_attempt_repo_singleton.close()
    _sqlite_attempt_repo_singleton = None


def get_sqlite_goal_repository() -> SqliteGoalRepository:
    """Dependency provider for singleton SQLite goal repository."""
    global _sqlite_goal_repo_singleton
    if _sqlite_goal_repo_singleton is None:
        try:
            db_path = settings.SQLITE_DB_PATH
            logger.info("Initializing singleton SqliteGoalRepository (path: %s)", db_path or "default")
            _sqlite_goal_repo_singleton = SqliteGoalRepository(db_path=db_path)
        except Exception as err:
            logger.error("Failed to initialize SqliteGoalRepository: %s", err)
            raise HTTPException(
                status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
                detail="Database persistence service is currently unavailable",
            )
    return _sqlite_goal_repo_singleton


def get_goal_repository() -> GoalRepository:
    """Dependency provider for student preparation goal persistence repository.

    Resolution:
    1. If USE_IN_MEMORY_REPOSITORIES is True: returns InMemoryGoalRepository singleton.
    2. Default: returns SqliteGoalRepository singleton.
    """
    global _in_memory_goal_repo_singleton

    if settings.USE_IN_MEMORY_REPOSITORIES:
        if _in_memory_goal_repo_singleton is None:
            logger.info("Initializing singleton InMemoryGoalRepository for isolated in-memory execution")
            _in_memory_goal_repo_singleton = InMemoryGoalRepository()
        return _in_memory_goal_repo_singleton

    try:
        return get_sqlite_goal_repository()
    except HTTPException:
        raise
    except Exception as err:
        logger.error("Goal repository database service unavailable: %s", err)
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Database persistence service is currently unavailable",
        )


def reset_goal_repository_singletons() -> None:
    """Reset the goal repository singletons (for test isolation)."""
    global _in_memory_goal_repo_singleton, _sqlite_goal_repo_singleton
    _in_memory_goal_repo_singleton = None
    if _sqlite_goal_repo_singleton is not None:
        _sqlite_goal_repo_singleton.close()
# Singleton in-memory auth repository instance for local development / testing
_in_memory_auth_repo_singleton: Optional[InMemoryAuthRepository] = None

# Singleton SQLite auth repository instance for durable local persistence
_sqlite_auth_repo_singleton: Optional[SqliteAuthRepository] = None


def get_sqlite_auth_repository() -> SqliteAuthRepository:
    """Dependency provider for singleton SQLite auth repository."""
    global _sqlite_auth_repo_singleton
    if _sqlite_auth_repo_singleton is None:
        try:
            db_path = settings.SQLITE_DB_PATH
            logger.info("Initializing singleton SqliteAuthRepository (path: %s)", db_path or "default")
            _sqlite_auth_repo_singleton = SqliteAuthRepository(db_path=db_path)
        except Exception as err:
            logger.error("Failed to initialize SqliteAuthRepository: %s", err)
            raise HTTPException(
                status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
                detail="Database persistence service is currently unavailable",
            )
    return _sqlite_auth_repo_singleton


def get_auth_repository() -> AuthRepository:
    """Dependency provider for student user account and session persistence repository.

    Resolution:
    1. If USE_IN_MEMORY_REPOSITORIES is True: returns InMemoryAuthRepository singleton.
    2. Default: returns SqliteAuthRepository singleton.
    """
    global _in_memory_auth_repo_singleton

    if settings.USE_IN_MEMORY_REPOSITORIES:
        if _in_memory_auth_repo_singleton is None:
            logger.info("Initializing singleton InMemoryAuthRepository for isolated in-memory execution")
            _in_memory_auth_repo_singleton = InMemoryAuthRepository()
        return _in_memory_auth_repo_singleton

    try:
        return get_sqlite_auth_repository()
    except HTTPException:
        raise
    except Exception as err:
        logger.error("Auth repository database service unavailable: %s", err)
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Database persistence service is currently unavailable",
        )


def reset_auth_repository_singletons() -> None:
    """Reset the auth repository singletons (for test isolation)."""
    global _in_memory_auth_repo_singleton, _sqlite_auth_repo_singleton
    _in_memory_auth_repo_singleton = None
    if _sqlite_auth_repo_singleton is not None:
        _sqlite_auth_repo_singleton.close()
    _sqlite_auth_repo_singleton = None


# Assessment repository singletons
_in_memory_assessment_repo_singleton: Optional[InMemoryAssessmentRepository] = None
_sqlite_assessment_repo_singleton: Optional[SqliteAssessmentRepository] = None


def get_sqlite_assessment_repository() -> SqliteAssessmentRepository:
    """Dependency provider for singleton SQLite assessment repository."""
    global _sqlite_assessment_repo_singleton
    if _sqlite_assessment_repo_singleton is None:
        try:
            db_path = settings.SQLITE_DB_PATH
            logger.info("Initializing singleton SqliteAssessmentRepository (path: %s)", db_path or "default")
            _sqlite_assessment_repo_singleton = SqliteAssessmentRepository(db_path=db_path)
        except Exception as err:
            logger.error("Failed to initialize SqliteAssessmentRepository: %s", err)
            raise HTTPException(
                status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
                detail="Database persistence service is currently unavailable",
            )
    return _sqlite_assessment_repo_singleton


def get_assessment_repository() -> AssessmentRepository:
    """Dependency provider for student timed assessment persistence repository."""
    global _in_memory_assessment_repo_singleton

    if settings.USE_IN_MEMORY_REPOSITORIES:
        if _in_memory_assessment_repo_singleton is None:
            logger.info("Initializing singleton InMemoryAssessmentRepository for isolated in-memory execution")
            _in_memory_assessment_repo_singleton = InMemoryAssessmentRepository()
        return _in_memory_assessment_repo_singleton

    try:
        return get_sqlite_assessment_repository()
    except HTTPException:
        raise
    except Exception as err:
        logger.error("Assessment repository database service unavailable: %s", err)
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Database persistence service is currently unavailable",
        )


def reset_assessment_repository_singletons() -> None:
    """Reset the assessment repository singletons (for test isolation)."""
    global _in_memory_assessment_repo_singleton, _sqlite_assessment_repo_singleton
    _in_memory_assessment_repo_singleton = None
    if _sqlite_assessment_repo_singleton is not None:
        _sqlite_assessment_repo_singleton.close()
    _sqlite_assessment_repo_singleton = None






