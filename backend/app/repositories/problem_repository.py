"""Curated problem catalog repository implementation."""
from typing import Dict, List, Optional, Tuple

from backend.app.data.problems import SEED_PROBLEMS
from backend.app.repositories.base import ProblemRepository
from backend.app.schemas.problem import (
    ProblemDifficulty,
    ProblemResponse,
    ProblemStatus,
)


class CuratedProblemRepository(ProblemRepository):
    """In-memory repository serving the expert-curated problem catalog."""

    def __init__(self, problems: Optional[List[ProblemResponse]] = None):
        self._problems: List[ProblemResponse] = (
            problems if problems is not None else list(SEED_PROBLEMS)
        )
        self._by_id: Dict[str, ProblemResponse] = {p.id: p for p in self._problems}

    def get_all(
        self,
        difficulty: Optional[ProblemDifficulty] = None,
        skill_id: Optional[str] = None,
        status: Optional[ProblemStatus] = None,
        limit: int = 20,
        offset: int = 0,
    ) -> Tuple[List[ProblemResponse], int]:
        """Filter and paginate catalog problems."""
        filtered = self._problems

        if status is not None:
            filtered = [p for p in filtered if p.status == status]

        if difficulty is not None:
            filtered = [p for p in filtered if p.difficulty == difficulty]

        if skill_id is not None:
            filtered = [
                p
                for p in filtered
                if any(m.skill_id == skill_id for m in p.skill_mappings)
            ]

        total = len(filtered)
        paginated = filtered[offset : offset + limit]
        return paginated, total

    def get_by_id(self, problem_id: str) -> Optional[ProblemResponse]:
        """Look up problem by ID. Returns None if not found."""
        return self._by_id.get(problem_id)
