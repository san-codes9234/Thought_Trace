"""In-memory assessment repository implementation for fast, isolated test execution."""
from datetime import datetime, timezone
import threading
from typing import Dict, List, Optional, Tuple

from backend.app.repositories.base import (
    ActiveAssessmentConflictError,
    AssessmentRepository,
)
from backend.app.schemas.assessment import AssessmentResponse, AssessmentStatus


class InMemoryAssessmentRepository(AssessmentRepository):
    """In-memory assessment repository enforcing student tenant isolation."""

    def __init__(self):
        self._assessments: Dict[str, AssessmentResponse] = {}
        self._lock = threading.Lock()

    def create(
        self,
        student_id: str,
        assessment: AssessmentResponse,
    ) -> AssessmentResponse:
        with self._lock:
            # Check for existing active in-progress assessment
            for a in self._assessments.values():
                if a.student_id == student_id and a.status == AssessmentStatus.IN_PROGRESS:
                    raise ActiveAssessmentConflictError(student_id, a.id)

            self._assessments[assessment.id] = assessment.model_copy(deep=True)
            return assessment.model_copy(deep=True)

    def get_active_for_student(
        self,
        student_id: str,
    ) -> Optional[AssessmentResponse]:
        with self._lock:
            active_list = [
                a for a in self._assessments.values()
                if a.student_id == student_id and a.status == AssessmentStatus.IN_PROGRESS
            ]
            if not active_list:
                return None
            active_list.sort(key=lambda a: a.started_at, reverse=True)
            return active_list[0].model_copy(deep=True)

    def get_by_id(
        self,
        student_id: str,
        assessment_id: str,
    ) -> Optional[AssessmentResponse]:
        with self._lock:
            a = self._assessments.get(assessment_id)
            if a and a.student_id == student_id:
                return a.model_copy(deep=True)
            return None

    def update(
        self,
        student_id: str,
        assessment: AssessmentResponse,
    ) -> Optional[AssessmentResponse]:
        with self._lock:
            existing = self._assessments.get(assessment.id)
            if existing is None or existing.student_id != student_id:
                return None
            now_iso = datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
            updated = assessment.model_copy(update={"updated_at": now_iso}, deep=True)
            self._assessments[assessment.id] = updated
            return updated.model_copy(deep=True)

    def list_by_student(
        self,
        student_id: str,
        limit: int = 20,
        offset: int = 0,
    ) -> Tuple[List[AssessmentResponse], int]:
        with self._lock:
            all_student = [
                a for a in self._assessments.values()
                if a.student_id == student_id
            ]
            all_student.sort(key=lambda a: a.started_at, reverse=True)
            total = len(all_student)
            items = all_student[offset: offset + limit]
            return [it.model_copy(deep=True) for it in items], total

