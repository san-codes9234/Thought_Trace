from backend.app.core.config import settings
from backend.app.core.bkt import (
    DEFAULT_BKT_PARAMETERS,
    DEFAULT_REGISTRY,
    BKTRegistry,
    calculate_posterior,
    apply_transition,
    update_mastery,
    is_attempt_eligible,
    extract_observation,
    create_initial_knowledge_state,
    update_knowledge_state_for_skill,
    update_knowledge_states_from_attempts,
    reconstruct_student_knowledge_states,
)

from backend.app.core.recommendation import (
    DEFAULT_CONFIG,
    generate_recommendation_id,
    select_best_problem_for_skill,
    build_recommendation_rationale,
    calculate_priority_score,
    generate_recommendations,
)

__all__ = [
    "settings",
    "DEFAULT_BKT_PARAMETERS",
    "DEFAULT_REGISTRY",
    "BKTRegistry",
    "calculate_posterior",
    "apply_transition",
    "update_mastery",
    "is_attempt_eligible",
    "extract_observation",
    "create_initial_knowledge_state",
    "update_knowledge_state_for_skill",
    "update_knowledge_states_from_attempts",
    "reconstruct_student_knowledge_states",
    "DEFAULT_CONFIG",
    "generate_recommendation_id",
    "select_best_problem_for_skill",
    "build_recommendation_rationale",
    "calculate_priority_score",
    "generate_recommendations",
]
