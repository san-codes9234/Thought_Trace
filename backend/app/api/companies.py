"""Curated company assessment profiles endpoints.

Provides read-only access to verified technical interview assessment profiles
for supported employers and the standard canonical CS screening baseline.
"""
from typing import Optional
from fastapi import APIRouter, HTTPException, Query, status

from backend.app.data.companies import SEED_COMPANIES, SEED_COMPANIES_MAP
from backend.app.schemas.company import (
    CompanyAssessmentProfile,
    CompanyProfileListResponse,
    CompanyTier,
    ProfileConfidence,
    PreparationArchetype,
    KiitRecruitmentStatus,
)

companies_router = APIRouter()


@companies_router.get(
    "",
    response_model=CompanyProfileListResponse,
    summary="List Supported Company Assessment Profiles",
    description=(
        "Retrieve curated technical interview expectations and topic weighting profiles. "
        "Strictly limited to verified public employer guides or canonical diagnostic baselines."
    ),
)
async def list_companies(
    tier: Optional[CompanyTier] = Query(
        default=None,
        description="Optional filter by employer scale tier.",
    ),
    confidence: Optional[ProfileConfidence] = Query(
        default=None,
        description="Optional filter by profile evidence provenance.",
    ),
    archetype: Optional[PreparationArchetype] = Query(
        default=None,
        description="Optional filter by preparation archetype.",
    ),
    kiit_status: Optional[KiitRecruitmentStatus] = Query(
        default=None,
        alias="kiitStatus",
        description="Optional filter by KIIT recruitment presence.",
    ),
) -> CompanyProfileListResponse:
    """List curated company profiles with optional categorical filters."""
    items = SEED_COMPANIES

    if tier is not None:
        items = [c for c in items if c.tier == tier]

    if confidence is not None:
        items = [c for c in items if c.confidence == confidence]

    if archetype is not None:
        items = [c for c in items if c.archetype == archetype]

    if kiit_status is not None:
        items = [c for c in items if c.kiit_recruitment_status == kiit_status]

    return CompanyProfileListResponse(
        items=items,
        total=len(items),
    )


@companies_router.get(
    "/{company_id}",
    response_model=CompanyAssessmentProfile,
    summary="Get Company Assessment Profile by ID",
    description="Retrieve a specific curated company profile by unique identifier.",
)
async def get_company(company_id: str) -> CompanyAssessmentProfile:
    """Retrieve single company profile by ID. Returns 404 if not found."""
    profile = SEED_COMPANIES_MAP.get(company_id)
    if profile is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Company assessment profile '{company_id}' not found.",
        )
    return profile
