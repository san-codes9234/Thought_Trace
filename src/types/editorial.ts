/**
 * ============================================================================
 * Thought Trace — Pedagogical Problem Editorial Types (Phase 20)
 * ============================================================================
 * Strictly typed contracts for deterministic, expert-curated post-attempt
 * pedagogical debriefs. Each entry provides the canonical algorithmic approach,
 * pattern intuition, explicit time and auxiliary space bounds (with assumptions),
 * language-neutral pseudocode, and verified edge cases / common pitfalls.
 */

export interface ProblemEditorial {
  /** Stable problem identifier matching SEED_PROBLEMS (e.g. 'prob_two_sum') */
  readonly problemId: string;

  /** Concise name of the canonical / recommended algorithmic approach */
  readonly canonicalApproachName: string;

  /** Core algorithmic pattern or paradigm (e.g. 'Hash Table Complement', 'Two Pointers') */
  readonly dsaPattern: string;

  /** Clear explanation of the fundamental invariant and why the approach works */
  readonly intuition: string;

  /** Optimal asymptotic time complexity in Big-O notation (e.g. 'O(N)') */
  readonly timeComplexity: string;

  /** Optimal auxiliary space complexity in Big-O notation (e.g. 'O(1)', 'O(N)') */
  readonly auxiliarySpaceComplexity: string;

  /** Explicit assumptions (e.g. 'O(1) average hash lookup; excludes input storage') */
  readonly complexityAssumptions: string;

  /** Readable, language-neutral algorithmic pseudocode */
  readonly pseudocode: string;

  /** Verified common misconceptions, off-by-one errors, and boundary traps */
  readonly commonPitfalls: readonly string[];

  /** Optional alternative approach notes or trade-offs (e.g. sort vs hash table) */
  readonly alternativeTradeoffs?: string;
}
