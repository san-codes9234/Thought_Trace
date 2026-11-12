"""Unit tests for Problem and Attempt repository implementations."""
import pytest

from backend.app.repositories.in_memory_attempt_repository import InMemoryAttemptRepository
from backend.app.repositories.problem_repository import CuratedProblemRepository
from backend.app.schemas.attempt import (
    AIAssistanceLevel,
    AttemptCreateRequest,
    AttemptStatus,
    AttemptUpdateRequest,
    SubmissionOutcome,
)
from backend.app.schemas.problem import ProblemDifficulty


# ==============================================================================
# 1. Problem Catalog Repository Tests
# ==============================================================================

def test_problem_repository_get_all_and_pagination():
    """Verify listing, pagination, and total count from problem repository."""
    repo = CuratedProblemRepository()

    # Get problems (limit=50 covers first 50 of 100 seed problems)
    items, total = repo.get_all(limit=50)
    assert total == 100
    assert len(items) == 50

    # Test pagination
    page_1, total_1 = repo.get_all(limit=5, offset=0)
    assert total_1 == 100
    assert len(page_1) == 5

    page_2, total_2 = repo.get_all(limit=5, offset=5)
    assert total_2 == 100
    assert len(page_2) == 5
    assert page_1[0].id != page_2[0].id


def test_problem_repository_filtering_by_difficulty_and_skill():
    """Verify catalog filtering by difficulty and mapped skillId."""
    repo = CuratedProblemRepository()

    # Filter by easy
    easy_items, easy_total = repo.get_all(difficulty=ProblemDifficulty.EASY)
    assert easy_total > 0
    assert all(p.difficulty == ProblemDifficulty.EASY for p in easy_items)

    # Filter by skill
    two_pointer_items, tp_total = repo.get_all(skill_id="skill_two_pointers")
    assert tp_total > 0
    for p in two_pointer_items:
        assert any(m.skill_id == "skill_two_pointers" for m in p.skill_mappings)


def test_problem_repository_get_by_id():
    """Verify lookup by ID for existing and non-existing problems."""
    repo = CuratedProblemRepository()

    prob = repo.get_by_id("prob_two_sum")
    assert prob is not None
    assert prob.title == "Two Sum"

    # Unknown ID returns None
    missing = repo.get_by_id("prob_non_existent")
    assert missing is None


# ==============================================================================
# 2. In-Memory Attempt Repository Tests (Student Data Isolation)
# ==============================================================================

def test_in_memory_attempt_create_and_tenant_isolation():
    """Confirm attempt creation, server ID generation, and cross-student read denial."""
    repo = InMemoryAttemptRepository()

    student_a = "usr_student_alpha"
    student_b = "usr_student_beta"

    # Student A creates attempt
    create_req = AttemptCreateRequest(problemId="prob_two_sum")
    attempt_a = repo.create(student_id=student_a, create_data=create_req)

    assert attempt_a.id.startswith("att_")
    assert attempt_a.student_id == student_a
    assert attempt_a.problem_id == "prob_two_sum"
    assert attempt_a.status == AttemptStatus.IN_PROGRESS
    assert attempt_a.outcome == SubmissionOutcome.UNVERIFIED
    assert attempt_a.elapsed_time_seconds == 0
    assert len(attempt_a.events) == 1
    assert attempt_a.events[0].event_type == "started"

    # Student A can retrieve their attempt
    fetched_a = repo.get_by_id(student_id=student_a, attempt_id=attempt_a.id)
    assert fetched_a is not None
    assert fetched_a.id == attempt_a.id

    # CROSS-STUDENT ACCESS DENIAL: Student B cannot retrieve Student A's attempt
    denied = repo.get_by_id(student_id=student_b, attempt_id=attempt_a.id)
    assert denied is None, "Student B must not be able to read Student A's attempt!"

    # Unknown attempt returns None
    assert repo.get_by_id(student_id=student_a, attempt_id="att_unknown") is None


def test_in_memory_attempt_update_and_ownership_enforcement():
    """Confirm attempt update enforces ownership and completion semantics."""
    repo = InMemoryAttemptRepository()

    student_a = "usr_student_alpha"
    student_b = "usr_student_beta"

    attempt = repo.create(student_id=student_a, create_data=AttemptCreateRequest(problemId="prob_two_sum"))

    # Student B cannot update Student A's attempt
    denied_update = repo.update(
        student_id=student_b,
        attempt_id=attempt.id,
        update_data=AttemptUpdateRequest(elapsedTimeSeconds=300),
    )
    assert denied_update is None, "Student B must not be allowed to update Student A's attempt!"

    # Student A successfully updates progress
    updated = repo.update(
        student_id=student_a,
        attempt_id=attempt.id,
        update_data=AttemptUpdateRequest(
            status=AttemptStatus.COMPLETED,
            outcome=SubmissionOutcome.ACCEPTED,
            elapsedTimeSeconds=450,
            activeTimeSeconds=400,
            failedSubmissions=0,  # Explicitly 0 (passed on first try)
            confidenceRating=4,
            perceivedDifficultyRating=2,
            aiAssistanceLevel=AIAssistanceLevel.CONCEPTUAL_HINT,
            studentNotes="Used hash map lookup.",
        ),
    )
    assert updated is not None
    assert updated.status == AttemptStatus.COMPLETED
    assert updated.outcome == SubmissionOutcome.ACCEPTED
    assert updated.elapsed_time_seconds == 450
    assert updated.active_time_seconds == 400
    assert updated.failed_submissions == 0
    assert updated.confidence_rating == 4
    assert updated.perceived_difficulty_rating == 2
    assert updated.completed_at is not None
    assert len(updated.events) == 2
    assert updated.events[-1].event_type == "completed"


def test_in_memory_attempt_timing_invariant_validation():
    """Confirm activeTimeSeconds exceeding existing elapsedTimeSeconds is rejected."""
    repo = InMemoryAttemptRepository()
    student = "usr_student_test"

    attempt = repo.create(student_id=student, create_data=AttemptCreateRequest(problemId="prob_two_sum"))

    # Update elapsed time to 300
    repo.update(student_id=student, attempt_id=attempt.id, update_data=AttemptUpdateRequest(elapsedTimeSeconds=300))

    # Updating active time to 500 (exceeding 300) must raise ValueError
    with pytest.raises(ValueError) as exc_info:
        repo.update(
            student_id=student,
            attempt_id=attempt.id,
            update_data=AttemptUpdateRequest(activeTimeSeconds=500),
        )
    assert "cannot exceed elapsedTimeSeconds" in str(exc_info.value)


def test_in_memory_attempt_abandonment_preserves_outcome():
    """Confirm abandoned attempt does not coerce outcome to wrong_answer."""
    repo = InMemoryAttemptRepository()
    student = "usr_student_test"

    attempt = repo.create(student_id=student, create_data=AttemptCreateRequest(problemId="prob_two_sum"))

    abandoned = repo.update(
        student_id=student,
        attempt_id=attempt.id,
        update_data=AttemptUpdateRequest(
            status=AttemptStatus.ABANDONED,
            elapsedTimeSeconds=120,
        ),
    )
    assert abandoned is not None
    assert abandoned.status == AttemptStatus.ABANDONED
    # Outcome must remain unverified, NOT forced to wrong_answer
    assert abandoned.outcome == SubmissionOutcome.UNVERIFIED
    assert len(abandoned.events) == 2
    assert abandoned.events[-1].event_type == "abandoned"


def test_in_memory_attempt_list_strictly_scoped_to_student():
    """Confirm list_by_student returns only the requested student's attempts."""
    repo = InMemoryAttemptRepository()

    student_a = "usr_student_alpha"
    student_b = "usr_student_beta"

    # Student A has 3 attempts
    repo.create(student_id=student_a, create_data=AttemptCreateRequest(problemId="prob_two_sum"))
    repo.create(student_id=student_a, create_data=AttemptCreateRequest(problemId="prob_contains_duplicate"))
    repo.create(student_id=student_a, create_data=AttemptCreateRequest(problemId="prob_valid_anagram"))

    # Student B has 1 attempt
    repo.create(student_id=student_b, create_data=AttemptCreateRequest(problemId="prob_two_sum"))

    items_a, total_a = repo.list_by_student(student_id=student_a)
    assert total_a == 3
    assert len(items_a) == 3
    assert all(a.student_id == student_a for a in items_a)

    items_b, total_b = repo.list_by_student(student_id=student_b)
    assert total_b == 1
    assert len(items_b) == 1
    assert items_b[0].student_id == student_b
