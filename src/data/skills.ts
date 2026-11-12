import { Skill } from '../types/skill';

/**
 * ============================================================================
 * Thought Trace — Seed Skills Catalog
 * ============================================================================
 * Foundational knowledge components (KCs) for algorithm and data structure mastery.
 * These skills are specific enough to support granular Bayesian Knowledge Tracing.
 */

export const SEED_SKILLS: readonly Skill[] = [
  {
    id: 'skill_arrays_hashing',
    name: 'Arrays & Hash-Map Lookups',
    definition: 'Frequency counting, constant-time indexing, and element lookup using hash tables and array buffers.',
    category: 'arrays_and_hashing',
    prerequisiteSkillIds: [],
    associatedTags: ['array', 'hash-table', 'counting'],
  },
  {
    id: 'skill_two_pointers',
    name: 'Two-Pointer Technique',
    definition: 'Inward-converging or synchronous dual-pointer traversal over ordered linear sequences to reduce quadratic time complexity.',
    category: 'two_pointers',
    prerequisiteSkillIds: ['skill_arrays_hashing'],
    associatedTags: ['two-pointers', 'array', 'sorting'],
  },
  {
    id: 'skill_sliding_window',
    name: 'Sliding Window',
    definition: 'Dynamic expansion and contraction of contiguous subarray or substring bounds under invariant criteria.',
    category: 'sliding_window',
    prerequisiteSkillIds: ['skill_two_pointers'],
    associatedTags: ['sliding-window', 'array', 'string'],
  },
  {
    id: 'skill_stacks_monotonic',
    name: 'Stacks & LIFO Processing',
    definition: 'Last-in-first-out evaluation, nested matching (e.g. parentheses), and monotonic element order preservation.',
    category: 'stacks_and_queues',
    prerequisiteSkillIds: ['skill_arrays_hashing'],
    associatedTags: ['stack', 'monotonic-stack'],
  },
  {
    id: 'skill_binary_search',
    name: 'Binary Search & Monotonic Spaces',
    definition: 'Logarithmic search halving across sorted sequences or monotonic answer spaces.',
    category: 'binary_search',
    prerequisiteSkillIds: ['skill_arrays_hashing'],
    associatedTags: ['binary-search', 'array'],
  },
  {
    id: 'skill_linked_lists',
    name: 'Linked List Pointer Manipulation',
    definition: 'Pointer redirection, in-place node reversal, dummy sentinel nodes, and cycle detection (Floyd’s algorithm).',
    category: 'linked_lists',
    prerequisiteSkillIds: ['skill_two_pointers'],
    associatedTags: ['linked-list', 'two-pointers'],
  },
  {
    id: 'skill_trees_traversal',
    name: 'Binary Tree Traversal (DFS/BFS)',
    definition: 'Recursive pre/in/post-order traversals and iterative queue-based breadth-first level order traversals.',
    category: 'trees_and_traversals',
    prerequisiteSkillIds: ['skill_stacks_monotonic'],
    associatedTags: ['tree', 'binary-tree', 'depth-first-search', 'breadth-first-search'],
  },
  {
    id: 'skill_trees_bst',
    name: 'Binary Search Tree Invariants',
    definition: 'Validation, searching, and insertion preserving the left-subtree < node < right-subtree invariant.',
    category: 'trees_and_traversals',
    prerequisiteSkillIds: ['skill_trees_traversal'],
    associatedTags: ['binary-search-tree', 'tree'],
  },
  {
    id: 'skill_graphs_bfs_dfs',
    name: 'Graph Traversal & Grid Connected Components',
    definition: 'Graph representation (adjacency lists/grids), cycle detection, and visited-state tracking via BFS and DFS.',
    category: 'graphs_and_search',
    prerequisiteSkillIds: ['skill_trees_traversal'],
    associatedTags: ['graph', 'depth-first-search', 'breadth-first-search', 'matrix'],
  },
  {
    id: 'skill_dp_1d',
    name: 'One-Dimensional Dynamic Programming',
    definition: 'Optimal substructure and overlapping subproblems: state definition, transition recurrence, and memoization/tabulation.',
    category: 'dynamic_programming',
    prerequisiteSkillIds: ['skill_arrays_hashing'],
    associatedTags: ['dynamic-programming', 'memoization'],
  },
] as const;

export const SEED_SKILL_MAP: ReadonlyMap<string, Skill> = new Map(
  SEED_SKILLS.map((s) => [s.id, s])
);
