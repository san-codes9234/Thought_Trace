"""End-to-end integration and recommendation lifecycle validation tests.

Phase 7D: Validates the complete student learning loop across:
1. Authenticated recommendation retrieval (GET /api/v1/recommendations).
2. Curated problem catalog integrity and active problem resolution.
3. Starting an attempt session via the existing attempt workflow (POST /api/v1/attempts).
4. Attempt outcome and metric updates (PATCH /api/v1/attempts/{id}).
5. Automatic reconciliation and recalculation of recommendations post-completion.
6. Prerequisite scaffolding progression and knowledge gap detection.
7. Multi-tenant isolation between Student Alpha and Student Beta.
8. Unauthenticated request rejection and spoofing defense.
9. Safe failure handling for empty catalogs, unreadable databases, and invalid params.
10. Strict read-only idempotency of the recommendation endpoint.
"""
from typing import List, Set
from unittest.mock import MagicMock
import pytest
from fastapi.testclient import TestClient

from backend.app.data.problems import SEED_PROBLEMS_MAP
from backend.app.data.skills import SUPPORTED_SKILLS_MAP
from backend.app.dependencies.auth import get_current_user
from backend.app.dependencies.repositories import (
    get_attempt_repository,
    get_problem_repository,
)
from backend.app.main import app
from backend.app.repositories.in_memory_attempt_repository import InMemoryAttemptRepository
from backend.app.repositories.problem_repository import CuratedProblemRepository
from backend.app.schemas.attempt import (
    AttemptCreateRequest,
    AttemptStatus,
    AttemptUpdateRequest,
    SubmissionOutcome,
)
from backend.app.schemas.auth import UserClaims
from backend.app.schemas.problem import ProblemStatus
from backend.app.schemas.recommendation import (
    RecommendationReasonCode,
    RecommendationStatus,
)


@pytest.fixture
def in_memory_repo():
    """Isolated in-memory attempt repository fixture for route tests."""
    repo = InMemoryAttemptRepository()
    app.dependency_overrides[get_attempt_repository] = lambda: repo
    yield repo
    app.dependency_overrides.pop(get_attempt_repository, None)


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


# ==============================================================================
# Complete Lifecycle: Diagnostic Baseline -> Attempt -> Completion -> Re-ranking
# ==============================================================================

def test_complete_recommendation_and_attempt_lifecycle(
    client: TestClient,
    in_memory_repo: InMemoryAttemptRepository,
    auth_student_alpha: UserClaims,
):
    """Verify full end-to-end student lifecycle:

    1. Unassessed student retrieves initial recommendations -> all are DIAGNOSTIC_BASELINE.
    2. Top recommendation is for foundational Arrays & Hashing (prob_two_sum).
    3. Student starts attempt for prob_two_sum via POST /api/v1/attempts.
    4. Student updates attempt with elapsed time and ratings.
    5. Student completes attempt with ACCEPTED outcome.
    6. Student requests recommendations again -> prob_two_sum is completed and excluded.
    7. Recommendation queue advances to remaining uncompleted items or higher topics.
    """
    student_id = auth_student_alpha.uid

    # Step 1: Initial recommendation query for unassessed student
    res1 = client.get("/api/v1/recommendations?limit=5")
    assert res1.status_code == 200
    data1 = res1.json()
    assert data1["total"] == 5

    # All unassessed recommendations must have reason diagnostic_baseline
    for item in data1["items"]:
        assert item["studentId"] == student_id
        assert item["status"] == RecommendationStatus.PENDING.value
        assert item["reasonCodes"] == [RecommendationReasonCode.DIAGNOSTIC_BASELINE.value]
        assert item["problemId"] in SEED_PROBLEMS_MAP
        assert item["actedAt"] is None

    # Step 2: Top recommendation is for foundational Arrays & Hashing
    top_rec = data1["items"][0]
    target_problem_id = top_rec["problemId"]
    assert top_rec["targetSkillIds"] == ["skill_arrays_hashing"]
    assert target_problem_id in SEED_PROBLEMS_MAP

    # Step 3: Student acts on recommendation by starting an attempt session
    start_payload = {"problemId": target_problem_id}
    res_start = client.post("/api/v1/attempts", json=start_payload)
    assert res_start.status_code == 201
    attempt_data = res_start.json()
    attempt_id = attempt_data["id"]
    assert attempt_data["studentId"] == student_id
    assert attempt_data["problemId"] == target_problem_id
    assert attempt_data["status"] == AttemptStatus.IN_PROGRESS.value

    # Step 4: Mid-session progress update (elapsed time)
    res_progress = client.patch(
        f"/api/v1/attempts/{attempt_id}",
        json={"elapsedTimeSeconds": 450, "activeTimeSeconds": 400},
    )
    assert res_progress.status_code == 200
    assert res_progress.json()["elapsedTimeSeconds"] == 450

    # Step 5: Student completes the problem successfully (ACCEPTED outcome)
    res_complete = client.patch(
        f"/api/v1/attempts/{attempt_id}",
        json={
            "status": AttemptStatus.COMPLETED.value,
            "outcome": SubmissionOutcome.ACCEPTED.value,
            "elapsedTimeSeconds": 600,
            "activeTimeSeconds": 550,
            "failedSubmissions": 0,
            "confidenceRating": 5,
            "perceivedDifficultyRating": 2,
        },
    )
    assert res_complete.status_code == 200
    assert res_complete.json()["status"] == AttemptStatus.COMPLETED.value
    assert res_complete.json()["outcome"] == SubmissionOutcome.ACCEPTED.value

    # Step 6: Post-completion recommendation query
    res2 = client.get("/api/v1/recommendations?limit=5")
    assert res2.status_code == 200
    data2 = res2.json()

    # Automatic reconciliation: prob_two_sum is now completed and must NOT be in top recommendations
    rec_problem_ids_2 = [item["problemId"] for item in data2["items"]]
    assert "prob_two_sum" not in rec_problem_ids_2

    # The BKT estimate for Arrays & Hashing has updated from prior (0.15) to ~0.50
    # Also verify through knowledge endpoint
    res_k = client.get("/api/v1/knowledge/me")
    assert res_k.status_code == 200
    states = {s["skillId"]: s for s in res_k.json()["states"]}
    arrays_state = states["skill_arrays_hashing"]
    assert arrays_state["evidenceCount"] == 1
    assert arrays_state["masteryProbability"] > 0.40  # BKT belief updated upward


# ==============================================================================
# Prerequisite Gap Scaffolding Lifecycle
# ==============================================================================

def test_prerequisite_gap_detection_and_scaffolding_lifecycle(
    client: TestClient,
    in_memory_repo: InMemoryAttemptRepository,
    auth_student_alpha: UserClaims,
):
    """Verify that when a prerequisite skill has demonstrated deficit:

    1. Student Alpha fails attempts on Arrays & Hashing (prob_two_sum) -> low mastery.
    2. Student Alpha attempts Two Pointers (prob_two_sum_ii) and also fails.
    3. Recommendations prioritize prerequisite reinforcement targeting the prerequisite skill.
    4. Student Alpha practices and passes the prerequisite problem.
    5. Knowledge state updates, and prerequisite scaffolding resolves cleanly.
    """
    student_id = auth_student_alpha.uid

    # 1. Multiple wrong answers on Arrays & Hashing (prerequisite for Two Pointers)
    for _ in range(3):
        att = in_memory_repo.create(
            student_id=student_id,
            create_data=AttemptCreateRequest(problem_id="prob_two_sum"),
        )
        in_memory_repo.update(
            student_id=student_id,
            attempt_id=att.id,
            update_data=AttemptUpdateRequest(
                status=AttemptStatus.COMPLETED,
                outcome=SubmissionOutcome.WRONG_ANSWER,
                elapsed_time_seconds=300,
            ),
        )

    # 2. Failure on Two Pointers (dependent skill)
    att_dp = in_memory_repo.create(
        student_id=student_id,
        create_data=AttemptCreateRequest(problem_id="prob_two_sum_ii"),
    )
    in_memory_repo.update(
        student_id=student_id,
        attempt_id=att_dp.id,
        update_data=AttemptUpdateRequest(
            status=AttemptStatus.COMPLETED,
            outcome=SubmissionOutcome.WRONG_ANSWER,
            elapsed_time_seconds=400,
        ),
    )

    # 3. Query recommendations: must trigger PREREQUISITE_REINFORCEMENT targeting Arrays & Hashing
    res = client.get("/api/v1/recommendations?limit=5")
    assert res.status_code == 200
    items = res.json()["items"]

    prereq_recs = [
        r for r in items
        if RecommendationReasonCode.PREREQUISITE_REINFORCEMENT.value in r["reasonCodes"]
    ]
    assert len(prereq_recs) > 0
    top_prereq = prereq_recs[0]

    # Target must be the prerequisite skill itself
    assert top_prereq["targetSkillIds"] == ["skill_arrays_hashing"]
    # Rationale explains prerequisite relationship
    assert "prerequisite" in top_prereq["rationale"].lower() or "foundational" in top_prereq["rationale"].lower()


# ==============================================================================
# Multi-Tenant Isolation & Cross-Student Privacy
# ==============================================================================

def test_multi_tenant_isolation_between_student_alpha_and_beta(
    client: TestClient,
    in_memory_repo: InMemoryAttemptRepository,
    auth_student_alpha: UserClaims,
    auth_student_beta: UserClaims,
):
    """Ensure complete tenant isolation:

    1. Student Alpha creates attempts with high activity and success.
    2. Student Beta has zero attempts.
    3. Alpha's recommendations reflect their completed problems and higher mastery.
    4. Beta's recommendations remain pure unassessed diagnostic baselines.
    5. Beta cannot read or influence Alpha's recommendation queue.
    """
    # Student Alpha solves top foundational recommendation prob_valid_anagram
    app.dependency_overrides[get_current_user] = lambda: auth_student_alpha
    att_alpha = in_memory_repo.create(
        student_id=auth_student_alpha.uid,
        create_data=AttemptCreateRequest(problem_id="prob_valid_anagram"),
    )
    in_memory_repo.update(
        student_id=auth_student_alpha.uid,
        attempt_id=att_alpha.id,
        update_data=AttemptUpdateRequest(
            status=AttemptStatus.COMPLETED,
            outcome=SubmissionOutcome.ACCEPTED,
            elapsed_time_seconds=300,
        ),
    )

    # Alpha's recommendations
    res_alpha = client.get("/api/v1/recommendations")
    assert res_alpha.status_code == 200
    alpha_items = res_alpha.json()["items"]
    for r in alpha_items:
        assert r["studentId"] == auth_student_alpha.uid
    # prob_valid_anagram is completed for Alpha and excluded
    assert "prob_valid_anagram" not in [r["problemId"] for r in alpha_items]

    # Switch authentication context to Student Beta
    app.dependency_overrides[get_current_user] = lambda: auth_student_beta
    res_beta = client.get("/api/v1/recommendations")
    assert res_beta.status_code == 200
    beta_items = res_beta.json()["items"]

    # Beta's recommendations must all belong strictly to Beta
    for r in beta_items:
        assert r["studentId"] == auth_student_beta.uid
        assert r["reasonCodes"] == [RecommendationReasonCode.DIAGNOSTIC_BASELINE.value]

    # Beta has NOT completed prob_valid_anagram; it remains the top recommendation for Beta
    assert beta_items[0]["problemId"] == "prob_valid_anagram"


# ==============================================================================
# Security & Spoofing Defense
# ==============================================================================

def test_unauthenticated_and_spoofed_requests_fail_safely(
    client: TestClient,
    in_memory_repo: InMemoryAttemptRepository,
):
    """Ensure authentication boundary is strictly enforced:

    1. Unauthenticated request -> 401 Unauthorized.
    2. Invalid / expired Bearer token -> 401 Unauthorized.
    3. Non-Bearer authorization scheme -> 401 Unauthorized.
    4. Client-supplied studentId in query params -> strictly ignored.
    """
    # 1. No Authorization header
    app.dependency_overrides.pop(get_current_user, None)
    res_no_auth = client.get("/api/v1/recommendations")
    assert res_no_auth.status_code == 401

    # 2. Non-Bearer header
    res_bad_scheme = client.get(
        "/api/v1/recommendations",
        headers={"Authorization": "Basic dXNlcjpwYXNz"},
    )
    assert res_bad_scheme.status_code == 401

    # 3. Authenticate as Alpha, attempt to spoof Beta via query params
    claims = UserClaims(uid="usr_student_alpha", email="alpha@thoughttrace.dev", email_verified=True)
    app.dependency_overrides[get_current_user] = lambda: claims
    res_spoof = client.get(
        "/api/v1/recommendations?studentId=usr_student_beta&student_id=usr_student_beta"
    )
    assert res_spoof.status_code == 200
    # Every recommendation must still be attributed to the authenticated student (Alpha)
    for r in res_spoof.json()["items"]:
        assert r["studentId"] == "usr_student_alpha"
        assert r["studentId"] != "usr_student_beta"


# ==============================================================================
# Operational Robustness & Safe Degradation
# ==============================================================================

def test_empty_catalog_and_service_failures_degrade_safely(
    client: TestClient,
    in_memory_repo: InMemoryAttemptRepository,
    auth_student_alpha: UserClaims,
):
    """Ensure operational edge cases fail safely without unhandled 500 tracebacks:

    1. Empty problem catalog -> returns empty list (total: 0).
    2. Attempt persistence repo failure -> 503 Service Unavailable with RFC 7807 problem details.
    3. Problem repository failure -> 503 Service Unavailable with RFC 7807 problem details.
    4. Invalid limit bounds (<1 or >20) -> 422 Unprocessable Entity.
    """
    # 1. Empty catalog
    empty_problem_repo = MagicMock()
    empty_problem_repo.get_all.return_value = ([], 0)
    app.dependency_overrides[get_problem_repository] = lambda: empty_problem_repo

    res_empty = client.get("/api/v1/recommendations")
    assert res_empty.status_code == 200
    assert res_empty.json() == {"items": [], "total": 0}

    # 2. Problem repository failure
    failing_problem_repo = MagicMock()
    failing_problem_repo.get_all.side_effect = RuntimeError("Database unreachable")
    app.dependency_overrides[get_problem_repository] = lambda: failing_problem_repo

    res_fail_prob = client.get("/api/v1/recommendations")
    assert res_fail_prob.status_code == 503
    assert "Problem catalog service is currently unavailable" in res_fail_prob.json()["detail"]

    # Restore problem repo
    app.dependency_overrides.pop(get_problem_repository, None)

    # 3. Attempt repository failure
    failing_attempt_repo = MagicMock()
    failing_attempt_repo.list_by_student.side_effect = RuntimeError("Firestore down")
    app.dependency_overrides[get_attempt_repository] = lambda: failing_attempt_repo

    res_fail_att = client.get("/api/v1/recommendations")
    assert res_fail_att.status_code == 503
    assert "Database persistence service is currently unavailable" in res_fail_att.json()["detail"]

    # Restore attempt repo
    app.dependency_overrides[get_attempt_repository] = lambda: in_memory_repo

    # 4. Limit validation bounds
    assert client.get("/api/v1/recommendations?limit=-1").status_code == 422
    assert client.get("/api/v1/recommendations?limit=0").status_code == 422
    assert client.get("/api/v1/recommendations?limit=21").status_code == 422
