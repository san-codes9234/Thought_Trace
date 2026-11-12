/**
 * ============================================================================
 * Thought Trace — Skill Knowledge Component Domain Contract
 * ============================================================================
 * Represents a distinct algorithmic or structural knowledge component (KC)
 * that can be assessed, practiced, and tracked via Bayesian Knowledge Tracing.
 * Specific enough to support meaningful learning diagnostics; avoids
 * monolithic generic buckets like "DSA".
 */

export type SkillCategory =
  | 'arrays_and_hashing'
  | 'two_pointers'
  | 'sliding_window'
  | 'stacks_and_queues'
  | 'binary_search'
  | 'linked_lists'
  | 'trees_and_traversals'
  | 'graphs_and_search'
  | 'dynamic_programming';

export interface Skill {
  /** Stable unique identifier (e.g., 'skill_two_pointers') */
  readonly id: string;

  /** Human-readable skill name */
  readonly name: string;

  /** Detailed technical definition explaining what understanding entails */
  readonly definition: string;

  /** Macro domain category */
  readonly category: SkillCategory;

  /**
   * Prerequisite skill IDs that should ideally be understood before this skill.
   * Enables hierarchical knowledge graph modeling.
   */
  readonly prerequisiteSkillIds: readonly string[];

  /**
   * Canonical tags commonly associated with this skill across coding platforms.
   */
  readonly associatedTags: readonly string[];
}
