import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { KnowledgeOverview } from '../components/KnowledgeOverview';
import { apiClient, ApiError } from '../lib/apiClient';
import type { KnowledgeStateListResponse } from '../types/knowledge';

const mockKnowledgeResponse: KnowledgeStateListResponse = {
  studentId: 'usr_student_alpha',
  states: [
    {
      studentId: 'usr_student_alpha',
      skillId: 'skill_arrays_hashing',
      masteryProbability: 0.49836,
      modelVersion: 'bkt_standard_v1',
      evidenceCount: 1,
      lastAttemptId: 'att_1760000000_abc123',
      lastObservedAt: '2026-10-12T12:00:00Z',
      updatedAt: '2026-10-12T12:00:00Z',
    },
    {
      studentId: 'usr_student_alpha',
      skillId: 'skill_two_pointers',
      masteryProbability: 0.87368,
      modelVersion: 'bkt_standard_v1',
      evidenceCount: 3,
      lastAttemptId: 'att_1760000001_def456',
      lastObservedAt: '2026-10-12T14:30:00Z',
      updatedAt: '2026-10-12T14:30:00Z',
    },
    {
      studentId: 'usr_student_alpha',
      skillId: 'skill_sliding_window',
      masteryProbability: 0.15,
      modelVersion: 'bkt_standard_v1',
      evidenceCount: 0,
      lastAttemptId: null,
      lastObservedAt: null,
      updatedAt: '2026-10-12T10:00:00Z',
    },
    {
      studentId: 'usr_student_alpha',
      skillId: 'skill_stacks_monotonic',
      masteryProbability: 0.11942,
      modelVersion: 'bkt_standard_v1',
      evidenceCount: 1,
      lastAttemptId: 'att_1760000002_ghi789',
      lastObservedAt: null, // missing timestamp test case
      updatedAt: '2026-10-12T15:00:00Z',
    },
  ],
};

describe('KnowledgeOverview Component', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  afterEach(() => {
    vi.clearAllMocks();
  });

  it('renders loading state initially while fetching', async () => {
    vi.spyOn(apiClient, 'getMyKnowledgeStates').mockImplementation(
      () => new Promise(() => {}) // pending promise
    );

    render(<KnowledgeOverview />);

    expect(screen.getByTestId('knowledge-loading')).toBeInTheDocument();
    expect(screen.getByLabelText('Loading knowledge states')).toBeInTheDocument();
  });

  it('renders successful knowledge response with human-readable skill labels and categories', async () => {
    vi.spyOn(apiClient, 'getMyKnowledgeStates').mockResolvedValue(mockKnowledgeResponse);

    render(<KnowledgeOverview />);

    await waitFor(() => {
      expect(screen.queryByTestId('knowledge-loading')).not.toBeInTheDocument();
    });

    // Check headings
    expect(screen.getByText('Skill Knowledge State')).toBeInTheDocument();
    expect(screen.getByText('Arrays & Hash-Map Lookups')).toBeInTheDocument();
    expect(screen.getByText('Two-Pointer Technique')).toBeInTheDocument();
    expect(screen.getByText('Sliding Window')).toBeInTheDocument();
    expect(screen.getByText('Stacks & LIFO Processing')).toBeInTheDocument();
  });

  it('formats percentages and observation counts correctly for observed skills', async () => {
    vi.spyOn(apiClient, 'getMyKnowledgeStates').mockResolvedValue(mockKnowledgeResponse);

    render(<KnowledgeOverview />);

    await waitFor(() => {
      expect(screen.getByText('Arrays & Hash-Map Lookups')).toBeInTheDocument();
    });

    // 0.49836 -> 49.8%
    expect(screen.getByTestId('mastery-value-skill_arrays_hashing')).toHaveTextContent('49.8%');
    expect(screen.getByTestId('evidence-count-skill_arrays_hashing')).toHaveTextContent(
      '1 eligible observation'
    );
    expect(screen.getByTestId('status-badge-skill_arrays_hashing')).toHaveTextContent(
      'Limited evidence (1 attempt)'
    );

    // 0.87368 -> 87.4%
    expect(screen.getByTestId('mastery-value-skill_two_pointers')).toHaveTextContent('87.4%');
    expect(screen.getByTestId('evidence-count-skill_two_pointers')).toHaveTextContent(
      '3 eligible observations'
    );
    expect(screen.getByTestId('status-badge-skill_two_pointers')).toHaveTextContent(
      'Observed (3 attempts)'
    );
  });

  it('displays "Not assessed yet" for skills with zero eligible observations', async () => {
    vi.spyOn(apiClient, 'getMyKnowledgeStates').mockResolvedValue(mockKnowledgeResponse);

    render(<KnowledgeOverview />);

    await waitFor(() => {
      expect(screen.getByText('Sliding Window')).toBeInTheDocument();
    });

    // Zero-observation skill: mastery is NOT shown as 15%
    expect(screen.getByTestId('mastery-value-skill_sliding_window')).toHaveTextContent(
      'Not assessed yet'
    );
    expect(screen.getByTestId('status-badge-skill_sliding_window')).toHaveTextContent(
      'Not assessed yet'
    );
    expect(screen.getByTestId('evidence-count-skill_sliding_window')).toHaveTextContent(
      '0 eligible observations'
    );

    // Progress bar has 0% width for unassessed skill
    const progressBar = screen.getByLabelText('Sliding Window: Not assessed yet');
    expect(progressBar).toHaveAttribute('aria-valuenow', '0');
  });

  it('displays "No observations yet" when lastObservedAt timestamp is missing or null', async () => {
    vi.spyOn(apiClient, 'getMyKnowledgeStates').mockResolvedValue(mockKnowledgeResponse);

    render(<KnowledgeOverview />);

    await waitFor(() => {
      expect(screen.getByText('Sliding Window')).toBeInTheDocument();
    });

    // Unassessed skill
    expect(screen.getByTestId('last-observed-skill_sliding_window')).toHaveTextContent(
      'No observations yet'
    );

    // Skill with evidence but missing timestamp
    expect(screen.getByTestId('last-observed-skill_stacks_monotonic')).toHaveTextContent(
      'No observations yet'
    );
  });

  it('displays exact model version provided by the backend response', async () => {
    vi.spyOn(apiClient, 'getMyKnowledgeStates').mockResolvedValue(mockKnowledgeResponse);

    render(<KnowledgeOverview />);

    await waitFor(() => {
      expect(screen.getByTestId('knowledge-model-version')).toBeInTheDocument();
    });

    expect(screen.getByTestId('knowledge-model-version')).toHaveTextContent('Model: bkt_standard_v1');
  });

  it('renders provisional BKT explanatory text without predictive or interview readiness claims', async () => {
    vi.spyOn(apiClient, 'getMyKnowledgeStates').mockResolvedValue(mockKnowledgeResponse);

    render(<KnowledgeOverview />);

    await waitFor(() => {
      expect(screen.getByText('Skill Knowledge State')).toBeInTheDocument();
    });

    expect(
      screen.getByText(/Estimates are computed on-demand using Bayesian Knowledge Tracing \(BKT\)/)
    ).toBeInTheDocument();
    expect(
      screen.getByText(/not certified predictions of interview readiness or hiring outcomes/i)
    ).toBeInTheDocument();
    expect(
      screen.getByText(/How to interpret these estimates:/)
    ).toBeInTheDocument();
  });

  it('renders API error state and triggers manual retry when clicked', async () => {
    const getSpy = vi
      .spyOn(apiClient, 'getMyKnowledgeStates')
      .mockRejectedValueOnce(
        new ApiError({
          status: 503,
          title: 'Service Unavailable',
          detail: 'Database persistence service is currently unavailable',
        })
      )
      .mockResolvedValueOnce(mockKnowledgeResponse);

    render(<KnowledgeOverview />);

    // Error state rendered
    await waitFor(() => {
      expect(screen.getByTestId('knowledge-error')).toBeInTheDocument();
    });

    expect(
      screen.getByText('Database persistence service is currently unavailable')
    ).toBeInTheDocument();

    // Click retry button
    const retryBtn = screen.getByTestId('knowledge-retry-btn');
    fireEvent.click(retryBtn);

    // Verify retry called API again and resolved
    await waitFor(() => {
      expect(screen.queryByTestId('knowledge-error')).not.toBeInTheDocument();
      expect(screen.getByText('Arrays & Hash-Map Lookups')).toBeInTheDocument();
    });

    expect(getSpy).toHaveBeenCalledTimes(2);
  });

  it('never substitutes mock/local data when the API fails', async () => {
    vi.spyOn(apiClient, 'getMyKnowledgeStates').mockRejectedValue(
      new ApiError({
        status: 500,
        title: 'Internal Server Error',
        detail: 'An unexpected server error occurred.',
      })
    );

    render(<KnowledgeOverview />);

    await waitFor(() => {
      expect(screen.getByTestId('knowledge-error')).toBeInTheDocument();
    });

    // Must NOT render skills or mock data
    expect(screen.queryByTestId('knowledge-grid')).not.toBeInTheDocument();
    expect(screen.queryByText('Arrays & Hash-Map Lookups')).not.toBeInTheDocument();
  });

  it('re-fetches when refreshTrigger prop updates', async () => {
    const getSpy = vi.spyOn(apiClient, 'getMyKnowledgeStates').mockResolvedValue(mockKnowledgeResponse);

    const { rerender } = render(<KnowledgeOverview refreshTrigger={0} />);

    await waitFor(() => {
      expect(screen.getByText('Arrays & Hash-Map Lookups')).toBeInTheDocument();
    });

    expect(getSpy).toHaveBeenCalledTimes(1);

    // Rerender with incremented refreshTrigger
    rerender(<KnowledgeOverview refreshTrigger={1} />);

    await waitFor(() => {
      expect(getSpy).toHaveBeenCalledTimes(2);
    });
  });
});
