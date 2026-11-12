import { AssessmentProfile } from '../types/assessment';

/**
 * ============================================================================
 * Thought Trace — Seed Assessment Profiles
 * ============================================================================
 * Starter assessment profiles for development and student self-directed preparation.
 *
 * IMPORTANT NOTE:
 * Thought Trace does NOT invent, hardcode, or pretend to know proprietary company
 * hiring rubrics or assessment algorithms without official public documentation.
 * Company identity is kept separate from profiles. Custom target company profiles
 * are an explicit future product decision for the user.
 */

export const SEED_ASSESSMENT_PROFILES: readonly AssessmentProfile[] = [
  {
    id: 'prof_diagnostic_baseline_core',
    displayName: 'Core Algorithms Diagnostic Baseline',
    description: 'A general baseline assessment covering fundamental linear and hierarchical data structures (Arrays, Pointers, Trees, Graphs, DP).',
    targetRole: 'Software Engineer (General Baseline)',
    organization: null,
    assessmentType: 'diagnostic_baseline',
    targetSkillCategories: [
      'arrays_and_hashing',
      'two_pointers',
      'sliding_window',
      'stacks_and_queues',
      'trees_and_traversals',
      'graphs_and_search',
      'dynamic_programming',
    ],
    supportedLanguages: ['python', 'typescript', 'javascript', 'java', 'cpp'],
    sourceUrl: null,
    evidenceStatus: 'unverified',
    lastReviewedAt: null,
    createdAt: '2026-10-12T00:00:00Z',
  },
  {
    id: 'prof_early_career_online_assessment',
    displayName: 'Standard Technical Screen Practice',
    description: 'A balanced practice track focusing on linear data structures, sliding windows, and tree traversals common in early-career technical screens.',
    targetRole: 'Early Career Software Engineer',
    organization: null,
    assessmentType: 'technical_screen',
    targetSkillCategories: [
      'arrays_and_hashing',
      'two_pointers',
      'sliding_window',
      'stacks_and_queues',
      'trees_and_traversals',
    ],
    supportedLanguages: ['python', 'typescript', 'javascript', 'java', 'cpp'],
    sourceUrl: null,
    evidenceStatus: 'user_configured',
    lastReviewedAt: null,
    createdAt: '2026-10-12T00:00:00Z',
  },
] as const;

export const SEED_ASSESSMENT_PROFILE_MAP: ReadonlyMap<string, AssessmentProfile> = new Map(
  SEED_ASSESSMENT_PROFILES.map((p) => [p.id, p])
);
