"""Comprehensive edge case and safety tests for Timed Assessment Simulator."""
from datetime import datetime, timezone
import pytest
from starlette.testclient import TestClient

from backend.app.core.rate_limit import limiter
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
from backend.app.repositories.sqlite_assessment_repository import SqliteAssessmentRepository
from backend.app.schemas.assessment import AssessmentStatus
from backend.app.schemas.auth import UserClaims


@pytest.fixture
def auth_student_alpha():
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
    limiter.reset()
    in_mem_attempts = InMemoryAttemptRepository()
    in_mem_assessments = InMemoryAssessmentRepository()
    app.dependency_overrides[get_attempt_repository] = lambda: in_mem_attempts
    app.dependency_overrides[get_assessment_repository] = lambda: in_mem_assessments
    yield
    app.dependency_overrides.pop(get_attempt_repository, None)
    app.dependency_overrides.pop(get_assessment_repository, None)
    reset_in_memory_attempt_repository_singleton()
    reset_assessment_repository_singletons()
    limiter.reset()


def test_assessment_create_validation_bounds(client: TestClient, auth_student_alpha: UserClaims):
    """Verify bounds validation on durationMinutes and problemCount."""
    headers = {"Authorization": "Bearer token_alpha"}

    # Duration < 15 is rejected
    r1 = client.post(
        "/api/v1/assessments",
        json={"durationMinutes": 10, "problemCount": 2},
        headers=headers,
    )
    assert r1.status_code == 422

    # Duration > 180 is rejected
    r2 = client.post(
        "/api/v1/assessments",
        json={"durationMinutes": 200, "problemCount": 2},
        headers=headers,
    )
    assert r2.status_code == 422

    # Problem count < 1 is rejected
    r3 = client.post(
        "/api/v1/assessments",
        json={"durationMinutes": 60, "problemCount": 0},
        headers=headers,
    )
    assert r3.status_code == 422

    # Problem count > 5 is rejected
    r4 = client.post(
        "/api/v1/assessments",
        json={"durationMinutes": 60, "problemCount": 6},
        headers=headers,
    )
    assert r4.status_code == 422


def test_submission_validation_bounds(client: TestClient, auth_student_alpha: UserClaims):
    """Verify validation on problem submissions."""
    headers = {"Authorization": "Bearer token_alpha"}
    start_resp = client.post(
        "/api/v1/assessments",
        json={"durationMinutes": 60, "problemCount": 2},
        headers=headers,
    )
    assert start_resp.status_code == 201
    asmt_id = start_resp.json()["id"]
    valid_prob_id = start_resp.json()["problemIds"][0]

    # Negative activeTimeSeconds rejected
    r1 = client.post(
        f"/api/v1/assessments/{asmt_id}/submit-problem",
        json={
            "problemId": valid_prob_id,
            "outcome": "accepted",
            "activeTimeSeconds": -10,
            "confidenceRating": 3,
        },
        headers=headers,
    )
    assert r1.status_code == 422

    # Confidence rating < 1 rejected
    r2 = client.post(
        f"/api/v1/assessments/{asmt_id}/submit-problem",
        json={
            "problemId": valid_prob_id,
            "outcome": "accepted",
            "activeTimeSeconds": 60,
            "confidenceRating": 0,
        },
        headers=headers,
    )
    assert r2.status_code == 422

    # Confidence rating > 5 rejected
    r3 = client.post(
        f"/api/v1/assessments/{asmt_id}/submit-problem",
        json={
            "problemId": valid_prob_id,
            "outcome": "accepted",
            "activeTimeSeconds": 60,
            "confidenceRating": 6,
        },
        headers=headers,
    )
    assert r3.status_code == 422

    # Problem not in assessment rejected
    r4 = client.post(
        f"/api/v1/assessments/{asmt_id}/submit-problem",
        json={
            "problemId": "prob_nonexistent_xyz",
            "outcome": "accepted",
            "activeTimeSeconds": 60,
            "confidenceRating": 4,
        },
        headers=headers,
    )
    assert r4.status_code == 400


def test_state_transitions_cannot_cross_abandon_and_complete(client: TestClient, auth_student_alpha: UserClaims):
    """Verify lifecycle state transitions between completed and abandoned are strictly guarded."""
    headers = {"Authorization": "Bearer token_alpha"}

    # 1. Create and complete an assessment
    start_resp = client.post(
        "/api/v1/assessments",
        json={"durationMinutes": 30, "problemCount": 1},
        headers=headers,
    )
    asmt_id = start_resp.json()["id"]

    comp_resp = client.post(f"/api/v1/assessments/{asmt_id}/complete", headers=headers)
    assert comp_resp.status_code == 200
    assert comp_resp.json()["status"] == "completed"

    # Abandoning a completed assessment fails with 400
    aban_resp = client.post(f"/api/v1/assessments/{asmt_id}/abandon", headers=headers)
    assert aban_resp.status_code == 400

    # Submitting to a completed assessment fails with 400
    sub_resp = client.post(
        f"/api/v1/assessments/{asmt_id}/submit-problem",
        json={
            "problemId": start_resp.json()["problemIds"][0],
            "outcome": "accepted",
            "activeTimeSeconds": 100,
            "confidenceRating": 4,
        },
        headers=headers,
    )
    assert sub_resp.status_code == 400

    # 2. Create and abandon a second assessment
    start_resp2 = client.post(
        "/api/v1/assessments",
        json={"durationMinutes": 30, "problemCount": 1},
        headers=headers,
    )
    asmt_id2 = start_resp2.json()["id"]

    aban_resp2 = client.post(f"/api/v1/assessments/{asmt_id2}/abandon", headers=headers)
    assert aban_resp2.status_code == 200
    assert aban_resp2.json()["status"] == "abandoned"

    # Completing an abandoned assessment fails with 400
    comp_resp2 = client.post(f"/api/v1/assessments/{asmt_id2}/complete", headers=headers)
    assert comp_resp2.status_code == 400

    # Submitting to an abandoned assessment fails with 400
    sub_resp2 = client.post(
        f"/api/v1/assessments/{asmt_id2}/submit-problem",
        json={
            "problemId": start_resp2.json()["problemIds"][0],
            "outcome": "accepted",
            "activeTimeSeconds": 100,
            "confidenceRating": 4,
        },
        headers=headers,
    )
    assert sub_resp2.status_code == 400


def test_complete_with_zero_and_partial_submissions(client: TestClient, auth_student_alpha: UserClaims):
    """Verify completing an assessment with 0 submissions or partial submissions correctly calculates unattempted counts."""
    headers = {"Authorization": "Bearer token_alpha"}

    # Start 2-problem assessment
    start_resp = client.post(
        "/api/v1/assessments",
        json={"durationMinutes": 60, "problemCount": 2},
        headers=headers,
    )
    asmt_id = start_resp.json()["id"]
    prob1 = start_resp.json()["problemIds"][0]

    # Submit only Problem 1
    sub_resp = client.post(
        f"/api/v1/assessments/{asmt_id}/submit-problem",
        json={
            "problemId": prob1,
            "outcome": "accepted",
            "activeTimeSeconds": 900,
            "confidenceRating": 5,
            "aiAssistanceLevel": "none",
        },
        headers=headers,
    )
    assert sub_resp.status_code == 200

    # Finalize assessment
    comp_resp = client.post(f"/api/v1/assessments/{asmt_id}/complete", headers=headers)
    assert comp_resp.status_code == 200
    summary = comp_resp.json()["summary"]

    assert summary["totalProblems"] == 2
    assert summary["completedProblems"] == 1
    assert summary["acceptedCount"] == 1
    assert summary["unattemptedCount"] == 1
    assert summary["independentCount"] == 1
    assert summary["aiAssistedCount"] == 0


def test_sqlite_assessment_repository_restart_persistence(tmp_path):
    """Verify assessment lifecycle persists cleanly to SQLite across repository re-instantiation."""
    db_file = tmp_path / "test_persistence.db"
    repo1 = SqliteAssessmentRepository(db_path=db_file)

    # 1. Create session in repo1
    from backend.app.core.assessment_simulator import select_assessment_problems
    from backend.app.data.problems import SEED_PROBLEMS
    selections = select_assessment_problems(problems=SEED_PROBLEMS, problem_count=2)
    now_iso = datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")

    from backend.app.schemas.assessment import AssessmentResponse
    asmt = AssessmentResponse(
        id="asmt_persist_01",
        studentId="usr_student_alpha",
        title="SQLite Persistence Test",
        status=AssessmentStatus.IN_PROGRESS,
        preset="standard_oa",
        durationMinutes=60,
        startedAt=now_iso,
        expiresAt=now_iso,
        problemIds=[s.problem_id for s in selections],
        problemSelections=selections,
        submittedProblemIds=[],
        createdAt=now_iso,
        updatedAt=now_iso,
    )
    created = repo1.create("usr_student_alpha", asmt)
    assert created.id == "asmt_persist_01"

    # Verify active
    assert repo1.get_active_for_student("usr_student_alpha") is not None

    # 2. Re-instantiate repo2 to simulate restart
    repo2 = SqliteAssessmentRepository(db_path=db_file)
    recovered = repo2.get_by_id("usr_student_alpha", "asmt_persist_01")
    assert recovered is not None
    assert recovered.title == "SQLite Persistence Test"
    assert recovered.status == AssessmentStatus.IN_PROGRESS
    assert len(recovered.problem_selections) == 2


def test_duplicate_problem_submission_idempotency(client: TestClient, auth_student_alpha: UserClaims):
    """Verify submitting the same assessment problem multiple times updates in-place and creates exactly one attempt."""
    headers = {"Authorization": "Bearer token_alpha"}
    start_resp = client.post(
        "/api/v1/assessments",
        json={"durationMinutes": 60, "problemCount": 2},
        headers=headers,
    )
    asmt_id = start_resp.json()["id"]
    prob1 = start_resp.json()["problemIds"][0]

    # First submission
    sub1 = client.post(
        f"/api/v1/assessments/{asmt_id}/submit-problem",
        json={
            "problemId": prob1,
            "outcome": "wrong_answer",
            "activeTimeSeconds": 300,
            "confidenceRating": 2,
            "aiAssistanceLevel": "none",
            "studentNotes": "Initial incorrect attempt",
        },
        headers=headers,
    )
    assert sub1.status_code == 200

    # Inspect attempt history
    att_resp1 = client.get("/api/v1/attempts", headers=headers)
    assert att_resp1.status_code == 200
    assert att_resp1.json()["total"] == 1
    assert att_resp1.json()["items"][0]["outcome"] == "wrong_answer"
    assert att_resp1.json()["items"][0]["studentNotes"] == "Initial incorrect attempt"

    # Second submission (e.g. double-click, retry or update) for the SAME problem
    sub2 = client.post(
        f"/api/v1/assessments/{asmt_id}/submit-problem",
        json={
            "problemId": prob1,
            "outcome": "accepted",
            "activeTimeSeconds": 450,
            "confidenceRating": 5,
            "aiAssistanceLevel": "none",
            "studentNotes": "Corrected reflection on second pass",
        },
        headers=headers,
    )
    assert sub2.status_code == 200

    # Verify attempt history still contains strictly ONE attempt, updated in place
    att_resp2 = client.get("/api/v1/attempts", headers=headers)
    assert att_resp2.status_code == 200
    assert att_resp2.json()["total"] == 1
    assert att_resp2.json()["items"][0]["outcome"] == "accepted"
    assert att_resp2.json()["items"][0]["confidenceRating"] == 5
    assert att_resp2.json()["items"][0]["studentNotes"] == "Corrected reflection on second pass"


def test_assessment_cross_user_isolation(client: TestClient, auth_student_alpha: UserClaims):
    """Verify Student B cannot access, submit to, complete, abandon, or list Student A's assessment."""
    headers_alpha = {"Authorization": "Bearer token_alpha"}
    start_resp = client.post(
        "/api/v1/assessments",
        json={"durationMinutes": 60, "problemCount": 2},
        headers=headers_alpha,
    )
    alpha_asmt_id = start_resp.json()["id"]
    alpha_prob_id = start_resp.json()["problemIds"][0]

    # Switch identity to student Beta
    beta_claims = UserClaims(
        uid="usr_student_beta",
        email="beta@thoughttrace.dev",
        email_verified=True,
    )
    app.dependency_overrides[get_current_user] = lambda: beta_claims
    headers_beta = {"Authorization": "Bearer token_beta"}

    try:
        # Beta cannot read Alpha's assessment by ID -> 404
        r_get = client.get(f"/api/v1/assessments/{alpha_asmt_id}", headers=headers_beta)
        assert r_get.status_code == 404

        # Beta cannot see Alpha's assessment as their active assessment -> 404
        r_active = client.get("/api/v1/assessments/active", headers=headers_beta)
        assert r_active.status_code == 404

        # Beta cannot submit a problem to Alpha's assessment -> 404
        r_sub = client.post(
            f"/api/v1/assessments/{alpha_asmt_id}/submit-problem",
            json={
                "problemId": alpha_prob_id,
                "outcome": "accepted",
                "activeTimeSeconds": 120,
                "confidenceRating": 4,
            },
            headers=headers_beta,
        )
        assert r_sub.status_code == 404

        # Beta cannot complete Alpha's assessment -> 404
        r_comp = client.post(f"/api/v1/assessments/{alpha_asmt_id}/complete", headers=headers_beta)
        assert r_comp.status_code == 404

        # Beta cannot abandon Alpha's assessment -> 404
        r_aban = client.post(f"/api/v1/assessments/{alpha_asmt_id}/abandon", headers=headers_beta)
        assert r_aban.status_code == 404

        # Beta listing assessments sees 0 items
        r_list = client.get("/api/v1/assessments", headers=headers_beta)
        assert r_list.status_code == 200
        assert r_list.json()["total"] == 0
        assert len(r_list.json()["items"]) == 0
    finally:
        # Restore alpha claims override
        app.dependency_overrides[get_current_user] = lambda: auth_student_alpha


def test_multiple_assessment_sessions_same_problem_distinct_attempts_and_idempotency(
    client: TestClient,
    auth_student_alpha: UserClaims,
):
    """Verify distinct assessment sessions create distinct attempts for the same problem,

    while repeated submissions within the same session update in-place idempotently.
    """
    headers = {"Authorization": "Bearer token_alpha"}

    # 1. Start Assessment Session 1
    start1 = client.post(
        "/api/v1/assessments",
        json={"durationMinutes": 30, "problemCount": 1},
        headers=headers,
    )
    assert start1.status_code == 201
    asmt1_id = start1.json()["id"]
    prob_id = start1.json()["problemIds"][0]

    # 2. First submission to Session 1
    sub1_1 = client.post(
        f"/api/v1/assessments/{asmt1_id}/submit-problem",
        json={
            "problemId": prob_id,
            "outcome": "wrong_answer",
            "activeTimeSeconds": 240,
            "confidenceRating": 2,
            "studentNotes": "Session 1 - first pass incorrect",
        },
        headers=headers,
    )
    assert sub1_1.status_code == 200

    # 3. Repeated submission to Session 1 for the SAME problem (intra-session retry)
    sub1_2 = client.post(
        f"/api/v1/assessments/{asmt1_id}/submit-problem",
        json={
            "problemId": prob_id,
            "outcome": "accepted",
            "activeTimeSeconds": 360,
            "confidenceRating": 5,
            "studentNotes": "Session 1 - corrected retry",
        },
        headers=headers,
    )
    assert sub1_2.status_code == 200

    # Verify attempt history for student has strictly 1 attempt, updated in place
    att_resp1 = client.get("/api/v1/attempts", headers=headers)
    assert att_resp1.status_code == 200
    assert att_resp1.json()["total"] == 1
    att1 = att_resp1.json()["items"][0]
    assert att1["assessmentProfileId"] == asmt1_id
    assert att1["outcome"] == "accepted"
    assert att1["confidenceRating"] == 5
    assert att1["studentNotes"] == "Session 1 - corrected retry"
    att1_id = att1["id"]

    # 4. Finalize Session 1
    comp1 = client.post(f"/api/v1/assessments/{asmt1_id}/complete", headers=headers)
    assert comp1.status_code == 200
    assert comp1.json()["status"] == "completed"

    # 5. Start Assessment Session 2 and ensure it tests the same problem
    from backend.app.dependencies.repositories import get_assessment_repository
    asmt_repo = app.dependency_overrides[get_assessment_repository]()
    start2 = client.post(
        "/api/v1/assessments",
        json={"durationMinutes": 30, "problemCount": 1},
        headers=headers,
    )
    assert start2.status_code == 201
    asmt2_id = start2.json()["id"]

    # Ensure prob_id is in Session 2 problem pool
    asmt2_obj = asmt_repo.get_by_id(auth_student_alpha.uid, asmt2_id)
    if prob_id not in asmt2_obj.problem_ids:
        updated_selections = list(asmt2_obj.problem_selections)
        updated_selections[0].problem_id = prob_id
        asmt2_obj = asmt2_obj.model_copy(
            update={
                "problem_ids": [prob_id],
                "problem_selections": updated_selections,
            }
        )
        asmt_repo.update(auth_student_alpha.uid, asmt2_obj)

    # 6. First submission to Session 2 with the SAME problem
    sub2_1 = client.post(
        f"/api/v1/assessments/{asmt2_id}/submit-problem",
        json={
            "problemId": prob_id,
            "outcome": "wrong_answer",
            "activeTimeSeconds": 180,
            "confidenceRating": 3,
            "studentNotes": "Session 2 - first pass incorrect",
        },
        headers=headers,
    )
    assert sub2_1.status_code == 200

    # Verify attempt history now has strictly TWO distinct attempts
    att_resp2 = client.get("/api/v1/attempts", headers=headers)
    assert att_resp2.status_code == 200
    assert att_resp2.json()["total"] == 2
    items_by_profile = {item["assessmentProfileId"]: item for item in att_resp2.json()["items"]}
    assert asmt1_id in items_by_profile
    assert asmt2_id in items_by_profile

    # Verify Session 1 attempt was completely preserved and not overwritten!
    assert items_by_profile[asmt1_id]["id"] == att1_id
    assert items_by_profile[asmt1_id]["outcome"] == "accepted"
    assert items_by_profile[asmt1_id]["studentNotes"] == "Session 1 - corrected retry"

    # Verify Session 2 attempt is distinct
    att2_id = items_by_profile[asmt2_id]["id"]
    assert att2_id != att1_id
    assert items_by_profile[asmt2_id]["outcome"] == "wrong_answer"
    assert items_by_profile[asmt2_id]["studentNotes"] == "Session 2 - first pass incorrect"

    # 7. Repeated submission to Session 2 (intra-session retry)
    sub2_2 = client.post(
        f"/api/v1/assessments/{asmt2_id}/submit-problem",
        json={
            "problemId": prob_id,
            "outcome": "accepted",
            "activeTimeSeconds": 300,
            "confidenceRating": 4,
            "studentNotes": "Session 2 - retry accepted",
        },
        headers=headers,
    )
    assert sub2_2.status_code == 200

    # Verify attempt history STILL has strictly 2 attempts (no duplicate in Session 2)
    att_resp3 = client.get("/api/v1/attempts", headers=headers)
    assert att_resp3.status_code == 200
    assert att_resp3.json()["total"] == 2
    items_by_profile2 = {item["assessmentProfileId"]: item for item in att_resp3.json()["items"]}

    # Session 1 still preserved
    assert items_by_profile2[asmt1_id]["id"] == att1_id
    assert items_by_profile2[asmt1_id]["studentNotes"] == "Session 1 - corrected retry"

    # Session 2 updated in-place
    assert items_by_profile2[asmt2_id]["id"] == att2_id
    assert items_by_profile2[asmt2_id]["outcome"] == "accepted"
    assert items_by_profile2[asmt2_id]["studentNotes"] == "Session 2 - retry accepted"

    # 8. Complete Session 2
    comp2 = client.post(f"/api/v1/assessments/{asmt2_id}/complete", headers=headers)
    assert comp2.status_code == 200
    assert comp2.json()["status"] == "completed"


def test_assessment_submission_abandons_unrelated_practice_active_attempt(
    client: TestClient,
    auth_student_alpha: UserClaims,
):
    """Verify that submitting an assessment problem cleanly abandons an unrelated in-progress practice attempt

    and creates a properly tagged assessment attempt with assessmentProfileId.
    """
    headers = {"Authorization": "Bearer token_alpha"}

    # 1. Start an active practice attempt on prob_two_sum
    prac_resp = client.post(
        "/api/v1/attempts",
        json={"problemId": "prob_two_sum"},
        headers=headers,
    )
    assert prac_resp.status_code == 201
    prac_att_id = prac_resp.json()["id"]
    assert prac_resp.json()["status"] == "in_progress"
    assert prac_resp.json()["assessmentProfileId"] is None

    # 2. Start an assessment session
    asmt_resp = client.post(
        "/api/v1/assessments",
        json={"durationMinutes": 30, "problemCount": 1},
        headers=headers,
    )
    assert asmt_resp.status_code == 201
    asmt_id = asmt_resp.json()["id"]

    # Ensure prob_two_sum is in assessment selections
    from backend.app.dependencies.repositories import get_assessment_repository
    asmt_repo = app.dependency_overrides[get_assessment_repository]()
    asmt_obj = asmt_repo.get_by_id(auth_student_alpha.uid, asmt_id)
    if "prob_two_sum" not in asmt_obj.problem_ids:
        updated_selections = list(asmt_obj.problem_selections)
        updated_selections[0].problem_id = "prob_two_sum"
        asmt_obj = asmt_obj.model_copy(
            update={
                "problem_ids": ["prob_two_sum"],
                "problem_selections": updated_selections,
            }
        )
        asmt_repo.update(auth_student_alpha.uid, asmt_obj)

    # 3. Submit prob_two_sum in the assessment
    sub_resp = client.post(
        f"/api/v1/assessments/{asmt_id}/submit-problem",
        json={
            "problemId": "prob_two_sum",
            "outcome": "accepted",
            "activeTimeSeconds": 240,
            "confidenceRating": 4,
            "studentNotes": "Submitted within assessment session",
        },
        headers=headers,
    )
    assert sub_resp.status_code == 200

    # 4. Verify attempt history:
    # Practice attempt was ABANDONED (not completed as assessment), and a new assessment attempt was created
    att_resp = client.get("/api/v1/attempts", headers=headers)
    assert att_resp.status_code == 200
    assert att_resp.json()["total"] == 2
    attempts_by_id = {a["id"]: a for a in att_resp.json()["items"]}

    # Practice attempt: abandoned, no assessment profile ID
    assert attempts_by_id[prac_att_id]["status"] == "abandoned"
    assert attempts_by_id[prac_att_id]["assessmentProfileId"] is None

    # Assessment attempt: completed, tagged with asmt_id
    asmt_att = [a for a in att_resp.json()["items"] if a["id"] != prac_att_id][0]
    assert asmt_att["status"] == "completed"
    assert asmt_att["outcome"] == "accepted"
    assert asmt_att["assessmentProfileId"] == asmt_id
    assert asmt_att["studentNotes"] == "Submitted within assessment session"

    # Complete the assessment cleanly
    comp = client.post(f"/api/v1/assessments/{asmt_id}/complete", headers=headers)
    assert comp.status_code == 200
    assert comp.json()["summary"]["completedProblems"] == 1
    assert comp.json()["summary"]["acceptedCount"] == 1


