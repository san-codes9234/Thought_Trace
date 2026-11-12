"""Seed curated company assessment profiles aligned with verified public documentation.

PROVENANCE POLICY:
Thought Trace strictly limits company profiles to verified public information
or canonical baseline benchmarks. Question frequency leaks, secret rubrics,
or unverified forum rumors are prohibited.
"""
from typing import Dict, List, Optional, Tuple
from backend.app.schemas.company import (
    CompanyAssessmentProfile,
    CompanyTier,
    ProfileConfidence,
    PreparationArchetype,
    KiitRecruitmentStatus,
)
from backend.app.data.skills import SUPPORTED_SKILL_IDS

# Default uniform weight across all supported canonical skills
DEFAULT_UNIFORM_WEIGHTS: Dict[str, float] = {
    skill_id: 1.0 for skill_id in SUPPORTED_SKILL_IDS
}

# ==============================================================================
# Shared Preparation Archetype Base Weights (Phase 18)
# ==============================================================================
# 1. Advanced Coding Archetype: TCS Digital, TCS Prime, Infosys SP, Infosys DSE
# Prioritizes 1D DP, Graphs BFS/DFS, BST Invariants, Monotonic Stacks, Rotated Binary Search
ARCHETYPE_ADVANCED_CODING_WEIGHTS: Dict[str, float] = {
    "skill_dp_1d": 1.35,
    "skill_graphs_bfs_dfs": 1.30,
    "skill_trees_bst": 1.25,
    "skill_stacks_monotonic": 1.20,
    "skill_binary_search": 1.15,
    "skill_arrays_hashing": 1.15,
    "skill_sliding_window": 1.15,
    "skill_two_pointers": 1.10,
    "skill_trees_traversal": 1.10,
    "skill_linked_lists": 1.00,
}

# 2. Product-Oriented Technical Archetype: HighRadius
# Prioritizes Arrays & Hashing, Linked Lists, Sliding Window, Two Pointers, Tree Traversals
ARCHETYPE_PRODUCT_ORIENTED_WEIGHTS: Dict[str, float] = {
    "skill_arrays_hashing": 1.35,
    "skill_linked_lists": 1.30,
    "skill_sliding_window": 1.25,
    "skill_two_pointers": 1.20,
    "skill_trees_traversal": 1.20,
    "skill_stacks_monotonic": 1.10,
    "skill_binary_search": 1.05,
    "skill_dp_1d": 1.00,
    "skill_graphs_bfs_dfs": 0.95,
    "skill_trees_bst": 0.90,
}

# 3. Broad Graduate Technical Archetype: Wipro Turbo
# Prioritizes Linear Structures, Fast Frequency Lookups, Inward Two Pointers, Stacks
ARCHETYPE_BROAD_GRADUATE_WEIGHTS: Dict[str, float] = {
    "skill_arrays_hashing": 1.30,
    "skill_two_pointers": 1.25,
    "skill_stacks_monotonic": 1.15,
    "skill_binary_search": 1.15,
    "skill_linked_lists": 1.10,
    "skill_sliding_window": 1.10,
    "skill_trees_traversal": 1.05,
    "skill_dp_1d": 1.00,
    "skill_graphs_bfs_dfs": 0.90,
    "skill_trees_bst": 0.90,
}


# ==============================================================================
# Curated Company Profiles
# ==============================================================================

# 1. Canonical General Software Engineering Technical Screen Baseline
GENERAL_BASELINE_PROFILE = CompanyAssessmentProfile(
    id="comp_general_baseline",
    displayName="General Software Engineering Technical Screen",
    tier=CompanyTier.TIER_BASELINE,
    confidence=ProfileConfidence.CONFIRMED_PUBLIC_BASELINE,
    archetype=PreparationArchetype.CANONICAL_BASELINE,
    hiringTrackId="track_general_baseline",
    kiitRecruitmentStatus=KiitRecruitmentStatus.NOT_APPLICABLE,
    sourceCitation="Industry canonical early-career CS screening curricula & standard technical screen benchmarks",
    lastVerifiedAt="2026-10-18",
    assessmentFormat="Standard 45-60 minute coding screen covering foundational data structures and clean code.",
    skillPriorityWeights=dict(DEFAULT_UNIFORM_WEIGHTS),
    typicalDifficultyMix={
        "easy": 0.40,
        "medium": 0.50,
        "hard": 0.10,
    },
    limitationsDisclaimer=(
        "Standard technical screen baseline. Use when preparing for companies "
        "without a verified specific profile. Covers canonical data structures and algorithms."
    ),
    nonDsaGuidance=[
        "Diagnostic baseline: practice foundational CS data structures before company specialization.",
    ],
)

# 2. Amazon Technical Screen & Online Assessment (Publicly Verified Guide)
AMAZON_ASSESSMENT_PROFILE = CompanyAssessmentProfile(
    id="comp_amazon",
    displayName="Amazon Technical Screen & Online Assessment",
    tier=CompanyTier.TIER_ENTERPRISE,
    confidence=ProfileConfidence.PUBLIC_DOCS_VERIFIED,
    archetype=PreparationArchetype.ENTERPRISE_TECH,
    hiringTrackId="track_amazon_sde",
    kiitRecruitmentStatus=KiitRecruitmentStatus.VERIFIED_PERIODIC_CAMPUS,
    sourceCitation="https://www.amazon.jobs/content/interviewing-at-amazon",
    lastVerifiedAt="2026-01-15",
    assessmentFormat="Online Assessment (OA1/OA2: automated test cases, 70-90 minutes, 2 coding problems).",
    skillPriorityWeights={
        "skill_arrays_hashing": 1.30,
        "skill_trees_traversal": 1.30,
        "skill_two_pointers": 1.20,
        "skill_sliding_window": 1.20,
        "skill_binary_search": 1.10,
        "skill_trees_bst": 1.10,
        "skill_linked_lists": 1.00,
        "skill_stacks_monotonic": 1.00,
        "skill_graphs_bfs_dfs": 0.90,
        "skill_dp_1d": 0.80,
    },
    typicalDifficultyMix={
        "easy": 0.30,
        "medium": 0.60,
        "hard": 0.10,
    },
    limitationsDisclaimer=(
        "Synthesized from official Amazon public candidate documentation. Emphasizes clean code, "
        "linear structures, and tree traversals. Does not represent confidential assessment material "
        "or guarantee specific interview questions or hiring outcomes."
    ),
    nonDsaGuidance=[
        "Amazon Leadership Principles (Behavioral round evaluation)",
        "Work Style Assessment / Work Simulation (OA Part 2)",
    ],
)

# 3. TCS Digital (National Qualifier Test Advanced Track)
TCS_DIGITAL_PROFILE = CompanyAssessmentProfile(
    id="comp_tcs_digital",
    displayName="TCS Digital (National Qualifier Test)",
    tier=CompanyTier.TIER_GROWTH,
    confidence=ProfileConfidence.PUBLIC_DOCS_VERIFIED,
    archetype=PreparationArchetype.ADVANCED_CODING,
    hiringTrackId="track_tcs_digital",
    kiitRecruitmentStatus=KiitRecruitmentStatus.VERIFIED_ANNUAL_CAMPUS,
    sourceCitation="https://learning.tcsion.com/hub/national-qualifier-test/",
    lastVerifiedAt="2026-10-20",
    assessmentFormat="TCS NQT: Part A Foundation (Numerical, Verbal, Reasoning) + Part B Advanced Cognitive + Advanced Coding (2 problems, 90 mins).",
    skillPriorityWeights={
        **ARCHETYPE_ADVANCED_CODING_WEIGHTS,
        "skill_arrays_hashing": 1.25,
        "skill_two_pointers": 1.20,
        "skill_sliding_window": 1.20,
        "skill_dp_1d": 1.30,
        "skill_graphs_bfs_dfs": 1.25,
    },
    typicalDifficultyMix={
        "easy": 0.25,
        "medium": 0.60,
        "hard": 0.15,
    },
    limitationsDisclaimer=(
        "Curated based on official TCS NQT public candidate guidelines. Focuses on advanced coding patterns "
        "(arrays, strings, greedy, dynamic programming). Does not simulate internal NQT test banks or predict selection."
    ),
    nonDsaGuidance=[
        "Numerical Ability (20 questions, 25 mins)",
        "Verbal Ability (25 questions, 25 mins)",
        "Reasoning Ability (20 questions, 25 mins)",
        "Advanced Quantitative & Reasoning (15 questions, 25 mins)",
    ],
)

# 4. TCS Prime (High-Package Coding Track)
TCS_PRIME_PROFILE = CompanyAssessmentProfile(
    id="comp_tcs_prime",
    displayName="TCS Prime (High-Package Coding Track)",
    tier=CompanyTier.TIER_ENTERPRISE,
    confidence=ProfileConfidence.PUBLIC_DOCS_VERIFIED,
    archetype=PreparationArchetype.ADVANCED_CODING,
    hiringTrackId="track_tcs_prime",
    kiitRecruitmentStatus=KiitRecruitmentStatus.VERIFIED_ANNUAL_CAMPUS,
    sourceCitation="https://learning.tcsion.com/hub/national-qualifier-test/",
    lastVerifiedAt="2026-10-20",
    assessmentFormat="TCS NQT Advanced: Part A & B Cognitive + Advanced Coding (2-3 challenging problems, 90 mins). Top coders shortlisted for Prime interviews.",
    skillPriorityWeights={
        **ARCHETYPE_ADVANCED_CODING_WEIGHTS,
        "skill_dp_1d": 1.40,
        "skill_graphs_bfs_dfs": 1.35,
        "skill_trees_bst": 1.30,
        "skill_stacks_monotonic": 1.25,
        "skill_binary_search": 1.20,
    },
    typicalDifficultyMix={
        "easy": 0.15,
        "medium": 0.65,
        "hard": 0.20,
    },
    limitationsDisclaimer=(
        "Synthesized from public TCS NQT Advanced candidate frameworks. Targets top-bracket algorithmic evaluation. "
        "Does not represent confidential assessment material or guarantee hiring outcomes."
    ),
    nonDsaGuidance=[
        "Advanced Quantitative Ability & Data Interpretation",
        "Advanced Logical Reasoning Puzzles",
        "System Architecture & Core CS Fundamentals for Technical Round",
    ],
)

# 5. Infosys Specialist Programmer (HackWithInfy / Campus SP)
INFOSYS_SP_PROFILE = CompanyAssessmentProfile(
    id="comp_infosys_sp",
    displayName="Infosys Specialist Programmer (HackWithInfy / Campus SP)",
    tier=CompanyTier.TIER_ENTERPRISE,
    confidence=ProfileConfidence.PUBLIC_DOCS_VERIFIED,
    archetype=PreparationArchetype.ADVANCED_CODING,
    hiringTrackId="track_infosys_sp",
    kiitRecruitmentStatus=KiitRecruitmentStatus.VERIFIED_ANNUAL_CAMPUS,
    sourceCitation="https://www.infosys.com/careers/",
    lastVerifiedAt="2026-10-20",
    assessmentFormat="Infosys Coding Assessment: 3 coding problems across Easy (~20 pts), Medium (~30 pts), and Hard (~50 pts) in 180 minutes.",
    skillPriorityWeights={
        **ARCHETYPE_ADVANCED_CODING_WEIGHTS,
        "skill_dp_1d": 1.40,
        "skill_graphs_bfs_dfs": 1.40,
        "skill_trees_bst": 1.30,
        "skill_stacks_monotonic": 1.25,
        "skill_binary_search": 1.20,
    },
    typicalDifficultyMix={
        "easy": 0.15,
        "medium": 0.60,
        "hard": 0.25,
    },
    limitationsDisclaimer=(
        "Grounded in public Infosys candidate instructions and verified competitive coding formats. "
        "Emphasizes rigorous DP, graph, and optimization problems. Does not reflect internal question pools."
    ),
    nonDsaGuidance=[
        "Strict Automated Test Cases with Hidden Edge Cases",
        "Code Explanation & Complexity Dry-Runs in Technical Interview",
        "Core CS Fundamentals (DBMS, OS, OOP)",
    ],
)

# 6. Infosys Digital Specialist Engineer (DSE Track)
INFOSYS_DSE_PROFILE = CompanyAssessmentProfile(
    id="comp_infosys_dse",
    displayName="Infosys Digital Specialist Engineer (DSE Track)",
    tier=CompanyTier.TIER_GROWTH,
    confidence=ProfileConfidence.PUBLIC_DOCS_VERIFIED,
    archetype=PreparationArchetype.ADVANCED_CODING,
    hiringTrackId="track_infosys_dse",
    kiitRecruitmentStatus=KiitRecruitmentStatus.VERIFIED_ANNUAL_CAMPUS,
    sourceCitation="https://www.infosys.com/careers/",
    lastVerifiedAt="2026-10-20",
    assessmentFormat="Infosys Coding Assessment: 3 problems in 180 minutes. Focuses on solid performance on Question 1 (Easy) and Question 2 (Medium).",
    skillPriorityWeights={
        **ARCHETYPE_ADVANCED_CODING_WEIGHTS,
        "skill_arrays_hashing": 1.25,
        "skill_two_pointers": 1.20,
        "skill_sliding_window": 1.20,
        "skill_dp_1d": 1.25,
        "skill_graphs_bfs_dfs": 1.25,
        "skill_trees_bst": 1.15,
    },
    typicalDifficultyMix={
        "easy": 0.30,
        "medium": 0.55,
        "hard": 0.15,
    },
    limitationsDisclaimer=(
        "Based on public Infosys recruitment frameworks. Targets foundational to intermediate data structures "
        "and algorithmic fluency without requiring Hard-tier problem clearing."
    ),
    nonDsaGuidance=[
        "Syntax & Language Fluency in C++/Java/Python",
        "Time Complexity Optimization to prevent TLE",
        "Technical Interview Code Walkthroughs",
    ],
)

# 7. HighRadius Enterprise Software Track
HIGHRADIUS_PROFILE = CompanyAssessmentProfile(
    id="comp_highradius",
    displayName="HighRadius Enterprise Software & FinTech Track",
    tier=CompanyTier.TIER_GROWTH,
    confidence=ProfileConfidence.COMMUNITY_CURATED,
    archetype=PreparationArchetype.PRODUCT_ORIENTED_TECHNICAL,
    hiringTrackId="track_highradius_placement",
    kiitRecruitmentStatus=KiitRecruitmentStatus.VERIFIED_ANNUAL_CAMPUS,
    sourceCitation="https://www.highradius.com/careers/",
    lastVerifiedAt="2026-10-20",
    assessmentFormat="Online Assessment (~3 hrs 15 mins): Aptitude (30 mins) + 3-4 coding problems (2.5 hrs on Mettl/HackerRank). Focuses on string/array manipulation and complexity.",
    skillPriorityWeights=dict(ARCHETYPE_PRODUCT_ORIENTED_WEIGHTS),
    typicalDifficultyMix={
        "easy": 0.35,
        "medium": 0.55,
        "hard": 0.10,
    },
    limitationsDisclaimer=(
        "Curated from verified candidate documentation and university relations reports. "
        "Emphasizes clean coding, collection operations, and zero TLE errors. Does not predict internship or placement selection."
    ),
    nonDsaGuidance=[
        "SQL & Relational DBMS (Joins, Aggregations, Group By)",
        "Core Java & OOP (Collections, Polymorphism, Exception Handling)",
        "Quantitative Aptitude & Logical Reasoning (Round 1)",
    ],
)

# 8. Wipro Turbo Engineering Track
WIPRO_TURBO_PROFILE = CompanyAssessmentProfile(
    id="comp_wipro_turbo",
    displayName="Wipro Turbo Engineering Assessment",
    tier=CompanyTier.TIER_GROWTH,
    confidence=ProfileConfidence.PUBLIC_DOCS_VERIFIED,
    archetype=PreparationArchetype.BROAD_GRADUATE_TECHNICAL,
    hiringTrackId="track_wipro_turbo",
    kiitRecruitmentStatus=KiitRecruitmentStatus.VERIFIED_ANNUAL_CAMPUS,
    sourceCitation="https://careers.wipro.com/",
    lastVerifiedAt="2026-10-20",
    assessmentFormat="Wipro Elite/Turbo Assessment: Quants (16m), Logical (14m), Verbal (18m), Written Comm (20m) + Coding (2 problems, 60 mins).",
    skillPriorityWeights=dict(ARCHETYPE_BROAD_GRADUATE_WEIGHTS),
    typicalDifficultyMix={
        "easy": 0.50,
        "medium": 0.45,
        "hard": 0.05,
    },
    limitationsDisclaimer=(
        "Derived from public Wipro National Talent Hunt guidelines. Prioritizes linear data structures, speed, and edge-case correctness. "
        "Does not simulate internal assessment test cases."
    ),
    nonDsaGuidance=[
        "Quantitative Aptitude (16 questions, 16 mins)",
        "Logical Reasoning (14 questions, 14 mins)",
        "Verbal Ability (18 questions, 18 mins)",
        "Written Communication / Essay Evaluation (1 topic, 20 mins)",
    ],
)


# Master Curated Company List
SEED_COMPANIES: List[CompanyAssessmentProfile] = [
    GENERAL_BASELINE_PROFILE,
    AMAZON_ASSESSMENT_PROFILE,
    TCS_DIGITAL_PROFILE,
    TCS_PRIME_PROFILE,
    INFOSYS_SP_PROFILE,
    INFOSYS_DSE_PROFILE,
    HIGHRADIUS_PROFILE,
    WIPRO_TURBO_PROFILE,
]

SEED_COMPANIES_MAP: Dict[str, CompanyAssessmentProfile] = {
    c.id: c for c in SEED_COMPANIES
}


def get_company_profile(
    company_id: Optional[str],
) -> Tuple[CompanyAssessmentProfile, bool]:
    """Retrieve an assessment profile by ID, falling back gracefully to the general baseline.

    Args:
        company_id: Identifier of the requested company profile (e.g. 'comp_amazon') or None.

    Returns:
        Tuple of (profile, is_fallback), where is_fallback is True if the general
        baseline was substituted because company_id was None or not found.
    """
    if company_id and company_id in SEED_COMPANIES_MAP:
        return SEED_COMPANIES_MAP[company_id], False

    # Graceful fallback to verified general baseline
    return GENERAL_BASELINE_PROFILE, True
