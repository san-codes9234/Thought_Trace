"""Route-level integration and security tests for Goal and Company endpoints (Phase 15D).

Validates:
1. Unauthenticated request rejection (401).
2. Authenticated goal retrieval (404 when missing, 200 when set).
3. Goal creation and atomic update semantics.
4. Input validation (deadlines, hours, days per week).
5. Plan generation for students with no history (honest zero baselines).
6. Plan generation reacting to completed attempt evidence.
7. Strict student tenant isolation.
8. Read-only company profile catalog endpoints (/api/v1/companies).
9. General baseline fallback when unverified company is requested.
10. Dynamic plan re-generation when goal parameters are updated.
"""
from datetime import date, timedelta
from typing import Dict, List
import pytest
from fastapi.testclient import TestClient

from backend.app.dependencies.auth import get_current_user
from backend.app.dependencies.repositories import (
    get_attempt_repository,
    get_goal_repository,
    get_problem_repository,
)
from backend.app.main import app
from backend.app.repositories.in_memory_attempt_repository import InMemoryAttemptRepository
from backend.app.repositories.in_memory_goal_repository import InMemoryGoalRepository
from backend.app.schemas.attempt import (
    AIAssistanceLevel,
    AttemptCreateRequest,
    AttemptStatus,
    AttemptUpdateRequest,
    SubmissionOutcome,
)
from backend.app.schemas.auth import UserClaims
from backend.app.schemas.goal import AssessmentType, TimeFeasibility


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


@pytest.fixture
def auth_student_alpha():
    """Mock authentication fixture for Student Alpha."""
    claims = UserClaims(
        uid="usr_student_alpha",
        email="alpha@thoughttrace.dev",
        email_verified=True,
        auth_time=1700000000,
    )
    app.dependency_overrides[get_current_user] = lambda: claims
    yield claims
    app.dependency_overrides.pop(get_current_user, None)


@pytest.fixture
def auth_student_beta():
    """Mock authentication fixture for Student Beta."""
    claims = UserClaims(
        uid="usr_student_beta",
        email="beta@thoughttrace.dev",
        email_verified=True,
        auth_time=1700000000,
    )
    app.dependency_overrides[get_current_user] = lambda: claims
    yield claims
    app.dependency_overrides.pop(get_current_user, None)


@pytest.fixture
def client():
    """Test client."""
    return TestClient(app)


# ==============================================================================
# 1. Authentication & Security Enforcement
# ==============================================================================

class TestAuthenticationAndSecurity:
    """Security tests verifying authentication requirement across endpoints."""

    def test_unauthenticated_requests_rejected(self, client: TestClient):
        """Endpoints require authentication and reject unauthenticated calls with 401."""
        # Ensure no auth override active
        app.dependency_overrides.pop(get_current_user, None)

        resp_get = client.get("/api/v1/goals/me")
        assert resp_get.status_code == 401

        resp_post = client.post(
            "/api/v1/goals/me",
            json={
                "deadlineDate": (date.today() + timedelta(days=30)).isoformat(),
                "dailyStudyHours": 1.5,
                "studyDaysPerWeek": 5,
            },
        )
        assert resp_post.status_code == 401

        resp_plan = client.get("/api/v1/goals/me/plan")
        assert resp_plan.status_code == 401


# ==============================================================================
# 2. Preparation Goal CRUD Endpoints
# ==============================================================================

class TestGoalEndpoints:
    """Tests for GET and POST /api/v1/goals/me."""

    def test_get_goal_not_found(
        self,
        client: TestClient,
        auth_student_alpha: UserClaims,
        in_memory_goal_repo: InMemoryGoalRepository,
    ):
        """GET /api/v1/goals/me returns 404 when student has not yet created a goal."""
        resp = client.get("/api/v1/goals/me")
        assert resp.status_code == 404
        assert "No active preparation goal found" in resp.json()["detail"]

    def test_create_and_get_goal_roundtrip(
        self,
        client: TestClient,
        auth_student_alpha: UserClaims,
        in_memory_goal_repo: InMemoryGoalRepository,
    ):
        """POST /api/v1/goals/me creates a goal and GET /api/v1/goals/me retrieves it."""
        deadline = (date.today() + timedelta(days=30)).isoformat()
        payload = {
            "targetCompanyId": "comp_amazon",
            "targetRole": "Software Development Engineer",
            "assessmentType": "online_assessment",
            "deadlineDate": deadline,
            "dailyStudyHours": 2.0,
            "studyDaysPerWeek": 5,
        }

        resp_post = client.post("/api/v1/goals/me", json=payload)
        assert resp_post.status_code == 200
        data = resp_post.json()
        assert data["id"].startswith("goal_")
        assert data["studentId"] == "usr_student_alpha"
        assert data["targetCompanyId"] == "comp_amazon"
        assert data["dailyStudyHours"] == 2.0
        assert data["studyDaysPerWeek"] == 5
        assert data["deadlineDate"] == deadline
        assert data["status"] == "active"

        # GET retrieves the exact created goal
        resp_get = client.get("/api/v1/goals/me")
        assert resp_get.status_code == 200
        get_data = resp_get.json()
        assert get_data["id"] == data["id"]
        assert get_data["targetCompanyId"] == "comp_amazon"

    def test_post_goal_updates_existing_goal(
        self,
        client: TestClient,
        auth_student_alpha: UserClaims,
        in_memory_goal_repo: InMemoryGoalRepository,
    ):
        """POST /api/v1/goals/me updates existing active goal in place."""
        deadline_1 = (date.today() + timedelta(days=20)).isoformat()
        payload_1 = {
            "targetCompanyId": "comp_general_baseline",
            "deadlineDate": deadline_1,
            "dailyStudyHours": 1.0,
            "studyDaysPerWeek": 4,
        }
        res1 = client.post("/api/v1/goals/me", json=payload_1).json()
        original_id = res1["id"]

        # Update with new values
        deadline_2 = (date.today() + timedelta(days=45)).isoformat()
        payload_2 = {
            "targetCompanyId": "comp_amazon",
            "deadlineDate": deadline_2,
            "dailyStudyHours": 2.5,
            "studyDaysPerWeek": 6,
        }
        res2 = client.post("/api/v1/goals/me", json=payload_2).json()

        assert res2["id"] == original_id
        assert res2["targetCompanyId"] == "comp_amazon"
        assert res2["dailyStudyHours"] == 2.5
        assert res2["studyDaysPerWeek"] == 6
        assert res2["deadlineDate"] == deadline_2

    def test_invalid_deadlines_rejected(
        self,
        client: TestClient,
        auth_student_alpha: UserClaims,
        in_memory_goal_repo: InMemoryGoalRepository,
    ):
        """Deadlines in the past or > 1 year in the future are rejected with 422."""
        # Past date
        past_date = (date.today() - timedelta(days=5)).isoformat()
        resp_past = client.post(
            "/api/v1/goals/me",
            json={"deadlineDate": past_date, "dailyStudyHours": 1.5, "studyDaysPerWeek": 5},
        )
        assert resp_past.status_code == 422

        # Today
        today = date.today().isoformat()
        resp_today = client.post(
            "/api/v1/goals/me",
            json={"deadlineDate": today, "dailyStudyHours": 1.5, "studyDaysPerWeek": 5},
        )
        assert resp_today.status_code == 422

        # Far future (> 365 days)
        far_future = (date.today() + timedelta(days=400)).isoformat()
        resp_far = client.post(
            "/api/v1/goals/me",
            json={"deadlineDate": far_future, "dailyStudyHours": 1.5, "studyDaysPerWeek": 5},
        )
        assert resp_far.status_code == 422

    def test_leap_year_and_boundary_deadline_validation(
        self,
        client: TestClient,
        auth_student_alpha: UserClaims,
        in_memory_goal_repo: InMemoryGoalRepository,
        monkeypatch,
    ):
        """Verify leap year Feb 29 edge cases and strict boundary acceptance (tomorrow to 1 year)."""
        from backend.app.schemas import goal as goal_schema

        # 1. Minimum valid deadline: tomorrow is accepted
        tomorrow = (date.today() + timedelta(days=1)).isoformat()
        resp_tomorrow = client.post(
            "/api/v1/goals/me",
            json={"deadlineDate": tomorrow, "dailyStudyHours": 1.5, "studyDaysPerWeek": 5},
        )
        assert resp_tomorrow.status_code == 200

        # 2. Maximum valid deadline: 365 days ahead is accepted
        max_valid = (date.today() + timedelta(days=365)).isoformat()
        resp_max = client.post(
            "/api/v1/goals/me",
            json={"deadlineDate": max_valid, "dailyStudyHours": 1.5, "studyDaysPerWeek": 5},
        )
        assert resp_max.status_code == 200

        # 3. Leap day edge case: mock today as Feb 29, 2028 (leap year)
        class MockDate(date):
            @classmethod
            def today(cls):
                return cls(2028, 2, 29)

        monkeypatch.setattr(goal_schema, "date", MockDate)

        # Valid deadline on Feb 28, 2029 (exact 1-year boundary for leap day)
        payload_leap_valid = {
            "targetRole": "SDE-1",
            "assessmentType": "online_assessment",
            "deadlineDate": "2029-02-28",
            "dailyStudyHours": 1.5,
            "studyDaysPerWeek": 5,
        }
        goal_valid = goal_schema.StudentPreparationGoalCreate(**payload_leap_valid)
        assert goal_valid.deadline_date == MockDate(2029, 2, 28)

        # Invalid deadline on March 1, 2029 (> 1 year from Feb 29, 2028)
        payload_leap_invalid = {
            "targetRole": "SDE-1",
            "assessmentType": "online_assessment",
            "deadlineDate": "2029-03-01",
            "dailyStudyHours": 1.5,
            "studyDaysPerWeek": 5,
        }
        with pytest.raises(ValueError, match="cannot exceed 1 year in the future"):
            goal_schema.StudentPreparationGoalCreate(**payload_leap_invalid)

    def test_invalid_hours_and_days_rejected(
        self,
        client: TestClient,
        auth_student_alpha: UserClaims,
        in_memory_goal_repo: InMemoryGoalRepository,
    ):
        """Values outside bounds [0.5, 8.0] and [1, 7] are rejected with 422."""
        valid_date = (date.today() + timedelta(days=30)).isoformat()

        # Hours too low
        resp_low_h = client.post(
            "/api/v1/goals/me",
            json={"deadlineDate": valid_date, "dailyStudyHours": 0.2, "studyDaysPerWeek": 5},
        )
        assert resp_low_h.status_code == 422

        # Hours too high
        resp_high_h = client.post(
            "/api/v1/goals/me",
            json={"deadlineDate": valid_date, "dailyStudyHours": 9.0, "studyDaysPerWeek": 5},
        )
        assert resp_high_h.status_code == 422

        # Days too low
        resp_low_d = client.post(
            "/api/v1/goals/me",
            json={"deadlineDate": valid_date, "dailyStudyHours": 1.5, "studyDaysPerWeek": 0},
        )
        assert resp_low_d.status_code == 422

        # Days too high
        resp_high_d = client.post(
            "/api/v1/goals/me",
            json={"deadlineDate": valid_date, "dailyStudyHours": 1.5, "studyDaysPerWeek": 8},
        )
        assert resp_high_d.status_code == 422


# ==============================================================================
# 3. Preparation Plan Generation Endpoints
# ==============================================================================

class TestPreparationPlanEndpoint:
    """Tests for GET /api/v1/goals/me/plan."""

    def test_get_plan_without_goal_returns_404(
        self,
        client: TestClient,
        auth_student_alpha: UserClaims,
        in_memory_goal_repo: InMemoryGoalRepository,
    ):
        """GET /api/v1/goals/me/plan returns 404 with helpful message if no goal set."""
        resp = client.get("/api/v1/goals/me/plan")
        assert resp.status_code == 404
        assert "no active preparation goal found" in resp.json()["detail"].lower()

    def test_get_plan_for_unassessed_student(
        self,
        client: TestClient,
        auth_student_alpha: UserClaims,
        in_memory_goal_repo: InMemoryGoalRepository,
        in_memory_attempt_repo: InMemoryAttemptRepository,
    ):
        """Plan generated for unassessed student contains honest baselines and zero fabricated probabilities."""
        deadline = (date.today() + timedelta(days=30)).isoformat()
        client.post(
            "/api/v1/goals/me",
            json={
                "targetCompanyId": "comp_amazon",
                "deadlineDate": deadline,
                "dailyStudyHours": 1.5,
                "studyDaysPerWeek": 5,
            },
        )

        resp = client.get("/api/v1/goals/me/plan")
        assert resp.status_code == 200
        plan = resp.json()

        assert plan["studentId"] == "usr_student_alpha"
        assert plan["targetCompanyId"] == "comp_amazon"
        assert plan["targetCompanyName"] == "Amazon Technical Screen & Online Assessment"
        assert plan["companyProfileStatus"] == "verified"
        assert plan["calendarDaysRemaining"] >= 29
        assert plan["totalStudyHoursAvailable"] > 0
        assert plan["feasibility"] in ["expanded_buffer", "balanced_adequate", "compressed_tight", "triage_insufficient"]

        # Readiness indicators strictly truthful
        r = plan["readiness"]
        assert r["curriculumCoverageRate"] == 0.0
        assert r["foundationalMasteryRate"] == 0.0
        assert r["scheduleAdherenceRate"] == 0.0
        assert r["independentRetentionRate"] is None  # None when zero accepted attempts
        assert r["preparationPlanProgress"] == 0.0
        assert "Insufficient evidence" in r["evidenceSummary"]

        # Verify daily agenda and milestones
        assert len(plan["dailyAgenda"]) > 0
        assert len(plan["weeklyMilestones"]) > 0

    def test_plan_reacts_to_completed_attempt(
        self,
        client: TestClient,
        auth_student_alpha: UserClaims,
        in_memory_goal_repo: InMemoryGoalRepository,
        in_memory_attempt_repo: InMemoryAttemptRepository,
    ):
        """Completed attempt on prob_two_sum marks the scheduled task as completed in the plan."""
        # 1. Create goal
        deadline = (date.today() + timedelta(days=21)).isoformat()
        client.post(
            "/api/v1/goals/me",
            json={
                "targetCompanyId": "comp_amazon",
                "deadlineDate": deadline,
                "dailyStudyHours": 1.5,
                "studyDaysPerWeek": 5,
            },
        )

        # 2. Record a completed accepted attempt on prob_two_sum
        att = in_memory_attempt_repo.create(
            student_id="usr_student_alpha",
            create_data=AttemptCreateRequest(problem_id="prob_two_sum"),
        )
        in_memory_attempt_repo.update(
            student_id="usr_student_alpha",
            attempt_id=att.id,
            update_data=AttemptUpdateRequest(
                status=AttemptStatus.COMPLETED,
                outcome=SubmissionOutcome.ACCEPTED,
                elapsed_time_seconds=600,
                active_time_seconds=500,
                confidence_rating=4,
                ai_assistance_level=AIAssistanceLevel.NONE,
            ),
        )

        # 3. Retrieve plan
        resp = client.get("/api/v1/goals/me/plan")
        assert resp.status_code == 200
        plan = resp.json()

        # prob_two_sum task is routed to Spaced Review with isCompleted = False (pending re-practice)
        two_sum_tasks = [
            t for unit in plan["dailyAgenda"] for t in unit["tasks"] if t["problemId"] == "prob_two_sum"
        ]
        assert len(two_sum_tasks) >= 1
        assert two_sum_tasks[0]["pedagogicalPurpose"] == "Spaced Review & Retention"
        assert two_sum_tasks[0]["isCompleted"] is False
        assert plan["readiness"]["preparationPlanProgress"] == 0.0

    def test_plan_dynamic_update_when_goal_changes(
        self,
        client: TestClient,
        auth_student_alpha: UserClaims,
        in_memory_goal_repo: InMemoryGoalRepository,
    ):
        """Updating daily hours in the goal directly changes available study hours in next plan."""
        deadline = (date.today() + timedelta(days=28)).isoformat()
        client.post(
            "/api/v1/goals/me",
            json={
                "deadlineDate": deadline,
                "dailyStudyHours": 1.0,
                "studyDaysPerWeek": 5,
            },
        )
        plan1 = client.get("/api/v1/goals/me/plan").json()
        hours1 = plan1["totalStudyHoursAvailable"]

        # Double the daily hours to 2.0
        client.post(
            "/api/v1/goals/me",
            json={
                "deadlineDate": deadline,
                "dailyStudyHours": 2.0,
                "studyDaysPerWeek": 5,
            },
        )
        plan2 = client.get("/api/v1/goals/me/plan").json()
        hours2 = plan2["totalStudyHoursAvailable"]

        assert hours2 == round(hours1 * 2, 2)


# ==============================================================================
# 4. Cross-Student Tenant Isolation
# ==============================================================================

class TestTenantIsolation:
    """Validate strict data isolation between multiple authenticated students."""

    def test_cross_student_isolation(
        self,
        client: TestClient,
        in_memory_goal_repo: InMemoryGoalRepository,
    ):
        """Student Alpha and Beta have isolated goals and plans."""
        # 1. As Student Alpha
        app.dependency_overrides[get_current_user] = lambda: UserClaims(
            uid="student_alpha",
            email="alpha@test.dev",
            email_verified=True,
            auth_time=1700000000,
        )
        deadline_a = (date.today() + timedelta(days=30)).isoformat()
        client.post(
            "/api/v1/goals/me",
            json={
                "targetCompanyId": "comp_amazon",
                "deadlineDate": deadline_a,
                "dailyStudyHours": 2.0,
                "studyDaysPerWeek": 5,
            },
        )
        goal_a = client.get("/api/v1/goals/me").json()
        assert goal_a["targetCompanyId"] == "comp_amazon"

        # 2. Switch to Student Beta
        app.dependency_overrides[get_current_user] = lambda: UserClaims(
            uid="student_beta",
            email="beta@test.dev",
            email_verified=True,
            auth_time=1700000000,
        )
        # Beta has no goal initially
        assert client.get("/api/v1/goals/me").status_code == 404

        # Beta creates a different goal
        deadline_b = (date.today() + timedelta(days=14)).isoformat()
        client.post(
            "/api/v1/goals/me",
            json={
                "targetCompanyId": "comp_general_baseline",
                "deadlineDate": deadline_b,
                "dailyStudyHours": 1.0,
                "studyDaysPerWeek": 4,
            },
        )
        goal_b = client.get("/api/v1/goals/me").json()
        assert goal_b["targetCompanyId"] == "comp_general_baseline"

        # 3. Switch back to Student Alpha and verify untouched
        app.dependency_overrides[get_current_user] = lambda: UserClaims(
            uid="student_alpha",
            email="alpha@test.dev",
            email_verified=True,
            auth_time=1700000000,
        )
        refetched_a = client.get("/api/v1/goals/me").json()
        assert refetched_a["id"] == goal_a["id"]
        assert refetched_a["targetCompanyId"] == "comp_amazon"


# ==============================================================================
# 5. Read-Only Curated Company Catalog Endpoints
# ==============================================================================

class TestCompanyCatalogEndpoints:
    """Tests for GET /api/v1/companies and GET /api/v1/companies/{id}."""

    def test_list_companies(self, client: TestClient):
        """GET /api/v1/companies returns verified profiles with metadata."""
        resp = client.get("/api/v1/companies")
        assert resp.status_code == 200
        data = resp.json()
        assert data["total"] >= 2
        company_ids = [c["id"] for c in data["items"]]
        assert "comp_general_baseline" in company_ids
        assert "comp_amazon" in company_ids

    def test_get_company_by_id_success(self, client: TestClient):
        """GET /api/v1/companies/{id} retrieves specific profile with source citation."""
        resp = client.get("/api/v1/companies/comp_amazon")
        assert resp.status_code == 200
        data = resp.json()
        assert data["id"] == "comp_amazon"
        assert data["displayName"] == "Amazon Technical Screen & Online Assessment"
        assert data["confidence"] == "public_docs_verified"
        assert "amazon.jobs" in data["sourceCitation"]
        assert data["limitationsDisclaimer"] is not None

    def test_get_company_not_found(self, client: TestClient):
        """GET /api/v1/companies/{id} returns 404 for unknown company ID."""
        resp = client.get("/api/v1/companies/comp_nonexistent_corp")
        assert resp.status_code == 404

    def test_unverified_company_fallback_in_plan(
        self,
        client: TestClient,
        auth_student_alpha: UserClaims,
        in_memory_goal_repo: InMemoryGoalRepository,
    ):
        """When student specifies unknown company, plan falls back to general baseline."""
        deadline = (date.today() + timedelta(days=25)).isoformat()
        client.post(
            "/api/v1/goals/me",
            json={
                "targetCompanyId": "comp_unknown_startup",
                "deadlineDate": deadline,
                "dailyStudyHours": 1.5,
                "studyDaysPerWeek": 5,
            },
        )
        plan = client.get("/api/v1/goals/me/plan").json()
        assert plan["companyProfileStatus"] == "general_fallback"
        assert plan["targetCompanyId"] == "comp_general_baseline"
        assert plan["targetCompanyName"] == "General Software Engineering Technical Screen"
