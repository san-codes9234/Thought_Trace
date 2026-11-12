/**
 * ============================================================================
 * Thought Trace — Assessment Domain Contracts
 * ============================================================================
 * Represents configurable target assessment profiles and live timed coding-round
 * assessment sessions, capturing objective student performance evidence.
 */
import type { SubmissionOutcome, AIAssistanceLevel } from './attempt';

export type AssessmentType =
  | 'diagnostic_baseline'
  | 'online_assessment'
  | 'technical_screen'
  | 'onsite_round'
  | 'custom';

export type EvidenceStatus =
  | 'verified'
  | 'user_configured'
  | 'unverified';

export interface AssessmentProfile {
  /** Stable unique identifier (e.g., 'prof_core_algorithms_01') */
  readonly id: string;

  /** Human-readable display title */
  readonly displayName: string;

  /** Purpose and scope description */
  readonly description: string;

  /** Target engineering role or experience level (e.g., 'Early Career / New Grad') */
  readonly targetRole: string;

  /**
   * Optional target organization or company name.
   * Kept separate from profile ID to avoid hardcoded assumptions.
   */
  readonly organization: string | null;

  /** Assessment delivery format */
  readonly assessmentType: AssessmentType;

  /** High-level skill categories prioritized by this profile */
  readonly targetSkillCategories: readonly string[];

  /** Recommended or supported programming languages for this profile */
  readonly supportedLanguages: readonly string[];

  /**
   * Public reference or official syllabus link verifying these criteria.
   * Null if configured by student or unverified.
   */
  readonly sourceUrl: string | null;

  /**
   * Verification status of the assessment criteria:
   * - 'verified': substantiated by an official syllabus or documented test format
   * - 'user_configured': student-defined custom target
   * - 'unverified': provisional development seed or unconfirmed rubric
   */
  readonly evidenceStatus: EvidenceStatus;

  /** ISO 8601 UTC timestamp of last syllabus audit, if applicable */
  readonly lastReviewedAt: string | null;

  /** ISO 8601 UTC creation timestamp */
  readonly createdAt: string;
}

// ============================================================================
// Timed Coding-Round Assessment Simulator Types
// ============================================================================

export type AssessmentStatus =
  | 'in_progress'
  | 'completed'
  | 'abandoned'
  | 'expired';

export type AssessmentFormatPreset =
  | 'quick_diagnostic'
  | 'standard_oa'
  | 'comprehensive'
  | 'custom';

export interface AssessmentProblemSelection {
  problemId: string;
  problemTitle: string;
  primarySkillId: string;
  primarySkillName: string;
  difficulty: string;
  normalizedDifficulty: number;
  selectionReason: string;
  orderIndex: number;
}

export interface AssessmentProblemSubmission {
  problemId: string;
  outcome: SubmissionOutcome;
  activeTimeSeconds: number;
  confidenceRating: number;
  aiAssistanceLevel?: AIAssistanceLevel;
  failedSubmissions?: number;
  studentNotes?: string;
}

export interface SkillPerformanceItem {
  skillId: string;
  skillName: string;
  totalProblems: number;
  acceptedProblems: number;
  unassistedProblems: number;
  requiresRemediation: boolean;
}

export interface AssessmentSummary {
  totalProblems: number;
  attemptedProblems: number;
  completedProblems: number;
  acceptedCount: number;
  unsuccessfulCount: number;
  unattemptedCount: number;
  totalTimeSpentSeconds: number;
  averageTimePerProblemSeconds: number;
  independentCount: number;
  aiAssistedCount: number;
  isTimeExpired: boolean;
  difficultyBreakdown: Record<string, { total: number; accepted: number }>;
  skillBreakdown: SkillPerformanceItem[];
  confidenceDistribution: Record<string, number>;
  weakSkillsIdentified: string[];
  evidenceStatement: string;
}

export interface AssessmentResponse {
  id: string;
  studentId: string;
  title: string;
  status: AssessmentStatus;
  preset?: string;
  targetCompanyId?: string | null;
  durationMinutes: number;
  startedAt: string;
  expiresAt: string;
  completedAt?: string | null;
  problemIds: string[];
  problemSelections: AssessmentProblemSelection[];
  submittedProblemIds: string[];
  summary?: AssessmentSummary | null;
  createdAt: string;
  updatedAt: string;
}

export type Assessment = AssessmentResponse;
export type AssessmentSession = AssessmentResponse;

export interface AssessmentCreatePayload {
  title?: string;
  preset?: AssessmentFormatPreset;
  durationMinutes?: number;
  problemCount?: number;
  targetCompanyId?: string;
  targetSkillIds?: string[];
  difficultyMix?: Record<string, number>;
}

export interface AssessmentListResponse {
  items: AssessmentResponse[];
  total: number;
  offset: number;
  limit: number;
}

export interface AssessmentQueryParams {
  status?: AssessmentStatus;
  limit?: number;
  offset?: number;
}
