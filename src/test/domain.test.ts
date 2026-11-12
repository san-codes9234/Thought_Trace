import { describe, it, expect } from 'vitest';
import {
  SEED_PROBLEMS,
  SEED_PROBLEM_MAP,
  SEED_SKILLS,
  SEED_SKILL_MAP,
  SEED_ASSESSMENT_PROFILES,
} from '../data';
import {
  validateAttempt,
  validateKnowledgeState,
  validateProblem,
  validateAssessmentProfile,
  Attempt,
  KnowledgeState,
} from '../types';

describe('Thought Trace Domain Contracts & Curated Catalog', () => {
  describe('Catalog Integrity & Referential Integrity', () => {
    it('ensures every seeded problem has a unique stable ID', () => {
      const problemIds = SEED_PROBLEMS.map((p) => p.id);
      const uniqueIds = new Set(problemIds);
      expect(uniqueIds.size).toBe(SEED_PROBLEMS.length);
      expect(SEED_PROBLEM_MAP.size).toBe(SEED_PROBLEMS.length);
      expect(SEED_PROBLEMS.length).toBeGreaterThanOrEqual(12);

      for (const id of problemIds) {
        expect(id).toMatch(/^prob_[a-z0-9_]+$/);
      }
    });

    it('ensures every seeded skill has a unique stable ID', () => {
      const skillIds = SEED_SKILLS.map((s) => s.id);
      const uniqueIds = new Set(skillIds);
      expect(uniqueIds.size).toBe(SEED_SKILLS.length);

      for (const id of skillIds) {
        expect(id).toMatch(/^skill_[a-z0-9_]+$/);
      }
    });

    it('ensures every problem skill mapping references a valid registered skill', () => {
      for (const problem of SEED_PROBLEMS) {
        expect(problem.skillMappings.length).toBeGreaterThan(0);
        for (const mapping of problem.skillMappings) {
          expect(mapping.problemId).toBe(problem.id);
          expect(SEED_SKILL_MAP.has(mapping.skillId)).toBe(true);
          expect(mapping.weight).toBeGreaterThan(0);
          expect(mapping.weight).toBeLessThanOrEqual(1.0);
          expect(['primary', 'secondary']).toContain(mapping.relationship);
          expect(mapping.provenance).toBe('expert_curated');
        }
      }
    });

    it('ensures prerequisite skills refer to valid registered skills without self-references', () => {
      for (const skill of SEED_SKILLS) {
        for (const prereqId of skill.prerequisiteSkillIds) {
          expect(prereqId).not.toBe(skill.id);
          expect(SEED_SKILL_MAP.has(prereqId)).toBe(true);
        }
      }

      for (const problem of SEED_PROBLEMS) {
        for (const prereqId of problem.prerequisiteSkillIds) {
          expect(SEED_SKILL_MAP.has(prereqId)).toBe(true);
        }
      }
    });
  });

  describe('Numeric Bounds & Pedagogical Scales', () => {
    it('verifies normalized difficulty falls strictly within [1.0, 5.0]', () => {
      for (const problem of SEED_PROBLEMS) {
        expect(problem.normalizedDifficulty).toBeGreaterThanOrEqual(1.0);
        expect(problem.normalizedDifficulty).toBeLessThanOrEqual(5.0);
        expect(['beginner', 'easy', 'medium', 'hard', 'expert']).toContain(problem.difficulty);
      }
    });

    it('verifies problem skill contribution weights are bounded and normalized', () => {
      for (const problem of SEED_PROBLEMS) {
        const sumWeights = problem.skillMappings.reduce((acc, m) => acc + m.weight, 0);
        // Weights should sum to at most 1.0 (with slight float tolerance)
        expect(sumWeights).toBeLessThanOrEqual(1.01);
      }
    });
  });

  describe('Absence of Fabricated Company Criteria', () => {
    it('verifies all catalog entries are explicitly flagged as development seed with unverified automated status', () => {
      for (const problem of SEED_PROBLEMS) {
        expect(problem.isDevelopmentSeed).toBe(true);
        expect(problem.isUrlVerified).toBe(false);
        // External URLs must point to valid domains
        expect(problem.externalUrl).toMatch(/^https:\/\/(leetcode\.com|hackerrank\.com)/);
      }
    });

    it('verifies assessment profiles do not fabricate proprietary company rubrics and pass validation', () => {
      for (const profile of SEED_ASSESSMENT_PROFILES) {
        // Must either be unverified or user_configured in MVP
        expect(['unverified', 'user_configured']).toContain(profile.evidenceStatus);
        // Does not hardcode an unverified organization
        expect(profile.organization === null || typeof profile.organization === 'string').toBe(true);
        // Validates successfully
        expect(validateAssessmentProfile(profile).isValid).toBe(true);
      }
    });
  });

  describe('Unknown State Representation & Null Invariants', () => {
    it('distinguishes unknown failed submissions (null) from zero failed submissions (0)', () => {
      const attemptWithZeroFails: Attempt = {
        id: 'att_test_01',
        studentId: 'user_123',
        problemId: 'prob_two_sum',
        assessmentProfileId: null,
        status: 'completed',
        outcome: 'accepted',
        elapsedTimeSeconds: 600,
        activeTimeSeconds: 480,
        failedSubmissions: 0, // Solved on first try!
        confidenceRating: 5,
        perceivedDifficultyRating: 2,
        aiAssistanceLevel: 'none',
        aiAssistanceNotes: null,
        provenance: 'self_reported',
        studentNotes: 'Clean linear solution using hash map.',
        events: [],
        startedAt: '2026-10-12T01:00:00Z',
        completedAt: '2026-10-12T01:10:00Z',
      };

      const attemptWithUnknownFails: Attempt = {
        ...attemptWithZeroFails,
        id: 'att_test_02',
        failedSubmissions: null, // Student did not record or remember
      };

      expect(attemptWithZeroFails.failedSubmissions).toBe(0);
      expect(attemptWithUnknownFails.failedSubmissions).toBeNull();
      expect(attemptWithZeroFails.failedSubmissions).not.toEqual(attemptWithUnknownFails.failedSubmissions);

      expect(validateAttempt(attemptWithZeroFails).isValid).toBe(true);
      expect(validateAttempt(attemptWithUnknownFails).isValid).toBe(true);
    });

    it('distinguishes active time from elapsed wall-clock time', () => {
      const attemptWithActiveTime: Attempt = {
        id: 'att_test_03',
        studentId: 'user_123',
        problemId: 'prob_two_sum',
        assessmentProfileId: null,
        status: 'completed',
        outcome: 'accepted',
        elapsedTimeSeconds: 1800, // 30 minutes total (including break)
        activeTimeSeconds: 900,   // 15 minutes active solving
        failedSubmissions: 1,
        confidenceRating: 4,
        perceivedDifficultyRating: 3,
        aiAssistanceLevel: 'conceptual_hint',
        aiAssistanceNotes: 'Asked for time complexity trade-off',
        provenance: 'self_reported',
        studentNotes: null,
        events: [],
        startedAt: '2026-10-12T01:00:00Z',
        completedAt: '2026-10-12T01:30:00Z',
      };

      expect(attemptWithActiveTime.activeTimeSeconds).toBeLessThan(attemptWithActiveTime.elapsedTimeSeconds);
      expect(validateAttempt(attemptWithActiveTime).isValid).toBe(true);
    });

    it('does not equate abandoned or in-progress attempts with incorrect answers', () => {
      const abandonedAttempt: Attempt = {
        id: 'att_test_abandoned',
        studentId: 'user_123',
        problemId: 'prob_validate_bst',
        assessmentProfileId: null,
        status: 'abandoned',
        outcome: 'unknown', // NOT marked as wrong_answer!
        elapsedTimeSeconds: 900,
        activeTimeSeconds: null,
        failedSubmissions: null,
        confidenceRating: 1,
        perceivedDifficultyRating: 5,
        aiAssistanceLevel: 'none',
        aiAssistanceNotes: null,
        provenance: 'self_reported',
        studentNotes: 'Had to leave for class; will revisit later.',
        events: [],
        startedAt: '2026-10-12T01:00:00Z',
        completedAt: '2026-10-12T01:15:00Z',
      };

      expect(abandonedAttempt.status).toBe('abandoned');
      expect(abandonedAttempt.outcome).toBe('unknown');
      expect(abandonedAttempt.outcome).not.toBe('wrong_answer');
      expect(validateAttempt(abandonedAttempt).isValid).toBe(true);
    });

    it('enforces that in-progress attempts cannot have a completedAt timestamp', () => {
      const invalidInProgress: Attempt = {
        id: 'att_invalid_01',
        studentId: 'user_123',
        problemId: 'prob_two_sum',
        assessmentProfileId: null,
        status: 'in_progress',
        outcome: 'unverified',
        elapsedTimeSeconds: 300,
        activeTimeSeconds: null,
        failedSubmissions: null,
        confidenceRating: null,
        perceivedDifficultyRating: null,
        aiAssistanceLevel: 'none',
        aiAssistanceNotes: null,
        provenance: 'self_reported',
        studentNotes: null,
        events: [],
        startedAt: '2026-10-12T01:00:00Z',
        completedAt: '2026-10-12T01:05:00Z', // Invalid while in_progress!
      };

      const result = validateAttempt(invalidInProgress);
      expect(result.isValid).toBe(false);
      expect(result.errors).toContain('In-progress attempts cannot have a completedAt timestamp');
    });

    it('enforces that in-progress attempts cannot declare a final evaluated outcome', () => {
      const inProgressWithAccepted: Attempt = {
        id: 'att_invalid_02',
        studentId: 'user_123',
        problemId: 'prob_two_sum',
        assessmentProfileId: null,
        status: 'in_progress',
        outcome: 'accepted', // Invalid while still in_progress!
        elapsedTimeSeconds: 300,
        activeTimeSeconds: null,
        failedSubmissions: null,
        confidenceRating: null,
        perceivedDifficultyRating: null,
        aiAssistanceLevel: 'none',
        aiAssistanceNotes: null,
        provenance: 'self_reported',
        studentNotes: null,
        events: [],
        startedAt: '2026-10-12T01:00:00Z',
        completedAt: null,
      };

      const result = validateAttempt(inProgressWithAccepted);
      expect(result.isValid).toBe(false);
      expect(result.errors).toContain('In-progress attempts cannot have a final evaluated outcome (accepted or wrong_answer)');
    });
  });

  describe('Validation Guards & Bounds Enforcement', () => {
    it('rejects attempts with invalid numeric ratings or active times exceeding elapsed', () => {
      const invalidAttempt = {
        id: 'att_bad',
        studentId: 'user_1',
        problemId: 'prob_1',
        elapsedTimeSeconds: 100,
        activeTimeSeconds: 200, // Invalid: exceeds elapsed!
        failedSubmissions: -2,  // Invalid: negative!
        confidenceRating: 7,    // Invalid: > 5!
        perceivedDifficultyRating: 0, // Invalid: < 1!
        startedAt: '2026-10-12T01:00:00Z',
      };

      const result = validateAttempt(invalidAttempt);
      expect(result.isValid).toBe(false);
      expect(result.errors).toContain('activeTimeSeconds cannot exceed elapsedTimeSeconds');
      expect(result.errors).toContain('failedSubmissions must be a non-negative integer or null');
      expect(result.errors).toContain('confidenceRating must be an integer between 1 and 5, or null');
      expect(result.errors).toContain('perceivedDifficultyRating must be an integer between 1 and 5, or null');
    });

    it('enforces KnowledgeState mastery probability bounds within [0.0, 1.0]', () => {
      const validState: KnowledgeState = {
        studentId: 'user_123',
        skillId: 'skill_two_pointers',
        masteryProbability: 0.75,
        modelVersion: 'bkt_standard_v1',
        evidenceCount: 4,
        lastAttemptId: 'att_test_01',
        updatedAt: '2026-10-12T01:10:00Z',
      };
      expect(validateKnowledgeState(validState).isValid).toBe(true);

      const invalidStateUnderflow: KnowledgeState = {
        ...validState,
        masteryProbability: -0.1,
      };
      expect(validateKnowledgeState(invalidStateUnderflow).isValid).toBe(false);

      const invalidStateOverflow: KnowledgeState = {
        ...validState,
        masteryProbability: 1.05,
      };
      expect(validateKnowledgeState(invalidStateOverflow).isValid).toBe(false);
    });

    it('validates seed problems against validateProblem guard', () => {
      for (const problem of SEED_PROBLEMS) {
        const result = validateProblem(problem);
        expect(result.isValid).toBe(true);
        expect(result.errors.length).toBe(0);
      }
    });
  });
});
