import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { PreparationPlanView } from '../components/PreparationPlanView';
import { getPedagogicalPurposeBadge } from '../utils/planBadges';
import { PreparationGoalModal } from '../components/PreparationGoalModal';
import { apiClient, ApiError } from '../lib/apiClient';
import type { CompanyProfileListResponse } from '../types/company';
import type { StudentPreparationGoal, StudentPreparationPlan } from '../types/goal';

const mockCompanyProfiles: CompanyProfileListResponse = {
  items: [
    {
      id: 'comp_general_baseline',
      displayName: 'General Software Engineering Technical Screen',
      tier: 'tier_baseline',
      confidence: 'confirmed_public_baseline',
      sourceCitation: 'Industry canonical early-career CS screening curricula & standard technical screen benchmarks',
      lastVerifiedAt: '2026-10-18T00:00:00Z',
      assessmentFormat: 'Standard 45-60 minute coding screen covering foundational data structures and clean code.',
      skillPriorityWeights: {
        skill_arrays_hashing: 1.0,
        skill_two_pointers: 1.0,
      },
      typicalDifficultyMix: {
        easy: 0.4,
        medium: 0.5,
        hard: 0.1,
      },
      limitationsDisclaimer: 'Standard technical screen baseline. Covers canonical data structures and algorithms.',
    },
    {
      id: 'comp_amazon',
      displayName: 'Amazon Technical Screen & Online Assessment',
      tier: 'tier_enterprise',
      confidence: 'public_docs_verified',
      sourceCitation: 'https://www.amazon.jobs/content/interviewing-at-amazon',
      lastVerifiedAt: '2026-01-15T00:00:00Z',
      assessmentFormat: '90-minute 2-question automated online assessment (HackerRank), followed by 4x45-minute virtual loop rounds.',
      skillPriorityWeights: {
        skill_arrays_hashing: 1.25,
        skill_two_pointers: 1.15,
        skill_sliding_window: 1.1,
      },
      typicalDifficultyMix: {
        easy: 0.25,
        medium: 0.65,
        hard: 0.1,
      },
      limitationsDisclaimer: 'Amazon assessment patterns vary across teams and seniorities. This profile reflects standard entry/mid-level SDE tracks.',
    },
  ],
  total: 2,
};

const mockActiveGoal: StudentPreparationGoal = {
  id: 'goal_test_001',
  studentId: 'usr_student_alpha',
  targetCompanyId: 'comp_amazon',
  targetRole: 'Software Development Engineer I',
  assessmentType: 'online_assessment',
  deadlineDate: '2026-11-20',
  dailyStudyHours: 2.0,
  studyDaysPerWeek: 5,
  status: 'active',
  createdAt: '2026-10-18T10:00:00Z',
  updatedAt: '2026-10-18T10:00:00Z',
};

const mockBalancedPlan: StudentPreparationPlan = {
  goalId: 'goal_test_001',
  studentId: 'usr_student_alpha',
  generatedAt: '2026-10-18T10:00:00Z',
  targetCompanyId: 'comp_amazon',
  targetCompanyName: 'Amazon Technical Screen & Online Assessment',
  companyProfileStatus: 'verified',
  calendarDaysRemaining: 33,
  activeStudyDays: 24,
  totalStudyHoursAvailable: 48.0,
  estimatedHoursRequired: 38.0,
  feasibilityRatio: 1.26,
  feasibility: 'balanced_adequate',
  feasibilityNotice: 'Planned preparation capacity (48.0 hrs) is balanced with estimated curriculum demand (38.0 hrs).',
  readiness: {
    curriculumCoverageRate: 0.4,
    foundationalMasteryRate: 0.6,
    scheduleAdherenceRate: 0.8,
    independentRetentionRate: 0.75,
    preparationPlanProgress: 0.35,
    evidenceSummary: 'Empirical readiness derived from 6 completed practice attempts.',
  },
  weeklyMilestones: [
    {
      weekNumber: 1,
      phase: 'foundation_scaffolding',
      allocatedHours: 10.0,
      milestoneObjective: 'Consolidate array lookup and two-pointer traversal fundamentals.',
      primarySkills: ['skill_arrays_hashing', 'skill_two_pointers'],
    },
    {
      weekNumber: 2,
      phase: 'core_gap_remediation',
      allocatedHours: 10.0,
      milestoneObjective: 'Remediate detected gap in sliding window boundary tracking.',
      primarySkills: ['skill_sliding_window', 'skill_stacks_monotonic'],
    },
  ],
  dailyAgenda: [
    {
      dayIndex: 1,
      plannedDate: '2026-10-18',
      phase: 'foundation_scaffolding',
      focusSkillId: 'skill_arrays_hashing',
      focusSkillName: 'Arrays & Hashing',
      allocatedMinutes: 25,
      tasks: [
        {
          problemId: 'prob_two_sum',
          problemTitle: 'Two Sum',
          primarySkillId: 'skill_arrays_hashing',
          difficulty: 'easy',
          estimatedMinutes: 25,
          pedagogicalPurpose: 'Core Practice',
          isCompleted: true,
        },
      ],
      isRestDay: false,
    },
    {
      dayIndex: 2,
      plannedDate: '2026-10-19',
      phase: 'foundation_scaffolding',
      focusSkillId: 'skill_two_pointers',
      focusSkillName: 'Two Pointers',
      allocatedMinutes: 25,
      tasks: [
        {
          problemId: 'prob_valid_palindrome',
          problemTitle: 'Valid Palindrome',
          primarySkillId: 'skill_two_pointers',
          difficulty: 'easy',
          estimatedMinutes: 25,
          pedagogicalPurpose: 'Core Practice',
          isCompleted: false,
        },
      ],
      isRestDay: false,
    },
  ],
  catalogLimitations: [],
};

const mockUnassessedPlan: StudentPreparationPlan = {
  goalId: 'goal_test_002',
  studentId: 'usr_student_alpha',
  generatedAt: '2026-10-18T10:00:00Z',
  targetCompanyId: null,
  targetCompanyName: 'General Diagnostic Baseline',
  companyProfileStatus: 'general_fallback',
  calendarDaysRemaining: 45,
  activeStudyDays: 32,
  totalStudyHoursAvailable: 48.0,
  estimatedHoursRequired: 40.0,
  feasibilityRatio: 1.2,
  feasibility: 'balanced_adequate',
  feasibilityNotice: 'General diagnostic baseline curriculum scheduled across 32 active study days.',
  readiness: {
    curriculumCoverageRate: 0.0,
    foundationalMasteryRate: 0.0,
    scheduleAdherenceRate: 0.0,
    independentRetentionRate: null,
    preparationPlanProgress: 0.0,
    evidenceSummary: 'No practice sessions recorded yet. Starting from unassessed baseline priors.',
  },
  weeklyMilestones: [
    {
      weekNumber: 1,
      phase: 'foundation_scaffolding',
      allocatedHours: 7.5,
      milestoneObjective: 'Establish baseline diagnostic performance for array indexing.',
      primarySkills: ['skill_arrays_hashing'],
    },
  ],
  dailyAgenda: [
    {
      dayIndex: 1,
      plannedDate: '2026-10-18',
      phase: 'foundation_scaffolding',
      focusSkillId: 'skill_arrays_hashing',
      focusSkillName: 'Arrays & Hashing',
      allocatedMinutes: 30,
      tasks: [
        {
          problemId: 'prob_two_sum',
          problemTitle: 'Two Sum',
          primarySkillId: 'skill_arrays_hashing',
          difficulty: 'easy',
          estimatedMinutes: 30,
          pedagogicalPurpose: 'Diagnostic Exploration',
          isCompleted: false,
        },
      ],
      isRestDay: false,
    },
  ],
  catalogLimitations: ['skill_graphs_bfs_dfs'],
};

const mockTriagePlan: StudentPreparationPlan = {
  ...mockBalancedPlan,
  feasibility: 'triage_insufficient',
  feasibilityRatio: 0.52,
  totalStudyHoursAvailable: 15.0,
  estimatedHoursRequired: 29.0,
  feasibilityNotice: 'Available study capacity (15.0 hrs) is significantly below curriculum requirements (29.0 hrs). Emergency triage active.',
};

describe('Preparation Plan View & Goal Configuration (Phase 15E)', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  afterEach(() => {
    vi.clearAllMocks();
  });

  // 1. Honest empty state when no goal exists
  it('renders honest empty state when student has no active preparation goal (404 from GET /goals/me)', async () => {
    vi.spyOn(apiClient, 'getMyGoal').mockRejectedValue(
      new ApiError({
        status: 404,
        title: 'Not Found',
        detail: 'No active preparation goal found for student usr_student_alpha.',
      })
    );

    render(<PreparationPlanView />);

    await waitFor(() => {
      expect(screen.queryByTestId('preparation-plan-loading')).not.toBeInTheDocument();
    });

    expect(screen.getByTestId('preparation-plan-empty')).toBeInTheDocument();
    expect(screen.getByText('No Active Preparation Goal Configured')).toBeInTheDocument();
    expect(screen.getByTestId('plan-create-goal-btn')).toBeInTheDocument();
    // Ensure no fake numbers or hardcoded percentages are displayed
    expect(screen.queryByTestId('preparation-plan-content')).not.toBeInTheDocument();
  });

  // 2. Company profiles loaded from API in modal
  it('loads company profiles from the API and displays verified/tier badges and disclaimers', async () => {
    vi.spyOn(apiClient, 'getCompanies').mockResolvedValue(mockCompanyProfiles);

    render(
      <PreparationGoalModal
        isOpen={true}
        onClose={vi.fn()}
        onGoalSaved={vi.fn()}
        currentGoal={null}
      />
    );

    await waitFor(() => {
      expect(screen.getByTestId('goal-company-select')).toBeInTheDocument();
    });

    const select = screen.getByTestId('goal-company-select') as HTMLSelectElement;
    expect(select.options.length).toBe(3); // General baseline + 2 companies

    // Initially general baseline is selected
    expect(screen.getByTestId('general-baseline-note')).toBeInTheDocument();

    // Select Amazon
    fireEvent.change(select, { target: { value: 'comp_amazon' } });

    expect(screen.getByTestId('company-disclaimer-box')).toBeInTheDocument();
    expect(screen.getByText('public docs verified')).toBeInTheDocument();
    expect(screen.getByText(/Amazon assessment patterns vary across teams/i)).toBeInTheDocument();
    expect(screen.getByTestId('difficulty-limitation-note')).toBeInTheDocument();
    expect(screen.getByTestId('difficulty-limitation-note')).toHaveTextContent(
      /curated catalog contains Easy and Medium problems only/i
    );
  });

  // 3. Goal creation and plan retrieval roundtrip
  it('validates form, submits goal via API, and retrieves generated plan', async () => {
    vi.spyOn(apiClient, 'getCompanies').mockResolvedValue(mockCompanyProfiles);
    const createSpy = vi.spyOn(apiClient, 'createOrUpdateGoal').mockResolvedValue(mockActiveGoal);
    const onGoalSaved = vi.fn();
    const onClose = vi.fn();

    render(
      <PreparationGoalModal
        isOpen={true}
        onClose={onClose}
        onGoalSaved={onGoalSaved}
        currentGoal={null}
      />
    );

    await waitFor(() => {
      expect(screen.getByTestId('goal-company-select')).toBeInTheDocument();
    });

    // Fill form
    fireEvent.change(screen.getByTestId('goal-company-select'), {
      target: { value: 'comp_amazon' },
    });
    fireEvent.change(screen.getByTestId('goal-target-role-input'), {
      target: { value: 'Software Development Engineer I' },
    });
    fireEvent.change(screen.getByTestId('goal-deadline-input'), {
      target: { value: '2026-11-20' },
    });
    fireEvent.change(screen.getByTestId('goal-daily-hours-input'), {
      target: { value: '2' },
    });
    fireEvent.change(screen.getByTestId('goal-study-days-input'), {
      target: { value: '5' },
    });

    // Submit
    fireEvent.click(screen.getByTestId('goal-modal-submit-btn'));

    await waitFor(() => {
      expect(createSpy).toHaveBeenCalledTimes(1);
    });

    expect(createSpy).toHaveBeenCalledWith({
      targetCompanyId: 'comp_amazon',
      targetRole: 'Software Development Engineer I',
      assessmentType: 'online_assessment',
      deadlineDate: '2026-11-20',
      dailyStudyHours: 2,
      studyDaysPerWeek: 5,
    });
    expect(onGoalSaved).toHaveBeenCalledWith(mockActiveGoal);
    expect(onClose).toHaveBeenCalled();
  });

  // 4. Client-side form validation prevents invalid submissions
  it('enforces client-side validation for missing deadlines, invalid hours, and invalid days', async () => {
    vi.spyOn(apiClient, 'getCompanies').mockResolvedValue(mockCompanyProfiles);
    const createSpy = vi.spyOn(apiClient, 'createOrUpdateGoal');

    render(
      <PreparationGoalModal
        isOpen={true}
        onClose={vi.fn()}
        onGoalSaved={vi.fn()}
        currentGoal={null}
      />
    );

    await waitFor(() => {
      expect(screen.getByTestId('goal-company-select')).toBeInTheDocument();
    });

    // Empty deadline
    fireEvent.change(screen.getByTestId('goal-deadline-input'), {
      target: { value: '' },
    });
    // Invalid hours
    fireEvent.change(screen.getByTestId('goal-daily-hours-input'), {
      target: { value: '0.2' },
    });
    // Invalid days
    fireEvent.change(screen.getByTestId('goal-study-days-input'), {
      target: { value: '9' },
    });

    fireEvent.click(screen.getByTestId('goal-modal-submit-btn'));

    expect(screen.getByText('Assessment deadline date is required.')).toBeInTheDocument();
    expect(screen.getByText('Daily study hours must be between 0.5 and 8.0.')).toBeInTheDocument();
    expect(screen.getByText('Study days must be an integer between 1 and 7.')).toBeInTheDocument();
    expect(createSpy).not.toHaveBeenCalled();
  });

  // 5. API validation error (422) handling
  it('displays API validation errors when server rejects input with 422', async () => {
    vi.spyOn(apiClient, 'getCompanies').mockResolvedValue(mockCompanyProfiles);
    vi.spyOn(apiClient, 'createOrUpdateGoal').mockRejectedValue(
      new ApiError({
        status: 422,
        title: 'Unprocessable Entity',
        detail: 'Validation error: deadlineDate must be in the future.',
        validationErrors: [{ field: 'deadlineDate', message: 'deadlineDate must be strictly in the future.' }],
      })
    );

    render(
      <PreparationGoalModal
        isOpen={true}
        onClose={vi.fn()}
        onGoalSaved={vi.fn()}
        currentGoal={null}
      />
    );

    await waitFor(() => {
      expect(screen.getByTestId('goal-company-select')).toBeInTheDocument();
    });

    // Set a tomorrow date (local calendar) so client validation passes
    const tomorrow = new Date();
    tomorrow.setDate(tomorrow.getDate() + 1);
    const pad = (n: number) => String(n).padStart(2, '0');
    const tomorrowLocal = `${tomorrow.getFullYear()}-${pad(tomorrow.getMonth() + 1)}-${pad(tomorrow.getDate())}`;
    fireEvent.change(screen.getByTestId('goal-deadline-input'), {
      target: { value: tomorrowLocal },
    });

    fireEvent.click(screen.getByTestId('goal-modal-submit-btn'));

    await waitFor(() => {
      expect(screen.getByTestId('goal-form-error')).toBeInTheDocument();
    });
    expect(screen.getByText('deadlineDate must be strictly in the future.')).toBeInTheDocument();
  });

  it('enforces local calendar date bounds (tomorrow to 1 year ahead) and rejects past/excessive deadlines', async () => {
    vi.spyOn(apiClient, 'getCompanies').mockResolvedValue(mockCompanyProfiles);
    const createGoalSpy = vi.spyOn(apiClient, 'createOrUpdateGoal');

    render(
      <PreparationGoalModal
        isOpen={true}
        onClose={vi.fn()}
        onGoalSaved={vi.fn()}
        currentGoal={null}
      />
    );

    await waitFor(() => {
      expect(screen.getByTestId('goal-deadline-input')).toBeInTheDocument();
    });

    const deadlineInput = screen.getByTestId('goal-deadline-input') as HTMLInputElement;
    const now = new Date();
    const expectedTomorrow = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
    const pad = (n: number) => String(n).padStart(2, '0');
    const expectedMinDate = `${expectedTomorrow.getFullYear()}-${pad(expectedTomorrow.getMonth() + 1)}-${pad(expectedTomorrow.getDate())}`;

    expect(deadlineInput.min).toBe(expectedMinDate);

    // Test past date validation
    fireEvent.change(deadlineInput, { target: { value: '2020-01-01' } });
    fireEvent.click(screen.getByTestId('goal-modal-submit-btn'));

    expect(await screen.findByText('Deadline must be in the future (tomorrow or later).')).toBeInTheDocument();
    expect(createGoalSpy).not.toHaveBeenCalled();

    // Test excessive future date (> 1 year)
    fireEvent.change(deadlineInput, { target: { value: '2099-12-31' } });
    fireEvent.click(screen.getByTestId('goal-modal-submit-btn'));

    expect(await screen.findByText('Deadline cannot exceed 1 year in the future.')).toBeInTheDocument();
    expect(createGoalSpy).not.toHaveBeenCalled();
  });

  // 6. Plan rendering with feasibility classification and metrics
  it('renders balanced preparation plan with exact feasibility, metrics, milestones, and agenda', async () => {
    vi.spyOn(apiClient, 'getMyGoal').mockResolvedValue(mockActiveGoal);
    vi.spyOn(apiClient, 'getMyPreparationPlan').mockResolvedValue(mockBalancedPlan);

    render(<PreparationPlanView />);

    await waitFor(() => {
      expect(screen.queryByTestId('preparation-plan-loading')).not.toBeInTheDocument();
    });

    expect(screen.getByTestId('preparation-plan-content')).toBeInTheDocument();

    // Verify Company and status
    expect(screen.getByTestId('plan-target-company')).toHaveTextContent(
      'Amazon Technical Screen & Online Assessment'
    );
    expect(screen.getByTestId('plan-profile-status-badge')).toHaveTextContent('verified');

    // Feasibility badge
    expect(screen.getByTestId('plan-feasibility-badge')).toHaveTextContent('Balanced Adequate');

    // Capacity stats
    expect(screen.getByTestId('plan-calendar-days')).toHaveTextContent('33 days');
    expect(screen.getByTestId('plan-available-hours')).toHaveTextContent('48.0 hrs');
    expect(screen.getByTestId('plan-required-hours')).toHaveTextContent('38.0 hrs');
    expect(screen.getByTestId('plan-agenda-count')).toHaveTextContent('2 practice units');
    expect(screen.getByTestId('scheduled-units-explanation')).toBeInTheDocument();
    expect(screen.getByTestId('scheduled-units-explanation')).toHaveTextContent(
      /Scheduled practice units include new problems and spaced-review sessions/i
    );

    // Feasibility explanation notice
    expect(screen.getByTestId('plan-feasibility-notice')).toHaveTextContent(
      'Planned preparation capacity (48.0 hrs) is balanced with estimated curriculum demand (38.0 hrs).'
    );

    // 5 Readiness Metrics
    expect(screen.getByTestId('metric-ccr')).toHaveTextContent('40%');
    expect(screen.getByTestId('metric-fmr')).toHaveTextContent('60%');
    expect(screen.getByTestId('metric-sar')).toHaveTextContent('80%');
    expect(screen.getByTestId('metric-irr')).toHaveTextContent('75%');
    expect(screen.getByTestId('metric-ppp')).toHaveTextContent('35%');

    // Evidence summary
    expect(screen.getByTestId('plan-evidence-summary')).toHaveTextContent(
      'Empirical readiness derived from 6 completed practice attempts.'
    );

    // Milestones
    expect(screen.getByTestId('milestone-card-1')).toHaveTextContent('Phase 1: Foundation Scaffolding');
    expect(screen.getByTestId('milestone-card-2')).toHaveTextContent('Phase 2: Core Gap Remediation');

    // Daily Agenda tasks
    expect(screen.getByTestId('agenda-task-task_1_0_prob_two_sum')).toBeInTheDocument();
    expect(screen.getByTestId('task-completed-badge-task_1_0_prob_two_sum')).toHaveTextContent('Completed');
    expect(screen.getByTestId('agenda-task-task_2_0_prob_valid_palindrome')).toBeInTheDocument();
    expect(screen.getByTestId('practice-task-btn-task_2_0_prob_valid_palindrome')).toBeInTheDocument();
  });

  // 7. Unassessed skills presentation (zero evidence baseline)
  it('renders unassessed baseline disclaimer and N/A for independent retention when student has no attempts', async () => {
    vi.spyOn(apiClient, 'getMyGoal').mockResolvedValue({
      ...mockActiveGoal,
      targetCompanyId: null,
    });
    vi.spyOn(apiClient, 'getMyPreparationPlan').mockResolvedValue(mockUnassessedPlan);

    render(<PreparationPlanView />);

    await waitFor(() => {
      expect(screen.queryByTestId('preparation-plan-loading')).not.toBeInTheDocument();
    });

    expect(screen.getByTestId('unassessed-skills-notice')).toBeInTheDocument();
    expect(screen.getByText('Initial Planning Baseline (Unassessed Skills)')).toBeInTheDocument();

    // CCR and FMR are 0%
    expect(screen.getByTestId('metric-ccr')).toHaveTextContent('0%');
    expect(screen.getByTestId('metric-fmr')).toHaveTextContent('0%');

    // IRR is N/A (not 0% or fake data)
    expect(screen.getByTestId('metric-irr')).toHaveTextContent('N/A');
    expect(screen.getByText('Requires ≥ 3 unassisted attempts across spaced review items.')).toBeInTheDocument();

    // Catalog limitations notice
    expect(screen.getByTestId('plan-catalog-limitations')).toBeInTheDocument();
    expect(screen.getByText(/The current curated problem catalog contains limited eligible practice items/i)).toBeInTheDocument();
  });

  // 8. Insufficient preparation capacity warning
  it('renders emergency triage badge and warning banner when feasibility is insufficient', async () => {
    vi.spyOn(apiClient, 'getMyGoal').mockResolvedValue(mockActiveGoal);
    vi.spyOn(apiClient, 'getMyPreparationPlan').mockResolvedValue(mockTriagePlan);

    render(<PreparationPlanView />);

    await waitFor(() => {
      expect(screen.queryByTestId('preparation-plan-loading')).not.toBeInTheDocument();
    });

    expect(screen.getByTestId('plan-feasibility-badge')).toHaveTextContent('Emergency Triage');
    expect(screen.getByText('Preparation Capacity Limitation')).toBeInTheDocument();
    expect(screen.getByText(/Available study capacity \(15\.0 hrs\) is significantly below/i)).toBeInTheDocument();
  });

  // 9. Error state and retry handling
  it('renders error banner with retry button on network failure and successfully recovers', async () => {
    const getGoalSpy = vi.spyOn(apiClient, 'getMyGoal');
    getGoalSpy.mockRejectedValueOnce(new Error('Network offline'));

    render(<PreparationPlanView />);

    await waitFor(() => {
      expect(screen.getByTestId('preparation-plan-error')).toBeInTheDocument();
    });
    expect(screen.getByText('Unable to Load Preparation Plan')).toBeInTheDocument();

    // Mock successful recovery
    getGoalSpy.mockResolvedValueOnce(mockActiveGoal);
    vi.spyOn(apiClient, 'getMyPreparationPlan').mockResolvedValueOnce(mockBalancedPlan);

    fireEvent.click(screen.getByTestId('plan-retry-btn'));

    await waitFor(() => {
      expect(screen.queryByTestId('preparation-plan-error')).not.toBeInTheDocument();
    });
    expect(screen.getByTestId('preparation-plan-content')).toBeInTheDocument();
  });

  // 10. Authentication expiration (401)
  it('handles 401 session expiration gracefully without retry button', async () => {
    vi.spyOn(apiClient, 'getMyGoal').mockRejectedValue(
      new ApiError({
        status: 401,
        title: 'Unauthorized',
        detail: 'Session token has expired.',
      })
    );

    render(<PreparationPlanView />);

    await waitFor(() => {
      expect(screen.getByTestId('preparation-plan-error')).toBeInTheDocument();
    });

    expect(screen.getByText(/Your session has expired/i)).toBeInTheDocument();
    expect(screen.queryByTestId('plan-retry-btn')).not.toBeInTheDocument();
  });

  // 11. Refresh action re-fetches plan
  it('refreshes preparation plan when refresh button is clicked', async () => {
    vi.spyOn(apiClient, 'getMyGoal').mockResolvedValue(mockActiveGoal);
    const planSpy = vi.spyOn(apiClient, 'getMyPreparationPlan');
    planSpy.mockResolvedValue(mockBalancedPlan);

    render(<PreparationPlanView />);

    await waitFor(() => {
      expect(screen.getByTestId('plan-refresh-btn')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByTestId('plan-refresh-btn'));

    await waitFor(() => {
      expect(planSpy).toHaveBeenCalledTimes(2);
    });
  });

  // 12. Practice task click delegates to onStartAttempt callback
  it('invokes onStartAttempt when practice button on daily agenda item is clicked', async () => {
    vi.spyOn(apiClient, 'getMyGoal').mockResolvedValue(mockActiveGoal);
    vi.spyOn(apiClient, 'getMyPreparationPlan').mockResolvedValue(mockBalancedPlan);
    const onStartAttempt = vi.fn();

    render(<PreparationPlanView onStartAttempt={onStartAttempt} />);

    await waitFor(() => {
      expect(screen.getByTestId('practice-task-btn-task_2_0_prob_valid_palindrome')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByTestId('practice-task-btn-task_2_0_prob_valid_palindrome'));

    expect(onStartAttempt).toHaveBeenCalledTimes(1);
    expect(onStartAttempt.mock.calls[0][0].id).toBe('prob_valid_palindrome');
  });

  // 13. comp_general_baseline loading and verified baseline badge
  it('loads and displays comp_general_baseline with confirmed public baseline badge and disclaimer when selected', async () => {
    vi.spyOn(apiClient, 'getCompanies').mockResolvedValue(mockCompanyProfiles);

    render(
      <PreparationGoalModal
        isOpen={true}
        onClose={vi.fn()}
        onGoalSaved={vi.fn()}
        currentGoal={null}
      />
    );

    await waitFor(() => {
      expect(screen.getByTestId('goal-company-select')).toBeInTheDocument();
    });

    const select = screen.getByTestId('goal-company-select') as HTMLSelectElement;
    fireEvent.change(select, { target: { value: 'comp_general_baseline' } });

    expect(screen.getByTestId('company-disclaimer-box')).toBeInTheDocument();
    expect(screen.getByText('confirmed public baseline')).toBeInTheDocument();
    expect(screen.getByText(/Standard 45-60 minute coding screen covering foundational data structures/i)).toBeInTheDocument();
    expect(screen.getByText(/Standard technical screen baseline. Covers canonical data structures/i)).toBeInTheDocument();
  });

  // 14. Submits goal with comp_general_baseline explicitly
  it('submits goal with comp_general_baseline and propagates targetCompanyId to API', async () => {
    vi.spyOn(apiClient, 'getCompanies').mockResolvedValue(mockCompanyProfiles);
    const createSpy = vi.spyOn(apiClient, 'createOrUpdateGoal').mockResolvedValue({
      ...mockActiveGoal,
      targetCompanyId: 'comp_general_baseline',
    });
    const onGoalSaved = vi.fn();
    const onClose = vi.fn();

    render(
      <PreparationGoalModal
        isOpen={true}
        onClose={onClose}
        onGoalSaved={onGoalSaved}
        currentGoal={null}
      />
    );

    await waitFor(() => {
      expect(screen.getByTestId('goal-company-select')).toBeInTheDocument();
    });

    fireEvent.change(screen.getByTestId('goal-company-select'), {
      target: { value: 'comp_general_baseline' },
    });
    fireEvent.change(screen.getByTestId('goal-deadline-input'), {
      target: { value: '2026-11-20' },
    });

    fireEvent.click(screen.getByTestId('goal-modal-submit-btn'));

    await waitFor(() => {
      expect(createSpy).toHaveBeenCalledTimes(1);
    });

    expect(createSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        targetCompanyId: 'comp_general_baseline',
        deadlineDate: '2026-11-20',
      })
    );
    expect(onGoalSaved).toHaveBeenCalled();
    expect(onClose).toHaveBeenCalled();
  });

  // 15. Submits goal with general diagnostic baseline fallback when company select is left unselected (empty string)
  it('submits goal with general diagnostic baseline fallback when company select is left unselected', async () => {
    vi.spyOn(apiClient, 'getCompanies').mockResolvedValue(mockCompanyProfiles);
    const createSpy = vi.spyOn(apiClient, 'createOrUpdateGoal').mockResolvedValue({
      ...mockActiveGoal,
      targetCompanyId: null,
    });
    const onGoalSaved = vi.fn();
    const onClose = vi.fn();

    render(
      <PreparationGoalModal
        isOpen={true}
        onClose={onClose}
        onGoalSaved={onGoalSaved}
        currentGoal={null}
      />
    );

    await waitFor(() => {
      expect(screen.getByTestId('goal-company-select')).toBeInTheDocument();
    });

    // Ensure company select is empty string
    fireEvent.change(screen.getByTestId('goal-company-select'), {
      target: { value: '' },
    });
    fireEvent.change(screen.getByTestId('goal-deadline-input'), {
      target: { value: '2026-11-20' },
    });

    fireEvent.click(screen.getByTestId('goal-modal-submit-btn'));

    await waitFor(() => {
      expect(createSpy).toHaveBeenCalledTimes(1);
    });

    expect(createSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        targetCompanyId: undefined,
        deadlineDate: '2026-11-20',
      })
    );
    expect(onGoalSaved).toHaveBeenCalled();
    expect(onClose).toHaveBeenCalled();
  });

  // 16. Phase 19E: Renders pedagogical purpose badges for Core Practice, Spaced Review, and Diagnostic Exploration
  it('renders pedagogical purpose badges distinguishing review tasks from core practice and diagnostic exploration', async () => {
    const mockPlanWithPurposes: StudentPreparationPlan = {
      ...mockBalancedPlan,
      dailyAgenda: [
        {
          dayIndex: 1,
          plannedDate: '2026-10-18',
          phase: 'foundation_scaffolding',
          focusSkillId: 'skill_arrays_hashing',
          focusSkillName: 'Arrays & Hashing',
          allocatedMinutes: 90,
          tasks: [
            {
              problemId: 'prob_two_sum',
              problemTitle: 'Two Sum',
              primarySkillId: 'skill_arrays_hashing',
              difficulty: 'easy',
              estimatedMinutes: 25,
              pedagogicalPurpose: 'Core Practice',
              isCompleted: false,
            },
            {
              problemId: 'prob_contains_duplicate',
              problemTitle: 'Contains Duplicate',
              primarySkillId: 'skill_arrays_hashing',
              difficulty: 'easy',
              estimatedMinutes: 25,
              pedagogicalPurpose: 'Spaced Review & Retention',
              isCompleted: false,
            },
            {
              problemId: 'prob_group_anagrams',
              problemTitle: 'Group Anagrams',
              primarySkillId: 'skill_arrays_hashing',
              difficulty: 'medium',
              estimatedMinutes: 40,
              pedagogicalPurpose: 'Diagnostic Exploration',
              isCompleted: false,
            },
          ],
          isRestDay: false,
        },
      ],
    };

    vi.spyOn(apiClient, 'getMyGoal').mockResolvedValue(mockActiveGoal);
    vi.spyOn(apiClient, 'getMyPreparationPlan').mockResolvedValue(mockPlanWithPurposes);

    render(<PreparationPlanView />);

    await waitFor(() => {
      expect(screen.queryByTestId('preparation-plan-loading')).not.toBeInTheDocument();
    });

    // Check Core Practice badge
    const coreBadge = screen.getByTestId('task-pedagogical-purpose-task_1_0_prob_two_sum');
    expect(coreBadge).toBeInTheDocument();
    expect(coreBadge).toHaveTextContent('Core Practice');
    expect(coreBadge.className).toContain('text-sky-300');

    // Check Spaced Review & Retention badge
    const reviewBadge = screen.getByTestId('task-pedagogical-purpose-task_1_1_prob_contains_duplicate');
    expect(reviewBadge).toBeInTheDocument();
    expect(reviewBadge).toHaveTextContent('Spaced Review & Retention');
    expect(reviewBadge.className).toContain('text-purple-300');

    // Check Diagnostic Exploration badge
    const diagBadge = screen.getByTestId('task-pedagogical-purpose-task_1_2_prob_group_anagrams');
    expect(diagBadge).toBeInTheDocument();
    expect(diagBadge).toHaveTextContent('Diagnostic Exploration');
    expect(diagBadge.className).toContain('text-amber-300');
  });

  // 17. Phase 19E: Safely handles missing, null, undefined, or empty pedagogicalPurpose
  it('safely handles missing, empty, or undefined pedagogicalPurpose without crashing or rendering empty badges', async () => {
    const mockPlanWithMissingPurposes: StudentPreparationPlan = {
      ...mockBalancedPlan,
      dailyAgenda: [
        {
          dayIndex: 1,
          plannedDate: '2026-10-18',
          phase: 'foundation_scaffolding',
          focusSkillId: 'skill_arrays_hashing',
          focusSkillName: 'Arrays & Hashing',
          allocatedMinutes: 50,
          tasks: [
            {
              problemId: 'prob_two_sum',
              problemTitle: 'Two Sum',
              primarySkillId: 'skill_arrays_hashing',
              difficulty: 'easy',
              estimatedMinutes: 25,
              pedagogicalPurpose: '',
              isCompleted: false,
            },
            {
              problemId: 'prob_valid_palindrome',
              problemTitle: 'Valid Palindrome',
              primarySkillId: 'skill_two_pointers',
              difficulty: 'easy',
              estimatedMinutes: 25,
              pedagogicalPurpose: undefined as unknown as string,
              isCompleted: false,
            },
          ],
          isRestDay: false,
        },
      ],
    };

    vi.spyOn(apiClient, 'getMyGoal').mockResolvedValue(mockActiveGoal);
    vi.spyOn(apiClient, 'getMyPreparationPlan').mockResolvedValue(mockPlanWithMissingPurposes);

    render(<PreparationPlanView />);

    await waitFor(() => {
      expect(screen.queryByTestId('preparation-plan-loading')).not.toBeInTheDocument();
    });

    // Neither task should render a purpose badge
    expect(screen.queryByTestId('task-pedagogical-purpose-task_1_0_prob_two_sum')).not.toBeInTheDocument();
    expect(screen.queryByTestId('task-pedagogical-purpose-task_1_1_prob_valid_palindrome')).not.toBeInTheDocument();

    // But tasks themselves render cleanly with title and difficulty
    expect(screen.getByText('Two Sum')).toBeInTheDocument();
    expect(screen.getByText('Valid Palindrome')).toBeInTheDocument();
  });

  // 18. Phase 19E: Safely handles unknown or custom pedagogicalPurpose strings
  it('renders custom or unexpected pedagogicalPurpose strings in a neutral badge', async () => {
    const mockPlanWithCustomPurpose: StudentPreparationPlan = {
      ...mockBalancedPlan,
      dailyAgenda: [
        {
          dayIndex: 1,
          plannedDate: '2026-10-18',
          phase: 'foundation_scaffolding',
          focusSkillId: 'skill_arrays_hashing',
          focusSkillName: 'Arrays & Hashing',
          allocatedMinutes: 25,
          tasks: [
            {
              problemId: 'prob_two_sum',
              problemTitle: 'Two Sum',
              primarySkillId: 'skill_arrays_hashing',
              difficulty: 'easy',
              estimatedMinutes: 25,
              pedagogicalPurpose: 'Speed & Accuracy Drill',
              isCompleted: false,
            },
          ],
          isRestDay: false,
        },
      ],
    };

    vi.spyOn(apiClient, 'getMyGoal').mockResolvedValue(mockActiveGoal);
    vi.spyOn(apiClient, 'getMyPreparationPlan').mockResolvedValue(mockPlanWithCustomPurpose);

    render(<PreparationPlanView />);

    await waitFor(() => {
      expect(screen.queryByTestId('preparation-plan-loading')).not.toBeInTheDocument();
    });

    const customBadge = screen.getByTestId('task-pedagogical-purpose-task_1_0_prob_two_sum');
    expect(customBadge).toBeInTheDocument();
    expect(customBadge).toHaveTextContent('Speed & Accuracy Drill');
    expect(customBadge.className).toContain('text-[#c0a77e]');
  });

  // 19. Phase 19E: Unit tests for getPedagogicalPurposeBadge helper
  describe('getPedagogicalPurposeBadge helper function', () => {
    it('returns purple badge for Spaced Review & Retention', () => {
      const badge = getPedagogicalPurposeBadge('Spaced Review & Retention');
      expect(badge).toEqual({
        label: 'Spaced Review & Retention',
        badgeClass: 'bg-purple-500/10 text-purple-300 border-purple-500/30',
      });
    });

    it('returns sky badge for Core Practice', () => {
      const badge = getPedagogicalPurposeBadge('Core Practice');
      expect(badge).toEqual({
        label: 'Core Practice',
        badgeClass: 'bg-sky-500/10 text-sky-300 border-sky-500/30',
      });
    });

    it('returns amber badge for Diagnostic Exploration', () => {
      const badge = getPedagogicalPurposeBadge('Diagnostic Exploration');
      expect(badge).toEqual({
        label: 'Diagnostic Exploration',
        badgeClass: 'bg-amber-500/10 text-amber-300 border-amber-500/30',
      });
    });

    it('returns neutral badge for unknown string', () => {
      const badge = getPedagogicalPurposeBadge('Special Topic Remainder');
      expect(badge).toEqual({
        label: 'Special Topic Remainder',
        badgeClass: 'bg-white/5 text-[#c0a77e] border-white/10',
      });
    });

    it('returns null for undefined, null, empty string, or whitespace', () => {
      expect(getPedagogicalPurposeBadge(undefined)).toBeNull();
      expect(getPedagogicalPurposeBadge(null)).toBeNull();
      expect(getPedagogicalPurposeBadge('')).toBeNull();
      expect(getPedagogicalPurposeBadge('   ')).toBeNull();
    });
  });
});
