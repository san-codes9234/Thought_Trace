"""Unit tests for backend CORS origin configuration validation."""
import pytest
from pydantic import ValidationError
from backend.app.core.config import Settings


def test_cors_development_allows_localhost_defaults():
    """In development mode, default localhost origins must be accepted."""
    settings = Settings(ENVIRONMENT="development")
    assert not settings.is_production
    assert "http://localhost:5173" in settings.CORS_ORIGINS
    assert "http://127.0.0.1:5173" in settings.CORS_ORIGINS


def test_cors_production_valid_https_origins():
    """In production mode, explicitly approved HTTPS origins must be accepted."""
    valid_origins = ["https://app.thoughttrace.dev", "https://thoughttrace.dev"]
    settings = Settings(
        ENVIRONMENT="production",
        CORS_ORIGINS=valid_origins,
    )
    assert settings.is_production
    assert settings.CORS_ORIGINS == valid_origins


def test_cors_production_rejects_localhost_default():
    """In production mode, unconfigured (default localhost) origins must be rejected."""
    with pytest.raises(ValidationError) as exc_info:
        Settings(ENVIRONMENT="production")
    err_msg = str(exc_info.value)
    assert "Insecure CORS origin" in err_msg or "Localhost CORS origin" in err_msg


def test_cors_production_rejects_explicit_localhost_https():
    """In production mode, explicit localhost HTTPS origins must be rejected."""
    with pytest.raises(ValidationError) as exc_info:
        Settings(
            ENVIRONMENT="production",
            CORS_ORIGINS=["https://localhost:5173"],
        )
    assert "Localhost CORS origin 'https://localhost:5173' is strictly prohibited" in str(exc_info.value)


def test_cors_production_rejects_insecure_http():
    """In production mode, insecure HTTP schemes must be rejected."""
    with pytest.raises(ValidationError) as exc_info:
        Settings(
            ENVIRONMENT="production",
            CORS_ORIGINS=["http://app.thoughttrace.dev"],
        )
    assert "Insecure CORS origin 'http://app.thoughttrace.dev'" in str(exc_info.value)


def test_cors_production_rejects_wildcard():
    """In production mode, wildcard '*' origins must be rejected."""
    with pytest.raises(ValidationError) as exc_info:
        Settings(
            ENVIRONMENT="production",
            CORS_ORIGINS=["*"],
        )
    assert "Wildcard '*' CORS origin is strictly prohibited" in str(exc_info.value)


def test_cors_production_rejects_empty_origins():
    """In production mode, empty CORS_ORIGINS must be rejected."""
    with pytest.raises(ValidationError) as exc_info:
        Settings(
            ENVIRONMENT="production",
            CORS_ORIGINS="",
        )
    assert "CORS_ORIGINS must be explicitly configured" in str(exc_info.value)


def test_cors_production_rejects_malformed_origin():
    """In production mode, malformed origins must be rejected."""
    with pytest.raises(ValidationError) as exc_info:
        Settings(
            ENVIRONMENT="production",
            CORS_ORIGINS=["not-a-valid-url"],
        )
    assert "Invalid CORS origin 'not-a-valid-url'" in str(exc_info.value)
