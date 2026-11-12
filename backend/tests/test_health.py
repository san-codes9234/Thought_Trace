"""Tests for health and readiness probes."""
from unittest.mock import patch
from fastapi.testclient import TestClient


def test_liveness_endpoint_root(client: TestClient):
    """Confirm root /health endpoint is operational and returns 200 OK."""
    response = client.get("/health")
    assert response.status_code == 200
    data = response.json()
    assert data["status"] == "healthy"
    assert data["environment"] == "test"
    assert "version" in data


def test_liveness_endpoint_v1(client: TestClient):
    """Confirm versioned /api/v1/health endpoint is operational and returns 200 OK."""
    response = client.get("/api/v1/health")
    assert response.status_code == 200
    data = response.json()
    assert data["status"] == "healthy"
    assert data["environment"] == "test"


def test_health_does_not_leak_secrets(client: TestClient):
    """Confirm health endpoint does not leak private configuration or file paths."""
    response = client.get("/health")
    assert response.status_code == 200
    text_payload = response.text.lower()

    # Verify no sensitive keywords or secrets are leaked
    forbidden_tokens = [
        "secret",
        "private_key",
        "service_account",
        "password",
        "token",
        "credentials",
        "c:\\",
        "/users/",
        "/home/",
    ]
    for token in forbidden_tokens:
        assert token not in text_payload, f"Sensitive token '{token}' detected in health response!"


def test_readiness_endpoint_unconfigured(client: TestClient):
    """Readiness endpoint returns 503 when SQLite persistence is unavailable."""
    with patch(
        "backend.app.api.health.check_sqlite_status",
        return_value={"database": "unavailable"},
    ):
        response = client.get("/ready")
        assert response.status_code == 503
        data = response.json()
        assert data["status"] == "not_ready"
        assert data["dependencies"]["database"] == "unavailable"


def test_readiness_endpoint_ready(client: TestClient):
    """Readiness endpoint returns 200 when SQLite persistence is ready."""
    with patch(
        "backend.app.api.health.check_sqlite_status",
        return_value={"database": "ready"},
    ):
        response = client.get("/api/v1/ready")
        assert response.status_code == 200
        data = response.json()
        assert data["status"] == "ready"
        assert data["dependencies"]["database"] == "ready"
