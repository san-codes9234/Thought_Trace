# THOUGHT TRACE — PROJECT BRAIN & ARCHITECTURAL SOURCE OF TRUTH

> **Single Source of Project Knowledge (`BRAIN.md`)**  
> **Status:** Completed, verified, production-aligned DSA learning & placement preparation platform.  
> **Core Tenet:** Pure, deterministic algorithmic modeling (Corbett & Anderson BKT HMM, bounded recommendation ranking, constraint-based roadmap planning) with durable tenant-isolated SQLite persistence. No external generative AI or non-deterministic LLM dependencies.

---

## 1. PROJECT IDENTITY

### 1.1 What Thought Trace Does
Thought Trace is a metacognitive computer science learning and campus placement preparation platform. It diagnoses algorithmic reasoning strengths, knowledge gaps, and behavioral traps (e.g. overconfidence, prompt-dependency / AI reliance, fatigue) through practice on curated Data Structures & Algorithms (DSA) problems. Rather than merely presenting problem lists, Thought Trace models student latent knowledge using a Bayesian Hidden Markov Model, tracks cognitive reflections alongside binary submission correctness, and compiles constraint-based multi-week preparation schedules tailored to specific enterprise and product company hiring benchmarks.

### 1.2 Primary Users & Intended Workflow
- **Target Audience:** Engineering undergraduates and campus recruitment candidates preparing for technical assessment rounds (specifically calibrated for Indian campus recruitment archetypes such as TCS, Infosys, Wipro, HighRadius, and Amazon).
- **Core User Journey:**
  1. **Authentication & Session Onboarding:** Local student authentication or gated developer student session (`usr_student_dev_local`).
  2. **Target Goal Formulation:** Set a preparation goal with a target company profile, target role, daily study hours (0.5–8.0), active study days per week (1–7), and a future calendar deadline.
  3. **Diagnostic Baseline / Recommendation Intake:** System synthesizes transparent practice recommendations prioritized by prerequisite dependencies and knowledge gaps.
  4. **Active Problem Solving:** Start an attempt session (enforcing single-active-attempt invariant), work with an unverified external URL banner, record active and elapsed timers.
  5. **Metacognitive Reflection & Submission:** Log submission outcome (Accepted, Wrong Answer, TLE, etc.), confidence rating (1–5 Likert), perceived difficulty (1–5 Likert), and AI assistance level (None, Hints, Explanations, Code Generation).
  6. **Pedagogical Debrief Modal:** Receive immediate canonical approach breakdown, complexity trade-offs, pattern analysis, and boundary pitfalls from verified editorial records.
  7. **Dynamic Knowledge Replay & Schedule Adaptation:** Bayesian Knowledge Tracing automatically updates latent skill mastery beliefs and adapts the multi-week preparation agenda without data drift.

### 1.3 Implementation vs. Verification Status
- **Fully Implemented & Verified:**
  - Curated 49-problem catalog across 10 canonical algorithmic skills (15 Easy, 26 Medium, 8 Hard).
  - 49 verified pedagogical editorials with pseudocode, pattern classifications, complexity analysis, and pitfalls.
  - Bayesian Knowledge Tracing (Corbett & Anderson standard formulation) with deterministic on-demand replay.
  - Transparent 6-tier practice recommendation ranking engine with bounded behavioral signals.
  - Constraint-based multi-week roadmap planner with calendar day budgeting, feasibility classification, and emergency triage pruning.
  - 8 curated company assessment profiles with verified public hiring structures (TCS Digital, TCS Prime, Infosys SP, Infosys DSE, HighRadius, Wipro Turbo, Amazon, General Baseline).
  - Single-active-attempt and single-active-goal concurrency invariants backed by SQLite partial unique indexes.
  - RFC 7807 problem details error responses and defense-in-depth production CORS/environment validation guards.
  - 100% self-contained SQLite architecture with zero external cloud dependencies.
- **Explicit Architectural Boundaries & Unverified Scope:**
  - External problem URLs (e.g. `leetcode.com`) are unverified third-party links, marked with explicit in-app disclaimer banners.
  - BKT parameters ($P(L_0)=0.15, P(T)=0.10, P(G)=0.20, P(S)=0.10$) are standard academic literature heuristics, not psychometrically fitted to millions of empirical student observations.
  - Company profiles reflect publicly disclosed syllabus and format guidelines, not insider test question leaks.
  - Generative AI / Gemini API is intentionally absent; all recommendations and debriefs are deterministic, transparent, and reproducible.

---

## 2. TECHNOLOGY STACK

| Layer | Technology | Version / Specification | Rationale |
| :--- | :--- | :--- | :--- |
| **Frontend Framework** | React + TypeScript | React 18.3, TypeScript 5.5, Vite 5.4 | Strict type safety, fast component rendering, standard single-page application. |
| **Styling & Icons** | Tailwind CSS + Lucide Icons | Tailwind 3.4, Lucide React 0.446 | Utility-first CSS, dark-mode styling, accessible visual icons. |
| **Frontend Routing** | Custom Hash/Browser Router Shell | Native history + URL state routing | Zero heavy external router overhead, reliable local development preview. |
| **Backend Framework** | FastAPI (Python) | FastAPI 0.115, Pydantic 2.10, Uvicorn 0.34 | High-performance asynchronous API, declarative validation schemas, OpenAPI docs. |
| **Persistence (Local)**| SQLite 3 | WAL mode, partial unique indexes | Zero-configuration, zero-dependency, transactional, single-file durable storage (`thoughttrace_local.db`). |
| **Authentication** | Local Token / Gated Dev Auth | Lightweight Bearer Token Authentication | Self-contained, secure student session authentication with tenant isolation. Zero cloud dependencies. |
| **Test Runners** | Vitest & Pytest | Vitest 2.1, Pytest 9.1, AnyIO 4.10 | Blazing fast parallel execution, jsdom browser mocking, comprehensive fixture isolation. |

---

## 3. ARCHITECTURE AND DATA FLOW

```mermaid
flowchart TD
    subgraph Client ["Frontend (React 18 + Vite)"]
        UI[Student Interface / Dashboard]
        Router[App Shell & Route Controller]
        ClientAPI[lib/apiClient.ts - Typed API Client]
        AuthSvc[services/auth.ts - Local Student Token Auth]
    end

    subgraph Server ["Backend (FastAPI on Port 8000)"]
        Main[main.py - CORS & Lifecycle Entry]
        Deps[dependencies/ - Auth & Repo Injectors]
        
        subgraph Endpoints ["API Routers (/api/v1)"]
            ProbAPI["/problems"]
            AttAPI["/attempts"]
            KnowAPI["/knowledge"]
            RecAPI["/recommendations"]
            GoalAPI["/goals"]
            CompAPI["/companies"]
            HealthAPI["/health"]
        end

        subgraph CoreEngines ["Pure Algorithmic Engines"]
            BKT["core/bkt.py (BKT HMM)"]
            RecEngine["core/recommendation.py (Scorer)"]
            Planner["core/planner.py (Roadmap)"]
        end

        subgraph Repositories ["Persistence Abstraction Layer"]
            RepoBase["repositories/base.py"]
            SqliteRepo["repositories/sqlite_*_repository.py"]
            InMemoryRepo["repositories/in_memory_*_repository.py (Testing)"]
        end
    end

    subgraph Storage ["Durable Storage"]
        DB[(thoughttrace_local.db)]
    end

    UI --> Router
    Router --> ClientAPI
    ClientAPI --> AuthSvc
    ClientAPI -- "Bearer Token / RFC 7807 JSON" --> Main
    Main --> Endpoints
    Endpoints --> Deps
    Deps --> Repositories
    Endpoints --> CoreEngines
    CoreEngines -.-> BKT
    Repositories --> SqliteRepo
    SqliteRepo --> DB
```

### 3.1 Data Flow Characteristics
1. **Tenant Isolation:** Every attempt, goal, and knowledge state is strictly keyed by `student_id` extracted from verified authorization claims (`sub` or local dev student ID).
2. **On-Demand Knowledge Reconstruction:** Knowledge states are not stored as mutable accumulators prone to drift. `/api/v1/knowledge/me` re-evaluates student attempts sequentially through `core/bkt.py`, guaranteeing 100% mathematical consistency.
3. **Single-Active Invariants:**
   - Attempt: Database-level partial unique index `WHERE status = 'in_progress'` guarantees at most 1 active attempt per student.
   - Goal: Partial unique index `WHERE status = 'active'` guarantees at most 1 active preparation goal per student.

---

## 4. FEATURE INVENTORY

| Feature | Primary Entry Point (Frontend) | Backend Route | Persistence Engine |
| :--- | :--- | :--- | :--- |
| **Problem Catalog & Search** | `src/components/ProblemCatalog.tsx` | `GET /api/v1/problems` | `problem_repository.py` (In-memory curated catalog) |
| **Problem Details & URL Warning** | `src/components/ProblemDetailModal.tsx` | `GET /api/v1/problems/{id}` | In-memory verified catalog |
| **Editorial Debrief Modal** | `src/components/PostAttemptDebriefModal.tsx` | Client Data: `src/data/problemEditorials.ts` | Static verified pedagogical editorial catalog |
| **Goal Creation & Editing** | `src/components/PreparationGoalModal.tsx` | `POST, PATCH /api/v1/goals` | `sqlite_goal_repository.py` (`preparation_goals` table) |
| **Preparation Roadmap Agenda**| `src/components/PreparationPlanView.tsx` | `GET /api/v1/goals/current/plan` | `core/planner.py` (Deterministic calendar generation) |
| **Company Profiles & Intelligence**| `src/components/CompanyProfileModal.tsx` | `GET /api/v1/companies` | `backend/app/data/companies.py` |
| **Active Attempt Timer & Lease** | `src/components/ActiveAttemptBanner.tsx` | `POST /api/v1/attempts` | `sqlite_attempt_repository.py` (`attempts` table) |
| **Attempt Completion & Reflection**| `src/components/AttemptModal.tsx` | `PATCH /api/v1/attempts/{id}` | `sqlite_attempt_repository.py` (`attempts` table) |
| **Bayesian Knowledge Tracing** | `src/components/KnowledgeOverview.tsx` | `GET /api/v1/knowledge/me` | `core/bkt.py` on-demand reconstruction |
| **Practice Recommendations** | `src/components/RecommendationsOverview.tsx`| `GET /api/v1/recommendations` | `core/recommendation.py` deterministic ranking |
| **Local Dev Auth & Viva Demo**| `src/components/LoginPage.tsx` | Handled via `services/auth.ts` | Client session + backend token bypass |

---

## 5. CATALOG AND EDITORIAL RULES

### 5.1 Problem Catalog Invariants
- **Total Problem Count:** Exactly 49 canonical problems (`backend/app/data/problems.py` and `src/data/problems.ts`).
- **Difficulty Distribution:**
  - Easy: 15 problems (30.6%)
  - Medium: 26 problems (53.1%)
  - Hard: 8 problems (16.3%)
- **Supported Algorithmic Skills (10 Canonical Skills):**
  1. `skill_arrays_hashing` (Arrays & Hashing)
  2. `skill_two_pointers` (Two Pointers)
  3. `skill_sliding_window` (Sliding Window)
  4. `skill_stacks_monotonic` (Stacks & Monotonic Queues)
  5. `skill_binary_search` (Binary Search)
  6. `skill_linked_lists` (Linked Lists)
  7. `skill_trees_traversal` (Tree Traversals & Properties)
  8. `skill_trees_bst` (Binary Search Trees)
  9. `skill_graphs_bfs_dfs` (Graph Breadth/Depth-First Search)
  10. `skill_dp_1d` (One-Dimensional Dynamic Programming)
- **External URL Disclaimer:** All external problem links default to `isUrlVerified: false` with the warning banner rendered in `ProblemDetailModal.tsx`.
- **Parity Enforcement:** `backend/tests/test_catalog_parity.py` and `src/test/problemEditorial.test.ts` automatically verify 1-to-1 parity between Python and TypeScript definitions.

### 5.2 Editorial Structure
Each of the 49 problems contains a structured editorial debrief in `src/data/problemEditorials.ts`:
- `canonicalApproachName`: Standard technical title (e.g., "One-Pass Hash Map Complement Lookup").
- `dsaPattern`: Primary reusable algorithmic pattern.
- `intuition`: High-level mental model.
- `timeComplexity` & `auxiliarySpaceComplexity`: Exact Big-O bounds.
- `complexityAssumptions`: Explicit statements on data structure memory overhead.
- `pseudocode`: Language-neutral algorithmic implementation.
- `commonPitfalls`: 2–4 verified traps, boundary cases, or misconceptions.
- `alternativeTradeoffs`: Time/space trade-offs of suboptimal alternatives.

---

## 6. ALGORITHMS AND BUSINESS RULES

### 6.1 Bayesian Knowledge Tracing (Corbett & Anderson Standard HMM)
Implemented in `backend/app/core/bkt.py`. For each observation $O_t \in \{0, 1\}$ on a skill:
1. **Posterior Belief Update:**
   $$\begin{aligned}
   P(L_t \mid \text{correct}) &= \frac{P(L_{t-1}) \cdot (1 - P(S))}{P(L_{t-1}) \cdot (1 - P(S)) + (1 - P(L_{t-1})) \cdot P(G)} \\
   P(L_t \mid \text{incorrect}) &= \frac{P(L_{t-1}) \cdot P(S)}{P(L_{t-1}) \cdot P(S) + (1 - P(L_{t-1})) \cdot (1 - P(G))}
   \end{aligned}$$
2. **Learning Transition:**
   $$P(L_t) = P(L_t \mid O_t) + (1 - P(L_t \mid O_t)) \cdot P(T)$$
3. **Provisional Default Parameters:**
   - Prior Mastery: $P(L_0) = 0.15$
   - Transition / Learning Rate: $P(T) = 0.10$
   - Guess Probability: $P(G) = 0.20$
   - Slip Probability: $P(S) = 0.10$
   - Model Tag: `bkt_standard_v1`
4. **Degenerate Guard:** Zero-division prevention ($P \le 10^{-12}$) and hard clamping to $[0.0, 1.0]$.

### 6.2 Recommendation Engine & Priority Hierarchy
Implemented in `backend/app/core/recommendation.py`. Generates ranked candidate recommendations bounded in $[0.0, 100.0]$:
1. **Tier 1 — Prerequisite Reinforcement (Score 85.00–95.00):** Unmastered foundational skills blocking attempted downstream skills ($85.0 + \text{gap} \times 10.0 + \text{boost}$).
2. **Tier 2 — Knowledge Gap Detected (Score 75.00–84.99):** Demonstrated incorrect attempts on an active skill ($75.0 + \text{gap} \times 10.0 + \text{boost}$, strictly capped at 84.99).
3. **Tier 3 — Diagnostic Baseline (Score 50.00–74.99):**
   - Foundational unassessed prerequisites: $68.00 - 74.99$ (base 60.0 + 8.0 boost).
   - Neutral unassessed skills: $60.00 - 61.50$.
   - Dependent unassessed skills with deficits: $50.00 - 51.50$ (base 60.0 - 10.0 deferral penalty).
4. **Tier 4 — Confidence Building (Score 40.00–49.99):** Solidifying skills approaching mastery ($40.0 + P(L) \times 10.0 + \text{boost}$, capped at 49.99).
5. **Tier 5 — Spaced Repetition (Score 25.00–39.99):** Maintaining solidly mastered skills ($25.0 + \text{boost}$, capped at 39.99).
6. **Bounded Behavioral Boosts (Max Stacked Ceiling: +1.50):**
   - AI Assistance Follow-up: $+1.00$
   - High-Confidence Failure (Likert $\ge 4$ on incorrect): $+0.75$
   - Low-Confidence Success (Likert $\le 2$ on correct): $+0.50$

### 6.3 Preparation Planner Formulation
Implemented in `backend/app/core/planner.py`:
1. **Calendar Budget Formulation:**
   $$\begin{aligned}
   T_{\text{calendar}} &= (D_{\text{deadline}} - D_{\text{start}}).\text{days} \\
   W_{\text{full}} &= \lfloor T_{\text{calendar}} / 7 \rfloor \\
   D_{\text{rem}} &= T_{\text{calendar}} \pmod 7 \\
   N_{\text{active}} &= (W_{\text{full}} \times N_{\text{days\_week}}) + \min(D_{\text{rem}}, N_{\text{days\_week}}) \\
   H_{\text{avail}} &= N_{\text{active}} \times H_{\text{daily}}
   \end{aligned}$$
2. **Feasibility Classification:**
   - **Expanded ($\ge 1.30$):** Ample runway for full curriculum and advanced topics.
   - **Balanced ($[1.00, 1.30)$):** Realistic pace covering all required competencies.
   - **Compressed ($[0.70, 1.00)$):** Tight schedule; prioritizes high-frequency skills.
   - **Triage Insufficient ($< 0.70$):** Emergency triage mode automatically activates.
3. **Emergency Triage Invariant:**
   - Prunes advanced graphs (`skill_graphs_bfs_dfs`) and 1D DP (`skill_dp_1d`).
   - Locks 100% of study budget into Tier 1 foundational linear structures and basic trees.
   - Schedules 0 Hard problems across the entire agenda.
4. **Milestone Phases:**
   - Phase 1: Foundation Scaffolding
   - Phase 2: Core Target Competency
   - Phase 3: High-Frequency Synthesis
   - Phase 4: Mock Simulation & Polish

---

## 7. DATABASE AND DATA SAFETY

### 7.1 SQLite Architecture
- **Database File:** `thoughttrace_local.db` in workspace root.
- **Path Resolution:** Default resolved via `get_default_sqlite_db_path()` or overrideable with `SQLITE_DB_PATH`.
- **Initialization Behavior:** Automatically executes idempotent DDL on startup:
  - `schema_versions` table: Tracks migration versions (Version 1).
  - `attempts` table: Records attempt ID, student ID, problem ID, outcome, elapsed/active seconds, Likert ratings, AI assistance level/notes, and timestamps.
  - `preparation_goals` table: Records goal ID, student ID, target company, role, assessment type, deadline date, study hours, active days/week, status, and timestamps.
- **Indexes:**
  - `idx_attempts_student_started` on `(student_id, started_at DESC)`
  - `idx_attempts_student_problem` on `(student_id, problem_id)`
  - `uq_attempts_student_active` UNIQUE on `(student_id) WHERE status = 'in_progress'`
  - `idx_preparation_goals_student` on `(student_id)`
  - `uq_preparation_goals_student_active` UNIQUE on `(student_id) WHERE status = 'active'`

### 7.2 Data Safety & Zero-Fabrication Invariants
- **Primary Database Cleanliness:** The production/local database `thoughttrace_local.db` must never contain fake, demo, or synthesized records.
- **Test Database Isolation:** Test suites use either in-memory SQLite (`:memory:`) or isolated disposable temporary files (`test_*.db`) that are cleaned up upon teardown.
- **No Secrets in Repo:** No Firebase private keys or production credentials stored in repository or committed to git.

---

## 8. ENVIRONMENT CONFIGURATION

### 8.1 Backend Settings (`backend/app/core/config.py`)
Loaded via `.env` or `backend/.env` using Pydantic Settings:

| Variable Name | Type | Required? | Dev Default / Safe Value | Component | Description / Guard Rules |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `ENVIRONMENT` | String | No | `development` | Core API | Runtime mode (`development`, `staging`, `production`, `test`). |
| `PROJECT_NAME` | String | No | `Thought Trace API` | Core API | Service display name. |
| `API_V1_STR` | String | No | `/api/v1` | Core API | Base URL path prefix. |
| `HOST` | String | No | `0.0.0.0` | Uvicorn | Server bind address. |
| `PORT` | Integer | No | `8000` | Uvicorn | Server bind port. |
| `CORS_ORIGINS` | Comma-sep / List | No | `http://localhost:5173,http://127.0.0.1:5173` | FastAPI CORS | Allowed origins. In production: rejects HTTP, `*`, and localhost. |
| `ALLOW_DEV_LOCAL_AUTH` | Boolean | No | `true` (dev) / `false` (prod) | Auth Guard | Bypasses Firebase token verification. **Strictly rejected in production.** |
| `USE_SQLITE_REPOSITORY`| Boolean | No | `true` (dev) / `false` (prod) | Repositories | Directs attempts and goals to local SQLite database. |
| `SQLITE_DB_PATH` | String | No | `thoughttrace_local.db` | Repositories | Target path for local SQLite database file. |
| `USE_IN_MEMORY_REPOSITORIES` | Boolean | No | `false` | Repositories | Uses volatile in-memory storage (cannot be used with SQLite). |
| `FIREBASE_PROJECT_ID` | String | Prod only | `None` | Firebase SDK | Cloud project ID for production token verification. |

### 8.2 Frontend Settings (`src/utils/envValidation.ts` & `.env.development.local`)
Loaded by Vite:

| Variable Name | Mode | Required? | Dev Default | Description / Guard Rules |
| :--- | :--- | :--- | :--- | :--- |
| `VITE_API_BASE_URL` | Dev / Prod | Yes (Prod) | `http://localhost:8000/api/v1` | Backend API URL. In production: must be HTTPS, non-localhost, non-placeholder. |
| `VITE_ENABLE_DEV_LOCAL_AUTH` | Dev only | No | `true` | Enables "Local Development Student" instant login button in `LoginPage.tsx`. |

---

## 9. COMMANDS AND LOCAL DEVELOPMENT

### 9.1 Local Development Startup
1. **Backend Service (Port 8000):**
   ```bash
   python -m uvicorn backend.app.main:app --host 0.0.0.0 --port 8000 --reload
   ```
2. **Frontend Service (Port 5173):**
   ```bash
   npm run dev
   ```

### 9.2 Verification & Testing Commands
1. **Backend Test Suite (Pytest - 284 Tests):**
   ```bash
   python -m pytest backend/tests
   ```
2. **Frontend Test Suite (Vitest - 213 Tests across 15 Files):**
   ```bash
   npm test
   ```
3. **Frontend TypeScript Typecheck:**
   ```bash
   npm run typecheck
   ```
4. **Frontend ESLint:**
   ```bash
   npm run lint
   ```
5. **Frontend Production Build:**
   ```bash
   powershell -Command "$env:VITE_API_BASE_URL='https://api.thoughttrace.com/api/v1'; npm run build"
   ```

---

## 10. TESTING AND VERIFICATION

### 10.1 Verified Baselines (Post-Cleanup Architecture)
- **Backend Tests:** 266 passed in 3.21s (`backend/tests/`, 100% passing).
  - `test_api_attempts.py` (19 tests)
  - `test_api_companies.py` (16 tests)
  - `test_api_goals.py` (16 tests)
  - `test_api_knowledge.py` (14 tests)
  - `test_api_problems.py` (7 tests)
  - `test_api_recommendations.py` (13 tests)
  - `test_auth.py` (8 tests)
  - `test_bkt.py` (16 tests)
  - `test_catalog_parity.py` (3 tests)
  - `test_cors_validation.py` (8 tests)
  - `test_dev_local_auth.py` (8 tests)
  - `test_error_handling.py` (3 tests)
  - `test_health.py` (5 tests)
  - `test_planner.py` (41 tests)
  - `test_rate_limit.py` (5 tests)
  - `test_recommendation.py` (36 tests)
  - `test_recommendation_lifecycle.py` (5 tests)
  - `test_repositories.py` (8 tests)
  - `test_schemas.py` (10 tests)
  - `test_sqlite_goal_repository.py` (9 tests)
  - `test_sqlite_repository.py` (16 tests)
  - Note: Obsolete `test_firebase.py` (5 tests) and 10 Firestore mock tests safely eliminated with cloud subsystem.
- **Frontend Tests:** 208 passed across 15 test suites in 16.83s (`src/test/`, 100% passing).
- **TypeScript Typecheck:** 0 errors (`tsc --noEmit -p tsconfig.app.json`).
- **Frontend Lint:** 0 errors, 0 warnings (`eslint .`).
- **Production Bundle Build:** Built cleanly in 8.90s (`dist/assets/index-nb4cW-IX.js`: 599.51 kB minified, 176.08 kB gzip; down from 769.98 kB minified, 210.74 kB gzip).
- **Primary Database State:** Verified 0 attempts, 0 preparation goals in `thoughttrace_local.db`.

---

## 11. PROJECT STRUCTURE

```
project/
├── BRAIN.md                              # Single source of architectural truth (This file)
├── README.md                             # High-level overview & quickstart
├── package.json                          # Frontend dependencies & scripts
├── vite.config.ts                        # Vite build configuration & build-time security guards
├── tsconfig.app.json                     # TypeScript compiler configuration
├── tailwind.config.js                    # UI styling tokens & theme configuration
├── thoughttrace_local.db                 # Primary local development SQLite database (0 records)
├── docs/                                 # Specialized developer guides
│   ├── api-contracts.md                  # Detailed RFC 7807 REST endpoint specifications
│   ├── architecture-and-limitations.md   # Architectural boundary analyses & defense rationale
│   ├── data-model.md                     # Entity relationship diagrams & schema mappings
│   ├── live-demo-runbook.md              # College viva demonstration script & scenario steps
│   └── viva-defense-guide.md             # Theoretical questions & pedagogical defense answers
├── backend/                              # Python FastAPI Backend Service
│   ├── requirements.txt                  # Python runtime & test dependencies
│   ├── README.md                         # Backend-specific architecture guide
│   ├── app/
│   │   ├── main.py                       # FastAPI application factory & CORS configuration
│   │   ├── api/                          # Route handlers (problems, attempts, knowledge, goals, etc.)
│   │   ├── core/                         # Pure algorithmic engines (bkt.py, recommendation.py, planner.py)
│   │   ├── data/                         # Curated seed datasets (problems.py, skills.py, companies.py)
│   │   ├── dependencies/                 # FastAPI dependency injection (auth, repositories)
│   │   ├── repositories/                 # Data access layer (SQLite, Firestore, In-Memory)
│   │   └── schemas/                      # Pydantic v2 domain schemas & request/response contracts
│   └── tests/                            # 284 Pytest unit & integration tests
└── src/                                  # React 18 TypeScript Frontend
    ├── components/                       # UI components (ProblemCatalog, PreparationPlanView, etc.)
    ├── data/                             # Curated frontend datasets (problems.ts, problemEditorials.ts, etc.)
    ├── lib/apiClient.ts                  # Typed API client with Bearer auth & RFC 7807 error handling
    ├── services/auth.ts                  # Authentication management (Firebase Auth + Local Dev Mock)
    ├── types/                            # TypeScript interfaces & domain models
    ├── utils/                            # Helper utilities & env validation guards
    └── test/                             # 213 Vitest unit & integration tests
```

---

## 12. KNOWN LIMITATIONS AND SECURITY BOUNDARIES

1. **Unverified External Problem URLs:** Thought Trace problems include external links to public platforms (e.g., LeetCode). Because third-party URLs can change or experience downtime, Thought Trace marks them as unverified and displays an explicit banner warning learners before navigation.
2. **Provisional Heuristic Modeling:** The BKT priors ($P(L_0)=0.15, P(T)=0.10, P(G)=0.20, P(S)=0.10$) and recommendation weights are established pedagogical heuristics. They are defensible baseline parameters, not population-fitted psychometric constants.
3. **Deterministic Algorithmic Independence:** Thought Trace does not integrate external Large Language Models (LLMs) or generative AI APIs (such as Gemini or OpenAI). All recommendations, debriefs, and plan schedules are 100% deterministic, transparent, and reproducible.
4. **Local Dev Auth Isolation:** The `ALLOW_DEV_LOCAL_AUTH` bypass and `VITE_ENABLE_DEV_LOCAL_AUTH` flags exist strictly to facilitate offline local development and university viva demonstrations without requiring live Firebase cloud credentials. Both the FastAPI startup validator and the Vite build plugin strictly prohibit these in production mode.
5. **SQLite Single-Writer Concurrency:** While SQLite WAL mode provides concurrent readers, high-concurrency production deployments should transition to Cloud Firestore or PostgreSQL using the existing `AttemptRepository` and `GoalRepository` interfaces.

---

## 13. SAFE MODIFICATION RULES FOR FUTURE AGENTS

1. **Consult BRAIN.md First:** Read this document before changing algorithms, schemas, or architectural boundaries.
2. **Preserve Problem & Editorial Mapping:** Never alter the 49 problem IDs or break their 1-to-1 relationship with `src/data/problemEditorials.ts`.
3. **Preserve Primary Database:** Never delete, reset, or inject fake/demo records into `thoughttrace_local.db`. Test mutations must run against `:memory:` or disposable `test_*.db` instances.
4. **Preserve Determinism:** Never introduce non-deterministic external LLM calls into the core recommendation or planning logic.
5. **Enforce Single-Active Invariants:** Never bypass the partial unique indexes enforcing at most 1 active attempt and 1 active goal per student.
6. **No Breaking API Schema Changes:** Always maintain backward-compatible RFC 7807 error shapes and camelCase frontend serialization.
7. **Run Full Regression Suite After Changes:** All 284 backend tests (`python -m pytest backend/tests`) and 213 frontend tests (`npm test`) must pass before concluding work.
8. **Preserve Git Cleanliness:** Do not commit, push, deploy, or execute destructive git operations without explicit user consent.
9. **Update BRAIN.md on Verified Changes:** If an architectural invariant, parameter, or command changes, record the change in this document immediately.

---

## 14. OUTSTANDING ISSUES & TECHNICAL DEBT

1. **Resolved Fast-Refresh Lint Warning:** `getPedagogicalPurposeBadge` was extracted from `PreparationPlanView.tsx` into `src/utils/planBadges.ts`, resulting in 0 errors and 0 warnings under ESLint.
2. **Browserslist Outdated Notice:** `caniuse-lite is outdated` advisory printed during Vite builds. Non-breaking informational advisory.
3. **Rollup Production Chunk Size:** Single production bundle `dist/assets/index-*.js` is ~770 kB minified (210 kB gzipped), triggering Vite's 500 kB chunk warning. Non-breaking for local development and demonstration.

