import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { AssessmentCountdownTimer } from '../components/AssessmentSimulator/AssessmentCountdownTimer';
import { AssessmentHistoryTable } from '../components/AssessmentSimulator/AssessmentHistoryTable';
import { AssessmentSimulatorView } from '../components/AssessmentSimulator/AssessmentSimulatorView';
import { apiClient } from '../lib/apiClient';
import type { AssessmentResponse } from '../types/assessment';

const mockAssessmentCompleted: AssessmentResponse = {
  id: 'asmt_test_completed_1',
  studentId: 'usr_student_alpha',
  title: 'Standard OA Simulation',
  status: 'completed',
  preset: 'standard_oa',
  targetCompanyId: 'comp_amazon',
  durationMinutes: 60,
  startedAt: '2026-11-09T10:00:00Z',
  expiresAt: '2026-11-09T11:00:00Z',
  completedAt: '2026-11-09T10:45:00Z',
  problemIds: ['prob_two_sum', 'prob_course_schedule'],
  problemSelections: [
    {
      problemId: 'prob_two_sum',
      problemTitle: 'Two Sum',
      primarySkillId: 'skill_arrays_hashing',
      primarySkillName: 'Arrays & Hashing',
      difficulty: 'easy',
      normalizedDifficulty: 1.5,
      selectionReason: 'Diagnostic baseline check on array manipulation',
      orderIndex: 0,
    },
    {
      problemId: 'prob_course_schedule',
      problemTitle: 'Course Schedule',
      primarySkillId: 'skill_graphs',
      primarySkillName: 'Graphs & BFS/DFS',
      difficulty: 'medium',
      normalizedDifficulty: 3.0,
      selectionReason: 'Targeted assessment for graph cycle detection',
      orderIndex: 1,
    },
  ],
  submittedProblemIds: ['prob_two_sum', 'prob_course_schedule'],
  summary: {
    totalProblems: 2,
    attemptedProblems: 2,
    completedProblems: 2,
    acceptedCount: 2,
    unsuccessfulCount: 0,
    unattemptedCount: 0,
    totalTimeSpentSeconds: 2700,
    averageTimePerProblemSeconds: 1350.0,
    independentCount: 2,
    aiAssistedCount: 0,
    isTimeExpired: false,
    difficultyBreakdown: {
      easy: { total: 1, accepted: 1 },
      medium: { total: 1, accepted: 1 },
    },
    skillBreakdown: [
      {
        skillId: 'skill_arrays_hashing',
        skillName: 'Arrays & Hashing',
        totalProblems: 1,
        acceptedProblems: 1,
        unassistedProblems: 1,
        requiresRemediation: false,
      },
      {
        skillId: 'skill_graphs',
        skillName: 'Graphs & BFS/DFS',
        totalProblems: 1,
        acceptedProblems: 1,
        unassistedProblems: 1,
        requiresRemediation: false,
      },
    ],
    confidenceDistribution: { '4': 2 },
    weakSkillsIdentified: [],
    evidenceStatement: 'Completed 2 problems (2 accepted, 2 unassisted) in 45m 0s. Solid execution.',
  },
  createdAt: '2026-11-09T10:00:00Z',
  updatedAt: '2026-11-09T10:45:00Z',
};

const mockAssessmentActive: AssessmentResponse = {
  id: 'asmt_test_active_1',
  studentId: 'usr_student_alpha',
  title: 'Quick Diagnostic Simulation',
  status: 'in_progress',
  preset: 'quick_diagnostic',
  durationMinutes: 30,
  startedAt: new Date(Date.now() - 300000).toISOString(),
  expiresAt: new Date(Date.now() + 1500000).toISOString(),
  problemIds: ['prob_two_sum'],
  problemSelections: [
    {
      problemId: 'prob_two_sum',
      problemTitle: 'Two Sum',
      primarySkillId: 'skill_arrays_hashing',
      primarySkillName: 'Arrays & Hashing',
      difficulty: 'easy',
      normalizedDifficulty: 1.5,
      selectionReason: 'Quick baseline diagnostic',
      orderIndex: 0,
    },
  ],
  submittedProblemIds: [],
  summary: null,
  createdAt: new Date().toISOString(),
  updatedAt: new Date().toISOString(),
};

describe('AssessmentCountdownTimer Component', () => {
  it('renders time remaining with accessible timer role', () => {
    const futureTime = new Date(Date.now() + 1800000).toISOString(); // 30 mins
    render(
      <AssessmentCountdownTimer
        expiresAt={futureTime}
        totalDurationMinutes={30}
        status="in_progress"
      />
    );

    const timer = screen.getByRole('timer');
    expect(timer).toBeInTheDocument();
    expect(screen.getByText(/Time Remaining/i)).toBeInTheDocument();
    expect(screen.getByTestId('timer-display')).toBeInTheDocument();
  });

  it('displays critical state when under 5 minutes remaining', () => {
    const criticalTime = new Date(Date.now() + 120000).toISOString(); // 2 mins
    render(
      <AssessmentCountdownTimer
        expiresAt={criticalTime}
        totalDurationMinutes={30}
        status="in_progress"
      />
    );

    expect(screen.getByText(/Final 5 Minutes/i)).toBeInTheDocument();
  });

  it('displays expired status when expired', () => {
    const pastTime = new Date(Date.now() - 5000).toISOString();
    render(
      <AssessmentCountdownTimer
        expiresAt={pastTime}
        totalDurationMinutes={30}
        status="expired"
      />
    );

    expect(screen.getByText(/Session Expired/i)).toBeInTheDocument();
    expect(screen.getByTestId('timer-display')).toHaveTextContent('00:00');
  });
});

describe('AssessmentHistoryTable Component', () => {
  it('renders empty placeholder when no assessments exist', () => {
    render(
      <AssessmentHistoryTable
        assessments={[]}
        isLoading={false}
        onSelectAssessment={vi.fn()}
      />
    );

    expect(screen.getByTestId('assessment-history-empty')).toBeInTheDocument();
    expect(screen.getByText(/No Timed Assessments Recorded Yet/i)).toBeInTheDocument();
  });

  it('renders assessment records with objective metrics and handles debrief selection', () => {
    const onSelect = vi.fn();
    render(
      <AssessmentHistoryTable
        assessments={[mockAssessmentCompleted]}
        isLoading={false}
        onSelectAssessment={onSelect}
      />
    );

    expect(screen.getByText('Standard OA Simulation')).toBeInTheDocument();
    expect(screen.getByText('Completed')).toBeInTheDocument();
    expect(screen.getByText(/accepted/i)).toBeInTheDocument();
    expect(screen.getByText(/2 unassisted/i)).toBeInTheDocument();

    const debriefBtn = screen.getByTestId(`view-debrief-${mockAssessmentCompleted.id}`);
    fireEvent.click(debriefBtn);
    expect(onSelect).toHaveBeenCalledWith(mockAssessmentCompleted);
  });
});

describe('AssessmentSimulatorView Component', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  afterEach(() => {
    vi.clearAllMocks();
  });

  it('renders setup view when no assessment is active', async () => {
    vi.spyOn(apiClient, 'getActiveAssessment').mockRejectedValue(new Error('Not found'));
    vi.spyOn(apiClient, 'listAssessments').mockResolvedValue({ items: [], total: 0, limit: 20, offset: 0 });
    vi.spyOn(apiClient, 'getCompanies').mockResolvedValue({ items: [], total: 0 });

    render(<AssessmentSimulatorView />);

    await waitFor(() => {
      expect(screen.getByTestId('assessment-setup-view')).toBeInTheDocument();
    });

    expect(screen.getByText(/Simulate Realistic Coding Rounds/i)).toBeInTheDocument();
    expect(screen.getByTestId('preset-quick-diagnostic')).toBeInTheDocument();
    expect(screen.getByTestId('preset-standard-oa')).toBeInTheDocument();
    expect(screen.getByTestId('preset-comprehensive')).toBeInTheDocument();
    expect(screen.getByTestId('launch-assessment-btn')).toBeInTheDocument();
  });

  it('launches a new assessment on click', async () => {
    vi.spyOn(apiClient, 'getActiveAssessment').mockRejectedValue(new Error('Not found'));
    vi.spyOn(apiClient, 'listAssessments').mockResolvedValue({ items: [], total: 0, limit: 20, offset: 0 });
    vi.spyOn(apiClient, 'getCompanies').mockResolvedValue({ items: [], total: 0 });
    const startSpy = vi.spyOn(apiClient, 'startAssessment').mockResolvedValue(mockAssessmentActive);

    render(<AssessmentSimulatorView />);

    await waitFor(() => {
      expect(screen.getByTestId('launch-assessment-btn')).toBeInTheDocument();
    });

    // Select Quick Diagnostic preset
    fireEvent.click(screen.getByTestId('preset-quick-diagnostic'));
    fireEvent.click(screen.getByTestId('launch-assessment-btn'));

    await waitFor(() => {
      expect(startSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          preset: 'quick_diagnostic',
          durationMinutes: 30,
          problemCount: 1,
        })
      );
    });

    // Switches into live assessment view
    expect(screen.getByTestId('live-assessment-view')).toBeInTheDocument();
  });

  it('recovers and renders live active session with problem navigation and submission form', async () => {
    vi.spyOn(apiClient, 'getActiveAssessment').mockResolvedValue(mockAssessmentActive);
    vi.spyOn(apiClient, 'listAssessments').mockResolvedValue({ items: [], total: 0, limit: 20, offset: 0 });
    vi.spyOn(apiClient, 'getCompanies').mockResolvedValue({ items: [], total: 0 });
    const submitSpy = vi.spyOn(apiClient, 'submitAssessmentProblem').mockResolvedValue({
      ...mockAssessmentActive,
      submittedProblemIds: ['prob_two_sum'],
    });

    render(<AssessmentSimulatorView />);

    await waitFor(() => {
      expect(screen.getByTestId('live-assessment-view')).toBeInTheDocument();
    });

    expect(screen.getByText('Quick Diagnostic Simulation')).toBeInTheDocument();
    expect(screen.getByTestId('problem-tab-0')).toBeInTheDocument();
    expect(screen.getByTestId('external-problem-link')).toBeInTheDocument();

    // Fill reflection form and submit
    fireEvent.change(screen.getByTestId('problem-outcome-select'), {
      target: { value: 'accepted' },
    });
    fireEvent.click(screen.getByTestId('confidence-rating-5'));
    fireEvent.click(screen.getByTestId('submit-problem-btn'));

    await waitFor(() => {
      expect(submitSpy).toHaveBeenCalledWith(
        mockAssessmentActive.id,
        expect.objectContaining({
          problemId: 'prob_two_sum',
          outcome: 'accepted',
          confidenceRating: 5,
        })
      );
    });
  });

  it('completes assessment and renders debrief summary with objective metrics', async () => {
    vi.spyOn(apiClient, 'getActiveAssessment').mockResolvedValue(mockAssessmentActive);
    vi.spyOn(apiClient, 'listAssessments').mockResolvedValue({ items: [], total: 0, limit: 20, offset: 0 });
    vi.spyOn(apiClient, 'getCompanies').mockResolvedValue({ items: [], total: 0 });
    const completeSpy = vi.spyOn(apiClient, 'completeAssessment').mockResolvedValue(mockAssessmentCompleted);

    render(<AssessmentSimulatorView />);

    await waitFor(() => {
      expect(screen.getByTestId('finish-assessment-btn')).toBeInTheDocument();
    });

    // Click finish button to open confirmation modal
    fireEvent.click(screen.getByTestId('finish-assessment-btn'));
    expect(screen.getByText(/Finish Assessment\?/i)).toBeInTheDocument();

    // Confirm in modal
    fireEvent.click(screen.getByTestId('confirm-finish-modal-btn'));

    await waitFor(() => {
      expect(completeSpy).toHaveBeenCalledWith(mockAssessmentActive.id);
    });

    // Should transition to debrief view
    await waitFor(() => {
      expect(screen.getByTestId('assessment-debrief-view')).toBeInTheDocument();
    });

    expect(screen.getByText(/Simulation Debrief/i)).toBeInTheDocument();
    expect(screen.getByText(/Observable Performance Evidence/i)).toBeInTheDocument();
    expect(screen.getByText(mockAssessmentCompleted.summary!.evidenceStatement)).toBeInTheDocument();
    expect(screen.getByText('2 / 2')).toBeInTheDocument();
    expect(screen.getByText('2 unassisted')).toBeInTheDocument();
  });
});
