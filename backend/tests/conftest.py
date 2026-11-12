"""Pytest fixtures for backend tests."""
import pytest
from fastapi.testclient import TestClient

from backend.app.main import app
from backend.app.core.config import settings
from backend.app.dependencies.repositories import (
    reset_in_memory_attempt_repository_singleton,
    reset_auth_repository_singletons,
)


@pytest.fixture
def client() -> TestClient:
    """Synchronous FastAPI TestClient fixture."""
    with TestClient(app) as test_client:
        yield test_client


@pytest.fixture(autouse=True)
def reset_settings_and_overrides(monkeypatch):
    """Ensure test settings environment is isolated and dependency overrides are reset."""
    monkeypatch.setenv("ALLOW_DEV_LOCAL_AUTH", "false")
    monkeypatch.setattr(settings, "ENVIRONMENT", "test")
    monkeypatch.setattr(settings, "ALLOW_DEV_LOCAL_AUTH", False)
    monkeypatch.setattr(settings, "USE_IN_MEMORY_REPOSITORIES", False)
    reset_in_memory_attempt_repository_singleton()
    reset_auth_repository_singletons()
    app.dependency_overrides.clear()
    yield
    reset_in_memory_attempt_repository_singleton()
    reset_auth_repository_singletons()
    app.dependency_overrides.clear()
