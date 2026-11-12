"""Domain schemas, request models, and response envelopes for the Assessment Simulator."""
from enum import Enum
from typing import Any, Dict, List, Optional
from pydantic import BaseModel, ConfigDict, Field, model_validator

from backend.app.schemas.attempt import AIAssistanceLevel, SubmissionOutcome


class AssessmentStatus(str, Enum):
    """Lifecycle status of a timed coding assessment session."""
    IN_PROGRESS = "in_progress"
    COMPLETED = "completed"
    ABANDONED = "abandoned"
    EXPIRED = "expired"


class AssessmentFormatPreset(str, Enum):
    """Sensible assessment duration and problem-count presets."""
    QUICK_DIAGNOSTIC = "quick_diagnostic"      # 30 min, 1 problem
    STANDARD_OA = "standard_oa"                # 60 min, 2 problems
    COMPREHENSIVE_ROUND = "comprehensive"       # 90 min, 3 problems
    CUSTOM = "custom"


class AssessmentProblemSelection(BaseModel):
    """Metadata describing a selected problem and rationale within an assessment."""
    model_config = ConfigDict(populate_by_name=True)

    problem_id: str = Field(..., alias="problemId")
    problem_title: str = Field(..., alias="problemTitle")
    primary_skill_id: str = Field(..., alias="primarySkillId")
    primary_skill_name: str = Field(..., alias="primarySkillName")
    difficulty: str = Field(..., description="easy, medium, hard")
    normalized_difficulty: float = Field(..., alias="normalizedDifficulty")
    selection_reason: str = Field(..., alias="selectionReason")
    order_index: int = Field(..., alias="orderIndex")


class AssessmentCreateRequest(BaseModel):
    """Request payload to initiate a new timed assessment session."""
    model_config = ConfigDict(extra="forbid", populate_by_name=True)

    title: Optional[str] = Field(
        default=None,
        max_length=120,
        description="Optional assessment title (e.g., 'Amazon OA Simulation')"
    )
    preset: Optional[AssessmentFormatPreset] = Field(
        default=AssessmentFormatPreset.STANDARD_OA,
        description="Standard preset format"
    )
    duration_minutes: Optional[int] = Field(
        default=60,
        alias="durationMinutes",
        ge=15,
        le=180,
        description="Assessment time limit in minutes (15 to 180)"
    )
    problem_count: Optional[int] = Field(
        default=2,
        alias="problemCount",
        ge=1,
        le=5,
        description="Total problems in the assessment (1 to 5)"
    )
    target_company_id: Optional[str] = Field(
        default=None,
        alias="targetCompanyId",
        description="Optional company ID to guide difficulty mix and topic weights"
    )
    target_skill_ids: Optional[List[str]] = Field(
        default=None,
        alias="targetSkillIds",
        description="Optional specific skills to prioritize"
    )
    difficulty_mix: Optional[Dict[str, int]] = Field(
        default=None,
        alias="difficultyMix",
        description="Optional explicit counts per difficulty, e.g. {'easy': 1, 'medium': 1}"
    )


class AssessmentProblemSubmission(BaseModel):
    """Student's self-reported attempt reflection on an individual assessment problem."""
    model_config = ConfigDict(extra="forbid", populate_by_name=True)

    problem_id: str = Field(..., alias="problemId")
    outcome: SubmissionOutcome = Field(..., description="Terminal evaluated outcome")
    active_time_seconds: int = Field(
        ...,
        alias="activeTimeSeconds",
        ge=0,
        description="Active thinking/coding seconds spent on this problem"
    )
    confidence_rating: int = Field(
        ...,
        alias="confidenceRating",
        ge=1,
        le=5,
        description="Self-reported Likert confidence rating (1-5)"
    )
    ai_assistance_level: AIAssistanceLevel = Field(
        default=AIAssistanceLevel.NONE,
        alias="aiAssistanceLevel",
        description="AI assistance disclosure"
    )
    failed_submissions: Optional[int] = Field(
        default=0,
        alias="failedSubmissions",
        ge=0,
        description="Rejected attempts prior to acceptance"
    )
    student_notes: Optional[str] = Field(
        default=None,
        alias="studentNotes",
        max_length=1000,
        description="Reflective notes on approach, edge cases, or hurdles"
    )


class AssessmentCompleteRequest(BaseModel):
    """Optional request payload when completing an assessment session."""
    model_config = ConfigDict(extra="ignore", populate_by_name=True)

    submissions_override: Optional[List[AssessmentProblemSubmission]] = Field(
        default=None,
        alias="submissionsOverride",
        description="Optional explicit submissions override"
    )


class SkillPerformanceItem(BaseModel):
    """Performance summary on a specific knowledge component in the assessment."""
    model_config = ConfigDict(populate_by_name=True)

    skill_id: str = Field(..., alias="skillId")
    skill_name: str = Field(..., alias="skillName")
    total_problems: int = Field(..., alias="totalProblems")
    accepted_problems: int = Field(..., alias="acceptedProblems")
    unassisted_problems: int = Field(..., alias="unassistedProblems")
    requires_remediation: bool = Field(..., alias="requiresRemediation")


class AssessmentSummary(BaseModel):
    """Objective, un-fabricated performance summary produced upon assessment completion."""
    model_config = ConfigDict(populate_by_name=True)

    total_problems: int = Field(..., alias="totalProblems")
    attempted_problems: int = Field(..., alias="attemptedProblems")
    completed_problems: int = Field(..., alias="completedProblems")
    accepted_count: int = Field(..., alias="acceptedCount")
    unsuccessful_count: int = Field(..., alias="unsuccessfulCount")
    unattempted_count: int = Field(..., alias="unattemptedCount")
    total_time_spent_seconds: int = Field(..., alias="totalTimeSpentSeconds")
    average_time_per_problem_seconds: float = Field(..., alias="averageTimePerProblemSeconds")
    independent_count: int = Field(..., alias="independentCount")
    ai_assisted_count: int = Field(..., alias="aiAssistedCount")
    is_time_expired: bool = Field(..., alias="isTimeExpired")
    difficulty_breakdown: Dict[str, Dict[str, int]] = Field(
        ...,
        alias="difficultyBreakdown",
        description="Breakdown per difficulty, e.g. {'easy': {'total': 1, 'accepted': 1}}"
    )
    skill_breakdown: List[SkillPerformanceItem] = Field(..., alias="skillBreakdown")
    confidence_distribution: Dict[str, int] = Field(
        ...,
        alias="confidenceDistribution",
        description="Frequency distribution of ratings 1-5"
    )
    weak_skills_identified: List[str] = Field(
        ...,
        alias="weakSkillsIdentified",
        description="List of skill IDs flagged for follow-up review"
    )
    evidence_statement: str = Field(
        ...,
        alias="evidenceStatement",
        description="Honest description of observable performance without fabricated pass probability"
    )


class AssessmentResponse(BaseModel):
    """Full representation of a timed coding assessment session."""
    model_config = ConfigDict(populate_by_name=True)

    id: str
    student_id: str = Field(..., alias="studentId")
    title: str
    status: AssessmentStatus
    preset: Optional[str] = None
    target_company_id: Optional[str] = Field(default=None, alias="targetCompanyId")
    duration_minutes: int = Field(..., alias="durationMinutes")
    started_at: str = Field(..., alias="startedAt")
    expires_at: str = Field(..., alias="expiresAt")
    completed_at: Optional[str] = Field(default=None, alias="completedAt")
    problem_ids: List[str] = Field(..., alias="problemIds")
    problem_selections: List[AssessmentProblemSelection] = Field(..., alias="problemSelections")
    submitted_problem_ids: List[str] = Field(default_factory=list, alias="submittedProblemIds")
    summary: Optional[AssessmentSummary] = None
    created_at: str = Field(..., alias="createdAt")
    updated_at: str = Field(..., alias="updatedAt")


class AssessmentListResponse(BaseModel):
    """Paginated collection of assessment sessions for history review."""
    model_config = ConfigDict(populate_by_name=True)

    items: List[AssessmentResponse]
    total: int
    offset: int
    limit: int

