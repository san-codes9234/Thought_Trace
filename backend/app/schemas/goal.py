"""Student preparation goal and deadline-aware planning schemas.

Defines validated data contracts for student placement goals, weekly milestones,
daily practice units, and transparent preparation readiness metrics.
"""
from datetime import date
from enum import Enum
from typing import List, Optional
from pydantic import BaseModel, ConfigDict, Field, model_validator


class AssessmentType(str, Enum):
    """Format or stage of the technical assessment."""

    ONLINE_ASSESSMENT = "online_assessment"      # Automated coding screen (e.g. HackerRank/CodeSignal)
    TECHNICAL_SCREEN = "technical_screen"        # Live 1:1 screen with engineer (e.g. CoderPad)
    ONSITE_INTERVIEW = "onsite_interview"        # Multi-round technical interview loop
    DIAGNOSTIC_BASELINE = "diagnostic_baseline"  # General self-paced diagnostic track
    UNSPECIFIED = "unspecified"


class GoalStatus(str, Enum):
    """Lifecycle status of a student preparation goal."""

    ACTIVE = "active"          # Currently driving daily planning
    PAUSED = "paused"          # Temporarily suspended by student
    COMPLETED = "completed"    # Target deadline reached or goal finalized
    ABANDONED = "abandoned"    # Replaced by new goal


class TimeFeasibility(str, Enum):
    """Categorical feasibility assessment of available study hours vs curriculum demand."""

    EXPANDED_BUFFER = "expanded_buffer"          # Ratio >= 1.30 (Time provides >= 30% margin)
    BALANCED_ADEQUATE = "balanced_adequate"      # 1.00 <= Ratio < 1.30 (Matches curriculum demand)
    COMPRESSED_TIGHT = "compressed_tight"        # 0.70 <= Ratio < 1.00 (Core prioritized, buffer trimmed)
    TRIAGE_INSUFFICIENT = "triage_insufficient"  # Ratio < 0.70 (Emergency triage: foundational topics only)


class MilestonePhase(str, Enum):
    """Chronological pedagogical phase within the preparation roadmap."""

    FOUNDATION_SCAFFOLDING = "foundation_scaffolding"  # Prerequisite reinforcement
    CORE_GAP_REMEDIATION = "core_gap_remediation"      # High-yield company topic gaps
    FLUENCY_AND_REVIEW = "fluency_and_review"          # Speed, confidence, and mixed practice
    SIMULATION_AND_REVISION = "simulation_and_revision"# Timed sets and spaced retention


class StudentPreparationGoalCreate(BaseModel):
    """Payload to create a new student preparation goal."""

    model_config = ConfigDict(populate_by_name=True)

    target_company_id: Optional[str] = Field(
        default=None,
        alias="targetCompanyId",
        max_length=100,
        description="Reference to curated company profile ID or None for general baseline.",
    )
    target_role: str = Field(
        default="Software Engineer",
        alias="targetRole",
        min_length=2,
        max_length=100,
        description="Target job title or specialization.",
    )
    assessment_type: AssessmentType = Field(
        default=AssessmentType.ONLINE_ASSESSMENT,
        alias="assessmentType",
        description="Categorical assessment format.",
    )
    deadline_date: date = Field(
        ...,
        alias="deadlineDate",
        description="Target interview or assessment date (ISO format YYYY-MM-DD).",
    )
    daily_study_hours: float = Field(
        default=1.5,
        ge=0.5,
        le=8.0,
        alias="dailyStudyHours",
        description="Target daily study hours on active preparation days (0.5 to 8.0 hours).",
    )
    study_days_per_week: int = Field(
        default=5,
        ge=1,
        le=7,
        alias="studyDaysPerWeek",
        description="Active preparation days planned per calendar week (1 to 7).",
    )

    @model_validator(mode="after")
    def validate_deadline_future(self) -> "StudentPreparationGoalCreate":
        """Validate that deadline is strictly in the future and within 1 year."""
        today = date.today()
        if self.deadline_date <= today:
            raise ValueError(
                f"deadlineDate ({self.deadline_date}) must be in the future (after {today})."
            )
        try:
            max_future = today.replace(year=today.year + 1)
        except ValueError:
            # Leap year edge case (Feb 29 -> Feb 28)
            max_future = today.replace(year=today.year + 1, day=28)

        if self.deadline_date > max_future:
            raise ValueError(
                f"deadlineDate ({self.deadline_date}) cannot exceed 1 year in the future."
            )
        return self


class StudentPreparationGoalUpdate(BaseModel):
    """Payload to update an existing student preparation goal."""

    model_config = ConfigDict(populate_by_name=True)

    target_company_id: Optional[str] = Field(default=None, alias="targetCompanyId")
    target_role: Optional[str] = Field(default=None, alias="targetRole", min_length=2, max_length=100)
    assessment_type: Optional[AssessmentType] = Field(default=None, alias="assessmentType")
    deadline_date: Optional[date] = Field(default=None, alias="deadlineDate")
    daily_study_hours: Optional[float] = Field(default=None, ge=0.5, le=8.0, alias="dailyStudyHours")
    study_days_per_week: Optional[int] = Field(default=None, ge=1, le=7, alias="studyDaysPerWeek")
    status: Optional[GoalStatus] = None

    @model_validator(mode="after")
    def validate_update_deadline(self) -> "StudentPreparationGoalUpdate":
        if self.deadline_date is not None:
            today = date.today()
            if self.deadline_date <= today:
                raise ValueError(
                    f"deadlineDate ({self.deadline_date}) must be in the future (after {today})."
                )
        return self


class StudentPreparationGoalResponse(BaseModel):
    """Persisted student preparation goal representation."""

    model_config = ConfigDict(populate_by_name=True)

    id: str = Field(..., description="Unique goal ID (e.g. 'goal_1792336000_a1b2c3d4').")
    student_id: str = Field(..., alias="studentId")
    target_company_id: Optional[str] = Field(default=None, alias="targetCompanyId")
    target_role: str = Field(..., alias="targetRole")
    assessment_type: AssessmentType = Field(..., alias="assessmentType")
    deadline_date: date = Field(..., alias="deadlineDate")
    daily_study_hours: float = Field(..., alias="dailyStudyHours")
    study_days_per_week: int = Field(..., alias="studyDaysPerWeek")
    status: GoalStatus
    created_at: str = Field(..., alias="createdAt")
    updated_at: str = Field(..., alias="updatedAt")


class DailyTaskItem(BaseModel):
    """A scheduled problem practice task within a daily session."""

    model_config = ConfigDict(populate_by_name=True)

    problem_id: str = Field(..., alias="problemId")
    problem_title: str = Field(..., alias="problemTitle")
    primary_skill_id: str = Field(..., alias="primarySkillId")
    difficulty: str
    estimated_minutes: int = Field(..., alias="estimatedMinutes")
    pedagogical_purpose: str = Field(..., alias="pedagogicalPurpose")
    is_completed: bool = Field(default=False, alias="isCompleted")


class DailyPracticeUnit(BaseModel):
    """A scheduled practice session for an individual sequence day."""

    model_config = ConfigDict(populate_by_name=True)

    day_index: int = Field(..., alias="dayIndex", description="1-indexed sequence day.")
    planned_date: Optional[date] = Field(
        default=None,
        alias="plannedDate",
        description="Calendar date if projected, or None if dependent on student pacing.",
    )
    phase: MilestonePhase
    focus_skill_id: str = Field(..., alias="focusSkillId")
    focus_skill_name: str = Field(..., alias="focusSkillName")
    allocated_minutes: int = Field(..., alias="allocatedMinutes")
    tasks: List[DailyTaskItem]
    is_rest_day: bool = Field(default=False, alias="isRestDay")


class WeeklyMilestone(BaseModel):
    """High-level weekly learning objective within the roadmap."""

    model_config = ConfigDict(populate_by_name=True)

    week_number: int = Field(..., alias="weekNumber")
    phase: MilestonePhase
    primary_skills: List[str] = Field(..., alias="primarySkills")
    allocated_hours: float = Field(..., alias="allocatedHours")
    milestone_objective: str = Field(..., alias="milestoneObjective")


class ReadinessMetrics(BaseModel):
    """Honest, multi-dimensional progress and readiness indicators.

    Strictly avoids fabricated hiring probabilities or unverified readiness certifications.
    """

    model_config = ConfigDict(populate_by_name=True)

    curriculum_coverage_rate: Optional[float] = Field(
        default=None,
        alias="curriculumCoverageRate",
        description="Proportion of target curriculum skills with >= 1 evaluated observation [0.0, 1.0].",
    )
    foundational_mastery_rate: Optional[float] = Field(
        default=None,
        alias="foundationalMasteryRate",
        description="Proportion of prerequisite skills with mastery belief P(L) >= 0.70 [0.0, 1.0].",
    )
    schedule_adherence_rate: Optional[float] = Field(
        default=None,
        alias="scheduleAdherenceRate",
        description="Ratio of completed study minutes to planned study minutes [0.0, 1.0].",
    )
    independent_retention_rate: Optional[float] = Field(
        default=None,
        alias="independentRetentionRate",
        description="Proportion of accepted attempts completed without AI assistance [0.0, 1.0].",
    )
    preparation_plan_progress: Optional[float] = Field(
        default=None,
        alias="preparationPlanProgress",
        description="Proportion of scheduled practice tasks completed in active plan [0.0, 1.0].",
    )
    evidence_summary: str = Field(
        ...,
        alias="evidenceSummary",
        description="Plain-text summary explaining readiness indicators.",
    )


class StudentPreparationPlanResponse(BaseModel):
    """Generated explainable preparation roadmap for a student."""

    model_config = ConfigDict(populate_by_name=True)

    goal_id: str = Field(..., alias="goalId")
    student_id: str = Field(..., alias="studentId")
    generated_at: str = Field(..., alias="generatedAt")
    target_company_id: Optional[str] = Field(default=None, alias="targetCompanyId")
    target_company_name: str = Field(..., alias="targetCompanyName")
    company_profile_status: str = Field(..., alias="companyProfileStatus")
    calendar_days_remaining: int = Field(..., alias="calendarDaysRemaining")
    active_study_days: int = Field(..., alias="activeStudyDays")
    total_study_hours_available: float = Field(..., alias="totalStudyHoursAvailable")
    estimated_hours_required: float = Field(..., alias="estimatedHoursRequired")
    feasibility_ratio: float = Field(..., alias="feasibilityRatio")
    feasibility: TimeFeasibility
    feasibility_notice: str = Field(..., alias="feasibilityNotice")
    readiness: ReadinessMetrics
    weekly_milestones: List[WeeklyMilestone] = Field(..., alias="weeklyMilestones")
    daily_agenda: List[DailyPracticeUnit] = Field(..., alias="dailyAgenda")
    catalog_limitations: List[str] = Field(
        default_factory=list,
        alias="catalogLimitations",
        description="Transparent disclosures of topics where catalog problem count is limited.",
    )
