"""SQLite-backed assessment repository implementation for durable local persistence."""
from contextlib import contextmanager
from datetime import datetime, timezone
import json
import logging
from pathlib import Path
import sqlite3
import threading
from typing import Generator, List, Optional, Tuple, Union

from backend.app.repositories.base import (
    ActiveAssessmentConflictError,
    AssessmentRepository,
)
from backend.app.repositories.sqlite_attempt_repository import get_default_sqlite_db_path
from backend.app.schemas.assessment import (
    AssessmentProblemSelection,
    AssessmentResponse,
    AssessmentStatus,
    AssessmentSummary,
)

logger = logging.getLogger(__name__)

INIT_ASSESSMENT_STATEMENTS = [
    """
    CREATE TABLE IF NOT EXISTS schema_versions (
        version INTEGER PRIMARY KEY,
        applied_at TEXT NOT NULL
    );
    """,
    """
    CREATE TABLE IF NOT EXISTS assessments (
        id TEXT PRIMARY KEY,
        student_id TEXT NOT NULL,
        title TEXT NOT NULL,
        status TEXT NOT NULL,
        preset TEXT,
        target_company_id TEXT,
        duration_minutes INTEGER NOT NULL,
        started_at TEXT NOT NULL,
        expires_at TEXT NOT NULL,
        completed_at TEXT,
        problem_ids_json TEXT NOT NULL,
        problem_selections_json TEXT NOT NULL,
        submitted_problem_ids_json TEXT NOT NULL DEFAULT '[]',
        summary_json TEXT,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
    );
    """,
    """
    CREATE INDEX IF NOT EXISTS idx_assessments_student_started
    ON assessments(student_id, started_at DESC);
    """,
    """
    CREATE UNIQUE INDEX IF NOT EXISTS uq_assessments_student_active
    ON assessments(student_id) WHERE status = 'in_progress';
    """,
]


def _row_to_assessment(row: sqlite3.Row) -> Optional[AssessmentResponse]:
    """Convert a SQLite row to an AssessmentResponse instance."""
    if row is None:
        return None

    try:
        prob_ids = json.loads(row["problem_ids_json"])
    except Exception:
        prob_ids = []

    try:
        selections_raw = json.loads(row["problem_selections_json"])
        problem_selections = [AssessmentProblemSelection.model_validate(s) for s in selections_raw]
    except Exception:
        problem_selections = []

    try:
        submitted_ids = json.loads(row["submitted_problem_ids_json"])
    except Exception:
        submitted_ids = []

    summary = None
    if row["summary_json"]:
        try:
            summary = AssessmentSummary.model_validate_json(row["summary_json"])
        except Exception:
            summary = None

    return AssessmentResponse(
        id=row["id"],
        studentId=row["student_id"],
        title=row["title"],
        status=AssessmentStatus(row["status"]),
        preset=row["preset"],
        targetCompanyId=row["target_company_id"],
        durationMinutes=row["duration_minutes"],
        startedAt=row["started_at"],
        expiresAt=row["expires_at"],
        completedAt=row["completed_at"],
        problemIds=prob_ids,
        problemSelections=problem_selections,
        submittedProblemIds=submitted_ids,
        summary=summary,
        createdAt=row["created_at"],
        updatedAt=row["updated_at"],
    )


class SqliteAssessmentRepository(AssessmentRepository):
    """Thread-safe SQLite repository for student timed coding assessments."""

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
        with self._get_connection() as conn:
            with conn:
                for stmt in INIT_ASSESSMENT_STATEMENTS:
                    conn.execute(stmt)

    def create(
        self,
        student_id: str,
        assessment: AssessmentResponse,
    ) -> AssessmentResponse:
        with self._get_connection() as conn:
            try:
                with conn:
                    # Check active assessment conflict first
                    cursor = conn.execute(
                        "SELECT id FROM assessments WHERE student_id = ? AND status = 'in_progress'",
                        (student_id,),
                    )
                    active_row = cursor.fetchone()
                    if active_row and assessment.status == AssessmentStatus.IN_PROGRESS:
                        raise ActiveAssessmentConflictError(student_id, active_row["id"])

                    conn.execute(
                        """
                        INSERT INTO assessments (
                            id, student_id, title, status, preset, target_company_id,
                            duration_minutes, started_at, expires_at, completed_at,
                            problem_ids_json, problem_selections_json, submitted_problem_ids_json,
                            summary_json, created_at, updated_at
                        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                        """,
                        (
                            assessment.id,
                            student_id,
                            assessment.title,
                            assessment.status.value,
                            assessment.preset,
                            assessment.target_company_id,
                            assessment.duration_minutes,
                            assessment.started_at,
                            assessment.expires_at,
                            assessment.completed_at,
                            json.dumps(assessment.problem_ids),
                            json.dumps([s.model_dump(by_alias=True) for s in assessment.problem_selections]),
                            json.dumps(assessment.submitted_problem_ids),
                            assessment.summary.model_dump_json(by_alias=True) if assessment.summary else None,
                            assessment.created_at,
                            assessment.updated_at,
                        ),
                    )
            except sqlite3.IntegrityError:
                # Catch unique index constraint violation
                cursor = conn.execute(
                    "SELECT id FROM assessments WHERE student_id = ? AND status = 'in_progress'",
                    (student_id,),
                )
                active_row = cursor.fetchone()
                active_id = active_row["id"] if active_row else "unknown"
                raise ActiveAssessmentConflictError(student_id, active_id)

        return assessment

    def get_active_for_student(
        self,
        student_id: str,
    ) -> Optional[AssessmentResponse]:
        with self._get_connection() as conn:
            cursor = conn.execute(
                """
                SELECT * FROM assessments
                WHERE student_id = ? AND status = 'in_progress'
                ORDER BY started_at DESC LIMIT 1
                """,
                (student_id,),
            )
            row = cursor.fetchone()
            return _row_to_assessment(row)

    def get_by_id(
        self,
        student_id: str,
        assessment_id: str,
    ) -> Optional[AssessmentResponse]:
        with self._get_connection() as conn:
            cursor = conn.execute(
                "SELECT * FROM assessments WHERE id = ? AND student_id = ?",
                (assessment_id, student_id),
            )
            row = cursor.fetchone()
            return _row_to_assessment(row)

    def update(
        self,
        student_id: str,
        assessment: AssessmentResponse,
    ) -> Optional[AssessmentResponse]:
        now_iso = datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
        with self._get_connection() as conn:
            with conn:
                cursor = conn.execute(
                    """
                    UPDATE assessments SET
                        title = ?,
                        status = ?,
                        completed_at = ?,
                        submitted_problem_ids_json = ?,
                        summary_json = ?,
                        updated_at = ?
                    WHERE id = ? AND student_id = ?
                    """,
                    (
                        assessment.title,
                        assessment.status.value,
                        assessment.completed_at,
                        json.dumps(assessment.submitted_problem_ids),
                        assessment.summary.model_dump_json(by_alias=True) if assessment.summary else None,
                        now_iso,
                        assessment.id,
                        student_id,
                    ),
                )
                if cursor.rowcount == 0:
                    return None

        return self.get_by_id(student_id, assessment.id)

    def list_by_student(
        self,
        student_id: str,
        limit: int = 20,
        offset: int = 0,
    ) -> Tuple[List[AssessmentResponse], int]:
        with self._get_connection() as conn:
            count_cursor = conn.execute(
                "SELECT COUNT(*) as total FROM assessments WHERE student_id = ?",
                (student_id,),
            )
            total = count_cursor.fetchone()["total"]

            cursor = conn.execute(
                """
                SELECT * FROM assessments
                WHERE student_id = ?
                ORDER BY started_at DESC
                LIMIT ? OFFSET ?
                """,
                (student_id, limit, offset),
            )
            rows = cursor.fetchall()
            items = [_row_to_assessment(r) for r in rows if r is not None]

        return [it for it in items if it is not None], total

    def close(self) -> None:
        if self._memory_conn is not None:
            try:
                self._memory_conn.close()
            except Exception:
                pass
            self._memory_conn = None

