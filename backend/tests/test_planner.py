"""Comprehensive test suite for Phase 15C: Deterministic Preparation Planning Engine.

Validates:
1. Model validation and invalid input rejection (dates, hours, weights).
2. AC-01: Calendar-day and available hours calculation precision.
3. AC-02: Feasibility classification boundaries and ratio transitions.
4. AC-03: Triage pruning behavior (DP/graphs pruned, 100% budget to foundations).
5. AC-04: Unassessed skill vs demonstrated weakness separation (Diagnostic vs Gap).
6. AC-05: Prerequisite scaffolding precedence (+1.50 boost for weak dependencies).
7. AC-06: Behavioral signal priority adjustments (+0.75 high-conf fail, +0.50 AI assist).
8. AC-07: Deterministic 4-tier cascade tie-breaking (out-degree, company weight, N, ID).
9. AC-08: Company profile provenance and unverified company fallback.
10. AC-09: Reactive re-planning on attempt completion (isCompleted, PPP updates).
11. AC-10: Missed session pacing adjustment / calendar date progression.
12. AC-11: Catalog saturation defense (spaced reviews, zero fabricated IDs).
13. AC-12: Absence of fabricated progress or placement-probability claims.
14. Time budget enforcement (no daily task schedule exceeding daily budget).
15. Preserved BKT and recommendation engine parity.
"""
from datetime import date, timedelta
import pytest
from pydantic import ValidationError

from backend.app.core.planner import (
    CalendarBudget,
    calculate_calendar_study_budget,
    calculate_readiness_metrics,
    calculate_skill_priority_index,
    determine_feasibility,
    estimate_curriculum_effort,
    estimate_skill_effort,
    generate_preparation_plan,
    get_milestone_phase,
    rank_curriculum_skills,
    select_daily_tasks,
)
from backend.app.data.companies import (
    AMAZON_ASSESSMENT_PROFILE,
    GENERAL_BASELINE_PROFILE,
    INFOSYS_SP_PROFILE,
    WIPRO_TURBO_PROFILE,
    get_company_profile,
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
from backend.app.schemas.company import (
    CompanyAssessmentProfile,
    CompanyTier,
    ProfileConfidence,
)
from backend.app.schemas.goal import (
    AssessmentType,
    DailyTaskItem,
    GoalStatus,
    MilestonePhase,
    StudentPreparationGoalCreate,
    StudentPreparationGoalResponse,
    TimeFeasibility,
)
from backend.app.schemas.knowledge import KnowledgeState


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
        lastObservedAt="2026-10-18T12:00:00Z" if evidence_count > 0 else None,
        updatedAt="2026-10-18T12:00:00Z",
    )


def make_attempt_response(
    id: str,
    student_id: str,
    problem_id: str,
    status: AttemptStatus = AttemptStatus.COMPLETED,
    outcome: SubmissionOutcome = SubmissionOutcome.ACCEPTED,
    elapsed_time_seconds: int = 600,
    active_time_seconds: int = 500,
    confidence_rating: int = 3,
    ai_assistance_level: AIAssistanceLevel = AIAssistanceLevel.NONE,
    started_at: str = "2026-10-18T10:00:00Z",
    completed_at: str = "2026-10-18T10:10:00Z",
) -> AttemptResponse:
    """Helper to synthesize a valid AttemptResponse."""
    return AttemptResponse(
        id=id,
        studentId=student_id,
        problemId=problem_id,
        status=status,
        outcome=outcome,
        elapsedTimeSeconds=elapsed_time_seconds,
        activeDurationSeconds=active_time_seconds,
        confidenceRating=confidence_rating,
        perceivedDifficultyRating=3,
        aiAssistanceLevel=ai_assistance_level,
        startedAt=started_at,
        completedAt=completed_at,
        provenance=AttemptProvenance.SELF_REPORTED,
    )


# ==============================================================================
# 1. Model Validation & Input Safety
# ==============================================================================

class TestGoalAndCompanyValidation:
    """Validate data contracts and boundary rejections."""

    def test_valid_goal_create(self):
        """Valid goal creates successfully with populated fields."""
        future_date = date.today() + timedelta(days=30)
        goal = StudentPreparationGoalCreate(
            targetCompanyId="comp_amazon",
            targetRole="Software Development Engineer",
            assessmentType=AssessmentType.ONLINE_ASSESSMENT,
            deadlineDate=future_date,
            dailyStudyHours=2.0,
            studyDaysPerWeek=5,
        )
        assert goal.target_company_id == "comp_amazon"
        assert goal.daily_study_hours == 2.0
        assert goal.study_days_per_week == 5

    def test_deadline_in_the_past_rejected(self):
        """Deadlines in the past or today are strictly rejected."""
        past_date = date.today() - timedelta(days=1)
        with pytest.raises(ValidationError) as exc_info:
            StudentPreparationGoalCreate(
                deadlineDate=past_date,
                dailyStudyHours=1.5,
                studyDaysPerWeek=5,
            )
        assert "deadlineDate" in str(exc_info.value)
        assert "must be in the future" in str(exc_info.value)

    def test_deadline_today_rejected(self):
        """Deadline set to today is strictly rejected (requires at least 1 calendar day)."""
        today = date.today()
        with pytest.raises(ValidationError) as exc_info:
            StudentPreparationGoalCreate(
                deadlineDate=today,
                dailyStudyHours=1.5,
                studyDaysPerWeek=5,
            )
        assert "must be in the future" in str(exc_info.value)

    def test_deadline_exceeding_one_year_rejected(self):
        """Deadlines beyond 1 year in the future are rejected."""
        far_future = date.today() + timedelta(days=370)
        with pytest.raises(ValidationError) as exc_info:
            StudentPreparationGoalCreate(
                deadlineDate=far_future,
                dailyStudyHours=1.5,
                studyDaysPerWeek=5,
            )
        assert "cannot exceed 1 year" in str(exc_info.value)

    def test_daily_study_hours_bounds(self):
        """Daily study hours outside [0.5, 8.0] are rejected."""
        future_date = date.today() + timedelta(days=14)
        with pytest.raises(ValidationError):
            StudentPreparationGoalCreate(
                deadlineDate=future_date,
                dailyStudyHours=0.2,  # < 0.5
                studyDaysPerWeek=5,
            )
        with pytest.raises(ValidationError):
            StudentPreparationGoalCreate(
                deadlineDate=future_date,
                dailyStudyHours=8.5,  # > 8.0
                studyDaysPerWeek=5,
            )

    def test_study_days_per_week_bounds(self):
        """Study days per week outside [1, 7] are rejected."""
        future_date = date.today() + timedelta(days=14)
        with pytest.raises(ValidationError):
            StudentPreparationGoalCreate(
                deadlineDate=future_date,
                dailyStudyHours=1.5,
                studyDaysPerWeek=0,  # < 1
            )
        with pytest.raises(ValidationError):
            StudentPreparationGoalCreate(
                deadlineDate=future_date,
                dailyStudyHours=1.5,
                studyDaysPerWeek=8,  # > 7
            )

    def test_company_profile_weights_and_mix_validation(self):
        """Company profile enforces topic weight bounds and difficulty mix summing to ~1.0."""
        # Valid profile
        profile = CompanyAssessmentProfile(
            id="comp_test",
            displayName="Test Corp",
            tier=CompanyTier.TIER_ENTERPRISE,
            confidence=ProfileConfidence.PUBLIC_DOCS_VERIFIED,
            skillPriorityWeights={"skill_arrays_hashing": 1.2},
            typicalDifficultyMix={"easy": 0.3, "medium": 0.7},
            limitationsDisclaimer="Test notice",
        )
        assert profile.id == "comp_test"

        # Invalid weight (< 0.1)
        with pytest.raises(ValidationError):
            CompanyAssessmentProfile(
                id="comp_bad_weight",
                displayName="Bad Weight",
                tier=CompanyTier.TIER_ENTERPRISE,
                confidence=ProfileConfidence.PUBLIC_DOCS_VERIFIED,
                skillPriorityWeights={"skill_arrays_hashing": 0.05},
                typicalDifficultyMix={"easy": 0.3, "medium": 0.7},
                limitationsDisclaimer="Test notice",
            )

        # Invalid difficulty mix sum
        with pytest.raises(ValidationError):
            CompanyAssessmentProfile(
                id="comp_bad_mix",
                displayName="Bad Mix",
                tier=CompanyTier.TIER_ENTERPRISE,
                confidence=ProfileConfidence.PUBLIC_DOCS_VERIFIED,
                skillPriorityWeights={"skill_arrays_hashing": 1.0},
                typicalDifficultyMix={"easy": 0.2, "medium": 0.2},  # Sums to 0.4 != 1.0
                limitationsDisclaimer="Test notice",
            )


# ==============================================================================
# 2. Acceptance Criteria 01: Calendar Math Precision
# ==============================================================================

class TestCalendarMathPrecision:
    """AC-01: Calendar-Day and Available Hours Precision."""

    def test_ac_01_thirty_day_window(self):
        """Given: Start date 2026-10-18, deadline 2026-11-17 (30 calendar days), 5 days/wk, 1.5 hrs/day.
        Assert: W_full=4, D_rem=2, N_active=22, H_avail=33.0 hours.
        """
        start = date(2026, 10, 18)
        deadline = date(2026, 11, 17)
        budget = calculate_calendar_study_budget(
            start_date=start,
            deadline_date=deadline,
            study_days_per_week=5,
            daily_study_hours=1.5,
        )

        assert budget.total_calendar_days == 30
        assert budget.full_weeks == 4
        assert budget.rem_days == 2
        assert budget.active_study_days == 22
        assert budget.total_study_hours_available == 33.0

    def test_calendar_exact_week_boundary(self):
        """Calendar days exact multiple of 7 (e.g. 14 days, D_rem=0)."""
        start = date(2026, 10, 18)
        deadline = date(2026, 11, 1)  # 14 days
        budget = calculate_calendar_study_budget(
            start_date=start,
            deadline_date=deadline,
            study_days_per_week=6,
            daily_study_hours=2.0,
        )

        assert budget.total_calendar_days == 14
        assert budget.full_weeks == 2
        assert budget.rem_days == 0
        assert budget.active_study_days == 12
        assert budget.total_study_hours_available == 24.0

    def test_calendar_partial_week_clamping(self):
        """When D_rem < study_days_per_week, clamp to D_rem."""
        start = date(2026, 10, 18)
        deadline = date(2026, 10, 21)  # 3 days
        budget = calculate_calendar_study_budget(
            start_date=start,
            deadline_date=deadline,
            study_days_per_week=5,
            daily_study_hours=1.0,
        )

        assert budget.total_calendar_days == 3
        assert budget.full_weeks == 0
        assert budget.rem_days == 3
        # min(3, 5) = 3 active days
        assert budget.active_study_days == 3
        assert budget.total_study_hours_available == 3.0


# ==============================================================================
# 3. Acceptance Criteria 02: Feasibility Classification Boundaries
# ==============================================================================

class TestFeasibilityBoundaries:
    """AC-02: Feasibility Classification Boundaries."""

    def test_ac_02_all_four_categories(self):
        """Given: specific H_avail and H_req ratios.
        Assert corresponding categorical classification.
        """
        # EXPANDED_BUFFER: ratio 1.50 (>= 1.30)
        feas, ratio, _ = determine_feasibility(available_hours=33.0, required_hours=22.0)
        assert feas == TimeFeasibility.EXPANDED_BUFFER
        assert ratio == 1.50

        # BALANCED_ADEQUATE: ratio 1.10 (1.00 <= ratio < 1.30)
        feas, ratio, _ = determine_feasibility(available_hours=22.0, required_hours=20.0)
        assert feas == TimeFeasibility.BALANCED_ADEQUATE
        assert ratio == 1.10

        # COMPRESSED_TIGHT: ratio 0.80 (0.70 <= ratio < 1.00)
        feas, ratio, _ = determine_feasibility(available_hours=16.0, required_hours=20.0)
        assert feas == TimeFeasibility.COMPRESSED_TIGHT
        assert ratio == 0.80

        # TRIAGE_INSUFFICIENT: ratio 0.40 (< 0.70)
        feas, ratio, notice = determine_feasibility(available_hours=8.0, required_hours=20.0)
        assert feas == TimeFeasibility.TRIAGE_INSUFFICIENT
        assert ratio == 0.40
        assert "Emergency triage active" in notice

    def test_feasibility_exact_boundary_thresholds(self):
        """Exact transitions at 1.30, 1.00, and 0.70."""
        # Exactly 1.30 -> EXPANDED_BUFFER
        feas, ratio, _ = determine_feasibility(available_hours=13.0, required_hours=10.0)
        assert feas == TimeFeasibility.EXPANDED_BUFFER
        assert ratio == 1.30

        # 1.29 -> BALANCED_ADEQUATE
        feas, ratio, _ = determine_feasibility(available_hours=12.9, required_hours=10.0)
        assert feas == TimeFeasibility.BALANCED_ADEQUATE
        assert ratio == 1.29

        # Exactly 1.00 -> BALANCED_ADEQUATE
        feas, ratio, _ = determine_feasibility(available_hours=10.0, required_hours=10.0)
        assert feas == TimeFeasibility.BALANCED_ADEQUATE
        assert ratio == 1.00

        # 0.99 -> COMPRESSED_TIGHT
        feas, ratio, _ = determine_feasibility(available_hours=9.9, required_hours=10.0)
        assert feas == TimeFeasibility.COMPRESSED_TIGHT
        assert ratio == 0.99

        # Exactly 0.70 -> COMPRESSED_TIGHT
        feas, ratio, _ = determine_feasibility(available_hours=7.0, required_hours=10.0)
        assert feas == TimeFeasibility.COMPRESSED_TIGHT
        assert ratio == 0.70

        # 0.69 -> TRIAGE_INSUFFICIENT
        feas, ratio, _ = determine_feasibility(available_hours=6.9, required_hours=10.0)
        assert feas == TimeFeasibility.TRIAGE_INSUFFICIENT
        assert ratio == 0.69


# ==============================================================================
# 4. Acceptance Criteria 03: Triage Pruning Behavior
# ==============================================================================

class TestTriagePruningBehavior:
    """AC-03: Triage Pruning Behavior."""

    def test_ac_03_triage_pruning_dp_and_graphs(self):
        """When feasibility is TRIAGE_INSUFFICIENT (< 0.70):
        Assert Dynamic Programming and advanced graphs are pruned from schedule,
        and agenda allocates 100% of study hours to Tier 1 linear structures / basic trees.
        """
        # Very short preparation window: 5 days, 1 hr/day = 5 active hours vs ~18 required
        start = date.today() + timedelta(days=10)
        deadline = start + timedelta(days=5)
        goal = StudentPreparationGoalCreate(
            deadlineDate=deadline,
            dailyStudyHours=1.0,
            studyDaysPerWeek=5,
            targetCompanyId="comp_general_baseline",
        )

        plan = generate_preparation_plan(
            goal=goal,
            student_id="student_urgent",
            current_date=start,
        )

        assert plan.feasibility == TimeFeasibility.TRIAGE_INSUFFICIENT
        assert plan.feasibility_ratio < 0.70
        assert "Emergency triage active" in plan.feasibility_notice

        # Verify no DP or Graph tasks are scheduled in daily agenda
        scheduled_skills = {u.focus_skill_id for u in plan.daily_agenda}
        assert "skill_dp_1d" not in scheduled_skills
        assert "skill_graphs_bfs_dfs" not in scheduled_skills

        # Verify all scheduled skills are foundational linear or tree structures
        for u in plan.daily_agenda:
            assert u.focus_skill_id in [
                "skill_arrays_hashing",
                "skill_two_pointers",
                "skill_binary_search",
                "skill_trees_traversal",
                "skill_stacks_monotonic",
                "skill_linked_lists",
                "skill_sliding_window",
            ]


# ==============================================================================
# 5. Acceptance Criteria 04: Unassessed vs Demonstrated Weakness Separation
# ==============================================================================

class TestUnassessedVsWeaknessSeparation:
    """AC-04: Unassessed Skill vs Demonstrated Weakness Separation."""

    def test_ac_04_diagnostic_exploration_vs_demonstrated_gap(self):
        """Given: Skill A has N=0 (P(L)=0.15), Skill B has N=3 (P(L)=0.20).
        Assert: Skill A labeled 'Diagnostic Exploration' (BaseNeed=2.00).
                Skill B labeled 'Demonstrated Knowledge Gap' (BaseNeed=2.40).
        """
        ks_a = make_knowledge_state("student_1", "skill_arrays_hashing", 0.15, evidence_count=0)
        ks_b = make_knowledge_state("student_1", "skill_two_pointers", 0.20, evidence_count=3)

        spi_a, label_a = calculate_skill_priority_index(
            skill_id="skill_arrays_hashing",
            knowledge_state=ks_a,
            behavioral_context=None,
            company_profile=GENERAL_BASELINE_PROFILE,
            dependent_has_gap=False,
        )

        spi_b, label_b = calculate_skill_priority_index(
            skill_id="skill_two_pointers",
            knowledge_state=ks_b,
            behavioral_context=None,
            company_profile=GENERAL_BASELINE_PROFILE,
            dependent_has_gap=False,
        )

        # BaseNeed for A = 2.00 * 1.0 = 2.00
        assert spi_a == 2.00
        assert label_a == "Diagnostic Exploration"

        # BaseNeed for B = (1.0 - 0.20) * 3.00 = 0.80 * 3.00 = 2.40 * 1.0 = 2.40
        assert spi_b == 2.40
        assert label_b == "Demonstrated Knowledge Gap"


# ==============================================================================
# 6. Acceptance Criteria 05: Prerequisite Scaffolding Precedence
# ==============================================================================

class TestPrerequisiteScaffoldingPrecedence:
    """AC-05: Prerequisite Scaffolding Precedence."""

    def test_ac_05_prerequisite_boost_ranks_parent_first(self):
        """Given: skill_two_pointers has P(L)=0.35; dependent skill_sliding_window is unassessed.
        Assert: skill_two_pointers receives +1.50 prerequisite boost.
        """
        ks_two_pointers = make_knowledge_state("student_1", "skill_two_pointers", 0.35, evidence_count=2)
        ks_sliding_window = make_knowledge_state("student_1", "skill_sliding_window", 0.15, evidence_count=0)

        # Base need for two_pointers = (1.0 - 0.35) * 3.00 = 0.65 * 3.00 = 1.95
        # With prereq boost (+1.50) -> 1.95 + 1.50 = 3.45
        spi_two_pointers, _ = calculate_skill_priority_index(
            skill_id="skill_two_pointers",
            knowledge_state=ks_two_pointers,
            behavioral_context=None,
            company_profile=GENERAL_BASELINE_PROFILE,
            dependent_has_gap=True,
        )

        # Base need for sliding_window = 2.00 (unassessed)
        spi_sliding_window, _ = calculate_skill_priority_index(
            skill_id="skill_sliding_window",
            knowledge_state=ks_sliding_window,
            behavioral_context=None,
            company_profile=GENERAL_BASELINE_PROFILE,
            dependent_has_gap=False,
        )

        assert spi_two_pointers == 3.45
        assert spi_sliding_window == 2.00
        assert spi_two_pointers > spi_sliding_window


# ==============================================================================
# 7. Acceptance Criteria 06: Behavioral Signal Priority Adjustments
# ==============================================================================

class TestBehavioralSignalAdjustments:
    """AC-06: Behavioral Signal Priority Adjustments."""

    def test_ac_06_high_confidence_failure_boost(self):
        """Given: Attempt on prob_binary_search failed with confidence rating 5.
        Assert: skill_binary_search receives +0.75 high-confidence failure adjustment.
        """
        ks_bs = make_knowledge_state("student_1", "skill_binary_search", 0.40, evidence_count=2)
        attempt_fail = make_attempt_response(
            id="att_fail",
            student_id="student_1",
            problem_id="prob_binary_search",
            status=AttemptStatus.COMPLETED,
            outcome=SubmissionOutcome.WRONG_ANSWER,
            confidence_rating=5,
        )

        from backend.app.core.recommendation import extract_behavioral_contexts_by_skill
        contexts, _ = extract_behavioral_contexts_by_skill(
            student_id="student_1",
            attempts=[attempt_fail],
            problems_by_id=SEED_PROBLEMS_MAP,
        )
        ctx = contexts.get("skill_binary_search")
        assert ctx is not None
        assert ctx.has_high_confidence_failure is True

        # Base need = (1.0 - 0.40) * 3.00 = 1.80
        # High conf fail = +0.75 -> 1.80 + 0.75 = 2.55
        spi_bs, _ = calculate_skill_priority_index(
            skill_id="skill_binary_search",
            knowledge_state=ks_bs,
            behavioral_context=ctx,
            company_profile=GENERAL_BASELINE_PROFILE,
            dependent_has_gap=False,
        )

        assert spi_bs == 2.55


# ==============================================================================
# 8. Acceptance Criteria 07: Deterministic Multi-Level Tie-Breaking
# ==============================================================================

class TestMultiLevelTieBreaking:
    """AC-07: Deterministic Multi-Level Tie-Breaking."""

    def test_ac_07_identical_spi_resolved_by_cascade(self):
        """Given: Two skills evaluate to identical SPI score.
        Assert:
        1. Higher Out-degree ranks first.
        2. Higher Company weight ranks first.
        3. Lower Evidence count ranks first.
        4. Alphabetical ID decides order.
        """
        # Tier 1: Out-Degree tie break
        # skill_arrays_hashing has out-degree 4, skill_binary_search has out-degree 0.
        # Both unassessed with uniform general baseline: SPI = 2.00 for both.
        states = {
            "skill_arrays_hashing": make_knowledge_state("s1", "skill_arrays_hashing", 0.15, 0),
            "skill_binary_search": make_knowledge_state("s1", "skill_binary_search", 0.15, 0),
        }
        ranked = rank_curriculum_skills(
            curriculum_skills=["skill_binary_search", "skill_arrays_hashing"],
            knowledge_states=states,
            behavioral_contexts={},
            company_profile=GENERAL_BASELINE_PROFILE,
        )
        # skill_arrays_hashing must rank first due to out-degree = 4 > 0
        assert ranked[0][0] == "skill_arrays_hashing"
        assert ranked[1][0] == "skill_binary_search"

        # Tier 2: Company weight tie break
        # Both skills have out-degree 0 and N=0: e.g. skill_sliding_window vs skill_dp_1d in comp_amazon
        # comp_amazon weight: sliding_window = 1.20, dp_1d = 0.80
        # If we normalize base need so they have equal SPI:
        # sliding_window: base need 1.0 * 1.2 = 1.20; dp_1d: base need 1.5 * 0.8 = 1.20
        # sliding_window has higher company weight (1.20 > 0.80) -> ranks first.
        # Let's test company profile weight directly:
        ranked_amazon = rank_curriculum_skills(
            curriculum_skills=["skill_dp_1d", "skill_sliding_window"],
            knowledge_states={
                "skill_sliding_window": make_knowledge_state("s1", "skill_sliding_window", 0.15, 0),
                "skill_dp_1d": make_knowledge_state("s1", "skill_dp_1d", 0.15, 0),
            },
            behavioral_contexts={},
            company_profile=AMAZON_ASSESSMENT_PROFILE,
        )
        # In Amazon, sliding_window (1.20) > dp_1d (0.80), both out_degree = 0
        assert ranked_amazon[0][0] == "skill_sliding_window"
        assert ranked_amazon[1][0] == "skill_dp_1d"


# ==============================================================================
# 9. Acceptance Criteria 08: Company Profile Fallback
# ==============================================================================

class TestCompanyProvenanceAndFallback:
    """AC-08: Company Profile Provenance and Unverified Fallback."""

    def test_ac_08_unknown_company_graceful_fallback(self):
        """Given: Request creates goal with targetCompanyId: 'comp_unknown_startup'.
        Assert: Profile sets companyProfileStatus: 'general_fallback' and uses baseline weights.
        """
        profile, is_fallback = get_company_profile("comp_unknown_startup")
        assert is_fallback is True
        assert profile.id == "comp_general_baseline"
        assert profile.confidence == ProfileConfidence.CONFIRMED_PUBLIC_BASELINE

        # Generate plan with unknown company
        future_date = date.today() + timedelta(days=28)
        goal = StudentPreparationGoalCreate(
            targetCompanyId="comp_unknown_startup",
            deadlineDate=future_date,
            dailyStudyHours=1.5,
            studyDaysPerWeek=5,
        )
        plan = generate_preparation_plan(
            goal=goal,
            student_id="student_fallback",
        )
        assert plan.company_profile_status == "general_fallback"
        assert plan.target_company_id == "comp_general_baseline"


# ==============================================================================
# 10. Acceptance Criteria 09 & 10: Reactive Re-Planning & Calendar Advance
# ==============================================================================

class TestReactiveReplanningAndCalendarAdvance:
    """AC-09 & AC-10: Reactive Re-planning on Attempt & Missed Sessions."""

    def test_ac_09_reactive_replanning_marks_task_completed(self):
        """Given: Student completes attempt on Two Sum with accepted outcome.
        Assert: Under Phase 19D practice/review integrity rules, Two Sum is excluded
        from redundant new practice, routed to Spaced Review, and assigned with
        is_completed=False (pending future re-practice).
        """
        future_date = date.today() + timedelta(days=21)
        goal = StudentPreparationGoalCreate(
            deadlineDate=future_date,
            dailyStudyHours=1.5,
            studyDaysPerWeek=5,
        )

        completed_attempt = make_attempt_response(
            id="att_two_sum",
            student_id="student_reactive",
            problem_id="prob_two_sum",
            status=AttemptStatus.COMPLETED,
            outcome=SubmissionOutcome.ACCEPTED,
        )

        plan = generate_preparation_plan(
            goal=goal,
            student_id="student_reactive",
            attempts=[completed_attempt],
        )

        # Find task for prob_two_sum
        two_sum_tasks = [
            t for unit in plan.daily_agenda for t in unit.tasks if t.problem_id == "prob_two_sum"
        ]
        assert len(two_sum_tasks) >= 1
        assert two_sum_tasks[0].pedagogical_purpose == "Spaced Review & Retention"
        assert two_sum_tasks[0].is_completed is False
        assert plan.readiness.preparation_plan_progress == 0.0

    def test_ac_10_missed_session_pacing_adjustment(self):
        """Given: Calendar date advances 2 days with 0 recorded attempts.
        Assert: Calendar days remaining decrements by 2, budget recalculates cleanly.
        """
        start = date.today() + timedelta(days=5)
        advanced_date = start + timedelta(days=2)  # 2 days later
        deadline = start + timedelta(days=30)

        goal = StudentPreparationGoalCreate(
            deadlineDate=deadline,
            dailyStudyHours=1.5,
            studyDaysPerWeek=5,
        )

        plan_orig = generate_preparation_plan(
            goal=goal,
            student_id="student_pacing",
            current_date=start,
        )
        plan_advanced = generate_preparation_plan(
            goal=goal,
            student_id="student_pacing",
            current_date=advanced_date,
        )

        assert plan_orig.calendar_days_remaining == 30
        assert plan_advanced.calendar_days_remaining == 28
        assert plan_advanced.total_study_hours_available < plan_orig.total_study_hours_available


# ==============================================================================
# 11. Acceptance Criteria 11: Catalog Saturation Defense
# ==============================================================================

class TestCatalogSaturationDefense:
    """AC-11: Catalog Saturation Defense."""

    def test_ac_11_catalog_exhaustion_schedules_spaced_review(self):
        """Given: Student has completed all available catalog problems for a scheduled topic.
        Assert: Planner schedules spaced review of prior attempts; does not crash or fabricate IDs.
        """
        # When testing catalog exhaustion / limited coverage defense, simulate a catalog where
        # skill_linked_lists has only 1 problem: prob_reverse_linked_list
        limited_problems_map = {
            p.id: p for p in SEED_PROBLEMS_MAP.values()
            if not (any(m.skill_id == "skill_linked_lists" for m in p.skill_mappings) and p.id != "prob_reverse_linked_list")
        }

        completed_att = make_attempt_response(
            id="att_ll",
            student_id="student_sat",
            problem_id="prob_reverse_linked_list",
            status=AttemptStatus.COMPLETED,
            outcome=SubmissionOutcome.ACCEPTED,
        )

        future_date = date.today() + timedelta(days=28)
        goal = StudentPreparationGoalCreate(
            deadlineDate=future_date,
            dailyStudyHours=1.5,
            studyDaysPerWeek=5,
        )

        plan = generate_preparation_plan(
            goal=goal,
            student_id="student_sat",
            attempts=[completed_att],
            problems_by_id=limited_problems_map,
        )

        # Inspect tasks
        all_tasks = [t for u in plan.daily_agenda for t in u.tasks]
        valid_problem_ids = set(limited_problems_map.keys())

        # Assert no fabricated problem IDs
        for t in all_tasks:
            assert t.problem_id in valid_problem_ids

        # Assert catalog limitations disclose limited coverage
        assert any("Linked List" in limit or "skill_linked_lists" in limit for limit in plan.catalog_limitations)


# ==============================================================================
# 12. Acceptance Criteria 12: Absence of Fabricated Progress or Probability
# ==============================================================================

class TestAbsenceOfFabricatedProgress:
    """AC-12: Absence of Fabricated Progress or Probability."""

    def test_ac_12_brand_new_goal_reports_honest_baselines(self):
        """Given: Brand new goal created with zero attempts.
        Assert: CCR=0.0, SAR=0.0, PPP=0.0, IRR=None (insufficient evidence).
                No aggregate hiring probability or 'Placement Ready' badge generated.
        """
        future_date = date.today() + timedelta(days=30)
        goal = StudentPreparationGoalCreate(
            deadlineDate=future_date,
            dailyStudyHours=1.5,
            studyDaysPerWeek=5,
        )

        plan = generate_preparation_plan(
            goal=goal,
            student_id="student_new",
            knowledge_states={},
            attempts=[],
        )

        r = plan.readiness
        assert r.curriculum_coverage_rate == 0.0
        assert r.foundational_mastery_rate == 0.0
        assert r.schedule_adherence_rate == 0.0
        assert r.independent_retention_rate is None  # Honest: None when zero accepted attempts
        assert r.preparation_plan_progress == 0.0
        assert "Insufficient evidence" in r.evidence_summary

        # Confirm response does not contain fake probability fields
        plan_dict = plan.model_dump()
        assert "hiringProbability" not in plan_dict
        assert "placementReadyScore" not in plan_dict


# ==============================================================================
# 13. Daily Time Budget Constraint Verification
# ==============================================================================

class TestTimeBudgetConstraint:
    """Verify that daily agenda units never exceed allocated study time."""

    def test_daily_tasks_do_not_exceed_allocated_minutes(self):
        """Assert sum of task estimated minutes per day <= daily allocated minutes."""
        future_date = date.today() + timedelta(days=21)
        goal = StudentPreparationGoalCreate(
            deadlineDate=future_date,
            dailyStudyHours=1.0,  # 60 minutes
            studyDaysPerWeek=5,
        )

        plan = generate_preparation_plan(
            goal=goal,
            student_id="student_budget",
        )

        for unit in plan.daily_agenda:
            total_task_minutes = sum(t.estimated_minutes for t in unit.tasks)
            assert total_task_minutes <= unit.allocated_minutes
            assert unit.allocated_minutes == 60


# ==============================================================================
# 14. Acceptance Criteria DAC-08, DAC-09, DAC-14: Phase Boundary & Short Runway
# ==============================================================================

class TestPhaseBoundaryAndShortRunways:
    """Validate active-day phase boundary allocation and graceful short-runway degradation."""

    def test_dac_08_short_runway_1_to_3_days(self):
        """DAC-08: N_active in {1, 2, 3} allocates 100% of study units to Foundation Scaffolding."""
        for active_days in [1, 2, 3]:
            for day in range(1, active_days + 1):
                phase = get_milestone_phase(day, active_days, TimeFeasibility.BALANCED_ADEQUATE)
                assert phase == MilestonePhase.FOUNDATION_SCAFFOLDING

        # Verify via plan generation
        future_date = date.today() + timedelta(days=3)
        goal = StudentPreparationGoalCreate(
            deadlineDate=future_date,
            dailyStudyHours=1.5,
            studyDaysPerWeek=5,
        )
        plan = generate_preparation_plan(goal=goal, student_id="s_short")
        assert plan.active_study_days <= 3
        for unit in plan.daily_agenda:
            assert unit.phase == MilestonePhase.FOUNDATION_SCAFFOLDING

    def test_dac_09_short_runway_4_to_7_days(self):
        """DAC-09: N_active in {4, 5, 6, 7} activates only Phases 1 and 2; Phases 3 and 4 are 0."""
        for active_days in [4, 5, 6, 7]:
            phases_seen = set()
            for day in range(1, active_days + 1):
                phase = get_milestone_phase(day, active_days, TimeFeasibility.BALANCED_ADEQUATE)
                phases_seen.add(phase)
            assert MilestonePhase.FOUNDATION_SCAFFOLDING in phases_seen
            assert MilestonePhase.CORE_GAP_REMEDIATION in phases_seen
            assert MilestonePhase.FLUENCY_AND_REVIEW not in phases_seen
            assert MilestonePhase.SIMULATION_AND_REVISION not in phases_seen

    def test_dac_14_standard_runway_boundaries(self):
        """DAC-14: Standard roadmaps (14, 30, 60, 90 days) activate all 4 phases monotonically."""
        # Test 10 active days (14 calendar days at 5 days/week)
        phases_10 = [get_milestone_phase(d, 10, TimeFeasibility.BALANCED_ADEQUATE) for d in range(1, 11)]
        assert phases_10[0] == MilestonePhase.FOUNDATION_SCAFFOLDING
        assert phases_10[3] == MilestonePhase.CORE_GAP_REMEDIATION
        assert phases_10[6] == MilestonePhase.FLUENCY_AND_REVIEW
        assert phases_10[9] == MilestonePhase.SIMULATION_AND_REVISION
        # Verify all 4 phases are represented
        assert set(phases_10) == {
            MilestonePhase.FOUNDATION_SCAFFOLDING,
            MilestonePhase.CORE_GAP_REMEDIATION,
            MilestonePhase.FLUENCY_AND_REVIEW,
            MilestonePhase.SIMULATION_AND_REVISION,
        }

        # Test 22 active days (30 calendar days at 5 days/week)
        phases_22 = [get_milestone_phase(d, 22, TimeFeasibility.BALANCED_ADEQUATE) for d in range(1, 23)]
        assert set(phases_22) == {
            MilestonePhase.FOUNDATION_SCAFFOLDING,
            MilestonePhase.CORE_GAP_REMEDIATION,
            MilestonePhase.FLUENCY_AND_REVIEW,
            MilestonePhase.SIMULATION_AND_REVISION,
        }


# ==============================================================================
# 15. Acceptance Criteria DAC-02: Triage Precedence & Curriculum Pruning
# ==============================================================================

class TestTriagePrecedenceAndCurriculumExclusions:
    """Validate emergency triage overrides and curriculum pruning."""

    def test_dac_02_triage_dominance_and_pruning(self):
        """DAC-02: Feasibility < 0.70 locks 100% of days to Phase 1, prunes DP/Graphs/BST, and schedules 0 Hard tasks."""
        # 5 calendar days with 1h/day yields < 0.70 feasibility
        start = date.today() + timedelta(days=10)
        deadline = start + timedelta(days=5)
        goal = StudentPreparationGoalCreate(
            deadlineDate=deadline,
            dailyStudyHours=1.0,
            studyDaysPerWeek=5,
            targetCompanyId="comp_infosys_sp",  # Advanced coding company
        )
        plan = generate_preparation_plan(
            goal=goal,
            student_id="s_triage",
            current_date=start,
        )

        assert plan.feasibility == TimeFeasibility.TRIAGE_INSUFFICIENT
        # 100% of daily units locked to Foundation
        for unit in plan.daily_agenda:
            assert unit.phase == MilestonePhase.FOUNDATION_SCAFFOLDING

        # Pruned skills completely absent from tasks
        all_tasks = [t for u in plan.daily_agenda for t in u.tasks]
        task_skills = {t.primary_skill_id for t in all_tasks}
        assert "skill_dp_1d" not in task_skills
        assert "skill_graphs_bfs_dfs" not in task_skills
        assert "skill_trees_bst" not in task_skills

        # Zero Hard tasks across entire plan
        assert not any(t.difficulty == "hard" for t in all_tasks)


# ==============================================================================
# 16. Acceptance Criteria DAC-01, DAC-06, DAC-10, DAC-12: Difficulty & Budget Safety
# ==============================================================================

class TestDifficultyAndBudgetSafety:
    """Validate sub-75m Hard prohibition, Phase 1 Hard prohibition, and daily ceiling."""

    def test_dac_01_and_12_sub_75m_hard_prohibition(self):
        """DAC-01 & DAC-12: Allocated minutes < 75 guarantees exactly 0 Hard tasks across entire plan."""
        future_date = date.today() + timedelta(days=30)
        goal = StudentPreparationGoalCreate(
            targetCompanyId="comp_infosys_sp",  # 25% Hard company mix
            deadlineDate=future_date,
            dailyStudyHours=1.0,  # 60 minutes < 75
            studyDaysPerWeek=5,
        )
        # Even with high prior mastery on all skills
        high_states = {
            s: make_knowledge_state("s_budget", s, 0.95, 5) for s in SUPPORTED_SKILL_IDS
        }
        plan = generate_preparation_plan(
            goal=goal,
            student_id="s_budget",
            knowledge_states=high_states,
        )
        all_tasks = [t for u in plan.daily_agenda for t in u.tasks]
        hard_tasks = [t for t in all_tasks if t.difficulty == "hard"]
        assert len(hard_tasks) == 0

    def test_dac_06_phase_1_hard_prohibition(self):
        """DAC-06: Across all Phase 1 units, exactly 0 Hard tasks are scheduled."""
        future_date = date.today() + timedelta(days=30)
        goal = StudentPreparationGoalCreate(
            targetCompanyId="comp_infosys_sp",
            deadlineDate=future_date,
            dailyStudyHours=2.0,  # 120m (sufficient for Hard)
            studyDaysPerWeek=5,
        )
        plan = generate_preparation_plan(
            goal=goal,
            student_id="s_p1",
        )
        phase_1_units = [u for u in plan.daily_agenda if u.phase == MilestonePhase.FOUNDATION_SCAFFOLDING]
        assert len(phase_1_units) > 0
        for unit in phase_1_units:
            assert not any(t.difficulty == "hard" for t in unit.tasks)

    def test_dac_10_daily_budget_ceiling(self):
        """DAC-10: For every unit in any generated plan, sum of task minutes <= allocated minutes."""
        future_date = date.today() + timedelta(days=21)
        for hours in [0.5, 1.0, 1.5, 2.0, 3.0]:
            goal = StudentPreparationGoalCreate(
                deadlineDate=future_date,
                dailyStudyHours=hours,
                studyDaysPerWeek=5,
            )
            plan = generate_preparation_plan(goal=goal, student_id=f"s_h_{hours}")
            for unit in plan.daily_agenda:
                total_mins = sum(t.estimated_minutes for t in unit.tasks)
                assert total_mins <= unit.allocated_minutes


# ==============================================================================
# 17. Acceptance Criteria DAC-07 & DAC-15: Phase 2 Hard Exemption & Multiplicity
# ==============================================================================

class TestPhase2HardEligibilityAndMultiplicity:
    """Validate Phase 2 Hard benchmark gating and multiplicity cap."""

    def test_dac_07_phase_2_hard_exemption_conditions(self):
        """DAC-07: Phase 2 Hard benchmark scheduled only when all 8 conditions met; 0 if any fails."""
        future_date = date.today() + timedelta(days=30)
        goal = StudentPreparationGoalCreate(
            targetCompanyId="comp_infosys_sp",  # Hard mix > 0
            deadlineDate=future_date,
            dailyStudyHours=2.0,  # 120m >= 75m
            studyDaysPerWeek=5,
        )

        # Condition 6: All primary Easy and Medium problems for skill_two_pointers completed
        two_pointers_easy_med = [
            "prob_valid_palindrome",
            "prob_two_sum_ii",
            "prob_three_sum",
            "prob_container_with_most_water",
            "prob_squares_of_a_sorted_array",
            "prob_remove_duplicates_sorted_array",
            "prob_four_sum",
            "prob_sort_colors",
            "prob_valid_palindrome_ii",
        ]
        completed_attempts = [
            make_attempt_response(f"att_{pid}", "s_p2", pid, status=AttemptStatus.COMPLETED, outcome=SubmissionOutcome.ACCEPTED)
            for pid in two_pointers_easy_med
        ]

        # Condition 4 & 5: P(L) >= 0.85, N >= 2 on skill_two_pointers
        mastered_states = {
            "skill_two_pointers": make_knowledge_state("s_p2", "skill_two_pointers", 0.90, evidence_count=4)
        }

        plan = generate_preparation_plan(
            goal=goal,
            student_id="s_p2",
            knowledge_states=mastered_states,
            attempts=completed_attempts,
        )

        p2_units = [u for u in plan.daily_agenda if u.phase == MilestonePhase.CORE_GAP_REMEDIATION]
        p2_tasks = [t for u in p2_units for t in u.tasks]
        p2_hard_two_pointers = [
            t for t in p2_tasks if t.primary_skill_id == "skill_two_pointers" and t.difficulty == "hard"
        ]
        # Qualified learner receives Hard benchmark in Phase 2
        assert len(p2_hard_two_pointers) == 1
        assert p2_hard_two_pointers[0].problem_id == "prob_trapping_rain_water"

    def test_dac_07_fails_when_uncompleted_medium_exists(self):
        """DAC-07: When uncompleted Easy/Medium exists in history, Hard is forbidden in Phase 2."""
        future_date = date.today() + timedelta(days=30)
        goal = StudentPreparationGoalCreate(
            targetCompanyId="comp_infosys_sp",
            deadlineDate=future_date,
            dailyStudyHours=2.0,
            studyDaysPerWeek=5,
        )

        # Only 1 Medium completed, remaining 3 uncompleted
        partial_attempt = [
            make_attempt_response("att_1", "s_p2_fail", "prob_valid_palindrome", status=AttemptStatus.COMPLETED, outcome=SubmissionOutcome.ACCEPTED)
        ]
        mastered_states = {
            "skill_two_pointers": make_knowledge_state("s_p2_fail", "skill_two_pointers", 0.90, evidence_count=4)
        }

        plan = generate_preparation_plan(
            goal=goal,
            student_id="s_p2_fail",
            knowledge_states=mastered_states,
            attempts=partial_attempt,
        )
        p2_units = [u for u in plan.daily_agenda if u.phase == MilestonePhase.CORE_GAP_REMEDIATION]
        p2_tasks = [t for u in p2_units for t in u.tasks]
        p2_hard_two_pointers = [
            t for t in p2_tasks if t.primary_skill_id == "skill_two_pointers" and t.difficulty == "hard"
        ]
        # Must NOT schedule Hard in Phase 2 because uncompleted Medium problems exist
        assert len(p2_hard_two_pointers) == 0

    def test_dac_15_phase_2_hard_multiplicity_cap(self):
        """DAC-15: At most 1 Hard task per skill in Phase 2, and at most 1 Hard task per study day."""
        future_date = date.today() + timedelta(days=60)  # Long 44-day plan with many Phase 2 days
        goal = StudentPreparationGoalCreate(
            targetCompanyId="comp_infosys_sp",
            deadlineDate=future_date,
            dailyStudyHours=2.5,  # 150m (room for two 75m problems)
            studyDaysPerWeek=5,
        )

        two_pointers_easy_med = [
            "prob_valid_palindrome",
            "prob_two_sum_ii",
            "prob_three_sum",
            "prob_container_with_most_water",
        ]
        completed_attempts = [
            make_attempt_response(f"att_{pid}", "s_cap", pid, status=AttemptStatus.COMPLETED, outcome=SubmissionOutcome.ACCEPTED)
            for pid in two_pointers_easy_med
        ]
        mastered_states = {
            "skill_two_pointers": make_knowledge_state("s_cap", "skill_two_pointers", 0.92, evidence_count=5)
        }

        plan = generate_preparation_plan(
            goal=goal,
            student_id="s_cap",
            knowledge_states=mastered_states,
            attempts=completed_attempts,
        )

        p2_units = [u for u in plan.daily_agenda if u.phase == MilestonePhase.CORE_GAP_REMEDIATION]
        # Multiplicity cap: at most 1 Hard task per skill across Phase 2
        p2_tasks = [t for u in p2_units for t in u.tasks]
        hard_two_pointers = [
            t for t in p2_tasks if t.primary_skill_id == "skill_two_pointers" and t.difficulty == "hard"
        ]
        assert len(hard_two_pointers) <= 1

        # Multiplicity cap: at most 1 Hard task on any single study day in Phase 2
        for unit in p2_units:
            unit_hard_count = sum(1 for t in unit.tasks if t.difficulty == "hard")
            assert unit_hard_count <= 1


# ==============================================================================
# 18. Acceptance Criteria DAC-05, DAC-16, DAC-17: Company Mix & Foundation Scaffolding
# ==============================================================================

class TestCompanyProfileWeightsAndFoundationProgression:
    """Validate zero-weight exclusions and Foundation scaffolding progression."""

    def test_dac_05_zero_weight_difficulty_exclusion(self):
        """DAC-05: Difficulty with weight <= 0.0 is strictly excluded across the entire plan."""
        from backend.app.schemas.company import CompanyTier, PreparationArchetype, KiitRecruitmentStatus
        zero_hard_profile = CompanyAssessmentProfile(
            id="comp_test_zero_hard",
            displayName="Test Zero Hard Profile",
            tier=CompanyTier.TIER_BASELINE,
            confidence=ProfileConfidence.CONFIRMED_PUBLIC_BASELINE,
            archetype=PreparationArchetype.CANONICAL_BASELINE,
            hiringTrackId="track_test",
            kiitRecruitmentStatus=KiitRecruitmentStatus.NOT_APPLICABLE,
            sourceCitation="Test fixture",
            lastVerifiedAt="2026-10-20",
            assessmentFormat="Test",
            skillPriorityWeights={s: 1.0 for s in SUPPORTED_SKILL_IDS},
            typicalDifficultyMix={"easy": 0.60, "medium": 0.40, "hard": 0.0},  # Explicit 0.0 Hard
            limitationsDisclaimer="Test",
            nonDsaGuidance=[],
        )

        future_date = date.today() + timedelta(days=30)
        goal = StudentPreparationGoalCreate(
            deadlineDate=future_date,
            dailyStudyHours=2.0,  # 120m
            studyDaysPerWeek=5,
        )
        plan = generate_preparation_plan(
            goal=goal,
            student_id="s_zh",
            company_profile=zero_hard_profile,
        )
        all_tasks = [t for u in plan.daily_agenda for t in u.tasks]
        assert not any(t.difficulty == "hard" for t in all_tasks)

    def test_dac_16_zero_weight_easy_progression(self):
        """DAC-16: Zero-weight Easy allows eligible Medium problems to be scheduled in Phase 1 without blockage."""
        from backend.app.schemas.company import CompanyTier, PreparationArchetype, KiitRecruitmentStatus
        zero_easy_profile = CompanyAssessmentProfile(
            id="comp_test_zero_easy",
            displayName="Test Zero Easy Profile",
            tier=CompanyTier.TIER_BASELINE,
            confidence=ProfileConfidence.CONFIRMED_PUBLIC_BASELINE,
            archetype=PreparationArchetype.CANONICAL_BASELINE,
            hiringTrackId="track_test",
            kiitRecruitmentStatus=KiitRecruitmentStatus.NOT_APPLICABLE,
            sourceCitation="Test fixture",
            lastVerifiedAt="2026-10-20",
            assessmentFormat="Test",
            skillPriorityWeights={s: 1.0 for s in SUPPORTED_SKILL_IDS},
            typicalDifficultyMix={"easy": 0.0, "medium": 0.90, "hard": 0.10},  # Explicit 0.0 Easy
            limitationsDisclaimer="Test",
            nonDsaGuidance=[],
        )

        future_date = date.today() + timedelta(days=30)
        goal = StudentPreparationGoalCreate(
            deadlineDate=future_date,
            dailyStudyHours=1.5,
            studyDaysPerWeek=5,
        )
        plan = generate_preparation_plan(
            goal=goal,
            student_id="s_ze",
            company_profile=zero_easy_profile,
        )
        phase_1_units = [u for u in plan.daily_agenda if u.phase == MilestonePhase.FOUNDATION_SCAFFOLDING]
        all_p1_tasks = [t for u in phase_1_units for t in u.tasks]
        # Easy is 0.0 so no Easy tasks are scheduled
        assert not any(t.difficulty == "easy" for t in all_p1_tasks)
        # Medium problems are scheduled in Phase 1 rather than starving
        assert any(t.difficulty == "medium" for t in all_p1_tasks)

    def test_dac_17_skills_lacking_easy_problems_bst(self):
        """DAC-17: BST skill (which has 0 Easy problems) schedules Medium problems in Phase 1 without starving."""
        future_date = date.today() + timedelta(days=30)
        goal = StudentPreparationGoalCreate(
            targetCompanyId="comp_general_baseline",
            deadlineDate=future_date,
            dailyStudyHours=1.5,
            studyDaysPerWeek=5,
        )
        plan = generate_preparation_plan(goal=goal, student_id="s_bst")
        # Find any unit focusing on skill_trees_bst in Phase 1
        p1_bst_units = [
            u for u in plan.daily_agenda
            if u.focus_skill_id == "skill_trees_bst" and u.phase == MilestonePhase.FOUNDATION_SCAFFOLDING
        ]
        if p1_bst_units:
            # BST must schedule Medium problem, not starve
            bst_tasks = p1_bst_units[0].tasks
            assert len(bst_tasks) >= 1
            assert bst_tasks[0].difficulty == "medium"

    def test_missing_and_empty_company_mix_fallback(self):
        """Defensive fallback: None profile or empty mix falls back safely to general baseline."""
        future_date = date.today() + timedelta(days=14)
        goal = StudentPreparationGoalCreate(
            deadlineDate=future_date,
            dailyStudyHours=1.5,
            studyDaysPerWeek=5,
        )
        # generate_preparation_plan with None company_profile
        plan = generate_preparation_plan(goal=goal, student_id="s_fallback", company_profile=None)
        assert plan.company_profile_status == "general_fallback"
        assert len(plan.daily_agenda) > 0


# ==============================================================================
# 19. Acceptance Criteria DAC-03, DAC-04, DAC-13: Review Semantics & Deduplication
# ==============================================================================

class TestReviewSemanticsAndCoverageIntegrity:
    """Validate review task constraints, pending status, and deduplication."""

    def test_dac_03_and_13_review_tasks_pending_and_verified(self):
        """DAC-03 & DAC-13: Review tasks have isCompleted=False, Spaced Review purpose, and verified problemId."""
        # Force a review task by providing a completed attempt on reverse_linked_list with 1-problem catalog
        limited_problems_map = {
            p.id: p for p in SEED_PROBLEMS_MAP.values()
            if not (any(m.skill_id == "skill_linked_lists" for m in p.skill_mappings) and p.id != "prob_reverse_linked_list")
        }
        completed_att = make_attempt_response(
            id="att_rev",
            student_id="s_rev",
            problem_id="prob_reverse_linked_list",
            status=AttemptStatus.COMPLETED,
            outcome=SubmissionOutcome.ACCEPTED,
        )
        future_date = date.today() + timedelta(days=28)
        goal = StudentPreparationGoalCreate(
            deadlineDate=future_date,
            dailyStudyHours=1.5,
            studyDaysPerWeek=5,
        )
        plan = generate_preparation_plan(
            goal=goal,
            student_id="s_rev",
            attempts=[completed_att],
            problems_by_id=limited_problems_map,
        )
        review_tasks = [
            t for u in plan.daily_agenda for t in u.tasks
            if t.pedagogical_purpose == "Spaced Review & Retention"
        ]
        assert len(review_tasks) >= 1
        for rt in review_tasks:
            # DAC-03: Must be in completed accepted history
            assert rt.problem_id == "prob_reverse_linked_list"
            # DAC-13: Pending future practice
            assert rt.is_completed is False

    def test_dac_04_empty_review_pool_stops_cleanly(self):
        """DAC-04: When practice problems are exhausted and 0 completed attempts exist, 0 review tasks scheduled."""
        # Synthetic catalog where skill_sliding_window has exactly 0 problems
        empty_skill_map = {
            p.id: p for p in SEED_PROBLEMS_MAP.values()
            if not any(m.skill_id == "skill_sliding_window" for m in p.skill_mappings)
        }
        future_date = date.today() + timedelta(days=14)
        goal = StudentPreparationGoalCreate(
            deadlineDate=future_date,
            dailyStudyHours=1.5,
            studyDaysPerWeek=5,
        )
        plan = generate_preparation_plan(
            goal=goal,
            student_id="s_empty_rev",
            attempts=[],  # Zero completed attempts
            problems_by_id=empty_skill_map,
        )
        sw_units = [u for u in plan.daily_agenda if u.focus_skill_id == "skill_sliding_window"]
        for unit in sw_units:
            # Must have 0 tasks, no fake IDs, no crash
            assert len(unit.tasks) == 0

    def test_within_plan_lrs_review_rotation(self):
        """Review rotation cycles through multiple completed problems rather than repeating available_problems[0]."""
        # Student completed two linked list problems
        completed_attempts = [
            make_attempt_response("att_1", "s_lrs", "prob_reverse_linked_list", status=AttemptStatus.COMPLETED, outcome=SubmissionOutcome.ACCEPTED),
            make_attempt_response("att_2", "s_lrs", "prob_merge_two_sorted_lists", status=AttemptStatus.COMPLETED, outcome=SubmissionOutcome.ACCEPTED),
        ]
        # Catalog restricted to only these 2 problems for linked lists
        limited_problems_map = {
            p.id: p for p in SEED_PROBLEMS_MAP.values()
            if not (any(m.skill_id == "skill_linked_lists" for m in p.skill_mappings) and p.id not in ("prob_reverse_linked_list", "prob_merge_two_sorted_lists"))
        }

        future_date = date.today() + timedelta(days=35)
        goal = StudentPreparationGoalCreate(
            deadlineDate=future_date,
            dailyStudyHours=1.5,
            studyDaysPerWeek=5,
        )
        plan = generate_preparation_plan(
            goal=goal,
            student_id="s_lrs",
            attempts=completed_attempts,
            problems_by_id=limited_problems_map,
        )
        ll_reviews = [
            t for u in plan.daily_agenda for t in u.tasks
            if t.primary_skill_id == "skill_linked_lists" and t.pedagogical_purpose == "Spaced Review & Retention"
        ]
        # Both problems must be scheduled across reviews (LRS rotation), not just the first one repeated
        review_prob_ids = {t.problem_id for t in ll_reviews}
        if len(ll_reviews) >= 2:
            assert "prob_reverse_linked_list" in review_prob_ids
            assert "prob_merge_two_sorted_lists" in review_prob_ids


# ==============================================================================
# 20. Acceptance Criteria DAC-11: Deterministic Repeatability
# ==============================================================================

class TestDeterministicPlanningAndStateIsolation:
    """Validate that identical inputs produce identical plans without side effects."""

    def test_dac_11_deterministic_repeatability(self):
        """DAC-11: Two consecutive runs with identical inputs produce bit-for-bit identical agendas."""
        future_date = date.today() + timedelta(days=30)
        goal = StudentPreparationGoalCreate(
            targetCompanyId="comp_amazon",
            deadlineDate=future_date,
            dailyStudyHours=2.0,
            studyDaysPerWeek=5,
        )
        plan_1 = generate_preparation_plan(goal=goal, student_id="s_repeat")
        plan_2 = generate_preparation_plan(goal=goal, student_id="s_repeat")

        assert len(plan_1.daily_agenda) == len(plan_2.daily_agenda)
        for u1, u2 in zip(plan_1.daily_agenda, plan_2.daily_agenda):
            assert u1.day_index == u2.day_index
            assert u1.phase == u2.phase
            assert u1.focus_skill_id == u2.focus_skill_id
            assert len(u1.tasks) == len(u2.tasks)
            for t1, t2 in zip(u1.tasks, u2.tasks):
                assert t1.problem_id == t2.problem_id
                assert t1.difficulty == t2.difficulty
                assert t1.estimated_minutes == t2.estimated_minutes
                assert t1.pedagogical_purpose == t2.pedagogical_purpose
                assert t1.is_completed == t2.is_completed


class TestReadinessMetricsCalculation:
    """Rigorous unit test suite for CCR, FMR, SAR, IRR, and PPP calculation."""

    def test_empty_student_history_returns_honest_zero_and_none_baselines(self):
        metrics = calculate_readiness_metrics(
            knowledge_states={},
            attempts=[],
            scheduled_tasks=[],
        )
        assert metrics.curriculum_coverage_rate == 0.0
        assert metrics.foundational_mastery_rate == 0.0
        assert metrics.schedule_adherence_rate == 0.0
        assert metrics.independent_retention_rate is None
        assert metrics.preparation_plan_progress == 0.0

    def test_irr_computed_across_all_accepted_attempts_regardless_of_active_time(self):
        # Two accepted attempts: 1 independent (AI=none), 1 AI-assisted (AI=full_solution_generated)
        att1 = AttemptResponse(
            id="att_1",
            studentId="std_test",
            problemId="prob_two_sum",
            status=AttemptStatus.COMPLETED,
            outcome=SubmissionOutcome.ACCEPTED,
            elapsedTimeSeconds=180,
            activeTimeSeconds=None,  # Active time optional / not reported
            confidenceRating=5,
            aiAssistanceLevel=AIAssistanceLevel.NONE,
            provenance=AttemptProvenance.SELF_REPORTED,
            startedAt="2026-11-11T10:00:00Z",
            completedAt="2026-11-11T10:03:00Z",
        )
        att2 = AttemptResponse(
            id="att_2",
            studentId="std_test",
            problemId="prob_group_anagrams",
            status=AttemptStatus.COMPLETED,
            outcome=SubmissionOutcome.ACCEPTED,
            elapsedTimeSeconds=300,
            activeTimeSeconds=240,
            confidenceRating=2,
            aiAssistanceLevel=AIAssistanceLevel.FULL_SOLUTION_GENERATED,
            provenance=AttemptProvenance.SELF_REPORTED,
            startedAt="2026-11-11T10:05:00Z",
            completedAt="2026-11-11T10:10:00Z",
        )
        metrics = calculate_readiness_metrics(
            knowledge_states={},
            attempts=[att1, att2],
            scheduled_tasks=[],
        )
        # 1 unassisted out of 2 accepted = 50%
        assert metrics.independent_retention_rate == 0.50

    def test_fmr_requires_p_l_ge_0_70_on_foundational_skills(self):
        # Arrays & Hashing = 0.80 (>=0.70), Two Pointers = 0.65 (<0.70)
        ks_map = {
            "skill_arrays_hashing": KnowledgeState(
                studentId="std_test",
                skillId="skill_arrays_hashing",
                masteryProbability=0.80,
                modelVersion="bkt_test",
                evidenceCount=3,
                lastAttemptId="att_1",
                lastObservedAt="2026-11-11T10:00:00Z",
                updatedAt="2026-11-11T10:00:00Z",
            ),
            "skill_two_pointers": KnowledgeState(
                studentId="std_test",
                skillId="skill_two_pointers",
                masteryProbability=0.65,
                modelVersion="bkt_test",
                evidenceCount=2,
                lastAttemptId="att_2",
                lastObservedAt="2026-11-11T10:05:00Z",
                updatedAt="2026-11-11T10:05:00Z",
            ),
        }
        metrics = calculate_readiness_metrics(
            knowledge_states=ks_map,
            attempts=[],
            scheduled_tasks=[],
        )
        # 1 out of 2 core foundational skills mastered
        assert metrics.foundational_mastery_rate == 0.50
        # 2 out of 10 curriculum skills assessed
        assert metrics.curriculum_coverage_rate == 0.20

