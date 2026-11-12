import React, { useState, useEffect, useCallback } from 'react';
import {
  Compass,
  Target,
  RefreshCw,
  AlertCircle,
  CheckCircle2,
  CheckCircle,
  BookOpen,
  Play,
  Settings,
  Layers,
  Info,
  ShieldAlert,
} from 'lucide-react';
import { apiClient, ApiError } from '../lib/apiClient';
import type {
  MilestonePhase,
  StudentPreparationGoal,
  StudentPreparationPlan,
  TimeFeasibility,
} from '../types/goal';
import type { Problem, ProblemDifficulty } from '../types/problem';
import { SEED_PROBLEM_MAP } from '../data/problems';
import { SEED_SKILL_MAP } from '../data/skills';
import { PreparationGoalModal } from './PreparationGoalModal';
import { getPedagogicalPurposeBadge } from '../utils/planBadges';
import { VenomButton } from './VenomButton';

export interface PreparationPlanViewProps {
  onStartAttempt?: (problem: Problem) => void;
  onSelectProblem?: (problem: Problem) => void;
  activeProblemId?: string | null;
  refreshTrigger?: number;
}

function getFeasibilityBadge(feasibility?: TimeFeasibility): {
  label: string;
  badgeClass: string;
  desc: string;
} {
  switch (feasibility) {
    case 'expanded_buffer':
      return {
        label: 'Expanded Buffer (+30% Margin)',
        badgeClass: 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300',
        desc: 'Preparation capacity exceeds curriculum demand by at least 30%, allowing extensive spaced review.',
      };
    case 'balanced_adequate':
      return {
        label: 'Balanced Adequate',
        badgeClass: 'border-sky-500/30 bg-sky-500/10 text-sky-300',
        desc: 'Planned study hours match curriculum demands evenly across the available calendar window.',
      };
    case 'compressed_tight':
      return {
        label: 'Compressed Timeline (Core Focus)',
        badgeClass: 'border-amber-500/30 bg-amber-500/10 text-amber-300',
        desc: 'Tight preparation window. Non-essential buffer hours have been trimmed to protect core topics.',
      };
    case 'triage_insufficient':
      return {
        label: 'Emergency Triage (High Priority Only)',
        badgeClass: 'border-rose-500/30 bg-rose-500/10 text-rose-300',
        desc: 'Available hours are insufficient for complete coverage. Schedule is prioritized strictly on foundational topics.',
      };
    default:
      return {
        label: 'Feasibility Calculated',
        badgeClass: 'border-white/20 bg-white/5 text-[#f0ece2]',
        desc: 'Standard preparation schedule.',
      };
  }
}

function getPhaseBadge(phase: MilestonePhase): { label: string; badgeClass: string } {
  switch (phase) {
    case 'foundation_scaffolding':
      return {
        label: 'Phase 1: Foundation Scaffolding',
        badgeClass: 'border-cyan-500/30 bg-cyan-500/10 text-cyan-300',
      };
    case 'core_gap_remediation':
      return {
        label: 'Phase 2: Core Gap Remediation',
        badgeClass: 'border-amber-500/30 bg-amber-500/10 text-amber-300',
      };
    case 'fluency_and_review':
      return {
        label: 'Phase 3: Fluency & Review',
        badgeClass: 'border-purple-500/30 bg-purple-500/10 text-purple-300',
      };
    case 'simulation_and_revision':
      return {
        label: 'Phase 4: Simulation & Revision',
        badgeClass: 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300',
      };
    default:
      return {
        label: 'Preparation Phase',
        badgeClass: 'border-white/10 bg-white/5 text-[#f0ece2]',
      };
  }
}

function getDifficultyBadgeClass(difficulty: ProblemDifficulty): string {
  switch (difficulty) {
    case 'beginner':
      return 'bg-cyan-500/10 text-cyan-400 border-cyan-500/30';
    case 'easy':
      return 'bg-emerald-500/10 text-emerald-400 border-emerald-500/30';
    case 'medium':
      return 'bg-amber-500/10 text-amber-400 border-amber-500/30';
    case 'hard':
      return 'bg-rose-500/10 text-rose-400 border-rose-500/30';
    case 'expert':
      return 'bg-purple-500/10 text-purple-400 border-purple-500/30';
    default:
      return 'bg-white/10 text-[#f0ece2] border-white/20';
  }
}


const formatMetricPercentage = (val: number | null | undefined): string => {
  if (val === null || val === undefined || isNaN(val)) {
    return 'N/A';
  }
  return `${(val * 100).toFixed(0)}%`;
};

export const PreparationPlanView: React.FC<PreparationPlanViewProps> = ({
  onStartAttempt,
  onSelectProblem,
  activeProblemId,
  refreshTrigger,
}) => {
  const [activeGoal, setActiveGoal] = useState<StudentPreparationGoal | null>(null);
  const [plan, setPlan] = useState<StudentPreparationPlan | null>(null);
  const [hasGoal, setHasGoal] = useState<boolean>(true);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [isRefreshing, setIsRefreshing] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [isAuthExpired, setIsAuthExpired] = useState<boolean>(false);

  // Modal control
  const [isGoalModalOpen, setIsGoalModalOpen] = useState<boolean>(false);

  // Fetch both active goal and current preparation plan
  const fetchGoalAndPlan = useCallback(async (isSilentRefresh = false) => {
    if (!isSilentRefresh) {
      setIsLoading(true);
    } else {
      setIsRefreshing(true);
    }
    setError(null);
    setIsAuthExpired(false);

    try {
      // 1. Fetch active goal
      try {
        const fetchedGoal = await apiClient.getMyGoal();
        setActiveGoal(fetchedGoal);
        setHasGoal(true);
      } catch (goalErr) {
        if (goalErr instanceof ApiError && goalErr.status === 404) {
          // Honest empty state: student does not have a goal yet
          setHasGoal(false);
          setActiveGoal(null);
          setPlan(null);
          setIsLoading(false);
          setIsRefreshing(false);
          return;
        } else if (goalErr instanceof ApiError && goalErr.status === 401) {
          setIsAuthExpired(true);
          setError('Your session has expired. Please log in again to view your preparation plan.');
          setIsLoading(false);
          setIsRefreshing(false);
          return;
        }
        throw goalErr;
      }

      // 2. Fetch generated plan
      try {
        const fetchedPlan = await apiClient.getMyPreparationPlan();
        setPlan(fetchedPlan);
      } catch (planErr) {
        if (planErr instanceof ApiError && planErr.status === 404) {
          setHasGoal(false);
          setPlan(null);
        } else if (planErr instanceof ApiError && planErr.status === 401) {
          setIsAuthExpired(true);
          setError('Session expired while retrieving preparation plan.');
        } else {
          throw planErr;
        }
      }
    } catch (err) {
      if (err instanceof ApiError) {
        setError(err.detail || err.title || 'Failed to load preparation plan from server.');
      } else {
        setError('Network communication failure. Please check your connection and retry.');
      }
    } finally {
      setIsLoading(false);
      setIsRefreshing(false);
    }
  }, []);

  // Initial load
  useEffect(() => {
    fetchGoalAndPlan();
  }, [fetchGoalAndPlan]);

  // Refresh whenever refreshTrigger updates (e.g. after attempt completion)
  useEffect(() => {
    if (refreshTrigger !== undefined && refreshTrigger > 0) {
      fetchGoalAndPlan(true);
    }
  }, [refreshTrigger, fetchGoalAndPlan]);

  const handleGoalSaved = (savedGoal: StudentPreparationGoal) => {
    setActiveGoal(savedGoal);
    setHasGoal(true);
    // Refresh plan with newly saved goal parameters
    fetchGoalAndPlan(true);
  };

  // Helper to handle problem click
  const handleProblemClick = (problemId: string) => {
    const problem = SEED_PROBLEM_MAP.get(problemId);
    if (!problem) return;

    if (onStartAttempt) {
      onStartAttempt(problem);
    } else if (onSelectProblem) {
      onSelectProblem(problem);
    }
  };

  // Normalize daily agenda tasks to support both DailyPracticeUnit (with nested tasks) and flat lists
  const flattenedTasks: Array<{
    id: string;
    dayNumber: number;
    problemId: string;
    problemTitle: string;
    skillId: string;
    difficulty: ProblemDifficulty;
    estimatedMinutes: number;
    completed: boolean;
    pedagogicalPurpose?: string;
  }> = [];

  if (plan && Array.isArray(plan.dailyAgenda)) {
    plan.dailyAgenda.forEach((item, unitIdx) => {
      if (item && Array.isArray(item.tasks) && item.tasks.length > 0) {
        item.tasks.forEach((t, taskIdx) => {
          flattenedTasks.push({
            id: `task_${item.dayIndex || unitIdx + 1}_${taskIdx}_${t.problemId}`,
            dayNumber: item.dayIndex || unitIdx + 1,
            problemId: t.problemId,
            problemTitle: t.problemTitle || t.problemId,
            skillId: t.primarySkillId || item.focusSkillId || 'general',
            difficulty: (t.difficulty || 'medium') as ProblemDifficulty,
            estimatedMinutes: t.estimatedMinutes || 25,
            completed: t.isCompleted || false,
            pedagogicalPurpose: t.pedagogicalPurpose,
          });
        });
      } else if (item && ('problemId' in item || 'problemTitle' in item)) {
        // Flat task compatibility
        interface LegacyFlatTask {
          id?: string;
          dayNumber?: number;
          problemId?: string;
          problemTitle?: string;
          skillId?: string;
          primarySkillId?: string;
          difficulty?: ProblemDifficulty;
          estimatedMinutes?: number;
          completed?: boolean;
          isCompleted?: boolean;
          pedagogicalPurpose?: string;
        }
        const flatItem = item as unknown as LegacyFlatTask;
        flattenedTasks.push({
          id: flatItem.id || `task_${unitIdx}_${flatItem.problemId || 'item'}`,
          dayNumber: flatItem.dayNumber || unitIdx + 1,
          problemId: flatItem.problemId || `prob_${unitIdx}`,
          problemTitle: flatItem.problemTitle || flatItem.problemId || `Problem ${unitIdx + 1}`,
          skillId: flatItem.skillId || flatItem.primarySkillId || 'general',
          difficulty: (flatItem.difficulty || 'medium') as ProblemDifficulty,
          estimatedMinutes: flatItem.estimatedMinutes || 25,
          completed: flatItem.completed || flatItem.isCompleted || false,
          pedagogicalPurpose: flatItem.pedagogicalPurpose,
        });
      }
    });
  }

  return (
    <section
      data-testid="preparation-plan-section"
      className="space-y-6 pt-4 border-t border-white/10"
      aria-labelledby="preparation-plan-heading"
    >
      {/* Top Section Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 text-xs font-mono tracking-wider uppercase text-[#c0a77e] mb-1">
            <Compass size={14} />
            <span>Target Preparation Plan & Adaptive Schedule</span>
          </div>
          <h2
            id="preparation-plan-heading"
            className="text-2xl font-serif italic text-[#f0ece2]"
          >
            Preparation Roadmap & Readiness
          </h2>
          <p className="text-xs text-[#9b9e9b] max-w-2xl leading-relaxed mt-1">
            Deterministic roadmap aligned with target company assessment formats, available preparation time, and Bayesian Knowledge Tracing skill masteries.
          </p>
        </div>

        {/* Global Controls when goal exists */}
        {hasGoal && plan && !isLoading && !error && (
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => fetchGoalAndPlan(true)}
              disabled={isRefreshing}
              data-testid="plan-refresh-btn"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-white/10 hover:border-white/20 bg-white/5 hover:bg-white/10 text-xs text-[#f0ece2] transition-colors cursor-pointer disabled:opacity-40"
              aria-label="Refresh preparation plan"
            >
              <RefreshCw size={13} className={isRefreshing ? 'animate-spin text-[#c0a77e]' : ''} />
              <span>{isRefreshing ? 'Refreshing...' : 'Refresh'}</span>
            </button>
            <button
              type="button"
              onClick={() => setIsGoalModalOpen(true)}
              data-testid="plan-edit-goal-btn"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#c0a77e]/30 bg-[#c0a77e]/10 hover:bg-[#c0a77e]/20 text-xs font-medium text-[#f0ece2] transition-colors cursor-pointer"
            >
              <Settings size={13} className="text-[#c0a77e]" />
              <span>Goal Settings</span>
            </button>
          </div>
        )}
      </div>

      {/* Loading State */}
      {isLoading && (
        <div
          data-testid="preparation-plan-loading"
          className="py-16 text-center space-y-3 rounded-2xl border border-white/5 bg-[#121517]/50"
          aria-live="polite"
        >
          <RefreshCw size={24} className="animate-spin text-[#c0a77e] mx-auto" />
          <p className="text-sm text-[#f0ece2] font-medium">Calculating Preparation Roadmap...</p>
          <p className="text-xs text-[#9b9e9b] max-w-sm mx-auto">
            Evaluating Bayesian knowledge state mastery priors and sequencing problem practice units against deadline feasibility.
          </p>
        </div>
      )}

      {/* Error State */}
      {!isLoading && error && (
        <div
          role="alert"
          data-testid="preparation-plan-error"
          className="p-5 rounded-2xl border border-rose-500/30 bg-rose-500/10 text-rose-300 flex flex-col md:flex-row items-start md:items-center justify-between gap-4"
        >
          <div className="flex items-start gap-3">
            <AlertCircle size={20} className="text-rose-400 shrink-0 mt-0.5" />
            <div>
              <strong className="font-semibold text-sm text-rose-200 block mb-0.5">
                Unable to Load Preparation Plan
              </strong>
              <p className="text-xs text-rose-300/90 leading-relaxed">{error}</p>
            </div>
          </div>
          {!isAuthExpired && (
            <button
              type="button"
              onClick={() => fetchGoalAndPlan()}
              data-testid="plan-retry-btn"
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-mono rounded-xl bg-rose-500/20 hover:bg-rose-500/30 text-rose-200 border border-rose-500/30 transition-colors shrink-0 cursor-pointer"
            >
              <RefreshCw size={13} />
              <span>Retry</span>
            </button>
          )}
        </div>
      )}

      {/* Honest Empty State: No Active Goal */}
      {!isLoading && !error && !hasGoal && (
        <div
          data-testid="preparation-plan-empty"
          className="py-12 px-6 rounded-2xl border border-white/10 bg-[#121517] text-center space-y-4 shadow-xl"
        >
          <div className="w-12 h-12 rounded-full bg-[#c0a77e]/15 border border-[#c0a77e]/30 flex items-center justify-center text-[#c0a77e] mx-auto">
            <Target size={22} />
          </div>
          <div className="space-y-1.5">
            <h3 className="text-base font-semibold text-[#f0ece2]">
              No Active Preparation Goal Configured
            </h3>
            <p className="text-xs text-[#9b9e9b] max-w-lg mx-auto leading-relaxed">
              Set an interview deadline date, target company or diagnostic baseline, and available study hours to generate a structured, deadline-aware DSA roadmap tailored to your knowledge states.
            </p>
          </div>
          <div className="flex justify-center">
            <VenomButton
              type="button"
              onClick={() => setIsGoalModalOpen(true)}
              data-testid="plan-create-goal-btn"
              label="Configure Preparation Goal"
              size={46}
              stageHeight={68}
              stageWidth={250}
            />
          </div>
        </div>
      )}

      {/* Live Plan Content */}
      {!isLoading && !error && hasGoal && plan && (
        <div data-testid="preparation-plan-content" className="space-y-6">
          {/* Section 1: Overview & Feasibility Header Card */}
          <article
            data-testid="plan-overview-card"
            className="p-6 rounded-2xl border border-white/10 bg-[#121517] shadow-xl space-y-5"
          >
            {/* Top row: Target info & feasibility classification badge */}
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-4 border-b border-white/5">
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <h3
                    data-testid="plan-target-company"
                    className="text-lg font-serif italic text-[#f0ece2]"
                  >
                    {plan.targetCompanyName}
                  </h3>
                  <span
                    data-testid="plan-profile-status-badge"
                    className={`px-2 py-0.5 rounded text-[10px] font-mono border uppercase tracking-wider ${
                      plan.companyProfileStatus === 'verified'
                        ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300'
                        : 'border-white/10 bg-white/5 text-[#9b9e9b]'
                    }`}
                  >
                    {plan.companyProfileStatus}
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-3 text-xs text-[#9b9e9b]">
                  <span>
                    Role: <strong className="text-[#f0ece2]">{activeGoal?.targetRole || 'Software Engineer'}</strong>
                  </span>
                  <span>•</span>
                  <span>
                    Assessment: <span className="capitalize">{activeGoal?.assessmentType ? activeGoal.assessmentType.replace('_', ' ') : 'Online Assessment'}</span>
                  </span>
                  <span>•</span>
                  <span>
                    Target Date: <strong className="text-[#f0ece2] font-mono">{activeGoal?.deadlineDate}</strong>
                  </span>
                </div>
              </div>

              {/* Feasibility Classification Badge */}
              <div className="flex flex-col items-start md:items-end gap-1">
                {(() => {
                  const feas = getFeasibilityBadge(plan.feasibility);
                  return (
                    <span
                      data-testid="plan-feasibility-badge"
                      className={`px-3 py-1 rounded-lg text-xs font-mono font-medium border uppercase tracking-wider ${feas.badgeClass}`}
                    >
                      {feas.label}
                    </span>
                  );
                })()}
                <span className="text-[11px] text-[#9b9e9b] font-mono">
                  Feasibility Ratio: {typeof plan.feasibilityRatio === 'number' ? plan.feasibilityRatio.toFixed(2) : '1.00'}x
                </span>
              </div>
            </div>

            {/* Middle row: Time Budget & Schedule Capacity Stats */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
              <div className="p-3 rounded-xl bg-white/[0.02] border border-white/5">
                <span className="text-[10px] font-mono uppercase tracking-wider text-[#9b9e9b] block mb-0.5">
                  Calendar Window
                </span>
                <span
                  data-testid="plan-calendar-days"
                  className="text-base font-medium text-[#f0ece2] font-mono"
                >
                  {plan.calendarDaysRemaining} days
                </span>
                <span className="text-[10px] text-[#6d726e] block mt-0.5">
                  ({plan.activeStudyDays} study days)
                </span>
              </div>

              <div className="p-3 rounded-xl bg-white/[0.02] border border-white/5">
                <span className="text-[10px] font-mono uppercase tracking-wider text-[#9b9e9b] block mb-0.5">
                  Available Capacity
                </span>
                <span
                  data-testid="plan-available-hours"
                  className="text-base font-medium text-emerald-400 font-mono"
                >
                  {typeof plan.totalStudyHoursAvailable === 'number'
                    ? plan.totalStudyHoursAvailable.toFixed(1)
                    : '0.0'}{' '}
                  hrs
                </span>
                <span className="text-[10px] text-[#6d726e] block mt-0.5">
                  {activeGoal?.dailyStudyHours || 1.5}h / day ({activeGoal?.studyDaysPerWeek || 5}d/wk)
                </span>
              </div>

              <div className="p-3 rounded-xl bg-white/[0.02] border border-white/5">
                <span className="text-[10px] font-mono uppercase tracking-wider text-[#9b9e9b] block mb-0.5">
                  Curriculum Demand
                </span>
                <span
                  data-testid="plan-required-hours"
                  className="text-base font-medium text-amber-400 font-mono"
                >
                  {typeof plan.estimatedHoursRequired === 'number'
                    ? plan.estimatedHoursRequired.toFixed(1)
                    : '0.0'}{' '}
                  hrs
                </span>
                <span className="text-[10px] text-[#6d726e] block mt-0.5">
                  Estimated required effort
                </span>
              </div>

              <div className="p-3 rounded-xl bg-white/[0.02] border border-white/5">
                <span className="text-[10px] font-mono uppercase tracking-wider text-[#9b9e9b] block mb-0.5">
                  Scheduled Tasks
                </span>
                <span
                  data-testid="plan-agenda-count"
                  className="text-base font-medium text-[#c0a77e] font-mono"
                >
                  {flattenedTasks.length} practice units
                </span>
                <span className="text-[10px] text-[#6d726e] block mt-0.5">
                  {plan.weeklyMilestones?.length || 0} weekly milestones
                </span>
                <p
                  data-testid="scheduled-units-explanation"
                  className="text-[10px] text-[#9b9e9b]/80 mt-1.5 leading-snug"
                >
                  Scheduled practice units include new problems and spaced-review sessions fitted to your study capacity; this total may differ from unique problem counts or high-level curriculum targets.
                </p>
              </div>
            </div>

            {/* Feasibility Explanation Banner */}
            <div
              data-testid="plan-feasibility-notice"
              className={`p-3.5 rounded-xl border text-xs flex items-start gap-3 ${
                plan.feasibility === 'triage_insufficient'
                  ? 'border-rose-500/30 bg-rose-500/10 text-rose-300'
                  : plan.feasibility === 'compressed_tight'
                  ? 'border-amber-500/30 bg-amber-500/10 text-amber-300'
                  : 'border-[#c0a77e]/20 bg-[#c0a77e]/5 text-[#f0ece2]'
              }`}
            >
              {plan.feasibility === 'triage_insufficient' ? (
                <ShieldAlert size={16} className="text-rose-400 shrink-0 mt-0.5" />
              ) : (
                <Info size={16} className="text-[#c0a77e] shrink-0 mt-0.5" />
              )}
              <div className="space-y-0.5">
                <strong className="font-semibold block text-xs">
                  {plan.feasibility === 'triage_insufficient'
                    ? 'Preparation Capacity Limitation'
                    : 'Schedule Feasibility Assessment'}
                </strong>
                <p className="text-[11px] leading-relaxed opacity-90">
                  {plan.feasibilityNotice}
                </p>
              </div>
            </div>
          </article>

          {/* Unassessed Baseline Notice if student has zero mastery evidence */}
          {plan.readiness &&
            (plan.readiness.curriculumCoverageRate === 0 || plan.readiness.curriculumCoverageRate === null) &&
            (plan.readiness.foundationalMasteryRate === 0 || plan.readiness.foundationalMasteryRate === null) &&
            plan.readiness.independentRetentionRate === null && (
              <div
                data-testid="unassessed-skills-notice"
                className="p-4 rounded-xl border border-cyan-500/20 bg-cyan-500/5 text-xs text-cyan-300 flex items-start gap-3"
              >
                <Info size={16} className="text-cyan-400 shrink-0 mt-0.5" />
                <div className="space-y-1">
                  <strong className="font-semibold block text-cyan-200">
                    Initial Planning Baseline (Unassessed Skills)
                  </strong>
                  <p className="text-[11px] text-cyan-300/90 leading-relaxed">
                    You currently have no recorded practice evidence. All skills begin at unassessed baseline priors (P(L) = 0.10). As you solve problems and record cognitive outcomes, Bayesian Knowledge Tracing will continuously update your true mastery and automatically adapt this schedule.
                  </p>
                </div>
              </div>
            )}

          {/* Section 2: Defensible Readiness Metrics */}
          {plan.readiness && (
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-mono uppercase tracking-wider text-[#9b9e9b]">
                  Objective Preparation Readiness Metrics
                </h3>
                <span className="text-[11px] text-[#6d726e]">
                  No fabricated probability or placement guarantees
                </span>
              </div>

              <div
                data-testid="plan-readiness-grid"
                className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3"
              >
                {/* Metric 1: Curriculum Coverage Rate */}
                <div className="p-4 rounded-xl border border-white/5 bg-[#121517] shadow-amber-sm space-y-1.5 flex flex-col justify-between">
                  <div>
                    <div className="flex items-center justify-between">
                      <span className="text-[10px] font-mono uppercase tracking-wider text-[#9b9e9b]">
                        Curriculum Coverage
                      </span>
                      <span className="text-[10px] font-mono text-[#c0a77e]">CCR</span>
                    </div>
                    <div
                      data-testid="metric-ccr"
                      className="text-2xl font-serif italic text-[#f0ece2] my-1"
                    >
                      {formatMetricPercentage(plan.readiness.curriculumCoverageRate)}
                    </div>
                  </div>
                  <p className="text-[10px] text-[#6d726e] leading-snug">
                    High-yield company skills with demonstrated foundational mastery (P(L) ≥ 0.85).
                  </p>
                </div>

                {/* Metric 2: Foundational Mastery Rate */}
                <div className="p-4 rounded-xl border border-white/5 bg-[#121517] shadow-amber-sm space-y-1.5 flex flex-col justify-between">
                  <div>
                    <div className="flex items-center justify-between">
                      <span className="text-[10px] font-mono uppercase tracking-wider text-[#9b9e9b]">
                        Foundational Mastery
                      </span>
                      <span className="text-[10px] font-mono text-[#c0a77e]">FMR</span>
                    </div>
                    <div
                      data-testid="metric-fmr"
                      className="text-2xl font-serif italic text-[#f0ece2] my-1"
                    >
                      {formatMetricPercentage(plan.readiness.foundationalMasteryRate)}
                    </div>
                  </div>
                  <p className="text-[10px] text-[#6d726e] leading-snug">
                    Mastery rate across core prerequisite algorithmic competencies.
                  </p>
                </div>

                {/* Metric 3: Schedule Adherence Rate */}
                <div className="p-4 rounded-xl border border-white/5 bg-[#121517] shadow-amber-sm space-y-1.5 flex flex-col justify-between">
                  <div>
                    <div className="flex items-center justify-between">
                      <span className="text-[10px] font-mono uppercase tracking-wider text-[#9b9e9b]">
                        Schedule Adherence
                      </span>
                      <span className="text-[10px] font-mono text-[#c0a77e]">SAR</span>
                    </div>
                    <div
                      data-testid="metric-sar"
                      className="text-2xl font-serif italic text-[#f0ece2] my-1"
                    >
                      {formatMetricPercentage(plan.readiness.scheduleAdherenceRate)}
                    </div>
                  </div>
                  <p className="text-[10px] text-[#6d726e] leading-snug">
                    Scheduled daily practice units successfully completed to date.
                  </p>
                </div>

                {/* Metric 4: Independent Retention Rate */}
                <div className="p-4 rounded-xl border border-white/5 bg-[#121517] shadow-amber-sm space-y-1.5 flex flex-col justify-between">
                  <div>
                    <div className="flex items-center justify-between">
                      <span className="text-[10px] font-mono uppercase tracking-wider text-[#9b9e9b]">
                        Independent Retention
                      </span>
                      <span className="text-[10px] font-mono text-[#c0a77e]">IRR</span>
                    </div>
                    <div
                      data-testid="metric-irr"
                      className="text-2xl font-serif italic text-[#f0ece2] my-1"
                    >
                      {plan.readiness.independentRetentionRate !== null &&
                      plan.readiness.independentRetentionRate !== undefined
                        ? `${(plan.readiness.independentRetentionRate * 100).toFixed(0)}%`
                        : 'N/A'}
                    </div>
                  </div>
                  <p className="text-[10px] text-[#6d726e] leading-snug">
                    {plan.readiness.independentRetentionRate !== null &&
                    plan.readiness.independentRetentionRate !== undefined
                      ? 'Unassisted recall success across spaced review problems.'
                      : 'Requires ≥ 3 unassisted attempts across spaced review items.'}
                  </p>
                </div>

                {/* Metric 5: Preparation Plan Progress */}
                <div className="p-4 rounded-xl border border-white/5 bg-[#121517] shadow-amber-sm space-y-1.5 flex flex-col justify-between">
                  <div>
                    <div className="flex items-center justify-between">
                      <span className="text-[10px] font-mono uppercase tracking-wider text-[#9b9e9b]">
                        Plan Progress
                      </span>
                      <span className="text-[10px] font-mono text-[#c0a77e]">PPP</span>
                    </div>
                    <div
                      data-testid="metric-ppp"
                      className="text-2xl font-serif italic text-[#f0ece2] my-1"
                    >
                      {formatMetricPercentage(plan.readiness.preparationPlanProgress)}
                    </div>
                  </div>
                  <p className="text-[10px] text-[#6d726e] leading-snug">
                    Overall progress across planned preparation roadmap units.
                  </p>
                </div>
              </div>

              {/* Evidence summary footer */}
              {plan.readiness.evidenceSummary && (
                <p
                  data-testid="plan-evidence-summary"
                  className="text-[11px] text-[#9b9e9b] font-mono pl-1"
                >
                  Evidence Summary: {plan.readiness.evidenceSummary}
                </p>
              )}
            </div>
          )}

          {/* Section 3: Weekly Preparation Milestones */}
          <div className="space-y-3">
            <h3 className="text-xs font-mono uppercase tracking-wider text-[#9b9e9b]">
              Weekly Milestones Roadmap
            </h3>

            {!plan.weeklyMilestones || plan.weeklyMilestones.length === 0 ? (
              <div className="p-6 rounded-xl border border-white/5 bg-[#121517] text-center text-xs text-[#9b9e9b]">
                No weekly milestones scheduled. The configured deadline is within the immediate practice window.
              </div>
            ) : (
              <div
                data-testid="plan-milestones-list"
                className="grid grid-cols-1 md:grid-cols-2 gap-4"
              >
                {plan.weeklyMilestones.map((m) => {
                  const phase = getPhaseBadge(m.phase);
                  const allocatedHours =
                    typeof m.allocatedHours === 'number'
                      ? m.allocatedHours
                      : typeof m.targetStudyHours === 'number'
                      ? m.targetStudyHours
                      : 0;
                  const objective =
                    m.milestoneObjective || m.pedagogicalObjective || 'Weekly Milestone Objective';
                  const taskCount =
                    typeof m.requiredTasksCount === 'number'
                      ? m.requiredTasksCount
                      : Array.isArray(m.primarySkills)
                      ? m.primarySkills.length * 2
                      : 0;

                  return (
                    <article
                      key={`milestone_${m.weekNumber}`}
                      data-testid={`milestone-card-${m.weekNumber}`}
                      className="p-5 rounded-xl border border-white/10 bg-[#121517] shadow-md hover:border-[#c0a77e]/50 hover:-translate-y-0.5 transition-all space-y-3"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <span className="px-2 py-0.5 rounded text-[11px] font-mono font-medium border border-[#c0a77e]/30 bg-[#c0a77e]/10 text-[#f0ece2]">
                            Week {m.weekNumber}
                          </span>
                        </div>
                        <span
                          className={`px-2 py-0.5 rounded text-[10px] font-mono border uppercase tracking-wider ${phase.badgeClass}`}
                        >
                          {phase.label}
                        </span>
                      </div>

                      <p className="text-xs text-[#f0ece2] leading-relaxed">
                        {objective}
                      </p>

                      <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-white/5 text-[11px] text-[#9b9e9b]">
                        <div className="flex items-center gap-3">
                          <span className="font-mono">
                            Target: <strong className="text-[#f0ece2]">{allocatedHours.toFixed(1)}h</strong>
                          </span>
                          <span>•</span>
                          <span className="font-mono">
                            Tasks: <strong className="text-[#f0ece2]">{taskCount}</strong>
                          </span>
                        </div>

                        {/* Primary skill tags */}
                        {Array.isArray(m.primarySkills) && (
                          <div className="flex flex-wrap items-center gap-1">
                            {m.primarySkills.map((skId) => {
                              const skill = SEED_SKILL_MAP.get(skId);
                              return (
                                <span
                                  key={skId}
                                  className="px-1.5 py-0.5 rounded text-[10px] font-mono bg-white/5 border border-white/5 text-[#9b9e9b]"
                                  title={skill?.name || skId}
                                >
                                  {skill?.name || skId.replace('skill_', '').replace('_', ' ')}
                                </span>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </div>

          {/* Section 4: Daily Practice Agenda */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-xs font-mono uppercase tracking-wider text-[#9b9e9b]">
                  Scheduled Practice Agenda
                </h3>
                <p className="text-[11px] text-[#6d726e]">
                  Problems prioritized by Bayesian skill deficiency and company profile relevance.
                </p>
              </div>
              <span className="text-xs font-mono text-[#c0a77e]">
                {flattenedTasks.filter((t) => t.completed).length} / {flattenedTasks.length} Completed
              </span>
            </div>

            {flattenedTasks.length === 0 ? (
              <div
                data-testid="daily-agenda-empty"
                className="py-10 px-6 rounded-xl border border-white/5 bg-[#121517] text-center space-y-2"
              >
                <Layers size={22} className="text-[#6d726e] mx-auto" />
                <h4 className="text-sm font-medium text-[#f0ece2]">No Practice Units Scheduled</h4>
                <p className="text-xs text-[#9b9e9b] max-w-md mx-auto">
                  You are all caught up for today! Additional problems will be sequenced as your assessment deadline approaches.
                </p>
              </div>
            ) : (
              <div data-testid="daily-agenda-list" className="space-y-2.5">
                {flattenedTasks.map((task) => {
                  const seedProblem = SEED_PROBLEM_MAP.get(task.problemId);
                  const title = seedProblem?.title || task.problemTitle || task.problemId;
                  const difficulty = (seedProblem?.difficulty || task.difficulty || 'medium') as ProblemDifficulty;
                  const skill = SEED_SKILL_MAP.get(task.skillId);
                  const isCurrentActive = activeProblemId === task.problemId;
                  const purposeBadge = getPedagogicalPurposeBadge(task.pedagogicalPurpose);

                  return (
                    <article
                      key={task.id}
                      data-testid={`agenda-task-${task.id}`}
                      className={`p-4 rounded-xl border transition-all flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                        task.completed
                          ? 'border-emerald-500/20 bg-emerald-500/[0.03] opacity-80 shadow-sm'
                          : isCurrentActive
                          ? 'border-[#c0a77e]/50 bg-[#c0a77e]/10 shadow-amber-md'
                          : 'border-white/5 bg-[#121517] hover:border-white/10 shadow-amber-sm hover:shadow-amber-md'
                      }`}
                    >
                      <div className="flex items-start gap-3">
                        {task.completed ? (
                          <div className="w-7 h-7 rounded-lg bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center text-emerald-400 shrink-0 mt-0.5">
                            <CheckCircle2 size={15} />
                          </div>
                        ) : (
                          <div className="w-7 h-7 rounded-lg bg-white/5 border border-white/10 flex items-center justify-center text-[#c0a77e] shrink-0 mt-0.5">
                            <BookOpen size={15} />
                          </div>
                        )}

                        <div className="space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-xs font-medium text-[#f0ece2]">
                              {title}
                            </span>
                            <span
                              className={`px-2 py-0.5 rounded text-[10px] font-mono uppercase tracking-wider border capitalize ${getDifficultyBadgeClass(
                                difficulty
                              )}`}
                            >
                              {difficulty}
                            </span>
                            {purposeBadge && (
                              <span
                                data-testid={`task-pedagogical-purpose-${task.id}`}
                                className={`px-2 py-0.5 rounded text-[10px] font-mono border tracking-wider ${purposeBadge.badgeClass}`}
                              >
                                {purposeBadge.label}
                              </span>
                            )}
                            <span className="text-[10px] font-mono text-[#9b9e9b] bg-white/5 px-2 py-0.5 rounded border border-white/5">
                              ~{task.estimatedMinutes} min
                            </span>
                          </div>

                          <div className="flex flex-wrap items-center gap-2 text-[11px] text-[#9b9e9b]">
                            <span>
                              Target Skill:{' '}
                              <strong className="text-[#f0ece2]/80">
                                {skill?.name || task.skillId.replace('skill_', '').replace('_', ' ')}
                              </strong>
                            </span>
                            <span>•</span>
                            <span className="font-mono text-[10px] text-[#6d726e]">
                              Day {task.dayNumber}
                            </span>
                          </div>
                        </div>
                      </div>

                      {/* Action or Completed Badge */}
                      <div className="shrink-0 self-end sm:self-center">
                        {task.completed ? (
                          <span
                            data-testid={`task-completed-badge-${task.id}`}
                            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-mono text-emerald-300 bg-emerald-500/10 border border-emerald-500/20"
                          >
                            <CheckCircle size={13} />
                            <span>Completed</span>
                          </span>
                        ) : isCurrentActive ? (
                          <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-mono text-[#c0a77e] bg-[#c0a77e]/15 border border-[#c0a77e]/30">
                            <span>In Progress</span>
                          </span>
                        ) : (
                          <button
                            type="button"
                            onClick={() => handleProblemClick(task.problemId)}
                            data-testid={`practice-task-btn-${task.id}`}
                            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-medium bg-[#c0a77e] text-[#0a0c0d] hover:bg-[#d4bc94] transition-all cursor-pointer shadow-amber-button hover:shadow-amber-button-hover active:translate-y-0.5"
                          >
                            <Play size={12} className="fill-current" />
                            <span>Practice</span>
                          </button>
                        )}
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </div>

          {/* Section 5: Catalog Limitations Disclaimers */}
          {plan.catalogLimitations && plan.catalogLimitations.length > 0 && (
            <div
              data-testid="plan-catalog-limitations"
              className="p-4 rounded-xl border border-white/5 bg-white/[0.02] text-xs space-y-2"
            >
              <div className="flex items-center gap-2 text-[#9b9e9b]">
                <Info size={14} className="text-[#c0a77e]" />
                <span className="font-semibold text-[#f0ece2]">
                  Curated Catalog Coverage Notice
                </span>
              </div>
              <p className="text-[11px] text-[#9b9e9b] leading-relaxed">
                The current curated problem catalog contains limited eligible practice items for {plan.catalogLimitations.length} target skills ({plan.catalogLimitations.join(', ')}). The planning engine schedules available items without fabricating unverified problems.
              </p>
            </div>
          )}
        </div>
      )}

      {/* Goal Setup & Update Modal */}
      <PreparationGoalModal
        isOpen={isGoalModalOpen}
        onClose={() => setIsGoalModalOpen(false)}
        onGoalSaved={handleGoalSaved}
        currentGoal={activeGoal}
      />
    </section>
  );
};
