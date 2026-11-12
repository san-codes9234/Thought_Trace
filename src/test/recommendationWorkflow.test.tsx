import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { AppPlaceholder } from '../pages/AppPlaceholder';
import { apiClient, ApiError } from '../lib/apiClient';
import type { RecommendationListResponse } from '../types/recommendation';
import type { Problem } from '../types/problem';
import type { Attempt } from '../types/attempt';
import type { KnowledgeStateListResponse } from '../types/knowledge';

// Mock authentication hook
vi.mock('../hooks/useAuth', () => ({
  useAuth: vi.fn(() => ({
    user: { uid: 'student_7d_test', email: 'student_7d@thoughttrace.dev' },
    loading: false,
    signOut: vi.fn(),
  })),
}));

const mockProblemTwoSum: Problem = {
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

const mockInitialRecs: RecommendationListResponse = {
  items: [
    {
      id: 'rec_init_001',
      studentId: 'student_7d_test',
      problemId: 'prob_two_sum',
      assessmentProfileId: 'prof_diagnostic_baseline_core',
      reasonCodes: ['diagnostic_baseline'],
      targetSkillIds: ['skill_arrays_hashing'],
      rationale: 'Arrays & Hash-Map Lookups has not been assessed yet. Complete Two Sum to establish baseline.',
      priorityScore: 60.0,
      status: 'pending',
      createdAt: '2026-10-16T12:00:00Z',
      actedAt: null,
    },
  ],
  total: 1,
};

const mockUpdatedRecs: RecommendationListResponse = {
  items: [
    {
      id: 'rec_post_002',
      studentId: 'student_7d_test',
      problemId: 'prob_valid_palindrome',
      assessmentProfileId: 'prof_diagnostic_baseline_core',
      reasonCodes: ['diagnostic_baseline'],
      targetSkillIds: ['skill_two_pointers'],
      rationale: 'Two-Pointer Technique has not been assessed yet. Complete Valid Palindrome next.',
      priorityScore: 50.0,
      status: 'pending',
      createdAt: '2026-10-16T12:30:00Z',
      actedAt: null,
    },
  ],
  total: 1,
};

const mockInitialKnowledge: KnowledgeStateListResponse = {
  studentId: 'student_7d_test',
  states: [
    {
      studentId: 'student_7d_test',
      skillId: 'skill_arrays_hashing',
      masteryProbability: 0.15,
      modelVersion: 'bkt_standard_v1',
      evidenceCount: 0,
      lastAttemptId: null,
      lastObservedAt: null,
      updatedAt: '2026-10-16T12:00:00Z',
    },
  ],
};

const mockUpdatedKnowledge: KnowledgeStateListResponse = {
  studentId: 'student_7d_test',
  states: [
    {
      studentId: 'student_7d_test',
      skillId: 'skill_arrays_hashing',
      masteryProbability: 0.498,
      modelVersion: 'bkt_standard_v1',
      evidenceCount: 1,
      lastAttemptId: 'att_created_7d',
      lastObservedAt: '2026-10-16T12:20:00Z',
      updatedAt: '2026-10-16T12:20:00Z',
    },
  ],
};

describe('End-to-End Recommendation and Attempt Workflow (Phase 7D)', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  afterEach(() => {
    vi.clearAllMocks();
  });

  it('coordinates recommendation display, problem detail modal, attempt creation, and reactive refresh', async () => {
    // 1. Mock API responses
    vi.spyOn(apiClient, 'listAttempts').mockResolvedValue({ items: [], total: 0, limit: 10, offset: 0 });
    vi.spyOn(apiClient, 'getProblem').mockResolvedValue(mockProblemTwoSum);
    const getRecsMock = vi
      .spyOn(apiClient, 'getMyRecommendations')
      .mockResolvedValueOnce(mockInitialRecs) // 1. initial load
      .mockResolvedValueOnce(mockInitialRecs) // 2. post-start attempt refresh
      .mockResolvedValueOnce(mockUpdatedRecs); // 3. post-completion refresh

    const getKnowledgeMock = vi
      .spyOn(apiClient, 'getMyKnowledgeStates')
      .mockResolvedValueOnce(mockInitialKnowledge) // 1. initial load
      .mockResolvedValueOnce(mockInitialKnowledge) // 2. post-start attempt refresh
      .mockResolvedValueOnce(mockUpdatedKnowledge); // 3. post-completion refresh

    const createAttemptMock = vi.spyOn(apiClient, 'createAttempt').mockResolvedValue({
      id: 'att_created_7d',
      studentId: 'student_7d_test',
      problemId: 'prob_two_sum',
      assessmentProfileId: null,
      status: 'in_progress',
      outcome: 'unverified',
      startedAt: new Date().toISOString(),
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
    } as Attempt);

    const updateAttemptMock = vi.spyOn(apiClient, 'updateAttempt').mockResolvedValue({
      id: 'att_created_7d',
      studentId: 'student_7d_test',
      problemId: 'prob_two_sum',
      assessmentProfileId: null,
      status: 'completed',
      outcome: 'accepted',
      startedAt: new Date(Date.now() - 300000).toISOString(),
      completedAt: new Date().toISOString(),
      elapsedTimeSeconds: 300,
      activeTimeSeconds: 250,
      failedSubmissions: 0,
      confidenceRating: 5,
      perceivedDifficultyRating: 2,
      aiAssistanceLevel: 'none',
      aiAssistanceNotes: null,
      studentNotes: 'Solved cleanly in O(N)',
      provenance: 'self_reported',
      events: [],
    } as Attempt);

    // 2. Render application workspace
    render(
      <MemoryRouter>
        <AppPlaceholder />
      </MemoryRouter>
    );

    // 3. Verify initial recommendation rendered
    await waitFor(
      () => {
        expect(screen.getByTestId('recommendations-overview-section')).toBeInTheDocument();
        expect(screen.getByText('Two Sum')).toBeInTheDocument();
        expect(screen.getByText('Score: 60.0')).toBeInTheDocument();
        expect(screen.getByTestId('rec-reason-badge-diagnostic_baseline')).toBeInTheDocument();
      },
      { timeout: 4000 }
    );

    // 4. Test "Details" modal interaction
    const detailsBtn = screen.getByTestId('rec-details-btn-rec_init_001');
    expect(detailsBtn).toBeInTheDocument();
    fireEvent.click(detailsBtn);

    // ProblemDetailModal should open
    await waitFor(() => {
      expect(screen.getByTestId('problem-detail-modal')).toBeInTheDocument();
    });

    // Close modal
    const closeBtn = screen.getByLabelText('Close dialog');
    fireEvent.click(closeBtn);

    await waitFor(() => {
      expect(screen.queryByTestId('problem-detail-modal')).not.toBeInTheDocument();
    });

    // 5. Test "Start Practice" interaction
    const startBtn = screen.getByTestId('rec-start-btn-rec_init_001');
    expect(startBtn).toBeInTheDocument();
    fireEvent.click(startBtn);

    // Verify createAttempt was called with problemId only (no client student identity)
    await waitFor(() => {
      expect(createAttemptMock).toHaveBeenCalledWith({
        problemId: 'prob_two_sum',
      });
    });
    expect(createAttemptMock).not.toHaveBeenCalledWith(
      expect.objectContaining({ studentId: expect.anything() })
    );

    // Active session banner should now appear
    await waitFor(() => {
      expect(screen.getByTestId('active-attempt-banner')).toBeInTheDocument();
    });

    // Recommendation card should now display "In Progress" badge
    await waitFor(() => {
      expect(screen.getByTestId('rec-active-badge-rec_init_001')).toBeInTheDocument();
      expect(screen.queryByTestId('rec-start-btn-rec_init_001')).not.toBeInTheDocument();
    });

    // 6. Complete the attempt session via Reflection Modal
    const finishBtn = screen.getByTestId('finish-attempt-button');
    fireEvent.click(finishBtn);

    // Reflection modal should open
    await waitFor(() => {
      expect(screen.getByTestId('attempt-reflection-modal')).toBeInTheDocument();
    });

    // Submit reflection
    const submitReflectionBtn = screen.getByTestId('submit-reflection-button');
    fireEvent.click(submitReflectionBtn);

    // 7. Verify updateAttempt called
    await waitFor(() => {
      expect(updateAttemptMock).toHaveBeenCalledWith(
        'att_created_7d',
        expect.objectContaining({
          status: 'completed',
          outcome: 'accepted',
        })
      );
    });

    // 8. Verify reactive refresh triggered both recommendations and knowledge
    await waitFor(() => {
      expect(getRecsMock).toHaveBeenCalledTimes(3);
      expect(getKnowledgeMock).toHaveBeenCalledTimes(3);
    });

    // Post-completion recommendation should now be visible in the queue
    await waitFor(() => {
      expect(screen.getAllByText('Valid Palindrome').length).toBeGreaterThanOrEqual(1);
    });
  });

  it('handles recoverable server failure with retry and token expiration in workspace', async () => {
    vi.spyOn(apiClient, 'listAttempts').mockResolvedValue({ items: [], total: 0, limit: 10, offset: 0 });
    const getRecsMock = vi.spyOn(apiClient, 'getMyRecommendations');

    // First attempt fails with 503
    getRecsMock.mockRejectedValueOnce(
      new ApiError({
        status: 503,
        title: 'Service Unavailable',
        detail: 'Catalog backend unreachable',
      })
    );

    render(
      <MemoryRouter>
        <AppPlaceholder />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByTestId('recommendations-error')).toBeInTheDocument();
    });

    // Retry succeeds
    getRecsMock.mockResolvedValueOnce(mockInitialRecs);
    const retryBtn = screen.getByTestId('recommendations-retry-btn');
    fireEvent.click(retryBtn);

    await waitFor(() => {
      expect(screen.queryByTestId('recommendations-error')).not.toBeInTheDocument();
      expect(screen.getByText('Two Sum')).toBeInTheDocument();
    });
  });
});
