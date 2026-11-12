"""Thought Trace — Timed Coding-Round Assessment Simulator Core Engine.

Pure deterministic engine for generating assessment problem sets, validating
assessment constraints, tracking independent vs. AI-assisted problem attempts,
and computing objective performance summaries without fabricated pass probabilities.
"""
from datetime import datetime, timezone
from typing import Dict, List, Optional, Set, Tuple

from backend.app.data.companies import get_company_profile
from backend.app.data.skills import SUPPORTED_SKILLS_MAP, SUPPORTED_SKILL_IDS
from backend.app.schemas.assessment import (
    AssessmentFormatPreset,
    AssessmentProblemSelection,
    AssessmentProblemSubmission,
    AssessmentSummary,
    SkillPerformanceItem,
)
from backend.app.schemas.attempt import AIAssistanceLevel, SubmissionOutcome
from backend.app.schemas.knowledge import KnowledgeState
from backend.app.schemas.problem import ProblemResponse, ProblemStatus


def resolve_default_difficulty_mix(
    problem_count: int,
    target_company_id: Optional[str] = None,
) -> Dict[str, int]:
    """Resolve a realistic difficulty distribution for the requested problem count.

    Uses target company profile mix where available, or standard industry assessment norms:
    - 1 Problem: 1 Medium
    - 2 Problems: 1 Easy, 1 Medium
    - 3 Problems: 1 Easy, 2 Medium (Standard FAANG/Enterprise OA)
    - 4 Problems: 1 Easy, 2 Medium, 1 Hard
    - 5 Problems: 1 Easy, 3 Medium, 1 Hard
    """
    if problem_count <= 1:
        return {"medium": 1}
    elif problem_count == 2:
        return {"easy": 1, "medium": 1}
    elif problem_count == 3:
        # Check company profile for hard skew if company has high hard mix
        if target_company_id:
            profile_res = get_company_profile(target_company_id)
            profile = profile_res[0] if profile_res else None
            if profile and profile.typical_difficulty_mix.get("hard", 0.0) >= 0.25:
                return {"easy": 1, "medium": 1, "hard": 1}
        return {"easy": 1, "medium": 2}
    elif problem_count == 4:
        return {"easy": 1, "medium": 2, "hard": 1}
    else:
        return {"easy": 1, "medium": max(1, problem_count - 2), "hard": 1}


def select_assessment_problems(
    problems: List[ProblemResponse],
    problem_count: int,
    difficulty_mix: Optional[Dict[str, int]] = None,
    target_company_id: Optional[str] = None,
    target_skill_ids: Optional[List[str]] = None,
    recent_attempted_problem_ids: Optional[Set[str]] = None,
    knowledge_states: Optional[Dict[str, KnowledgeState]] = None,
) -> List[AssessmentProblemSelection]:
    """Select a diverse, deduplicated problem set for a timed assessment session.

    Selection Principles:
    1. Zero duplicate problems within an assessment session.
    2. Respects the configured or resolved difficulty distribution.
    3. Topic diversity: avoids assigning multiple problems to the exact same skill
       unless total problems exceed available candidate skills.
    4. Prioritizes unattempted problems over recently completed problems.
    5. Prioritizes student's active knowledge gaps ($P(L) < 0.70$) and target company weights.
    6. Produces an explicit, verifiable selection reason for each problem.
    """
    recent_ids = recent_attempted_problem_ids or set()
    states = knowledge_states or {}

    # 1. Resolve difficulty mix
    diff_mix = difficulty_mix or resolve_default_difficulty_mix(problem_count, target_company_id)

    # Normalize total count in diff_mix to match problem_count
    total_in_mix = sum(diff_mix.values())
    if total_in_mix != problem_count:
        diff_mix = resolve_default_difficulty_mix(problem_count, target_company_id)

    # 2. Company profile weights
    profile_tuple = get_company_profile(target_company_id) if target_company_id else None
    company_profile = profile_tuple[0] if profile_tuple else None
    company_weights = company_profile.skill_priority_weights if company_profile else {}

    # 3. Determine candidate skills priority
    # Score skills: lower BKT mastery + higher company weight = higher selection priority
    candidate_skills = list(target_skill_ids) if target_skill_ids else list(SUPPORTED_SKILL_IDS)

    def skill_priority_score(s_id: str) -> float:
        ks = states.get(s_id)
        # Unassessed base = 0.50, gap = (1 - P(L)), mastered = 0.10
        if ks is None or ks.evidence_count == 0:
            need = 0.75
        else:
            need = max(0.1, 1.0 - ks.mastery_probability)
        comp_weight = company_weights.get(s_id, 1.0)
        return need * comp_weight

    candidate_skills.sort(key=lambda s: -skill_priority_score(s))

    # 4. Problem pool filtering (active problems only)
    active_problems = [p for p in problems if p.status == ProblemStatus.ACTIVE]

    # Pre-index problems by (difficulty, primary_skill)
    problems_by_diff: Dict[str, List[ProblemResponse]] = {"easy": [], "medium": [], "hard": []}
    for p in active_problems:
        d = p.difficulty.value.lower()
        if d in problems_by_diff:
            problems_by_diff[d].append(p)

    selected_problems: List[AssessmentProblemSelection] = []
    selected_problem_ids: Set[str] = set()
    used_skills: Set[str] = set()

    order = 1
    # Iterate through difficulties in standard order: easy -> medium -> hard
    for diff in ["easy", "medium", "hard"]:
        slots = diff_mix.get(diff, 0)
        for _ in range(slots):
            best_prob: Optional[ProblemResponse] = None
            best_skill_id: Optional[str] = None
            best_reason: str = ""

            pool = [p for p in problems_by_diff.get(diff, []) if p.id not in selected_problem_ids]
            if not pool:
                continue

            # Find best problem from highest-priority unused skill first
            def problem_candidate_score(prob: ProblemResponse) -> Tuple[int, int, float, str]:
                # Primary skill
                primary_map = next(
                    (m for m in prob.skill_mappings if m.relationship.value == "primary"),
                    prob.skill_mappings[0] if prob.skill_mappings else None,
                )
                p_skill = primary_map.skill_id if primary_map else "general"

                # 1. Unused skill bonus
                skill_fresh = 1 if p_skill not in used_skills else 0
                # 2. Unattempted problem bonus
                prob_unattempted = 1 if prob.id not in recent_ids else 0
                # 3. Skill priority score
                s_score = skill_priority_score(p_skill)
                # 4. Tie-breaking ID
                return (-skill_fresh, -prob_unattempted, -s_score, prob.id)

            pool.sort(key=problem_candidate_score)
            best_prob = pool[0]

            primary_mapping = next(
                (m for m in best_prob.skill_mappings if m.relationship.value == "primary"),
                best_prob.skill_mappings[0] if best_prob.skill_mappings else None,
            )
            best_skill_id = primary_mapping.skill_id if primary_mapping else "skill_arrays_hashing"
            skill_meta = SUPPORTED_SKILLS_MAP.get(best_skill_id, {})
            skill_name = skill_meta.get("name", best_skill_id)

            # Construct pedagogical selection reason
            ks = states.get(best_skill_id)
            if ks and ks.evidence_count > 0 and ks.mastery_probability < 0.70:
                reason = f"Targets active knowledge deficit in {skill_name} ({diff.capitalize()} challenge)"
            elif company_weights.get(best_skill_id, 1.0) > 1.1:
                reason = f"High-yield topic for target company assessment format: {skill_name}"
            elif ks is None or ks.evidence_count == 0:
                reason = f"Evaluates unassessed baseline competency in {skill_name}"
            else:
                reason = f"Core algorithmic assessment for {skill_name} ({diff.capitalize()})"

            selected_problems.append(
                AssessmentProblemSelection(
                    problemId=best_prob.id,
                    problemTitle=best_prob.title,
                    primarySkillId=best_skill_id,
                    primarySkillName=skill_name,
                    difficulty=diff,
                    normalizedDifficulty=best_prob.normalized_difficulty,
                    selectionReason=reason,
                    orderIndex=order,
                )
            )
            selected_problem_ids.add(best_prob.id)
            used_skills.add(best_skill_id)
            order += 1

    return selected_problems


def calculate_assessment_summary(
    problem_selections: List[AssessmentProblemSelection],
    submissions: Dict[str, AssessmentProblemSubmission],
    duration_minutes: int,
    started_at_iso: str,
    completed_at_iso: str,
) -> AssessmentSummary:
    """Compute comprehensive, objective performance analytics for a completed assessment session.

    Notice:
    Strictly avoids fabricating a single 'coding round pass probability'.
    Reports observable metrics: completion rate, accuracy, independent retention,
    active time distribution, and identified skill weaknesses.
    """
    total_problems = len(problem_selections)
    attempted_problems = len(submissions)

    accepted_count = 0
    unsuccessful_count = 0
    independent_count = 0
    ai_assisted_count = 0
    total_time_spent = 0
    confidence_counts: Dict[str, int] = {"1": 0, "2": 0, "3": 0, "4": 0, "5": 0}

    # Difficulty counters: { 'easy': {'total': X, 'accepted': Y}, ... }
    difficulty_breakdown: Dict[str, Dict[str, int]] = {
        "easy": {"total": 0, "accepted": 0},
        "medium": {"total": 0, "accepted": 0},
        "hard": {"total": 0, "accepted": 0},
    }

    # Skill breakdown trackers
    skill_stats: Dict[str, Dict[str, Any]] = {}
    for sel in problem_selections:
        d = sel.difficulty.lower()
        if d in difficulty_breakdown:
            difficulty_breakdown[d]["total"] += 1

        if sel.primary_skill_id not in skill_stats:
            skill_stats[sel.primary_skill_id] = {
                "name": sel.primary_skill_name,
                "total": 0,
                "accepted": 0,
                "unassisted": 0,
                "remediation": False,
            }
        skill_stats[sel.primary_skill_id]["total"] += 1

    for sel in problem_selections:
        sub = submissions.get(sel.problem_id)
        if sub is None:
            # Unattempted problem in assessment
            continue

        total_time_spent += sub.active_time_seconds
        rating_key = str(sub.confidence_rating)
        if rating_key in confidence_counts:
            confidence_counts[rating_key] += 1

        is_accepted = sub.outcome == SubmissionOutcome.ACCEPTED
        is_independent = (
            sub.ai_assistance_level is None
            or sub.ai_assistance_level == AIAssistanceLevel.NONE
        )

        if is_accepted:
            accepted_count += 1
            d = sel.difficulty.lower()
            if d in difficulty_breakdown:
                difficulty_breakdown[d]["accepted"] += 1
            skill_stats[sel.primary_skill_id]["accepted"] += 1
        else:
            unsuccessful_count += 1

        if is_independent:
            independent_count += 1
            if is_accepted:
                skill_stats[sel.primary_skill_id]["unassisted"] += 1
        else:
            ai_assisted_count += 1

        # Flag for remediation if failed, or accepted with AI, or accepted with tentative confidence (<=2)
        if (
            not is_accepted
            or not is_independent
            or sub.confidence_rating <= 2
        ):
            skill_stats[sel.primary_skill_id]["remediation"] = True

    # Check expiration: was completed time or total active time beyond allotted minutes?
    allocated_seconds = duration_minutes * 60
    is_time_expired = total_time_spent > allocated_seconds
    if not is_time_expired and started_at_iso and completed_at_iso:
        try:
            start_dt = datetime.fromisoformat(started_at_iso.replace("Z", "+00:00"))
            comp_dt = datetime.fromisoformat(completed_at_iso.replace("Z", "+00:00"))
            if (comp_dt - start_dt).total_seconds() > allocated_seconds:
                is_time_expired = True
        except Exception:
            pass

    avg_time = (
        round(total_time_spent / attempted_problems, 1)
        if attempted_problems > 0
        else 0.0
    )

    skill_breakdown_items: List[SkillPerformanceItem] = []
    weak_skills: List[str] = []
    for s_id, s_data in skill_stats.items():
        if s_data["remediation"] or s_data["accepted"] == 0:
            weak_skills.append(s_id)
        skill_breakdown_items.append(
            SkillPerformanceItem(
                skillId=s_id,
                skillName=s_data["name"],
                totalProblems=s_data["total"],
                acceptedProblems=s_data["accepted"],
                unassistedProblems=s_data["unassisted"],
                requiresRemediation=s_data["remediation"] or (s_data["accepted"] == 0),
            )
        )

    # Pedagogical evidence statement
    time_min = int(total_time_spent // 60)
    summary_parts = [
        f"Simulated assessment completed: {attempted_problems} of {total_problems} problems attempted "
        f"({accepted_count} accepted, {unsuccessful_count} unsuccessful).",
        f"Total active time: {time_min}m (avg {int(avg_time // 60)}m per problem).",
        f"Independent solving: {independent_count} unassisted, {ai_assisted_count} with AI assistance.",
    ]
    if weak_skills:
        weak_names = [SUPPORTED_SKILLS_MAP.get(w, {}).get("name", w) for w in weak_skills]
        summary_parts.append(f"Follow-up practice recommended for: {', '.join(weak_names)}.")
    else:
        summary_parts.append("All attempted topics solved independently with high confidence.")

    return AssessmentSummary(
        totalProblems=total_problems,
        attemptedProblems=attempted_problems,
        completedProblems=attempted_problems,
        acceptedCount=accepted_count,
        unsuccessfulCount=unsuccessful_count,
        unattemptedCount=total_problems - attempted_problems,
        totalTimeSpentSeconds=total_time_spent,
        averageTimePerProblemSeconds=avg_time,
        independentCount=independent_count,
        aiAssistedCount=ai_assisted_count,
        isTimeExpired=is_time_expired,
        difficultyBreakdown=difficulty_breakdown,
        skillBreakdown=skill_breakdown_items,
        confidenceDistribution=confidence_counts,
        weakSkillsIdentified=weak_skills,
        evidenceStatement=" ".join(summary_parts),
    )
