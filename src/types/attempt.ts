/**
 * ============================================================================
 * Thought Trace — Student Attempt & Event Domain Contracts
 * ============================================================================
 * Represents a student's interaction with a problem, capturing self-reported
 * behavioral and cognitive evidence alongside submission outcomes.
 *
 * CRITICAL MODELING RULES:
 * 1. Correctness is NEVER inferred from confidence, elapsed time, or AI assistance.
 * 2. Incomplete or abandoned attempts are NOT automatically counted as incorrect.
 * 3. Elapsed time (wall clock) is NOT equated with active thinking/solving time.
 * 4. Unknown failed submissions (null) is strictly distinct from zero failed submissions (0).
 */

export type AttemptStatus =
  | 'in_progress'
  | 'completed'
  | 'abandoned'
  | 'interrupted';

export type SubmissionOutcome =
  | 'accepted'
  | 'wrong_answer'
  | 'time_limit_exceeded'
  | 'memory_limit_exceeded'
  | 'runtime_error'
  | 'unverified'
  | 'unknown';

export type AIAssistanceLevel =
  | 'none'
  | 'conceptual_hint'
  | 'syntax_debugging'
  | 'partial_solution'
  | 'full_solution_generated';

export type AttemptProvenance =
  | 'self_reported'
  | 'platform_verified';

export type AttemptEventType =
  | 'started'
  | 'paused'
  | 'resumed'
  | 'submitted'
  | 'completed'
  | 'abandoned';

export interface AttemptEvent {
  /** Stable unique event identifier */
  readonly id: string;

  /** Reference to parent Attempt ID */
  readonly attemptId: string;

  /** Event transition type */
  readonly eventType: AttemptEventType;

  /** ISO 8601 UTC timestamp of occurrence */
  readonly timestamp: string;

  /** Optional lightweight contextual payload (e.g., submission index) */
  readonly payload?: Record<string, unknown>;
}

export interface Attempt {
  /** Stable unique attempt identifier (e.g., 'att_2026_01a2b3') */
  readonly id: string;

  /**
   * Reference to student identifier.
   * Embeds NO credentials, auth tokens, or private secrets.
   */
  readonly studentId: string;

  /** Reference to Problem ID */
  readonly problemId: string;

  /**
   * Optional reference to AssessmentProfile ID active during this attempt.
   * Null if attempted during general/unassigned practice.
   */
  readonly assessmentProfileId: string | null;

  /** Current lifecycle status of the attempt */
  readonly status: AttemptStatus;

  /**
   * Verified or self-reported correctness outcome.
   * Must be 'unknown' or 'unverified' when outcome cannot be confirmed.
   */
  readonly outcome: SubmissionOutcome;

  /**
   * Total elapsed wall-clock time in seconds from attempt start to completion/exit.
   * Must be non-negative.
   */
  readonly elapsedTimeSeconds: number;

  /**
   * Optional active problem-solving time in seconds.
   * Distinct from wall-clock elapsed time (e.g., pauses, breaks excluded).
   * Null when active time cannot be measured.
   */
  readonly activeTimeSeconds: number | null;

  /**
   * Self-reported count of rejected submissions prior to final outcome.
   * Null if the student does not remember or did not report it.
   * NOTE: 0 represents "accepted on first try"; null represents "unknown".
   */
  readonly failedSubmissions: number | null;

  /**
   * Self-reported confidence rating on an integer Likert scale:
   * 1 = Very Low ("Complete guess / no idea")
   * 2 = Low ("Uncertain")
   * 3 = Moderate ("Fairly confident")
   * 4 = High ("Solid grasp")
   * 5 = Very High ("Could teach/prove this")
   * Null if skipped or not reported.
   */
  readonly confidenceRating: number | null;

  /**
   * Self-reported perceived difficulty rating on an integer Likert scale:
   * 1 = Very Easy
   * 2 = Easy
   * 3 = Moderate
   * 4 = Difficult
   * 5 = Extremely Difficult
   * Null if skipped or not reported.
   */
  readonly perceivedDifficultyRating: number | null;

  /** Self-reported tier of AI assistance utilized during the session */
  readonly aiAssistanceLevel: AIAssistanceLevel;

  /** Optional short note describing specific AI prompting or hints used (max 500 chars) */
  readonly aiAssistanceNotes: string | null;

  /** Verification pedigree of the evidence */
  readonly provenance: AttemptProvenance;

  /** Student self-reflection notes or key takeaways (max 1000 chars) */
  readonly studentNotes: string | null;

  /** Optional lightweight event sequence for session lifecycle audit */
  readonly events: readonly AttemptEvent[];

  /** ISO 8601 UTC timestamp when session was initialized */
  readonly startedAt: string;

  /** ISO 8601 UTC timestamp when attempt was submitted or terminated (null if in_progress) */
  readonly completedAt: string | null;
}
