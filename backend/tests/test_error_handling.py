"""Tests for global error masking, RFC 7807 validation, and CORS middleware."""
from fastapi.testclient import TestClient
from backend.app.main import app


def test_validation_error_format_rfc7807(client: TestClient):
    """Ensure schema validation errors return RFC 7807 formatted error payload."""

    @app.get("/test-validation-simulation")
    async def validation_simulation(count: int):
        return {"count": count}

    response = client.get("/test-validation-simulation?count=invalid_non_integer")
    assert response.status_code == 422
    data = response.json()

    assert data["type"] == "https://thoughttrace.dev/errors/validation-error"
    assert data["title"] == "Unprocessable Entity"
    assert data["status"] == 422
    assert "detail" in data
    assert isinstance(data["errors"], list)
    assert len(data["errors"]) > 0
    assert "count" in data["errors"][0]["field"]


def test_cors_preflight_headers(client: TestClient):
    """Confirm CORS headers return allowed origin for configured origin."""
    response = client.options(
        "/api/v1/health",
        headers={
            "Origin": "http://localhost:5173",
            "Access-Control-Request-Method": "GET",
        },
    )
    assert response.status_code == 200
    assert response.headers.get("access-control-allow-origin") == "http://localhost:5173"


def test_unhandled_exception_masks_internal_traceback():
    """Confirm unexpected server exceptions return 500 without leaking stack traces or internal filenames."""

    @app.get("/test-internal-crash-simulation")
    async def crash_simulation():
        raise ZeroDivisionError("Simulated secret database failure: /private/secret/path/db.key")

    with TestClient(app, raise_server_exceptions=False) as safe_client:
        response = safe_client.get("/test-internal-crash-simulation")
        assert response.status_code == 500
        data = response.json()

        assert data["status"] == 500
        assert data["title"] == "Internal Server Error"
        assert data["detail"] == "An unexpected server error occurred."
        assert "Simulated secret" not in response.text
        assert "ZeroDivisionError" not in response.text
        assert "Traceback" not in response.text
        assert "/private/secret/path" not in response.text
