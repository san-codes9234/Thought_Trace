"""Thought Trace — Bayesian Knowledge Tracing (BKT) Foundation Module.

Pure calculation engine, parameter policies, and evidence eligibility rules
for tracking latent student mastery beliefs on algorithmic knowledge components.

MATHEMATICAL FOUNDATION:
------------------------
For an eligible binary correctness observation O_t in {0, 1} at opportunity t:

1. Belief update given observation (Posterior):
   P(L_t | correct) = [P(L_{t-1}) * (1 - P(S))] / [P(L_{t-1}) * (1 - P(S)) + (1 - P(L_{t-1})) * P(G)]
   P(L_t | incorrect) = [P(L_{t-1}) * P(S)] / [P(L_{t-1}) * P(S) + (1 - P(L_{t-1})) * (1 - P(G))]

2. Learning transition given opportunity:
   P(L_t) = P(L_t | O_t) + (1 - P(L_t | O_t)) * P(T)

POLICY & PROVENANCE NOTICE:
---------------------------
Default parameter values defined herein are uncalibrated provisional defaults
for development, testing, and initial diagnostic exploration. They are NOT
empirically calibrated parameters from production student populations.
"""
from datetime import datetime, timezone
from typing import Dict, List, Optional, Tuple

from backend.app.schemas.attempt import AttemptResponse, AttemptStatus, SubmissionOutcome
from backend.app.schemas.knowledge import BKTParameters, BKTObservation, KnowledgeState
from backend.app.schemas.problem import ProblemResponse


# Standard literature-aligned baseline default parameters (Corbett & Anderson standard formulation)
DEFAULT_BKT_PARAMETERS = BKTParameters(
    p_l0=0.15,  # Prior mastery expectation for unobserved skill
    p_t=0.10,   # Transition probability / learning rate per opportunity
    p_g=0.20,   # Guess probability (answering correctly without mastery)
    p_s=0.10,   # Slip probability (careless mistake despite mastery)
)

MODEL_VERSION_TAG = "bkt_standard_v1"


def calculate_posterior(
    p_l: float,
    is_correct: bool,
    params: Optional[BKTParameters] = None,
) -> float:
    """Compute the posterior probability P(L | observation) before learning transition.

    Args:
        p_l: Prior mastery belief P(L) in [0.0, 1.0].
        is_correct: True if the learner answered correctly, False otherwise.
        params: BKT parameters (p_g, p_s). Uses DEFAULT_BKT_PARAMETERS if omitted.

    Returns:
        Posterior mastery probability bounded in [0.0, 1.0].

    Raises:
        ValueError: If p_l is outside [0.0, 1.0].
    """
    if p_l < 0.0 or p_l > 1.0:
        raise ValueError(f"Prior mastery probability p_l must be in [0.0, 1.0], got {p_l}")

    bkt_params = params or DEFAULT_BKT_PARAMETERS
    p_s = bkt_params.p_s
    p_g = bkt_params.p_g

    if is_correct:
        numerator = p_l * (1.0 - p_s)
        denominator = numerator + (1.0 - p_l) * p_g
    else:
        numerator = p_l * p_s
        denominator = numerator + (1.0 - p_l) * (1.0 - p_g)

    # Safe degenerate denominator guard (prevents ZeroDivisionError and NaN)
    if denominator <= 1e-12:
        return float(min(max(p_l, 0.0), 1.0))

    posterior = numerator / denominator
    return float(min(max(posterior, 0.0), 1.0))


def apply_transition(
    p_l_obs: float,
    p_t: float,
) -> float:
    """Apply the learning transition step P(L next) = P(L | obs) + (1 - P(L | obs)) * P(T).

    Args:
        p_l_obs: Posterior mastery probability after observation in [0.0, 1.0].
        p_t: Learning transition probability in [0.0, 1.0].

    Returns:
        Updated mastery belief bounded in [0.0, 1.0].

    Raises:
        ValueError: If p_l_obs or p_t is outside [0.0, 1.0].
    """
    if p_l_obs < 0.0 or p_l_obs > 1.0:
        raise ValueError(f"Posterior probability p_l_obs must be in [0.0, 1.0], got {p_l_obs}")
    if p_t < 0.0 or p_t > 1.0:
        raise ValueError(f"Transition probability p_t must be in [0.0, 1.0], got {p_t}")

    p_l_next = p_l_obs + (1.0 - p_l_obs) * p_t
    return float(min(max(p_l_next, 0.0), 1.0))


def update_mastery(
    p_l: float,
    is_correct: bool,
    params: Optional[BKTParameters] = None,
) -> float:
    """Execute complete standard BKT step: posterior calculation followed by learning transition.

    Args:
        p_l: Prior mastery belief in [0.0, 1.0].
        is_correct: Binary correctness observation.
        params: BKT parameters. Uses DEFAULT_BKT_PARAMETERS if omitted.

    Returns:
        New estimated mastery probability P(L next) in [0.0, 1.0].
    """
    bkt_params = params or DEFAULT_BKT_PARAMETERS
    posterior = calculate_posterior(p_l, is_correct, bkt_params)
    return apply_transition(posterior, bkt_params.p_t)


def is_attempt_eligible(attempt: AttemptResponse) -> Tuple[bool, Optional[bool]]:
    """Determine whether an attempt represents an eligible, evaluated BKT correctness observation.

    SEMANTIC INTEGRITY INVARIANTS:
    1. Only 'completed' status is eligible.
       - 'in_progress', 'abandoned', and 'interrupted' attempts are strictly excluded.
    2. Explicit evaluated outcomes only:
       - 'accepted' -> is_correct = True
       - 'wrong_answer', 'time_limit_exceeded', 'memory_limit_exceeded', 'runtime_error' -> is_correct = False
       - 'unknown' and 'unverified' -> Ineligible (is_correct = None)
    3. Correctness is NEVER inferred from self-reported confidence, elapsed time,
       active time, failed submission count, or AI assistance disclosure.

    Returns:
        Tuple of (is_eligible, is_correct).
    """
    if attempt.status != AttemptStatus.COMPLETED:
        return False, None

    if attempt.outcome == SubmissionOutcome.ACCEPTED:
        return True, True

    if attempt.outcome in (
        SubmissionOutcome.WRONG_ANSWER,
        SubmissionOutcome.TIME_LIMIT_EXCEEDED,
        SubmissionOutcome.MEMORY_LIMIT_EXCEEDED,
        SubmissionOutcome.RUNTIME_ERROR,
    ):
        return True, False

    # Outcomes 'unknown' and 'unverified' carry no definitive correctness signal
    return False, None


def extract_observation(
    attempt: AttemptResponse,
    problem: Optional[ProblemResponse] = None,
) -> Optional[BKTObservation]:
    """Extract an eligible BKTObservation from a completed attempt and its problem metadata.

    Returns None if the attempt is ineligible (in-progress, abandoned, unknown/unverified outcome).
    """
    eligible, is_correct = is_attempt_eligible(attempt)
    if not eligible or is_correct is None:
        return None

    skill_ids: List[str] = []
    if problem is not None:
        # Extract skills explicitly mapped to the problem
        skill_ids = [m.skill_id for m in problem.skill_mappings]

    timestamp = attempt.completed_at or attempt.started_at

    return BKTObservation(
        attemptId=attempt.id,
        studentId=attempt.student_id,
        problemId=attempt.problem_id,
        isCorrect=is_correct,
        timestamp=timestamp,
        skillIds=skill_ids,
    )


class BKTRegistry:
    """Configurable registry mapping skills to skill-specific or default BKT parameters."""

    def __init__(self, default_params: Optional[BKTParameters] = None):
        self._default_params = default_params or DEFAULT_BKT_PARAMETERS
        self._skill_overrides: Dict[str, BKTParameters] = {}

    def register_skill_parameters(self, skill_id: str, params: BKTParameters) -> None:
        """Register specific BKT parameters for a distinct knowledge component."""
        self._skill_overrides[skill_id] = params

    def get_parameters(self, skill_id: str) -> BKTParameters:
        """Retrieve parameters for skill_id, falling back to default parameters."""
        return self._skill_overrides.get(skill_id, self._default_params)


# Singleton default registry for the application
DEFAULT_REGISTRY = BKTRegistry()


def create_initial_knowledge_state(
    student_id: str,
    skill_id: str,
    params: Optional[BKTParameters] = None,
    computation_timestamp: Optional[str] = None,
) -> KnowledgeState:
    """Create an unobserved initial prior knowledge state for a skill.

    Evidence count is 0, lastAttemptId is None, lastObservedAt is None,
    and mastery probability is initialized to P(L_0).
    """
    bkt_params = params or DEFAULT_REGISTRY.get_parameters(skill_id)
    now_iso = (
        computation_timestamp
        or datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
    )
    return KnowledgeState(
        studentId=student_id,
        skillId=skill_id,
        masteryProbability=bkt_params.p_l0,
        modelVersion=MODEL_VERSION_TAG,
        evidenceCount=0,
        lastAttemptId=None,
        lastObservedAt=None,
        updatedAt=now_iso,
    )


def update_knowledge_state_for_skill(
    current_state: Optional[KnowledgeState],
    observation: BKTObservation,
    skill_id: str,
    params: Optional[BKTParameters] = None,
) -> KnowledgeState:
    """Pure functional update producing an updated KnowledgeState for a single skill.

    Enforces:
    - Skill membership: observation must map to skill_id.
    - Student isolation: studentId must match existing state.
    """
    if skill_id not in observation.skill_ids:
        raise ValueError(
            f"Observation for problem '{observation.problem_id}' does not map to skill '{skill_id}'"
        )

    bkt_params = params or DEFAULT_REGISTRY.get_parameters(skill_id)

    if current_state is None:
        # Initialize prior mastery belief from P(L_0)
        prior_p_l = bkt_params.p_l0
        evidence_count = 0
    else:
        if current_state.student_id != observation.student_id:
            raise ValueError(
                f"Student ID mismatch in evidence update: state has '{current_state.student_id}', "
                f"observation has '{observation.student_id}'"
            )
        prior_p_l = current_state.mastery_probability
        evidence_count = current_state.evidence_count

    # Calculate updated mastery belief
    new_mastery = update_mastery(prior_p_l, observation.is_correct, bkt_params)

    return KnowledgeState(
        studentId=observation.student_id,
        skillId=skill_id,
        masteryProbability=new_mastery,
        modelVersion=MODEL_VERSION_TAG,
        evidenceCount=evidence_count + 1,
        lastAttemptId=observation.attempt_id,
        lastObservedAt=observation.timestamp,
        updatedAt=observation.timestamp,
    )


def update_knowledge_states_from_attempts(
    student_id: str,
    attempts: List[AttemptResponse],
    problems_by_id: Dict[str, ProblemResponse],
    existing_states: Optional[Dict[str, KnowledgeState]] = None,
    registry: Optional[BKTRegistry] = None,
) -> Dict[str, KnowledgeState]:
    """Process a sequential batch of attempts for a specific student.

    Guarantees:
    - Evidence Isolation: Attempts belonging to other students are strictly ignored.
    - Chronological Replay: Attempts are sorted by (completed_at or started_at, id) ascending.
    - Invariant Adherence: Only eligible attempts update state; mapped skills only.
    """
    reg = registry or DEFAULT_REGISTRY
    states: Dict[str, KnowledgeState] = dict(existing_states) if existing_states else {}

    # Strict tenant isolation
    student_attempts = [a for a in attempts if a.student_id == student_id]

    # Chronological ordering with deterministic ID tie-breaker
    student_attempts.sort(key=lambda a: (a.completed_at or a.started_at, a.id))

    for attempt in student_attempts:
        problem = problems_by_id.get(attempt.problem_id)
        if problem is None:
            continue

        obs = extract_observation(attempt, problem)
        if obs is None:
            continue

        for skill_id in obs.skill_ids:
            current_state = states.get(skill_id)
            params = reg.get_parameters(skill_id)
            updated_state = update_knowledge_state_for_skill(
                current_state=current_state,
                observation=obs,
                skill_id=skill_id,
                params=params,
            )
            states[skill_id] = updated_state

    return states


def reconstruct_student_knowledge_states(
    student_id: str,
    attempts: List[AttemptResponse],
    problems_by_id: Dict[str, ProblemResponse],
    supported_skill_ids: Optional[List[str]] = None,
    registry: Optional[BKTRegistry] = None,
    computation_timestamp: Optional[str] = None,
) -> List[KnowledgeState]:
    """Reconstruct all skill knowledge states deterministically from student attempt history.

    INVARIANTS ENFORCED:
    1. Tenant Isolation: Only attempts matching student_id are processed.
    2. Deterministic Chronological Replay: Sorted by (completed_at or started_at, attempt_id).
    3. Eligibility Filtering: Only completed attempts with evaluated outcomes update mastery.
    4. Curated Skill Mapping: Only skills mapped to the attempted problem receive observations.
    5. Supported Skill Coverage: Every supported skill is initialized and returned.
    6. Complete and Idempotent: Does not mutate source attempts or persist side-effects.
    """
    reg = registry or DEFAULT_REGISTRY
    if supported_skill_ids is not None:
        skill_ids_order = list(supported_skill_ids)
    else:
        from backend.app.data.skills import SUPPORTED_SKILL_IDS
        skill_ids_order = list(SUPPORTED_SKILL_IDS)

    now_iso = (
        computation_timestamp
        or datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
    )

    # Initialize all supported skills to prior baseline
    states_by_skill: Dict[str, KnowledgeState] = {
        skill_id: create_initial_knowledge_state(
            student_id=student_id,
            skill_id=skill_id,
            params=reg.get_parameters(skill_id),
            computation_timestamp=now_iso,
        )
        for skill_id in skill_ids_order
    }

    # Filter strictly to the authenticated student
    student_attempts = [a for a in attempts if a.student_id == student_id]

    # Deterministic chronological sort with attempt ID tie-breaker
    student_attempts.sort(key=lambda a: (a.completed_at or a.started_at, a.id))

    for attempt in student_attempts:
        problem = problems_by_id.get(attempt.problem_id)
        if problem is None:
            continue

        obs = extract_observation(attempt, problem)
        if obs is None:
            continue

        for skill_id in obs.skill_ids:
            if skill_id not in states_by_skill:
                states_by_skill[skill_id] = create_initial_knowledge_state(
                    student_id=student_id,
                    skill_id=skill_id,
                    params=reg.get_parameters(skill_id),
                    computation_timestamp=now_iso,
                )
                skill_ids_order.append(skill_id)

            current_state = states_by_skill[skill_id]
            updated_state = update_knowledge_state_for_skill(
                current_state=current_state if current_state.evidence_count > 0 else None,
                observation=obs,
                skill_id=skill_id,
                params=reg.get_parameters(skill_id),
            )
            states_by_skill[skill_id] = updated_state

    # Return in stable supported skill order
    return [states_by_skill[sid] for sid in skill_ids_order if sid in states_by_skill]
