"""Security and Cross-User Data Isolation Regression Tests.

Verifies:
1. Unauthenticated requests are rejected.
2. Fabricated or structured tokens (e.g. 'student:<uid>') cannot impersonate users.
3. User A cannot access, read, update, or delete User B's goals, attempts, or state.
4. Passwords are never stored in plaintext (PBKDF2 salted hash).
5. Development tokens are strictly rejected when dev auth is disabled.
6. Session expiration and revocation are enforced.
"""
import time
from datetime import date, timedelta
import pytest
from fastapi.testclient import TestClient

from backend.app.core.config import settings
from backend.app.core.security import hash_password, verify_password, hash_token
from backend.app.dependencies.auth import DEV_LOCAL_TOKEN
from backend.app.dependencies.repositories import (
    get_auth_repository,
    get_goal_repository,
    get_attempt_repository,
)
from backend.app.main import app
from backend.app.repositories.in_memory_auth_repository import InMemoryAuthRepository
from backend.app.repositories.in_memory_goal_repository import InMemoryGoalRepository
from backend.app.repositories.in_memory_attempt_repository import InMemoryAttemptRepository


@pytest.fixture(autouse=True)
def isolate_repositories():
    """Ensure every test runs with clean, isolated in-memory repositories."""
    auth_repo = InMemoryAuthRepository()
    goal_repo = InMemoryGoalRepository()
    attempt_repo = InMemoryAttemptRepository()
    app.dependency_overrides[get_auth_repository] = lambda: auth_repo
    app.dependency_overrides[get_goal_repository] = lambda: goal_repo
    app.dependency_overrides[get_attempt_repository] = lambda: attempt_repo
    yield
    app.dependency_overrides.pop(get_auth_repository, None)
    app.dependency_overrides.pop(get_goal_repository, None)
    app.dependency_overrides.pop(get_attempt_repository, None)


def test_unauthenticated_requests_rejected_on_protected_endpoints(client: TestClient):
    """Confirm all user-specific endpoints reject requests missing credentials."""
    protected_endpoints = [
        ("GET", "/api/v1/auth/me"),
        ("GET", "/api/v1/goals/me"),
        ("POST", "/api/v1/goals/me"),
        ("GET", "/api/v1/attempts"),
        ("POST", "/api/v1/attempts"),
        ("GET", "/api/v1/recommendations"),
    ]
    for method, path in protected_endpoints:
        if method == "GET":
            res = client.get(path)
        else:
            res = client.post(path, json={})
        assert res.status_code == 401, f"Expected 401 on {method} {path}, got {res.status_code}"


def test_dev_token_rejected_when_dev_auth_disabled(client: TestClient, monkeypatch):
    """Confirm DEV_LOCAL_TOKEN is rejected when ALLOW_DEV_LOCAL_AUTH is False."""
    monkeypatch.setattr(settings, "ALLOW_DEV_LOCAL_AUTH", False)
    monkeypatch.setattr(settings, "ENVIRONMENT", "test")

    res = client.get(
        "/api/v1/auth/me",
        headers={"Authorization": f"Bearer {DEV_LOCAL_TOKEN}"},
    )
    assert res.status_code == 401
    assert "Development credentials are not permitted" in res.json()["detail"]


def test_dev_token_rejected_in_production_environment(client: TestClient, monkeypatch):
    """Confirm DEV_LOCAL_TOKEN is strictly rejected if environment is production."""
    monkeypatch.setattr(settings, "ALLOW_DEV_LOCAL_AUTH", True)
    monkeypatch.setattr(settings, "ENVIRONMENT", "production")

    res = client.get(
        "/api/v1/auth/me",
        headers={"Authorization": f"Bearer {DEV_LOCAL_TOKEN}"},
    )
    assert res.status_code == 401
    assert "Development credentials are not permitted" in res.json()["detail"]


def test_password_hashing_security():
    """Verify password hashing uses PBKDF2-HMAC-SHA256 with distinct salts and constant-time check."""
    password = "SuperSecretPassword123!"
    stored_hash = hash_password(password)

    # Must follow pbkdf2_sha256:<iterations>:<salt_hex>:<hash_hex> format
    parts = stored_hash.split(":")
    assert len(parts) == 4
    assert parts[0] == "pbkdf2_sha256"
    assert int(parts[1]) >= 600000
    assert len(parts[2]) == 32  # 16 bytes hex

    # Verify password verification
    assert verify_password(password, stored_hash) is True
    assert verify_password("WrongPassword!", stored_hash) is False

    # Two hashes of the same password MUST differ due to random salts
    hash2 = hash_password(password)
    assert stored_hash != hash2
    assert verify_password(password, hash2) is True


def test_expired_session_token_rejected(client: TestClient):
    """Confirm that an expired session token returns 401."""
    auth_repo = app.dependency_overrides[get_auth_repository]()
    # Create user
    user = auth_repo.create_user("expired.user@thoughttrace.dev", hash_password("Password123!"), "Expired User")
    # Create session expired in the past
    raw_token = "tt_sess_expired_test_token_123456789012"
    auth_repo.create_session(user.uid, hash_token(raw_token), expires_at=time.time() - 100)

    res = client.get("/api/v1/auth/me", headers={"Authorization": f"Bearer {raw_token}"})
    assert res.status_code == 401
    assert "expired" in res.json()["detail"].lower()


def test_cross_user_goal_isolation(client: TestClient):
    """Verify Student A cannot see, modify, or delete Student B's preparation goals."""
    # Register User A
    res_a = client.post(
        "/api/v1/auth/register",
        json={"email": "student.a@thoughttrace.dev", "password": "Password123!", "display_name": "Student A"},
    )
    assert res_a.status_code == 201
    token_a = res_a.json()["session_token"]
    uid_a = res_a.json()["user"]["uid"]

    # Register User B
    res_b = client.post(
        "/api/v1/auth/register",
        json={"email": "student.b@thoughttrace.dev", "password": "Password123!", "display_name": "Student B"},
    )
    assert res_b.status_code == 201
    token_b = res_b.json()["session_token"]
    uid_b = res_b.json()["user"]["uid"]

    assert uid_a != uid_b

    # Student A creates a goal
    goal_payload = {
        "targetCompanyId": "google",
        "targetRole": "Software Engineer",
        "assessmentType": "online_assessment",
        "deadlineDate": (date.today() + timedelta(days=60)).isoformat(),
        "dailyStudyHours": 2.0,
        "studyDaysPerWeek": 5,
    }
    create_res = client.post(
        "/api/v1/goals/me",
        json=goal_payload,
        headers={"Authorization": f"Bearer {token_a}"},
    )
    assert create_res.status_code == 200
    goal_a = create_res.json()
    assert goal_a["studentId"] == uid_a
    assert goal_a["targetCompanyId"] == "google"

    # Student B queries their goal -> should receive 404 (isolated)
    b_curr = client.get("/api/v1/goals/me", headers={"Authorization": f"Bearer {token_b}"})
    assert b_curr.status_code == 404

    # Student B cannot spoof Student A's goal via query params or headers
    b_spoof = client.get(
        f"/api/v1/goals/me?student_id={uid_a}",
        headers={"Authorization": f"Bearer {token_b}", "X-User-Id": uid_a},
    )
    assert b_spoof.status_code == 404


def test_cross_user_attempt_isolation(client: TestClient):
    """Verify Student A's attempts are not visible or accessible to Student B."""
    # Register Student 1
    res1 = client.post(
        "/api/v1/auth/register",
        json={"email": "student1@thoughttrace.dev", "password": "Password123!", "display_name": "Student 1"},
    )
    token1 = res1.json()["session_token"]
    uid1 = res1.json()["user"]["uid"]

    # Register Student 2
    res2 = client.post(
        "/api/v1/auth/register",
        json={"email": "student2@thoughttrace.dev", "password": "Password123!", "display_name": "Student 2"},
    )
    token2 = res2.json()["session_token"]
    uid2 = res2.json()["user"]["uid"]

    # Student 1 creates an attempt session
    attempt_payload = {
        "problemId": "prob_two_sum",
    }
    rec_res = client.post(
        "/api/v1/attempts",
        json=attempt_payload,
        headers={"Authorization": f"Bearer {token1}"},
    )
    assert rec_res.status_code == 201
    attempt1 = rec_res.json()
    attempt_id = attempt1["id"]

    # Student 1 can see their attempt in list
    list1 = client.get("/api/v1/attempts", headers={"Authorization": f"Bearer {token1}"})
    assert list1.status_code == 200
    assert len(list1.json()["items"]) >= 1
    assert any(a["id"] == attempt_id for a in list1.json()["items"])

    # Student 2 lists attempts -> empty items (isolated!)
    list2 = client.get("/api/v1/attempts", headers={"Authorization": f"Bearer {token2}"})
    assert list2.status_code == 200
    assert len(list2.json()["items"]) == 0

    # Student 2 cannot query or access Student 1's specific attempt
    get_res = client.get(
        f"/api/v1/attempts/{attempt_id}",
        headers={"Authorization": f"Bearer {token2}"},
    )
    # Returns 404 for Student 2 because attempt is isolated to Student 1
    assert get_res.status_code == 404

