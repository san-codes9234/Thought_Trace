"""Comprehensive tests for the Timed Coding-Round Assessment Simulator."""
from datetime import datetime, timezone
import pytest
from starlette.testclient import TestClient

from backend.app.dependencies.auth import get_current_user
from backend.app.dependencies.repositories import (
    get_assessment_repository,
    get_attempt_repository,
    reset_in_memory_attempt_repository_singleton,
    reset_assessment_repository_singletons,
)
from backend.app.main import app
from backend.app.repositories.in_memory_assessment_repository import InMemoryAssessmentRepository
from backend.app.repositories.in_memory_attempt_repository import InMemoryAttemptRepository
from backend.app.schemas.assessment import AssessmentStatus
from backend.app.schemas.attempt import AIAssistanceLevel, SubmissionOutcome
from backend.app.schemas.auth import UserClaims


@pytest.fixture
def auth_student_alpha():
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
def auth_student_beta():
    """Mock authentication fixture for Student Beta."""
    claims = UserClaims(
        uid="usr_student_beta",
        email="beta@thoughttrace.dev",
        email_verified=True,
    )
    app.dependency_overrides[get_current_user] = lambda: claims
    yield claims
    app.dependency_overrides.pop(get_current_user, None)


@pytest.fixture(autouse=True)
def clean_repositories():
    """Ensure clean repository state before every test."""
    in_mem_attempts = InMemoryAttemptRepository()
    in_mem_assessments = InMemoryAssessmentRepository()
    app.dependency_overrides[get_attempt_repository] = lambda: in_mem_attempts
    app.dependency_overrides[get_assessment_repository] = lambda: in_mem_assessments
    yield
    app.dependency_overrides.pop(get_attempt_repository, None)
    app.dependency_overrides.pop(get_assessment_repository, None)
    reset_in_memory_attempt_repository_singleton()
    reset_assessment_repository_singletons()


def test_start_assessment_standard_preset(client: TestClient, auth_student_alpha: UserClaims):
    """Verify launching a standard 60-minute assessment selects 2 distinct problems with rationale."""
    headers = {"Authorization": "Bearer token_alpha"}
    resp = client.post(
        "/api/v1/assessments",
        json={
            "title": "Amazon Online Assessment Sim",
            "durationMinutes": 60,
            "problemCount": 2,
            "targetCompanyId": "comp_amazon",
        },
        headers=headers,
    )
    assert resp.status_code == 201
    data = resp.json()

    assert data["id"].startswith("asmt_")
    assert data["studentId"] == auth_student_alpha.uid
    assert data["title"] == "Amazon Online Assessment Sim"
    assert data["status"] == "in_progress"
    assert data["durationMinutes"] == 60
    assert len(data["problemIds"]) == 2
    assert len(data["problemSelections"]) == 2

    # Verify no duplicate problems in the same assessment
    assert len(set(data["problemIds"])) == 2

    # Verify selection rationale and ordering
    for idx, sel in enumerate(data["problemSelections"]):
        assert sel["orderIndex"] == idx + 1
        assert len(sel["selectionReason"]) > 10
        assert sel["difficulty"] in ("easy", "medium", "hard")


def test_enforce_single_active_assessment(client: TestClient, auth_student_alpha: UserClaims):
    """Verify a student cannot launch a concurrent assessment while one is already in progress."""
    headers = {"Authorization": "Bearer token_alpha"}

    # First assessment succeeds
    resp1 = client.post(
        "/api/v1/assessments",
        json={"durationMinutes": 45, "problemCount": 2},
        headers=headers,
    )
    assert resp1.status_code == 201

    # Second concurrent launch is rejected with 409 Conflict
    resp2 = client.post(
        "/api/v1/assessments",
        json={"durationMinutes": 30, "problemCount": 1},
        headers=headers,
    )
    assert resp2.status_code == 409
    assert "already in progress" in resp2.json()["detail"]


def test_get_active_assessment(client: TestClient, auth_student_alpha: UserClaims):
    """Verify retrieving the student's active assessment session."""
    headers = {"Authorization": "Bearer token_alpha"}

    # No active assessment initially -> 404
    resp_init = client.get("/api/v1/assessments/active", headers=headers)
    assert resp_init.status_code == 404

    # Create assessment
    start_resp = client.post(
        "/api/v1/assessments",
        json={"durationMinutes": 60, "problemCount": 2},
        headers=headers,
    )
    assert start_resp.status_code == 201
    asmt_id = start_resp.json()["id"]

    # Active assessment is now retrievable
    resp_active = client.get("/api/v1/assessments/active", headers=headers)
    assert resp_active.status_code == 200
    assert resp_active.json()["id"] == asmt_id


def test_student_tenant_isolation(
    client: TestClient,
    auth_student_alpha: UserClaims,
    auth_student_beta: UserClaims,
):
    """Verify student B cannot view or submit to student A's assessment session."""
    headers_a = {"Authorization": "Bearer token_alpha"}
    headers_b = {"Authorization": "Bearer token_beta"}

    # Authenticate as Student A to create assessment
    app.dependency_overrides[get_current_user] = lambda: auth_student_alpha
    start_resp = client.post(
        "/api/v1/assessments",
        json={"durationMinutes": 60, "problemCount": 2},
        headers=headers_a,
    )
    asmt_id = start_resp.json()["id"]
    problem_id = start_resp.json()["problemIds"][0]

    # Authenticate as Student B
    app.dependency_overrides[get_current_user] = lambda: auth_student_beta

    # Student B attempts to access Student A's assessment -> 404
    resp_b_get = client.get(f"/api/v1/assessments/{asmt_id}", headers=headers_b)
    assert resp_b_get.status_code == 404

    # Student B attempts to submit problem to Student A's assessment -> 404
    resp_b_sub = client.post(
        f"/api/v1/assessments/{asmt_id}/submit-problem",
        json={
            "problemId": problem_id,
            "outcome": "accepted",
            "activeTimeSeconds": 600,
            "confidenceRating": 4,
            "aiAssistanceLevel": "none",
        },
        headers=headers_b,
    )
    assert resp_b_sub.status_code == 404


def test_submit_problem_and_complete_assessment_workflow(
    client: TestClient,
    auth_student_alpha: UserClaims,
):
    """Verify submitting problem attempts, completing the assessment, and verifying analytics."""
    headers = {"Authorization": "Bearer token_alpha"}

    # 1. Start 2-problem assessment
    start_resp = client.post(
        "/api/v1/assessments",
        json={"title": "Midterm Coding Round", "durationMinutes": 60, "problemCount": 2},
        headers=headers,
    )
    asmt = start_resp.json()
    asmt_id = asmt["id"]
    p1 = asmt["problemIds"][0]
    p2 = asmt["problemIds"][1]

    # 2. Submit Problem 1 (Solved unassisted with high confidence)
    sub1_resp = client.post(
        f"/api/v1/assessments/{asmt_id}/submit-problem",
        json={
            "problemId": p1,
            "outcome": "accepted",
            "activeTimeSeconds": 900,  # 15 min
            "confidenceRating": 5,
            "aiAssistanceLevel": "none",
            "studentNotes": "Optimal two pointer approach with O(1) space",
        },
        headers=headers,
    )
    assert sub1_resp.status_code == 200
    assert p1 in sub1_resp.json()["submittedProblemIds"]

    # 3. Submit Problem 2 (Accepted with AI conceptual hint and tentative confidence)
    sub2_resp = client.post(
        f"/api/v1/assessments/{asmt_id}/submit-problem",
        json={
            "problemId": p2,
            "outcome": "accepted",
            "activeTimeSeconds": 1500,  # 25 min
            "confidenceRating": 2,
            "aiAssistanceLevel": "conceptual_hint",
            "studentNotes": "Required hint on sliding window boundary condition",
        },
        headers=headers,
    )
    assert sub2_resp.status_code == 200
    assert set(sub2_resp.json()["submittedProblemIds"]) == {p1, p2}

    # 4. Complete assessment
    complete_resp = client.post(f"/api/v1/assessments/{asmt_id}/complete", headers=headers)
    assert complete_resp.status_code == 200
    completed_data = complete_resp.json()

    assert completed_data["status"] == "completed"
    assert completed_data["completedAt"] is not None

    summary = completed_data["summary"]
    assert summary is not None
    assert summary["totalProblems"] == 2
    assert summary["attemptedProblems"] == 2
    assert summary["completedProblems"] == 2
    assert summary["acceptedCount"] == 2
    assert summary["unsuccessfulCount"] == 0
    assert summary["independentCount"] == 1
    assert summary["aiAssistedCount"] == 1
    assert summary["totalTimeSpentSeconds"] == 2400  # 40 min
    assert summary["averageTimePerProblemSeconds"] == 1200.0  # 20 min
    assert summary["isTimeExpired"] is False

    # Check that Problem 2's primary skill was flagged for remediation due to AI assistance + low confidence
    p2_selection = next(s for s in asmt["problemSelections"] if s["problemId"] == p2)
    p2_skill_id = p2_selection["primarySkillId"]
    assert p2_skill_id in summary["weakSkillsIdentified"]

    # Verify evidence statement does not contain fabricated pass probability
    assert "Simulated assessment completed: 2 of 2 problems attempted" in summary["evidenceStatement"]
    assert "pass probability" not in summary["evidenceStatement"].lower()


def test_assessment_attempts_feed_into_bkt_and_recommendations(
    client: TestClient,
    auth_student_alpha: UserClaims,
):
    """Verify assessment problem attempts update Bayesian Knowledge Tracing and drive recommendations."""
    headers = {"Authorization": "Bearer token_alpha"}

    # Start assessment with 1 problem
    start_resp = client.post(
        "/api/v1/assessments",
        json={"durationMinutes": 30, "problemCount": 1},
        headers=headers,
    )
    asmt = start_resp.json()
    asmt_id = asmt["id"]
    prob_id = asmt["problemIds"][0]
    skill_id = asmt["problemSelections"][0]["primarySkillId"]

    # Submit accepted attempt with AI assistance
    client.post(
        f"/api/v1/assessments/{asmt_id}/submit-problem",
        json={
            "problemId": prob_id,
            "outcome": "accepted",
            "activeTimeSeconds": 600,
            "confidenceRating": 3,
            "aiAssistanceLevel": "partial_solution",
        },
        headers=headers,
    )
    client.post(f"/api/v1/assessments/{asmt_id}/complete", headers=headers)

    # 1. BKT check: knowledge state for skill_id must reflect 1 completed evidence attempt
    k_resp = client.get("/api/v1/knowledge/me", headers=headers)
    assert k_resp.status_code == 200
    k_states = k_resp.json()["states"]
    skill_state = next(s for s in k_states if s["skillId"] == skill_id)
    assert skill_state["evidenceCount"] >= 1
    assert skill_state["masteryProbability"] > 0.15  # Updated by Corbett-Anderson BKT formula!

    # 2. Recommendations check: system recommends follow-up practice acknowledging AI-assisted session
    r_resp = client.get("/api/v1/recommendations", headers=headers)
    assert r_resp.status_code == 200
    recs = r_resp.json()["items"]
    assert len(recs) >= 1

    # Should find recommendation for skill_id mentioning AI session follow-up
    target_rec = next((r for r in recs if skill_id in r["targetSkillIds"]), None)
    assert target_rec is not None
    assert "AI-assisted session" in target_rec["rationale"] or "reinforces" in target_rec["rationale"]


def test_abandon_assessment(client: TestClient, auth_student_alpha: UserClaims):
    """Verify abandoning an active assessment releases the active lease."""
    headers = {"Authorization": "Bearer token_alpha"}

    # Start assessment
    start_resp = client.post(
        "/api/v1/assessments",
        json={"durationMinutes": 60, "problemCount": 2},
        headers=headers,
    )
    asmt_id = start_resp.json()["id"]

    # Abandon it
    abandon_resp = client.post(f"/api/v1/assessments/{asmt_id}/abandon", headers=headers)
    assert abandon_resp.status_code == 200
    assert abandon_resp.json()["status"] == "abandoned"

    # Active assessment query now returns 404
    assert client.get("/api/v1/assessments/active", headers=headers).status_code == 404

    # Student can now start a new assessment without 409 Conflict
    new_resp = client.post(
        "/api/v1/assessments",
        json={"durationMinutes": 45, "problemCount": 2},
        headers=headers,
    )
    assert new_resp.status_code == 201


def test_list_assessment_history_pagination(client: TestClient, auth_student_alpha: UserClaims):
    """Verify paginated listing of past assessment sessions."""
    headers = {"Authorization": "Bearer token_alpha"}

    # Complete 2 assessments
    for i in range(2):
        s = client.post(
            "/api/v1/assessments",
            json={"title": f"Assessment Batch {i+1}", "durationMinutes": 30, "problemCount": 1},
            headers=headers,
        ).json()
        client.post(f"/api/v1/assessments/{s['id']}/abandon", headers=headers)

    list_resp = client.get("/api/v1/assessments?limit=10&offset=0", headers=headers)
    assert list_resp.status_code == 200
    data = list_resp.json()
    assert data["total"] == 2
    assert len(data["items"]) == 2
