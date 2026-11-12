"""Recommendation engine domain schemas and configuration models.

Defines explainable, pedagogical recommendations for targeted student practice
derived from Bayesian Knowledge Tracing (BKT) cognitive mastery beliefs and
curated problem catalog metadata.
"""
from enum import Enum
from typing import List, Optional
from pydantic import BaseModel, ConfigDict, Field, model_validator


class RecommendationReasonCode(str, Enum):
    """Categorical reason explaining why a practice item was recommended."""

    DIAGNOSTIC_BASELINE = "diagnostic_baseline"
    KNOWLEDGE_GAP_DETECTED = "knowledge_gap_detected"
    TARGET_PROFILE_ALIGNMENT = "target_profile_alignment"
    PREREQUISITE_REINFORCEMENT = "prerequisite_reinforcement"
    SPACED_REPETITION = "spaced_repetition"
    CONFIDENCE_BUILDING = "confidence_building"


class RecommendationStatus(str, Enum):
    """Lifecycle status of a student recommendation."""

    PENDING = "pending"
    ACCEPTED = "accepted"
    SKIPPED = "skipped"
    COMPLETED = "completed"


class RecommendationConfig(BaseModel):
    """Configurable thresholds and product parameters for recommendation generation.

    POLICY & PROVENANCE NOTICE:
    These default thresholds are provisional pedagogical rules for developmental
    heuristics. They are NOT empirically calibrated boundaries from longitudinal
    psychometric validation.
    """

    model_config = ConfigDict(populate_by_name=True)

    mastery_threshold: float = Field(
        default=0.70,
        ge=0.0,
        le=1.0,
        alias="masteryThreshold",
        description="Mastery belief P(L) below which an assessed skill is classified as a knowledge gap.",
    )
    prerequisite_threshold: float = Field(
        default=0.60,
        ge=0.0,
        le=1.0,
        alias="prerequisiteThreshold",
        description="Mastery belief P(L) below which a prerequisite must be reinforced before advancing.",
    )
    high_mastery_threshold: float = Field(
        default=0.85,
        ge=0.0,
        le=1.0,
        alias="highMasteryThreshold",
        description="Mastery belief P(L) above which a skill is considered mastered.",
    )
    min_evidence_for_mastery: int = Field(
        default=2,
        ge=1,
        alias="minEvidenceForMastery",
        description="Minimum eligible observations required before considering a high estimate sufficiently demonstrated.",
    )
    max_recommendations: int = Field(
        default=5,
        ge=1,
        le=20,
        alias="maxRecommendations",
        description="Maximum number of recommendations to return in a single batch.",
    )

    @model_validator(mode="after")
    def validate_threshold_hierarchy(self) -> "RecommendationConfig":
        """Validate logical ordering of mastery thresholds."""
        if self.prerequisite_threshold > self.mastery_threshold:
            raise ValueError(
                f"prerequisite_threshold ({self.prerequisite_threshold}) cannot exceed "
                f"mastery_threshold ({self.mastery_threshold})"
            )
        if self.mastery_threshold >= self.high_mastery_threshold:
            raise ValueError(
                f"mastery_threshold ({self.mastery_threshold}) must be strictly less than "
                f"high_mastery_threshold ({self.high_mastery_threshold})"
            )
        return self


class RecommendationResponse(BaseModel):
    """Personalized, explainable problem practice recommendation for an authenticated student."""

    model_config = ConfigDict(populate_by_name=True)

    id: str = Field(
        ...,
        min_length=1,
        max_length=100,
        description="Stable unique recommendation identifier (e.g. 'rec_a1b2c3d4e5f6').",
    )
    student_id: str = Field(
        ...,
        alias="studentId",
        min_length=1,
        max_length=100,
        description="Unique identifier of the authenticated student.",
    )
    problem_id: str = Field(
        ...,
        alias="problemId",
        min_length=1,
        max_length=100,
        description="Reference to the recommended Problem ID in the curated catalog.",
    )
    assessment_profile_id: Optional[str] = Field(
        default="prof_diagnostic_baseline_core",
        alias="assessmentProfileId",
        max_length=100,
        description="Identifier of the guiding assessment profile or goal track.",
    )
    reason_codes: List[RecommendationReasonCode] = Field(
        ...,
        alias="reasonCodes",
        min_length=1,
        description="Classification codes explaining the pedagogical rationale.",
    )
    target_skill_ids: List[str] = Field(
        ...,
        alias="targetSkillIds",
        min_length=1,
        description="Specific skill IDs targeted by this recommendation.",
    )
    rationale: str = Field(
        ...,
        min_length=1,
        max_length=1000,
        description="Human-readable pedagogical explanation of why this was recommended.",
    )
    priority_score: float = Field(
        ...,
        alias="priorityScore",
        ge=0.0,
        le=100.0,
        description="Deterministic ranking priority score (higher value = higher urgency/priority).",
    )
    status: RecommendationStatus = Field(
        default=RecommendationStatus.PENDING,
        description="Lifecycle status of the recommendation.",
    )
    created_at: str = Field(
        ...,
        alias="createdAt",
        description="ISO 8601 UTC creation timestamp.",
    )
    acted_at: Optional[str] = Field(
        default=None,
        alias="actedAt",
        description="ISO 8601 UTC timestamp when student accepted, skipped, or completed the item.",
    )


class RecommendationListResponse(BaseModel):
    """Envelope response listing ranked recommendations for an authenticated student."""

    model_config = ConfigDict(populate_by_name=True)

    items: List[RecommendationResponse] = Field(
        default_factory=list,
        description="Ordered list of recommended practice items (highest priority first).",
    )
    total: int = Field(
        default=0,
        ge=0,
        description="Total number of active recommendations in the response.",
    )
