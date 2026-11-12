/**
 * ============================================================================
 * Thought Trace — Problem & Skill Mapping Domain Contracts
 * ============================================================================
 * Represents curated coding problems independently of any individual student,
 * and defines the explicit mappings from problems to knowledge components.
 * Intrinsic problem metadata is kept strictly decoupled from student attempts
 * and target assessment profiles.
 */

export type ExternalPlatform =
  | 'leetcode'
  | 'hackerrank'
  | 'codeforces'
  | 'custom';

export type ProblemDifficulty =
  | 'beginner'
  | 'easy'
  | 'medium'
  | 'hard'
  | 'expert';

export type ProblemStatus =
  | 'active'
  | 'retired';

export type MappingRelationship =
  | 'primary'
  | 'secondary';

export type MappingProvenance =
  | 'expert_curated'
  | 'community_suggested'
  | 'automated_tag';

export interface ProblemSkillMapping {
  /** Reference to Problem ID */
  readonly problemId: string;

  /** Reference to Skill ID */
  readonly skillId: string;

  /**
   * Primary (core concept being tested) vs Secondary (supporting concept).
   */
  readonly relationship: MappingRelationship;

  /**
   * Contribution weight bounded between (0.0, 1.0].
   * Represents the initial expert-estimated proportion of evidence this problem
   * provides for the mapped skill. Not claimed to be an empirical measurement.
   */
  readonly weight: number;

  /** Provenance of how the mapping was established */
  readonly provenance: MappingProvenance;
}

export interface Problem {
  /** Stable unique identifier (e.g., 'prob_two_sum_01') */
  readonly id: string;

  /** Problem title */
  readonly title: string;

  /**
   * Original concise summary of the problem's objective and core constraints.
   * Does NOT copy copyrighted editorial problem descriptions.
   */
  readonly summary: string;

  /** Canonical external platform hosting the problem */
  readonly platform: ExternalPlatform;

  /** Direct canonical URL to the problem page on the host platform */
  readonly externalUrl: string;

  /** Categorical normalized difficulty */
  readonly difficulty: ProblemDifficulty;

  /**
   * Normalized numeric difficulty on a 1.0 (trivial) to 5.0 (extreme) scale.
   * Enables continuous ranking and adaptive zone-of-proximal-development targeting.
   */
  readonly normalizedDifficulty: number;

  /** Array of skill mappings associated with this problem */
  readonly skillMappings: readonly ProblemSkillMapping[];

  /**
   * Optional prerequisite skill IDs recommended prior to tackling this problem.
   */
  readonly prerequisiteSkillIds: readonly string[];

  /** Recommended or supported programming languages for solving this problem */
  readonly supportedLanguages: readonly string[];

  /**
   * Indicates whether the external URL has been actively verified as reachable.
   * If verification could not be performed, this must remain false.
   */
  readonly isUrlVerified: boolean;

  /**
   * Explicit flag identifying whether this problem is part of the initial
   * development seed catalog, rather than an official company question list.
   */
  readonly isDevelopmentSeed: boolean;

  /** Lifecycle status */
  readonly status: ProblemStatus;

  /** ISO 8601 UTC creation timestamp */
  readonly createdAt: string;
}
