"""Thought Trace — Deterministic Rule-Based Recommendation Engine (Phase 7A).

Pure calculation module for generating explainable, prioritized practice
recommendations from Bayesian Knowledge Tracing (BKT) student knowledge states
and curated problem catalog metadata.

MATHEMATICAL & PEDAGOGICAL PRINCIPLES:
-------------------------------------
1. Defensible Evidence:
   - Uses BKT latent mastery beliefs P(L_t) and evidence counts to diagnose need.
   - Distinguishes unassessed skills (evidenceCount == 0) from low-mastery gaps (evidenceCount >= 1).
   - Current BKT parameters and recommendation thresholds are provisional heuristics,
     NOT empirically calibrated predictive psychometrics.
   - Mastery probability is never interpreted as hiring probability, company-selection
     probability, or guarantee of interview readiness.
   - Confidence, elapsed time, failed submissions, and AI assistance are strictly
     decoupled from correctness and do not distort recommendation ranking.

2. Transparent Deterministic Rules:
   - PREREQUISITE_REINFORCEMENT: If a prerequisite skill has an active gap or is unassessed,
     recommend reinforcing the prerequisite before or alongside downstream skills.
   - KNOWLEDGE_GAP_DETECTED: Skills with completed attempt evidence where P(L) < mastery_threshold.
   - DIAGNOSTIC_BASELINE: Skills with zero evidence are recommended with introductory problems,
     respecting prerequisite topological ordering (foundational skills first).
   - CONFIDENCE_BUILDING: Skills approaching mastery (mastery_threshold <= P(L) < high_mastery_threshold).
   - SPACED_REPETITION: Mastered skills (P(L) >= high_mastery_threshold with sufficient evidence).

3. Catalog Integrity:
   - Recommendations reference ONLY active problems in the curated problem catalog.
   - Respects problem skill mappings and difficulty suitability.
   - Strictly deterministic: identical inputs yield identical ordered recommendations.
"""
from datetime import datetime, timezone
from dataclasses import dataclass
import hashlib
from typing import Dict, List, Optional, Set, Tuple

from backend.app.data.skills import (
    SUPPORTED_SKILL_IDS,
    SUPPORTED_SKILLS_MAP,
    SeedSkill,
)
from backend.app.schemas.attempt import (
    AIAssistanceLevel,
    AttemptResponse,
    AttemptStatus,
    SubmissionOutcome,
)
from backend.app.schemas.knowledge import KnowledgeState
from backend.app.schemas.problem import (
    MappingRelationship,
    ProblemResponse,
    ProblemStatus,
)
from backend.app.schemas.recommendation import (
    RecommendationConfig,
    RecommendationReasonCode,
    RecommendationResponse,
    RecommendationStatus,
)

DEFAULT_CONFIG = RecommendationConfig()

# Documented thresholds and bounded adjustment weights (Phase 13B):
CONFIDENCE_HIGH_THRESHOLD = 4  # Likert >= 4 indicates High / Very High confidence
CONFIDENCE_LOW_THRESHOLD = 2   # Likert <= 2 indicates Low / Very Low confidence

BOOST_AI_ASSISTANCE = 1.0          # Follow-up boost for unassisted retention verification
BOOST_HIGH_CONF_FAILURE = 0.75     # Boost for high-confidence failure (edge case reinforcement)
BOOST_LOW_CONF_SUCCESS = 0.50      # Boost for tentative success (fluency reinforcement)
MAX_TOTAL_BEHAVIORAL_BOOST = 1.50  # Hard ceiling on stacked behavioral adjustments per candidate


@dataclass(frozen=True)
class SkillBehavioralContext:
    """Skill-scoped behavioral context distilled from completed attempt history."""

    has_ai_assistance: bool = False
    ai_problem_id: Optional[str] = None
    ai_problem_title: Optional[str] = None
    has_high_confidence_failure: bool = False
    high_confidence_problem_title: Optional[str] = None
    high_confidence_rating: Optional[int] = None
    has_low_confidence_success: bool = False
    low_confidence_problem_title: Optional[str] = None
    low_confidence_rating: Optional[int] = None


def extract_behavioral_contexts_by_skill(
    student_id: str,
    attempts: Optional[List[AttemptResponse]],
    problems_by_id: Dict[str, ProblemResponse],
) -> Tuple[Dict[str, SkillBehavioralContext], Set[str]]:
    """Extract skill-scoped behavioral context and active problem IDs for a student.

    Invariants Enforced:
    1. Strict Tenant Isolation: Only attempts matching student_id are inspected.
    2. Completed Attempts Only: In-progress, abandoned, or interrupted attempts are
       excluded from behavioral evidence.
    3. Active Attempt Isolation: In-progress attempts populate active_problem_ids so
       the student is never recommended a problem currently in-flight.
    4. Retention Follow-up Satisfaction: If an AI-assisted attempt was subsequently
       followed by an independent accepted attempt for the same skill, the AI follow-up
       is considered satisfied and not re-triggered.
    5. Single-Adjustment Invariant: At most one behavioral context per candidate skill.
    """
    if not attempts:
        return {}, set()

    # Strict tenant isolation
    student_attempts = [a for a in attempts if a.student_id == student_id]

    # 1. Identify active attempt problem IDs (must not be recommended)
    active_problem_ids: Set[str] = {
        a.problem_id for a in student_attempts if a.status == AttemptStatus.IN_PROGRESS
    }

    # 2. Filter to completed attempts and sort chronologically
    completed_attempts = [
        a for a in student_attempts if a.status == AttemptStatus.COMPLETED
    ]
    completed_attempts.sort(key=lambda a: (a.completed_at or a.started_at, a.id))

    # 3. Map completed attempts to each participating skill
    attempts_by_skill: Dict[str, List[AttemptResponse]] = {}
    for att in completed_attempts:
        prob = problems_by_id.get(att.problem_id)
        if not prob:
            continue
        for mapping in prob.skill_mappings:
            attempts_by_skill.setdefault(mapping.skill_id, []).append(att)

    # 4. Synthesize SkillBehavioralContext for each attempted skill
    contexts: Dict[str, SkillBehavioralContext] = {}
    for skill_id, skill_attempts in attempts_by_skill.items():
        if not skill_attempts:
            continue

        latest_attempt = skill_attempts[-1]
        latest_prob = problems_by_id.get(latest_attempt.problem_id)
        latest_prob_title = latest_prob.title if latest_prob else latest_attempt.problem_id

        # Signal 1: AI Assistance Follow-up
        # Find latest attempt that utilized AI assistance for this skill
        ai_attempt = None
        for att in reversed(skill_attempts):
            if att.ai_assistance_level and att.ai_assistance_level != AIAssistanceLevel.NONE:
                ai_attempt = att
                break

        has_ai = False
        ai_prob_id = None
        ai_prob_title = None

        if ai_attempt is not None:
            # Check if a subsequent attempt on this skill was accepted without AI assistance
            ai_order_key = (ai_attempt.completed_at or ai_attempt.started_at, ai_attempt.id)
            subsequent_independent_pass = any(
                a for a in skill_attempts
                if (a.completed_at or a.started_at, a.id) > ai_order_key
                and a.outcome == SubmissionOutcome.ACCEPTED
                and (a.ai_assistance_level is None or a.ai_assistance_level == AIAssistanceLevel.NONE)
            )
            if not subsequent_independent_pass:
                has_ai = True
                ai_prob_id = ai_attempt.problem_id
                p = problems_by_id.get(ai_prob_id)
                ai_prob_title = p.title if p else ai_prob_id

        # Signal 2: Confidence vs Evaluated Outcome on the latest attempt
        has_high_conf_failure = False
        high_conf_prob_title = None
        high_conf_rating = None

        has_low_conf_success = False
        low_conf_prob_title = None
        low_conf_rating = None

        if latest_attempt.confidence_rating is not None:
            cr = latest_attempt.confidence_rating
            is_unsuccessful = latest_attempt.outcome in (
                SubmissionOutcome.WRONG_ANSWER,
                SubmissionOutcome.TIME_LIMIT_EXCEEDED,
                SubmissionOutcome.MEMORY_LIMIT_EXCEEDED,
                SubmissionOutcome.RUNTIME_ERROR,
            )
            if cr >= CONFIDENCE_HIGH_THRESHOLD and is_unsuccessful:
                has_high_conf_failure = True
                high_conf_prob_title = latest_prob_title
                high_conf_rating = cr
            elif cr <= CONFIDENCE_LOW_THRESHOLD and latest_attempt.outcome == SubmissionOutcome.ACCEPTED:
                has_low_conf_success = True
                low_conf_prob_title = latest_prob_title
                low_conf_rating = cr

        contexts[skill_id] = SkillBehavioralContext(
            has_ai_assistance=has_ai,
            ai_problem_id=ai_prob_id,
            ai_problem_title=ai_prob_title,
            has_high_confidence_failure=has_high_conf_failure,
            high_confidence_problem_title=high_conf_prob_title,
            high_confidence_rating=high_conf_rating,
            has_low_confidence_success=has_low_conf_success,
            low_confidence_problem_title=low_conf_prob_title,
            low_confidence_rating=low_conf_rating,
        )

    return contexts, active_problem_ids


def generate_recommendation_id(
    student_id: str,
    skill_id: str,
    problem_id: str,
    primary_reason: RecommendationReasonCode,
) -> str:
    """Generate a stable, deterministic, anonymized recommendation identifier."""
    token = f"{student_id}:{skill_id}:{problem_id}:{primary_reason.value}"
    hash_digest = hashlib.sha256(token.encode("utf-8")).hexdigest()[:12]
    return f"rec_{hash_digest}"


def select_best_problem_for_skill(
    skill_id: str,
    problems: List[ProblemResponse],
    target_mastery: float,
    completed_problem_ids: Optional[Set[str]] = None,
    active_problem_ids: Optional[Set[str]] = None,
    preferred_different_from_problem_id: Optional[str] = None,
) -> Optional[ProblemResponse]:
    """Select the most pedagogically appropriate problem for a target skill.

    Selection Criteria:
    1. Active problems only.
    2. Must map to the target skill.
    3. Excludes problems currently in-flight for this student (active_problem_ids).
    4. For AI follow-up, prefers a different eligible problem (preferred_different_from_problem_id).
    5. Prefers uncompleted problems over already completed ones.
       (Falls back to completed problems only if all problems for this skill are done).
    6. Prefers primary skill mappings over secondary mappings.
    7. Difficulty matching:
       - Low mastery (< 0.40) or unassessed: prefers EASY problems.
       - Moderate mastery (0.40 to 0.70): accepts EASY or MEDIUM problems.
       - Near-mastery (>= 0.70): prefers MEDIUM or HARD challenges.
    8. Deterministic tie-breaking on normalized difficulty and problem ID.
    """
    completed_ids = completed_problem_ids or set()
    active_ids = active_problem_ids or set()

    # Filter to active problems mapping to this skill and not currently in active progress
    eligible: List[Tuple[ProblemResponse, float, bool, bool]] = []
    for prob in problems:
        if prob.status != ProblemStatus.ACTIVE:
            continue
        if prob.id in active_ids:
            continue

        mapping = next((m for m in prob.skill_mappings if m.skill_id == skill_id), None)
        if mapping is None:
            continue

        # Score problem suitability
        # Primary mapping bonus
        is_primary = mapping.relationship == MappingRelationship.PRIMARY
        mapping_weight = mapping.weight

        # Difficulty suitability score (closer to target difficulty = higher score)
        if target_mastery < 0.40:
            target_diff_score = 1.2  # Easy
        elif target_mastery < 0.70:
            target_diff_score = 2.0  # Easy-Medium
        else:
            target_diff_score = 2.8  # Medium-Hard

        diff_penalty = abs(prob.normalized_difficulty - target_diff_score)
        suitability_score = (
            (10.0 if is_primary else 3.0) * mapping_weight
            - (diff_penalty * 1.5)
        )

        is_completed = prob.id in completed_ids
        is_different = (
            preferred_different_from_problem_id is None
            or prob.id != preferred_different_from_problem_id
        )
        eligible.append((prob, suitability_score, is_completed, is_different))

    if not eligible:
        return None

    # Partitioning with preference:
    # 1. Uncompleted and Different
    # 2. Completed and Different
    # 3. Uncompleted (same problem)
    # 4. Fallback: Any eligible (same problem)
    if preferred_different_from_problem_id:
        uncompleted_diff = [e for e in eligible if not e[2] and e[3]]
        if uncompleted_diff:
            candidates = uncompleted_diff
        else:
            completed_diff = [e for e in eligible if e[2] and e[3]]
            if completed_diff:
                candidates = completed_diff
            else:
                uncompleted_same = [e for e in eligible if not e[2]]
                candidates = uncompleted_same if uncompleted_same else eligible
    else:
        uncompleted = [e for e in eligible if not e[2]]
        candidates = uncompleted if uncompleted else eligible

    # Sort deterministically:
    # 1. suitability_score descending
    # 2. normalized_difficulty ascending
    # 3. problem id ascending (tie-breaker)
    candidates.sort(key=lambda x: (-x[1], x[0].normalized_difficulty, x[0].id))
    return candidates[0][0]


def build_recommendation_rationale(
    skill: SeedSkill,
    state: KnowledgeState,
    problem: ProblemResponse,
    primary_reason: RecommendationReasonCode,
    dependent_skill_name: Optional[str] = None,
    prerequisite_name: Optional[str] = None,
    behavioral_context: Optional[SkillBehavioralContext] = None,
) -> str:
    """Construct an explainable, transparent pedagogical rationale.

    Strictly avoids claims of interview readiness, hiring probability, or company guarantees.
    Enriches with objective behavioral evidence (AI follow-up, tentative confidence) when present.
    """
    skill_name = skill["name"]
    prob_title = problem.title
    percentage = f"{state.mastery_probability * 100:.1f}%"
    dep_name = dependent_skill_name or prerequisite_name

    if primary_reason == RecommendationReasonCode.PREREQUISITE_REINFORCEMENT:
        if dep_name:
            base_rationale = (
                f"Strengthen foundational {skill_name} before advancing in {dep_name}. "
                f"Estimated mastery is {percentage} based on {state.evidence_count} "
                f"{'attempt' if state.evidence_count == 1 else 'attempts'}. "
                f"Practicing '{prob_title}' reinforces key prerequisite concepts."
            )
        else:
            base_rationale = (
                f"Review foundational {skill_name}. "
                f"Estimated mastery is {percentage} based on {state.evidence_count} "
                f"{'attempt' if state.evidence_count == 1 else 'attempts'}. "
                f"Practicing '{prob_title}' solidifies core prerequisite invariants."
            )
    elif primary_reason == RecommendationReasonCode.KNOWLEDGE_GAP_DETECTED:
        base_rationale = (
            f"Estimated mastery for {skill_name} is {percentage} based on {state.evidence_count} "
            f"{'attempt' if state.evidence_count == 1 else 'attempts'}. "
            f"Practicing '{prob_title}' directly targets identified concept gaps."
        )
    elif primary_reason == RecommendationReasonCode.DIAGNOSTIC_BASELINE:
        base_rationale = (
            f"{skill_name} has not been assessed yet. "
            f"Complete '{prob_title}' to establish your initial diagnostic baseline."
        )
    elif primary_reason == RecommendationReasonCode.CONFIDENCE_BUILDING:
        base_rationale = (
            f"Estimated mastery for {skill_name} is {percentage}. "
            f"Solving '{prob_title}' will reinforce pattern fluency and solidify mastery."
        )
    else:
        # Spaced repetition / maintenance
        base_rationale = (
            f"Maintain fluency in {skill_name} (current mastery: {percentage}). "
            f"Periodic refresh with '{prob_title}' sustains high retention."
        )

    # Append contextual behavioral explanation if an active signal is present
    if behavioral_context:
        if behavioral_context.has_ai_assistance:
            if behavioral_context.ai_problem_id == problem.id:
                note = (
                    f"Following your AI-assisted session on '{problem.title}', "
                    f"re-practicing this problem independently reinforces {skill_name} "
                    f"and verifies retention without assistance."
                )
            else:
                assisted_title = behavioral_context.ai_problem_title or "your previous session"
                note = (
                    f"Following your AI-assisted session on '{assisted_title}', "
                    f"practicing '{problem.title}' independently reinforces {skill_name} "
                    f"and verifies conceptual retention."
                )
            return f"{base_rationale} {note}"

        if behavioral_context.has_high_confidence_failure:
            fail_title = behavioral_context.high_confidence_problem_title or "your previous attempt"
            conf_val = behavioral_context.high_confidence_rating
            note = (
                f"Recent practice on '{fail_title}' was unsuccessful despite high self-reported "
                f"confidence ({conf_val}/5). Practicing '{prob_title}' helps identify subtle "
                f"edge cases and boundary constraints."
            )
            return f"{base_rationale} {note}"

        if behavioral_context.has_low_confidence_success:
            succ_title = behavioral_context.low_confidence_problem_title or "your previous attempt"
            conf_val = behavioral_context.low_confidence_rating
            note = (
                f"Your recent solution for '{succ_title}' was accepted with tentative confidence "
                f"({conf_val}/5). Practicing '{prob_title}' reinforces the pattern to build fluency "
                f"and confidence."
            )
            return f"{base_rationale} {note}"

    return base_rationale


def calculate_priority_score(
    primary_reason: RecommendationReasonCode,
    mastery_probability: float,
    evidence_count: int,
    has_prerequisite_deficit: bool = False,
    is_prerequisite_of_attempted_skill: bool = False,
    has_unassessed_prerequisite: bool = False,
    behavioral_context: Optional[SkillBehavioralContext] = None,
) -> float:
    """Compute a transparent, bounded ranking priority score in [0.0, 100.0].

    Priority Hierarchy:
    1. Active Knowledge Gaps on Foundational/Prerequisite Skills: ~85 - 95
    2. Active Knowledge Gaps on Assessed Skills: ~75 - 84.99
    3. Diagnostic Baselines for Foundational Unassessed Skills: ~60 - 74.99
    4. Diagnostic Baselines for Dependent Unassessed Skills: ~50 - 60
    5. Confidence Building for Near-Mastered Skills: ~40 - 49.99
    6. Spaced Repetition for Solidly Mastered Skills: ~20 - 39.99

    Behavioral adjustments are bounded and cannot invert or breach primary reason tiers.
    """
    boost = 0.0
    if behavioral_context:
        if behavioral_context.has_ai_assistance:
            boost += BOOST_AI_ASSISTANCE
        elif behavioral_context.has_high_confidence_failure:
            boost += BOOST_HIGH_CONF_FAILURE
        elif behavioral_context.has_low_confidence_success:
            boost += BOOST_LOW_CONF_SUCCESS
        boost = min(MAX_TOTAL_BEHAVIORAL_BOOST, boost)

    if primary_reason == RecommendationReasonCode.PREREQUISITE_REINFORCEMENT:
        # Highest urgency: demonstrated deficit blocking downstream learning
        gap = max(0.0, 1.0 - mastery_probability)
        base = 85.0 + (gap * 10.0) + boost
        return float(min(100.0, max(0.0, round(base, 2))))

    if primary_reason == RecommendationReasonCode.KNOWLEDGE_GAP_DETECTED:
        # High urgency: demonstrated error in active practice
        gap = max(0.0, 1.0 - mastery_probability)
        base = 75.0 + (gap * 10.0) + boost
        # Cap strictly below PREREQUISITE_REINFORCEMENT floor (85.0)
        return float(min(84.99, max(0.0, round(base, 2))))

    if primary_reason == RecommendationReasonCode.DIAGNOSTIC_BASELINE:
        # Moderate urgency: unassessed
        base = 60.0 + boost
        if is_prerequisite_of_attempted_skill:
            base += 8.0  # Foundational prerequisite needed by downstream attempt
        elif has_prerequisite_deficit or has_unassessed_prerequisite:
            base -= 10.0  # Defer advanced unassessed until basics established
        return float(min(74.99, max(0.0, round(base, 2))))

    if primary_reason == RecommendationReasonCode.CONFIDENCE_BUILDING:
        # Solidifying near-mastery
        base = 40.0 + (mastery_probability * 10.0) + boost
        return float(min(49.99, max(0.0, round(base, 2))))

    # Spaced repetition / maintenance
    base = 25.0 + boost
    return float(min(39.99, max(0.0, round(base, 2))))


def generate_recommendations(
    student_id: str,
    knowledge_states: List[KnowledgeState],
    problems: List[ProblemResponse],
    skills_map: Optional[Dict[str, SeedSkill]] = None,
    completed_problem_ids: Optional[Set[str]] = None,
    config: Optional[RecommendationConfig] = None,
    assessment_profile_id: Optional[str] = "prof_diagnostic_baseline_core",
    limit: Optional[int] = None,
    created_at: Optional[str] = None,
    attempts: Optional[List[AttemptResponse]] = None,
) -> List[RecommendationResponse]:
    """Pure, deterministic recommendation generation engine.

    INVARIANTS:
    1. Tenant Isolation: All recommendations are strictly tied to student_id.
    2. Catalog Parity: References only active, supported problems and skills.
    3. Idempotent & Pure: No network requests, DB calls, or mutable global state.
    4. Deterministic Ordering: Same inputs always produce bitwise-identical output.
    5. Deduplication: At most one recommendation per target skill and problem in the output.
    6. Behavioral Evidence Integration: When attempts are provided, prioritizes unassisted
       retention verification for AI-assisted skills and edge case checks for overconfident failures.
    7. Active Session Exclusion: Never recommends a problem currently in-flight for this student.
    """
    if not student_id or not student_id.strip():
        raise ValueError("student_id cannot be empty")

    cfg = config or DEFAULT_CONFIG
    effective_limit = limit if limit is not None else cfg.max_recommendations
    if effective_limit <= 0:
        return []

    active_skills_map = skills_map or SUPPORTED_SKILLS_MAP
    now_iso = (
        created_at
        or datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
    )
    completed_ids = completed_problem_ids or set()

    # Index active problems by ID for quick metadata access
    problems_by_id = {p.id: p for p in problems}

    # Extract behavioral context and active in-progress attempts
    behavioral_contexts, active_problem_ids = extract_behavioral_contexts_by_skill(
        student_id=student_id,
        attempts=attempts,
        problems_by_id=problems_by_id,
    )

    # Index knowledge states by skill ID
    states_by_skill: Dict[str, KnowledgeState] = {
        s.skill_id: s for s in knowledge_states if s.student_id == student_id
    }

    # Identify skills that have been actively attempted (evidence_count > 0)
    skills_attempted: Set[str] = {
        s.skill_id for s in knowledge_states
        if s.student_id == student_id and s.evidence_count > 0
    }

    # Determine prerequisite relationships:
    prereq_of_attempted: Set[str] = set()
    prereq_gaps_to_dependents: Dict[str, List[str]] = {}

    for attempted_id in SUPPORTED_SKILL_IDS:
        if attempted_id not in skills_attempted:
            continue
        attempted_def = active_skills_map.get(attempted_id)
        if not attempted_def:
            continue
        for p_id in attempted_def.get("prerequisite_skill_ids", []):
            prereq_of_attempted.add(p_id)
            p_state = states_by_skill.get(p_id)
            if (
                p_state is not None
                and p_state.evidence_count > 0
                and p_state.mastery_probability < cfg.prerequisite_threshold
            ):
                prereq_gaps_to_dependents.setdefault(p_id, []).append(attempted_id)

    # Track skills with unassessed prerequisites for topological diagnostic baseline ordering
    skills_with_unassessed_prereqs: Set[str] = set()
    for skill_id, skill_def in active_skills_map.items():
        for p_id in skill_def.get("prerequisite_skill_ids", []):
            p_state = states_by_skill.get(p_id)
            if p_state is None or p_state.evidence_count == 0:
                skills_with_unassessed_prereqs.add(skill_id)
                break

    # Candidate evaluation for each supported skill
    candidates: List[Tuple[RecommendationResponse, float, float, int, int]] = []
    used_problem_ids: Set[str] = set()

    # Preserve canonical skill order for tie-breaking
    skill_order_index = {sid: idx for idx, sid in enumerate(SUPPORTED_SKILL_IDS)}

    for skill_id in SUPPORTED_SKILL_IDS:
        skill_def = active_skills_map.get(skill_id)
        if not skill_def:
            continue

        state = states_by_skill.get(skill_id)
        if not state:
            continue

        p_l = state.mastery_probability
        evidence_count = state.evidence_count
        is_prereq_of_active = skill_id in prereq_of_attempted
        has_unassessed_prereq = skill_id in skills_with_unassessed_prereqs

        # Retrieve behavioral context for this skill, if any
        b_ctx = behavioral_contexts.get(skill_id)

        # Classify reason code and pedagogical situation
        reason_codes: List[RecommendationReasonCode] = []
        dep_name_for_rationale: Optional[str] = None

        if skill_id in prereq_gaps_to_dependents:
            primary_reason = RecommendationReasonCode.PREREQUISITE_REINFORCEMENT
            reason_codes.append(primary_reason)
            reason_codes.append(RecommendationReasonCode.KNOWLEDGE_GAP_DETECTED)
            first_dep_id = prereq_gaps_to_dependents[skill_id][0]
            first_dep_def = active_skills_map.get(first_dep_id)
            if first_dep_def:
                dep_name_for_rationale = first_dep_def["name"]

        elif evidence_count > 0 and p_l < cfg.mastery_threshold:
            primary_reason = RecommendationReasonCode.KNOWLEDGE_GAP_DETECTED
            reason_codes.append(primary_reason)

        elif evidence_count == 0:
            primary_reason = RecommendationReasonCode.DIAGNOSTIC_BASELINE
            reason_codes.append(primary_reason)

        elif evidence_count > 0 and p_l < cfg.high_mastery_threshold:
            primary_reason = RecommendationReasonCode.CONFIDENCE_BUILDING
            reason_codes.append(primary_reason)

        else:
            primary_reason = RecommendationReasonCode.SPACED_REPETITION
            reason_codes.append(primary_reason)

        # Select best problem from catalog, preferring a different problem if AI was used
        pref_diff_id = b_ctx.ai_problem_id if (b_ctx and b_ctx.has_ai_assistance) else None
        best_problem = select_best_problem_for_skill(
            skill_id=skill_id,
            problems=problems,
            target_mastery=p_l,
            completed_problem_ids=completed_ids,
            active_problem_ids=active_problem_ids,
            preferred_different_from_problem_id=pref_diff_id,
        )

        if not best_problem:
            continue

        priority = calculate_priority_score(
            primary_reason=primary_reason,
            mastery_probability=p_l,
            evidence_count=evidence_count,
            has_prerequisite_deficit=False,
            is_prerequisite_of_attempted_skill=is_prereq_of_active,
            has_unassessed_prerequisite=has_unassessed_prereq,
            behavioral_context=b_ctx,
        )

        rationale = build_recommendation_rationale(
            skill=skill_def,
            state=state,
            problem=best_problem,
            primary_reason=primary_reason,
            dependent_skill_name=dep_name_for_rationale,
            behavioral_context=b_ctx,
        )

        rec_id = generate_recommendation_id(
            student_id=student_id,
            skill_id=skill_id,
            problem_id=best_problem.id,
            primary_reason=primary_reason,
        )

        rec = RecommendationResponse(
            id=rec_id,
            studentId=student_id,
            problemId=best_problem.id,
            assessmentProfileId=assessment_profile_id,
            reasonCodes=reason_codes,
            targetSkillIds=[skill_id],
            rationale=rationale,
            priorityScore=priority,
            status=RecommendationStatus.PENDING,
            createdAt=now_iso,
            actedAt=None,
        )

        # Store candidate with sorting metadata
        candidates.append((
            rec,
            priority,
            p_l,
            evidence_count,
            skill_order_index.get(skill_id, 999),
        ))

    # Deterministic multi-tier sort:
    # 1. priority descending
    # 2. mastery probability ascending (lower mastery gets priority)
    # 3. evidence count descending (demonstrated gaps before unobserved)
    # 4. canonical skill catalog index ascending
    # 5. problem ID string ascending
    candidates.sort(
        key=lambda c: (
            -c[1],
            c[2],
            -c[3],
            c[4],
            c[0].problem_id,
        )
    )

    # Deduplicate by problem ID while maintaining priority order
    final_recommendations: List[RecommendationResponse] = []
    for candidate in candidates:
        rec = candidate[0]
        if rec.problem_id in used_problem_ids:
            continue

        final_recommendations.append(rec)
        used_problem_ids.add(rec.problem_id)

        if len(final_recommendations) >= effective_limit:
            break

    return final_recommendations
