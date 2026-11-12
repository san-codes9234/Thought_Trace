"""Health and readiness response schemas."""
from typing import Dict
from pydantic import BaseModel, Field


class HealthStatus(BaseModel):
    """Liveness probe status. Confirms application runtime is responsive."""
    status: str = Field(..., description="Operational status: healthy, degraded, or unhealthy")
    environment: str = Field(..., description="Application environment mode")
    version: str = Field(default="1.0.0", description="API version")


class ReadinessStatus(BaseModel):
    """Readiness probe status. Accurately reports readiness of underlying service dependencies."""
    status: str = Field(..., description="Readiness status: ready or not_ready")
    environment: str = Field(..., description="Application environment mode")
    dependencies: Dict[str, str] = Field(
        ..., description="Dependency status mapping (e.g. database: ready)"
    )
