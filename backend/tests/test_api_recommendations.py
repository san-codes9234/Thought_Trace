"""Route-level integration and security tests for GET /api/v1/recommendations.

Validates:
1. Unauthenticated request rejection.
2. Recommendations generated for the authenticated student.
3. Student identity cannot be spoofed.
4. Attempt retrieval is scoped to the verified student.
5. A student with no attempts receives diagnostic-baseline recommendations without false prerequisite-reinforcement claims.
6. A demonstrated prerequisite gap recommends a problem mapped to the prerequisite itself.
7. No recommendation references a missing, archived, or incorrectly mapped problem.
8. Empty or insufficient catalog results are handled safely.
9. Repository or knowledge reconstruction failures do not return fabricated successful results.
10. Response schema, camelCase serialization, ordering, and limits.
11. Repeated requests do not mutate attempts or persisted data.
12. Existing BKT and attempt APIs remain compatible.
"""
from typing import List
from unittest.mock import MagicMock
import pytest
from fastapi.testclient import TestClient

from backend.app.data.problems import SEED_PROBLEMS, SEED_PROBLEMS_MAP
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

def test_recommendations_rejects_unauthenticated_requests(client: TestClient):
    """Ensure GET /api/v1/recommendations requires a valid Bearer token."""
    app.dependency_overrides.pop(get_current_user, None)

    response = client.get("/api/v1/recommendations")
    assert response.status_code == 401
    assert "Missing Authorization header" in response.text


# ==============================================================================
# 2. Recommendations Generated for Authenticated Student
# ==============================================================================

def test_recommendations_generated_for_authenticated_student(
    client: TestClient,
    in_memory_repo: InMemoryAttemptRepository,
    auth_student_a: UserClaims,
):
    """Ensure recommendations are generated and attributed strictly to the authenticated caller."""
    response = client.get("/api/v1/recommendations")
    assert response.status_code == 200

    data = response.json()
    assert "items" in data
    assert "total" in data
    assert data["total"] > 0
    assert len(data["items"]) == data["total"]

    for rec in data["items"]:
        assert rec["studentId"] == auth_student_a.uid
        assert rec["status"] == RecommendationStatus.PENDING.value
        assert rec["problemId"] in SEED_PROBLEMS_MAP
        assert len(rec["targetSkillIds"]) == 1
        assert rec["targetSkillIds"][0] in SUPPORTED_SKILLS_MAP


# ==============================================================================
# 3. Student Identity Cannot Be Spoofed
# ==============================================================================

def test_student_identity_cannot_be_spoofed_via_query_params(
    client: TestClient,
    in_memory_repo: InMemoryAttemptRepository,
    auth_student_a: UserClaims,
):
    """Ensure attacker cannot pass client-supplied student IDs via query parameters."""
    response = client.get("/api/v1/recommendations?student_id=usr_attacker&studentId=usr_attacker")
    assert response.status_code == 200

    data = response.json()
    for rec in data["items"]:
        # Identity must remain strictly tied to verified token claim
        assert rec["studentId"] == auth_student_a.uid
        assert rec["studentId"] != "usr_attacker"


# ==============================================================================
# 4. Attempt Retrieval Scoped to Verified Student
# ==============================================================================

def test_attempt_retrieval_scoped_to_verified_student(
    client: TestClient,
    in_memory_repo: InMemoryAttemptRepository,
    auth_student_b: UserClaims,
):
    """Ensure Student Alpha never inherits or sees recommendations influenced by Student Beta's attempts."""
    # Student Beta attempts two-pointer problems with failures (creating low mastery)
    for _ in range(3):
        att = in_memory_repo.create(
            student_id=auth_student_b.uid,
            create_data=AttemptCreateRequest(problem_id="prob_two_sum_ii"),
        )
        in_memory_repo.update(
            student_id=auth_student_b.uid,
            attempt_id=att.id,
            update_data=AttemptUpdateRequest(
                status=AttemptStatus.COMPLETED,
                outcome=SubmissionOutcome.WRONG_ANSWER,
                elapsed_time_seconds=300,
            ),
        )

    # Caller is Student Alpha with zero attempts
    claims_a = UserClaims(uid="usr_student_alpha", email="alpha@thoughttrace.dev", email_verified=True)
    app.dependency_overrides[get_current_user] = lambda: claims_a

    response = client.get("/api/v1/recommendations")
    assert response.status_code == 200

    data = response.json()
    # Student Alpha has zero attempts, so all items must be DIAGNOSTIC_BASELINE
    for rec in data["items"]:
        assert rec["studentId"] == "usr_student_alpha"
        assert rec["reasonCodes"] == [RecommendationReasonCode.DIAGNOSTIC_BASELINE.value]

    # Student Beta's knowledge gap on Two Pointers must NOT be present as a knowledge gap for Alpha
    first_rec = data["items"][0]
    assert first_rec["targetSkillIds"] == ["skill_arrays_hashing"]  # Foundational ordering


# ==============================================================================
# 5. Zero-Attempt Student Diagnostic Baseline Integrity
# ==============================================================================

def test_unassessed_student_receives_diagnostic_baseline_without_false_prereqs(
    client: TestClient,
    in_memory_repo: InMemoryAttemptRepository,
    auth_student_a: UserClaims,
):
    """Ensure a student with zero observations never receives PREREQUISITE_REINFORCEMENT."""
    response = client.get("/api/v1/recommendations")
    assert response.status_code == 200

    data = response.json()
    assert data["total"] > 0
    for rec in data["items"]:
        assert RecommendationReasonCode.PREREQUISITE_REINFORCEMENT.value not in rec["reasonCodes"]
        assert rec["reasonCodes"] == [RecommendationReasonCode.DIAGNOSTIC_BASELINE.value]
        assert "reinforcing foundational" not in rec["rationale"]
        assert "not been assessed yet" in rec["rationale"]


# ==============================================================================
# 6. Demonstrated Prerequisite Gap Attribution
# ==============================================================================

def test_demonstrated_prerequisite_gap_recommends_prerequisite_problem(
    client: TestClient,
    in_memory_repo: InMemoryAttemptRepository,
    auth_student_a: UserClaims,
):
    """When a foundational prerequisite has a demonstrated gap, it is recommended directly with its own mapped problem."""
    student_id = auth_student_a.uid

    # 1. Prerequisite skill (Arrays & Hashing) attempted with failures -> low mastery
    for _ in range(2):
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

    # 2. Downstream skill (Two Pointers) also attempted with failures
    for _ in range(2):
        att = in_memory_repo.create(
            student_id=student_id,
            create_data=AttemptCreateRequest(problem_id="prob_two_sum_ii"),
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

    response = client.get("/api/v1/recommendations")
    assert response.status_code == 200

    data = response.json()
    items = data["items"]
    assert len(items) >= 2

    # Top recommendation must target the foundational prerequisite (Arrays & Hashing)
    top_rec = items[0]
    assert top_rec["targetSkillIds"] == ["skill_arrays_hashing"]
    assert RecommendationReasonCode.PREREQUISITE_REINFORCEMENT.value in top_rec["reasonCodes"]
    assert RecommendationReasonCode.KNOWLEDGE_GAP_DETECTED.value in top_rec["reasonCodes"]

    # Problem assigned to top rec must be mapped to Arrays & Hashing
    prob_def = SEED_PROBLEMS_MAP[top_rec["problemId"]]
    mapped_skills = [m.skill_id for m in prob_def.skill_mappings]
    assert "skill_arrays_hashing" in mapped_skills

    # Rationale explains the foundational prerequisite and evidence
    assert "Strengthen foundational Arrays & Hash-Map Lookups before advancing in Two-Pointer Technique" in top_rec["rationale"]
    assert prob_def.title in top_rec["rationale"]

    # Downstream recommendation for Two Pointers must have KNOWLEDGE_GAP_DETECTED only
    downstream_rec = next(r for r in items if r["targetSkillIds"] == ["skill_two_pointers"])
    assert downstream_rec["reasonCodes"] == [RecommendationReasonCode.KNOWLEDGE_GAP_DETECTED.value]
    assert RecommendationReasonCode.PREREQUISITE_REINFORCEMENT.value not in downstream_rec["reasonCodes"]


# ==============================================================================
# 7. No Recommendation References Missing, Inactive, or Unmapped Problems
# ==============================================================================

def test_no_recommendation_references_missing_or_archived_problem(
    client: TestClient,
    in_memory_repo: InMemoryAttemptRepository,
    auth_student_a: UserClaims,
):
    """Ensure every recommended problem is active, exists in the seed catalog, and maps to the target skill."""
    response = client.get("/api/v1/recommendations?limit=10")
    assert response.status_code == 200

    data = response.json()
    for rec in data["items"]:
        prob_id = rec["problemId"]
        assert prob_id in SEED_PROBLEMS_MAP
        prob_def = SEED_PROBLEMS_MAP[prob_id]
        assert prob_def.status == ProblemStatus.ACTIVE

        # Must have valid mapping to the target skill
        target_skill = rec["targetSkillIds"][0]
        mapped_skills = {m.skill_id for m in prob_def.skill_mappings}
        assert target_skill in mapped_skills


# ==============================================================================
# 8. Empty Problem Catalog Handled Safely
# ==============================================================================

def test_empty_problem_catalog_handled_safely(
    client: TestClient,
    in_memory_repo: InMemoryAttemptRepository,
    auth_student_a: UserClaims,
):
    """Ensure an empty problem catalog returns an empty list cleanly without raising unhandled errors."""
    empty_problem_repo = CuratedProblemRepository(problems=[])
    app.dependency_overrides[get_problem_repository] = lambda: empty_problem_repo

    response = client.get("/api/v1/recommendations")
    assert response.status_code == 200

    data = response.json()
    assert data["items"] == []
    assert data["total"] == 0


# ==============================================================================
# 9. Repository Failure Returns 503 Without Fabricated Results
# ==============================================================================

def test_attempt_repository_failure_returns_503(
    client: TestClient,
    auth_student_a: UserClaims,
):
    """Ensure repository failures return 503 Service Unavailable without returning fabricated results."""
    failing_repo = MagicMock()
    failing_repo.list_by_student.side_effect = Exception("Firestore connection refused")
    app.dependency_overrides[get_attempt_repository] = lambda: failing_repo

    response = client.get("/api/v1/recommendations")
    assert response.status_code == 503

    err_data = response.json()
    assert "Database persistence service is currently unavailable" in err_data["detail"]


def test_problem_repository_failure_returns_503(
    client: TestClient,
    in_memory_repo: InMemoryAttemptRepository,
    auth_student_a: UserClaims,
):
    """Ensure problem repository failures return 503 Service Unavailable."""
    failing_problem_repo = MagicMock()
    failing_problem_repo.get_all.side_effect = Exception("Catalog storage unreadable")
    app.dependency_overrides[get_problem_repository] = lambda: failing_problem_repo

    response = client.get("/api/v1/recommendations")
    assert response.status_code == 503

    err_data = response.json()
    assert "Problem catalog service is currently unavailable" in err_data["detail"]


# ==============================================================================
# 10. Response Schema, CamelCase Serialization, Ordering, and Limits
# ==============================================================================

def test_response_schema_camelcase_serialization_and_limits(
    client: TestClient,
    in_memory_repo: InMemoryAttemptRepository,
    auth_student_a: UserClaims,
):
    """Validate camelCase field serialization, limit parameter enforcement, and priority ordering."""
    # Test limit=3
    response = client.get("/api/v1/recommendations?limit=3")
    assert response.status_code == 200

    data = response.json()
    assert data["total"] == 3
    assert len(data["items"]) == 3

    # Check exact camelCase wire keys
    expected_keys = {
        "id",
        "studentId",
        "problemId",
        "assessmentProfileId",
        "reasonCodes",
        "targetSkillIds",
        "rationale",
        "priorityScore",
        "status",
        "createdAt",
        "actedAt",
    }
    for item in data["items"]:
        assert expected_keys.issubset(set(item.keys()))

    # Verify descending priority score ordering
    priorities = [item["priorityScore"] for item in data["items"]]
    assert priorities == sorted(priorities, reverse=True)

    # Test limit bounds validation (1 <= limit <= 20)
    invalid_low = client.get("/api/v1/recommendations?limit=0")
    assert invalid_low.status_code == 422

    invalid_high = client.get("/api/v1/recommendations?limit=25")
    assert invalid_high.status_code == 422


# ==============================================================================
# 11. Repeated Requests Do Not Mutate Data (Idempotency)
# ==============================================================================

def test_repeated_requests_do_not_mutate_attempts_or_knowledge(
    client: TestClient,
    in_memory_repo: InMemoryAttemptRepository,
    auth_student_a: UserClaims,
):
    """Ensure GET /api/v1/recommendations is strictly read-only and causes zero side effects."""
    initial_attempt_count = len(in_memory_repo._attempts)

    # Perform 3 sequential GET requests
    responses = [client.get("/api/v1/recommendations") for _ in range(3)]

    for r in responses:
        assert r.status_code == 200

    # Underlying repository must be completely untouched
    assert len(in_memory_repo._attempts) == initial_attempt_count

    # Deterministic output stability across calls
    items_0 = responses[0].json()["items"]
    items_1 = responses[1].json()["items"]
    items_2 = responses[2].json()["items"]

    # Problem IDs and target skills must match identically
    assert [x["problemId"] for x in items_0] == [x["problemId"] for x in items_1] == [x["problemId"] for x in items_2]
    assert [x["id"] for x in items_0] == [x["id"] for x in items_1] == [x["id"] for x in items_2]


# ==============================================================================
# 12. Existing BKT and Attempt APIs Remain Fully Compatible
# ==============================================================================

def test_bkt_and_attempt_apis_remain_compatible(
    client: TestClient,
    in_memory_repo: InMemoryAttemptRepository,
    auth_student_a: UserClaims,
):
    """Ensure registering recommendations_router has not broken knowledge or attempt endpoints."""
    # Knowledge endpoint
    k_resp = client.get("/api/v1/knowledge/me")
    assert k_resp.status_code == 200
    assert len(k_resp.json()["states"]) == 10

    # Attempts endpoint
    a_resp = client.get("/api/v1/attempts")
    assert a_resp.status_code == 200
    assert "items" in a_resp.json()

    # Problems endpoint
    p_resp = client.get("/api/v1/problems")
    assert p_resp.status_code == 200
    assert p_resp.json()["total"] == 100
