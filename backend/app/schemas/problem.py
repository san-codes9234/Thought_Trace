"""Problem catalog domain schemas and validation models."""
from enum import Enum
from typing import List
from pydantic import BaseModel, ConfigDict, Field


class ExternalPlatform(str, Enum):
    LEETCODE = "leetcode"
    HACKERRANK = "hackerrank"
    CODEFORCES = "codeforces"
    CUSTOM = "custom"


class ProblemDifficulty(str, Enum):
    BEGINNER = "beginner"
    EASY = "easy"
    MEDIUM = "medium"
    HARD = "hard"
    EXPERT = "expert"


class ProblemStatus(str, Enum):
    ACTIVE = "active"
    RETIRED = "retired"


class MappingRelationship(str, Enum):
    PRIMARY = "primary"
    SECONDARY = "secondary"


class MappingProvenance(str, Enum):
    EXPERT_CURATED = "expert_curated"
    COMMUNITY_SUGGESTED = "community_suggested"
    AUTOMATED_TAG = "automated_tag"


class ProblemSkillMappingResponse(BaseModel):
    """Mapping relationship connecting a problem to a granular algorithmic knowledge component."""

    model_config = ConfigDict(populate_by_name=True)

    problem_id: str = Field(..., alias="problemId", min_length=1, max_length=100)
    skill_id: str = Field(..., alias="skillId", min_length=1, max_length=100)
    relationship: MappingRelationship
    weight: float = Field(..., gt=0.0, le=1.0, description="Pedagogical weight bounded in (0.0, 1.0]")
    provenance: MappingProvenance


class ProblemResponse(BaseModel):
    """Curated coding problem metadata decoupled from student attempts and assessment targets."""

    model_config = ConfigDict(populate_by_name=True)

    id: str = Field(..., min_length=1, max_length=100)
    title: str = Field(..., min_length=1, max_length=200)
    summary: str = Field(..., min_length=1, max_length=1000)
    platform: ExternalPlatform
    external_url: str = Field(..., alias="externalUrl")
    difficulty: ProblemDifficulty
    normalized_difficulty: float = Field(
        ...,
        alias="normalizedDifficulty",
        ge=1.0,
        le=5.0,
        description="Continuous difficulty index bounded in [1.0, 5.0]",
    )
    skill_mappings: List[ProblemSkillMappingResponse] = Field(..., alias="skillMappings")
    prerequisite_skill_ids: List[str] = Field(default_factory=list, alias="prerequisiteSkillIds")
    supported_languages: List[str] = Field(default_factory=list, alias="supportedLanguages")
    is_url_verified: bool = Field(..., alias="isUrlVerified")
    is_development_seed: bool = Field(..., alias="isDevelopmentSeed")
    status: ProblemStatus
    created_at: str = Field(..., alias="createdAt", description="UTC ISO 8601 timestamp")


class ProblemListResponse(BaseModel):
    """Paginated response envelope for curated problem catalog."""

    model_config = ConfigDict(populate_by_name=True)

    items: List[ProblemResponse]
    total: int = Field(..., ge=0)
    limit: int = Field(default=20, ge=1, le=50)
    offset: int = Field(default=0, ge=0)
