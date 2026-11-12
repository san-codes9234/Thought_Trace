"""Seed skills catalog with verified parity to src/data/skills.ts.

Granular knowledge components (KCs) for algorithm and data structure mastery,
designed to support interpretable Bayesian Knowledge Tracing.
"""
from typing import Dict, List, TypedDict


class SeedSkill(TypedDict):
    """Structural definition of a seed skill catalog item."""

    id: str
    name: str
    definition: str
    category: str
    prerequisite_skill_ids: List[str]
    associated_tags: List[str]


SEED_SKILLS: List[SeedSkill] = [
    {
        "id": "skill_arrays_hashing",
        "name": "Arrays & Hash-Map Lookups",
        "definition": (
            "Frequency counting, constant-time indexing, and element lookup "
            "using hash tables and array buffers."
        ),
        "category": "arrays_and_hashing",
        "prerequisite_skill_ids": [],
        "associated_tags": ["array", "hash-table", "counting"],
    },
    {
        "id": "skill_two_pointers",
        "name": "Two-Pointer Technique",
        "definition": (
            "Inward-converging or synchronous dual-pointer traversal over ordered "
            "linear sequences to reduce quadratic time complexity."
        ),
        "category": "two_pointers",
        "prerequisite_skill_ids": ["skill_arrays_hashing"],
        "associated_tags": ["two-pointers", "array", "sorting"],
    },
    {
        "id": "skill_sliding_window",
        "name": "Sliding Window",
        "definition": (
            "Dynamic expansion and contraction of contiguous subarray or substring "
            "bounds under invariant criteria."
        ),
        "category": "sliding_window",
        "prerequisite_skill_ids": ["skill_two_pointers"],
        "associated_tags": ["sliding-window", "array", "string"],
    },
    {
        "id": "skill_stacks_monotonic",
        "name": "Stacks & LIFO Processing",
        "definition": (
            "Last-in-first-out evaluation, nested matching (e.g. parentheses), and "
            "monotonic element order preservation."
        ),
        "category": "stacks_and_queues",
        "prerequisite_skill_ids": ["skill_arrays_hashing"],
        "associated_tags": ["stack", "monotonic-stack"],
    },
    {
        "id": "skill_binary_search",
        "name": "Binary Search & Monotonic Spaces",
        "definition": (
            "Logarithmic search halving across sorted sequences or monotonic answer spaces."
        ),
        "category": "binary_search",
        "prerequisite_skill_ids": ["skill_arrays_hashing"],
        "associated_tags": ["binary-search", "array"],
    },
    {
        "id": "skill_linked_lists",
        "name": "Linked List Pointer Manipulation",
        "definition": (
            "Pointer redirection, in-place node reversal, dummy sentinel nodes, and "
            "cycle detection (Floyd’s algorithm)."
        ),
        "category": "linked_lists",
        "prerequisite_skill_ids": ["skill_two_pointers"],
        "associated_tags": ["linked-list", "two-pointers"],
    },
    {
        "id": "skill_trees_traversal",
        "name": "Binary Tree Traversal (DFS/BFS)",
        "definition": (
            "Recursive pre/in/post-order traversals and iterative queue-based breadth-first "
            "level order traversals."
        ),
        "category": "trees_and_traversals",
        "prerequisite_skill_ids": ["skill_stacks_monotonic"],
        "associated_tags": ["tree", "binary-tree", "depth-first-search", "breadth-first-search"],
    },
    {
        "id": "skill_trees_bst",
        "name": "Binary Search Tree Invariants",
        "definition": (
            "Validation, searching, and insertion preserving the left-subtree < node < "
            "right-subtree invariant."
        ),
        "category": "trees_and_traversals",
        "prerequisite_skill_ids": ["skill_trees_traversal"],
        "associated_tags": ["binary-search-tree", "tree"],
    },
    {
        "id": "skill_graphs_bfs_dfs",
        "name": "Graph Traversal & Grid Connected Components",
        "definition": (
            "Graph representation (adjacency lists/grids), cycle detection, and "
            "visited-state tracking via BFS and DFS."
        ),
        "category": "graphs_and_search",
        "prerequisite_skill_ids": ["skill_trees_traversal"],
        "associated_tags": ["graph", "depth-first-search", "breadth-first-search", "matrix"],
    },
    {
        "id": "skill_dp_1d",
        "name": "One-Dimensional Dynamic Programming",
        "definition": (
            "Optimal substructure and overlapping subproblems: state definition, "
            "transition recurrence, and memoization/tabulation."
        ),
        "category": "dynamic_programming",
        "prerequisite_skill_ids": ["skill_arrays_hashing"],
        "associated_tags": ["dynamic-programming", "memoization"],
    },
]

SUPPORTED_SKILLS: List[SeedSkill] = SEED_SKILLS
SUPPORTED_SKILL_IDS: List[str] = [s["id"] for s in SEED_SKILLS]
SUPPORTED_SKILLS_MAP: Dict[str, SeedSkill] = {s["id"]: s for s in SEED_SKILLS}
