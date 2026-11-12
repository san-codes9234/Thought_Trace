/**
 * ============================================================================
 * Thought Trace — Knowledge State Domain Contract
 * ============================================================================
 * Future-facing contract for the estimated knowledge state of a student on
 * a particular skill. Prepared for Bayesian Knowledge Tracing (BKT) in Phase 6.
 *
 * CRITICAL MODELING RULES:
 * - Estimated mastery probability P(L) is a latent cognitive state parameter,
 *   strictly distinguished from empirical percentage-correct metrics.
 * - BKT math calculations are NOT executed in Phase 3; this contract establishes
 *   the schema boundary and storage layout.
 */

export interface KnowledgeState {
  /** Reference to student identifier */
  readonly studentId: string;

  /** Reference to Skill ID */
  readonly skillId: string;

  /**
   * Estimated latent mastery probability P(L_t) bounded strictly between [0.0, 1.0].
   * Represents the posterior belief that the student has acquired the skill.
   */
  readonly masteryProbability: number;

  /**
   * Model specification and parameter schema version used to compute this state.
   * e.g., 'bkt_standard_v1' or 'bkt_contextual_v1'.
   */
  readonly modelVersion: string;

  /**
   * Count of distinct problem attempt evidence items processed into this estimate.
   */
  readonly evidenceCount: number;

  /** Reference to the most recent Attempt ID that updated this estimate */
  readonly lastAttemptId: string | null;

  /** ISO 8601 UTC timestamp of the most recent eligible observation, or null if unobserved */
  readonly lastObservedAt?: string | null;

  /** ISO 8601 UTC timestamp of the most recent estimate computation */
  readonly updatedAt: string;
}

/**
 * Envelope for listing knowledge states belonging to an authenticated student.
 * Corresponds to GET /api/v1/knowledge/me response schema.
 */
export interface KnowledgeStateListResponse {
  readonly studentId: string;
  readonly states: KnowledgeState[];
}
