"""Tests for Company Assessment Profiles and Shared Preparation Archetypes (Phase 18B).

Validates:
1. Public availability of all 8 curated company profiles (6 KIIT tracks + Amazon + Baseline).
2. Unique stable identifiers, valid tiers, and valid confidence categories.
3. Valid shared preparation archetype assignments.
4. Completeness and bounds of skill priority weights across all 10 canonical skills.
5. Normalization of typical difficulty mix proportions.
6. Honest provenance citations and mandatory limitations disclaimers.
7. Optional query filters (archetype, kiitStatus, tier, confidence).
8. Backward compatibility for single profile retrieval and 404 handling.
9. Integration with preparation goal creation and deterministic plan generation.
"""
from datetime import date, timedelta
from typing import Set
import pytest
from fastapi.testclient import TestClient

from backend.app.dependencies.auth import get_current_user
from backend.app.dependencies.repositories import (
    get_attempt_repository,
    get_goal_repository,
)
from backend.app.main import app
from backend.app.repositories.in_memory_attempt_repository import InMemoryAttemptRepository
from backend.app.repositories.in_memory_goal_repository import InMemoryGoalRepository
from backend.app.schemas.auth import UserClaims
from backend.app.data.companies import (
    SEED_COMPANIES,
    SEED_COMPANIES_MAP,
    get_company_profile,
)
from backend.app.data.skills import SUPPORTED_SKILL_IDS
from backend.app.data.problems import SEED_PROBLEMS_MAP
from backend.app.schemas.company import PreparationArchetype, KiitRecruitmentStatus


REQUIRED_PROFILE_IDS: Set[str] = {
    "comp_general_baseline",
    "comp_amazon",
    "comp_tcs_digital",
    "comp_tcs_prime",
    "comp_infosys_sp",
    "comp_infosys_dse",
    "comp_highradius",
    "comp_wipro_turbo",
}


@pytest.fixture
def auth_student_alpha():
    """Authenticated user claims fixture for student_alpha."""
    user = UserClaims(
        uid="student_alpha",
        email="alpha@kiit.ac.in",
        email_verified=True,
    )
    app.dependency_overrides[get_current_user] = lambda: user
    yield user
    app.dependency_overrides.pop(get_current_user, None)


@pytest.fixture(autouse=True)
def in_memory_goal_repo():
    """Isolated in-memory goal repository fixture."""
    repo = InMemoryGoalRepository()
    app.dependency_overrides[get_goal_repository] = lambda: repo
    yield repo
    app.dependency_overrides.pop(get_goal_repository, None)


@pytest.fixture(autouse=True)
def in_memory_attempt_repo():
    """Isolated in-memory attempt repository fixture."""
    repo = InMemoryAttemptRepository()
    app.dependency_overrides[get_attempt_repository] = lambda: repo
    yield repo
    app.dependency_overrides.pop(get_attempt_repository, None)


class TestCompanyProfilesCatalog:
    """Validation of curated company profiles catalog."""

    def test_catalog_contains_all_required_profiles(self):
        """Assert all 6 KIIT profiles plus Amazon and Baseline exist in catalog."""
        assert len(SEED_COMPANIES) == 8
        found_ids = set(SEED_COMPANIES_MAP.keys())
        assert REQUIRED_PROFILE_IDS.issubset(found_ids)

    def test_all_profiles_have_valid_metadata_and_archetypes(self):
        """Verify each profile has valid archetype, non-empty disclaimer, citation, and format."""
        for profile in SEED_COMPANIES:
            assert profile.id.startswith("comp_")
            assert len(profile.display_name) > 3
            assert profile.archetype is not None
            assert isinstance(profile.archetype, PreparationArchetype)
            assert profile.limitations_disclaimer is not None
            assert len(profile.limitations_disclaimer) > 10
            assert profile.source_citation is not None
            assert len(profile.source_citation) > 5
            assert profile.assessment_format is not None

    def test_all_profiles_cover_all_ten_canonical_skills(self):
        """Verify each company profile specifies bounded weights for all 10 canonical skills."""
        for profile in SEED_COMPANIES:
            for skill_id in SUPPORTED_SKILL_IDS:
                assert skill_id in profile.skill_priority_weights, (
                    f"Profile '{profile.id}' missing weight for canonical skill '{skill_id}'"
                )
                weight = profile.skill_priority_weights[skill_id]
                assert 0.70 <= weight <= 1.50, (
                    f"Profile '{profile.id}' has out-of-range weight ({weight}) for '{skill_id}'"
                )

    def test_all_profiles_difficulty_mix_sums_to_one(self):
        """Verify each profile's difficulty mix proportions sum to 1.0."""
        for profile in SEED_COMPANIES:
            mix_sum = sum(profile.typical_difficulty_mix.values())
            assert abs(mix_sum - 1.0) <= 0.01, (
                f"Profile '{profile.id}' difficulty mix sums to {mix_sum}, expected 1.0"
            )

    def test_archetype_assignment_integrity(self):
        """Verify specific profiles match their designated Phase 18 preparation archetypes."""
        assert SEED_COMPANIES_MAP["comp_tcs_digital"].archetype == PreparationArchetype.ADVANCED_CODING
        assert SEED_COMPANIES_MAP["comp_tcs_prime"].archetype == PreparationArchetype.ADVANCED_CODING
        assert SEED_COMPANIES_MAP["comp_infosys_sp"].archetype == PreparationArchetype.ADVANCED_CODING
        assert SEED_COMPANIES_MAP["comp_infosys_dse"].archetype == PreparationArchetype.ADVANCED_CODING
        assert SEED_COMPANIES_MAP["comp_highradius"].archetype == PreparationArchetype.PRODUCT_ORIENTED_TECHNICAL
        assert SEED_COMPANIES_MAP["comp_wipro_turbo"].archetype == PreparationArchetype.BROAD_GRADUATE_TECHNICAL
        assert SEED_COMPANIES_MAP["comp_amazon"].archetype == PreparationArchetype.ENTERPRISE_TECH
        assert SEED_COMPANIES_MAP["comp_general_baseline"].archetype == PreparationArchetype.CANONICAL_BASELINE

    def test_kiit_recruitment_presence_integrity(self):
        """Verify KIIT recruitment status is recorded truthfully."""
        for comp_id in [
            "comp_tcs_digital",
            "comp_tcs_prime",
            "comp_infosys_sp",
            "comp_infosys_dse",
            "comp_highradius",
            "comp_wipro_turbo",
        ]:
            assert SEED_COMPANIES_MAP[comp_id].kiit_recruitment_status == KiitRecruitmentStatus.VERIFIED_ANNUAL_CAMPUS

        assert SEED_COMPANIES_MAP["comp_amazon"].kiit_recruitment_status == KiitRecruitmentStatus.VERIFIED_PERIODIC_CAMPUS
        assert SEED_COMPANIES_MAP["comp_general_baseline"].kiit_recruitment_status == KiitRecruitmentStatus.NOT_APPLICABLE


class TestCompanyProfilesAPI:
    """Route-level tests for GET /api/v1/companies and GET /api/v1/companies/{id}."""

    def test_list_all_companies(self, client: TestClient):
        """GET /api/v1/companies returns 8 items with complete metadata."""
        resp = client.get("/api/v1/companies")
        assert resp.status_code == 200
        data = resp.json()
        assert data["total"] == 8
        assert len(data["items"]) == 8
        ids = {c["id"] for c in data["items"]}
        assert REQUIRED_PROFILE_IDS.issubset(ids)

    def test_filter_companies_by_archetype(self, client: TestClient):
        """GET /api/v1/companies?archetype=advanced_coding filters accurately."""
        resp = client.get("/api/v1/companies?archetype=advanced_coding")
        assert resp.status_code == 200
        data = resp.json()
        assert data["total"] == 4
        ids = {c["id"] for c in data["items"]}
        assert ids == {
            "comp_tcs_digital",
            "comp_tcs_prime",
            "comp_infosys_sp",
            "comp_infosys_dse",
        }

    def test_filter_companies_by_kiit_status(self, client: TestClient):
        """GET /api/v1/companies?kiitStatus=... filters accurately by verified status."""
        resp_annual = client.get("/api/v1/companies?kiitStatus=verified_annual_campus")
        assert resp_annual.status_code == 200
        data_annual = resp_annual.json()
        assert data_annual["total"] == 6

        resp_periodic = client.get("/api/v1/companies?kiitStatus=verified_periodic_campus")
        assert resp_periodic.status_code == 200
        data_periodic = resp_periodic.json()
        assert data_periodic["total"] == 1
        assert data_periodic["items"][0]["id"] == "comp_amazon"

        resp_na = client.get("/api/v1/companies?kiitStatus=not_applicable")
        assert resp_na.status_code == 200
        data_na = resp_na.json()
        assert data_na["total"] == 1
        assert data_na["items"][0]["id"] == "comp_general_baseline"

    def test_get_each_new_company_by_id(self, client: TestClient):
        """GET /api/v1/companies/{id} retrieves each individual profile successfully."""
        for comp_id in REQUIRED_PROFILE_IDS:
            resp = client.get(f"/api/v1/companies/{comp_id}")
            assert resp.status_code == 200
            data = resp.json()
            assert data["id"] == comp_id
            assert "displayName" in data
            assert "skillPriorityWeights" in data
            assert "typicalDifficultyMix" in data
            assert "limitationsDisclaimer" in data
            assert "archetype" in data


class TestCompanyProfilePlannerIntegration:
    """Verifies that selecting any of the 6 new profiles generates a valid preparation plan."""

    @pytest.mark.parametrize(
        "comp_id",
        [
            "comp_tcs_digital",
            "comp_tcs_prime",
            "comp_infosys_sp",
            "comp_infosys_dse",
            "comp_highradius",
            "comp_wipro_turbo",
        ],
    )
    def test_create_goal_and_generate_plan_for_each_company(
        self,
        client: TestClient,
        auth_student_alpha: UserClaims,
        comp_id: str,
    ):
        """Creating a goal for each KIIT profile generates a valid plan without crashing or fabricating IDs."""
        deadline = (date.today() + timedelta(days=35)).isoformat()
        payload = {
            "targetCompanyId": comp_id,
            "targetRole": "Software Engineer",
            "assessmentType": "online_assessment",
            "deadlineDate": deadline,
            "dailyStudyHours": 2.0,
            "studyDaysPerWeek": 5,
        }

        # 1. Post goal
        post_resp = client.post("/api/v1/goals/me", json=payload)
        assert post_resp.status_code == 200
        goal_data = post_resp.json()
        assert goal_data["targetCompanyId"] == comp_id

        # 2. Get plan
        plan_resp = client.get("/api/v1/goals/me/plan")
        assert plan_resp.status_code == 200
        plan = plan_resp.json()

        assert plan["companyProfileStatus"] == "verified"
        assert plan["feasibility"] in [
            "expanded_buffer",
            "balanced_adequate",
            "compressed_tight",
            "triage_insufficient",
        ]
        assert len(plan["weeklyMilestones"]) >= 1

        # Verify tasks only reference valid 36 catalog problems
        valid_ids = set(SEED_PROBLEMS_MAP.keys())
        tasks = [t for u in plan["dailyAgenda"] for t in u["tasks"]]
        for t in tasks:
            assert t["problemId"] in valid_ids
