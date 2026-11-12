import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { PostAttemptDebriefModal } from '../components/PostAttemptDebriefModal';
import type { Problem } from '../types/problem';
import type { SubmissionOutcome } from '../types/attempt';

const mockTwoSumProblem: Problem = {
  id: 'prob_two_sum',
  title: 'Two Sum',
  summary: 'Identify the indices of two array elements that sum up to a specific target value.',
  platform: 'leetcode',
  externalUrl: 'https://leetcode.com/problems/two-sum/',
  difficulty: 'easy',
  normalizedDifficulty: 1.5,
  prerequisiteSkillIds: [],
  supportedLanguages: ['python', 'typescript'],
  isUrlVerified: true,
  isDevelopmentSeed: true,
  status: 'active',
  createdAt: '2026-10-12T00:00:00Z',
  skillMappings: [
    {
      problemId: 'prob_two_sum',
      skillId: 'skill_arrays_hashing',
      relationship: 'primary',
      weight: 0.8,
      provenance: 'expert_curated',
    },
    {
      problemId: 'prob_two_sum',
      skillId: 'skill_two_pointers',
      relationship: 'secondary',
      weight: 0.2,
      provenance: 'expert_curated',
    },
  ],
};

const mockUnknownProblem: Problem = {
  id: 'prob_unregistered_hypothetical',
  title: 'Hypothetical Custom Problem',
  summary: 'A hypothetical problem without editorial coverage.',
  platform: 'leetcode',
  externalUrl: 'https://leetcode.com/problems/hypothetical/',
  difficulty: 'medium',
  normalizedDifficulty: 2.5,
  prerequisiteSkillIds: [],
  supportedLanguages: ['python'],
  isUrlVerified: false,
  isDevelopmentSeed: false,
  status: 'active',
  createdAt: '2026-10-22T00:00:00Z',
  skillMappings: [],
};

describe('Thought Trace — PostAttemptDebriefModal Component (Phase 20)', () => {
  it('renders problem header, canonical approach, and pattern for a valid catalog problem', () => {
    const onClose = vi.fn();
    render(
      <PostAttemptDebriefModal
        problem={mockTwoSumProblem}
        outcome="accepted"
        onClose={onClose}
      />
    );

    // Header info
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    expect(screen.getByText('Two Sum')).toBeInTheDocument();
    expect(screen.getByText('Catalog ID: prob_two_sum')).toBeInTheDocument();

    // Canonical approach and pattern
    expect(
      screen.getByText(/One-Pass Hash Map Complement Lookup/i)
    ).toBeInTheDocument();
    expect(screen.getByText(/Pattern: Hash Table Complement/i)).toBeInTheDocument();

    // Complexity cards
    expect(screen.getByText('Time Complexity')).toBeInTheDocument();
    expect(screen.getByText('Auxiliary Space')).toBeInTheDocument();
    expect(screen.getAllByText('O(N)').length).toBe(2);

    // Pseudocode block
    const pseudocodeBlock = screen.getByTestId('debrief-pseudocode-block');
    expect(pseudocodeBlock).toBeInTheDocument();
    expect(pseudocodeBlock.textContent).toContain('seenMap = empty HashMap()');

    // Common pitfalls
    expect(screen.getByText(/Common Pitfalls & Boundary Edge Cases/i)).toBeInTheDocument();
    expect(
      screen.getByText(/Using the same element twice/i)
    ).toBeInTheDocument();
  });

  describe('Outcome-Aware Framing Presentations', () => {
    const outcomes: {
      outcome: SubmissionOutcome;
      badgeText: RegExp;
      headingText: RegExp;
    }[] = [
      {
        outcome: 'accepted',
        badgeText: /Accepted \/ Solved/i,
        headingText: /Compare your implementation against the canonical benchmark/i,
      },
      {
        outcome: 'wrong_answer',
        badgeText: /Wrong Answer/i,
        headingText: /Review core pattern invariants and edge cases/i,
      },
      {
        outcome: 'time_limit_exceeded',
        badgeText: /Time Limit Exceeded/i,
        headingText: /Evaluate asymptotic scaling and bottleneck loops/i,
      },
      {
        outcome: 'memory_limit_exceeded',
        badgeText: /Memory Limit Exceeded/i,
        headingText: /Inspect auxiliary data structures and recursion depth/i,
      },
      {
        outcome: 'runtime_error',
        badgeText: /Runtime Error/i,
        headingText: /Examine boundary conditions and null dereferences/i,
      },
      {
        outcome: 'unknown',
        badgeText: /Session Complete/i,
        headingText: /Review the canonical pattern and complexity characteristics/i,
      },
    ];

    outcomes.forEach(({ outcome, badgeText, headingText }) => {
      it(`renders appropriate framing for outcome="${outcome}"`, () => {
        render(
          <PostAttemptDebriefModal
            problem={mockTwoSumProblem}
            outcome={outcome}
            onClose={vi.fn()}
          />
        );

        const framingCard = screen.getByTestId('outcome-framing-card');
        expect(framingCard).toBeInTheDocument();
        expect(framingCard).toHaveTextContent(badgeText);
        expect(framingCard).toHaveTextContent(headingText);
      });
    });
  });

  describe('Dismissal Controls and Keyboard Accessibility', () => {
    it('calls onClose when clicking the top-right X button', () => {
      const onClose = vi.fn();
      render(
        <PostAttemptDebriefModal
          problem={mockTwoSumProblem}
          outcome="accepted"
          onClose={onClose}
        />
      );

      const closeIconBtn = screen.getByTestId('debrief-close-icon-button');
      fireEvent.click(closeIconBtn);
      expect(onClose).toHaveBeenCalledTimes(1);
    });

    it('calls onClose when clicking the Return to Workspace button', () => {
      const onClose = vi.fn();
      render(
        <PostAttemptDebriefModal
          problem={mockTwoSumProblem}
          outcome="accepted"
          onClose={onClose}
        />
      );

      const returnBtn = screen.getByTestId('debrief-return-workspace-button');
      fireEvent.click(returnBtn);
      expect(onClose).toHaveBeenCalledTimes(1);
    });

    it('calls onClose when pressing the Escape key', () => {
      const onClose = vi.fn();
      render(
        <PostAttemptDebriefModal
          problem={mockTwoSumProblem}
          outcome="accepted"
          onClose={onClose}
        />
      );

      fireEvent.keyDown(window, { key: 'Escape' });
      expect(onClose).toHaveBeenCalledTimes(1);
    });
  });

  describe('Missing Editorial Graceful Fallback', () => {
    it('displays an honest fallback without throwing when editorial is missing', () => {
      const onClose = vi.fn();
      render(
        <PostAttemptDebriefModal
          problem={mockUnknownProblem}
          outcome="wrong_answer"
          onClose={onClose}
        />
      );

      // Verify title is rendered
      expect(screen.getByText('Hypothetical Custom Problem')).toBeInTheDocument();

      // Verify fallback notice is displayed instead of pseudocode
      expect(screen.getByTestId('debrief-fallback-notice')).toBeInTheDocument();
      expect(
        screen.getByText(/Curriculum Review in Progress/i)
      ).toBeInTheDocument();
      expect(
        screen.getByText(/currently undergoing expert curriculum review/i)
      ).toBeInTheDocument();
      expect(screen.queryByTestId('debrief-pseudocode-block')).not.toBeInTheDocument();

      // Verify return button remains functional
      const returnBtn = screen.getByTestId('debrief-return-workspace-button');
      fireEvent.click(returnBtn);
      expect(onClose).toHaveBeenCalledTimes(1);
    });
  });
});
