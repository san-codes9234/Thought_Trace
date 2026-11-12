"""Tests for student authentication dependency and /api/v1/auth/me endpoint."""
import pytest
from fastapi.testclient import TestClient
from backend.app.dependencies.auth import DEV_LOCAL_STUDENT_ID, DEV_LOCAL_TOKEN
from backend.app.dependencies.repositories import get_auth_repository
from backend.app.main import app
from backend.app.repositories.in_memory_auth_repository import InMemoryAuthRepository


@pytest.fixture(autouse=True)
def in_memory_auth_repo():
    """Isolated in-memory auth repository fixture for test_auth.py."""
    repo = InMemoryAuthRepository()
    app.dependency_overrides[get_auth_repository] = lambda: repo
    yield repo
    app.dependency_overrides.pop(get_auth_repository, None)


def test_auth_me_rejects_missing_header(client: TestClient):
    """Confirm 401 Unauthorized when Authorization header is absent."""
    response = client.get("/api/v1/auth/me")
    assert response.status_code == 401
    assert "Missing Authorization header" in response.json()["detail"]
    assert response.headers.get("www-authenticate") == "Bearer"


def test_auth_me_rejects_non_bearer_scheme(client: TestClient):
    """Confirm 401 Unauthorized when header scheme is not Bearer."""
    response = client.get(
        "/api/v1/auth/me",
        headers={"Authorization": "Basic dXNlcjpwYXNz"},
    )
    assert response.status_code == 401
    assert "Malformed Authorization header" in response.json()["detail"]


def test_auth_me_rejects_empty_token(client: TestClient):
    """Confirm 401 Unauthorized when Bearer token is empty."""
    response = client.get(
        "/api/v1/auth/me",
        headers={"Authorization": "Bearer   "},
    )
    assert response.status_code == 401
    assert "Authorization token is empty" in response.json()["detail"]


def test_auth_me_rejects_invalid_token(client: TestClient):
    """Confirm 401 Unauthorized when token format or value is invalid."""
    response = client.get(
        "/api/v1/auth/me",
        headers={"Authorization": "Bearer corrupt_mock_token"},
    )
    assert response.status_code == 401
    assert "Invalid authorization token" in response.json()["detail"]


def test_auth_me_rejects_empty_student_uid_token(client: TestClient):
    """Confirm 401 Unauthorized when student token has an empty or invalid UID."""
    response = client.get(
        "/api/v1/auth/me",
        headers={"Authorization": "Bearer student:"},
    )
    assert response.status_code == 401
    assert "Invalid authorization token" in response.json()["detail"]


def test_auth_me_accepts_valid_mock_token(client: TestClient):
    """Confirm 200 OK and authoritative user claims when valid token is provided."""
    response = client.get(
        "/api/v1/auth/me",
        headers={"Authorization": "Bearer valid_mock_token"},
    )
    assert response.status_code == 200
    claims = response.json()
    assert claims["uid"] == "usr_verified_student_123"
    assert claims["email"] == "student@thoughttrace.dev"
    assert claims["email_verified"] is True
    assert claims["auth_time"] == 1791740000


def test_auth_me_rejects_structured_student_token(client: TestClient):
    """Confirm 401 Unauthorized: arbitrary client-structured student tokens are strictly rejected."""
    student_uid = "usr_custom_student_789"
    response = client.get(
        "/api/v1/auth/me",
        headers={"Authorization": f"Bearer student:{student_uid}"},
    )
    assert response.status_code == 401
    assert "Invalid authorization token" in response.json()["detail"]


def test_auth_me_rejects_student_token_prefix(client: TestClient):
    """Confirm 401 Unauthorized: student-token:<uid> prefix is also rejected without a valid session."""
    response = client.get(
        "/api/v1/auth/me",
        headers={"Authorization": "Bearer student-token:usr_victim_123"},
    )
    assert response.status_code == 401
    assert "Invalid authorization token" in response.json()["detail"]


def test_untrusted_uid_cannot_override_verified_identity(client: TestClient):
    """Ensure client cannot spoof another student identity via query params or unverified inputs."""
    response = client.get(
        "/api/v1/auth/me?uid=spoofed_victim_id&studentId=another_victim",
        headers={
            "Authorization": "Bearer valid_mock_token",
            "X-User-Id": "spoofed_header_id",
        },
    )
    assert response.status_code == 200
    claims = response.json()

    # The verified UID MUST strictly match the authenticated token identity
    assert claims["uid"] == "usr_verified_student_123"
    assert claims["uid"] != "spoofed_victim_id"
    assert claims["uid"] != "another_victim"
    assert claims["uid"] != "spoofed_header_id"


def test_auth_register_login_logout_flow(client: TestClient):
    """Verify complete registration, login, authenticated /me, and logout lifecycle."""
    # 1. Register a new user
    reg_payload = {
        "email": "alice.test@thoughttrace.dev",
        "password": "CorrectPassword123!",
        "display_name": "Alice Test",
    }
    reg_res = client.post("/api/v1/auth/register", json=reg_payload)
    assert reg_res.status_code == 201
    reg_data = reg_res.json()
    assert reg_data["user"]["email"] == "alice.test@thoughttrace.dev"
    assert reg_data["user"]["display_name"] == "Alice Test"
    assert reg_data["session_token"].startswith("tt_sess_")
    token = reg_data["session_token"]

    # 2. Access /me using the issued session token
    me_res = client.get("/api/v1/auth/me", headers={"Authorization": f"Bearer {token}"})
    assert me_res.status_code == 200
    me_data = me_res.json()
    assert me_data["uid"] == reg_data["user"]["uid"]
    assert me_data["email"] == "alice.test@thoughttrace.dev"

    # 3. Duplicate registration is rejected
    dup_res = client.post("/api/v1/auth/register", json=reg_payload)
    assert dup_res.status_code == 409
    assert "already exists" in dup_res.json()["detail"].lower()

    # 4. Login with correct password
    login_res = client.post(
        "/api/v1/auth/login",
        json={"email": "alice.test@thoughttrace.dev", "password": "CorrectPassword123!"},
    )
    assert login_res.status_code == 200
    new_token = login_res.json()["session_token"]
    assert new_token.startswith("tt_sess_")

    # 5. Login with incorrect password fails
    bad_login = client.post(
        "/api/v1/auth/login",
        json={"email": "alice.test@thoughttrace.dev", "password": "WrongPassword!"},
    )
    assert bad_login.status_code == 401
    assert "Invalid email or password" in bad_login.json()["detail"]

    # 6. Logout revokes the session
    logout_res = client.post("/api/v1/auth/logout", headers={"Authorization": f"Bearer {new_token}"})
    assert logout_res.status_code == 200
    assert logout_res.json()["status"] == "logged_out"

    # 7. Revoked token can no longer access /me
    me_after_logout = client.get("/api/v1/auth/me", headers={"Authorization": f"Bearer {new_token}"})
    assert me_after_logout.status_code == 401
    assert "revoked" in me_after_logout.json()["detail"].lower()
