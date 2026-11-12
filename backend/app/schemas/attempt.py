"""Student attempt domain schemas, request validators, and response envelopes."""
from enum import Enum
from typing import Any, Dict, List, Optional
from pydantic import BaseModel, ConfigDict, Field, model_validator


class AttemptStatus(str, Enum):
    IN_PROGRESS = "in_progress"
    COMPLETED = "completed"
    ABANDONED = "abandoned"
    INTERRUPTED = "interrupted"


class SubmissionOutcome(str, Enum):
    ACCEPTED = "accepted"
    WRONG_ANSWER = "wrong_answer"
    TIME_LIMIT_EXCEEDED = "time_limit_exceeded"
    MEMORY_LIMIT_EXCEEDED = "memory_limit_exceeded"
    RUNTIME_ERROR = "runtime_error"
    UNVERIFIED = "unverified"
    UNKNOWN = "unknown"


class AIAssistanceLevel(str, Enum):
    NONE = "none"
    CONCEPTUAL_HINT = "conceptual_hint"
    SYNTAX_DEBUGGING = "syntax_debugging"
    PARTIAL_SOLUTION = "partial_solution"
    FULL_SOLUTION_GENERATED = "full_solution_generated"


class AttemptProvenance(str, Enum):
    SELF_REPORTED = "self_reported"
    PLATFORM_VERIFIED = "platform_verified"


class AttemptEventType(str, Enum):
    STARTED = "started"
    PAUSED = "paused"
    RESUMED = "resumed"
    SUBMITTED = "submitted"
    COMPLETED = "completed"
    ABANDONED = "abandoned"


class AttemptEventSchema(BaseModel):
    """Event log record for session lifecycle transitions."""

    model_config = ConfigDict(populate_by_name=True)

    id: str = Field(..., min_length=1, max_length=100)
    attempt_id: str = Field(..., alias="attemptId", min_length=1, max_length=100)
    event_type: AttemptEventType = Field(..., alias="eventType")
    timestamp: str = Field(..., description="UTC ISO 8601 timestamp")
    payload: Optional[Dict[str, Any]] = None


class AttemptCreateRequest(BaseModel):
    """Payload to initiate a new student attempt session.

    Enforces that:
    1. Only problemId and optional assessmentProfileId can be provided by the client.
    2. Authoritative identity (studentId) and IDs are strictly rejected if supplied.
    """

    model_config = ConfigDict(extra="forbid", populate_by_name=True)

    problem_id: str = Field(..., alias="problemId", min_length=1, max_length=100)
    assessment_profile_id: Optional[str] = Field(
        default=None, alias="assessmentProfileId", max_length=100
    )


class AttemptUpdateRequest(BaseModel):
    """Payload to record progress, update timings, or submit final completion evidence.

    Enforces that:
    1. Unexpected client-provided fields (like studentId, id, startedAt) are strictly rejected.
    2. activeTimeSeconds <= elapsedTimeSeconds when both are provided.
    3. Completed status requires a verified or concrete outcome (not 'unverified').
    4. In-progress status cannot specify terminal evaluated outcomes (accepted or wrong_answer).
    5. Incomplete or abandoned attempts are not coerced to incorrect answers.
    """

    model_config = ConfigDict(extra="forbid", populate_by_name=True)

    status: Optional[AttemptStatus] = None
    outcome: Optional[SubmissionOutcome] = None
    elapsed_time_seconds: Optional[int] = Field(
        default=None, alias="elapsedTimeSeconds", ge=0, description="Total wall-clock seconds"
    )
    active_time_seconds: Optional[int] = Field(
        default=None, alias="activeTimeSeconds", ge=0, description="Active thinking/coding seconds"
    )
    failed_submissions: Optional[int] = Field(
        default=None,
        alias="failedSubmissions",
        ge=0,
        description="Self-reported rejected submission count. 0 = first try; None = unknown",
    )
    confidence_rating: Optional[int] = Field(
        default=None,
        alias="confidenceRating",
        ge=1,
        le=5,
        description="Self-reported Likert confidence rating (1-5)",
    )
    perceived_difficulty_rating: Optional[int] = Field(
        default=None,
        alias="perceivedDifficultyRating",
        ge=1,
        le=5,
        description="Self-reported Likert perceived difficulty (1-5)",
    )
    ai_assistance_level: Optional[AIAssistanceLevel] = Field(
        default=None, alias="aiAssistanceLevel"
    )
    ai_assistance_notes: Optional[str] = Field(
        default=None, alias="aiAssistanceNotes", max_length=500
    )
    student_notes: Optional[str] = Field(
        default=None, alias="studentNotes", max_length=1000
    )

    @model_validator(mode="after")
    def validate_domain_invariants(self) -> "AttemptUpdateRequest":
        # Time invariant: active time cannot exceed elapsed time when both are supplied
        if (
            self.active_time_seconds is not None
            and self.elapsed_time_seconds is not None
            and self.active_time_seconds > self.elapsed_time_seconds
        ):
            raise ValueError(
                f"activeTimeSeconds ({self.active_time_seconds}) cannot exceed "
                f"elapsedTimeSeconds ({self.elapsed_time_seconds})"
            )

        # Completion invariant: completed attempt must have a concrete evaluated outcome
        if self.status == AttemptStatus.COMPLETED:
            if self.outcome is None:
                raise ValueError("Transitioning attempt to 'completed' requires an explicit evaluated outcome")
            if self.outcome == SubmissionOutcome.UNVERIFIED:
                raise ValueError("Completed attempt outcome cannot be 'unverified'")

        # In-progress invariant: in-progress attempts cannot declare final evaluated outcomes
        if self.status == AttemptStatus.IN_PROGRESS:
            if self.outcome is not None and self.outcome != SubmissionOutcome.UNVERIFIED:
                raise ValueError(
                    "In-progress attempts cannot have a final evaluated outcome (accepted or wrong_answer)"
                )

        return self


class AttemptResponse(BaseModel):
    """Authoritative representation of a student coding attempt session."""

    model_config = ConfigDict(populate_by_name=True)

    id: str = Field(..., min_length=1, max_length=100)
    student_id: str = Field(..., alias="studentId", min_length=1, max_length=100)
    problem_id: str = Field(..., alias="problemId", min_length=1, max_length=100)
    assessment_profile_id: Optional[str] = Field(default=None, alias="assessmentProfileId")
    status: AttemptStatus
    outcome: SubmissionOutcome
    elapsed_time_seconds: int = Field(..., alias="elapsedTimeSeconds", ge=0)
    active_time_seconds: Optional[int] = Field(default=None, alias="activeTimeSeconds")
    failed_submissions: Optional[int] = Field(default=None, alias="failedSubmissions")
    confidence_rating: Optional[int] = Field(default=None, alias="confidenceRating")
    perceived_difficulty_rating: Optional[int] = Field(
        default=None, alias="perceivedDifficultyRating"
    )
    ai_assistance_level: AIAssistanceLevel = Field(
        default=AIAssistanceLevel.NONE, alias="aiAssistanceLevel"
    )
    ai_assistance_notes: Optional[str] = Field(default=None, alias="aiAssistanceNotes")
    provenance: AttemptProvenance = Field(default=AttemptProvenance.SELF_REPORTED)
    student_notes: Optional[str] = Field(default=None, alias="studentNotes")
    events: List[AttemptEventSchema] = Field(default_factory=list)
    started_at: str = Field(..., alias="startedAt", description="UTC ISO 8601 timestamp")
    completed_at: Optional[str] = Field(
        default=None, alias="completedAt", description="UTC ISO 8601 timestamp or null"
    )


class AttemptListResponse(BaseModel):
    """Paginated attempt history response envelope scoped to the authenticated student."""

    model_config = ConfigDict(populate_by_name=True)

    items: List[AttemptResponse]
    total: int = Field(..., ge=0)
    limit: int = Field(default=20, ge=1, le=100)
    offset: int = Field(default=0, ge=0)
