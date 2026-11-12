"""Route-level integration and deterministic mathematical tests for GET /api/v1/knowledge/me.

Validates:
- Authentication enforcement and tenant isolation
- Pure on-demand BKT knowledge state reconstruction from complete attempt history
- Deterministic chronological ordering with attempt-ID tie-breaking
- Exclusion of ineligible attempts (in-progress, abandoned, unverified, unknown)
- Accurate analytical expected values for single and multiple observations
- Accurate handling of unobserved skills and provisional parameter defaults
- Multi-page attempt pagination without silent truncation
- Idempotency and non-mutation of underlying attempts
- Repository failure handling (503 Service Unavailable without fabricated states)
- Skill catalog parity against frontend source
"""
import math
from pathlib import Path
import re
from typing import List
from unittest.mock import MagicMock
import pytest
from fastapi.testclient import TestClient

from backend.app.core.bkt import DEFAULT_BKT_PARAMETERS, MODEL_VERSION_TAG
from backend.app.data.skills import SEED_SKILLS, SUPPORTED_SKILL_IDS, SUPPORTED_SKILLS_MAP
from backend.app.dependencies.auth import get_current_user
from backend.app.dependencies.repositories import get_attempt_repository
from backend.app.main import app
from backend.app.repositories.in_memory_attempt_repository import InMemoryAttemptRepository
from backend.app.schemas.attempt import (
    AttemptCreateRequest,
    AttemptResponse,
    AttemptStatus,
    AttemptUpdateRequest,
    SubmissionOutcome,
)
from backend.app.schemas.auth import UserClaims
from backend.app.schemas.knowledge import KnowledgeStateListResponse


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

def test_knowledge_me_rejects_unauthenticated_requests(client: TestClient):
    """Ensure GET /api/v1/knowledge/me requires valid Bearer token."""
    app.dependency_overrides.pop(get_current_user, None)

    response = client.get("/api/v1/knowledge/me")
    assert response.status_code == 401
    assert "Missing Authorization header" in response.text


# ==============================================================================
# 2. Student Evidence Isolation Tests
# ==============================================================================

def test_student_a_cannot_receive_student_b_evidence(
    client: TestClient,
    in_memory_repo: InMemoryAttemptRepository,
    auth_student_b: UserClaims,
):
    """Ensure Student A never receives or computes mastery from Student B's attempts."""
    # Student B creates and completes an accepted attempt for prob_two_sum
    att_b = in_memory_repo.create(
        student_id=auth_student_b.uid,
        create_data=AttemptCreateRequest(problem_id="prob_two_sum"),
    )
    in_memory_repo.update(
        student_id=auth_student_b.uid,
        attempt_id=att_b.id,
        update_data=AttemptUpdateRequest(
            status=AttemptStatus.COMPLETED,
            outcome=SubmissionOutcome.ACCEPTED,
            elapsed_time_seconds=600,
        ),
    )

    # Now switch caller to Student A who has zero attempts
    claims_a = UserClaims(uid="usr_student_alpha", email="alpha@thoughttrace.dev", email_verified=True)
    app.dependency_overrides[get_current_user] = lambda: claims_a

    response = client.get("/api/v1/knowledge/me")
    assert response.status_code == 200

    data = response.json()
    assert data["studentId"] == claims_a.uid

    # Verify every skill for Student A has 0 evidence
    for state in data["states"]:
        assert state["evidenceCount"] == 0
        assert math.isclose(state["masteryProbability"], DEFAULT_BKT_PARAMETERS.p_l0)
        assert state["lastAttemptId"] is None
        assert state["lastObservedAt"] is None


# ==============================================================================
# 3. Student With No Attempts Tests
# ==============================================================================

def test_student_with_no_attempts_receives_all_supported_skills(
    client: TestClient,
    in_memory_repo: InMemoryAttemptRepository,
    auth_student_a: UserClaims,
):
    """A student with no attempts receives all 10 supported skills at prior mastery with 0 evidence."""
    response = client.get("/api/v1/knowledge/me")
    assert response.status_code == 200

    data = response.json()
    assert data["studentId"] == auth_student_a.uid
    assert len(data["states"]) == len(SUPPORTED_SKILL_IDS)

    returned_skill_ids = [s["skillId"] for s in data["states"]]
    assert returned_skill_ids == SUPPORTED_SKILL_IDS

    for state in data["states"]:
        assert state["evidenceCount"] == 0
        assert math.isclose(state["masteryProbability"], 0.15)
        assert state["modelVersion"] == MODEL_VERSION_TAG
        assert state["lastAttemptId"] is None
        assert state["lastObservedAt"] is None
        assert isinstance(state["updatedAt"], str)


# ==============================================================================
# 4. Single Correct Observation Analytical Calculation Test
# ==============================================================================

def test_single_eligible_correct_observation_produces_expected_bkt_result(
    client: TestClient,
    in_memory_repo: InMemoryAttemptRepository,
    auth_student_a: UserClaims,
):
    """Validate exact BKT posterior and learning transition against independent derivation for ACCEPTED.

    Independent mathematical derivation:
    P(L_0) = 0.15, P(T) = 0.10, P(G) = 0.20, P(S) = 0.10
    Posterior:
      P(L | correct) = (0.15 * 0.90) / (0.15 * 0.90 + 0.85 * 0.20)
                     = 0.135 / (0.135 + 0.170) = 0.135 / 0.305 = 27 / 61
    Transition:
      P(L_1) = (27 / 61) + (1 - 27 / 61) * 0.10
             = (27 / 61) + (34 / 61) * 0.10 = (27 + 3.4) / 61 = 30.4 / 61
             = 152 / 305 ≈ 0.4983606557377049
    """
    attempt = in_memory_repo.create(
        student_id=auth_student_a.uid,
        create_data=AttemptCreateRequest(problem_id="prob_two_sum"),
    )
    in_memory_repo.update(
        student_id=auth_student_a.uid,
        attempt_id=attempt.id,
        update_data=AttemptUpdateRequest(
            status=AttemptStatus.COMPLETED,
            outcome=SubmissionOutcome.ACCEPTED,
            elapsed_time_seconds=300,
        ),
    )

    response = client.get("/api/v1/knowledge/me")
    assert response.status_code == 200

    data = response.json()
    states_by_skill = {s["skillId"]: s for s in data["states"]}

    # prob_two_sum maps to skill_arrays_hashing and skill_two_pointers
    for skill_id in ("skill_arrays_hashing", "skill_two_pointers"):
        state = states_by_skill[skill_id]
        assert state["evidenceCount"] == 1
        assert math.isclose(state["masteryProbability"], 152 / 305, rel_tol=1e-9)
        assert state["lastAttemptId"] == attempt.id
        assert state["lastObservedAt"] is not None


# ==============================================================================
# 5. Single Incorrect Observation Analytical Calculation Test
# ==============================================================================

def test_single_eligible_incorrect_observation_produces_expected_bkt_result(
    client: TestClient,
    in_memory_repo: InMemoryAttemptRepository,
    auth_student_a: UserClaims,
):
    """Validate exact BKT posterior and learning transition against independent derivation for WRONG_ANSWER.

    Independent mathematical derivation:
    P(L_0) = 0.15, P(T) = 0.10, P(G) = 0.20, P(S) = 0.10
    Posterior:
      P(L | incorrect) = (0.15 * 0.10) / (0.15 * 0.10 + 0.85 * 0.80)
                       = 0.015 / (0.015 + 0.680) = 0.015 / 0.695 = 3 / 139
    Transition:
      P(L_1) = (3 / 139) + (1 - 3 / 139) * 0.10
             = (3 / 139) + (136 / 139) * 0.10 = (3 + 13.6) / 139 = 16.6 / 139
             = 83 / 695 ≈ 0.11942446043165467
    """
    attempt = in_memory_repo.create(
        student_id=auth_student_a.uid,
        create_data=AttemptCreateRequest(problem_id="prob_two_sum"),
    )
    in_memory_repo.update(
        student_id=auth_student_a.uid,
        attempt_id=attempt.id,
        update_data=AttemptUpdateRequest(
            status=AttemptStatus.COMPLETED,
            outcome=SubmissionOutcome.WRONG_ANSWER,
            elapsed_time_seconds=450,
        ),
    )

    response = client.get("/api/v1/knowledge/me")
    assert response.status_code == 200

    data = response.json()
    states_by_skill = {s["skillId"]: s for s in data["states"]}

    for skill_id in ("skill_arrays_hashing", "skill_two_pointers"):
        state = states_by_skill[skill_id]
        assert state["evidenceCount"] == 1
        assert math.isclose(state["masteryProbability"], 83 / 695, rel_tol=1e-9)
        assert state["lastAttemptId"] == attempt.id
        assert state["lastObservedAt"] is not None


# ==============================================================================
# 6. Exclusion of Ineligible Attempts
# ==============================================================================

def test_ineligible_outcomes_and_in_progress_abandoned_attempts_excluded(
    client: TestClient,
    in_memory_repo: InMemoryAttemptRepository,
    auth_student_a: UserClaims,
):
    """Ensure in-progress, abandoned, unverified, and unknown attempts never update BKT."""
    # Attempt 1: In-progress
    in_memory_repo.create(
        student_id=auth_student_a.uid,
        create_data=AttemptCreateRequest(problem_id="prob_two_sum"),
    )

    # Attempt 2: Abandoned
    att2 = in_memory_repo.create(
        student_id=auth_student_a.uid,
        create_data=AttemptCreateRequest(problem_id="prob_two_sum"),
    )
    in_memory_repo.update(
        student_id=auth_student_a.uid,
        attempt_id=att2.id,
        update_data=AttemptUpdateRequest(
            status=AttemptStatus.ABANDONED,
            outcome=SubmissionOutcome.UNVERIFIED,
            elapsed_time_seconds=120,
        ),
    )

    # Attempt 3: Completed but outcome unknown
    att3 = in_memory_repo.create(
        student_id=auth_student_a.uid,
        create_data=AttemptCreateRequest(problem_id="prob_two_sum"),
    )
    in_memory_repo.update(
        student_id=auth_student_a.uid,
        attempt_id=att3.id,
        update_data=AttemptUpdateRequest(
            status=AttemptStatus.COMPLETED,
            outcome=SubmissionOutcome.UNKNOWN,
            elapsed_time_seconds=200,
        ),
    )

    response = client.get("/api/v1/knowledge/me")
    assert response.status_code == 200

    data = response.json()
    # None of the attempts should have updated any skill state
    for state in data["states"]:
        assert state["evidenceCount"] == 0
        assert math.isclose(state["masteryProbability"], 0.15)
        assert state["lastAttemptId"] is None
        assert state["lastObservedAt"] is None


# ==============================================================================
# 7. Skill Mapping Constraint Test
# ==============================================================================

def test_only_mapped_skills_receive_observations(
    client: TestClient,
    in_memory_repo: InMemoryAttemptRepository,
    auth_student_a: UserClaims,
):
    """Only skills explicitly mapped to the problem receive observations; others remain unobserved."""
    attempt = in_memory_repo.create(
        student_id=auth_student_a.uid,
        create_data=AttemptCreateRequest(problem_id="prob_two_sum"),
    )
    in_memory_repo.update(
        student_id=auth_student_a.uid,
        attempt_id=attempt.id,
        update_data=AttemptUpdateRequest(
            status=AttemptStatus.COMPLETED,
            outcome=SubmissionOutcome.ACCEPTED,
            elapsed_time_seconds=300,
        ),
    )

    response = client.get("/api/v1/knowledge/me")
    assert response.status_code == 200

    data = response.json()
    states_by_skill = {s["skillId"]: s for s in data["states"]}

    # Mapped skills receive evidence
    assert states_by_skill["skill_arrays_hashing"]["evidenceCount"] == 1
    assert states_by_skill["skill_two_pointers"]["evidenceCount"] == 1

    # Unmapped skills have zero evidence
    for unmapped_id in [
        "skill_sliding_window",
        "skill_stacks_monotonic",
        "skill_binary_search",
        "skill_linked_lists",
        "skill_trees_traversal",
        "skill_trees_bst",
        "skill_graphs_bfs_dfs",
        "skill_dp_1d",
    ]:
        state = states_by_skill[unmapped_id]
        assert state["evidenceCount"] == 0
        assert math.isclose(state["masteryProbability"], 0.15)
        assert state["lastAttemptId"] is None
        assert state["lastObservedAt"] is None


# ==============================================================================
# 8. Deterministic Equal-Timestamp Processing Test (Tie-Breaking)
# ==============================================================================

def test_equal_timestamps_processed_deterministically_with_tie_breaker(
    client: TestClient,
    in_memory_repo: InMemoryAttemptRepository,
    auth_student_a: UserClaims,
):
    """Attempts with identical timestamps are ordered deterministically using attempt.id as tie-breaker."""
    # Create two completed attempts with identical completion timestamps
    fixed_timestamp = "2026-10-12T12:00:00Z"

    # Attempt A: id "att_001_aaa", outcome ACCEPTED
    att_a = AttemptResponse(
        id="att_001_aaa",
        studentId=auth_student_a.uid,
        problemId="prob_two_sum",
        status=AttemptStatus.COMPLETED,
        outcome=SubmissionOutcome.ACCEPTED,
        elapsedTimeSeconds=300,
        events=[],
        startedAt=fixed_timestamp,
        completedAt=fixed_timestamp,
    )
    # Attempt B: id "att_002_bbb", outcome WRONG_ANSWER
    att_b = AttemptResponse(
        id="att_002_bbb",
        studentId=auth_student_a.uid,
        problemId="prob_two_sum",
        status=AttemptStatus.COMPLETED,
        outcome=SubmissionOutcome.WRONG_ANSWER,
        elapsedTimeSeconds=300,
        events=[],
        startedAt=fixed_timestamp,
        completedAt=fixed_timestamp,
    )

    # Insert in reverse alphabetical order (att_b first)
    in_memory_repo._attempts[att_b.id] = att_b
    in_memory_repo._attempts[att_a.id] = att_a

    response1 = client.get("/api/v1/knowledge/me")
    assert response1.status_code == 200
    data1 = response1.json()

    # Clear and insert in alphabetical order (att_a first)
    in_memory_repo._attempts.clear()
    in_memory_repo._attempts[att_a.id] = att_a
    in_memory_repo._attempts[att_b.id] = att_b

    response2 = client.get("/api/v1/knowledge/me")
    assert response2.status_code == 200
    data2 = response2.json()

    # The computed states must be 100% bitwise identical regardless of dictionary insertion order
    assert data1 == data2


# ==============================================================================
# 9. Complete Pagination Across Multiple Pages Test
# ==============================================================================

def test_historical_pagination_retrieves_all_required_observations(
    client: TestClient,
    in_memory_repo: InMemoryAttemptRepository,
    auth_student_a: UserClaims,
):
    """Ensure that a student with more attempts than the repository's default page size (20)
    has ALL attempts retrieved and processed into BKT knowledge states.
    """
    total_attempts_count = 35
    for i in range(total_attempts_count):
        att_id = f"att_page_test_{i:03d}"
        iso_time = f"2026-10-12T{i % 24:02d}:00:00Z"
        att = AttemptResponse(
            id=att_id,
            studentId=auth_student_a.uid,
            problemId="prob_two_sum",
            status=AttemptStatus.COMPLETED,
            outcome=SubmissionOutcome.ACCEPTED,
            elapsedTimeSeconds=100 + i,
            events=[],
            startedAt=iso_time,
            completedAt=iso_time,
        )
        in_memory_repo._attempts[att.id] = att

    response = client.get("/api/v1/knowledge/me")
    assert response.status_code == 200

    data = response.json()
    states_by_skill = {s["skillId"]: s for s in data["states"]}

    # All 35 attempts must have been processed into skill_arrays_hashing
    assert states_by_skill["skill_arrays_hashing"]["evidenceCount"] == total_attempts_count
    # Mastery should have converged very close to 1.0 after 35 consecutive successes
    assert states_by_skill["skill_arrays_hashing"]["masteryProbability"] > 0.99


# ==============================================================================
# 10. Idempotency and Non-Mutation Test
# ==============================================================================

def test_repeated_endpoint_calls_do_not_change_results_or_mutate_attempts(
    client: TestClient,
    in_memory_repo: InMemoryAttemptRepository,
    auth_student_a: UserClaims,
):
    """Repeated calls return identical results and do not mutate underlying attempt models."""
    att = in_memory_repo.create(
        student_id=auth_student_a.uid,
        create_data=AttemptCreateRequest(problem_id="prob_two_sum"),
    )
    in_memory_repo.update(
        student_id=auth_student_a.uid,
        attempt_id=att.id,
        update_data=AttemptUpdateRequest(
            status=AttemptStatus.COMPLETED,
            outcome=SubmissionOutcome.ACCEPTED,
            elapsed_time_seconds=300,
        ),
    )

    before_dump = in_memory_repo._attempts[att.id].model_dump()

    res1 = client.get("/api/v1/knowledge/me").json()
    res2 = client.get("/api/v1/knowledge/me").json()
    res3 = client.get("/api/v1/knowledge/me").json()

    assert res1 == res2 == res3

    after_dump = in_memory_repo._attempts[att.id].model_dump()
    assert before_dump == after_dump


# ==============================================================================
# 11. Historical Attempt Update Changes Subsequent State Test
# ==============================================================================

def test_updating_historical_attempt_changes_subsequent_results_correctly(
    client: TestClient,
    in_memory_repo: InMemoryAttemptRepository,
    auth_student_a: UserClaims,
):
    """Updating an attempt from in_progress to completed updates subsequent on-demand estimates."""
    att = in_memory_repo.create(
        student_id=auth_student_a.uid,
        create_data=AttemptCreateRequest(problem_id="prob_two_sum"),
    )

    # Initial query: attempt is in_progress -> evidence count 0
    res1 = client.get("/api/v1/knowledge/me").json()
    states1 = {s["skillId"]: s for s in res1["states"]}
    assert states1["skill_arrays_hashing"]["evidenceCount"] == 0

    # Complete the attempt
    in_memory_repo.update(
        student_id=auth_student_a.uid,
        attempt_id=att.id,
        update_data=AttemptUpdateRequest(
            status=AttemptStatus.COMPLETED,
            outcome=SubmissionOutcome.ACCEPTED,
            elapsed_time_seconds=300,
        ),
    )

    # Second query: on-demand computation reflects the newly completed attempt
    res2 = client.get("/api/v1/knowledge/me").json()
    states2 = {s["skillId"]: s for s in res2["states"]}
    assert states2["skill_arrays_hashing"]["evidenceCount"] == 1
    assert math.isclose(states2["skill_arrays_hashing"]["masteryProbability"], 152 / 305, rel_tol=1e-9)


# ==============================================================================
# 12. Repository Failure Handling Test
# ==============================================================================

def test_repository_failure_returns_503_not_fabricated_state(
    client: TestClient,
    auth_student_a: UserClaims,
):
    """When the attempt repository query fails, return HTTP 503 instead of fabricating an empty state."""
    failing_repo = MagicMock()
    failing_repo.list_by_student.side_effect = RuntimeError("Simulated database timeout")
    app.dependency_overrides[get_attempt_repository] = lambda: failing_repo

    response = client.get("/api/v1/knowledge/me")
    assert response.status_code == 503
    assert "Database persistence service is currently unavailable" in response.json()["detail"]


# ==============================================================================
# 13. Provisional Model Version and Schema Conformance Tests
# ==============================================================================

def test_provisional_model_version_and_unobserved_state_semantics(
    client: TestClient,
    in_memory_repo: InMemoryAttemptRepository,
    auth_student_a: UserClaims,
):
    """Verify provisional model version and unobserved state semantics."""
    response = client.get("/api/v1/knowledge/me")
    assert response.status_code == 200

    validated = KnowledgeStateListResponse.model_validate(response.json())
    assert validated.student_id == auth_student_a.uid

    for state in validated.states:
        assert state.model_version == "bkt_standard_v1"
        assert state.evidence_count == 0
        assert state.last_attempt_id is None
        assert state.last_observed_at is None
        assert math.isclose(state.mastery_probability, 0.15)


# ==============================================================================
# 14. Skill Catalog Parity Test
# ==============================================================================

def test_skill_catalog_parity_against_frontend_source():
    """Verify backend seed skills catalog has exact parity with src/data/skills.ts."""
    frontend_skills_path = Path("src/data/skills.ts")
    assert frontend_skills_path.is_file(), "Frontend skills catalog src/data/skills.ts not found!"

    content = frontend_skills_path.read_text(encoding="utf-8")

    # Extract all skill IDs from src/data/skills.ts
    frontend_ids = re.findall(r"id:\s*'([a-z0-9_]+)'", content)
    assert len(frontend_ids) == 10, f"Expected 10 skill IDs in frontend catalog, found {len(frontend_ids)}"

    assert SUPPORTED_SKILL_IDS == frontend_ids, "Backend and frontend skill IDs mismatch!"
    assert len(SEED_SKILLS) == 10

    for s_id in frontend_ids:
        assert s_id in SUPPORTED_SKILLS_MAP
        skill = SUPPORTED_SKILLS_MAP[s_id]
        assert skill["id"] == s_id
        assert len(skill["name"]) > 0
        assert len(skill["definition"]) > 0
        assert len(skill["category"]) > 0
