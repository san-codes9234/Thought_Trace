import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { RecommendationsOverview } from '../components/RecommendationsOverview';
import { apiClient, ApiError } from '../lib/apiClient';
import type { RecommendationListResponse } from '../types/recommendation';
import type { Problem } from '../types/problem';

const mockRecommendationsResponse: RecommendationListResponse = {
  items: [
    {
      id: 'rec_001',
      studentId: 'usr_student_alpha',
      problemId: 'prob_two_sum',
      assessmentProfileId: 'profile_default',
      reasonCodes: ['diagnostic_baseline'],
      targetSkillIds: ['skill_arrays_hashing'],
      rationale: 'Establish an empirical baseline for Arrays & Hash-Map Lookups.',
      priorityScore: 92.5,
      status: 'pending',
      createdAt: '2026-10-16T12:00:00Z',
      actedAt: null,
    },
    {
      id: 'rec_002',
      studentId: 'usr_student_alpha',
      problemId: 'prob_valid_palindrome',
      assessmentProfileId: 'profile_default',
      reasonCodes: ['prerequisite_reinforcement'],
      targetSkillIds: ['skill_two_pointers'],
      rationale: 'Reinforce Two-Pointer Technique before advancing to complex pointer traversal.',
      priorityScore: 78.0,
      status: 'pending',
      createdAt: '2026-10-16T12:05:00Z',
      actedAt: null,
    },
    {
      id: 'rec_003',
      studentId: 'usr_student_alpha',
      problemId: 'prob_unknown_999',
      assessmentProfileId: 'profile_default',
      reasonCodes: ['knowledge_gap_detected'],
      targetSkillIds: ['skill_sliding_window'],
      rationale: 'Target identified gap in sliding window concepts.',
      priorityScore: 65.0,
      status: 'pending',
      createdAt: '2026-10-16T12:10:00Z',
      actedAt: null,
    },
  ],
  total: 3,
};

describe('RecommendationsOverview Component (Phase 7C)', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  afterEach(() => {
    vi.clearAllMocks();
  });

  it('renders loading skeleton state initially while fetching', async () => {
    vi.spyOn(apiClient, 'getMyRecommendations').mockImplementation(
      () => new Promise(() => {}) // pending promise
    );

    render(<RecommendationsOverview />);

    expect(screen.getByTestId('recommendations-loading')).toBeInTheDocument();
    expect(screen.getByLabelText('Loading recommendations')).toBeInTheDocument();
  });

  it('renders recommendations list ordered by priority score with problem details and badges', async () => {
    vi.spyOn(apiClient, 'getMyRecommendations').mockResolvedValue(mockRecommendationsResponse);

    render(<RecommendationsOverview />);

    await waitFor(() => {
      expect(screen.queryByTestId('recommendations-loading')).not.toBeInTheDocument();
    });

    // Check main section header
    expect(screen.getByText('Recommended Practice')).toBeInTheDocument();
    expect(screen.getByText('3 curated problems')).toBeInTheDocument();

    // Verify ranks and priority scores
    expect(screen.getByTestId('rec-rank-rec_001')).toHaveTextContent('#1');
    expect(screen.getByText('Score: 92.5')).toBeInTheDocument();

    expect(screen.getByTestId('rec-rank-rec_002')).toHaveTextContent('#2');
    expect(screen.getByText('Score: 78.0')).toBeInTheDocument();

    // Verify resolved catalog problem titles
    expect(screen.getByText('Two Sum')).toBeInTheDocument();
    expect(screen.getByText('Valid Palindrome')).toBeInTheDocument();

    // Verify reason code badges
    expect(screen.getByText('Diagnostic Baseline')).toBeInTheDocument();
    expect(screen.getByText('Prerequisite Scaffolding')).toBeInTheDocument();
    expect(screen.getByText('Knowledge Gap')).toBeInTheDocument();

    // Verify rationale text
    expect(
      screen.getByText('Establish an empirical baseline for Arrays & Hash-Map Lookups.')
    ).toBeInTheDocument();
    expect(
      screen.getByText('Reinforce Two-Pointer Technique before advancing to complex pointer traversal.')
    ).toBeInTheDocument();

    // Verify target skills
    expect(screen.getByTestId('rec-target-skill-skill_arrays_hashing')).toBeInTheDocument();
    expect(screen.getByTestId('rec-target-skill-skill_two_pointers')).toBeInTheDocument();
  });

  it('renders safe fallback when a recommended problem ID is not in catalog', async () => {
    vi.spyOn(apiClient, 'getMyRecommendations').mockResolvedValue(mockRecommendationsResponse);
    vi.spyOn(apiClient, 'getProblem').mockRejectedValue(
      new ApiError({ status: 404, title: 'Not Found', detail: 'Problem prob_unknown_999 not found.' })
    );

    render(<RecommendationsOverview />);

    await waitFor(() => {
      expect(screen.queryByTestId('recommendations-loading')).not.toBeInTheDocument();
    });

    // prob_unknown_999 should render fallback container without fabricating titles or external links
    const fallback = screen.getByTestId('rec-fallback-rec_003');
    expect(fallback).toBeInTheDocument();
    expect(fallback).toHaveTextContent('Problem ID: prob_unknown_999');
    expect(fallback).toHaveTextContent('Problem metadata currently unavailable in local catalog.');

    // Ensure no broken external link or start button was rendered for the missing problem
    expect(screen.queryByTestId('rec-start-btn-rec_003')).not.toBeInTheDocument();
  });

  it('renders empty queue state when the API returns no recommendations', async () => {
    vi.spyOn(apiClient, 'getMyRecommendations').mockResolvedValue({
      items: [],
      total: 0,
    });

    render(<RecommendationsOverview />);

    await waitFor(() => {
      expect(screen.queryByTestId('recommendations-loading')).not.toBeInTheDocument();
    });

    expect(screen.getByTestId('recommendations-empty')).toBeInTheDocument();
    expect(screen.getByText('No Recommendations Pending')).toBeInTheDocument();
    expect(
      screen.getByText(/You have no pending problem recommendations right now/i)
    ).toBeInTheDocument();
  });

  it('renders authentication-expired state on 401 ApiError', async () => {
    vi.spyOn(apiClient, 'getMyRecommendations').mockRejectedValue(
      new ApiError({
        status: 401,
        title: 'Unauthorized',
        detail: 'Session expired.',
      })
    );

    render(<RecommendationsOverview />);

    await waitFor(() => {
      expect(screen.queryByTestId('recommendations-loading')).not.toBeInTheDocument();
    });

    expect(screen.getByTestId('recommendations-auth-expired')).toBeInTheDocument();
    expect(screen.getByText('Authentication Required')).toBeInTheDocument();
    expect(
      screen.getByText(/Your session has expired or authentication credentials are missing/i)
    ).toBeInTheDocument();
  });

  it('renders error state and retries successfully when retry button is clicked', async () => {
    const getRecsMock = vi.spyOn(apiClient, 'getMyRecommendations');
    getRecsMock.mockRejectedValueOnce(
      new ApiError({
        status: 503,
        title: 'Service Unavailable',
        detail: 'Recommendation database temporarily unreachable.',
      })
    );

    render(<RecommendationsOverview />);

    await waitFor(() => {
      expect(screen.getByTestId('recommendations-error')).toBeInTheDocument();
    });

    expect(screen.getByText('Unable to Load Recommendations')).toBeInTheDocument();
    expect(screen.getByText('Recommendation database temporarily unreachable.')).toBeInTheDocument();

    // Now mock success for retry
    getRecsMock.mockResolvedValueOnce(mockRecommendationsResponse);

    const retryBtn = screen.getByTestId('recommendations-retry-btn');
    fireEvent.click(retryBtn);

    await waitFor(() => {
      expect(screen.queryByTestId('recommendations-error')).not.toBeInTheDocument();
      expect(screen.getByText('Two Sum')).toBeInTheDocument();
    });
  });

  it('triggers onStartAttempt callback when "Start Practice" button is clicked', async () => {
    vi.spyOn(apiClient, 'getMyRecommendations').mockResolvedValue(mockRecommendationsResponse);
    const onStartAttempt = vi.fn();

    render(<RecommendationsOverview onStartAttempt={onStartAttempt} />);

    await waitFor(() => {
      expect(screen.getByTestId('rec-start-btn-rec_001')).toBeInTheDocument();
    });

    const startBtn = screen.getByTestId('rec-start-btn-rec_001');
    fireEvent.click(startBtn);

    expect(onStartAttempt).toHaveBeenCalledTimes(1);
    const passedProblem = onStartAttempt.mock.calls[0][0] as Problem;
    expect(passedProblem.id).toBe('prob_two_sum');
  });

  it('triggers onSelectProblem callback when "Details" button is clicked', async () => {
    vi.spyOn(apiClient, 'getMyRecommendations').mockResolvedValue(mockRecommendationsResponse);
    const onSelectProblem = vi.fn();

    render(<RecommendationsOverview onSelectProblem={onSelectProblem} />);

    await waitFor(() => {
      expect(screen.getByTestId('rec-details-btn-rec_001')).toBeInTheDocument();
    });

    const detailsBtn = screen.getByTestId('rec-details-btn-rec_001');
    fireEvent.click(detailsBtn);

    expect(onSelectProblem).toHaveBeenCalledTimes(1);
    const selectedProblem = onSelectProblem.mock.calls[0][0] as Problem;
    expect(selectedProblem.id).toBe('prob_two_sum');
  });

  it('displays "In Progress" badge when problem is currently the active attempt', async () => {
    vi.spyOn(apiClient, 'getMyRecommendations').mockResolvedValue(mockRecommendationsResponse);

    render(
      <RecommendationsOverview
        activeProblemId="prob_two_sum"
        onStartAttempt={vi.fn()}
      />
    );

    await waitFor(() => {
      expect(screen.getByTestId('rec-active-badge-rec_001')).toBeInTheDocument();
    });

    expect(screen.getByTestId('rec-active-badge-rec_001')).toHaveTextContent('In Progress');
    // Start Practice button should not be rendered for active attempt
    expect(screen.queryByTestId('rec-start-btn-rec_001')).not.toBeInTheDocument();
  });

  it('re-fetches recommendations when refreshTrigger changes', async () => {
    const getRecsMock = vi.spyOn(apiClient, 'getMyRecommendations').mockResolvedValue(mockRecommendationsResponse);
    vi.spyOn(apiClient, 'getProblem').mockRejectedValue(
      new ApiError({ status: 404, title: 'Not Found', detail: 'Problem prob_unknown_999 not found.' })
    );

    const { rerender } = render(<RecommendationsOverview refreshTrigger={0} />);

    await waitFor(() => {
      expect(getRecsMock).toHaveBeenCalledTimes(1);
    });

    // Re-render with new refreshTrigger
    rerender(<RecommendationsOverview refreshTrigger={1} />);

    await waitFor(() => {
      expect(getRecsMock).toHaveBeenCalledTimes(2);
    });
  });

  it('includes external link to platform solve page with safe rel attributes', async () => {
    vi.spyOn(apiClient, 'getMyRecommendations').mockResolvedValue(mockRecommendationsResponse);

    render(<RecommendationsOverview />);

    await waitFor(() => {
      expect(screen.getByTestId('rec-ext-link-rec_001')).toBeInTheDocument();
    });

    const extLink = screen.getByTestId('rec-ext-link-rec_001');
    expect(extLink).toHaveAttribute('href', 'https://leetcode.com/problems/two-sum/');
    expect(extLink).toHaveAttribute('target', '_blank');
    expect(extLink).toHaveAttribute('rel', 'noopener noreferrer');
  });
});
