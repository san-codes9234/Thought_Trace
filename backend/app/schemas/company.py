"""Company assessment profile schemas and evidence provenance models.

Represents technical interview expectations and topic focus for employers
based strictly on public, verified engineering candidate documentation.
"""
from enum import Enum
from typing import Dict, List, Optional
from pydantic import BaseModel, ConfigDict, Field, model_validator


class CompanyTier(str, Enum):
    """Categorical employer scale and interview model archetype."""

    TIER_ENTERPRISE = "tier_enterprise"  # Large tech (e.g. Amazon, Google, Meta, Microsoft)
    TIER_GROWTH = "tier_growth"          # Mid-market / high-growth tech
    TIER_EARLY_STAGE = "tier_early_stage"# Seed to Series B startups
    TIER_BASELINE = "tier_baseline"      # General canonical diagnostic baseline


class ProfileConfidence(str, Enum):
    """Provenance and evidence basis of the assessment profile."""

    CONFIRMED_PUBLIC_BASELINE = "confirmed_public_baseline"  # Canonical CS screen benchmarks
    PUBLIC_DOCS_VERIFIED = "public_docs_verified"            # Official public candidate guide
    COMMUNITY_CURATED = "community_curated"                  # Synthesized candidate reports
    GENERAL_FALLBACK = "general_fallback"                    # Fallback when company is unverified


class PreparationArchetype(str, Enum):
    """Shared educational preparation archetype (Phase 18)."""

    ADVANCED_CODING = "advanced_coding"
    PRODUCT_ORIENTED_TECHNICAL = "product_oriented_technical"
    BROAD_GRADUATE_TECHNICAL = "broad_graduate_technical"
    ENTERPRISE_TECH = "enterprise_tech"
    CANONICAL_BASELINE = "canonical_baseline"


class KiitRecruitmentStatus(str, Enum):
    """Corroborated KIIT on-campus recruitment presence."""

    VERIFIED_ANNUAL_CAMPUS = "verified_annual_campus"    # Verified active on-campus recruiter
    VERIFIED_PERIODIC_CAMPUS = "verified_periodic_campus"# Periodic or pooled campus recruiter
    NOT_APPLICABLE = "not_applicable"                    # Baseline or general benchmarks


class CompanyAssessmentProfile(BaseModel):
    """Curated technical assessment requirements and topic focus for an employer.

    POLICY & PROVENANCE NOTICE:
    Thought Trace strictly prohibits fabricating question frequency percentages,
    internal hiring rubrics, or secret hiring cutoffs. All profiles cite verifiable
    public documentation and explicitly declare pedagogical heuristics.
    """

    model_config = ConfigDict(populate_by_name=True)

    id: str = Field(
        ...,
        min_length=1,
        max_length=100,
        description="Unique profile identifier (e.g. 'comp_amazon').",
    )
    display_name: str = Field(
        ...,
        alias="displayName",
        min_length=2,
        max_length=120,
        description="Public display name of the employer or assessment track.",
    )
    tier: CompanyTier = Field(
        ...,
        description="Employer scale category.",
    )
    confidence: ProfileConfidence = Field(
        ...,
        description="Evidence provenance and verification tier.",
    )
    source_citation: Optional[str] = Field(
        default=None,
        alias="sourceCitation",
        description="Public URL or verifiable publication source for assessment expectations.",
    )
    last_verified_at: Optional[str] = Field(
        default=None,
        alias="lastVerifiedAt",
        description="ISO date string when profile evidence was last audited.",
    )
    assessment_format: Optional[str] = Field(
        default=None,
        alias="assessmentFormat",
        description="Documented screening format (e.g. 'Online Assessment: 70 mins, 2 problems').",
    )
    skill_priority_weights: Dict[str, float] = Field(
        ...,
        alias="skillPriorityWeights",
        description="Relative focus multipliers for canonical DSA skills (typically 0.7 to 1.4).",
    )
    typical_difficulty_mix: Dict[str, float] = Field(
        ...,
        alias="typicalDifficultyMix",
        description="Typical problem difficulty proportions (e.g. easy: 0.3, medium: 0.6, hard: 0.1).",
    )
    limitations_disclaimer: str = Field(
        ...,
        alias="limitationsDisclaimer",
        description="Mandatory transparency notice presented to students.",
    )
    archetype: Optional[PreparationArchetype] = Field(
        default=None,
        description="Shared educational preparation archetype.",
    )
    hiring_track_id: Optional[str] = Field(
        default=None,
        alias="hiringTrackId",
        description="Specific recruitment program or package tier identifier.",
    )
    kiit_recruitment_status: Optional[KiitRecruitmentStatus] = Field(
        default=None,
        alias="kiitRecruitmentStatus",
        description="Corroborated KIIT on-campus recruitment status.",
    )
    non_dsa_guidance: Optional[List[str]] = Field(
        default=None,
        alias="nonDsaGuidance",
        description="Optional informational guidance on non-DSA screening components.",
    )

    @model_validator(mode="after")
    def validate_weights_and_mix(self) -> "CompanyAssessmentProfile":
        """Validate topic weights and difficulty mix boundaries."""
        for skill_id, weight in self.skill_priority_weights.items():
            if weight < 0.1 or weight > 3.0:
                raise ValueError(
                    f"Skill priority weight for '{skill_id}' ({weight}) must be within [0.1, 3.0]."
                )

        mix_sum = sum(self.typical_difficulty_mix.values())
        if abs(mix_sum - 1.0) > 0.05 and mix_sum > 0:
            raise ValueError(
                f"Difficulty mix proportions must sum to approximately 1.0, got {mix_sum:.3f}"
            )

        return self


class CompanyProfileListResponse(BaseModel):
    """List response of supported company assessment profiles."""

    model_config = ConfigDict(populate_by_name=True)

    items: List[CompanyAssessmentProfile]
    total: int
