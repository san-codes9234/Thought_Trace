"""BKT & Recommendation Integrity Verification for Timed Assessment Attempts."""
import pytest
from starlette.testclient import TestClient

from backend.app.core.bkt import reconstruct_student_knowledge_states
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
from backend.app.schemas.attempt import AIAssistanceLevel, SubmissionOutcome
from backend.app.schemas.auth import UserClaims


@pytest.fixture
def auth_student():
    claims = UserClaims(
        uid="usr_student_integrity_test",
        email="integrity@thoughttrace.dev",
        email_verified=True,
    )
    app.dependency_overrides[get_current_user] = lambda: claims
    yield claims
    app.dependency_overrides.pop(get_current_user, None)


@pytest.fixture(autouse=True)
def clean_repos():
    in_mem_attempts = InMemoryAttemptRepository()
    in_mem_assessments = InMemoryAssessmentRepository()
    app.dependency_overrides[get_attempt_repository] = lambda: in_mem_attempts
    app.dependency_overrides[get_assessment_repository] = lambda: in_mem_assessments
    yield
    app.dependency_overrides.pop(get_attempt_repository, None)
    app.dependency_overrides.pop(get_assessment_repository, None)
    reset_in_memory_attempt_repository_singleton()
    reset_assessment_repository_singletons()


def test_bkt_mastery_updates_exactly_once_without_duplication(client: TestClient, auth_student: UserClaims):
    headers = {"Authorization": "Bearer token"}

    # 1. Capture BKT mastery before assessment
    r_bkt_before = client.get("/api/v1/knowledge/me", headers=headers)
    assert r_bkt_before.status_code == 200
    states_before = {s["skillId"]: s["masteryProbability"] for s in r_bkt_before.json()["states"]}

    # 2. Start Assessment with Two Sum (prob_two_sum maps primarily to skill_arrays_hashing)
    r_start = client.post(
        "/api/v1/assessments",
        json={
            "title": "BKT Integrity Test",
            "durationMinutes": 30,
            "problemCount": 1,
            "targetSkillIds": ["skill_arrays_hashing"],
            "difficultyMix": {"easy": 1},
        },
        headers=headers,
    )
    assert r_start.status_code == 201
    asmt_data = r_start.json()
    asmt_id = asmt_data["id"]
    prob_id = asmt_data["problemIds"][0]
    target_skill = asmt_data["problemSelections"][0]["primarySkillId"]
    prob_before = states_before[target_skill]

    # 3. Submit an accepted unassisted attempt
    r_sub = client.post(
        f"/api/v1/assessments/{asmt_id}/submit-problem",
        json={
            "problemId": prob_id,
            "outcome": "accepted",
            "activeTimeSeconds": 600,
            "confidenceRating": 5,
            "aiAssistanceLevel": "none",
        },
        headers=headers,
    )
    assert r_sub.status_code == 200

    # 4. Capture BKT mastery after submission
    r_bkt_after_sub = client.get("/api/v1/knowledge/me", headers=headers)
    states_after_sub = {s["skillId"]: s["masteryProbability"] for s in r_bkt_after_sub.json()["states"]}
    prob_after_sub = states_after_sub[target_skill]

    # Mastery MUST strictly increase after accepted attempt
    assert prob_after_sub > prob_before
    # Only target skill changes; other unrelated skills remain untouched at prior (0.15)
    unrelated_skill = "skill_graphs_bfs_dfs"
    assert states_after_sub[unrelated_skill] == states_before[unrelated_skill]

    # 5. Complete Assessment session
    r_complete = client.post(f"/api/v1/assessments/{asmt_id}/complete", headers=headers)
    assert r_complete.status_code == 200

    # 6. Verify BKT does NOT double-count upon completion
    r_bkt_after_comp = client.get("/api/v1/knowledge/me", headers=headers)
    states_after_comp = {s["skillId"]: s["masteryProbability"] for s in r_bkt_after_comp.json()["states"]}
    prob_after_comp = states_after_comp[target_skill]

    # Mastery probability MUST be identical (no double update!)
    assert prob_after_comp == prob_after_sub

    # 7. Check AttemptRepository count
    r_attempts = client.get("/api/v1/attempts", headers=headers)
    assert r_attempts.status_code == 200
    # Exactly 1 attempt record created for this assessment
    assert len(r_attempts.json()["items"]) == 1
    assert r_attempts.json()["items"][0]["assessmentProfileId"] == asmt_id


def test_recommendation_responds_to_low_confidence_and_ai_assistance(client: TestClient, auth_student: UserClaims):
    headers = {"Authorization": "Bearer token"}

    # Start assessment
    r_start = client.post(
        "/api/v1/assessments",
        json={"title": "Recs Integrity Test", "durationMinutes": 30, "problemCount": 1},
        headers=headers,
    )
    asmt_id = r_start.json()["id"]
    prob_id = r_start.json()["problemIds"][0]

    # Submit accepted with heavy AI assistance and low confidence (1)
    r_sub = client.post(
        f"/api/v1/assessments/{asmt_id}/submit-problem",
        json={
            "problemId": prob_id,
            "outcome": "accepted",
            "activeTimeSeconds": 300,
            "confidenceRating": 1,
            "aiAssistanceLevel": "full_solution_generated",
        },
        headers=headers,
    )
    assert r_sub.status_code == 200

    # Complete assessment
    r_comp = client.post(f"/api/v1/assessments/{asmt_id}/complete", headers=headers)
    assert r_comp.status_code == 200

    # Recommendations must prioritize reinforcement/scaffolding
    r_recs = client.get("/api/v1/recommendations", headers=headers)
    assert r_recs.status_code == 200
    items = r_recs.json()["items"]
    assert len(items) > 0

    # The AI-assisted problem should have triggered reinforcement
    reasons = [r for item in items for r in item.get("reasonCodes", [])]
    assert any("reinforcement" in r or "gap" in r or "scaffolding" in r for r in reasons)
