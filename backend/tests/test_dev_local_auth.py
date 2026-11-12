"""Security and regression tests for gated local development authentication and repository mode."""
import pytest
from fastapi.testclient import TestClient

from backend.app.core.config import Settings, settings
from backend.app.dependencies.auth import (
    DEV_LOCAL_STUDENT_ID,
    DEV_LOCAL_TOKEN,
    DEV_LOCAL_USER_CLAIMS,
)
from backend.app.dependencies.repositories import (
    get_attempt_repository,
    reset_in_memory_attempt_repository_singleton,
)
from backend.app.repositories.in_memory_attempt_repository import InMemoryAttemptRepository


def test_production_rejects_dev_local_auth_flag():
    """Settings strictly rejects ALLOW_DEV_LOCAL_AUTH=True when ENVIRONMENT is production."""
    with pytest.raises(ValueError) as exc_info:
        Settings(
            ENVIRONMENT="production",
            CORS_ORIGINS=["https://app.thoughttrace.dev"],
            ALLOW_DEV_LOCAL_AUTH=True,
            USE_IN_MEMORY_REPOSITORIES=False,
        )
    assert "ALLOW_DEV_LOCAL_AUTH is strictly prohibited in production mode" in str(exc_info.value)


def test_production_rejects_in_memory_repositories_flag():
    """Settings strictly rejects USE_IN_MEMORY_REPOSITORIES=True when ENVIRONMENT is production."""
    with pytest.raises(ValueError) as exc_info:
        Settings(
            ENVIRONMENT="production",
            CORS_ORIGINS=["https://app.thoughttrace.dev"],
            ALLOW_DEV_LOCAL_AUTH=False,
            USE_IN_MEMORY_REPOSITORIES=True,
        )
    assert "USE_IN_MEMORY_REPOSITORIES is strictly prohibited in production mode" in str(exc_info.value)


def test_dev_token_rejected_when_flag_disabled(client: TestClient, monkeypatch):
    """Dev local token is rejected with 401 when ALLOW_DEV_LOCAL_AUTH is False."""
    monkeypatch.setattr(settings, "ENVIRONMENT", "development")
    monkeypatch.setattr(settings, "ALLOW_DEV_LOCAL_AUTH", False)

    response = client.get(
        "/api/v1/auth/me",
        headers={"Authorization": f"Bearer {DEV_LOCAL_TOKEN}"},
    )
    assert response.status_code == 401
    assert "Development credentials are not permitted in this environment" in response.json()["detail"]


def test_dev_token_rejected_in_test_mode(client: TestClient, monkeypatch):
    """Dev local token is rejected when ENVIRONMENT is test, even if flag is True."""
    monkeypatch.setattr(settings, "ENVIRONMENT", "test")
    monkeypatch.setattr(settings, "ALLOW_DEV_LOCAL_AUTH", True)

    response = client.get(
        "/api/v1/auth/me",
        headers={"Authorization": f"Bearer {DEV_LOCAL_TOKEN}"},
    )
    assert response.status_code == 401
    assert "Development credentials are not permitted in this environment" in response.json()["detail"]


def test_dev_token_accepted_when_explicitly_gated(client: TestClient, monkeypatch):
    """Dev local token is accepted and yields fixed DEV_LOCAL_USER_CLAIMS when both gates pass."""
    monkeypatch.setattr(settings, "ENVIRONMENT", "development")
    monkeypatch.setattr(settings, "ALLOW_DEV_LOCAL_AUTH", True)

    response = client.get(
        "/api/v1/auth/me",
        headers={"Authorization": f"Bearer {DEV_LOCAL_TOKEN}"},
    )
    assert response.status_code == 200
    data = response.json()
    assert data["uid"] == DEV_LOCAL_STUDENT_ID
    assert data["email"] == "dev.student@thoughttrace.local"
    assert data["email_verified"] is True


def test_arbitrary_tokens_never_treated_as_dev_student(client: TestClient, monkeypatch):
    """Arbitrary tokens are not recognized as development student credentials."""
    monkeypatch.setattr(settings, "ENVIRONMENT", "development")
    monkeypatch.setattr(settings, "ALLOW_DEV_LOCAL_AUTH", True)

    # A random fake token must not receive dev credentials
    response = client.get(
        "/api/v1/auth/me",
        headers={"Authorization": "Bearer some-arbitrary-token-12345"},
    )
    assert response.status_code == 401
    assert "Invalid authorization token" in response.json()["detail"]


def test_in_memory_repo_selection_gated(monkeypatch):
    """InMemoryAttemptRepository is returned when flag enabled; SQLite repository returned otherwise."""
    reset_in_memory_attempt_repository_singleton()

    # Disabled by default: returns SqliteAttemptRepository
    monkeypatch.setattr(settings, "ENVIRONMENT", "development")
    monkeypatch.setattr(settings, "USE_IN_MEMORY_REPOSITORIES", False)
    from backend.app.repositories.sqlite_attempt_repository import SqliteAttemptRepository
    default_repo = get_attempt_repository()
    assert isinstance(default_repo, SqliteAttemptRepository)

    # Enabled: returns singleton InMemoryAttemptRepository instance
    monkeypatch.setattr(settings, "USE_IN_MEMORY_REPOSITORIES", True)
    repo1 = get_attempt_repository()
    assert isinstance(repo1, InMemoryAttemptRepository)

    # Consecutive calls return the EXACT same instance (process-lifetime singleton)
    repo2 = get_attempt_repository()
    assert repo1 is repo2

    # Resetting the singleton clears the instance
    reset_in_memory_attempt_repository_singleton()
    repo3 = get_attempt_repository()
    assert isinstance(repo3, InMemoryAttemptRepository)
    assert repo3 is not repo1


def test_dev_local_workflow_end_to_end(client: TestClient, monkeypatch):
    """Full student workflow with dev local auth and in-memory persistence."""
    monkeypatch.setattr(settings, "ENVIRONMENT", "development")
    monkeypatch.setattr(settings, "ALLOW_DEV_LOCAL_AUTH", True)
    monkeypatch.setattr(settings, "USE_IN_MEMORY_REPOSITORIES", True)
    reset_in_memory_attempt_repository_singleton()

    headers = {"Authorization": f"Bearer {DEV_LOCAL_TOKEN}"}

    # 1. Identity probe confirms local student
    auth_resp = client.get("/api/v1/auth/me", headers=headers)
    assert auth_resp.status_code == 200
    assert auth_resp.json()["uid"] == DEV_LOCAL_STUDENT_ID

    # 2. Problem catalog is accessible
    prob_resp = client.get("/api/v1/problems")
    assert prob_resp.status_code == 200
    assert prob_resp.json()["total"] == 100
    problems = prob_resp.json()["items"]
    assert len(problems) == 20
    problem_id = problems[0]["id"]

    # 3. Create attempt session
    create_resp = client.post(
        "/api/v1/attempts",
        json={"problemId": problem_id},
        headers=headers,
    )
    assert create_resp.status_code == 201
    attempt = create_resp.json()
    attempt_id = attempt["id"]
    assert attempt["studentId"] == DEV_LOCAL_STUDENT_ID
    assert attempt["status"] == "in_progress"

    # 4. List attempts confirms in-progress session
    list_resp = client.get("/api/v1/attempts", headers=headers)
    assert list_resp.status_code == 200
    assert list_resp.json()["total"] == 1
    assert list_resp.json()["items"][0]["id"] == attempt_id

    # 5. Complete attempt with reflection
    patch_resp = client.patch(
        f"/api/v1/attempts/{attempt_id}",
        json={
            "status": "completed",
            "outcome": "accepted",
            "elapsedTimeSeconds": 480,
            "activeTimeSeconds": 420,
            "confidenceRating": 4,
            "perceivedDifficultyRating": 3,
            "studentNotes": "Solves cleanly in O(N) using single pass hash map.",
        },
        headers=headers,
    )
    assert patch_resp.status_code == 200
    assert patch_resp.json()["status"] == "completed"
    assert patch_resp.json()["outcome"] == "accepted"

    # 6. BKT knowledge reconstruction includes updated mastery
    bkt_resp = client.get("/api/v1/knowledge/me", headers=headers)
    assert bkt_resp.status_code == 200
    states = bkt_resp.json()["states"]
    assert len(states) == 10
    # The skill for Two Sum (Hash Maps) should now have evidenceCount == 1 and higher mastery
    target_skill = problems[0]["skillMappings"][0]["skillId"]
    matching_state = next(s for s in states if s["skillId"] == target_skill)
    assert matching_state["evidenceCount"] == 1
    assert matching_state["masteryProbability"] > 0.10  # higher than prior

    # 7. Recommendations endpoint generates recommendations based on updated state
    rec_resp = client.get("/api/v1/recommendations", headers=headers)
    assert rec_resp.status_code == 200
    recs = rec_resp.json()["items"]
    assert len(recs) > 0
    assert rec_resp.json()["total"] > 0
