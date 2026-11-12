/**
 * Student preparation goal and deadline-aware planning TypeScript definitions.
 *
 * Aligned with Phase 15D FastAPI backend schemas and SQLite persistence models.
 */

export type AssessmentType =
  | 'online_assessment'
  | 'technical_screen'
  | 'onsite_interview'
  | 'diagnostic_baseline'
  | 'unspecified';

export type GoalStatus = 'active' | 'paused' | 'completed' | 'abandoned';

export type TimeFeasibility =
  | 'expanded_buffer'
  | 'balanced_adequate'
  | 'compressed_tight'
  | 'triage_insufficient';

export type MilestonePhase =
  | 'foundation_scaffolding'
  | 'core_gap_remediation'
  | 'fluency_and_review'
  | 'simulation_and_revision';

export interface StudentPreparationGoalCreatePayload {
  targetCompanyId?: string;
  targetRole?: string;
  assessmentType?: AssessmentType;
  deadlineDate: string; // ISO format YYYY-MM-DD
  dailyStudyHours?: number; // 0.5 to 8.0
  studyDaysPerWeek?: number; // 1 to 7
}

export interface StudentPreparationGoal {
  id: string;
  studentId: string;
  targetCompanyId?: string | null;
  targetRole: string;
  assessmentType: AssessmentType;
  deadlineDate: string; // ISO format YYYY-MM-DD
  dailyStudyHours: number;
  studyDaysPerWeek: number;
  status: GoalStatus;
  createdAt: string;
  updatedAt: string;
}

export interface DailyTaskItem {
  problemId: string;
  problemTitle: string;
  primarySkillId: string;
  difficulty: string;
  estimatedMinutes: number;
  pedagogicalPurpose: string;
  isCompleted?: boolean;
}

export interface DailyPracticeUnit {
  dayIndex: number;
  plannedDate?: string | null;
  phase: MilestonePhase;
  focusSkillId: string;
  focusSkillName: string;
  allocatedMinutes: number;
  tasks: DailyTaskItem[];
  isRestDay?: boolean;
  // Optional flat task properties for backwards compatibility
  id?: string;
  problemId?: string;
  problemTitle?: string;
  skillId?: string;
  difficulty?: string;
  estimatedMinutes?: number;
  completed?: boolean;
  dayNumber?: number;
}

export interface WeeklyMilestone {
  weekNumber: number;
  phase: MilestonePhase;
  primarySkills: string[];
  allocatedHours: number;
  milestoneObjective: string;
  // Optional aliases for display flexibility
  targetStudyHours?: number;
  requiredTasksCount?: number;
  pedagogicalObjective?: string;
}

export interface ReadinessMetrics {
  curriculumCoverageRate: number | null;
  foundationalMasteryRate: number | null;
  scheduleAdherenceRate: number | null;
  independentRetentionRate: number | null;
  preparationPlanProgress: number | null;
  evidenceSummary: string;
}

export interface StudentPreparationPlan {
  goalId: string;
  studentId: string;
  generatedAt: string;
  targetCompanyId?: string | null;
  targetCompanyName: string;
  companyProfileStatus: string;
  calendarDaysRemaining: number;
  activeStudyDays: number;
  totalStudyHoursAvailable: number;
  estimatedHoursRequired: number;
  feasibilityRatio: number;
  feasibility: TimeFeasibility;
  feasibilityNotice: string;
  readiness: ReadinessMetrics;
  weeklyMilestones: WeeklyMilestone[];
  dailyAgenda: DailyPracticeUnit[];
  catalogLimitations: string[];
}
