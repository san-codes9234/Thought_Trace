"""Unit tests for SqliteGoalRepository (Phase 15D).

Validates:
1. Idempotent table and index creation.
2. Goal creation, retrieval, and atomic upsert semantics.
3. Status updates (active -> completed / paused / abandoned).
4. Strict multi-tenant student isolation.
5. Durability across repository reconnection and process restart simulation.
6. Coexistence and mutual safety with SqliteAttemptRepository on the same DB.
7. Graceful handling of corrupted rows without crashing.
8. In-memory mode (:memory:) functionality.
"""
from datetime import date, timedelta
from pathlib import Path
import sqlite3
import pytest

from backend.app.repositories.sqlite_attempt_repository import SqliteAttemptRepository
from backend.app.repositories.sqlite_goal_repository import SqliteGoalRepository
from backend.app.schemas.attempt import AttemptCreateRequest, AttemptStatus, SubmissionOutcome
from backend.app.schemas.goal import (
    AssessmentType,
    GoalStatus,
    StudentPreparationGoalCreate,
)


@pytest.fixture
def temp_db_path(tmp_path: Path) -> Path:
    """Provide an isolated temporary SQLite database path."""
    return tmp_path / "test_thought_trace.db"


@pytest.fixture
def goal_repo(temp_db_path: Path) -> SqliteGoalRepository:
    """Instantiate SqliteGoalRepository with an isolated temporary DB."""
    return SqliteGoalRepository(db_path=temp_db_path)


class TestSqliteGoalRepository:
    """Comprehensive persistence tests for SqliteGoalRepository."""

    def test_schema_initialization_idempotency(self, temp_db_path: Path):
        """Re-initializing DB schema multiple times does not raise errors or corrupt tables."""
        repo1 = SqliteGoalRepository(db_path=temp_db_path)
        repo1._init_db()
        repo1._init_db()

        # Re-open with another instance on same file
        repo2 = SqliteGoalRepository(db_path=temp_db_path)
        repo2._init_db()

        assert repo2.get_for_student("nonexistent_student") is None

    def test_create_and_retrieve_goal(self, goal_repo: SqliteGoalRepository):
        """Create a new preparation goal and retrieve it with correct types and fields."""
        future_deadline = date.today() + timedelta(days=45)
        create_data = StudentPreparationGoalCreate(
            targetCompanyId="comp_amazon",
            targetRole="Software Engineer II",
            assessmentType=AssessmentType.ONLINE_ASSESSMENT,
            deadlineDate=future_deadline,
            dailyStudyHours=2.5,
            studyDaysPerWeek=6,
        )

        saved = goal_repo.create_or_update_for_student(
            student_id="student_101",
            goal_data=create_data,
        )

        assert saved.id.startswith("goal_")
        assert saved.student_id == "student_101"
        assert saved.target_company_id == "comp_amazon"
        assert saved.target_role == "Software Engineer II"
        assert saved.assessment_type == AssessmentType.ONLINE_ASSESSMENT
        assert saved.deadline_date == future_deadline
        assert saved.daily_study_hours == 2.5
        assert saved.study_days_per_week == 6
        assert saved.status == GoalStatus.ACTIVE
        assert saved.created_at is not None
        assert saved.updated_at is not None

        # Retrieve
        fetched = goal_repo.get_for_student("student_101")
        assert fetched is not None
        assert fetched.id == saved.id
        assert fetched.student_id == "student_101"
        assert fetched.deadline_date == future_deadline
        assert fetched.daily_study_hours == 2.5

    def test_atomic_update_existing_goal(self, goal_repo: SqliteGoalRepository):
        """Creating a goal when an active goal already exists updates the record in-place."""
        deadline_1 = date.today() + timedelta(days=30)
        goal_1 = StudentPreparationGoalCreate(
            targetCompanyId="comp_general_baseline",
            targetRole="Junior Developer",
            assessmentType=AssessmentType.TECHNICAL_SCREEN,
            deadlineDate=deadline_1,
            dailyStudyHours=1.5,
            studyDaysPerWeek=5,
        )

        saved_1 = goal_repo.create_or_update_for_student("student_update", goal_1)
        original_id = saved_1.id
        original_created_at = saved_1.created_at

        # Update with new values
        deadline_2 = date.today() + timedelta(days=60)
        goal_2 = StudentPreparationGoalCreate(
            targetCompanyId="comp_amazon",
            targetRole="Full Stack Engineer",
            assessmentType=AssessmentType.ONLINE_ASSESSMENT,
            deadlineDate=deadline_2,
            dailyStudyHours=3.0,
            studyDaysPerWeek=6,
        )

        saved_2 = goal_repo.create_or_update_for_student("student_update", goal_2)

        # Same entity ID and created_at preserved; updated fields modified
        assert saved_2.id == original_id
        assert saved_2.created_at == original_created_at
        assert saved_2.target_company_id == "comp_amazon"
        assert saved_2.target_role == "Full Stack Engineer"
        assert saved_2.deadline_date == deadline_2
        assert saved_2.daily_study_hours == 3.0
        assert saved_2.study_days_per_week == 6

        # DB has exactly 1 record for this student
        fetched = goal_repo.get_for_student("student_update")
        assert fetched is not None
        assert fetched.id == original_id
        assert fetched.target_company_id == "comp_amazon"

    def test_update_status(self, goal_repo: SqliteGoalRepository):
        """Update goal status to completed or paused."""
        future_date = date.today() + timedelta(days=20)
        goal_data = StudentPreparationGoalCreate(
            deadlineDate=future_date,
            dailyStudyHours=1.0,
            studyDaysPerWeek=5,
        )
        saved = goal_repo.create_or_update_for_student("student_status", goal_data)

        # Transition to COMPLETED
        updated = goal_repo.update_status_for_student("student_status", GoalStatus.COMPLETED)
        assert updated is not None
        assert updated.status == GoalStatus.COMPLETED

        # Since it is no longer ACTIVE, get_for_student returns None
        assert goal_repo.get_for_student("student_status") is None

        # But get_by_id still retrieves the historical record
        historical = goal_repo.get_by_id("student_status", saved.id)
        assert historical is not None
        assert historical.status == GoalStatus.COMPLETED

    def test_student_tenant_isolation(self, goal_repo: SqliteGoalRepository):
        """Student Alpha and Student Beta cannot access or mutate each other's goals."""
        deadline_a = date.today() + timedelta(days=25)
        deadline_b = date.today() + timedelta(days=35)

        goal_a = goal_repo.create_or_update_for_student(
            "student_alpha",
            StudentPreparationGoalCreate(
                targetCompanyId="comp_amazon",
                deadlineDate=deadline_a,
                dailyStudyHours=2.0,
                studyDaysPerWeek=5,
            ),
        )

        goal_b = goal_repo.create_or_update_for_student(
            "student_beta",
            StudentPreparationGoalCreate(
                targetCompanyId="comp_general_baseline",
                deadlineDate=deadline_b,
                dailyStudyHours=1.0,
                studyDaysPerWeek=4,
            ),
        )

        # Alpha sees only Alpha's goal
        fetched_a = goal_repo.get_for_student("student_alpha")
        assert fetched_a is not None
        assert fetched_a.id == goal_a.id
        assert fetched_a.target_company_id == "comp_amazon"

        # Beta sees only Beta's goal
        fetched_b = goal_repo.get_for_student("student_beta")
        assert fetched_b is not None
        assert fetched_b.id == goal_b.id
        assert fetched_b.target_company_id == "comp_general_baseline"

        # Cross-tenant get_by_id returns None
        assert goal_repo.get_by_id("student_alpha", goal_b.id) is None
        assert goal_repo.get_by_id("student_beta", goal_a.id) is None

    def test_persistence_across_restart(self, temp_db_path: Path):
        """Goal data survives repository teardown and re-instantiation."""
        future_date = date.today() + timedelta(days=40)
        repo1 = SqliteGoalRepository(db_path=temp_db_path)
        saved = repo1.create_or_update_for_student(
            "student_persist",
            StudentPreparationGoalCreate(
                targetCompanyId="comp_amazon",
                deadlineDate=future_date,
                dailyStudyHours=2.0,
                studyDaysPerWeek=6,
            ),
        )
        repo1.close()

        # Simulate fresh process restart by creating a new repository instance
        repo2 = SqliteGoalRepository(db_path=temp_db_path)
        fetched = repo2.get_for_student("student_persist")
        assert fetched is not None
        assert fetched.id == saved.id
        assert fetched.deadline_date == future_date
        assert fetched.daily_study_hours == 2.0
        assert fetched.study_days_per_week == 6
        repo2.close()

    def test_coexistence_with_attempt_repository(self, temp_db_path: Path):
        """SqliteAttemptRepository and SqliteGoalRepository coexist in same DB file safely."""
        attempt_repo = SqliteAttemptRepository(db_path=temp_db_path)
        goal_repo = SqliteGoalRepository(db_path=temp_db_path)

        # 1. Create an attempt
        attempt = attempt_repo.create(
            student_id="student_both",
            create_data=AttemptCreateRequest(problem_id="prob_two_sum"),
        )
        assert attempt.id.startswith("att_")

        # 2. Create a goal
        future_date = date.today() + timedelta(days=30)
        goal = goal_repo.create_or_update_for_student(
            student_id="student_both",
            goal_data=StudentPreparationGoalCreate(deadlineDate=future_date),
        )
        assert goal.id.startswith("goal_")

        # 3. Verify attempt records are completely unaffected
        fetched_att = attempt_repo.get_by_id("student_both", attempt.id)
        assert fetched_att is not None
        assert fetched_att.problem_id == "prob_two_sum"

        # 4. Verify goal record is intact
        fetched_goal = goal_repo.get_for_student("student_both")
        assert fetched_goal is not None
        assert fetched_goal.id == goal.id

        attempt_repo.close()
        goal_repo.close()

    def test_corrupted_row_handling(self, temp_db_path: Path):
        """Corrupted rows in database fail safely and return None without crashing."""
        repo = SqliteGoalRepository(db_path=temp_db_path)

        # Insert a malformed row directly via SQL
        with sqlite3.connect(str(temp_db_path)) as conn:
            conn.execute(
                """
                INSERT INTO preparation_goals (
                    id, student_id, target_company_id, target_role, assessment_type,
                    deadline_date, daily_study_hours, study_days_per_week, status,
                    created_at, updated_at
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?);
                """,
                (
                    "goal_corrupt",
                    "student_corrupt",
                    None,
                    "Dev",
                    "INVALID_ASSESSMENT_TYPE",  # Invalid enum value
                    "not-a-date",               # Malformed date
                    1.5,
                    5,
                    "active",
                    "2026-10-18T00:00:00Z",
                    "2026-10-18T00:00:00Z",
                ),
            )

        # Safe retrieval returns None rather than raising an unhandled exception
        result = repo.get_for_student("student_corrupt")
        assert result is None
        repo.close()

    def test_in_memory_mode(self):
        """SqliteGoalRepository works seamlessly with :memory: mode."""
        repo = SqliteGoalRepository(db_path=":memory:")
        future_date = date.today() + timedelta(days=20)
        saved = repo.create_or_update_for_student(
            "student_mem",
            StudentPreparationGoalCreate(deadlineDate=future_date),
        )
        assert saved.id.startswith("goal_")
        assert repo.get_for_student("student_mem") is not None
        repo.close()
