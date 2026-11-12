"""Unit tests for Problem and Attempt Pydantic domain schemas and validation invariants."""
import pytest
from pydantic import ValidationError

from backend.app.schemas.attempt import (
    AIAssistanceLevel,
    AttemptCreateRequest,
    AttemptResponse,
    AttemptStatus,
    AttemptUpdateRequest,
    SubmissionOutcome,
)
from backend.app.schemas.problem import (
    ExternalPlatform,
    MappingProvenance,
    MappingRelationship,
    ProblemDifficulty,
    ProblemListResponse,
    ProblemResponse,
    ProblemSkillMappingResponse,
    ProblemStatus,
)


def test_problem_response_valid():
    """Confirm ProblemResponse validates canonical fields and supports camelCase aliases."""
    problem = ProblemResponse(
        id="prob_test_1",
        title="Test Problem",
        summary="Test algorithmic summary.",
        platform=ExternalPlatform.LEETCODE,
        externalUrl="https://leetcode.com/problems/test-problem/",
        difficulty=ProblemDifficulty.EASY,
        normalizedDifficulty=1.5,
        prerequisiteSkillIds=[],
        supportedLanguages=["python", "typescript"],
        isUrlVerified=False,
        isDevelopmentSeed=True,
        status=ProblemStatus.ACTIVE,
        createdAt="2026-10-12T00:00:00Z",
        skillMappings=[
            ProblemSkillMappingResponse(
                problemId="prob_test_1",
                skillId="skill_arrays_hashing",
                relationship=MappingRelationship.PRIMARY,
                weight=1.0,
                provenance=MappingProvenance.EXPERT_CURATED,
            )
        ],
    )
    assert problem.id == "prob_test_1"
    assert problem.normalized_difficulty == 1.5
    assert problem.is_url_verified is False
    assert problem.is_development_seed is True


def test_problem_response_invalid_enums_and_bounds():
    """Confirm invalid difficulty, platform, or normalized bounds are rejected."""
    with pytest.raises(ValidationError):
        ProblemResponse(
            id="prob_invalid",
            title="Invalid",
            summary="Invalid",
            platform="unsupported_platform",  # Invalid enum
            externalUrl="https://example.com",
            difficulty=ProblemDifficulty.EASY,
            normalizedDifficulty=1.5,
            skillMappings=[],
            isUrlVerified=False,
            isDevelopmentSeed=True,
            status=ProblemStatus.ACTIVE,
            createdAt="2026-10-12T00:00:00Z",
        )

    with pytest.raises(ValidationError):
        ProblemResponse(
            id="prob_invalid",
            title="Invalid",
            summary="Invalid",
            platform=ExternalPlatform.LEETCODE,
            externalUrl="https://example.com",
            difficulty=ProblemDifficulty.EASY,
            normalizedDifficulty=5.5,  # Exceeds max 5.0
            skillMappings=[],
            isUrlVerified=False,
            isDevelopmentSeed=True,
            status=ProblemStatus.ACTIVE,
            createdAt="2026-10-12T00:00:00Z",
        )


def test_attempt_create_rejects_extra_identity_fields():
    """Ensure client cannot supply studentId, id, or authoritative metadata in create request."""
    # Valid creation payload
    req = AttemptCreateRequest.model_validate({"problemId": "prob_two_sum"})
    assert req.problem_id == "prob_two_sum"
    assert req.assessment_profile_id is None

    # Supplying studentId must be strictly forbidden (extra="forbid")
    with pytest.raises(ValidationError) as exc_info:
        AttemptCreateRequest.model_validate(
            {"problemId": "prob_two_sum", "studentId": "spoofed_student"}
        )
    assert "extra_forbidden" in str(exc_info.value)

    # Supplying id must also be rejected
    with pytest.raises(ValidationError):
        AttemptCreateRequest.model_validate(
            {"problemId": "prob_two_sum", "id": "att_spoofed"}
        )


def test_attempt_update_rejects_extra_fields():
    """Ensure client cannot supply studentId or id in update request."""
    with pytest.raises(ValidationError) as exc_info:
        AttemptUpdateRequest.model_validate(
            {"elapsedTimeSeconds": 100, "studentId": "attacker"}
        )
    assert "extra_forbidden" in str(exc_info.value)


def test_attempt_update_time_invariants():
    """Confirm activeTimeSeconds cannot exceed elapsedTimeSeconds."""
    # Valid: active time <= elapsed time
    update = AttemptUpdateRequest(
        elapsedTimeSeconds=600,
        activeTimeSeconds=500,
    )
    assert update.elapsed_time_seconds == 600
    assert update.active_time_seconds == 500

    # Invalid: active time > elapsed time
    with pytest.raises(ValidationError) as exc_info:
        AttemptUpdateRequest(
            elapsedTimeSeconds=300,
            activeTimeSeconds=500,
        )
    assert "cannot exceed elapsedTimeSeconds" in str(exc_info.value)

    # Negative timing rejected
    with pytest.raises(ValidationError):
        AttemptUpdateRequest(elapsedTimeSeconds=-10)


def test_attempt_update_completion_semantics():
    """Confirm completed attempt requires an explicit evaluated outcome and cannot have outcome 'unverified'."""
    # Valid completion with accepted
    valid_comp = AttemptUpdateRequest(
        status=AttemptStatus.COMPLETED,
        outcome=SubmissionOutcome.ACCEPTED,
        elapsedTimeSeconds=600,
    )
    assert valid_comp.status == AttemptStatus.COMPLETED
    assert valid_comp.outcome == SubmissionOutcome.ACCEPTED

    # Valid completion with wrong_answer
    valid_comp_wa = AttemptUpdateRequest(
        status=AttemptStatus.COMPLETED,
        outcome=SubmissionOutcome.WRONG_ANSWER,
        elapsedTimeSeconds=300,
    )
    assert valid_comp_wa.status == AttemptStatus.COMPLETED
    assert valid_comp_wa.outcome == SubmissionOutcome.WRONG_ANSWER

    # Invalid: completing with missing/omitted outcome
    with pytest.raises(ValidationError) as exc_info:
        AttemptUpdateRequest(
            status=AttemptStatus.COMPLETED,
        )
    assert "requires an explicit evaluated outcome" in str(exc_info.value)

    # Invalid: completing with unverified outcome
    with pytest.raises(ValidationError) as exc_info:
        AttemptUpdateRequest(
            status=AttemptStatus.COMPLETED,
            outcome=SubmissionOutcome.UNVERIFIED,
        )
    assert "cannot be 'unverified'" in str(exc_info.value)


def test_attempt_update_in_progress_semantics():
    """Confirm in-progress attempt cannot have final evaluated outcome."""
    with pytest.raises(ValidationError) as exc_info:
        AttemptUpdateRequest(
            status=AttemptStatus.IN_PROGRESS,
            outcome=SubmissionOutcome.ACCEPTED,
        )
    assert "cannot have a final evaluated outcome" in str(exc_info.value)


def test_attempt_ratings_bounds_and_nulls():
    """Confirm confidence and perceived difficulty are bounded between 1 and 5 or null."""
    # Valid boundaries
    up = AttemptUpdateRequest(confidenceRating=1, perceivedDifficultyRating=5)
    assert up.confidence_rating == 1
    assert up.perceived_difficulty_rating == 5

    # Out of bounds
    with pytest.raises(ValidationError):
        AttemptUpdateRequest(confidenceRating=6)

    with pytest.raises(ValidationError):
        AttemptUpdateRequest(confidenceRating=0)

    with pytest.raises(ValidationError):
        AttemptUpdateRequest(perceivedDifficultyRating=6)


def test_attempt_failed_submissions_null_vs_zero_preservation():
    """Confirm failedSubmissions distinguishes between 0 (first-try pass) and None (unknown)."""
    # Explicit 0
    up_zero = AttemptUpdateRequest.model_validate({"failedSubmissions": 0})
    assert up_zero.failed_submissions == 0

    # Explicit null
    up_none = AttemptUpdateRequest.model_validate({"failedSubmissions": None})
    assert up_none.failed_submissions is None

    # Omitted (defaults to None)
    up_omitted = AttemptUpdateRequest.model_validate({})
    assert up_omitted.failed_submissions is None

    # Negative rejected
    with pytest.raises(ValidationError):
        AttemptUpdateRequest.model_validate({"failedSubmissions": -1})


def test_attempt_notes_string_length_limits():
    """Confirm character limits on AI notes (500) and student notes (1000)."""
    # AI notes > 500 chars rejected
    with pytest.raises(ValidationError):
        AttemptUpdateRequest(aiAssistanceNotes="x" * 501)

    # Student notes > 1000 chars rejected
    with pytest.raises(ValidationError):
        AttemptUpdateRequest(studentNotes="y" * 1001)
