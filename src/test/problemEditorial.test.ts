import { describe, it, expect } from 'vitest';
import { SEED_PROBLEMS } from '../data/problems';
import {
  PROBLEM_EDITORIALS,
  PROBLEM_EDITORIALS_MAP,
  getProblemEditorial,
} from '../data/problemEditorials';

describe('Thought Trace — Problem Editorials Catalog & Integrity (Phase 20)', () => {
  it('provides editorial coverage for exactly 100 canonical problems', () => {
    expect(PROBLEM_EDITORIALS.length).toBe(100);
    expect(PROBLEM_EDITORIALS_MAP.size).toBe(100);
    expect(SEED_PROBLEMS.length).toBe(100);
  });

  it('guarantees 100% 1-to-1 parity with SEED_PROBLEMS catalog IDs', () => {
    const seedIds = SEED_PROBLEMS.map((p) => p.id);
    const editorialIds = PROBLEM_EDITORIALS.map((e) => e.problemId);

    // Verify no duplicates in editorial IDs
    expect(new Set(editorialIds).size).toBe(editorialIds.length);

    // Verify every seed problem has an editorial
    for (const seedId of seedIds) {
      expect(
        PROBLEM_EDITORIALS_MAP.has(seedId),
        `Missing editorial for problem ID: ${seedId}`
      ).toBe(true);
    }

    // Verify no stray editorials for non-existent problems
    for (const edId of editorialIds) {
      expect(
        seedIds.includes(edId),
        `Editorial exists for unknown problem ID: ${edId}`
      ).toBe(true);
    }
  });

  it('enforces required field completeness and quality across all 100 editorials', () => {
    for (const ed of PROBLEM_EDITORIALS) {
      expect(ed.problemId.trim().length, `Empty problemId in ${ed.problemId}`).toBeGreaterThan(0);
      expect(
        ed.canonicalApproachName.trim().length,
        `Empty canonicalApproachName in ${ed.problemId}`
      ).toBeGreaterThan(5);
      expect(ed.dsaPattern.trim().length, `Empty dsaPattern in ${ed.problemId}`).toBeGreaterThan(3);
      expect(ed.intuition.trim().length, `Short intuition in ${ed.problemId}`).toBeGreaterThan(30);
      expect(ed.pseudocode.trim().length, `Empty pseudocode in ${ed.problemId}`).toBeGreaterThan(20);

      // Verify Big-O format
      expect(ed.timeComplexity, `Invalid timeComplexity format in ${ed.problemId}`).toMatch(/^O\(/);
      expect(
        ed.auxiliarySpaceComplexity,
        `Invalid auxiliarySpaceComplexity format in ${ed.problemId}`
      ).toMatch(/^O\(/);

      // Verify complexity assumptions are substantive
      expect(
        ed.complexityAssumptions.trim().length,
        `Empty complexityAssumptions in ${ed.problemId}`
      ).toBeGreaterThan(15);

      // Verify at least 2 common pitfalls
      expect(
        Array.isArray(ed.commonPitfalls),
        `commonPitfalls must be an array in ${ed.problemId}`
      ).toBe(true);
      expect(
        ed.commonPitfalls.length,
        `Expected >= 2 common pitfalls in ${ed.problemId}`
      ).toBeGreaterThanOrEqual(2);

      for (const pitfall of ed.commonPitfalls) {
        expect(
          pitfall.trim().length,
          `Pitfall too brief in ${ed.problemId}`
        ).toBeGreaterThan(15);
      }
    }
  });

  it('retrieves editorial via getProblemEditorial helper with safe undefined fallback', () => {
    const twoSumEd = getProblemEditorial('prob_two_sum');
    expect(twoSumEd).toBeDefined();
    expect(twoSumEd?.problemId).toBe('prob_two_sum');
    expect(twoSumEd?.canonicalApproachName).toContain('Hash Map');

    const nonExistentEd = getProblemEditorial('prob_does_not_exist_xyz');
    expect(nonExistentEd).toBeUndefined();
  });
});
