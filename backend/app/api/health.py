"""Health and readiness check endpoints."""
import logging
from typing import Dict
from fastapi import APIRouter, Response, status
from backend.app.core.config import settings
from backend.app.schemas.health import HealthStatus, ReadinessStatus

logger = logging.getLogger(__name__)
health_router = APIRouter()


def check_sqlite_status() -> Dict[str, str]:
    """Inspect readiness of SQLite database persistence."""
    try:
        from backend.app.dependencies.repositories import get_sqlite_attempt_repository
        repo = get_sqlite_attempt_repository()
        with repo._get_connection() as conn:
            conn.execute("SELECT 1").fetchone()
        return {"database": "ready"}
    except Exception as err:
        logger.error("SQLite readiness check failed: %s", err)
        return {"database": "unavailable"}


@health_router.get(
    "/health",
    response_model=HealthStatus,
    summary="Service Liveness Check",
    description="Confirms that the FastAPI process is running and responsive. Does not check downstream dependencies.",
)
async def check_liveness() -> HealthStatus:
    """Return 200 OK liveness status without exposing private paths or secrets."""
    return HealthStatus(
        status="healthy",
        environment=settings.ENVIRONMENT,
        version="1.0.0",
    )


@health_router.get(
    "/ready",
    response_model=ReadinessStatus,
    summary="Service Readiness Check",
    description="Accurately reports the operational readiness of persistence dependencies (SQLite).",
)
async def check_readiness(response: Response) -> ReadinessStatus:
    """Inspect dependent services. Returns 503 if SQLite database is unavailable."""
    dep_status = check_sqlite_status()
    all_ready = all(val == "ready" for val in dep_status.values())

    if not all_ready:
        response.status_code = status.HTTP_503_SERVICE_UNAVAILABLE
        overall_status = "not_ready"
    else:
        overall_status = "ready"

    return ReadinessStatus(
        status=overall_status,
        environment=settings.ENVIRONMENT,
        dependencies=dep_status,
    )
