import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { AppPlaceholder } from '../pages/AppPlaceholder';
import { ActiveAttemptBanner } from '../components/ActiveAttemptBanner';
import { formatElapsedSeconds } from '../utils/time';
import { AttemptReflectionModal } from '../components/AttemptReflectionModal';
import { AttemptHistory } from '../components/AttemptHistory';
import { apiClient, ApiError } from '../lib/apiClient';
import type { Attempt, SubmissionOutcome } from '../types/attempt';
import type { Problem } from '../types/problem';

// Mock the useAuth hook
vi.mock('../hooks/useAuth', () => ({
  useAuth: vi.fn(() => ({
    user: { uid: 'student_123', email: 'student@example.com' },
    loading: false,
    signOut: vi.fn(),
  })),
}));

const mockProblem: Problem = {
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
  ],
};

const mockActiveAttempt: Attempt = {
  id: 'att_active_001',
  studentId: 'student_123',
  problemId: 'prob_two_sum',
  assessmentProfileId: null,
  status: 'in_progress',
  outcome: 'unverified',
  startedAt: new Date(Date.now() - 120000).toISOString(), // 2 minutes ago
  completedAt: null,
  elapsedTimeSeconds: 0,
  activeTimeSeconds: null,
  failedSubmissions: null,
  confidenceRating: null,
  perceivedDifficultyRating: null,
  aiAssistanceLevel: 'none',
  aiAssistanceNotes: null,
  studentNotes: null,
  provenance: 'self_reported',
  events: [],
};

describe('Thought Trace — Phase 5.5: Student Attempt Workflow', () => {
  beforeEach(() => {
    vi.restoreAllMocks();

    // Default mock implementations for apiClient
    vi.spyOn(apiClient, 'getProblems').mockResolvedValue({
      items: [mockProblem],
      total: 1,
      limit: 12,
      offset: 0,
    });

    vi.spyOn(apiClient, 'getProblem').mockResolvedValue(mockProblem);

    // Default empty attempts list
    vi.spyOn(apiClient, 'listAttempts').mockResolvedValue({
      items: [],
      total: 0,
      limit: 10,
      offset: 0,
    });
  });

  afterEach(() => {
    vi.clearAllMocks();
  });

  describe('Timing Model & Elapsed Seconds Formatter', () => {
    it('formats seconds correctly into mm:ss and hh:mm:ss', () => {
      expect(formatElapsedSeconds(0)).toBe('00:00');
      expect(formatElapsedSeconds(45)).toBe('00:45');
      expect(formatElapsedSeconds(125)).toBe('02:05');
      expect(formatElapsedSeconds(3600)).toBe('01:00:00');
      expect(formatElapsedSeconds(3665)).toBe('01:01:05');
    });

    it('safely handles negative numbers and NaN for missing/invalid timestamps', () => {
      expect(formatElapsedSeconds(-10)).toBe('00:00');
      expect(formatElapsedSeconds(NaN)).toBe('00:00');
    });

    it('renders elapsed wall-clock time from server startedAt without drift', () => {
      render(
        <ActiveAttemptBanner
          attempt={mockActiveAttempt}
          problem={mockProblem}
          onComplete={vi.fn()}
          onAbandon={vi.fn()}
        />
      );

      const timerDisplay = screen.getByTestId('elapsed-timer-display');
      expect(timerDisplay).toBeInTheDocument();
      // Since startedAt was 120 seconds ago, it should show at least 02:00
      expect(timerDisplay.textContent).toMatch(/02:0[0-5]/);
    });
  });

  describe('Starting an Attempt', () => {
    it('successfully starts an attempt and renders active attempt banner', async () => {
      const createAttemptSpy = vi.spyOn(apiClient, 'createAttempt').mockResolvedValue({
        ...mockActiveAttempt,
        id: 'att_new_999',
        startedAt: new Date().toISOString(),
      });

      render(
        <MemoryRouter>
          <AppPlaceholder />
        </MemoryRouter>
      );

      // Wait for catalog problem to render
      await waitFor(() => {
        expect(screen.getByTestId('problem-card-prob_two_sum')).toBeInTheDocument();
      });

      const startButton = screen.getByTestId('start-attempt-prob_two_sum');
      expect(startButton).toBeInTheDocument();

      fireEvent.click(startButton);

      await waitFor(() => {
        expect(createAttemptSpy).toHaveBeenCalledWith({
          problemId: 'prob_two_sum',
        });
      });

      // Security check: Verify studentId is NEVER supplied by the client
      expect(createAttemptSpy).not.toHaveBeenCalledWith(
        expect.objectContaining({ studentId: expect.anything() })
      );

      // Active banner should now be visible
      await waitFor(() => {
        const banner = screen.getByTestId('active-attempt-banner');
        expect(banner).toBeInTheDocument();
        expect(within(banner).getByText('Two Sum')).toBeInTheDocument();
      });
    });

    it('prevents starting a new attempt when an attempt is already active', async () => {
      // Mock existing in_progress attempt returned on mount
      vi.spyOn(apiClient, 'listAttempts').mockImplementation(async (params) => {
        if (params?.status === 'in_progress') {
          return {
            items: [mockActiveAttempt],
            total: 1,
            limit: 1,
            offset: 0,
          };
        }
        return { items: [], total: 0, limit: 10, offset: 0 };
      });

      const createAttemptSpy = vi.spyOn(apiClient, 'createAttempt');

      render(
        <MemoryRouter>
          <AppPlaceholder />
        </MemoryRouter>
      );

      await waitFor(() => {
        expect(screen.getByTestId('active-attempt-banner')).toBeInTheDocument();
      });

      // Problem card displays "In Progress" badge instead of Start button
      expect(screen.getByTestId('active-badge-prob_two_sum')).toBeInTheDocument();
      expect(createAttemptSpy).not.toHaveBeenCalled();
    });

    it('handles start failure without automatic POST replay', async () => {
      const createAttemptSpy = vi
        .spyOn(apiClient, 'createAttempt')
        .mockRejectedValueOnce(
          new ApiError({
            type: 'urn:problem:internal-server-error',
            title: 'Internal Server Error',
            status: 500,
            detail: 'Database connection failed',
          })
        );

      render(
        <MemoryRouter>
          <AppPlaceholder />
        </MemoryRouter>
      );

      await waitFor(() => {
        expect(screen.getByTestId('start-attempt-prob_two_sum')).toBeInTheDocument();
      });

      const startButton = screen.getByTestId('start-attempt-prob_two_sum');
      fireEvent.click(startButton);

      await waitFor(() => {
        expect(createAttemptSpy).toHaveBeenCalledTimes(1);
      });

      // Error banner is shown with detail message
      await waitFor(() => {
        expect(screen.getByText('Database connection failed')).toBeInTheDocument();
      });

      // Crucial: No automatic replay happened
      expect(createAttemptSpy).toHaveBeenCalledTimes(1);
      // No active attempt banner rendered
      expect(screen.queryByTestId('active-attempt-banner')).not.toBeInTheDocument();
    });
  });

  describe('Session Recovery on Mount / Page Refresh', () => {
    it('recovers in-progress attempt on mount if one exists', async () => {
      vi.spyOn(apiClient, 'listAttempts').mockImplementation(async (params) => {
        if (params?.status === 'in_progress') {
          return {
            items: [mockActiveAttempt],
            total: 1,
            limit: 1,
            offset: 0,
          };
        }
        return { items: [], total: 0, limit: 10, offset: 0 };
      });

      render(
        <MemoryRouter>
          <AppPlaceholder />
        </MemoryRouter>
      );

      await waitFor(() => {
        expect(screen.getByTestId('active-attempt-banner')).toBeInTheDocument();
        expect(screen.getByText(/att_active_001/)).toBeInTheDocument();
      });
    });
  });

  describe('Recording Attempt Outcomes & Cognitive Reflection', () => {
    const supportedOutcomes: SubmissionOutcome[] = [
      'accepted',
      'wrong_answer',
      'time_limit_exceeded',
      'memory_limit_exceeded',
      'runtime_error',
      'unknown',
    ];

    supportedOutcomes.forEach((testOutcome) => {
      it(`records outcome "${testOutcome}" with Likert ratings and cognitive notes`, async () => {
        const onSubmitMock = vi.fn().mockResolvedValue(undefined);

        render(
          <AttemptReflectionModal
            attempt={mockActiveAttempt}
            problem={mockProblem}
            onClose={vi.fn()}
            onSubmit={onSubmitMock}
            isSubmitting={false}
          />
        );

        expect(screen.getByRole('dialog')).toBeInTheDocument();

        // Select the outcome radio button by unique value
        const outcomeRadio = screen.getByDisplayValue(testOutcome);
        fireEvent.click(outcomeRadio);

        // Select Likert Confidence 4
        const confidenceBtn = screen.getByRole('button', { name: 'Confidence level 4' });
        fireEvent.click(confidenceBtn);

        // Select Likert Perceived Difficulty 2
        const difficultyBtn = screen.getByRole('button', { name: 'Difficulty level 2' });
        fireEvent.click(difficultyBtn);

        // Enter notes
        const notesInput = screen.getByLabelText(/Student Takeaways & Cognitive Notes/i);
        fireEvent.change(notesInput, { target: { value: 'Used a hash set for complement lookup.' } });

        // Submit form
        const submitBtn = screen.getByTestId('submit-reflection-button');
        fireEvent.click(submitBtn);

        await waitFor(() => {
          expect(onSubmitMock).toHaveBeenCalledWith(
            expect.objectContaining({
              status: 'completed',
              outcome: testOutcome,
              confidenceRating: 4,
              perceivedDifficultyRating: 2,
              studentNotes: 'Used a hash set for complement lookup.',
              failedSubmissions: 0, // default is first-try (0)
              aiAssistanceLevel: 'none',
            })
          );
        });

        // Security check: studentId is never in payload
        expect(onSubmitMock).not.toHaveBeenCalledWith(
          expect.objectContaining({ studentId: expect.anything() })
        );
      });
    });

    it('distinguishes between 0 rejected submissions and unreported / unknown submissions', async () => {
      const onSubmitMock = vi.fn().mockResolvedValue(undefined);

      render(
        <AttemptReflectionModal
          attempt={mockActiveAttempt}
          problem={mockProblem}
          onClose={vi.fn()}
          onSubmit={onSubmitMock}
          isSubmitting={false}
        />
      );

      // Select "Unrecorded / I don't recall count" option
      const unreportedOption = screen.getByLabelText(/Unrecorded \/ I don't recall count/i);
      fireEvent.click(unreportedOption);

      const submitBtn = screen.getByTestId('submit-reflection-button');
      fireEvent.click(submitBtn);

      await waitFor(() => {
        expect(onSubmitMock).toHaveBeenCalledWith(
          expect.objectContaining({
            failedSubmissions: undefined, // Must be omitted/undefined, NOT coerced to 0!
          })
        );
      });
    });

    it('records multiple rejected submissions count when specified', async () => {
      const onSubmitMock = vi.fn().mockResolvedValue(undefined);

      render(
        <AttemptReflectionModal
          attempt={mockActiveAttempt}
          problem={mockProblem}
          onClose={vi.fn()}
          onSubmit={onSubmitMock}
          isSubmitting={false}
        />
      );

      // Select "Had rejected attempts before final outcome"
      const multipleOption = screen.getByLabelText(/Had rejected attempts before final outcome:/i);
      fireEvent.click(multipleOption);

      // Find the count number input via its accessible label
      const countInput = screen.getByLabelText(/Count of failed submissions/i);
      fireEvent.change(countInput, { target: { value: '3' } });

      const submitBtn = screen.getByTestId('submit-reflection-button');
      fireEvent.click(submitBtn);

      await waitFor(() => {
        expect(onSubmitMock).toHaveBeenCalledWith(
          expect.objectContaining({
            failedSubmissions: 3,
          })
        );
      });
    });

    it('records AI assistance level and explanation notes transparently', async () => {
      const onSubmitMock = vi.fn().mockResolvedValue(undefined);

      render(
        <AttemptReflectionModal
          attempt={mockActiveAttempt}
          problem={mockProblem}
          onClose={vi.fn()}
          onSubmit={onSubmitMock}
          isSubmitting={false}
        />
      );

      // Change AI level to conceptual_hint by clicking radio value
      const aiRadio = screen.getByDisplayValue('conceptual_hint');
      fireEvent.click(aiRadio);

      // Enter AI notes
      const aiNotesInput = screen.getByPlaceholderText(/Optional prompt or hint summary/i);
      fireEvent.change(aiNotesInput, {
        target: { value: 'Asked Gemini for time complexity constraints only.' },
      });

      const submitBtn = screen.getByTestId('submit-reflection-button');
      fireEvent.click(submitBtn);

      await waitFor(() => {
        expect(onSubmitMock).toHaveBeenCalledWith(
          expect.objectContaining({
            aiAssistanceLevel: 'conceptual_hint',
            aiAssistanceNotes: 'Asked Gemini for time complexity constraints only.',
          })
        );
      });
    });

    it('validates active thinking time cannot exceed total elapsed wall-clock time', async () => {
      const onSubmitMock = vi.fn().mockResolvedValue(undefined);

      render(
        <AttemptReflectionModal
          attempt={mockActiveAttempt} // started 120s ago (~2 mins)
          problem={mockProblem}
          onClose={vi.fn()}
          onSubmit={onSubmitMock}
          isSubmitting={false}
        />
      );

      // Enable focused active thinking time
      const checkbox = screen.getByRole('checkbox', {
        name: /Specify focused active thinking time/i,
      });
      fireEvent.click(checkbox);

      // Enter 999 minutes (far exceeding 2 minutes elapsed)
      const minutesInput = screen.getByLabelText(/Active solving time in minutes/i);
      fireEvent.change(minutesInput, { target: { value: '999' } });

      const submitBtn = screen.getByTestId('submit-reflection-button');
      fireEvent.click(submitBtn);

      // Validation error should be rendered
      await waitFor(() => {
        expect(
          screen.getByText(/cannot exceed total elapsed wall-clock time/i)
        ).toBeInTheDocument();
      });

      // Submit must NOT have been called
      expect(onSubmitMock).not.toHaveBeenCalled();
    });
  });

  describe('Abandoning an Attempt', () => {
    it('allows abandoning an attempt and updates backend with status abandoned', async () => {
      const updateAttemptSpy = vi.spyOn(apiClient, 'updateAttempt').mockResolvedValue({
        ...mockActiveAttempt,
        status: 'abandoned',
        outcome: 'unverified', // Preserves unverified, never converts to wrong_answer!
        completedAt: new Date().toISOString(),
      });

      render(
        <MemoryRouter>
          <AppPlaceholder />
        </MemoryRouter>
      );

      // Start attempt first
      vi.spyOn(apiClient, 'createAttempt').mockResolvedValue(mockActiveAttempt);
      await waitFor(() => {
        expect(screen.getByTestId('start-attempt-prob_two_sum')).toBeInTheDocument();
      });
      fireEvent.click(screen.getByTestId('start-attempt-prob_two_sum'));

      await waitFor(() => {
        expect(screen.getByTestId('abandon-attempt-button')).toBeInTheDocument();
      });

      // Click Abandon
      fireEvent.click(screen.getByTestId('abandon-attempt-button'));

      await waitFor(() => {
        expect(updateAttemptSpy).toHaveBeenCalledWith(
          'att_active_001',
          expect.objectContaining({
            status: 'abandoned',
          })
        );
      });

      // Verify banner is closed
      await waitFor(() => {
        expect(screen.queryByTestId('active-attempt-banner')).not.toBeInTheDocument();
      });
    });
  });

  describe('Attempt History Section', () => {
    it('renders empty state when student has no attempts', async () => {
      vi.spyOn(apiClient, 'listAttempts').mockResolvedValue({
        items: [],
        total: 0,
        limit: 10,
        offset: 0,
      });

      render(<AttemptHistory />);

      await waitFor(() => {
        expect(screen.getByTestId('history-empty')).toBeInTheDocument();
        expect(screen.getByText(/No Attempts Recorded Yet/i)).toBeInTheDocument();
      });
    });

    it('renders attempt records with status, outcome, and elapsed time', async () => {
      const pastAttempt: Attempt = {
        ...mockActiveAttempt,
        id: 'att_completed_002',
        status: 'completed',
        outcome: 'accepted',
        elapsedTimeSeconds: 450,
        confidenceRating: 5,
        failedSubmissions: 0,
        completedAt: new Date().toISOString(),
      };

      vi.spyOn(apiClient, 'listAttempts').mockResolvedValue({
        items: [pastAttempt],
        total: 1,
        limit: 10,
        offset: 0,
      });

      render(<AttemptHistory />);

      await waitFor(() => {
        expect(screen.getByTestId('attempt-row-att_completed_002')).toBeInTheDocument();
        expect(screen.getByText('Completed')).toBeInTheDocument();
        expect(screen.getByText('Accepted')).toBeInTheDocument();
        expect(screen.getByText('07:30')).toBeInTheDocument(); // 450s = 7m 30s
      });
    });

    it('handles API errors with a retry option and does not fall back to fake mock data', async () => {
      vi.spyOn(apiClient, 'listAttempts').mockRejectedValueOnce(
        new ApiError({
          type: 'urn:problem:forbidden',
          title: 'Forbidden',
          status: 403,
          detail: 'Access token expired or revoked',
        })
      );

      render(<AttemptHistory />);

      await waitFor(() => {
        expect(screen.getByTestId('history-error')).toBeInTheDocument();
        expect(screen.getByText('Access token expired or revoked')).toBeInTheDocument();
        // Verify no fake attempt rows exist
        expect(screen.queryByTestId(/^attempt-row-/)).not.toBeInTheDocument();
      });

      // Now click Retry with a successful response
      vi.spyOn(apiClient, 'listAttempts').mockResolvedValueOnce({
        items: [],
        total: 0,
        limit: 10,
        offset: 0,
      });

      fireEvent.click(screen.getByRole('button', { name: 'Retry' }));

      await waitFor(() => {
        expect(screen.getByTestId('history-empty')).toBeInTheDocument();
      });
    });
  });

  describe('Stale Active Attempt Session Recovery (Phase 12B)', () => {
    it('displays stale session recovery dialog when abandoning a missing server-side attempt returns 404', async () => {
      // Mock existing in-progress attempt returned on mount
      vi.spyOn(apiClient, 'listAttempts').mockImplementation(async (params) => {
        if (params?.status === 'in_progress') {
          return {
            items: [mockActiveAttempt],
            total: 1,
            limit: 1,
            offset: 0,
          };
        }
        return { items: [], total: 0, limit: 10, offset: 0 };
      });

      // Abandon rejects with 404 Not Found (server state was reset or deleted)
      const updateAttemptSpy = vi.spyOn(apiClient, 'updateAttempt').mockRejectedValueOnce(
        new ApiError({
          type: 'urn:problem:not-found',
          title: 'Not Found',
          status: 404,
          detail: 'Attempt att_active_001 was not found on server.',
        })
      );

      render(
        <MemoryRouter>
          <AppPlaceholder />
        </MemoryRouter>
      );

      await waitFor(() => {
        expect(screen.getByTestId('active-attempt-banner')).toBeInTheDocument();
      });

      // User attempts to abandon the stale session
      const abandonButton = screen.getByTestId('abandon-attempt-button');
      fireEvent.click(abandonButton);

      await waitFor(() => {
        expect(updateAttemptSpy).toHaveBeenCalledWith('att_active_001', expect.anything());
      });

      // Clear accessible explanation of stale session is presented
      await waitFor(() => {
        const dialog = screen.getByTestId('stale-attempt-recovery-dialog');
        expect(dialog).toBeInTheDocument();
        expect(dialog).toHaveAttribute('role', 'alertdialog');
        expect(within(dialog).getByText(/Active Attempt Not Found on Server/i)).toBeInTheDocument();
        expect(within(dialog).getByText(/HTTP 404/i)).toBeInTheDocument();
        expect(within(dialog).getByText(/att_active_001/)).toBeInTheDocument();
      });

      // Explicit recovery action controls are provided
      expect(screen.getByTestId('discard-stale-attempt-button')).toBeInTheDocument();
      expect(screen.getByTestId('cancel-stale-recovery-button')).toBeInTheDocument();

      // Local state is NOT silently discarded before user confirmation
      expect(screen.getByTestId('active-attempt-banner')).toBeInTheDocument();
    });

    it('clears stale local attempt and enables starting new problems only after user confirms recovery', async () => {
      let hasActiveOnServer = true;
      vi.spyOn(apiClient, 'listAttempts').mockImplementation(async (params) => {
        if (params?.status === 'in_progress' && hasActiveOnServer) {
          hasActiveOnServer = false;
          return {
            items: [mockActiveAttempt],
            total: 1,
            limit: 1,
            offset: 0,
          };
        }
        return { items: [], total: 0, limit: 10, offset: 0 };
      });

      vi.spyOn(apiClient, 'updateAttempt').mockRejectedValueOnce(
        new ApiError({
          status: 404,
          title: 'Not Found',
          detail: 'Attempt att_active_001 not found',
        })
      );

      const createAttemptSpy = vi.spyOn(apiClient, 'createAttempt').mockResolvedValue({
        ...mockActiveAttempt,
        id: 'att_fresh_002',
      });

      render(
        <MemoryRouter>
          <AppPlaceholder />
        </MemoryRouter>
      );

      await waitFor(() => {
        expect(screen.getByTestId('active-attempt-banner')).toBeInTheDocument();
      });

      fireEvent.click(screen.getByTestId('abandon-attempt-button'));

      await waitFor(() => {
        expect(screen.getByTestId('stale-attempt-recovery-dialog')).toBeInTheDocument();
      });

      // User confirms recovery action
      const discardBtn = screen.getByTestId('discard-stale-attempt-button');
      fireEvent.click(discardBtn);

      // Dialog and stale banner are cleared
      await waitFor(() => {
        expect(screen.queryByTestId('stale-attempt-recovery-dialog')).not.toBeInTheDocument();
        expect(screen.queryByTestId('active-attempt-banner')).not.toBeInTheDocument();
      });

      // Student is no longer trapped and can start a practice attempt on the catalog
      await waitFor(() => {
        expect(screen.getByTestId('start-attempt-prob_two_sum')).toBeInTheDocument();
      });

      fireEvent.click(screen.getByTestId('start-attempt-prob_two_sum'));

      await waitFor(() => {
        expect(createAttemptSpy).toHaveBeenCalledWith({ problemId: 'prob_two_sum' });
      });
    });

    it('preserves current local state when user cancels stale attempt recovery', async () => {
      vi.spyOn(apiClient, 'listAttempts').mockImplementation(async (params) => {
        if (params?.status === 'in_progress') {
          return {
            items: [mockActiveAttempt],
            total: 1,
            limit: 1,
            offset: 0,
          };
        }
        return { items: [], total: 0, limit: 10, offset: 0 };
      });

      vi.spyOn(apiClient, 'updateAttempt').mockRejectedValueOnce(
        new ApiError({
          status: 404,
          title: 'Not Found',
          detail: 'Attempt not found',
        })
      );

      render(
        <MemoryRouter>
          <AppPlaceholder />
        </MemoryRouter>
      );

      await waitFor(() => {
        expect(screen.getByTestId('active-attempt-banner')).toBeInTheDocument();
      });

      fireEvent.click(screen.getByTestId('abandon-attempt-button'));

      await waitFor(() => {
        expect(screen.getByTestId('stale-attempt-recovery-dialog')).toBeInTheDocument();
      });

      // User cancels recovery
      const cancelBtn = screen.getByTestId('cancel-stale-recovery-button');
      fireEvent.click(cancelBtn);

      // Dialog closes, but local active attempt session banner remains preserved
      await waitFor(() => {
        expect(screen.queryByTestId('stale-attempt-recovery-dialog')).not.toBeInTheDocument();
      });
      expect(screen.getByTestId('active-attempt-banner')).toBeInTheDocument();
    });

    it('triggers stale session recovery when reflection modal submission returns 404', async () => {
      vi.spyOn(apiClient, 'listAttempts').mockImplementation(async (params) => {
        if (params?.status === 'in_progress') {
          return {
            items: [mockActiveAttempt],
            total: 1,
            limit: 1,
            offset: 0,
          };
        }
        return { items: [], total: 0, limit: 10, offset: 0 };
      });

      vi.spyOn(apiClient, 'updateAttempt').mockRejectedValueOnce(
        new ApiError({
          status: 404,
          title: 'Not Found',
          detail: 'Attempt missing from database',
        })
      );

      render(
        <MemoryRouter>
          <AppPlaceholder />
        </MemoryRouter>
      );

      await waitFor(() => {
        expect(screen.getByTestId('active-attempt-banner')).toBeInTheDocument();
      });

      // Click Finish & Reflect to open modal
      fireEvent.click(screen.getByTestId('finish-attempt-button'));

      await waitFor(() => {
        expect(screen.getByRole('dialog')).toBeInTheDocument();
      });

      // Submit reflection
      fireEvent.click(screen.getByTestId('submit-reflection-button'));

      // Reflection modal closes and stale recovery dialog opens
      await waitFor(() => {
        expect(screen.getByTestId('stale-attempt-recovery-dialog')).toBeInTheDocument();
      });
    });

    it('does not trigger stale session recovery on network errors or server 500 errors', async () => {
      vi.spyOn(apiClient, 'listAttempts').mockImplementation(async (params) => {
        if (params?.status === 'in_progress') {
          return {
            items: [mockActiveAttempt],
            total: 1,
            limit: 1,
            offset: 0,
          };
        }
        return { items: [], total: 0, limit: 10, offset: 0 };
      });

      // Server error 500 (transient database or internal server failure)
      vi.spyOn(apiClient, 'updateAttempt').mockRejectedValueOnce(
        new ApiError({
          status: 500,
          title: 'Internal Server Error',
          detail: 'Database connection failed temporarily',
        })
      );

      render(
        <MemoryRouter>
          <AppPlaceholder />
        </MemoryRouter>
      );

      await waitFor(() => {
        expect(screen.getByTestId('active-attempt-banner')).toBeInTheDocument();
      });

      fireEvent.click(screen.getByTestId('abandon-attempt-button'));

      // Stale attempt recovery dialog MUST NOT be shown
      await waitFor(() => {
        expect(screen.queryByTestId('stale-attempt-recovery-dialog')).not.toBeInTheDocument();
      });

      // Standard session notice alert is displayed instead
      expect(screen.getByText('Database connection failed temporarily')).toBeInTheDocument();
      // Active banner remains intact
      expect(screen.getByTestId('active-attempt-banner')).toBeInTheDocument();
    });
  });

  describe('Attempt History Completeness (Phase 13B)', () => {
    it('displays active time, perceived difficulty, and notes when present', async () => {
      const fullAttempt: Attempt = {
        ...mockActiveAttempt,
        id: 'att_full_001',
        status: 'completed',
        outcome: 'accepted',
        elapsedTimeSeconds: 500,
        activeTimeSeconds: 420,
        perceivedDifficultyRating: 4,
        confidenceRating: 5,
        studentNotes: 'Identified the two-pointer invariant and verified array boundaries.',
        completedAt: new Date().toISOString(),
      };

      vi.spyOn(apiClient, 'listAttempts').mockResolvedValue({
        items: [fullAttempt],
        total: 1,
        limit: 10,
        offset: 0,
      });

      render(<AttemptHistory />);

      await waitFor(() => {
        expect(screen.getByTestId('attempt-row-att_full_001')).toBeInTheDocument();
      });

      // Active time badge: 420s = 07:00
      const activeBadge = screen.getByTestId('attempt-active-time-att_full_001');
      expect(activeBadge).toBeInTheDocument();
      expect(activeBadge).toHaveTextContent('Active: 07:00');

      // Perceived difficulty rating badge
      const diffBadge = screen.getByTestId('attempt-difficulty-rating-att_full_001');
      expect(diffBadge).toBeInTheDocument();
      expect(diffBadge).toHaveTextContent('Diff: 4/5');

      // Student notes content
      const notesSection = screen.getByTestId('attempt-notes-section-att_full_001');
      expect(notesSection).toBeInTheDocument();
      expect(screen.getByTestId('attempt-notes-content-att_full_001')).toHaveTextContent(
        'Identified the two-pointer invariant and verified array boundaries.'
      );
    });

    it('gracefully hides optional fields when null or undefined', async () => {
      const sparseAttempt: Attempt = {
        ...mockActiveAttempt,
        id: 'att_sparse_002',
        status: 'completed',
        outcome: 'accepted',
        elapsedTimeSeconds: 300,
        activeTimeSeconds: null,
        perceivedDifficultyRating: null,
        studentNotes: null,
        completedAt: new Date().toISOString(),
      };

      vi.spyOn(apiClient, 'listAttempts').mockResolvedValue({
        items: [sparseAttempt],
        total: 1,
        limit: 10,
        offset: 0,
      });

      render(<AttemptHistory />);

      await waitFor(() => {
        expect(screen.getByTestId('attempt-row-att_sparse_002')).toBeInTheDocument();
      });

      // Active time, difficulty, and notes sections must NOT be rendered
      expect(screen.queryByTestId('attempt-active-time-att_sparse_002')).not.toBeInTheDocument();
      expect(screen.queryByTestId('attempt-difficulty-rating-att_sparse_002')).not.toBeInTheDocument();
      expect(screen.queryByTestId('attempt-notes-section-att_sparse_002')).not.toBeInTheDocument();
    });

    it('handles accessible expand and collapse controls for long notes (>120 chars)', async () => {
      const longText =
        'This is a comprehensive reflection explaining that I initially considered a nested loop brute force approach with O(n^2) complexity, but later recognized that sorting or using a hash table enables linear time indexing.';
      const longNoteAttempt: Attempt = {
        ...mockActiveAttempt,
        id: 'att_long_003',
        status: 'completed',
        outcome: 'accepted',
        elapsedTimeSeconds: 600,
        studentNotes: longText,
        completedAt: new Date().toISOString(),
      };

      vi.spyOn(apiClient, 'listAttempts').mockResolvedValue({
        items: [longNoteAttempt],
        total: 1,
        limit: 10,
        offset: 0,
      });

      render(<AttemptHistory />);

      await waitFor(() => {
        expect(screen.getByTestId('attempt-row-att_long_003')).toBeInTheDocument();
      });

      const toggleButton = screen.getByTestId('attempt-notes-toggle-att_long_003');
      expect(toggleButton).toBeInTheDocument();
      expect(toggleButton).toHaveAttribute('aria-expanded', 'false');
      expect(toggleButton).toHaveTextContent('Show more');

      // Initially truncated with ellipsis
      const notesContent = screen.getByTestId('attempt-notes-content-att_long_003');
      expect(notesContent.textContent).toContain('...');
      expect(notesContent.textContent?.length).toBeLessThan(longText.length);

      // Click expand
      fireEvent.click(toggleButton);
      expect(toggleButton).toHaveAttribute('aria-expanded', 'true');
      expect(toggleButton).toHaveTextContent('Show less');
      expect(notesContent.textContent).toBe(longText);

      // Click collapse
      fireEvent.click(toggleButton);
      expect(toggleButton).toHaveAttribute('aria-expanded', 'false');
      expect(toggleButton).toHaveTextContent('Show more');
      expect(notesContent.textContent).toContain('...');
    });

    it('renders student notes safely as plain text without HTML execution', async () => {
      const unsafeNote = '<img src=x onerror="alert(1)" /><b>Bold Attempt Note</b>';
      const xssAttempt: Attempt = {
        ...mockActiveAttempt,
        id: 'att_xss_004',
        status: 'completed',
        outcome: 'accepted',
        elapsedTimeSeconds: 400,
        studentNotes: unsafeNote,
        completedAt: new Date().toISOString(),
      };

      vi.spyOn(apiClient, 'listAttempts').mockResolvedValue({
        items: [xssAttempt],
        total: 1,
        limit: 10,
        offset: 0,
      });

      const { container } = render(<AttemptHistory />);

      await waitFor(() => {
        expect(screen.getByTestId('attempt-row-att_xss_004')).toBeInTheDocument();
      });

      // No HTML tags should be rendered as DOM elements
      expect(container.querySelector('img')).toBeNull();
      expect(container.querySelector('b')).toBeNull();

      // Text is rendered literally as plain text
      const notesContent = screen.getByTestId('attempt-notes-content-att_xss_004');
      expect(notesContent.textContent).toBe(unsafeNote);
    });
  });

  describe('Thought Trace — Phase 20: Post-Attempt Pedagogical Debrief Integration', () => {
    it('opens debrief modal only after attempt persistence succeeds, and dismisses cleanly', async () => {
      const updateAttemptSpy = vi.spyOn(apiClient, 'updateAttempt').mockResolvedValue({
        ...mockActiveAttempt,
        status: 'completed',
        outcome: 'accepted',
        completedAt: new Date().toISOString(),
      });
      const createAttemptSpy = vi.spyOn(apiClient, 'createAttempt');

      // Mount AppPlaceholder with an active in-progress attempt
      vi.spyOn(apiClient, 'listAttempts').mockImplementation(async (params) => {
        if (params?.status === 'in_progress') {
          return {
            items: [mockActiveAttempt],
            total: 1,
            limit: 1,
            offset: 0,
          };
        }
        return { items: [], total: 0, limit: 10, offset: 0 };
      });
      vi.spyOn(apiClient, 'getProblem').mockResolvedValue(mockProblem);

      render(
        <MemoryRouter>
          <AppPlaceholder />
        </MemoryRouter>
      );

      // Verify active banner is mounted
      await waitFor(() => {
        expect(screen.getByTestId('active-attempt-banner')).toBeInTheDocument();
      });

      // Click "Finish & Reflect" to open reflection modal
      fireEvent.click(screen.getByTestId('finish-attempt-button'));

      await waitFor(() => {
        expect(screen.getByTestId('attempt-reflection-modal')).toBeInTheDocument();
      });

      // Submit reflection
      fireEvent.click(screen.getByTestId('submit-reflection-button'));

      // 1. Verify updateAttempt was called with completed status and outcome
      await waitFor(() => {
        expect(updateAttemptSpy).toHaveBeenCalledWith(
          'att_active_001',
          expect.objectContaining({
            status: 'completed',
            outcome: 'accepted',
          })
        );
      });

      // 2. Reflection modal closes and debrief modal appears
      await waitFor(() => {
        expect(screen.queryByTestId('attempt-reflection-modal')).not.toBeInTheDocument();
        expect(screen.getByTestId('post-attempt-debrief-modal')).toBeInTheDocument();
      });

      // 3. Verify debrief content for Two Sum
      expect(
        screen.getByText(/Compare your implementation against the canonical benchmark/i)
      ).toBeInTheDocument();
      expect(
        screen.getByText(/One-Pass Hash Map Complement Lookup/i)
      ).toBeInTheDocument();
      expect(screen.getByTestId('debrief-pseudocode-block')).toBeInTheDocument();

      // 4. Dismiss via Return to Workspace button
      const returnBtn = screen.getByTestId('debrief-return-workspace-button');
      fireEvent.click(returnBtn);

      await waitFor(() => {
        expect(screen.queryByTestId('post-attempt-debrief-modal')).not.toBeInTheDocument();
      });

      // 5. Verify NO duplicate updateAttempt or createAttempt was invoked on dismissal
      expect(updateAttemptSpy).toHaveBeenCalledTimes(1);
      expect(createAttemptSpy).not.toHaveBeenCalled();
    });

    it('does NOT open debrief modal if attempt persistence fails', async () => {
      vi.spyOn(apiClient, 'updateAttempt').mockRejectedValueOnce(
        new ApiError({
          type: 'urn:problem:internal-server-error',
          title: 'Internal Server Error',
          status: 500,
          detail: 'Database write failed during attempt completion',
        })
      );

      vi.spyOn(apiClient, 'listAttempts').mockImplementation(async (params) => {
        if (params?.status === 'in_progress') {
          return {
            items: [mockActiveAttempt],
            total: 1,
            limit: 1,
            offset: 0,
          };
        }
        return { items: [], total: 0, limit: 10, offset: 0 };
      });
      vi.spyOn(apiClient, 'getProblem').mockResolvedValue(mockProblem);

      render(
        <MemoryRouter>
          <AppPlaceholder />
        </MemoryRouter>
      );

      await waitFor(() => {
        expect(screen.getByTestId('active-attempt-banner')).toBeInTheDocument();
      });

      fireEvent.click(screen.getByTestId('finish-attempt-button'));

      await waitFor(() => {
        expect(screen.getByTestId('attempt-reflection-modal')).toBeInTheDocument();
      });

      fireEvent.click(screen.getByTestId('submit-reflection-button'));

      // Error message should appear in reflection modal or session notice
      await waitFor(() => {
        expect(
          screen.getByText(/Database write failed during attempt completion/i)
        ).toBeInTheDocument();
      });

      // Debrief modal must NEVER be displayed when persistence fails!
      expect(screen.queryByTestId('post-attempt-debrief-modal')).not.toBeInTheDocument();
    });

    it('supports dismissing debrief via Escape key', async () => {
      vi.spyOn(apiClient, 'updateAttempt').mockResolvedValue({
        ...mockActiveAttempt,
        status: 'completed',
        outcome: 'accepted',
        completedAt: new Date().toISOString(),
      });

      vi.spyOn(apiClient, 'listAttempts').mockImplementation(async (params) => {
        if (params?.status === 'in_progress') {
          return {
            items: [mockActiveAttempt],
            total: 1,
            limit: 1,
            offset: 0,
          };
        }
        return { items: [], total: 0, limit: 10, offset: 0 };
      });
      vi.spyOn(apiClient, 'getProblem').mockResolvedValue(mockProblem);

      render(
        <MemoryRouter>
          <AppPlaceholder />
        </MemoryRouter>
      );

      await waitFor(() => {
        expect(screen.getByTestId('active-attempt-banner')).toBeInTheDocument();
      });

      fireEvent.click(screen.getByTestId('finish-attempt-button'));

      await waitFor(() => {
        expect(screen.getByTestId('attempt-reflection-modal')).toBeInTheDocument();
      });

      fireEvent.click(screen.getByTestId('submit-reflection-button'));

      await waitFor(() => {
        expect(screen.getByTestId('post-attempt-debrief-modal')).toBeInTheDocument();
      });

      // Press Escape
      fireEvent.keyDown(window, { key: 'Escape' });

      await waitFor(() => {
        expect(screen.queryByTestId('post-attempt-debrief-modal')).not.toBeInTheDocument();
      });
    });

    it('displays outcome-aware framing when outcome is wrong_answer', async () => {
      vi.spyOn(apiClient, 'updateAttempt').mockResolvedValue({
        ...mockActiveAttempt,
        status: 'completed',
        outcome: 'wrong_answer',
        completedAt: new Date().toISOString(),
      });

      vi.spyOn(apiClient, 'listAttempts').mockImplementation(async (params) => {
        if (params?.status === 'in_progress') {
          return {
            items: [mockActiveAttempt],
            total: 1,
            limit: 1,
            offset: 0,
          };
        }
        return { items: [], total: 0, limit: 10, offset: 0 };
      });
      vi.spyOn(apiClient, 'getProblem').mockResolvedValue(mockProblem);

      render(
        <MemoryRouter>
          <AppPlaceholder />
        </MemoryRouter>
      );

      await waitFor(() => {
        expect(screen.getByTestId('active-attempt-banner')).toBeInTheDocument();
      });

      fireEvent.click(screen.getByTestId('finish-attempt-button'));

      await waitFor(() => {
        expect(screen.getByTestId('attempt-reflection-modal')).toBeInTheDocument();
      });

      // Select wrong_answer
      const wrongAnswerRadio = screen.getByDisplayValue('wrong_answer');
      fireEvent.click(wrongAnswerRadio);

      fireEvent.click(screen.getByTestId('submit-reflection-button'));

      await waitFor(() => {
        expect(screen.getByTestId('post-attempt-debrief-modal')).toBeInTheDocument();
      });

      // Verify wrong_answer framing is displayed
      const framingCard = screen.getByTestId('outcome-framing-card');
      expect(framingCard).toHaveTextContent(/Wrong Answer/i);
      expect(framingCard).toHaveTextContent(/Review core pattern invariants and edge cases/i);
    });
  });
});

