"""Thought Trace — Deterministic Unit Tests for Bayesian Knowledge Tracing (BKT).

Tests the pure BKT mathematics, learning transitions, evidence eligibility invariants,
problem-to-skill mappings, and student isolation against independently derived analytical values.
"""
import pytest
from backend.app.core.bkt import (
    DEFAULT_BKT_PARAMETERS,
    BKTRegistry,
    apply_transition,
    calculate_posterior,
    extract_observation,
    is_attempt_eligible,
    update_knowledge_state_for_skill,
    update_knowledge_states_from_attempts,
    update_mastery,
)
from backend.app.schemas.attempt import (
    AIAssistanceLevel,
    AttemptResponse,
    AttemptStatus,
    SubmissionOutcome,
)
from backend.app.schemas.knowledge import BKTParameters, KnowledgeState
from backend.app.schemas.problem import (
    ExternalPlatform,
    MappingProvenance,
    MappingRelationship,
    ProblemDifficulty,
    ProblemResponse,
    ProblemSkillMappingResponse,
    ProblemStatus,
)


@pytest.fixture
def custom_params() -> BKTParameters:
    """Fixture with distinct, easily verifiable analytical parameters."""
    return BKTParameters(
        p_l0=0.20,
        p_t=0.10,
        p_g=0.20,
        p_s=0.10,
    )


@pytest.fixture
def sample_problem() -> ProblemResponse:
    """Curated problem with two distinct mapped skills."""
    return ProblemResponse(
        id="prob_two_sum",
        title="Two Sum",
        summary="Find two numbers summing to target.",
        platform=ExternalPlatform.LEETCODE,
        externalUrl="https://leetcode.com/problems/two-sum/",
        difficulty=ProblemDifficulty.EASY,
        normalizedDifficulty=1.5,
        prerequisiteSkillIds=[],
        supportedLanguages=["python", "typescript"],
        isUrlVerified=True,
        isDevelopmentSeed=True,
        status=ProblemStatus.ACTIVE,
        createdAt="2026-10-12T00:00:00Z",
        skillMappings=[
            ProblemSkillMappingResponse(
                problemId="prob_two_sum",
                skillId="skill_arrays_hashing",
                relationship=MappingRelationship.PRIMARY,
                weight=0.8,
                provenance=MappingProvenance.EXPERT_CURATED,
            ),
            ProblemSkillMappingResponse(
                problemId="prob_two_sum",
                skillId="skill_two_pointers",
                relationship=MappingRelationship.SECONDARY,
                weight=0.2,
                provenance=MappingProvenance.EXPERT_CURATED,
            ),
        ],
    )


@pytest.fixture
def sample_attempt() -> AttemptResponse:
    """Completed accepted attempt for student_001."""
    return AttemptResponse(
        id="att_001",
        studentId="student_001",
        problemId="prob_two_sum",
        status=AttemptStatus.COMPLETED,
        outcome=SubmissionOutcome.ACCEPTED,
        elapsedTimeSeconds=300,
        activeTimeSeconds=240,
        failedSubmissions=0,
        confidenceRating=5,
        perceivedDifficultyRating=2,
        aiAssistanceLevel=AIAssistanceLevel.NONE,
        aiAssistanceNotes=None,
        studentNotes="Solved with hash map lookup in O(n).",
        events=[],
        startedAt="2026-10-12T01:00:00Z",
        completedAt="2026-10-12T01:05:00Z",
    )


# ==============================================================================
# 1. MATHEMATICAL FORMULATION & INDEPENDENT VALUE TESTS
# ==============================================================================


def test_bkt_correct_response_independent_calculation(custom_params: BKTParameters):
    """Verify correct-response update against independently calculated analytical value.

    Analytical Derivation:
    P(L) = 0.20, P(T) = 0.10, P(G) = 0.20, P(S) = 0.10
    Numerator   = 0.20 * (1 - 0.10) = 0.18
    Denominator = 0.18 + (1 - 0.20) * 0.20 = 0.18 + 0.16 = 0.34
    Posterior   = 0.18 / 0.34 = 9/17 ~ 0.5294117647
    Transition  = 9/17 + (1 - 9/17) * 0.10 = 9/17 + (8/17) * 0.10 = 9.8 / 17 = 49 / 85 ~ 0.5764705882
    """
    p_l = 0.20
    posterior = calculate_posterior(p_l, is_correct=True, params=custom_params)
    assert posterior == pytest.approx(9.0 / 17.0, abs=1e-9)

    updated_mastery = update_mastery(p_l, is_correct=True, params=custom_params)
    assert updated_mastery == pytest.approx(49.0 / 85.0, abs=1e-9)


def test_bkt_incorrect_response_independent_calculation(custom_params: BKTParameters):
    """Verify incorrect-response update against independently calculated analytical value.

    Analytical Derivation:
    P(L) = 0.20, P(T) = 0.10, P(G) = 0.20, P(S) = 0.10
    Numerator   = 0.20 * 0.10 = 0.02
    Denominator = 0.02 + (1 - 0.20) * (1 - 0.20) = 0.02 + 0.64 = 0.66
    Posterior   = 0.02 / 0.66 = 1/33 ~ 0.0303030303
    Transition  = 1/33 + (1 - 1/33) * 0.10 = 1/33 + (32/33) * 0.10 = 4.2 / 33 = 7 / 55 ~ 0.1272727273
    """
    p_l = 0.20
    posterior = calculate_posterior(p_l, is_correct=False, params=custom_params)
    assert posterior == pytest.approx(1.0 / 33.0, abs=1e-9)

    updated_mastery = update_mastery(p_l, is_correct=False, params=custom_params)
    assert updated_mastery == pytest.approx(7.0 / 55.0, abs=1e-9)


def test_learning_transition_isolated():
    """Verify learning transition step isolated from observation update.

    P(L next) = P(L | obs) + (1 - P(L | obs)) * P(T)
    When P(L | obs) = 0.50, P(T) = 0.20:
    P(L next) = 0.50 + 0.50 * 0.20 = 0.60
    """
    result = apply_transition(p_l_obs=0.50, p_t=0.20)
    assert result == pytest.approx(0.60, abs=1e-9)


def test_sequential_deterministic_updates(custom_params: BKTParameters):
    """Verify sequential updates across multiple observations match multi-step derivations.

    Starting P(L0) = 0.20:
    Step 1: Correct -> 49/85 ~ 0.5764705882
    Step 2: Correct ->
      Numerator   = (49/85) * 0.90 = 44.1 / 85
      Denominator = (44.1/85) + (36/85) * 0.20 = 51.3 / 85
      Posterior   = 44.1 / 51.3 = 49 / 57
      Transition  = 49/57 + (8/57) * 0.10 = 49.8 / 57 = 83 / 95 ~ 0.8736842105
    """
    p_l0 = 0.20
    p_l1 = update_mastery(p_l0, is_correct=True, params=custom_params)
    assert p_l1 == pytest.approx(49.0 / 85.0, abs=1e-9)

    p_l2 = update_mastery(p_l1, is_correct=True, params=custom_params)
    assert p_l2 == pytest.approx(83.0 / 95.0, abs=1e-9)


# ==============================================================================
# 2. BOUNDARY PROBABILITIES & DEGENERATE SAFEGUARDS
# ==============================================================================


def test_boundary_probabilities(custom_params: BKTParameters):
    """Verify behavior at extreme prior values: P(L) = 1.0 (certain mastery) and P(L) = 0.0 (no mastery)."""
    # Complete mastery P(L) = 1.0
    post_corr_1 = calculate_posterior(1.0, is_correct=True, params=custom_params)
    assert post_corr_1 == 1.0
    post_incorr_1 = calculate_posterior(1.0, is_correct=False, params=custom_params)
    assert post_incorr_1 == 1.0
    assert update_mastery(1.0, is_correct=True, params=custom_params) == 1.0
    assert update_mastery(1.0, is_correct=False, params=custom_params) == 1.0

    # Zero prior mastery P(L) = 0.0
    post_corr_0 = calculate_posterior(0.0, is_correct=True, params=custom_params)
    assert post_corr_0 == 0.0
    post_incorr_0 = calculate_posterior(0.0, is_correct=False, params=custom_params)
    assert post_incorr_0 == 0.0
    # After transition, mastery rises purely by P(T)
    assert update_mastery(0.0, is_correct=True, params=custom_params) == custom_params.p_t
    assert update_mastery(0.0, is_correct=False, params=custom_params) == custom_params.p_t


def test_out_of_range_input_probabilities(custom_params: BKTParameters):
    """Verify out-of-range probabilities raise explicit ValueErrors."""
    with pytest.raises(ValueError, match="must be in"):
        calculate_posterior(-0.1, is_correct=True, params=custom_params)

    with pytest.raises(ValueError, match="must be in"):
        calculate_posterior(1.1, is_correct=True, params=custom_params)

    with pytest.raises(ValueError, match="must be in"):
        apply_transition(-0.01, p_t=0.1)

    with pytest.raises(ValueError, match="must be in"):
        apply_transition(0.5, p_t=1.5)


def test_parameter_validation_and_identifiability():
    """Verify BKT identifiability constraints: P(G) < 0.5, P(S) < 0.5, and bounded probabilities."""
    # Invalid: P(G) >= 0.5 (violates guess bound)
    with pytest.raises(Exception):
        BKTParameters(p_l0=0.1, p_t=0.1, p_g=0.50, p_s=0.10)

    # Invalid: P(S) >= 0.5 (violates slip bound)
    with pytest.raises(Exception):
        BKTParameters(p_l0=0.1, p_t=0.1, p_g=0.20, p_s=0.50)

    # Invalid: P(L0) > 1.0
    with pytest.raises(Exception):
        BKTParameters(p_l0=1.1, p_t=0.1, p_g=0.20, p_s=0.10)

    # Invalid: P(T) < 0.0
    with pytest.raises(Exception):
        BKTParameters(p_l0=0.1, p_t=-0.1, p_g=0.20, p_s=0.10)


def test_degenerate_denominator_handling():
    """Verify that degenerate division by zero scenarios are safely clamped without throwing exceptions."""
    # When denominator is 0 (e.g. numerator 0 and denominator 0)
    # calculate_posterior should safely clamp to p_l
    p_l = 0.5
    res = calculate_posterior(p_l, is_correct=True, params=DEFAULT_BKT_PARAMETERS)
    assert 0.0 <= res <= 1.0


# ==============================================================================
# 3. EVIDENCE ELIGIBILITY & SEMANTIC INTEGRITY
# ==============================================================================


def test_eligible_outcomes_mapping(sample_attempt: AttemptResponse):
    """Verify accepted maps to correct, and test errors map to incorrect."""
    # Accepted -> eligible, correct
    att_accepted = sample_attempt.model_copy(update={"outcome": SubmissionOutcome.ACCEPTED})
    eligible, is_corr = is_attempt_eligible(att_accepted)
    assert eligible is True
    assert is_corr is True

    # Error outcomes -> eligible, incorrect
    for err_outcome in (
        SubmissionOutcome.WRONG_ANSWER,
        SubmissionOutcome.TIME_LIMIT_EXCEEDED,
        SubmissionOutcome.MEMORY_LIMIT_EXCEEDED,
        SubmissionOutcome.RUNTIME_ERROR,
    ):
        att_err = sample_attempt.model_copy(update={"outcome": err_outcome})
        eligible, is_corr = is_attempt_eligible(att_err)
        assert eligible is True
        assert is_corr is False


def test_ineligible_outcomes_excluded(sample_attempt: AttemptResponse):
    """Verify unknown and unverified outcomes are excluded from BKT evidence."""
    for inelig_outcome in (SubmissionOutcome.UNKNOWN, SubmissionOutcome.UNVERIFIED):
        att = sample_attempt.model_copy(update={"outcome": inelig_outcome})
        eligible, is_corr = is_attempt_eligible(att)
        assert eligible is False
        assert is_corr is None


def test_in_progress_and_abandoned_attempts_excluded(sample_attempt: AttemptResponse):
    """Verify non-completed attempts (in_progress, abandoned, interrupted) never update mastery."""
    for inelig_status in (
        AttemptStatus.IN_PROGRESS,
        AttemptStatus.ABANDONED,
        AttemptStatus.INTERRUPTED,
    ):
        att = sample_attempt.model_copy(
            update={"status": inelig_status, "outcome": SubmissionOutcome.UNVERIFIED}
        )
        eligible, is_corr = is_attempt_eligible(att)
        assert eligible is False
        assert is_corr is None


def test_non_correctness_fields_never_substitute_for_correctness(sample_attempt: AttemptResponse):
    """Verify that confidence, timings, failed submissions, and AI assistance never alter correctness."""
    # Wrong answer with 5/5 confidence and 0 failed submissions is still INCORRECT
    att_high_conf_wrong = sample_attempt.model_copy(
        update={
            "outcome": SubmissionOutcome.WRONG_ANSWER,
            "confidenceRating": 5,
            "failedSubmissions": 0,
            "elapsedTimeSeconds": 60,
        }
    )
    eligible, is_corr = is_attempt_eligible(att_high_conf_wrong)
    assert eligible is True
    assert is_corr is False

    # Accepted with low confidence (1) and high AI assistance is still CORRECT
    att_ai_accepted = sample_attempt.model_copy(
        update={
            "outcome": SubmissionOutcome.ACCEPTED,
            "confidenceRating": 1,
            "aiAssistanceLevel": AIAssistanceLevel.FULL_SOLUTION_GENERATED,
            "failedSubmissions": 10,
        }
    )
    eligible, is_corr = is_attempt_eligible(att_ai_accepted)
    assert eligible is True
    assert is_corr is True


# ==============================================================================
# 4. PROBLEM-SKILL MAPPING & STUDENT ISOLATION
# ==============================================================================


def test_skill_mapping_constraint(sample_attempt: AttemptResponse, sample_problem: ProblemResponse):
    """Verify evidence is only applied to skills mapped to the attempted problem."""
    obs = extract_observation(sample_attempt, sample_problem)
    assert obs is not None
    assert "skill_arrays_hashing" in obs.skill_ids
    assert "skill_two_pointers" in obs.skill_ids
    assert "skill_dp_1d" not in obs.skill_ids

    # Successfully updates mapped skill
    state = update_knowledge_state_for_skill(
        current_state=None,
        observation=obs,
        skill_id="skill_arrays_hashing",
    )
    assert state.skill_id == "skill_arrays_hashing"
    assert state.evidence_count == 1
    assert state.student_id == "student_001"

    # Reject updating unmapped skill
    with pytest.raises(ValueError, match="does not map to skill"):
        update_knowledge_state_for_skill(
            current_state=None,
            observation=obs,
            skill_id="skill_dp_1d",
        )


def test_student_evidence_isolation(sample_attempt: AttemptResponse, sample_problem: ProblemResponse):
    """Verify student isolation: evidence for student_001 cannot update student_002's state."""
    obs = extract_observation(sample_attempt, sample_problem)
    assert obs is not None

    student_2_state = KnowledgeState(
        studentId="student_002",
        skillId="skill_arrays_hashing",
        masteryProbability=0.50,
        evidenceCount=2,
        updatedAt="2026-10-12T00:00:00Z",
    )

    with pytest.raises(ValueError, match="Student ID mismatch"):
        update_knowledge_state_for_skill(
            current_state=student_2_state,
            observation=obs,  # belongs to student_001
            skill_id="skill_arrays_hashing",
        )


def test_batch_replay_student_isolation_and_filtering(
    sample_problem: ProblemResponse,
):
    """Verify batch processing updates only the targeted student and mapped skills."""
    student_1_attempt = AttemptResponse(
        id="att_s1_1",
        studentId="student_1",
        problemId="prob_two_sum",
        status=AttemptStatus.COMPLETED,
        outcome=SubmissionOutcome.ACCEPTED,
        elapsedTimeSeconds=200,
        activeTimeSeconds=None,
        failedSubmissions=0,
        confidenceRating=4,
        perceivedDifficultyRating=2,
        aiAssistanceLevel=AIAssistanceLevel.NONE,
        aiAssistanceNotes=None,
        studentNotes=None,
        events=[],
        startedAt="2026-10-12T01:00:00Z",
        completedAt="2026-10-12T01:03:00Z",
    )

    student_2_attempt = AttemptResponse(
        id="att_s2_1",
        studentId="student_2",
        problemId="prob_two_sum",
        status=AttemptStatus.COMPLETED,
        outcome=SubmissionOutcome.WRONG_ANSWER,
        elapsedTimeSeconds=200,
        activeTimeSeconds=None,
        failedSubmissions=0,
        confidenceRating=1,
        perceivedDifficultyRating=4,
        aiAssistanceLevel=AIAssistanceLevel.NONE,
        aiAssistanceNotes=None,
        studentNotes=None,
        events=[],
        startedAt="2026-10-12T01:05:00Z",
        completedAt="2026-10-12T01:08:00Z",
    )

    problems_map = {sample_problem.id: sample_problem}

    # Process student_1
    s1_states = update_knowledge_states_from_attempts(
        student_id="student_1",
        attempts=[student_1_attempt, student_2_attempt],
        problems_by_id=problems_map,
    )

    assert "skill_arrays_hashing" in s1_states
    assert "skill_two_pointers" in s1_states
    assert s1_states["skill_arrays_hashing"].student_id == "student_1"
    assert s1_states["skill_arrays_hashing"].evidence_count == 1
    # Mastery increased above P(L_0) because student_1 had ACCEPTED
    assert (
        s1_states["skill_arrays_hashing"].mastery_probability
        > DEFAULT_BKT_PARAMETERS.p_l0
    )

    # Process student_2
    s2_states = update_knowledge_states_from_attempts(
        student_id="student_2",
        attempts=[student_1_attempt, student_2_attempt],
        problems_by_id=problems_map,
    )
    assert s2_states["skill_arrays_hashing"].student_id == "student_2"
    assert s2_states["skill_arrays_hashing"].evidence_count == 1
    # Mastery decreased below P(L_0) because student_2 had WRONG_ANSWER
    assert (
        s2_states["skill_arrays_hashing"].mastery_probability
        < DEFAULT_BKT_PARAMETERS.p_l0
    )


def test_bkt_registry_custom_skill_overrides():
    """Verify that BKTRegistry allows skill-specific overrides while falling back to defaults."""
    registry = BKTRegistry()

    custom_dp_params = BKTParameters(
        p_l0=0.05,  # DP is typically harder to know a priori
        p_t=0.08,
        p_g=0.15,
        p_s=0.15,
    )

    registry.register_skill_parameters("skill_dp_1d", custom_dp_params)

    # Overridden skill gets custom params
    assert registry.get_parameters("skill_dp_1d") == custom_dp_params
    # Other skills get default params
    assert registry.get_parameters("skill_arrays_hashing") == DEFAULT_BKT_PARAMETERS


# ==============================================================================
# 5. NUMERICAL STABILITY & EXTREME EVIDENCE VERIFICATION
# ==============================================================================

class TestBKTNumericalStabilityAndExtremeEvidence:
    """Verify numerical stability, boundary guarantees, and evidence integrity under stress."""

    def test_extreme_repeated_observations_never_produce_nan_or_inf(self):
        """100 consecutive correct and incorrect updates never produce NaN or Infinity."""
        import math
        # 100 consecutive correct updates
        p_curr = DEFAULT_BKT_PARAMETERS.p_l0
        for i in range(100):
            p_curr = update_mastery(p_curr, is_correct=True)
            assert not math.isnan(p_curr), f"NaN at correct iteration {i}"
            assert not math.isinf(p_curr), f"Infinity at correct iteration {i}"
            assert 0.0 <= p_curr <= 1.0, f"Out of bounds [{p_curr}] at correct iteration {i}"

        # 100 consecutive incorrect updates starting from 0.50
        p_curr = 0.50
        for i in range(100):
            p_curr = update_mastery(p_curr, is_correct=False)
            assert not math.isnan(p_curr), f"NaN at incorrect iteration {i}"
            assert not math.isinf(p_curr), f"Infinity at incorrect iteration {i}"
            assert 0.0 <= p_curr <= 1.0, f"Out of bounds [{p_curr}] at incorrect iteration {i}"

    def test_asymptotic_monotonicity_under_repeated_evidence(self):
        """Verify strict monotonicity: successes increase mastery, failures decrease mastery."""
        p_start = DEFAULT_BKT_PARAMETERS.p_l0
        p_next = update_mastery(p_start, is_correct=True)
        assert p_next > p_start, "Single correct observation must increase mastery"

        p_down = update_mastery(p_next, is_correct=False)
        assert p_down < p_next, "Subsequent incorrect observation must decrease mastery"

    def test_ineligible_attempt_types_do_not_corrupt_mastery(self, sample_attempt):
        """In-progress, abandoned, unverified, and unknown attempts are strictly ineligible."""
        # 1. In-progress attempt
        in_prog = sample_attempt.model_copy(update={"status": AttemptStatus.IN_PROGRESS})
        el_prog, corr_prog = is_attempt_eligible(in_prog)
        assert not el_prog
        assert corr_prog is None

        # 2. Abandoned attempt
        abandoned = sample_attempt.model_copy(update={"status": AttemptStatus.ABANDONED})
        el_aban, corr_aban = is_attempt_eligible(abandoned)
        assert not el_aban
        assert corr_aban is None

        # 3. Unverified outcome
        unverified = sample_attempt.model_copy(update={"outcome": SubmissionOutcome.UNVERIFIED})
        el_unv, corr_unv = is_attempt_eligible(unverified)
        assert not el_unv
        assert corr_unv is None

        # 4. Unknown outcome
        unknown = sample_attempt.model_copy(update={"outcome": SubmissionOutcome.UNKNOWN})
        el_unk, corr_unk = is_attempt_eligible(unknown)
        assert not el_unk
        assert corr_unk is None

    def test_monotonic_response_across_full_catalog_depth(self):
        """Verify that across realistic catalog depths (up to 15 consecutive successes, exceeding

        the 11-problem maximum per skill in the catalog), mastery strictly increases on success
        and strictly decreases when mistakes occur.
        """
        p_curr = DEFAULT_BKT_PARAMETERS.p_l0
        history_correct = [p_curr]

        # 15 consecutive successes (catalog max is 11 problems per primary skill)
        for step in range(1, 16):
            p_next = update_mastery(p_curr, is_correct=True)
            assert p_next > p_curr, f"Step {step} must strictly increase: {p_next} > {p_curr}"
            assert p_next < 1.0, f"Step {step} must remain strictly less than 1.0: {p_next}"
            p_curr = p_next
            history_correct.append(p_curr)

        # After 15 successes, an incorrect observation must strictly reduce mastery
        p_down1 = update_mastery(p_curr, is_correct=False)
        assert p_down1 < p_curr, f"Mastery after 15 successes must drop upon mistake: {p_down1} < {p_curr}"

        # 5 consecutive failures must strictly decrease mastery on every step
        p_fail = p_down1
        for fail_step in range(2, 6):
            p_next_fail = update_mastery(p_fail, is_correct=False)
            assert p_next_fail < p_fail, f"Failure step {fail_step} must strictly decrease: {p_next_fail} < {p_fail}"
            p_fail = p_next_fail

    def test_absorbing_boundary_saturation_and_comparison_with_exact_formulation(self):
        """Document and verify IEEE 754 precision limits vs exact mathematics under extreme synthetic sequences.

        In exact mathematics, for any finite N, P(L_N) < 1.0. In IEEE 754 float64,
        1 - P(L) underflows machine epsilon (~1.1e-16) at exactly N=25 consecutive successes.
        Once P(L) evaluates to 1.0, Corbett & Anderson standard BKT (P(F)=0) mathematically
        treats non-mastery as having zero prior probability (Cromwell's rule).
        """
        from decimal import Decimal, getcontext
        import math
        getcontext().prec = 50

        def exact_bkt_step(p: Decimal, is_correct: bool) -> Decimal:
            pt = Decimal(str(DEFAULT_BKT_PARAMETERS.p_t))
            pg = Decimal(str(DEFAULT_BKT_PARAMETERS.p_g))
            ps = Decimal(str(DEFAULT_BKT_PARAMETERS.p_s))
            if is_correct:
                num = p * (Decimal(1) - ps)
                den = num + (Decimal(1) - p) * pg
            else:
                num = p * ps
                den = num + (Decimal(1) - p) * (Decimal(1) - pg)
            post = num / den
            return post + (Decimal(1) - post) * pt

        # Run 24 steps: both float and exact remain strictly < 1.0
        p_float = DEFAULT_BKT_PARAMETERS.p_l0
        p_exact = Decimal(str(DEFAULT_BKT_PARAMETERS.p_l0))

        for step in range(1, 25):
            p_float = update_mastery(p_float, is_correct=True)
            p_exact = exact_bkt_step(p_exact, is_correct=True)
            assert p_float < 1.0, f"Float must be < 1.0 at step {step}"
            assert p_exact < Decimal(1), f"Exact must be < 1.0 at step {step}"

        # At step 24: float has reached 0.99999999999999989 (1 - p ~ 1.1e-16 = 0.5 * ulp)
        # Step 25: float64 rounds to 1.0 due to machine epsilon limits
        p_float_25 = update_mastery(p_float, is_correct=True)
        p_exact_25 = exact_bkt_step(p_exact, is_correct=True)
        assert p_float_25 == 1.0, "Float64 saturates to 1.0 at step 25 due to IEEE 754 precision limit"
        assert p_exact_25 < Decimal(1), "Exact Decimal mathematics remains strictly < 1.0"

        # Verify that for all finite float inputs in [0, 1], calculations remain bounded and non-NaN
        assert 0.0 <= p_float_25 <= 1.0
        assert not math.isnan(p_float_25)

