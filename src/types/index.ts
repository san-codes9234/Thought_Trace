/**
 * ============================================================================
 * Thought Trace — Domain Contracts & Types Barrel Export
 * ============================================================================
 */

export * from './assessment';
export * from './skill';
export * from './problem';
export * from './attempt';
export * from './knowledge';
export * from './recommendation';
export * from './company';
export * from './goal';
export * from './validation';

// Explicitly re-export AssessmentType to resolve export ambiguity between ./assessment and ./goal
export type { AssessmentType } from './goal';
export type { AssessmentType as AssessmentProfileType } from './assessment';
export type { AssessmentType as GoalAssessmentType } from './goal';

