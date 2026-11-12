"""Route-level integration tests for student coding attempt endpoints."""
import concurrent.futures
from unittest.mock import patch
import pytest
from fastapi.testclient import TestClient

from backend.app.dependencies.auth import get_current_user
from backend.app.dependencies.repositories import get_attempt_repository
from backend.app.main import app
from backend.app.repositories.in_memory_attempt_repository import InMemoryAttemptRepository
from backend.app.schemas.auth import UserClaims


@pytest.fixture
def in_memory_repo():
    """Isolated in-memory attempt repository fixture for route tests."""
    repo = InMemoryAttemptRepository()
    app.dependency_overrides[get_attempt_repository] = lambda: repo
    yield repo
    app.dependency_overrides.pop(get_attempt_repository, None)


@pytest.fixture
def auth_student_a():
    """Mock authentication fixture for Student Alpha."""
    claims = UserClaims(
        uid="usr_student_alpha",
        email="alpha@thoughttrace.dev",
        email_verified=True,
    )
    app.dependency_overrides[get_current_user] = lambda: claims
    yield claims
    app.dependency_overrides.pop(get_current_user, None)


@pytest.fixture
def auth_student_b():
    """Mock authentication fixture for Student Beta."""
    claims = UserClaims(
        uid="usr_student_beta",
        email="beta@thoughttrace.dev",
        email_verified=True,
    )
    app.dependency_overrides[get_current_user] = lambda: claims
    yield claims
    app.dependency_overrides.pop(get_current_user, None)


# ==============================================================================
# 1. Unauthenticated Request Rejection Tests
# ==============================================================================

def test_attempt_routes_reject_unauthenticated_requests(client: TestClient):
    """Ensure all attempt endpoints require valid Bearer token."""
    app.dependency_overrides.pop(get_current_user, None)

    assert client.post("/api/v1/attempts", json={"problemId": "prob_two_sum"}).status_code == 401
    assert client.patch("/api/v1/attempts/att_123", json={"elapsedTimeSeconds": 100}).status_code == 401
    assert client.get("/api/v1/attempts").status_code == 401
    assert client.get("/api/v1/attempts/att_123").status_code == 401


# ==============================================================================
# 2. Attempt Creation & Identity Assignment Tests
# ==============================================================================

def test_create_attempt_success_and_identity_injection(
    client: TestClient, in_memory_repo, auth_student_a
):
    """Verify authenticated attempt creation assigns verified UID and server metadata."""
    payload = {"problemId": "prob_two_sum"}
    response = client.post("/api/v1/attempts", json=payload)

    assert response.status_code == 201
    data = response.json()

    assert data["id"].startswith("att_")
    # Verified token UID must be authoritatively assigned
    assert data["studentId"] == "usr_student_alpha"
    assert data["problemId"] == "prob_two_sum"
    assert data["status"] == "in_progress"
    assert data["outcome"] == "unverified"
    assert data["elapsedTimeSeconds"] == 0
    assert data["activeTimeSeconds"] is None
    assert data["failedSubmissions"] is None
    assert data["completedAt"] is None
    assert len(data["events"]) == 1
    assert data["events"][0]["eventType"] == "started"


def test_create_attempt_nonexistent_problem_returns_404(
    client: TestClient, in_memory_repo, auth_student_a
):
    """Verify attempt creation rejected with 404 if problem does not exist in catalog."""
    response = client.post("/api/v1/attempts", json={"problemId": "prob_nonexistent"})
    assert response.status_code == 404
    assert "not found" in response.json()["detail"].lower()


def test_create_attempt_rejects_client_supplied_identity(
    client: TestClient, in_memory_repo, auth_student_a
):
    """Verify attempt creation rejects client attempts to supply studentId or ID."""
    spoof_payload = {
        "problemId": "prob_two_sum",
        "studentId": "victim_uid",
    }
    response = client.post("/api/v1/attempts", json=spoof_payload)
    assert response.status_code == 422
    data = response.json()
    assert data["type"] == "https://thoughttrace.dev/errors/validation-error"
    assert any("studentId" in err.get("field", "") for err in data.get("errors", []))


# ==============================================================================
# 3. Attempt Update & Domain Invariant Tests
# ==============================================================================

def test_update_attempt_to_completed_lifecycle(
    client: TestClient, in_memory_repo, auth_student_a
):
    """Verify updating attempt to completed sets completion metadata and preserves evidence."""
    create_res = client.post("/api/v1/attempts", json={"problemId": "prob_two_sum"})
    attempt_id = create_res.json()["id"]

    update_payload = {
        "status": "completed",
        "outcome": "accepted",
        "elapsedTimeSeconds": 720,
        "activeTimeSeconds": 600,
        "failedSubmissions": 0,  # Explicitly 0: passed on first submission
        "confidenceRating": 4,
        "perceivedDifficultyRating": 2,
        "aiAssistanceLevel": "conceptual_hint",
        "aiAssistanceNotes": "Checked map complement.",
        "studentNotes": "Single pass complement technique.",
    }
    response = client.patch(f"/api/v1/attempts/{attempt_id}", json=update_payload)
    assert response.status_code == 200
    data = response.json()

    assert data["status"] == "completed"
    assert data["outcome"] == "accepted"
    assert data["elapsedTimeSeconds"] == 720
    assert data["activeTimeSeconds"] == 600
    assert data["failedSubmissions"] == 0
    assert data["confidenceRating"] == 4
    assert data["perceivedDifficultyRating"] == 2
    assert data["aiAssistanceLevel"] == "conceptual_hint"
    assert data["completedAt"] is not None
    assert len(data["events"]) == 2
    assert data["events"][-1]["eventType"] == "completed"


def test_update_attempt_timing_invariants_rejected(
    client: TestClient, in_memory_repo, auth_student_a
):
    """Verify activeTimeSeconds > elapsedTimeSeconds returns 422."""
    create_res = client.post("/api/v1/attempts", json={"problemId": "prob_two_sum"})
    attempt_id = create_res.json()["id"]

    bad_payload = {
        "elapsedTimeSeconds": 300,
        "activeTimeSeconds": 500,  # Invalid: active > elapsed
    }
    response = client.patch(f"/api/v1/attempts/{attempt_id}", json=bad_payload)
    assert response.status_code == 422
    assert "cannot exceed elapsedTimeSeconds" in str(response.json())


def test_update_completed_attempt_lifecycle_restrictions(
    client: TestClient, in_memory_repo, auth_student_a
):
    """Verify already completed attempt cannot be reverted to in_progress or unverified."""
    create_res = client.post("/api/v1/attempts", json={"problemId": "prob_two_sum"})
    attempt_id = create_res.json()["id"]

    # Complete it
    client.patch(
        f"/api/v1/attempts/{attempt_id}",
        json={"status": "completed", "outcome": "accepted", "elapsedTimeSeconds": 500},
    )

    # Attempting to revert back to in_progress must be rejected
    revert_res = client.patch(
        f"/api/v1/attempts/{attempt_id}",
        json={"status": "in_progress"},
    )
    assert revert_res.status_code == 422
    assert "Cannot transition an already completed attempt" in revert_res.json()["detail"]

    # Updating reflection notes on completed attempt IS permitted
    notes_res = client.patch(
        f"/api/v1/attempts/{attempt_id}",
        json={"studentNotes": "Updated reflection notes after review."},
    )
    assert notes_res.status_code == 200
    assert notes_res.json()["studentNotes"] == "Updated reflection notes after review."


def test_update_abandoned_attempt_preserves_outcome(
    client: TestClient, in_memory_repo, auth_student_a
):
    """Verify abandoned attempt does not coerce outcome to wrong_answer."""
    create_res = client.post("/api/v1/attempts", json={"problemId": "prob_two_sum"})
    attempt_id = create_res.json()["id"]

    abandon_res = client.patch(
        f"/api/v1/attempts/{attempt_id}",
        json={"status": "abandoned", "elapsedTimeSeconds": 180},
    )
    assert abandon_res.status_code == 200
    data = abandon_res.json()
    assert data["status"] == "abandoned"
    # Must remain unverified, not wrong_answer
    assert data["outcome"] == "unverified"


# ==============================================================================
# 4. Cross-Student Tenant Isolation Tests
# ==============================================================================

def test_cross_student_tenant_isolation_at_route_layer(
    client: TestClient, in_memory_repo
):
    """Verify Student B cannot retrieve, update, or list Student A's attempts."""
    # Student Alpha creates an attempt
    app.dependency_overrides[get_current_user] = lambda: UserClaims(uid="usr_student_alpha")
    create_res = client.post("/api/v1/attempts", json={"problemId": "prob_two_sum"})
    attempt_a_id = create_res.json()["id"]

    # Switch identity to Student Beta
    app.dependency_overrides[get_current_user] = lambda: UserClaims(uid="usr_student_beta")

    # Student Beta tries to GET Student Alpha's attempt -> 404 Not Found
    get_res = client.get(f"/api/v1/attempts/{attempt_a_id}")
    assert get_res.status_code == 404
    assert "not found" in get_res.json()["detail"].lower()

    # Student Beta tries to PATCH Student Alpha's attempt -> 404 Not Found
    patch_res = client.patch(
        f"/api/v1/attempts/{attempt_a_id}",
        json={"elapsedTimeSeconds": 999},
    )
    assert patch_res.status_code == 404

    # Student Beta lists attempts -> sees 0 attempts
    list_res = client.get("/api/v1/attempts")
    assert list_res.status_code == 200
    assert list_res.json()["total"] == 0
    assert len(list_res.json()["items"]) == 0

    # Switch back to Student Alpha -> sees their 1 attempt
    app.dependency_overrides[get_current_user] = lambda: UserClaims(uid="usr_student_alpha")
    list_alpha = client.get("/api/v1/attempts")
    assert list_alpha.status_code == 200
    assert list_alpha.json()["total"] == 1
    assert list_alpha.json()["items"][0]["id"] == attempt_a_id

    # Clean up overrides
    app.dependency_overrides.pop(get_current_user, None)


# ==============================================================================
# 5. Database Service Unavailability Handling
# ==============================================================================

def test_database_unavailability_returns_503(client: TestClient):
    """Verify safe degradation with HTTP 503 when database infrastructure is unconfigured."""
    app.dependency_overrides.pop(get_attempt_repository, None)
    app.dependency_overrides[get_current_user] = lambda: UserClaims(uid="usr_student_test")

    try:
        with patch(
            "backend.app.dependencies.repositories.get_sqlite_attempt_repository",
            side_effect=RuntimeError("SQLite storage failure"),
        ):
            response = client.get("/api/v1/attempts")
            assert response.status_code == 503
            assert "Database persistence service is currently unavailable" in response.json()["detail"]
    finally:
        app.dependency_overrides.pop(get_current_user, None)
        app.dependency_overrides.pop(get_attempt_repository, None)


# ==============================================================================
# 6. Lifecycle Hardening Tests (Phase 12A)
# ==============================================================================

def test_second_active_attempt_returns_409_conflict(
    client: TestClient, in_memory_repo, auth_student_a
):
    """Verify student cannot create a second active attempt while one is in progress."""
    # First attempt succeeds
    res1 = client.post("/api/v1/attempts", json={"problemId": "prob_two_sum"})
    assert res1.status_code == 201
    att1_id = res1.json()["id"]

    # Second attempt for same student fails with 409 Conflict
    res2 = client.post("/api/v1/attempts", json={"problemId": "prob_contains_duplicate"})
    assert res2.status_code == 409
    data2 = res2.json()
    assert att1_id in data2["detail"]
    assert "in progress" in data2["detail"].lower()

    # Original attempt remains in progress and uncorrupted
    res_get = client.get(f"/api/v1/attempts/{att1_id}")
    assert res_get.status_code == 200
    assert res_get.json()["status"] == "in_progress"
    assert res_get.json()["problemId"] == "prob_two_sum"


def test_different_student_can_start_active_attempt(
    client: TestClient, in_memory_repo
):
    """Verify Student B can start an active attempt even when Student A has one in progress."""
    # Student Alpha starts an attempt
    app.dependency_overrides[get_current_user] = lambda: UserClaims(uid="usr_student_alpha")
    res_a = client.post("/api/v1/attempts", json={"problemId": "prob_two_sum"})
    assert res_a.status_code == 201

    # Student Beta can also start an attempt concurrently
    app.dependency_overrides[get_current_user] = lambda: UserClaims(uid="usr_student_beta")
    res_b = client.post("/api/v1/attempts", json={"problemId": "prob_contains_duplicate"})
    assert res_b.status_code == 201
    assert res_b.json()["studentId"] == "usr_student_beta"

    # Clean up overrides
    app.dependency_overrides.pop(get_current_user, None)


def test_start_new_attempt_after_completion_succeeds(
    client: TestClient, in_memory_repo, auth_student_a
):
    """Verify student can start a new attempt once previous active attempt is completed."""
    res1 = client.post("/api/v1/attempts", json={"problemId": "prob_two_sum"})
    assert res1.status_code == 201
    att1_id = res1.json()["id"]

    # Complete first attempt with valid outcome
    res_comp = client.patch(
        f"/api/v1/attempts/{att1_id}",
        json={"status": "completed", "outcome": "accepted", "elapsedTimeSeconds": 300},
    )
    assert res_comp.status_code == 200
    assert res_comp.json()["status"] == "completed"

    # Now starting a second attempt succeeds
    res2 = client.post("/api/v1/attempts", json={"problemId": "prob_valid_anagram"})
    assert res2.status_code == 201
    assert res2.json()["id"] != att1_id
    assert res2.json()["status"] == "in_progress"


def test_start_new_attempt_after_abandonment_succeeds(
    client: TestClient, in_memory_repo, auth_student_a
):
    """Verify student can start a new attempt once previous active attempt is abandoned."""
    res1 = client.post("/api/v1/attempts", json={"problemId": "prob_two_sum"})
    assert res1.status_code == 201
    att1_id = res1.json()["id"]

    # Abandon first attempt
    res_ab = client.patch(
        f"/api/v1/attempts/{att1_id}",
        json={"status": "abandoned", "elapsedTimeSeconds": 100},
    )
    assert res_ab.status_code == 200
    assert res_ab.json()["status"] == "abandoned"

    # Now starting a second attempt succeeds
    res2 = client.post("/api/v1/attempts", json={"problemId": "prob_valid_anagram"})
    assert res2.status_code == 201
    assert res2.json()["id"] != att1_id


def test_concurrent_attempt_creation_race_prevention(
    client: TestClient, in_memory_repo, auth_student_a
):
    """Verify concurrent creation requests for the same student result in exactly one active attempt."""
    payload = {"problemId": "prob_two_sum"}

    def create_call():
        return client.post("/api/v1/attempts", json=payload)

    with concurrent.futures.ThreadPoolExecutor(max_workers=5) as executor:
        futures = [executor.submit(create_call) for _ in range(5)]
        results = [f.result() for f in futures]

    status_codes = [r.status_code for r in results]
    # Exactly one request must succeed (201), all others must receive 409 Conflict
    assert status_codes.count(201) == 1
    assert status_codes.count(409) == 4


def test_complete_attempt_missing_outcome_rejected(
    client: TestClient, in_memory_repo, auth_student_a
):
    """Verify transitioning to completed without providing an outcome is rejected with 422."""
    res = client.post("/api/v1/attempts", json={"problemId": "prob_two_sum"})
    att_id = res.json()["id"]

    # Missing outcome
    update_res = client.patch(
        f"/api/v1/attempts/{att_id}",
        json={"status": "completed", "elapsedTimeSeconds": 200},
    )
    assert update_res.status_code == 422

    # Attempt must still be in_progress
    stored = client.get(f"/api/v1/attempts/{att_id}").json()
    assert stored["status"] == "in_progress"
    assert stored["outcome"] == "unverified"


def test_complete_attempt_unverified_outcome_rejected(
    client: TestClient, in_memory_repo, auth_student_a
):
    """Verify transitioning to completed with outcome='unverified' is rejected with 422."""
    res = client.post("/api/v1/attempts", json={"problemId": "prob_two_sum"})
    att_id = res.json()["id"]

    update_res = client.patch(
        f"/api/v1/attempts/{att_id}",
        json={"status": "completed", "outcome": "unverified", "elapsedTimeSeconds": 200},
    )
    assert update_res.status_code == 422
    assert "cannot be 'unverified'" in str(update_res.json()).lower()

    # Attempt must still be in_progress
    stored = client.get(f"/api/v1/attempts/{att_id}").json()
    assert stored["status"] == "in_progress"
    assert stored["outcome"] == "unverified"


def test_complete_attempt_valid_accepted_and_incorrect_outcomes(
    client: TestClient, in_memory_repo, auth_student_a
):
    """Verify attempts can be completed with valid evaluated terminal outcomes."""
    for valid_outcome in ["accepted", "wrong_answer", "time_limit_exceeded"]:
        create_res = client.post("/api/v1/attempts", json={"problemId": "prob_two_sum"})
        assert create_res.status_code == 201
        att_id = create_res.json()["id"]

        comp_res = client.patch(
            f"/api/v1/attempts/{att_id}",
            json={
                "status": "completed",
                "outcome": valid_outcome,
                "elapsedTimeSeconds": 400,
            },
        )
        assert comp_res.status_code == 200
        data = comp_res.json()
        assert data["status"] == "completed"
        assert data["outcome"] == valid_outcome
        assert data["completedAt"] is not None


def test_rejected_update_leaves_attempt_unmutated(
    client: TestClient, in_memory_repo, auth_student_a
):
    """Verify that rejected updates do not partially mutate or corrupt stored attempt state."""
    create_res = client.post("/api/v1/attempts", json={"problemId": "prob_two_sum"})
    att_id = create_res.json()["id"]
    initial_state = client.get(f"/api/v1/attempts/{att_id}").json()

    # Attempt 1: invalid completion without outcome
    res1 = client.patch(
        f"/api/v1/attempts/{att_id}",
        json={"status": "completed", "elapsedTimeSeconds": 999},
    )
    assert res1.status_code == 422

    # Attempt 2: invalid completion with unverified outcome
    res2 = client.patch(
        f"/api/v1/attempts/{att_id}",
        json={"status": "completed", "outcome": "unverified", "elapsedTimeSeconds": 999},
    )
    assert res2.status_code == 422

    # Attempt 3: invalid timing (active > elapsed)
    res3 = client.patch(
        f"/api/v1/attempts/{att_id}",
        json={"elapsedTimeSeconds": 100, "activeTimeSeconds": 200},
    )
    assert res3.status_code == 422

    # Current state must match initial state exactly
    current_state = client.get(f"/api/v1/attempts/{att_id}").json()
    assert current_state["status"] == initial_state["status"]
    assert current_state["outcome"] == initial_state["outcome"]
    assert current_state["elapsedTimeSeconds"] == initial_state["elapsedTimeSeconds"]
    assert current_state["activeTimeSeconds"] == initial_state["activeTimeSeconds"]
    assert len(current_state["events"]) == len(initial_state["events"])
