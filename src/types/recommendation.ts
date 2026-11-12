/**
 * ============================================================================
 * Thought Trace — Recommendation Domain Contract
 * ============================================================================
 * Future-facing contract for personalized, explainable problem and learning action
 * recommendations. Designed for rule-based heuristics and BKT-guided adaptive paths.
 *
 * CRITICAL MODELING RULES:
 * - Recommendations must be explainable: every item must provide human-understandable
 *   pedagogical rationale and discrete reason codes.
 * - Recommendation engines are NOT implemented in Phase 3.
 */

export type RecommendationReasonCode =
  | 'diagnostic_baseline'
  | 'knowledge_gap_detected'
  | 'target_profile_alignment'
  | 'prerequisite_reinforcement'
  | 'spaced_repetition'
  | 'confidence_building';

export type RecommendationStatus =
  | 'pending'
  | 'accepted'
  | 'skipped'
  | 'completed';

export interface Recommendation {
  /** Stable unique recommendation identifier (e.g., 'rec_2026_9f8e7d') */
  readonly id: string;

  /** Reference to student identifier */
  readonly studentId: string;

  /** Reference to recommended Problem ID */
  readonly problemId: string;

  /** Optional reference to the guiding AssessmentProfile ID */
  readonly assessmentProfileId: string | null;

  /** Structured classification codes explaining the pedagogical rationale */
  readonly reasonCodes: readonly RecommendationReasonCode[];

  /** Skills targeted by this recommended practice item */
  readonly targetSkillIds: readonly string[];

  /** Clear, human-readable student-facing explanation of why this was recommended */
  readonly rationale: string;

  /**
   * Priority score (higher value = higher priority) for adaptive queue ranking.
   * Typically computed from BKT mastery deficit and assessment weight.
   */
  readonly priorityScore: number;

  /** Lifecycle status of the recommendation */
  readonly status: RecommendationStatus;

  /** ISO 8601 UTC creation timestamp */
  readonly createdAt: string;

  /** ISO 8601 UTC timestamp when student accepted, skipped, or completed the item */
  readonly actedAt: string | null;
}

export interface RecommendationListResponse {
  readonly items: readonly Recommendation[];
  readonly total: number;
}

export interface RecommendationQueryParams {
  readonly limit?: number;
}
