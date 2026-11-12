"""Unit tests for the assessment simulator selection and summary calculations."""
from backend.app.core.assessment_simulator import (
    calculate_assessment_summary,
    resolve_default_difficulty_mix,
    select_assessment_problems,
)
from backend.app.data.problems import SEED_PROBLEMS
from backend.app.schemas.assessment import (
    AssessmentProblemSelection,
    AssessmentProblemSubmission,
)
from backend.app.schemas.attempt import AIAssistanceLevel, SubmissionOutcome


def test_resolve_default_difficulty_mix():
    """Verify default difficulty distribution across problem counts."""
    assert resolve_default_difficulty_mix(1) == {"medium": 1}
    assert resolve_default_difficulty_mix(2) == {"easy": 1, "medium": 1}
    assert resolve_default_difficulty_mix(3) == {"easy": 1, "medium": 2}
    assert resolve_default_difficulty_mix(4) == {"easy": 1, "medium": 2, "hard": 1}
    assert resolve_default_difficulty_mix(5) == {"easy": 1, "medium": 3, "hard": 1}


def test_select_assessment_problems_deduplication_and_count():
    """Verify selecting 3 problems guarantees exactly 3 unique problems matching difficulty mix."""
    selections = select_assessment_problems(
        problems=SEED_PROBLEMS,
        problem_count=3,
        difficulty_mix={"easy": 1, "medium": 2},
    )
    assert len(selections) == 3
    ids = [s.problem_id for s in selections]
    assert len(set(ids)) == 3  # Strictly zero duplicates

    difficulties = [s.difficulty for s in selections]
    assert difficulties.count("easy") == 1
    assert difficulties.count("medium") == 2


def test_select_assessment_problems_avoids_recently_attempted():
    """Verify problem selection prioritizes unattempted problems over recent ones."""
    # Find all easy problems
    easy_probs = [p for p in SEED_PROBLEMS if p.difficulty.value == "easy"]
    first_easy_id = easy_probs[0].id

    # Mark first easy problem as recently attempted
    selections = select_assessment_problems(
        problems=SEED_PROBLEMS,
        problem_count=1,
        difficulty_mix={"easy": 1},
        recent_attempted_problem_ids={first_easy_id},
    )
    assert len(selections) == 1
    assert selections[0].problem_id != first_easy_id


def test_calculate_assessment_summary_accurately_aggregates():
    """Verify objective analytics calculation from problem submissions."""
    selections = [
        AssessmentProblemSelection(
            problemId="prob_1",
            problemTitle="Problem One",
            primarySkillId="skill_arrays_hashing",
            primarySkillName="Arrays & Hash Tables",
            difficulty="easy",
            normalizedDifficulty=1.2,
            selectionReason="Test easy",
            orderIndex=1,
        ),
        AssessmentProblemSelection(
            problemId="prob_2",
            problemTitle="Problem Two",
            primarySkillId="skill_two_pointers",
            primarySkillName="Two Pointers",
            difficulty="medium",
            normalizedDifficulty=2.2,
            selectionReason="Test medium",
            orderIndex=2,
        ),
    ]

    submissions = {
        "prob_1": AssessmentProblemSubmission(
            problemId="prob_1",
            outcome=SubmissionOutcome.ACCEPTED,
            activeTimeSeconds=720,  # 12 min
            confidenceRating=5,
            aiAssistanceLevel=AIAssistanceLevel.NONE,
        ),
        "prob_2": AssessmentProblemSubmission(
            problemId="prob_2",
            outcome=SubmissionOutcome.WRONG_ANSWER,
            activeTimeSeconds=1200,  # 20 min
            confidenceRating=2,
            aiAssistanceLevel=AIAssistanceLevel.NONE,
        ),
    }

    summary = calculate_assessment_summary(
        problem_selections=selections,
        submissions=submissions,
        duration_minutes=60,
        started_at_iso="2026-11-09T10:00:00Z",
        completed_at_iso="2026-11-09T10:35:00Z",
    )

    assert summary.total_problems == 2
    assert summary.attempted_problems == 2
    assert summary.completed_problems == 2
    assert summary.accepted_count == 1
    assert summary.unsuccessful_count == 1
    assert summary.independent_count == 2
    assert summary.ai_assisted_count == 0
    assert summary.total_time_spent_seconds == 1920
    assert summary.is_time_expired is False

    # Skill breakdown
    assert "skill_two_pointers" in summary.weak_skills_identified
    assert "skill_arrays_hashing" not in summary.weak_skills_identified

    # Difficulty breakdown
    assert summary.difficulty_breakdown["easy"]["total"] == 1
    assert summary.difficulty_breakdown["easy"]["accepted"] == 1
    assert summary.difficulty_breakdown["medium"]["total"] == 1
    assert summary.difficulty_breakdown["medium"]["accepted"] == 0


def test_calculate_assessment_summary_detects_wall_clock_expiration():
    """Verify is_time_expired is True when wall clock elapsed time exceeds allotted duration, even if active time is low."""
    selections = [
        AssessmentProblemSelection(
            problemId="prob_1",
            problemTitle="Problem One",
            primarySkillId="skill_arrays_hashing",
            primarySkillName="Arrays & Hash Tables",
            difficulty="easy",
            normalizedDifficulty=1.2,
            selectionReason="Test easy",
            orderIndex=1,
        ),
    ]

    submissions = {
        "prob_1": AssessmentProblemSubmission(
            problemId="prob_1",
            outcome=SubmissionOutcome.ACCEPTED,
            activeTimeSeconds=300,  # Only 5 minutes active
            confidenceRating=5,
            aiAssistanceLevel=AIAssistanceLevel.NONE,
        ),
    }

    # Started at 10:00, completed at 10:45 with a 30-minute duration limit -> expired!
    summary = calculate_assessment_summary(
        problem_selections=selections,
        submissions=submissions,
        duration_minutes=30,
        started_at_iso="2026-11-09T10:00:00Z",
        completed_at_iso="2026-11-09T10:45:00Z",
    )

    assert summary.is_time_expired is True
    assert summary.total_time_spent_seconds == 300

