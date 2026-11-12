"""Automated catalog parity test verifying 100% synchronization with src/data/problems.ts."""
from collections import Counter
from pathlib import Path
import re
from backend.app.data.problems import SEED_PROBLEMS, SEED_PROBLEMS_MAP
from backend.app.data.skills import SUPPORTED_SKILL_IDS


def test_catalog_seed_count_is_exactly_100():
    """Verify backend catalog provides all 100 seed problems with approved difficulty distribution."""
    assert len(SEED_PROBLEMS) == 100
    assert len(SEED_PROBLEMS_MAP) == 100

    # Verify approved difficulty breakdown: 32 Easy, 54 Medium, 14 Hard
    diff_counts = Counter(p.difficulty.value for p in SEED_PROBLEMS)
    assert diff_counts["easy"] == 32, f"Expected 32 Easy, got {diff_counts['easy']}"
    assert diff_counts["medium"] == 54, f"Expected 54 Medium, got {diff_counts['medium']}"
    assert diff_counts["hard"] == 14, f"Expected 14 Hard, got {diff_counts['hard']}"

    # Verify no duplicate IDs
    ids = [p.id for p in SEED_PROBLEMS]
    assert len(ids) == len(set(ids)), "Duplicate problem IDs detected in SEED_PROBLEMS!"


def test_catalog_parity_against_frontend_source():
    """Verify backend problem catalog has exact parity with src/data/problems.ts."""
    frontend_catalog_path = Path("src/data/problems.ts")
    assert frontend_catalog_path.is_file(), "Frontend catalog src/data/problems.ts not found!"

    content = frontend_catalog_path.read_text(encoding="utf-8")

    # Extract all problem IDs from src/data/problems.ts
    frontend_ids = re.findall(r"id:\s*'([a-z0-9_]+)'", content)
    assert len(frontend_ids) == 100, f"Expected 100 problem IDs in frontend catalog, found {len(frontend_ids)}"

    # Verify ID sequence and existence in backend catalog
    backend_ids = [p.id for p in SEED_PROBLEMS]
    assert backend_ids == frontend_ids, "Backend and frontend problem IDs order/set mismatch!"

    supported_skills_set = set(SUPPORTED_SKILL_IDS)

    for p_id in frontend_ids:
        assert p_id in SEED_PROBLEMS_MAP, f"Problem {p_id} missing from backend catalog!"
        backend_prob = SEED_PROBLEMS_MAP[p_id]

        # Verify honesty policy: isUrlVerified is False for all entries
        assert backend_prob.is_url_verified is False
        assert backend_prob.is_development_seed is True
        assert backend_prob.status == "active"
        assert backend_prob.created_at in ("2026-10-12T00:00:00Z", "2026-10-20T00:00:00Z")
        assert len(backend_prob.skill_mappings) >= 1

        # Check title extraction
        title_match = re.search(rf"id:\s*'{p_id}',\s*title:\s*'((?:\\'|[^'])*)'", content)
        if title_match:
            assert backend_prob.title == title_match.group(1).replace(r"\'", "'")

        # Check difficulty extraction
        diff_match = re.search(rf"id:\s*'{p_id}'.*?difficulty:\s*'([a-z]+)'", content, re.DOTALL)
        if diff_match:
            assert backend_prob.difficulty == diff_match.group(1)

        # Verify all mapped skills are canonical
        for mapping in backend_prob.skill_mappings:
            assert mapping.skill_id in supported_skills_set, f"Unknown skill {mapping.skill_id} in {p_id}"

        # Verify all prerequisite skills are canonical
        for prereq in backend_prob.prerequisite_skill_ids:
            assert prereq in supported_skills_set, f"Unknown prerequisite {prereq} in {p_id}"


def test_catalog_weights_are_strictly_bounded():
    """Verify all skill mapping weights are within (0.0, 1.0] and sum to 1.0 per problem."""
    for prob in SEED_PROBLEMS:
        weight_sum = 0.0
        for mapping in prob.skill_mappings:
            assert 0.0 < mapping.weight <= 1.0
            assert mapping.problem_id == prob.id
            assert mapping.skill_id.startswith("skill_")
            weight_sum += mapping.weight
        assert round(weight_sum, 4) == 1.0, f"Skill mapping weights for {prob.id} sum to {weight_sum}, expected 1.0"

