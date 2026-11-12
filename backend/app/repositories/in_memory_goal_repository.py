"""In-memory goal repository implementation for testing and development."""
from datetime import datetime, timezone
import logging
from typing import Dict, Optional
import uuid

from backend.app.repositories.base import GoalRepository
from backend.app.schemas.goal import (
    GoalStatus,
    StudentPreparationGoalCreate,
    StudentPreparationGoalResponse,
)

logger = logging.getLogger(__name__)


class InMemoryGoalRepository(GoalRepository):
    """In-memory student preparation goal repository for testing and local dev."""

    def __init__(self) -> None:
        self._goals_by_student: Dict[str, StudentPreparationGoalResponse] = {}

    def get_for_student(
        self,
        student_id: str,
    ) -> Optional[StudentPreparationGoalResponse]:
        """Retrieve the active preparation goal for the student, or None."""
        goal = self._goals_by_student.get(student_id)
        if goal and goal.status == GoalStatus.ACTIVE:
            return goal
        return None

    def create_or_update_for_student(
        self,
        student_id: str,
        goal_data: StudentPreparationGoalCreate,
    ) -> StudentPreparationGoalResponse:
        """Create or atomically update the active preparation goal for the student."""
        now_iso = datetime.now(timezone.utc).isoformat()
        existing = self._goals_by_student.get(student_id)

        if existing is not None and existing.status == GoalStatus.ACTIVE:
            # Update existing active goal
            updated_goal = StudentPreparationGoalResponse(
                id=existing.id,
                studentId=student_id,
                targetCompanyId=goal_data.target_company_id,
                targetRole=goal_data.target_role,
                assessmentType=goal_data.assessment_type,
                deadlineDate=goal_data.deadline_date,
                dailyStudyHours=goal_data.daily_study_hours,
                studyDaysPerWeek=goal_data.study_days_per_week,
                status=GoalStatus.ACTIVE,
                createdAt=existing.created_at,
                updatedAt=now_iso,
            )
            self._goals_by_student[student_id] = updated_goal
            logger.info("Updated existing active goal for student %s (id: %s)", student_id, existing.id)
            return updated_goal

        # Create new active goal
        new_id = f"goal_{uuid.uuid4().hex[:12]}"
        new_goal = StudentPreparationGoalResponse(
            id=new_id,
            studentId=student_id,
            targetCompanyId=goal_data.target_company_id,
            targetRole=goal_data.target_role,
            assessmentType=goal_data.assessment_type,
            deadlineDate=goal_data.deadline_date,
            dailyStudyHours=goal_data.daily_study_hours,
            studyDaysPerWeek=goal_data.study_days_per_week,
            status=GoalStatus.ACTIVE,
            createdAt=now_iso,
            updatedAt=now_iso,
        )
        self._goals_by_student[student_id] = new_goal
        logger.info("Created new active goal for student %s (id: %s)", student_id, new_id)
        return new_goal

    def update_status_for_student(
        self,
        student_id: str,
        status: GoalStatus,
    ) -> Optional[StudentPreparationGoalResponse]:
        """Update status of the active goal (e.g. pause, complete, abandon)."""
        existing = self.get_for_student(student_id)
        if existing is None:
            return None

        now_iso = datetime.now(timezone.utc).isoformat()
        updated = StudentPreparationGoalResponse(
            id=existing.id,
            studentId=student_id,
            targetCompanyId=existing.target_company_id,
            targetRole=existing.target_role,
            assessmentType=existing.assessment_type,
            deadlineDate=existing.deadline_date,
            dailyStudyHours=existing.daily_study_hours,
            studyDaysPerWeek=existing.study_days_per_week,
            status=status,
            createdAt=existing.created_at,
            updatedAt=now_iso,
        )
        self._goals_by_student[student_id] = updated
        return updated

    def clear(self) -> None:
        """Clear all stored goals (test helper)."""
        self._goals_by_student.clear()
