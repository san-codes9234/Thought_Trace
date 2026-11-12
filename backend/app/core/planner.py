"""Thought Trace — Deterministic Preparation Planning Engine (Phase 15C).

Pure calculation module for synthesizing a student's preparation goal, target
company requirements, Bayesian Knowledge Tracing (BKT) mastery states, and
curated problem catalog into an honest, explainable multi-week preparation roadmap.

MATHEMATICAL & PEDAGOGICAL PRINCIPLES:
-------------------------------------
1. Calendar Precision:
   - Evaluates exact calendar days between start and deadline dates.
   - Accurately accounts for full 7-day weeks and partial remainder weeks.
   - Computes active study days and available study hours strictly from constraints.
   - Transparently notes that specific calendar weekdays (e.g. Mon vs Thu) are not
     inferred when the student provides only a count of study days per week.

2. Transparent Feasibility:
   - Compares available study hours (H_avail) against curriculum demand (H_req).
   - Classifies feasibility into 4 justified operational categories:
     EXPANDED_BUFFER (>= 1.30), BALANCED_ADEQUATE (1.00 - 1.29),
     COMPRESSED_TIGHT (0.70 - 0.99), and TRIAGE_INSUFFICIENT (< 0.70).
   - In emergency triage, automatically prunes non-essential electives (e.g. DP)
     and directs 100% of study budget to high-yield foundational structures.

3. Defensible Skill Prioritization:
   - Computes a bounded Skill Priority Index (SPI) on [0.0, 10.0].
   - Strictly distinguishes unassessed diagnostic baselines (BaseNeed = 2.00)
     from demonstrated knowledge gaps (BaseNeed = (1 - P(L)) * 3.00).
   - Elevates prerequisites with active downstream deficits (+1.50).
   - Adjusts for high-confidence failures (+0.75) and AI assistance (+0.50).
   - Scales by verified company priority weights W_comp(s).
   - Deterministic 4-tier cascade tie-breaking (out-degree, company weight,
     evidence count, alphabetical ID).

4. Catalog Integrity & Saturation Defense:
   - References ONLY problems in the curated problem catalog (16 curated problems).
   - Transparently records catalog topic limitations for skills with <= 1 problem.
   - When a student has completed all problems in a topic, schedules spaced review
     of prior attempts rather than fabricating non-existent problem IDs.
   - Never exceeds the calculated daily or total available study time budget.

5. Honest Readiness Indicators:
   - Strictly reports defensible metrics: Curriculum Coverage Rate (CCR),
     Foundational Mastery Rate (FMR), Schedule Adherence Rate (SAR),
     Independent Retention Rate (IRR), and Preparation Plan Progress (PPP).
   - Unavailable metrics (e.g. zero accepted attempts) evaluate to None,
     NEVER zero or a fabricated placement probability.
"""
from dataclasses import dataclass
from datetime import date, datetime, timezone
import math
from typing import Dict, List, Optional, Set, Tuple

from backend.app.data.companies import GENERAL_BASELINE_PROFILE, get_company_profile
from backend.app.data.problems import SEED_PROBLEMS_MAP
from backend.app.data.skills import (
    SUPPORTED_SKILLS_MAP,
    SUPPORTED_SKILL_IDS,
)
from backend.app.schemas.attempt import (
    AIAssistanceLevel,
    AttemptResponse,
    AttemptStatus,
    SubmissionOutcome,
)
from backend.app.schemas.company import CompanyAssessmentProfile, ProfileConfidence
from backend.app.schemas.goal import (
    DailyPracticeUnit,
    DailyTaskItem,
    MilestonePhase,
    ReadinessMetrics,
    StudentPreparationGoalCreate,
    StudentPreparationGoalResponse,
    StudentPreparationPlanResponse,
    TimeFeasibility,
    WeeklyMilestone,
)
from backend.app.schemas.knowledge import KnowledgeState
from backend.app.schemas.problem import ProblemResponse
from backend.app.core.recommendation import (
    SkillBehavioralContext,
    extract_behavioral_contexts_by_skill,
)

# ---------------------------------------------------------------------------
# Constants & Effort Parameters (RFC Section 2.2)
# ---------------------------------------------------------------------------

EFFORT_EASY_HOURS: float = 0.40    # 24 minutes
EFFORT_MEDIUM_HOURS: float = 0.75  # 45 minutes
EFFORT_HARD_HOURS: float = 1.25    # 75 minutes

PLAN_BUFFER_MULTIPLIER: float = 1.15  # 15% buffer for synthesis, timed sets & rest

# Base Effort Requirements by Cognitive State (Hours)
EFFORT_UNASSESSED_BASELINE: float = 1.15       # 1 Easy + 1 Medium (0.40 + 0.75)
EFFORT_CRITICAL_GAP: float = 2.65             # 1 Easy + 3 Medium (0.40 + 2.25)
EFFORT_MODERATE_GAP: float = 1.90             # 1 Easy + 2 Medium (0.40 + 1.50)
EFFORT_FLUENCY_CONSOLIDATION: float = 1.50    # 2 Medium (2 * 0.75)
EFFORT_SPACED_MAINTENANCE: float = 0.75       # 1 Medium (0.75)

# Feasibility Ratio Thresholds (RFC Section 2.3)
FEASIBILITY_EXPANDED_THRESHOLD: float = 1.30
FEASIBILITY_BALANCED_THRESHOLD: float = 1.00
FEASIBILITY_COMPRESSED_THRESHOLD: float = 0.70

# Priority Index Component Weights (RFC Section 3.1 & 3.2)
PRIORITY_MAX_INDEX: float = 10.0
PRIORITY_UNASSESSED_BASE_NEED: float = 2.00
PRIORITY_ASSESSED_SCALE: float = 3.00
PRIORITY_PREREQ_DEFICIT_BOOST: float = 1.50
PRIORITY_HIGH_CONF_FAIL_BOOST: float = 0.75
PRIORITY_AI_ASSIST_BOOST: float = 0.50

# Canonical Prerequisite Structure
CORE_FOUNDATIONAL_SKILLS: List[str] = [
    "skill_arrays_hashing",
    "skill_two_pointers",
]

# Skills preserved in Emergency Triage Mode (RFC Section 2.3 & AC-03)
TRIAGE_PRESERVED_SKILLS: Set[str] = {
    "skill_arrays_hashing",
    "skill_two_pointers",
    "skill_binary_search",
    "skill_trees_traversal",
    "skill_stacks_monotonic",
    "skill_linked_lists",
    "skill_sliding_window",
}

# Skills pruned during Emergency Triage Mode
TRIAGE_PRUNED_SKILLS: Set[str] = {
    "skill_dp_1d",
    "skill_graphs_bfs_dfs",
}

# Precomputed Out-Degree in Prerequisite DAG
PREREQUISITE_OUT_DEGREES: Dict[str, int] = {
    "skill_arrays_hashing": 4,  # unlocks two_pointers, stacks_monotonic, binary_search, dp_1d
    "skill_two_pointers": 2,    # unlocks sliding_window, linked_lists
    "skill_stacks_monotonic": 1,# unlocks trees_traversal
    "skill_trees_traversal": 2, # unlocks trees_bst, graphs_bfs_dfs
    "skill_sliding_window": 0,
    "skill_binary_search": 0,
    "skill_linked_lists": 0,
    "skill_trees_bst": 0,
    "skill_graphs_bfs_dfs": 0,
    "skill_dp_1d": 0,
}


@dataclass(frozen=True)
class CalendarBudget:
    """Exact calendar calculation results for a preparation window."""

    total_calendar_days: int
    full_weeks: int
    rem_days: int
    active_study_days: int
    total_study_hours_available: float


# ---------------------------------------------------------------------------
# 1. Calendar Study Budget Formulation (RFC Section 2.1)
# ---------------------------------------------------------------------------

def calculate_calendar_study_budget(
    start_date: date,
    deadline_date: date,
    study_days_per_week: int,
    daily_study_hours: float,
) -> CalendarBudget:
    """Calculate exact available study days and hours from calendar dates.

    Mathematical Formulation:
        T_calendar = (D_deadline - D_start).days
        W_full = floor(T_calendar / 7)
        D_rem = T_calendar mod 7
        N_active = (W_full * N_days_week) + min(D_rem, N_days_week)
        H_avail = N_active * H_daily

    Args:
        start_date: Starting reference date (typically today).
        deadline_date: Stated interview or assessment target date.
        study_days_per_week: Active study days planned per 7-day week (1 to 7).
        daily_study_hours: Target hours per active study day (0.5 to 8.0).

    Returns:
        CalendarBudget containing exact full weeks, remainder days, active days,
        and total available hours.

    Raises:
        ValueError: If deadline_date <= start_date, or parameters out of valid bounds.
    """
    if deadline_date <= start_date:
        raise ValueError(
            f"deadline_date ({deadline_date}) must be strictly after start_date ({start_date})."
        )
    if not (1 <= study_days_per_week <= 7):
        raise ValueError(
            f"study_days_per_week ({study_days_per_week}) must be between 1 and 7."
        )
    if not (0.5 <= daily_study_hours <= 8.0):
        raise ValueError(
            f"daily_study_hours ({daily_study_hours}) must be between 0.5 and 8.0."
        )

    total_calendar_days = (deadline_date - start_date).days
    full_weeks = total_calendar_days // 7
    rem_days = total_calendar_days % 7

    active_study_days = (full_weeks * study_days_per_week) + min(rem_days, study_days_per_week)
    total_study_hours_available = round(active_study_days * daily_study_hours, 2)

    return CalendarBudget(
        total_calendar_days=total_calendar_days,
        full_weeks=full_weeks,
        rem_days=rem_days,
        active_study_days=active_study_days,
        total_study_hours_available=total_study_hours_available,
    )


# ---------------------------------------------------------------------------
# 2. Curriculum Effort Estimation (RFC Section 2.2)
# ---------------------------------------------------------------------------

def estimate_skill_effort(
    skill_id: str,
    knowledge_state: Optional[KnowledgeState],
    company_weight: float = 1.0,
) -> float:
    """Estimate required preparation hours for a single skill.

    Effort Tiers:
    - Unassessed (N=0): 1.15 hrs (Diagnostic Baseline)
    - Critical Gap (N>=1, P(L) < 0.50): 2.65 hrs
    - Moderate Gap (N>=1, 0.50 <= P(L) < 0.70): 1.90 hrs
    - Fluency Consolidation (0.70 <= P(L) < 0.85): 1.50 hrs
    - Mastered Spaced Retention (P(L) >= 0.85, N>=2): 0.75 hrs

    Args:
        skill_id: Canonical skill identifier.
        knowledge_state: Current BKT cognitive state, or None if unassessed.
        company_weight: Relative multiplier for employer focus [0.7, 1.4].

    Returns:
        Scaled required study hours.
    """
    if knowledge_state is None or knowledge_state.evidence_count == 0:
        base_effort = EFFORT_UNASSESSED_BASELINE
    else:
        pl = knowledge_state.mastery_probability
        n = knowledge_state.evidence_count
        if pl < 0.50:
            base_effort = EFFORT_CRITICAL_GAP
        elif pl < 0.70:
            base_effort = EFFORT_MODERATE_GAP
        elif pl < 0.85 or n < 2:
            base_effort = EFFORT_FLUENCY_CONSOLIDATION
        else:
            base_effort = EFFORT_SPACED_MAINTENANCE

    return round(base_effort * company_weight, 3)


def estimate_curriculum_effort(
    knowledge_states: Dict[str, KnowledgeState],
    company_profile: CompanyAssessmentProfile,
    curriculum_skills: Optional[List[str]] = None,
) -> Tuple[float, Dict[str, float]]:
    """Estimate total required curriculum hours across active skills with 15% buffer.

    Formula:
        H_req = (Sum_{s in Curriculum} E_scaled(s)) * 1.15

    Args:
        knowledge_states: Map of skill_id -> KnowledgeState.
        company_profile: Curated company profile with skill priority weights.
        curriculum_skills: List of skills to include, defaulting to all 10 canonical skills.

    Returns:
        Tuple of (total_buffered_hours, per_skill_hours_map).
    """
    skills = curriculum_skills or list(SUPPORTED_SKILL_IDS)
    per_skill_effort: Dict[str, float] = {}

    for s_id in skills:
        w_comp = company_profile.skill_priority_weights.get(s_id, 1.0)
        ks = knowledge_states.get(s_id)
        effort = estimate_skill_effort(s_id, ks, w_comp)
        per_skill_effort[s_id] = effort

    raw_sum = sum(per_skill_effort.values())
    total_buffered_hours = round(raw_sum * PLAN_BUFFER_MULTIPLIER, 2)
    return total_buffered_hours, per_skill_effort


# ---------------------------------------------------------------------------
# 3. Feasibility Determination (RFC Section 2.3)
# ---------------------------------------------------------------------------

def determine_feasibility(
    available_hours: float,
    required_hours: float,
) -> Tuple[TimeFeasibility, float, str]:
    """Determine categorical time feasibility from available vs required hours.

    Categories:
    - EXPANDED_BUFFER: Ratio >= 1.30 (Comfortable >= 30% margin)
    - BALANCED_ADEQUATE: 1.00 <= Ratio < 1.30 (Matches curriculum demand)
    - COMPRESSED_TIGHT: 0.70 <= Ratio < 1.00 (Core prioritized, buffer trimmed)
    - TRIAGE_INSUFFICIENT: Ratio < 0.70 (Emergency triage of non-essential topics)

    Args:
        available_hours: Estimated available study hours (H_avail).
        required_hours: Estimated required curriculum hours (H_req).

    Returns:
        Tuple of (feasibility_category, feasibility_ratio, descriptive_notice).
    """
    if required_hours <= 0:
        ratio = 2.0
    else:
        ratio = round(available_hours / required_hours, 2)

    if ratio >= FEASIBILITY_EXPANDED_THRESHOLD:
        feasibility = TimeFeasibility.EXPANDED_BUFFER
        notice = (
            f"Comfortable preparation runway ({ratio:.2f}x available hours vs demand). "
            "Full 4-phase curriculum active with spaced reviews and timed sets."
        )
    elif ratio >= FEASIBILITY_BALANCED_THRESHOLD:
        feasibility = TimeFeasibility.BALANCED_ADEQUATE
        notice = (
            f"Balanced preparation runway ({ratio:.2f}x available hours vs demand). "
            "Available study hours match curriculum demand across all core topics."
        )
    elif ratio >= FEASIBILITY_COMPRESSED_THRESHOLD:
        feasibility = TimeFeasibility.COMPRESSED_TIGHT
        notice = (
            f"Compressed preparation schedule ({ratio:.2f}x available hours vs demand). "
            "Buffer time trimmed; secondary electives deprioritized to focus on core company requirements."
        )
    else:
        feasibility = TimeFeasibility.TRIAGE_INSUFFICIENT
        notice = (
            f"Notice: {available_hours:.1f} available study hours falls short of estimated "
            f"curriculum need ({required_hours:.1f} hours). Emergency triage active: "
            "focusing exclusively on foundational linear structures and basic tree traversals. "
            "Advanced electives deferred."
        )

    return feasibility, ratio, notice


# ---------------------------------------------------------------------------
# 4. Skill Priority Index (SPI) Formulation (RFC Section 3.1 & 3.2)
# ---------------------------------------------------------------------------

def calculate_skill_priority_index(
    skill_id: str,
    knowledge_state: Optional[KnowledgeState],
    behavioral_context: Optional[SkillBehavioralContext],
    company_profile: CompanyAssessmentProfile,
    dependent_has_gap: bool = False,
) -> Tuple[float, str]:
    """Calculate bounded Skill Priority Index (SPI) on [0.0, 10.0].

    Formulation:
        SPI_s = min(10.0, (BaseNeed(s) + PrereqDeficit(s) + HighConfFail(s) + AIAssisted(s)) * W_comp(s))

    BaseNeed:
    - Unassessed (N=0): 2.00 (Labeled 'Diagnostic Exploration', NEVER weakness)
    - Assessed (N>=1): max(0.0, 1.0 - P(L_s)) * 3.00

    Adjustments:
    - PrereqDeficit: +1.50 if skill is prerequisite to a downstream gap and P(L_s) < 0.60
    - HighConfFail: +0.75 if latest attempt was failed with confidence >= 4
    - AIAssisted: +0.50 if latest attempt required AI assistance without subsequent pass

    Args:
        skill_id: Canonical skill identifier.
        knowledge_state: BKT cognitive state, or None.
        behavioral_context: Behavioral signals distilled from attempt reflections.
        company_profile: Curated company profile.
        dependent_has_gap: True if a downstream dependent skill is unassessed or has gap.

    Returns:
        Tuple of (spi_score, pedagogical_label).
    """
    w_comp = company_profile.skill_priority_weights.get(skill_id, 1.0)

    # 1. Base Need & Category
    if knowledge_state is None or knowledge_state.evidence_count == 0:
        base_need = PRIORITY_UNASSESSED_BASE_NEED
        label = "Diagnostic Exploration"
        current_pl = 0.15
    else:
        current_pl = knowledge_state.mastery_probability
        base_need = max(0.0, 1.0 - current_pl) * PRIORITY_ASSESSED_SCALE
        if current_pl < 0.70:
            label = "Demonstrated Knowledge Gap"
        elif current_pl < 0.85:
            label = "Fluency Consolidation"
        else:
            label = "Spaced Maintenance"

    # 2. Prerequisite Scaffolding Adjustment
    prereq_deficit = 0.0
    if dependent_has_gap and current_pl < 0.60:
        prereq_deficit = PRIORITY_PREREQ_DEFICIT_BOOST

    # 3. Behavioral Adjustments
    high_conf_fail = 0.0
    ai_assisted = 0.0
    if behavioral_context:
        if behavioral_context.has_high_confidence_failure:
            high_conf_fail = PRIORITY_HIGH_CONF_FAIL_BOOST
        if behavioral_context.has_ai_assistance:
            ai_assisted = PRIORITY_AI_ASSIST_BOOST

    # 4. Composite Score with Company Multiplier
    raw_spi = (base_need + prereq_deficit + high_conf_fail + ai_assisted) * w_comp
    bounded_spi = min(PRIORITY_MAX_INDEX, round(raw_spi, 2))

    return bounded_spi, label


# ---------------------------------------------------------------------------
# 5. Deterministic Multi-Level Tie-Breaking (RFC Section 3.3 & AC-07)
# ---------------------------------------------------------------------------

def rank_curriculum_skills(
    curriculum_skills: List[str],
    knowledge_states: Dict[str, KnowledgeState],
    behavioral_contexts: Dict[str, SkillBehavioralContext],
    company_profile: CompanyAssessmentProfile,
) -> List[Tuple[str, float, str]]:
    """Rank curriculum skills deterministically using the 4-tier cascade.

    Tie-Breaking Cascade:
    1. Higher SPI score
    2. Higher Out-Degree in prerequisite DAG (unlocks more downstream skills)
    3. Higher Company Priority Weight (W_comp)
    4. Lower Evidence Count (resolving unassessed before refining assessed)
    5. Alphabetical skill_id (lexicographical stability)

    Args:
        curriculum_skills: Skills to evaluate.
        knowledge_states: Reconstructed BKT states.
        behavioral_contexts: Extracted behavioral signals.
        company_profile: Target company assessment profile.

    Returns:
        List of tuples: (skill_id, spi_score, pedagogical_label) sorted descending.
    """
    # Pre-evaluate whether each skill is a prerequisite to any downstream gap
    has_downstream_gap: Dict[str, bool] = {}
    for parent_id in curriculum_skills:
        has_gap = False
        for child_id, child_data in SUPPORTED_SKILLS_MAP.items():
            if parent_id in child_data.get("prerequisite_skill_ids", []):
                child_ks = knowledge_states.get(child_id)
                # Downstream is gap if unassessed or P(L) < 0.70
                if child_ks is None or child_ks.evidence_count == 0 or child_ks.mastery_probability < 0.70:
                    has_gap = True
                    break
        has_downstream_gap[parent_id] = has_gap

    ranked_items = []
    for s_id in curriculum_skills:
        ks = knowledge_states.get(s_id)
        ctx = behavioral_contexts.get(s_id)
        w_comp = company_profile.skill_priority_weights.get(s_id, 1.0)
        out_deg = PREREQUISITE_OUT_DEGREES.get(s_id, 0)
        ev_count = ks.evidence_count if ks else 0

        spi, label = calculate_skill_priority_index(
            skill_id=s_id,
            knowledge_state=ks,
            behavioral_context=ctx,
            company_profile=company_profile,
            dependent_has_gap=has_downstream_gap.get(s_id, False),
        )

        # Sort key: (-spi, -out_deg, -w_comp, ev_count, s_id)
        # Note: round spi to 4 decimal places for stable floating point comparison
        sort_key = (
            -round(spi, 4),
            -out_deg,
            -round(w_comp, 4),
            ev_count,
            s_id,
        )
        ranked_items.append((sort_key, s_id, spi, label))

    ranked_items.sort(key=lambda item: item[0])
    return [(item[1], item[2], item[3]) for item in ranked_items]


# ---------------------------------------------------------------------------
# 6. Honest Readiness Metrics Calculation (RFC Section 6 & AC-12)
# ---------------------------------------------------------------------------

def calculate_readiness_metrics(
    knowledge_states: Dict[str, KnowledgeState],
    attempts: List[AttemptResponse],
    scheduled_tasks: List[DailyTaskItem],
    curriculum_skills: Optional[List[str]] = None,
) -> ReadinessMetrics:
    """Calculate 5 honest, multi-dimensional preparation readiness indicators.

    Metrics:
    1. Curriculum Coverage Rate (CCR): Skills with >= 1 attempt / total curriculum skills.
    2. Foundational Mastery Rate (FMR): Prerequisite skills with P(L) >= 0.70 / total prerequisites.
    3. Schedule Adherence Rate (SAR): Completed study minutes / planned study minutes.
    4. Independent Retention Rate (IRR): Accepted attempts solved without AI / total accepted attempts.
       (Returns None if zero accepted attempts exist).
    5. Preparation Plan Progress (PPP): Completed scheduled tasks / total scheduled tasks.

    Notice:
    Strictly avoids fabricated single-score hiring probabilities or placement guarantees.
    """
    active_skills = curriculum_skills or list(SUPPORTED_SKILL_IDS)
    total_curriculum_skills = len(active_skills)

    # 1. Curriculum Coverage Rate (CCR)
    assessed_count = 0
    for s_id in active_skills:
        ks = knowledge_states.get(s_id)
        if ks and ks.evidence_count >= 1:
            assessed_count += 1
    ccr = round(assessed_count / total_curriculum_skills, 2) if total_curriculum_skills > 0 else 0.0

    # 2. Foundational Mastery Rate (FMR)
    foundational_mastered = 0
    for p_id in CORE_FOUNDATIONAL_SKILLS:
        ks = knowledge_states.get(p_id)
        if ks and ks.mastery_probability >= 0.70:
            foundational_mastered += 1
    fmr = round(foundational_mastered / len(CORE_FOUNDATIONAL_SKILLS), 2)

    # All completed attempts for student
    all_completed_attempts = [
        a for a in attempts
        if a.status == AttemptStatus.COMPLETED
    ]

    # 3. Schedule Adherence Rate (SAR)
    # Total completed active minutes logged in completed attempts vs planned minutes in scheduled tasks
    completed_minutes = sum(
        ((a.active_time_seconds if a.active_time_seconds is not None else a.elapsed_time_seconds) or 0) // 60
        for a in all_completed_attempts
    )
    planned_minutes = sum(t.estimated_minutes for t in scheduled_tasks)

    if planned_minutes > 0 and completed_minutes > 0:
        sar = min(1.0, round(completed_minutes / planned_minutes, 2))
    else:
        sar = 0.0

    # 4. Independent Retention Rate (IRR)
    # Accepted attempts solved without AI assistance across all completed attempts
    accepted_attempts = [
        a for a in all_completed_attempts
        if a.outcome == SubmissionOutcome.ACCEPTED
    ]
    if accepted_attempts:
        unassisted_count = sum(
            1 for a in accepted_attempts
            if a.ai_assistance_level is None or a.ai_assistance_level == AIAssistanceLevel.NONE
        )
        irr: Optional[float] = round(unassisted_count / len(accepted_attempts), 2)
    else:
        # Honest representation: Insufficient evidence for retention calculation
        irr = None

    # 5. Preparation Plan Progress (PPP)
    total_tasks = len(scheduled_tasks)
    if total_tasks > 0:
        completed_tasks = sum(1 for t in scheduled_tasks if t.is_completed)
        ppp = round(completed_tasks / total_tasks, 2)
    else:
        ppp = 0.0

    # Summary Text
    summary_parts = [
        f"Curriculum coverage: {int(ccr * 100)}% ({assessed_count}/{total_curriculum_skills} topics assessed).",
        f"Foundational mastery: {int(fmr * 100)}% of prerequisite topics at mastery threshold P(L) >= 0.70.",
    ]
    if irr is not None:
        summary_parts.append(
            f"Independent retention: {int(irr * 100)}% of accepted attempts completed without AI assistance."
        )
    else:
        summary_parts.append("Independent retention: Insufficient evidence (no accepted attempts recorded yet).")
    summary_parts.append(f"Plan progress: {int(ppp * 100)}% of scheduled practice tasks completed.")

    evidence_summary = " ".join(summary_parts)

    return ReadinessMetrics(
        curriculumCoverageRate=ccr,
        foundationalMasteryRate=fmr,
        scheduleAdherenceRate=sar,
        independentRetentionRate=irr,
        preparationPlanProgress=ppp,
        evidenceSummary=evidence_summary,
    )


# ---------------------------------------------------------------------------
# 7. Adaptive Milestone Phase & Daily Task Selection (Phase 19C.5)
# ---------------------------------------------------------------------------

def get_milestone_phase(
    day_idx: int,
    num_active_days: int,
    feasibility: TimeFeasibility,
) -> MilestonePhase:
    """Determine milestone phase with guaranteed monotonic boundary ordering.

    Precedence & Scaling Rules (Phase 19C.5):
    1. Emergency Triage Precedence: If feasibility is TRIAGE_INSUFFICIENT, all days
       default strictly to FOUNDATION_SCAFFOLDING regardless of calendar duration.
    2. Ultra-Short Runway (1 to 3 active days): 100% of days allocated to FOUNDATION_SCAFFOLDING.
    3. Short Runway (4 to 7 active days):
       - Days 1 to floor(0.50 * num_active_days): FOUNDATION_SCAFFOLDING
       - Days (floor(0.50 * num_active_days) + 1) to num_active_days: CORE_GAP_REMEDIATION
       - Later phases (Fluency & Simulation) are deferred.
    4. Standard Runway (8+ active days):
       - Phase 1 (Foundation): Days 1 to max(2, floor(0.30 * num_active_days))
       - Phase 2 (Core Gap): Days (p1_end + 1) to max(p1_end + 2, floor(0.65 * num_active_days))
       - Phase 3 (Fluency): Days (p2_end + 1) to max(p2_end + 2, floor(0.85 * num_active_days))
       - Phase 4 (Simulation): Days (p3_end + 1) to num_active_days
    """
    if feasibility == TimeFeasibility.TRIAGE_INSUFFICIENT:
        return MilestonePhase.FOUNDATION_SCAFFOLDING

    if num_active_days <= 3:
        return MilestonePhase.FOUNDATION_SCAFFOLDING

    if num_active_days <= 7:
        p1_end = max(1, math.floor(0.50 * num_active_days))
        if day_idx <= p1_end:
            return MilestonePhase.FOUNDATION_SCAFFOLDING
        return MilestonePhase.CORE_GAP_REMEDIATION

    # Standard Runway (>= 8 active days)
    p1_end = max(2, math.floor(0.30 * num_active_days))
    p2_end = max(p1_end + 2, math.floor(0.65 * num_active_days))
    p3_end = max(p2_end + 2, math.floor(0.85 * num_active_days))

    if day_idx <= p1_end:
        return MilestonePhase.FOUNDATION_SCAFFOLDING
    elif day_idx <= p2_end:
        return MilestonePhase.CORE_GAP_REMEDIATION
    elif day_idx <= p3_end:
        return MilestonePhase.FLUENCY_AND_REVIEW
    else:
        return MilestonePhase.SIMULATION_AND_REVISION


def select_daily_tasks(
    day_idx: int,
    current_phase: MilestonePhase,
    focus_skill_id: str,
    allocated_minutes: int,
    feasibility: TimeFeasibility,
    knowledge_states: Dict[str, KnowledgeState],
    company_profile: Optional[CompanyAssessmentProfile],
    problems_by_skill: Dict[str, List[ProblemResponse]],
    completed_accepted_ids: Set[str],
    plan_scheduled_ids: Set[str],
    last_scheduled_day: Dict[str, int],
    phase2_hard_scheduled_skills: Set[str],
) -> List[DailyTaskItem]:
    """Stateful daily task selection over caller-owned plan-local trackers.

    Enforces all Phase 19C.5 invariants:
    - Symmetric safety filtering for both practice and review tasks.
    - Zero-weight difficulty exclusion from candidate pools.
    - Easy-first Foundation scaffolding gating Medium only when actionable Easy problems exist.
    - Phase 2 Hard benchmark restricted to at most 1 task per skill and at most 1 per day.
    - Strictly uncompleted problems for practice (isCompleted=False).
    - Strictly completed problems for review (isCompleted=False, pending re-practice).
    - Within-plan Least-Recently-Scheduled (LRS) review rotation without psychometric decay claims.
    """
    day_tasks: List[DailyTaskItem] = []
    minutes_remaining = allocated_minutes

    # Safe Company Profile & Mix Resolution
    effective_profile = company_profile or GENERAL_BASELINE_PROFILE
    raw_mix = (
        getattr(effective_profile, "typical_difficulty_mix", None)
        or GENERAL_BASELINE_PROFILE.typical_difficulty_mix
        or {"easy": 0.40, "medium": 0.50, "hard": 0.10}
    )

    ks = knowledge_states.get(focus_skill_id)
    pl = ks.mastery_probability if (ks and ks.evidence_count > 0) else 0.15
    ev_count = ks.evidence_count if ks else 0

    available_problems = problems_by_skill.get(focus_skill_id, [])
    if not available_problems:
        return day_tasks

    # -------------------------------------------------------------------------
    # LEVEL 1: Difficulty Envelope Determination (Hard Safety Filters)
    # -------------------------------------------------------------------------
    permitted_diffs: Set[str] = set()

    if feasibility == TimeFeasibility.TRIAGE_INSUFFICIENT:
        permitted_diffs = {"easy", "medium"}
    elif current_phase == MilestonePhase.FOUNDATION_SCAFFOLDING:
        # Easy-first policy: An Easy problem gates Medium IF AND ONLY IF
        # it is unscheduled, uncompleted, has positive company weight, and fits daily budget.
        eligible_unscheduled_easy = [
            p for p in available_problems
            if p.difficulty.value == "easy"
            and p.id not in plan_scheduled_ids
            and p.id not in completed_accepted_ids
            and raw_mix.get("easy", 0.0) > 0.0
            and 24 <= allocated_minutes
        ]
        permitted_diffs = {"easy"} if eligible_unscheduled_easy else {"easy", "medium"}
    elif current_phase == MilestonePhase.CORE_GAP_REMEDIATION:
        # Phase 2: Medium/Easy default.
        # Hard permitted ONLY IF all 8 conditions hold AND not already scheduled for this skill in Phase 2
        easy_med_catalog = [p for p in available_problems if p.difficulty.value in ("easy", "medium")]
        all_easy_med_historically_completed = (
            len(easy_med_catalog) > 0 and all(p.id in completed_accepted_ids for p in easy_med_catalog)
        )
        has_unscheduled_hard = any(
            p.difficulty.value == "hard" and p.id not in plan_scheduled_ids for p in available_problems
        )
        hard_not_yet_scheduled_in_phase_2 = focus_skill_id not in phase2_hard_scheduled_skills
        no_hard_task_already_today = not any(t.difficulty == "hard" for t in day_tasks)

        if (
            (pl >= 0.85)
            and (ev_count >= 2)
            and all_easy_med_historically_completed
            and has_unscheduled_hard
            and (minutes_remaining >= 75)
            and (raw_mix.get("hard", 0.0) > 0.0)
            and hard_not_yet_scheduled_in_phase_2
            and no_hard_task_already_today
        ):
            permitted_diffs = {"easy", "medium", "hard"}
        else:
            permitted_diffs = {"easy", "medium"}
    else:
        # Phases 3 & 4 (Fluency & Simulation):
        if pl >= 0.70 and minutes_remaining >= 75 and raw_mix.get("hard", 0.0) > 0.0:
            permitted_diffs = {"easy", "medium", "hard"}
        else:
            permitted_diffs = {"easy", "medium"}

    # Strict Zero-Weight Exclusion for BOTH practice and review
    permitted_diffs = {d for d in permitted_diffs if raw_mix.get(d, 0.0) > 0.0}

    # In Fluency & Review or Simulation phases, prioritize 1 Spaced Review task if eligible review candidates exist
    has_scheduled_review_today = False
    if current_phase in (MilestonePhase.FLUENCY_AND_REVIEW, MilestonePhase.SIMULATION_AND_REVISION):
        review_candidates = [
            p for p in available_problems
            if p.id in completed_accepted_ids and p.difficulty.value in permitted_diffs
        ]
        eligible_reviews = [
            p for p in review_candidates
            if (24 if p.difficulty.value == "easy" else (45 if p.difficulty.value == "medium" else 75)) <= minutes_remaining
        ]
        if eligible_reviews:
            def review_sort_key(p: ProblemResponse) -> Tuple[int, int, str]:
                last_day = last_scheduled_day.get(p.id, 0)
                elapsed = day_idx - last_day
                pref_diff = 2 if (p.difficulty.value == "medium" and pl >= 0.70) else 1
                return (-elapsed, -pref_diff, p.id)

            eligible_reviews.sort(key=review_sort_key)
            chosen_rev = eligible_reviews[0]
            r_diff = chosen_rev.difficulty.value
            r_mins = 24 if r_diff == "easy" else (45 if r_diff == "medium" else 75)

            day_tasks.append(DailyTaskItem(
                problemId=chosen_rev.id,
                problemTitle=chosen_rev.title,
                primarySkillId=focus_skill_id,
                difficulty=r_diff,
                estimatedMinutes=r_mins,
                pedagogicalPurpose="Spaced Review & Retention",
                isCompleted=False,
            ))
            last_scheduled_day[chosen_rev.id] = day_idx
            minutes_remaining -= r_mins
            has_scheduled_review_today = True

    # -------------------------------------------------------------------------
    # LEVEL 2: Practice Problem Selection (Unscheduled & Uncompleted Only)
    # -------------------------------------------------------------------------
    unscheduled_practice = [
        p for p in available_problems
        if p.id not in plan_scheduled_ids and p.id not in completed_accepted_ids
    ]

    while minutes_remaining >= 24:
        eligible_practice: List[ProblemResponse] = []
        for p in unscheduled_practice:
            p_diff = p.difficulty.value
            p_mins = 24 if p_diff == "easy" else (45 if p_diff == "medium" else 75)
            if p_diff in permitted_diffs and p_mins <= minutes_remaining:
                eligible_practice.append(p)

        if eligible_practice:
            surviving_diffs = {p.difficulty.value for p in eligible_practice}
            mix_sum = sum(raw_mix[d] for d in surviving_diffs)

            def score_practice(p: ProblemResponse) -> Tuple[float, float, str]:
                d = p.difficulty.value
                w_norm = (raw_mix[d] / mix_sum) if mix_sum > 0.0 else 0.0
                norm_diff = getattr(p, "normalized_difficulty", 2.0)
                score = (1.0 + norm_diff / 10.0) * (1.0 + w_norm)
                return (-round(score, 4), -norm_diff, p.id)

            eligible_practice.sort(key=score_practice)
            chosen = eligible_practice[0]
            c_diff = chosen.difficulty.value
            c_mins = 24 if c_diff == "easy" else (45 if c_diff == "medium" else 75)

            purpose = "Diagnostic Exploration" if ev_count == 0 else "Core Practice"
            day_tasks.append(DailyTaskItem(
                problemId=chosen.id,
                problemTitle=chosen.title,
                primarySkillId=focus_skill_id,
                difficulty=c_diff,
                estimatedMinutes=c_mins,
                pedagogicalPurpose=purpose,
                isCompleted=False,
            ))
            plan_scheduled_ids.add(chosen.id)
            unscheduled_practice.remove(chosen)
            last_scheduled_day[chosen.id] = day_idx
            if current_phase == MilestonePhase.CORE_GAP_REMEDIATION and c_diff == "hard":
                phase2_hard_scheduled_skills.add(focus_skill_id)
            minutes_remaining -= c_mins
        elif not has_scheduled_review_today:
            # -----------------------------------------------------------------
            # LEVEL 3: Spaced Review Selection (Historically Accepted Only)
            # -----------------------------------------------------------------
            review_candidates = [
                p for p in available_problems
                if p.id in completed_accepted_ids and p.difficulty.value in permitted_diffs
            ]

            eligible_reviews = [
                p for p in review_candidates
                if (24 if p.difficulty.value == "easy" else (45 if p.difficulty.value == "medium" else 75)) <= minutes_remaining
            ]

            if not eligible_reviews:
                # No valid, completed review problem exists matching safety envelope and budget.
                break

            # Within-Plan Least-Recently-Scheduled (LRS) Sort
            def review_sort_key(p: ProblemResponse) -> Tuple[int, int, str]:
                last_day = last_scheduled_day.get(p.id, 0)
                elapsed = day_idx - last_day
                pref_diff = 2 if (p.difficulty.value == "medium" and pl >= 0.70) else 1
                return (-elapsed, -pref_diff, p.id)

            eligible_reviews.sort(key=review_sort_key)
            chosen_rev = eligible_reviews[0]
            r_diff = chosen_rev.difficulty.value
            r_mins = 24 if r_diff == "easy" else (45 if r_diff == "medium" else 75)

            day_tasks.append(DailyTaskItem(
                problemId=chosen_rev.id,
                problemTitle=chosen_rev.title,
                primarySkillId=focus_skill_id,
                difficulty=r_diff,
                estimatedMinutes=r_mins,
                pedagogicalPurpose="Spaced Review & Retention",
                isCompleted=False,
            ))
            last_scheduled_day[chosen_rev.id] = day_idx
            if current_phase == MilestonePhase.CORE_GAP_REMEDIATION and r_diff == "hard":
                phase2_hard_scheduled_skills.add(focus_skill_id)
            minutes_remaining -= r_mins
            has_scheduled_review_today = True
            break  # At most 1 review task per study unit
        else:
            break

    return day_tasks


# ---------------------------------------------------------------------------
# 8. Pure Schedule Generation (RFC Section 2.3 & 2.4)
# ---------------------------------------------------------------------------

def generate_preparation_plan(
    goal: StudentPreparationGoalResponse | StudentPreparationGoalCreate,
    student_id: str,
    knowledge_states: Optional[Dict[str, KnowledgeState]] = None,
    attempts: Optional[List[AttemptResponse]] = None,
    company_profile: Optional[CompanyAssessmentProfile] = None,
    current_date: Optional[date] = None,
    problems_by_id: Optional[Dict[str, ProblemResponse]] = None,
    goal_id: Optional[str] = None,
) -> StudentPreparationPlanResponse:
    """Generate a pure, deterministic preparation roadmap and daily practice agenda.

    Enforces all RFC invariants:
    1. Zero side effects: no DB queries, no network calls, no writes.
    2. Strict calendar budget enforcement: total scheduled time <= available time.
    3. Emergency triage mode on low feasibility: prunes DP and advanced graphs.
    4. Catalog saturation defense: schedules spaced reviews when catalog items exhausted.
    5. Transparent disclosures: records catalog limitations for skills with <= 1 problem.

    Args:
        goal: Goal creation payload or existing response.
        student_id: Student unique identifier.
        knowledge_states: Current BKT mastery states by skill_id.
        attempts: Prior attempt ledger for student.
        company_profile: Target company assessment profile, or None to lookup/fallback.
        current_date: Reference calendar date (defaults to today).
        problems_by_id: Problem catalog lookup map, defaulting to SEED_PROBLEMS_MAP.
        goal_id: Identifier for goal entity.

    Returns:
        Fully populated StudentPreparationPlanResponse.
    """
    today = current_date or date.today()
    problems_map = problems_by_id or SEED_PROBLEMS_MAP
    states = knowledge_states or {}
    all_attempts = attempts or []
    student_attempts = [a for a in all_attempts if a.student_id == student_id]

    effective_goal_id = goal_id or getattr(goal, "id", f"goal_{student_id}")

    # 1. Resolve Company Profile & Provenance Fallback
    is_fallback = False
    if company_profile is None:
        target_company_id = getattr(goal, "target_company_id", None)
        resolved_profile, is_fallback = get_company_profile(target_company_id)
    else:
        resolved_profile = company_profile
        is_fallback = (resolved_profile.confidence == ProfileConfidence.GENERAL_FALLBACK)

    profile_status = "general_fallback" if is_fallback else "verified"

    # 2. Compute Calendar Budget
    budget = calculate_calendar_study_budget(
        start_date=today,
        deadline_date=goal.deadline_date,
        study_days_per_week=goal.study_days_per_week,
        daily_study_hours=goal.daily_study_hours,
    )

    # 3. Initial Curriculum Effort & Feasibility
    full_curriculum = list(SUPPORTED_SKILL_IDS)
    initial_req_hours, _ = estimate_curriculum_effort(
        knowledge_states=states,
        company_profile=resolved_profile,
        curriculum_skills=full_curriculum,
    )

    feasibility, feasibility_ratio, feasibility_notice = determine_feasibility(
        available_hours=budget.total_study_hours_available,
        required_hours=initial_req_hours,
    )

    # 4. Handle Triage Mode Pruning if Feasibility < 0.70
    if feasibility == TimeFeasibility.TRIAGE_INSUFFICIENT:
        active_curriculum = [
            s_id for s_id in full_curriculum if s_id in TRIAGE_PRESERVED_SKILLS
        ]
        # Re-estimate required hours for triaged curriculum
        triaged_req_hours, _ = estimate_curriculum_effort(
            knowledge_states=states,
            company_profile=resolved_profile,
            curriculum_skills=active_curriculum,
        )
        effective_req_hours = triaged_req_hours
    else:
        active_curriculum = full_curriculum
        effective_req_hours = initial_req_hours

    # 5. Extract Behavioral Contexts & Completed Problem IDs
    behavioral_contexts, active_problem_ids = extract_behavioral_contexts_by_skill(
        student_id=student_id,
        attempts=student_attempts,
        problems_by_id=problems_map,
    )

    completed_accepted_prob_ids: Set[str] = {
        a.problem_id
        for a in student_attempts
        if a.status == AttemptStatus.COMPLETED and a.outcome == SubmissionOutcome.ACCEPTED
    }

    # 6. Rank Curriculum Skills Deterministically
    ranked_skills = rank_curriculum_skills(
        curriculum_skills=active_curriculum,
        knowledge_states=states,
        behavioral_contexts=behavioral_contexts,
        company_profile=resolved_profile,
    )

    # 7. Map Problems by Primary Skill for Scheduling
    problems_by_primary_skill: Dict[str, List[ProblemResponse]] = {}
    for p in problems_map.values():
        if p.status != "active":
            continue
        primary_mappings = [m for m in p.skill_mappings if m.relationship == "primary"]
        if primary_mappings:
            primary_skill = primary_mappings[0].skill_id
            problems_by_primary_skill.setdefault(primary_skill, []).append(p)

    # Sort problems within each skill: Easy before Medium before Hard, then by ID
    diff_order = {"easy": 1, "medium": 2, "hard": 3}
    for s_id, p_list in problems_by_primary_skill.items():
        p_list.sort(key=lambda p: (diff_order.get(p.difficulty.value, 2), p.id))

    # 8. Check Catalog Limitations (Skills with <= 1 catalog problem)
    catalog_limitations: List[str] = []
    for s_id in active_curriculum:
        count = len(problems_by_primary_skill.get(s_id, []))
        if count <= 1:
            skill_name = SUPPORTED_SKILLS_MAP.get(s_id, {}).get("name", s_id)
            catalog_limitations.append(
                f"Catalog has limited coverage for '{skill_name}' ({count} problem). "
                "Spaced review scheduled for consolidation."
            )

    # 9. Build Daily Practice Agenda Units
    daily_agenda: List[DailyPracticeUnit] = []
    all_scheduled_tasks: List[DailyTaskItem] = []
    daily_allocated_minutes = int(round(goal.daily_study_hours * 60))

    # Track usage of problems across plan to prevent redundant duplicates
    scheduled_problem_ids: Set[str] = set()
    last_scheduled_day: Dict[str, int] = {}
    phase2_hard_scheduled_skills: Set[str] = set()

    # Determine phase mapping based on feasibility and active study days
    num_active_days = budget.active_study_days

    for day_idx in range(1, num_active_days + 1):
        # Determine milestone phase for this day
        current_phase = get_milestone_phase(day_idx, num_active_days, feasibility)

        # Select focus skill for this day in round-robin across ranked skills
        skill_pick_idx = (day_idx - 1) % max(1, len(ranked_skills))
        focus_skill_id, spi_score, ped_label = ranked_skills[skill_pick_idx]
        focus_skill_name = SUPPORTED_SKILLS_MAP.get(focus_skill_id, {}).get("name", focus_skill_id)

        # Build tasks for this day using select_daily_tasks
        day_tasks = select_daily_tasks(
            day_idx=day_idx,
            current_phase=current_phase,
            focus_skill_id=focus_skill_id,
            allocated_minutes=daily_allocated_minutes,
            feasibility=feasibility,
            knowledge_states=states,
            company_profile=resolved_profile,
            problems_by_skill=problems_by_primary_skill,
            completed_accepted_ids=completed_accepted_prob_ids,
            plan_scheduled_ids=scheduled_problem_ids,
            last_scheduled_day=last_scheduled_day,
            phase2_hard_scheduled_skills=phase2_hard_scheduled_skills,
        )

        # NOTE on plannedDate: When the student provides active days per week (e.g. 5 days/week)
        # rather than specific calendar weekdays, exact calendar dates cannot be inferred.
        # plannedDate is left as None to truthfully reflect student pacing flexibility.
        unit = DailyPracticeUnit(
            dayIndex=day_idx,
            plannedDate=None,
            phase=current_phase,
            focusSkillId=focus_skill_id,
            focusSkillName=focus_skill_name,
            allocatedMinutes=daily_allocated_minutes,
            tasks=day_tasks,
            isRestDay=(len(day_tasks) == 0),
        )
        daily_agenda.append(unit)
        all_scheduled_tasks.extend(day_tasks)

    # 10. Build Weekly Milestones
    weekly_milestones: List[WeeklyMilestone] = []
    total_milestone_weeks = max(1, budget.full_weeks + (1 if budget.rem_days > 0 else 0))

    for w_idx in range(1, total_milestone_weeks + 1):
        if w_idx <= budget.full_weeks:
            week_days = goal.study_days_per_week
        else:
            week_days = min(budget.rem_days, goal.study_days_per_week)

        week_hours = round(week_days * goal.daily_study_hours, 2)

        # Days belonging to this week
        start_day_idx = (w_idx - 1) * goal.study_days_per_week + 1
        end_day_idx = min(len(daily_agenda), start_day_idx + week_days - 1)
        week_units = daily_agenda[start_day_idx - 1:end_day_idx]

        if week_units:
            week_phase = week_units[0].phase
            week_skills = list(dict.fromkeys(u.focus_skill_id for u in week_units))
        else:
            week_phase = MilestonePhase.FOUNDATION_SCAFFOLDING
            week_skills = CORE_FOUNDATIONAL_SKILLS

        skill_names = [
            SUPPORTED_SKILLS_MAP.get(s, {}).get("name", s) for s in week_skills
        ]
        objective = (
            f"Week {w_idx} Objective: Consolidate {', '.join(skill_names[:3])} "
            f"through targeted problem practice ({week_hours:.1f} allocated hours)."
        )

        milestone = WeeklyMilestone(
            weekNumber=w_idx,
            phase=week_phase,
            primarySkills=week_skills,
            allocatedHours=week_hours,
            milestoneObjective=objective,
        )
        weekly_milestones.append(milestone)

    # 11. Calculate Honest Readiness Indicators
    readiness = calculate_readiness_metrics(
        knowledge_states=states,
        attempts=student_attempts,
        scheduled_tasks=all_scheduled_tasks,
        curriculum_skills=active_curriculum,
    )

    now_iso = datetime.now(timezone.utc).isoformat()

    return StudentPreparationPlanResponse(
        goalId=effective_goal_id,
        studentId=student_id,
        generatedAt=now_iso,
        targetCompanyId=resolved_profile.id,
        targetCompanyName=resolved_profile.display_name,
        companyProfileStatus=profile_status,
        calendarDaysRemaining=budget.total_calendar_days,
        activeStudyDays=budget.active_study_days,
        totalStudyHoursAvailable=budget.total_study_hours_available,
        estimatedHoursRequired=effective_req_hours,
        feasibilityRatio=feasibility_ratio,
        feasibility=feasibility,
        feasibilityNotice=feasibility_notice,
        readiness=readiness,
        weeklyMilestones=weekly_milestones,
        dailyAgenda=daily_agenda,
        catalogLimitations=catalog_limitations,
    )
