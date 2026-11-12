"""Comprehensive test suite for Phase 7A: Recommendation Engine Foundation.

Validates:
1. Pure, deterministic rule-based recommendation generation.
2. Unassessed student handling and topological prerequisite ordering (diagnostic_baseline).
3. Active knowledge gap detection and mastery deficit prioritization (knowledge_gap_detected).
4. Prerequisite reinforcement scaffolding when dependencies are weak (prerequisite_reinforcement).
5. Confidence building for near-mastered skills.
6. Deprioritization of solidly mastered skills (spaced_repetition).
7. Completed problem exclusion and fallback when all problems are completed.
8. Deterministic ordering and stable, anonymized recommendation IDs.
9. Catalog integrity: all problem IDs exist in SEED_PROBLEMS, all skill IDs in SUPPORTED_SKILL_IDS.
10. RecommendationConfig threshold validation and hierarchy enforcement.
11. Input validation and edge cases (empty student ID, empty problem catalog, empty states).
"""
from typing import Optional
import pytest

from backend.app.core.recommendation import (
    DEFAULT_CONFIG,
    calculate_priority_score,
    generate_recommendation_id,
    generate_recommendations,
    select_best_problem_for_skill,
)
from backend.app.data.problems import SEED_PROBLEMS, SEED_PROBLEMS_MAP
from backend.app.data.skills import SUPPORTED_SKILL_IDS, SUPPORTED_SKILLS_MAP
from backend.app.schemas.attempt import (
    AIAssistanceLevel,
    AttemptProvenance,
    AttemptResponse,
    AttemptStatus,
    SubmissionOutcome,
)
from backend.app.schemas.knowledge import KnowledgeState
from backend.app.schemas.problem import (
    ExternalPlatform,
    MappingProvenance,
    MappingRelationship,
    ProblemDifficulty,
    ProblemResponse,
    ProblemSkillMappingResponse,
    ProblemStatus,
)
from backend.app.schemas.recommendation import (
    RecommendationConfig,
    RecommendationListResponse,
    RecommendationReasonCode,
    RecommendationResponse,
    RecommendationStatus,
)


# ==============================================================================
# Helper Factories
# ==============================================================================

def make_knowledge_state(
    student_id: str,
    skill_id: str,
    mastery: float,
    evidence_count: int,
) -> KnowledgeState:
    """Helper to synthesize a valid KnowledgeState."""
    return KnowledgeState(
        studentId=student_id,
        skillId=skill_id,
        masteryProbability=mastery,
        modelVersion="bkt_standard_v1",
        evidenceCount=evidence_count,
        lastAttemptId="att_test" if evidence_count > 0 else None,
        lastObservedAt="2026-10-12T12:00:00Z" if evidence_count > 0 else None,
        updatedAt="2026-10-12T12:00:00Z",
    )


def make_baseline_knowledge_states(student_id: str) -> list[KnowledgeState]:
    """Helper to generate unobserved baseline states for all 10 supported skills."""
    return [
        make_knowledge_state(student_id, sid, 0.15, 0)
        for sid in SUPPORTED_SKILL_IDS
    ]


def make_attempt_response(
    id: str,
    student_id: str,
    problem_id: str,
    status: AttemptStatus = AttemptStatus.COMPLETED,
    outcome: SubmissionOutcome = SubmissionOutcome.ACCEPTED,
    elapsed_time_seconds: int = 600,
    active_time_seconds: Optional[int] = 500,
    confidence_rating: Optional[int] = 3,
    perceived_difficulty_rating: Optional[int] = 3,
    ai_assistance_level: AIAssistanceLevel = AIAssistanceLevel.NONE,
    student_notes: Optional[str] = None,
    started_at: str = "2026-10-18T10:00:00Z",
    completed_at: Optional[str] = "2026-10-18T10:10:00Z",
) -> AttemptResponse:
    """Helper to synthesize a valid AttemptResponse for recommendation testing."""
    return AttemptResponse(
        id=id,
        studentId=student_id,
        problemId=problem_id,
        status=status,
        outcome=outcome,
        elapsedTimeSeconds=elapsed_time_seconds,
        activeTimeSeconds=active_time_seconds,
        confidenceRating=confidence_rating,
        perceivedDifficultyRating=perceived_difficulty_rating,
        aiAssistanceLevel=ai_assistance_level,
        studentNotes=student_notes,
        startedAt=started_at,
        completedAt=completed_at,
        provenance=AttemptProvenance.SELF_REPORTED,
    )


# ==============================================================================
# 1. RecommendationConfig Threshold Validation Tests
# ==============================================================================

def test_recommendation_config_defaults_and_validation():
    """Verify default recommendation configuration thresholds."""
    cfg = RecommendationConfig()
    assert cfg.mastery_threshold == 0.70
    assert cfg.prerequisite_threshold == 0.60
    assert cfg.high_mastery_threshold == 0.85
    assert cfg.min_evidence_for_mastery == 2
    assert cfg.max_recommendations == 5


def test_recommendation_config_rejects_inverted_thresholds():
    """Ensure invalid threshold hierarchies raise ValueError."""
    # Prerequisite threshold cannot exceed mastery threshold
    with pytest.raises(ValueError, match="prerequisite_threshold .* cannot exceed"):
        RecommendationConfig(prerequisite_threshold=0.75, mastery_threshold=0.70)

    # Mastery threshold must be strictly less than high mastery threshold
    with pytest.raises(ValueError, match="mastery_threshold .* must be strictly less"):
        RecommendationConfig(mastery_threshold=0.85, high_mastery_threshold=0.85)


# ==============================================================================
# 2. Schema Serialization and Parity Tests
# ==============================================================================

def test_recommendation_schema_serialization_aliases():
    """Verify RecommendationResponse serializes camelCase fields matching frontend contract."""
    rec = RecommendationResponse(
        id="rec_test123456",
        studentId="usr_alice",
        problemId="prob_two_sum",
        assessmentProfileId="prof_diagnostic_baseline_core",
        reasonCodes=[RecommendationReasonCode.KNOWLEDGE_GAP_DETECTED],
        targetSkillIds=["skill_arrays_hashing"],
        rationale="Targeted practice for Arrays & Hash-Map Lookups.",
        priorityScore=82.5,
        status=RecommendationStatus.PENDING,
        createdAt="2026-10-12T12:00:00Z",
        actedAt=None,
    )
    serialized = rec.model_dump(by_alias=True)

    assert serialized["id"] == "rec_test123456"
    assert serialized["studentId"] == "usr_alice"
    assert serialized["problemId"] == "prob_two_sum"
    assert serialized["assessmentProfileId"] == "prof_diagnostic_baseline_core"
    assert serialized["reasonCodes"] == ["knowledge_gap_detected"]
    assert serialized["targetSkillIds"] == ["skill_arrays_hashing"]
    assert serialized["priorityScore"] == 82.5
    assert serialized["status"] == "pending"
    assert serialized["createdAt"] == "2026-10-12T12:00:00Z"
    assert serialized["actedAt"] is None

    # Test envelope
    envelope = RecommendationListResponse(items=[rec], total=1)
    env_dump = envelope.model_dump(by_alias=True)
    assert len(env_dump["items"]) == 1
    assert env_dump["total"] == 1


# ==============================================================================
# 3. Unassessed Student Baseline Recommendations Tests
# ==============================================================================

def test_unassessed_student_receives_diagnostic_baseline_recommendations():
    """A student with zero observations across all skills receives diagnostic_baseline recommendations."""
    student_id = "usr_new_student"
    states = make_baseline_knowledge_states(student_id)

    recs = generate_recommendations(
        student_id=student_id,
        knowledge_states=states,
        problems=SEED_PROBLEMS,
        limit=5,
    )

    assert len(recs) <= 5
    assert len(recs) > 0

    # Every unassessed skill recommendation must carry DIAGNOSTIC_BASELINE
    for rec in recs:
        assert RecommendationReasonCode.DIAGNOSTIC_BASELINE in rec.reason_codes
        assert rec.student_id == student_id
        assert rec.status == RecommendationStatus.PENDING
        assert rec.problem_id in SEED_PROBLEMS_MAP
        assert "not been assessed yet" in rec.rationale or "diagnostic baseline" in rec.rationale

    # Foundational skill with no prerequisites (Arrays & Hash-Map Lookups) should lead
    assert recs[0].target_skill_ids == ["skill_arrays_hashing"]


def test_unassessed_student_topological_prerequisite_ordering():
    """Unassessed skills without prerequisites take precedence over downstream unassessed skills."""
    student_id = "usr_new_student"
    states = make_baseline_knowledge_states(student_id)

    recs = generate_recommendations(
        student_id=student_id,
        knowledge_states=states,
        problems=SEED_PROBLEMS,
        limit=10,
    )

    target_skills = [r.target_skill_ids[0] for r in recs]

    # skill_arrays_hashing (no prereqs) must appear before skill_two_pointers (requires arrays)
    # and before skill_sliding_window (requires two_pointers)
    idx_arrays = target_skills.index("skill_arrays_hashing")
    idx_two_pointers = target_skills.index("skill_two_pointers")
    idx_sliding_window = target_skills.index("skill_sliding_window")

    assert idx_arrays < idx_two_pointers < idx_sliding_window


# ==============================================================================
# 4. Knowledge Gap Detection Tests
# ==============================================================================

def test_active_knowledge_gap_prioritized_over_unassessed_skills():
    """A skill with demonstrated low mastery (evidence >= 1, P(L) < 0.70) has higher priority than unassessed skills."""
    student_id = "usr_active_student"
    states = make_baseline_knowledge_states(student_id)

    # Student practiced Two Pointers and failed, resulting in low mastery
    states = [
        s if s.skill_id != "skill_two_pointers"
        else make_knowledge_state(student_id, "skill_two_pointers", mastery=0.25, evidence_count=2)
        for s in states
    ]

    recs = generate_recommendations(
        student_id=student_id,
        knowledge_states=states,
        problems=SEED_PROBLEMS,
        limit=5,
    )

    # First recommendation MUST be the active knowledge gap
    top_rec = recs[0]
    assert top_rec.target_skill_ids == ["skill_two_pointers"]
    assert RecommendationReasonCode.KNOWLEDGE_GAP_DETECTED in top_rec.reason_codes
    assert top_rec.priority_score > 80.0
    assert "Estimated mastery for Two-Pointer Technique is 25.0%" in top_rec.rationale


def test_lower_mastery_gap_receives_higher_priority():
    """Between two knowledge gaps, the one with lower mastery receives higher priority."""
    student_id = "usr_student"
    states = make_baseline_knowledge_states(student_id)

    # Skill A has 0.20 mastery, Skill B has 0.50 mastery
    states = [
        make_knowledge_state(student_id, "skill_binary_search", mastery=0.20, evidence_count=2),
        make_knowledge_state(student_id, "skill_linked_lists", mastery=0.50, evidence_count=2),
    ]

    recs = generate_recommendations(
        student_id=student_id,
        knowledge_states=states,
        problems=SEED_PROBLEMS,
        limit=2,
    )

    assert recs[0].target_skill_ids == ["skill_binary_search"]
    assert recs[1].target_skill_ids == ["skill_linked_lists"]
    assert recs[0].priority_score > recs[1].priority_score


# ==============================================================================
# 5. Prerequisite Reinforcement Scaffolding Tests
# ==============================================================================

def test_prerequisite_reinforcement_when_dependency_has_gap():
    """If a student attempts sliding window but their two-pointer prerequisite is weak,
    two-pointer technique is recommended with PREREQUISITE_REINFORCEMENT.
    """
    student_id = "usr_scaffold_student"
    states = [
        # Prerequisite two_pointers is weak (0.35)
        make_knowledge_state(student_id, "skill_two_pointers", mastery=0.35, evidence_count=2),
        # Downstream sliding_window attempted with low mastery (0.40)
        make_knowledge_state(student_id, "skill_sliding_window", mastery=0.40, evidence_count=1),
    ]

    recs = generate_recommendations(
        student_id=student_id,
        knowledge_states=states,
        problems=SEED_PROBLEMS,
        limit=5,
    )

    # The prerequisite (two_pointers) must be flagged with PREREQUISITE_REINFORCEMENT
    two_pt_rec = next(r for r in recs if r.target_skill_ids == ["skill_two_pointers"])
    assert RecommendationReasonCode.PREREQUISITE_REINFORCEMENT in two_pt_rec.reason_codes
    assert two_pt_rec.priority_score > 90.0


# ==============================================================================
# 6. Confidence Building and Spaced Repetition Tests
# ==============================================================================

def test_confidence_building_for_near_mastered_skill():
    """Skills with mastery between 0.70 and 0.85 generate CONFIDENCE_BUILDING recommendations."""
    student_id = "usr_fluent_student"
    states = [
        make_knowledge_state(student_id, "skill_arrays_hashing", mastery=0.78, evidence_count=3),
    ]

    recs = generate_recommendations(
        student_id=student_id,
        knowledge_states=states,
        problems=SEED_PROBLEMS,
        limit=1,
    )

    rec = recs[0]
    assert rec.target_skill_ids == ["skill_arrays_hashing"]
    assert RecommendationReasonCode.CONFIDENCE_BUILDING in rec.reason_codes
    assert "solidify mastery" in rec.rationale.lower() or "fluency" in rec.rationale.lower()


def test_mastered_skills_deprioritized_as_spaced_repetition():
    """Skills with mastery >= 0.85 and sufficient evidence have lower priority than active gaps."""
    student_id = "usr_expert_student"
    states = [
        # Mastered skill
        make_knowledge_state(student_id, "skill_arrays_hashing", mastery=0.92, evidence_count=4),
        # Unassessed skill
        make_knowledge_state(student_id, "skill_trees_bst", mastery=0.15, evidence_count=0),
    ]

    recs = generate_recommendations(
        student_id=student_id,
        knowledge_states=states,
        problems=SEED_PROBLEMS,
        limit=2,
    )

    # Diagnostic baseline for unassessed skill should rank higher than spaced repetition for mastered skill
    assert recs[0].target_skill_ids == ["skill_trees_bst"]
    assert recs[1].target_skill_ids == ["skill_arrays_hashing"]
    assert RecommendationReasonCode.SPACED_REPETITION in recs[1].reason_codes
    assert recs[1].priority_score < recs[0].priority_score


# ==============================================================================
# 7. Problem Exclusion and Fallback Tests
# ==============================================================================

def test_completed_problems_excluded_when_uncompleted_problems_exist():
    """When a student has already completed 'prob_two_sum', recommend another active problem for that skill."""
    student_id = "usr_student"
    states = [
        make_knowledge_state(student_id, "skill_arrays_hashing", mastery=0.30, evidence_count=1),
    ]

    # Completed prob_two_sum
    completed = {"prob_two_sum"}

    recs = generate_recommendations(
        student_id=student_id,
        knowledge_states=states,
        problems=SEED_PROBLEMS,
        completed_problem_ids=completed,
        limit=1,
    )

    assert len(recs) == 1
    # Must NOT recommend prob_two_sum; should recommend contains_duplicate or valid_anagram
    assert recs[0].problem_id != "prob_two_sum"
    assert recs[0].problem_id in {"prob_contains_duplicate", "prob_valid_anagram"}


def test_fallback_to_completed_problem_when_all_problems_for_skill_completed():
    """If all problems for a gap skill have been completed, fall back to recommending one for review."""
    student_id = "usr_student"
    # Climbing stairs is the only problem for skill_dp_1d in seed catalog
    states = [
        make_knowledge_state(student_id, "skill_dp_1d", mastery=0.30, evidence_count=2),
    ]

    # Mark all dp_1d problems as completed
    completed = {
        p.id for p in SEED_PROBLEMS
        if any(m.skill_id == "skill_dp_1d" for m in p.skill_mappings)
    }

    recs = generate_recommendations(
        student_id=student_id,
        knowledge_states=states,
        problems=SEED_PROBLEMS,
        completed_problem_ids=completed,
        limit=1,
    )

    # Since all dp_1d problems are completed, it falls back to one of them gracefully
    assert len(recs) == 1
    assert recs[0].problem_id in completed


# ==============================================================================
# 8. Deterministic Ordering and Recommendation ID Stability Tests
# ==============================================================================

def test_deterministic_output_across_repeated_invocations():
    """The same inputs must produce exact bitwise-identical output across multiple calls."""
    student_id = "usr_det_test"
    states = make_baseline_knowledge_states(student_id)

    fixed_created_at = "2026-10-12T12:00:00Z"

    recs1 = generate_recommendations(
        student_id=student_id,
        knowledge_states=states,
        problems=SEED_PROBLEMS,
        created_at=fixed_created_at,
    )
    recs2 = generate_recommendations(
        student_id=student_id,
        knowledge_states=states,
        problems=SEED_PROBLEMS,
        created_at=fixed_created_at,
    )

    assert [r.model_dump() for r in recs1] == [r.model_dump() for r in recs2]


def test_recommendation_id_stability():
    """Recommendation IDs are deterministic hashes of (student_id, skill_id, problem_id, reason)."""
    id1 = generate_recommendation_id(
        "usr_123", "skill_arrays_hashing", "prob_two_sum", RecommendationReasonCode.DIAGNOSTIC_BASELINE
    )
    id2 = generate_recommendation_id(
        "usr_123", "skill_arrays_hashing", "prob_two_sum", RecommendationReasonCode.DIAGNOSTIC_BASELINE
    )
    assert id1 == id2
    assert id1.startswith("rec_")
    assert len(id1) == 16  # "rec_" + 12 hex chars

    # Different student produces different ID
    id3 = generate_recommendation_id(
        "usr_456", "skill_arrays_hashing", "prob_two_sum", RecommendationReasonCode.DIAGNOSTIC_BASELINE
    )
    assert id1 != id3


# ==============================================================================
# 9. Catalog and Tenant Integrity Tests
# ==============================================================================

def test_all_recommended_problems_exist_in_curated_catalog():
    """Every generated recommendation must reference a real, active problem in SEED_PROBLEMS."""
    student_id = "usr_integrity_student"
    states = make_baseline_knowledge_states(student_id)

    recs = generate_recommendations(
        student_id=student_id,
        knowledge_states=states,
        problems=SEED_PROBLEMS,
        limit=10,
    )

    for rec in recs:
        assert rec.problem_id in SEED_PROBLEMS_MAP
        prob = SEED_PROBLEMS_MAP[rec.problem_id]
        assert prob.status == ProblemStatus.ACTIVE
        for s_id in rec.target_skill_ids:
            assert s_id in SUPPORTED_SKILLS_MAP


def test_empty_student_id_raises_value_error():
    """Passing an empty or whitespace student_id raises ValueError."""
    states = make_baseline_knowledge_states("usr_test")

    with pytest.raises(ValueError, match="student_id cannot be empty"):
        generate_recommendations(
            student_id="",
            knowledge_states=states,
            problems=SEED_PROBLEMS,
        )

    with pytest.raises(ValueError, match="student_id cannot be empty"):
        generate_recommendations(
            student_id="   ",
            knowledge_states=states,
            problems=SEED_PROBLEMS,
        )


def test_empty_problems_list_returns_empty_recommendations():
    """When problem catalog is empty, returns empty list without raising exceptions."""
    states = make_baseline_knowledge_states("usr_test")
    recs = generate_recommendations(
        student_id="usr_test",
        knowledge_states=states,
        problems=[],
    )
    assert recs == []


def test_skill_with_no_matching_problems_skipped_gracefully():
    """If a skill has no matching problems in the catalog, it is skipped without error."""
    student_id = "usr_test"
    # Create problem that only maps to arrays_hashing
    solo_problem = ProblemResponse(
        id="prob_solo",
        title="Solo Problem",
        summary="Tests arrays only",
        platform=ExternalPlatform.LEETCODE,
        externalUrl="https://leetcode.com/problems/solo/",
        difficulty=ProblemDifficulty.EASY,
        normalizedDifficulty=1.0,
        prerequisiteSkillIds=[],
        supportedLanguages=["python"],
        isUrlVerified=False,
        isDevelopmentSeed=True,
        status=ProblemStatus.ACTIVE,
        createdAt="2026-10-12T00:00:00Z",
        skillMappings=[
            ProblemSkillMappingResponse(
                problemId="prob_solo",
                skillId="skill_arrays_hashing",
                relationship=MappingRelationship.PRIMARY,
                weight=1.0,
                provenance=MappingProvenance.EXPERT_CURATED,
            )
        ],
    )

    states = [
        make_knowledge_state(student_id, "skill_arrays_hashing", 0.15, 0),
        make_knowledge_state(student_id, "skill_trees_bst", 0.15, 0),
    ]

    recs = generate_recommendations(
        student_id=student_id,
        knowledge_states=states,
        problems=[solo_problem],
    )

    # Only skill_arrays_hashing can be recommended
    assert len(recs) == 1
    assert recs[0].target_skill_ids == ["skill_arrays_hashing"]
    assert recs[0].problem_id == "prob_solo"


def test_deduplication_by_target_skill_and_problem():
    """Ensure no duplicate recommendations for the same problem or target skill."""
    student_id = "usr_dedup_test"
    states = make_baseline_knowledge_states(student_id)

    recs = generate_recommendations(
        student_id=student_id,
        knowledge_states=states,
        problems=SEED_PROBLEMS,
        limit=10,
    )

    recommended_problem_ids = [r.problem_id for r in recs]
    recommended_skills = [r.target_skill_ids[0] for r in recs]

    assert len(recommended_problem_ids) == len(set(recommended_problem_ids))
    assert len(recommended_skills) == len(set(recommended_skills))


# ==============================================================================
# 10. Phase 7A.2 Regression Tests: Prerequisite Classification & Target Attribution
# ==============================================================================

def test_unassessed_student_never_receives_prerequisite_reinforcement():
    """Regression Test 1: A student with zero evidence across all skills never receives PREREQUISITE_REINFORCEMENT."""
    student_id = "usr_zero_evidence"
    states = make_baseline_knowledge_states(student_id)

    recs = generate_recommendations(
        student_id=student_id,
        knowledge_states=states,
        problems=SEED_PROBLEMS,
        limit=10,
    )

    assert len(recs) > 0
    for rec in recs:
        # Crucial Phase 7A.2 requirement: unassessed is unknown, not weak
        assert RecommendationReasonCode.PREREQUISITE_REINFORCEMENT not in rec.reason_codes
        assert rec.reason_codes == [RecommendationReasonCode.DIAGNOSTIC_BASELINE]
        assert "reinforcing foundational" not in rec.rationale
        assert "not been assessed yet" in rec.rationale


def test_downstream_gap_with_unassessed_prerequisite_receives_knowledge_gap_only():
    """Regression Test 2: Downstream skill with demonstrated gap and unassessed prerequisite receives KNOWLEDGE_GAP_DETECTED only."""
    student_id = "usr_downstream_gap"
    states = make_baseline_knowledge_states(student_id)

    # Student attempted Two Pointers and failed (evidence=2, mastery=0.25).
    # Its prerequisite (Arrays & Hash-Map Lookups) remains unassessed (evidence=0, mastery=0.15).
    states = [
        s if s.skill_id != "skill_two_pointers"
        else make_knowledge_state(student_id, "skill_two_pointers", mastery=0.25, evidence_count=2)
        for s in states
    ]

    recs = generate_recommendations(
        student_id=student_id,
        knowledge_states=states,
        problems=SEED_PROBLEMS,
        limit=5,
    )

    two_ptr_rec = next(r for r in recs if r.target_skill_ids == ["skill_two_pointers"])
    # Must ONLY be KNOWLEDGE_GAP_DETECTED, never PREREQUISITE_REINFORCEMENT without evidence
    assert two_ptr_rec.reason_codes == [RecommendationReasonCode.KNOWLEDGE_GAP_DETECTED]
    assert RecommendationReasonCode.PREREQUISITE_REINFORCEMENT not in two_ptr_rec.reason_codes
    assert "Estimated mastery for Two-Pointer Technique is 25.0%" in two_ptr_rec.rationale
    # Must NOT describe unassessed prerequisite (Arrays & Hashing) as weak or needing reinforcement
    assert "Arrays & Hash-Map Lookups" not in two_ptr_rec.rationale


def test_demonstrated_prerequisite_gap_recommended_directly_with_consistent_mapping():
    """Regression Test 3: Prerequisite with evidence and mastery below threshold is recommended directly using mapped problem."""
    student_id = "usr_prereq_gap"
    states = make_baseline_knowledge_states(student_id)

    # Downstream skill attempted (evidence=2, mastery=0.25)
    # Prerequisite skill (Arrays & Hashing) has demonstrated gap (evidence=2, mastery=0.35 < 0.60 threshold)
    states = [
        make_knowledge_state(student_id, "skill_arrays_hashing", mastery=0.35, evidence_count=2),
        make_knowledge_state(student_id, "skill_two_pointers", mastery=0.25, evidence_count=2),
    ]

    recs = generate_recommendations(
        student_id=student_id,
        knowledge_states=states,
        problems=SEED_PROBLEMS,
        limit=5,
    )

    # The top recommendation must target the prerequisite skill directly
    top_rec = recs[0]
    assert top_rec.target_skill_ids == ["skill_arrays_hashing"]
    assert RecommendationReasonCode.PREREQUISITE_REINFORCEMENT in top_rec.reason_codes
    assert RecommendationReasonCode.KNOWLEDGE_GAP_DETECTED in top_rec.reason_codes
    assert top_rec.reason_codes == [
        RecommendationReasonCode.PREREQUISITE_REINFORCEMENT,
        RecommendationReasonCode.KNOWLEDGE_GAP_DETECTED,
    ]
    # Selected problem must be mapped to the prerequisite skill (Arrays & Hashing)
    prob_def = SEED_PROBLEMS_MAP[top_rec.problem_id]
    mapped_skill_ids = [m.skill_id for m in prob_def.skill_mappings]
    assert "skill_arrays_hashing" in mapped_skill_ids
    # Rationale explains the foundational prerequisite and evidence
    assert "Strengthen foundational Arrays & Hash-Map Lookups before advancing in Two-Pointer Technique" in top_rec.rationale
    assert "35.0% based on 2 attempts" in top_rec.rationale
    assert prob_def.title in top_rec.rationale
    assert top_rec.priority_score > 90.0

    # Downstream recommendation must focus on KNOWLEDGE_GAP_DETECTED only
    downstream_rec = next(r for r in recs if r.target_skill_ids == ["skill_two_pointers"])
    assert downstream_rec.reason_codes == [RecommendationReasonCode.KNOWLEDGE_GAP_DETECTED]
    assert RecommendationReasonCode.PREREQUISITE_REINFORCEMENT not in downstream_rec.reason_codes


def test_prerequisite_at_or_above_threshold_does_not_trigger_prerequisite_reinforcement():
    """Regression Test 4: Prerequisite at or above threshold (>= 0.60) does not trigger prerequisite reinforcement."""
    student_id = "usr_mastered_prereq"
    states = [
        # Prerequisite has demonstrated competence (evidence=3, mastery=0.75 >= 0.60)
        make_knowledge_state(student_id, "skill_arrays_hashing", mastery=0.75, evidence_count=3),
        # Downstream skill has demonstrated gap (evidence=2, mastery=0.25)
        make_knowledge_state(student_id, "skill_two_pointers", mastery=0.25, evidence_count=2),
    ]

    recs = generate_recommendations(
        student_id=student_id,
        knowledge_states=states,
        problems=SEED_PROBLEMS,
        limit=5,
    )

    # Neither the downstream skill nor the prerequisite skill receives PREREQUISITE_REINFORCEMENT
    for rec in recs:
        assert RecommendationReasonCode.PREREQUISITE_REINFORCEMENT not in rec.reason_codes

    # Downstream skill has highest priority gap
    assert recs[0].target_skill_ids == ["skill_two_pointers"]
    assert recs[0].reason_codes == [RecommendationReasonCode.KNOWLEDGE_GAP_DETECTED]


def test_recommendation_attribution_consistency_contract():
    """Regression Test 5: Target skill, selected problem mapping, reason codes, and rationale remain strictly consistent."""
    student_id = "usr_attribution_audit"
    states = [
        make_knowledge_state(student_id, "skill_arrays_hashing", mastery=0.35, evidence_count=2),
        make_knowledge_state(student_id, "skill_two_pointers", mastery=0.45, evidence_count=2),
        make_knowledge_state(student_id, "skill_sliding_window", mastery=0.80, evidence_count=3),
    ]

    recs = generate_recommendations(
        student_id=student_id,
        knowledge_states=states,
        problems=SEED_PROBLEMS,
        limit=10,
    )

    for rec in recs:
        # 1. Target skill is singular and supported
        assert len(rec.target_skill_ids) == 1
        target_skill_id = rec.target_skill_ids[0]
        assert target_skill_id in SUPPORTED_SKILLS_MAP
        skill_def = SUPPORTED_SKILLS_MAP[target_skill_id]

        # 2. Selected problem is active and in catalog
        assert rec.problem_id in SEED_PROBLEMS_MAP
        prob_def = SEED_PROBLEMS_MAP[rec.problem_id]
        assert prob_def.status == ProblemStatus.ACTIVE

        # 3. Problem explicitly maps to the target skill
        mapped_skills = {m.skill_id for m in prob_def.skill_mappings}
        assert target_skill_id in mapped_skills

        # 4. Problem title is included in rationale
        assert prob_def.title in rec.rationale

        # 5. Target skill name is included in rationale
        assert skill_def["name"] in rec.rationale

        # 6. Primary reason code matches reason codes list
        primary_reason = rec.reason_codes[0]
        if primary_reason == RecommendationReasonCode.PREREQUISITE_REINFORCEMENT:
            assert "Strengthen foundational" in rec.rationale or "Review foundational" in rec.rationale
        elif primary_reason == RecommendationReasonCode.KNOWLEDGE_GAP_DETECTED:
            assert "directly targets identified concept gaps" in rec.rationale
        elif primary_reason == RecommendationReasonCode.CONFIDENCE_BUILDING:
            assert "reinforce pattern fluency and solidify mastery" in rec.rationale


# ==============================================================================
# 9. Phase 13B: Evidence-Aware Behavioral Recommendations Regression Tests
# ==============================================================================

def test_baseline_parity_with_no_or_neutral_behavioral_signals():
    """Test 1: Existing recommendations remain unchanged when no behavioral signals exist or signals are neutral."""
    student_id = "usr_baseline_student"
    states = [
        make_knowledge_state(student_id, "skill_arrays_hashing", mastery=0.30, evidence_count=2),
        make_knowledge_state(student_id, "skill_two_pointers", mastery=0.50, evidence_count=2),
    ]

    recs_none = generate_recommendations(
        student_id=student_id,
        knowledge_states=states,
        problems=SEED_PROBLEMS,
        attempts=None,
    )
    recs_empty = generate_recommendations(
        student_id=student_id,
        knowledge_states=states,
        problems=SEED_PROBLEMS,
        attempts=[],
    )

    # Identical results when attempts is None vs []
    assert len(recs_none) == len(recs_empty)
    for r_none, r_empty in zip(recs_none, recs_empty):
        assert r_none.id == r_empty.id
        assert r_none.priority_score == r_empty.priority_score
        assert r_none.rationale == r_empty.rationale
        assert r_none.problem_id == r_empty.problem_id

    # Neutral completed attempt (no AI, medium confidence) does not modify baseline priority score
    neutral_attempt = make_attempt_response(
        id="att_neutral_01",
        student_id=student_id,
        problem_id="prob_two_sum",
        status=AttemptStatus.COMPLETED,
        outcome=SubmissionOutcome.ACCEPTED,
        confidence_rating=3,
        ai_assistance_level=AIAssistanceLevel.NONE,
    )
    recs_neutral = generate_recommendations(
        student_id=student_id,
        knowledge_states=states,
        problems=SEED_PROBLEMS,
        attempts=[neutral_attempt],
    )
    assert recs_neutral[0].priority_score == recs_none[0].priority_score
    assert "Following your AI-assisted session" not in recs_neutral[0].rationale
    assert "unsuccessful despite high" not in recs_neutral[0].rationale


def test_ai_assisted_completed_attempt_triggers_independent_practice_followup():
    """Test 2: AI-assisted completed attempt triggers independent practice follow-up with bounded boost and rationale."""
    student_id = "usr_ai_student"
    states = [
        make_knowledge_state(student_id, "skill_arrays_hashing", mastery=0.40, evidence_count=1),
    ]
    ai_attempt = make_attempt_response(
        id="att_ai_01",
        student_id=student_id,
        problem_id="prob_two_sum",
        status=AttemptStatus.COMPLETED,
        outcome=SubmissionOutcome.ACCEPTED,
        confidence_rating=3,
        ai_assistance_level=AIAssistanceLevel.CONCEPTUAL_HINT,
    )

    recs_baseline = generate_recommendations(
        student_id=student_id,
        knowledge_states=states,
        problems=SEED_PROBLEMS,
        attempts=None,
    )
    recs_ai = generate_recommendations(
        student_id=student_id,
        knowledge_states=states,
        problems=SEED_PROBLEMS,
        attempts=[ai_attempt],
    )

    # Priority score receives bounded AI boost (+1.0)
    assert recs_ai[0].priority_score == round(recs_baseline[0].priority_score + 1.0, 2)
    # Rationale explains retention verification without pejorative claims
    assert "Following your AI-assisted session on 'Two Sum'" in recs_ai[0].rationale
    assert "independently reinforces" in recs_ai[0].rationale
    assert "verifies conceptual retention" in recs_ai[0].rationale


def test_different_problem_selected_when_same_skill_alternative_exists():
    """Test 3: Selects a different eligible problem for the skill when alternative exists in catalog."""
    student_id = "usr_two_pointers_ai"
    states = [
        make_knowledge_state(student_id, "skill_two_pointers", mastery=0.50, evidence_count=1),
    ]
    # Completed prob_valid_palindrome with AI
    ai_attempt = make_attempt_response(
        id="att_tp_01",
        student_id=student_id,
        problem_id="prob_valid_palindrome",
        status=AttemptStatus.COMPLETED,
        outcome=SubmissionOutcome.ACCEPTED,
        ai_assistance_level=AIAssistanceLevel.PARTIAL_SOLUTION,
    )

    recs = generate_recommendations(
        student_id=student_id,
        knowledge_states=states,
        problems=SEED_PROBLEMS,
        attempts=[ai_attempt],
    )

    rec_tp = next(r for r in recs if r.target_skill_ids == ["skill_two_pointers"])
    # The selected problem MUST NOT be the assisted prob_valid_palindrome because alternatives exist
    assert rec_tp.problem_id != "prob_valid_palindrome"
    assert rec_tp.problem_id in (
        "prob_two_sum_ii",
        "prob_container_with_most_water",
        "prob_three_sum",
        "prob_sort_colors",
        "prob_squares_of_a_sorted_array",
        "prob_remove_duplicates_sorted_array",
        "prob_four_sum",
        "prob_valid_palindrome_ii",
    )
    assert "Following your AI-assisted session on 'Valid Palindrome'" in rec_tp.rationale


def test_single_problem_skill_uses_documented_same_problem_fallback():
    """Test 4: When only one problem exists for a skill (e.g. single-problem catalog), gracefully fall back to same problem for independent re-practice."""
    student_id = "usr_dp_student"
    states = [
        make_knowledge_state(student_id, "skill_dp_1d", mastery=0.45, evidence_count=1),
    ]
    ai_attempt = make_attempt_response(
        id="att_dp_01",
        student_id=student_id,
        problem_id="prob_climbing_stairs",
        status=AttemptStatus.COMPLETED,
        outcome=SubmissionOutcome.ACCEPTED,
        ai_assistance_level=AIAssistanceLevel.FULL_SOLUTION_GENERATED,
    )

    # Supply single-problem catalog for skill_dp_1d to test single-problem fallback behavior
    single_dp_catalog = [
        p for p in SEED_PROBLEMS
        if p.id == "prob_climbing_stairs" or not any(m.skill_id == "skill_dp_1d" for m in p.skill_mappings)
    ]

    recs = generate_recommendations(
        student_id=student_id,
        knowledge_states=states,
        problems=single_dp_catalog,
        attempts=[ai_attempt],
    )

    rec_dp = next(r for r in recs if r.target_skill_ids == ["skill_dp_1d"])
    # Gracefully falls back to prob_climbing_stairs
    assert rec_dp.problem_id == "prob_climbing_stairs"
    assert "re-practicing this problem independently reinforces" in rec_dp.rationale
    assert "verifies retention without assistance" in rec_dp.rationale


def test_high_confidence_unsuccessful_outcome_triggers_reinforcement():
    """Test 5: High self-reported confidence with unsuccessful outcome triggers targeted reinforcement boost and rationale."""
    student_id = "usr_overconf_student"
    states = [
        make_knowledge_state(student_id, "skill_arrays_hashing", mastery=0.35, evidence_count=1),
    ]
    failed_attempt = make_attempt_response(
        id="att_fail_01",
        student_id=student_id,
        problem_id="prob_two_sum",
        status=AttemptStatus.COMPLETED,
        outcome=SubmissionOutcome.WRONG_ANSWER,
        confidence_rating=5,  # High confidence
        ai_assistance_level=AIAssistanceLevel.NONE,
    )

    recs_baseline = generate_recommendations(
        student_id=student_id,
        knowledge_states=states,
        problems=SEED_PROBLEMS,
        attempts=None,
    )
    recs_overconf = generate_recommendations(
        student_id=student_id,
        knowledge_states=states,
        problems=SEED_PROBLEMS,
        attempts=[failed_attempt],
    )

    # Boost is +0.75
    assert recs_overconf[0].priority_score == round(recs_baseline[0].priority_score + 0.75, 2)
    assert "Recent practice on 'Two Sum' was unsuccessful despite high self-reported confidence (5/5)" in recs_overconf[0].rationale
    assert "helps identify subtle edge cases and boundary constraints" in recs_overconf[0].rationale


def test_missing_confidence_and_sparse_history_no_false_classification():
    """Test 6: Missing confidence rating does not trigger false low/high confidence classifications."""
    student_id = "usr_null_conf_student"
    states = [
        make_knowledge_state(student_id, "skill_arrays_hashing", mastery=0.35, evidence_count=1),
    ]
    attempt_null_conf = make_attempt_response(
        id="att_nc_01",
        student_id=student_id,
        problem_id="prob_two_sum",
        status=AttemptStatus.COMPLETED,
        outcome=SubmissionOutcome.WRONG_ANSWER,
        confidence_rating=None,  # Not provided
        ai_assistance_level=AIAssistanceLevel.NONE,
    )

    recs_baseline = generate_recommendations(
        student_id=student_id,
        knowledge_states=states,
        problems=SEED_PROBLEMS,
        attempts=None,
    )
    recs_nc = generate_recommendations(
        student_id=student_id,
        knowledge_states=states,
        problems=SEED_PROBLEMS,
        attempts=[attempt_null_conf],
    )

    # Score and rationale are identical to baseline (no spurious boosts)
    assert recs_nc[0].priority_score == recs_baseline[0].priority_score
    assert "unsuccessful despite high" not in recs_nc[0].rationale
    assert "tentative confidence" not in recs_nc[0].rationale


def test_repeated_behavioral_signals_do_not_stack_duplicate_boosts():
    """Test 7: Repeated signals for the same skill do not stack duplicate boosts beyond MAX_TOTAL_BEHAVIORAL_BOOST."""
    student_id = "usr_repeat_student"
    states = [
        make_knowledge_state(student_id, "skill_arrays_hashing", mastery=0.30, evidence_count=5),
    ]
    # 5 consecutive AI-assisted attempts
    attempts = [
        make_attempt_response(
            id=f"att_rep_{i}",
            student_id=student_id,
            problem_id="prob_two_sum",
            status=AttemptStatus.COMPLETED,
            outcome=SubmissionOutcome.ACCEPTED,
            confidence_rating=5,
            ai_assistance_level=AIAssistanceLevel.CONCEPTUAL_HINT,
            started_at=f"2026-10-18T10:0{i}:00Z",
            completed_at=f"2026-10-18T10:0{i}:30Z",
        )
        for i in range(5)
    ]

    recs_baseline = generate_recommendations(
        student_id=student_id,
        knowledge_states=states,
        problems=SEED_PROBLEMS,
        attempts=None,
    )
    recs_repeat = generate_recommendations(
        student_id=student_id,
        knowledge_states=states,
        problems=SEED_PROBLEMS,
        attempts=attempts,
    )

    # Boost is applied exactly once (+1.0 for AI assistance, not 5.0)
    assert recs_repeat[0].priority_score == round(recs_baseline[0].priority_score + 1.0, 2)


def test_recommendation_ranking_and_rationales_remain_deterministic():
    """Test 8: Recommendations produce byte-for-byte deterministic outputs across repeated runs."""
    student_id = "usr_det_student"
    states = [
        make_knowledge_state(student_id, sid, 0.40, 2)
        for sid in SUPPORTED_SKILL_IDS
    ]
    attempts = [
        make_attempt_response(
            id="att_det_01",
            student_id=student_id,
            problem_id="prob_two_sum",
            status=AttemptStatus.COMPLETED,
            outcome=SubmissionOutcome.ACCEPTED,
            ai_assistance_level=AIAssistanceLevel.CONCEPTUAL_HINT,
        )
    ]

    recs_1 = generate_recommendations(
        student_id=student_id,
        knowledge_states=states,
        problems=SEED_PROBLEMS,
        attempts=attempts,
        created_at="2026-10-18T12:00:00Z",
    )
    recs_2 = generate_recommendations(
        student_id=student_id,
        knowledge_states=states,
        problems=SEED_PROBLEMS,
        attempts=attempts,
        created_at="2026-10-18T12:00:00Z",
    )

    assert [r.model_dump() for r in recs_1] == [r.model_dump() for r in recs_2]


def test_existing_mastery_and_prerequisite_hierarchy_preserved():
    """Test 9: Behavioral adjustments cannot breach or invert primary reason code tiers."""
    student_id = "usr_hierarchy_student"
    states = [
        # Prerequisite deficit on foundational skill
        make_knowledge_state(student_id, "skill_arrays_hashing", mastery=0.30, evidence_count=3),
        # Dependent attempted skill with knowledge gap + behavioral boost
        make_knowledge_state(student_id, "skill_two_pointers", mastery=0.40, evidence_count=2),
    ]
    # Give two_pointers maximum AI boost
    attempts = [
        make_attempt_response(
            id="att_h_01",
            student_id=student_id,
            problem_id="prob_valid_palindrome",
            status=AttemptStatus.COMPLETED,
            outcome=SubmissionOutcome.WRONG_ANSWER,
            confidence_rating=5,
            ai_assistance_level=AIAssistanceLevel.FULL_SOLUTION_GENERATED,
        )
    ]

    recs = generate_recommendations(
        student_id=student_id,
        knowledge_states=states,
        problems=SEED_PROBLEMS,
        attempts=attempts,
    )

    # First recommendation is PREREQUISITE_REINFORCEMENT on skill_arrays_hashing
    assert recs[0].target_skill_ids == ["skill_arrays_hashing"]
    assert recs[0].reason_codes[0] == RecommendationReasonCode.PREREQUISITE_REINFORCEMENT
    assert recs[0].priority_score >= 85.0

    # Knowledge gap candidate is strictly capped below 85.0
    rec_gap = next(r for r in recs if r.target_skill_ids == ["skill_two_pointers"])
    assert rec_gap.priority_score <= 84.99
    assert rec_gap.priority_score < recs[0].priority_score


def test_abandoned_incomplete_and_unverified_attempts_ignored_as_behavioral_triggers():
    """Test 10: Incomplete, abandoned, and interrupted attempts do not trigger behavioral boosts, and in-progress problems are excluded."""
    student_id = "usr_lifecycle_student"
    states = [
        make_knowledge_state(student_id, "skill_arrays_hashing", mastery=0.35, evidence_count=1),
    ]

    # In-progress attempt on prob_two_sum
    in_prog_attempt = make_attempt_response(
        id="att_prog_01",
        student_id=student_id,
        problem_id="prob_two_sum",
        status=AttemptStatus.IN_PROGRESS,
        outcome=SubmissionOutcome.UNVERIFIED,
        ai_assistance_level=AIAssistanceLevel.FULL_SOLUTION_GENERATED,
    )
    # Abandoned attempt
    abandoned_attempt = make_attempt_response(
        id="att_ab_01",
        student_id=student_id,
        problem_id="prob_contains_duplicate",
        status=AttemptStatus.ABANDONED,
        outcome=SubmissionOutcome.WRONG_ANSWER,
        confidence_rating=5,
    )

    recs = generate_recommendations(
        student_id=student_id,
        knowledge_states=states,
        problems=SEED_PROBLEMS,
        attempts=[in_prog_attempt, abandoned_attempt],
    )

    # 1. in_progress problem (prob_two_sum) is strictly EXCLUDED from recommendations
    assert all(r.problem_id != "prob_two_sum" for r in recs)
    # 2. Abandoned and in-progress attempts did not add AI follow-up note or boost
    rec_hash = next(r for r in recs if r.target_skill_ids == ["skill_arrays_hashing"])
    assert "Following your AI-assisted session" not in rec_hash.rationale
    assert "unsuccessful despite high" not in rec_hash.rationale


def test_tenant_isolation_ignores_other_student_attempts():
    """Test 11: Attempts belonging to another student are strictly ignored."""
    student_id = "usr_tenant_alice"
    other_student_id = "usr_tenant_bob"
    states = [
        make_knowledge_state(student_id, "skill_arrays_hashing", mastery=0.30, evidence_count=1),
    ]
    # Bob has AI assistance on Two Sum
    bobs_attempt = make_attempt_response(
        id="att_bob_01",
        student_id=other_student_id,
        problem_id="prob_two_sum",
        status=AttemptStatus.COMPLETED,
        outcome=SubmissionOutcome.ACCEPTED,
        ai_assistance_level=AIAssistanceLevel.FULL_SOLUTION_GENERATED,
    )

    recs_baseline = generate_recommendations(
        student_id=student_id,
        knowledge_states=states,
        problems=SEED_PROBLEMS,
        attempts=None,
    )
    recs_with_bob = generate_recommendations(
        student_id=student_id,
        knowledge_states=states,
        problems=SEED_PROBLEMS,
        attempts=[bobs_attempt],
    )

    # Alice's recommendations must be strictly unaffected by Bob's attempt
    assert recs_with_bob[0].priority_score == recs_baseline[0].priority_score
    assert recs_with_bob[0].rationale == recs_baseline[0].rationale


def test_empty_catalogs_and_sparse_history_no_errors():
    """Test 12: Empty catalog or sparse unknown attempts do not cause unhandled exceptions."""
    student_id = "usr_sparse_student"
    states = make_baseline_knowledge_states(student_id)

    # Empty problem catalog returns empty recommendations
    assert generate_recommendations(
        student_id=student_id,
        knowledge_states=states,
        problems=[],
        attempts=[],
    ) == []

    # Attempt references a problem not in the catalog
    orphan_attempt = make_attempt_response(
        id="att_orphan_01",
        student_id=student_id,
        problem_id="prob_nonexistent_999",
        status=AttemptStatus.COMPLETED,
        outcome=SubmissionOutcome.ACCEPTED,
        ai_assistance_level=AIAssistanceLevel.CONCEPTUAL_HINT,
    )
    recs = generate_recommendations(
        student_id=student_id,
        knowledge_states=states,
        problems=SEED_PROBLEMS,
        attempts=[orphan_attempt],
    )
    assert len(recs) > 0
    # Orphan attempt does not crash the system
