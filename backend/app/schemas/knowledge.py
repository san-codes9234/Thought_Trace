"""Knowledge state domain schemas and Bayesian Knowledge Tracing (BKT) parameter models."""
from typing import List, Optional
from pydantic import BaseModel, ConfigDict, Field, model_validator


class BKTParameters(BaseModel):
    """Four standard parameters for standard Bayesian Knowledge Tracing.

    NOTE ON PROVENANCE & POLICY:
    These default values are provisional starting assumptions for development and testing.
    They are NOT empirically calibrated predictions from production student data.
    """

    model_config = ConfigDict(populate_by_name=True)

    p_l0: float = Field(
        default=0.15,
        ge=0.0,
        le=1.0,
        alias="pL0",
        description="Prior probability that a student already possesses the skill before observations.",
    )
    p_t: float = Field(
        default=0.10,
        ge=0.0,
        le=1.0,
        alias="pT",
        description="Transition probability that a student acquires the skill after an opportunity.",
    )
    p_g: float = Field(
        default=0.20,
        ge=0.0,
        lt=0.5,
        alias="pG",
        description="Guess probability that an unmastered student answers correctly by chance.",
    )
    p_s: float = Field(
        default=0.10,
        ge=0.0,
        lt=0.5,
        alias="pS",
        description="Slip probability that a mastered student answers incorrectly (e.g. careless typo).",
    )

    @model_validator(mode="after")
    def validate_bkt_identifiability(self) -> "BKTParameters":
        """Validate standard BKT identifiability and diagnostic informativeness."""
        if (1.0 - self.p_s) <= self.p_g:
            raise ValueError(
                f"Invalid BKT parameters: 1 - P(S) ({1.0 - self.p_s:.4f}) must be strictly greater than "
                f"P(G) ({self.p_g:.4f}) for observations to be diagnostically informative."
            )
        return self


class KnowledgeState(BaseModel):
    """Latent cognitive mastery belief for a student on a specific knowledge component (skill).

    Represents P(L_t) derived from Bayesian Knowledge Tracing.
    Distinct from empirical percentage-correct statistics.
    """

    model_config = ConfigDict(populate_by_name=True)

    student_id: str = Field(
        ...,
        alias="studentId",
        min_length=1,
        max_length=100,
        description="Unique identifier of the authenticated student.",
    )
    skill_id: str = Field(
        ...,
        alias="skillId",
        min_length=1,
        max_length=100,
        description="Identifier of the knowledge component (e.g. 'skill_two_pointers').",
    )
    mastery_probability: float = Field(
        ...,
        alias="masteryProbability",
        ge=0.0,
        le=1.0,
        description="Estimated latent mastery belief P(L) strictly bounded within [0.0, 1.0].",
    )
    model_version: str = Field(
        default="bkt_standard_v1",
        alias="modelVersion",
        min_length=1,
        max_length=50,
        description="Model identifier and configuration version.",
    )
    evidence_count: int = Field(
        default=0,
        alias="evidenceCount",
        ge=0,
        description="Total count of eligible problem attempts processed into this estimate.",
    )
    last_attempt_id: Optional[str] = Field(
        default=None,
        alias="lastAttemptId",
        max_length=100,
        description="Reference to the most recent Attempt ID that updated this state.",
    )
    last_observed_at: Optional[str] = Field(
        default=None,
        alias="lastObservedAt",
        description="UTC ISO 8601 timestamp of the most recent eligible observation, or None if unobserved.",
    )
    updated_at: str = Field(
        ...,
        alias="updatedAt",
        description="UTC ISO 8601 timestamp of the most recent estimate update.",
    )


class KnowledgeStateListResponse(BaseModel):
    """Envelope for listing knowledge states belonging to an authenticated student."""

    model_config = ConfigDict(populate_by_name=True)

    student_id: str = Field(..., alias="studentId")
    states: List[KnowledgeState] = Field(default_factory=list)


class BKTObservation(BaseModel):
    """Eligible, evaluated binary correctness observation derived from a completed attempt."""

    model_config = ConfigDict(populate_by_name=True)

    attempt_id: str = Field(..., alias="attemptId")
    student_id: str = Field(..., alias="studentId")
    problem_id: str = Field(..., alias="problemId")
    is_correct: bool = Field(..., alias="isCorrect")
    timestamp: str = Field(..., description="UTC ISO 8601 timestamp of the observation")
    skill_ids: List[str] = Field(
        default_factory=list,
        alias="skillIds",
        description="List of skill IDs mapped to the attempted problem.",
    )
