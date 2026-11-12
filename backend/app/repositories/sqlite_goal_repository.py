"""SQLite-backed preparation goal repository implementation for durable local development.

Provides durable, transactional persistence for student preparation goals across
backend restarts. Enforces the single-active-goal invariant at the database engine
level via a partial unique index on (student_id) WHERE status = 'active'.
"""
from contextlib import contextmanager
from datetime import date, datetime, timezone
import logging
from pathlib import Path
import sqlite3
import threading
from typing import Generator, Optional, Union
import uuid

from backend.app.repositories.base import GoalRepository
from backend.app.repositories.sqlite_attempt_repository import get_default_sqlite_db_path
from backend.app.schemas.goal import (
    AssessmentType,
    GoalStatus,
    StudentPreparationGoalCreate,
    StudentPreparationGoalResponse,
)

logger = logging.getLogger(__name__)

INIT_GOAL_STATEMENTS = [
    """
    CREATE TABLE IF NOT EXISTS schema_versions (
        version INTEGER PRIMARY KEY,
        applied_at TEXT NOT NULL
    );
    """,
    """
    CREATE TABLE IF NOT EXISTS preparation_goals (
        id TEXT PRIMARY KEY,
        student_id TEXT NOT NULL,
        target_company_id TEXT,
        target_role TEXT NOT NULL,
        assessment_type TEXT NOT NULL,
        deadline_date TEXT NOT NULL,
        daily_study_hours REAL NOT NULL,
        study_days_per_week INTEGER NOT NULL,
        status TEXT NOT NULL,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
    );
    """,
    """
    CREATE INDEX IF NOT EXISTS idx_preparation_goals_student
    ON preparation_goals(student_id);
    """,
    """
    CREATE UNIQUE INDEX IF NOT EXISTS uq_preparation_goals_student_active
    ON preparation_goals(student_id) WHERE status = 'active';
    """,
]


def _row_to_goal(row: sqlite3.Row) -> Optional[StudentPreparationGoalResponse]:
    """Safely deserialize SQLite row into StudentPreparationGoalResponse."""
    try:
        raw_deadline = row["deadline_date"]
        if isinstance(raw_deadline, str):
            deadline_obj = date.fromisoformat(raw_deadline)
        else:
            deadline_obj = raw_deadline

        return StudentPreparationGoalResponse(
            id=row["id"],
            studentId=row["student_id"],
            targetCompanyId=row["target_company_id"],
            targetRole=row["target_role"],
            assessmentType=AssessmentType(row["assessment_type"]),
            deadlineDate=deadline_obj,
            dailyStudyHours=float(row["daily_study_hours"]),
            studyDaysPerWeek=int(row["study_days_per_week"]),
            status=GoalStatus(row["status"]),
            createdAt=row["created_at"],
            updatedAt=row["updated_at"],
        )
    except Exception as err:
        logger.error("Failed to deserialize preparation goal row %s: %s", row["id"] if "id" in row.keys() else "unknown", err)
        return None


class SqliteGoalRepository(GoalRepository):
    """Thread-safe SQLite preparation goal repository enforcing strict student isolation."""

    def __init__(
        self,
        db_path: Optional[Union[str, Path]] = None,
        timeout_seconds: float = 10.0,
    ):
        if db_path is None:
            self.db_path = get_default_sqlite_db_path()
        elif str(db_path) == ":memory:":
            self.db_path = Path(":memory:")
        else:
            self.db_path = Path(db_path).resolve()

        self.timeout_seconds = timeout_seconds
        self._is_memory = str(self.db_path) == ":memory:"
        self._lock = threading.Lock()

        if not self._is_memory:
            self.db_path.parent.mkdir(parents=True, exist_ok=True)

        self._memory_conn: Optional[sqlite3.Connection] = None
        if self._is_memory:
            self._memory_conn = sqlite3.connect(
                ":memory:",
                timeout=self.timeout_seconds,
                check_same_thread=False,
            )
            self._memory_conn.row_factory = sqlite3.Row
            self._memory_conn.execute("PRAGMA foreign_keys = ON;")
            self._memory_conn.execute(f"PRAGMA busy_timeout = {int(self.timeout_seconds * 1000)};")

        self._init_db()

    @contextmanager
    def _get_connection(self) -> Generator[sqlite3.Connection, None, None]:
        """Provide a thread-safe SQLite connection."""
        if self._is_memory and self._memory_conn is not None:
            with self._lock:
                yield self._memory_conn
        else:
            conn = sqlite3.connect(
                str(self.db_path),
                timeout=self.timeout_seconds,
            )
            conn.row_factory = sqlite3.Row
            conn.execute("PRAGMA foreign_keys = ON;")
            conn.execute(f"PRAGMA busy_timeout = {int(self.timeout_seconds * 1000)};")
            try:
                yield conn
            finally:
                conn.close()

    def _init_db(self) -> None:
        """Safely and idempotently initialize preparation goal tables and indexes."""
        with self._get_connection() as conn:
            with conn:
                for stmt in INIT_GOAL_STATEMENTS:
                    conn.execute(stmt)

    def get_for_student(
        self,
        student_id: str,
    ) -> Optional[StudentPreparationGoalResponse]:
        """Retrieve the active preparation goal for the student, or None."""
        query = """
            SELECT id, student_id, target_company_id, target_role, assessment_type,
                   deadline_date, daily_study_hours, study_days_per_week, status,
                   created_at, updated_at
            FROM preparation_goals
            WHERE student_id = ? AND status = 'active'
            LIMIT 1;
        """
        with self._get_connection() as conn:
            cursor = conn.execute(query, (student_id,))
            row = cursor.fetchone()
            if row is None:
                return None
            return _row_to_goal(row)

    def create_or_update_for_student(
        self,
        student_id: str,
        goal_data: StudentPreparationGoalCreate,
    ) -> StudentPreparationGoalResponse:
        """Create or atomically update the active preparation goal for the student."""
        now_iso = datetime.now(timezone.utc).isoformat()
        deadline_str = goal_data.deadline_date.isoformat()

        with self._get_connection() as conn:
            with conn:
                # Check for existing active goal
                cursor = conn.execute(
                    "SELECT id, created_at FROM preparation_goals WHERE student_id = ? AND status = 'active' LIMIT 1;",
                    (student_id,),
                )
                existing = cursor.fetchone()

                if existing:
                    goal_id = existing["id"]
                    created_at = existing["created_at"]
                    update_sql = """
                        UPDATE preparation_goals
                        SET target_company_id = ?,
                            target_role = ?,
                            assessment_type = ?,
                            deadline_date = ?,
                            daily_study_hours = ?,
                            study_days_per_week = ?,
                            updated_at = ?
                        WHERE id = ? AND student_id = ?;
                    """
                    conn.execute(
                        update_sql,
                        (
                            goal_data.target_company_id,
                            goal_data.target_role,
                            goal_data.assessment_type.value,
                            deadline_str,
                            goal_data.daily_study_hours,
                            goal_data.study_days_per_week,
                            now_iso,
                            goal_id,
                            student_id,
                        ),
                    )
                    logger.info("Updated existing goal %s for student %s in SQLite", goal_id, student_id)
                else:
                    goal_id = f"goal_{uuid.uuid4().hex[:12]}"
                    created_at = now_iso
                    insert_sql = """
                        INSERT INTO preparation_goals (
                            id, student_id, target_company_id, target_role, assessment_type,
                            deadline_date, daily_study_hours, study_days_per_week, status,
                            created_at, updated_at
                        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?);
                    """
                    conn.execute(
                        insert_sql,
                        (
                            goal_id,
                            student_id,
                            goal_data.target_company_id,
                            goal_data.target_role,
                            goal_data.assessment_type.value,
                            deadline_str,
                            goal_data.daily_study_hours,
                            goal_data.study_days_per_week,
                            GoalStatus.ACTIVE.value,
                            created_at,
                            now_iso,
                        ),
                    )
                    logger.info("Created new goal %s for student %s in SQLite", goal_id, student_id)

        return StudentPreparationGoalResponse(
            id=goal_id,
            studentId=student_id,
            targetCompanyId=goal_data.target_company_id,
            targetRole=goal_data.target_role,
            assessmentType=goal_data.assessment_type,
            deadlineDate=goal_data.deadline_date,
            dailyStudyHours=goal_data.daily_study_hours,
            studyDaysPerWeek=goal_data.study_days_per_week,
            status=GoalStatus.ACTIVE,
            createdAt=created_at,
            updatedAt=now_iso,
        )

    def update_status_for_student(
        self,
        student_id: str,
        status: GoalStatus,
    ) -> Optional[StudentPreparationGoalResponse]:
        """Update the status of the student's active goal (e.g. pause, complete, abandon)."""
        now_iso = datetime.now(timezone.utc).isoformat()
        with self._get_connection() as conn:
            with conn:
                cursor = conn.execute(
                    "SELECT id FROM preparation_goals WHERE student_id = ? AND status = 'active' LIMIT 1;",
                    (student_id,),
                )
                row = cursor.fetchone()
                if not row:
                    return None
                goal_id = row["id"]
                conn.execute(
                    "UPDATE preparation_goals SET status = ?, updated_at = ? WHERE id = ?;",
                    (status.value, now_iso, goal_id),
                )

        return self.get_by_id(student_id, goal_id)

    def get_by_id(self, student_id: str, goal_id: str) -> Optional[StudentPreparationGoalResponse]:
        """Retrieve goal by ID strictly scoped to student_id."""
        query = """
            SELECT id, student_id, target_company_id, target_role, assessment_type,
                   deadline_date, daily_study_hours, study_days_per_week, status,
                   created_at, updated_at
            FROM preparation_goals
            WHERE id = ? AND student_id = ?
            LIMIT 1;
        """
        with self._get_connection() as conn:
            cursor = conn.execute(query, (goal_id, student_id))
            row = cursor.fetchone()
            if row is None:
                return None
            return _row_to_goal(row)

    def close(self) -> None:
        """Close connection if in-memory."""
        if self._is_memory and self._memory_conn is not None:
            with self._lock:
                try:
                    self._memory_conn.close()
                except Exception:
                    pass
                self._memory_conn = None
