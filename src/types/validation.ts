/**
 * ============================================================================
 * Thought Trace — Domain Validation Rules & Type Guards
 * ============================================================================
 * Zero-dependency runtime validators and type guards enforcing domain integrity,
 * numeric bounds, non-silent null/zero separation, and timestamp policies.
 */

import { Attempt } from './attempt';
import { Problem } from './problem';
import { KnowledgeState } from './knowledge';
import { AssessmentProfile } from './assessment';

const ISO_8601_REGEX = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?(Z|[+-]\d{2}:\d{2})$/;

export interface ValidationResult {
  readonly isValid: boolean;
  readonly errors: readonly string[];
}

export function isValidIsoTimestamp(val: unknown): boolean {
  if (typeof val !== 'string') return false;
  if (!ISO_8601_REGEX.test(val)) return false;
  const d = new Date(val);
  return !isNaN(d.getTime());
}

/**
 * Validates an Attempt record against domain constraints.
 */
export function validateAttempt(attempt: unknown): ValidationResult {
  const errors: string[] = [];

  if (!attempt || typeof attempt !== 'object') {
    return { isValid: false, errors: ['Attempt must be a non-null object'] };
  }

  const a = attempt as Partial<Attempt>;

  // ID checks
  if (typeof a.id !== 'string' || a.id.trim().length === 0) {
    errors.push('Attempt ID must be a non-empty string');
  }
  if (typeof a.studentId !== 'string' || a.studentId.trim().length === 0) {
    errors.push('Student ID must be a non-empty string');
  }
  if (typeof a.problemId !== 'string' || a.problemId.trim().length === 0) {
    errors.push('Problem ID must be a non-empty string');
  }

  // Elapsed time check: must be non-negative number
  if (typeof a.elapsedTimeSeconds !== 'number' || a.elapsedTimeSeconds < 0 || isNaN(a.elapsedTimeSeconds)) {
    errors.push('elapsedTimeSeconds must be a non-negative number');
  }

  // Active time check: null or non-negative number <= elapsedTimeSeconds
  if (a.activeTimeSeconds !== null && a.activeTimeSeconds !== undefined) {
    if (typeof a.activeTimeSeconds !== 'number' || a.activeTimeSeconds < 0 || isNaN(a.activeTimeSeconds)) {
      errors.push('activeTimeSeconds must be a non-negative number or null');
    } else if (typeof a.elapsedTimeSeconds === 'number' && a.activeTimeSeconds > a.elapsedTimeSeconds) {
      errors.push('activeTimeSeconds cannot exceed elapsedTimeSeconds');
    }
  }

  // Failed submission count: null or non-negative integer
  if (a.failedSubmissions !== null && a.failedSubmissions !== undefined) {
    if (typeof a.failedSubmissions !== 'number' || a.failedSubmissions < 0 || !Number.isInteger(a.failedSubmissions)) {
      errors.push('failedSubmissions must be a non-negative integer or null');
    }
  }

  // Confidence rating: null or integer between 1 and 5
  if (a.confidenceRating !== null && a.confidenceRating !== undefined) {
    if (
      typeof a.confidenceRating !== 'number' ||
      !Number.isInteger(a.confidenceRating) ||
      a.confidenceRating < 1 ||
      a.confidenceRating > 5
    ) {
      errors.push('confidenceRating must be an integer between 1 and 5, or null');
    }
  }

  // Perceived difficulty rating: null or integer between 1 and 5
  if (a.perceivedDifficultyRating !== null && a.perceivedDifficultyRating !== undefined) {
    if (
      typeof a.perceivedDifficultyRating !== 'number' ||
      !Number.isInteger(a.perceivedDifficultyRating) ||
      a.perceivedDifficultyRating < 1 ||
      a.perceivedDifficultyRating > 5
    ) {
      errors.push('perceivedDifficultyRating must be an integer between 1 and 5, or null');
    }
  }

  // AI Assistance notes length
  if (a.aiAssistanceNotes !== null && a.aiAssistanceNotes !== undefined) {
    if (typeof a.aiAssistanceNotes !== 'string' || a.aiAssistanceNotes.length > 500) {
      errors.push('aiAssistanceNotes must not exceed 500 characters');
    }
  }

  // Student notes length
  if (a.studentNotes !== null && a.studentNotes !== undefined) {
    if (typeof a.studentNotes !== 'string' || a.studentNotes.length > 1000) {
      errors.push('studentNotes must not exceed 1000 characters');
    }
  }

  // Timestamp checks
  if (!isValidIsoTimestamp(a.startedAt)) {
    errors.push('startedAt must be a valid ISO 8601 UTC timestamp');
  }
  if (a.completedAt !== null && a.completedAt !== undefined) {
    if (!isValidIsoTimestamp(a.completedAt)) {
      errors.push('completedAt must be a valid ISO 8601 UTC timestamp or null');
    } else if (isValidIsoTimestamp(a.startedAt) && new Date(a.completedAt) < new Date(a.startedAt!)) {
      errors.push('completedAt cannot precede startedAt');
    }
  }

  // Semantic state invariant: In-progress attempts cannot have a completed timestamp
  if (a.status === 'in_progress' && a.completedAt !== null && a.completedAt !== undefined) {
    errors.push('In-progress attempts cannot have a completedAt timestamp');
  }

  // Semantic state invariant: In-progress attempts cannot have a final evaluated outcome
  if (a.status === 'in_progress' && (a.outcome === 'accepted' || a.outcome === 'wrong_answer')) {
    errors.push('In-progress attempts cannot have a final evaluated outcome (accepted or wrong_answer)');
  }

  return {
    isValid: errors.length === 0,
    errors,
  };
}

/**
 * Validates a KnowledgeState record.
 */
export function validateKnowledgeState(ks: unknown): ValidationResult {
  const errors: string[] = [];

  if (!ks || typeof ks !== 'object') {
    return { isValid: false, errors: ['KnowledgeState must be a non-null object'] };
  }

  const k = ks as Partial<KnowledgeState>;

  if (typeof k.studentId !== 'string' || k.studentId.trim().length === 0) {
    errors.push('studentId must be a non-empty string');
  }
  if (typeof k.skillId !== 'string' || k.skillId.trim().length === 0) {
    errors.push('skillId must be a non-empty string');
  }

  // Mastery probability must be strictly within [0.0, 1.0]
  if (
    typeof k.masteryProbability !== 'number' ||
    isNaN(k.masteryProbability) ||
    k.masteryProbability < 0.0 ||
    k.masteryProbability > 1.0
  ) {
    errors.push('masteryProbability must be a number between 0.0 and 1.0 inclusive');
  }

  if (typeof k.evidenceCount !== 'number' || k.evidenceCount < 0 || !Number.isInteger(k.evidenceCount)) {
    errors.push('evidenceCount must be a non-negative integer');
  }

  if (!isValidIsoTimestamp(k.updatedAt)) {
    errors.push('updatedAt must be a valid ISO 8601 UTC timestamp');
  }

  return {
    isValid: errors.length === 0,
    errors,
  };
}

/**
 * Validates a Problem record.
 */
export function validateProblem(problem: unknown): ValidationResult {
  const errors: string[] = [];

  if (!problem || typeof problem !== 'object') {
    return { isValid: false, errors: ['Problem must be a non-null object'] };
  }

  const p = problem as Partial<Problem>;

  if (typeof p.id !== 'string' || p.id.trim().length === 0) {
    errors.push('Problem ID must be a non-empty string');
  }
  if (typeof p.title !== 'string' || p.title.trim().length === 0) {
    errors.push('Problem title must be a non-empty string');
  }
  if (typeof p.externalUrl !== 'string' || !p.externalUrl.startsWith('http')) {
    errors.push('externalUrl must be a valid absolute HTTP/HTTPS URL');
  }
  if (
    typeof p.normalizedDifficulty !== 'number' ||
    p.normalizedDifficulty < 1.0 ||
    p.normalizedDifficulty > 5.0
  ) {
    errors.push('normalizedDifficulty must be a number between 1.0 and 5.0');
  }

  if (!Array.isArray(p.skillMappings) || p.skillMappings.length === 0) {
    errors.push('Problem must have at least one skillMapping');
  } else {
    for (const m of p.skillMappings) {
      if (typeof m.skillId !== 'string' || m.skillId.trim().length === 0) {
        errors.push('skillMapping must reference a valid skillId');
      }
      if (typeof m.weight !== 'number' || m.weight <= 0.0 || m.weight > 1.0) {
        errors.push('skillMapping weight must be between 0.0 (exclusive) and 1.0 (inclusive)');
      }
    }
  }

  return {
    isValid: errors.length === 0,
    errors,
  };
}

/**
 * Validates an AssessmentProfile record.
 */
export function validateAssessmentProfile(profile: unknown): ValidationResult {
  const errors: string[] = [];

  if (!profile || typeof profile !== 'object') {
    return { isValid: false, errors: ['AssessmentProfile must be a non-null object'] };
  }

  const p = profile as Partial<AssessmentProfile>;

  if (typeof p.id !== 'string' || p.id.trim().length === 0) {
    errors.push('Profile ID must be a non-empty string');
  }
  if (typeof p.displayName !== 'string' || p.displayName.trim().length === 0) {
    errors.push('Profile displayName must be a non-empty string');
  }
  if (
    typeof p.assessmentType !== 'string' ||
    !['diagnostic_baseline', 'online_assessment', 'technical_screen', 'onsite_round', 'custom'].includes(p.assessmentType)
  ) {
    errors.push('Invalid assessmentType');
  }
  if (
    typeof p.evidenceStatus !== 'string' ||
    !['verified', 'user_configured', 'unverified'].includes(p.evidenceStatus)
  ) {
    errors.push('Invalid evidenceStatus');
  }

  return {
    isValid: errors.length === 0,
    errors,
  };
}

