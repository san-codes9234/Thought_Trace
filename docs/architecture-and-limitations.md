# Thought Trace — System Architecture & Academic Limitations
## Formal Architectural Specifications, Data Isolation & Scientific Boundaries

**System Version:** Post-Phase 20B  
**Author:** Senior Systems Architect & QA Lead  
**Document Purpose:** Academic Reference for Major-Project Viva and Technical Examination

---

## 1. COMPONENT ARCHITECTURE & END-TO-END DATA FLOW

Thought Trace enforces a decoupled, reactive client-server architecture designed for local development autonomy and cloud-ready multi-tenant scaling.

### 1.1 High-Level Component Diagram

```mermaid
graph TD
    subgraph Frontend ["Frontend Client (React 18 + TypeScript + Vite)"]
        UI_Login["LoginPage (/login)"]
        UI_App["AppPlaceholder (/app)"]
        UI_Catalog["ProblemCatalog"]
        UI_Plan["PreparationPlanView"]
        UI_Banner["ActiveAttemptBanner"]
        UI_Reflect["AttemptReflectionModal"]
        UI_Debrief["PostAttemptDebriefModal (Phase 20)"]
        UI_Knowledge["KnowledgeOverview (BKT UI)"]
        UI_Recs["RecommendationsOverview"]
        ApiClient["apiClient (Axios/Fetch Wrapper)"]
    end

    subgraph Backend ["Backend API Service (FastAPI + Python 3.13)"]
        Router_Auth["Auth Router (/api/v1/auth)"]
        Router_Problems["Problem Catalog Router (/api/v1/problems)"]
        Router_Goals["Preparation Goals Router (/api/v1/goals)"]
        Router_Attempts["Attempt Lifecycle Router (/api/v1/attempts)"]
        Router_Knowledge["BKT Knowledge Router (/api/v1/knowledge)"]
        Router_Recs["Recommendation Router (/api/v1/recommendations)"]
        Router_Companies["Company Intelligence Router (/api/v1/companies)"]

        subgraph CoreEngine ["Pure Functional Computational Core"]
            Engine_BKT["Bayesian Knowledge Tracing (bkt.py)"]
            Engine_Recs["Deterministic Recommender (recommendation.py)"]
            Engine_Planner["Roadmap Planner Engine (planner.py)"]
        end

        subgraph DataAccess ["Data Access & Repository Layer"]
            Dep_Auth["auth.py (get_current_user)"]
            Repo_Problem["CuratedProblemRepository (49 Problems)"]
            Repo_SqliteAttempt["SqliteAttemptRepository"]
            Repo_SqliteGoal["SqliteGoalRepository"]
        end
    end

    subgraph Persistence ["Persistence Layer (SQLite Local Database)"]
        DB_Attempts[("attempts Table\n(Partial Unique Index:\nuq_attempts_student_active)")]
        DB_Goals[("preparation_goals Table\n(Partial Unique Index:\nuq_preparation_goals_student_active)")]
    end

    %% Frontend interactions
    UI_Login --> ApiClient
    UI_App --> ApiClient
    UI_Catalog --> ApiClient
    UI_Plan --> ApiClient
    UI_Banner --> ApiClient
    UI_Reflect --> ApiClient
    UI_Debrief -.-> UI_App
    UI_Knowledge --> ApiClient
    UI_Recs --> ApiClient

    %% Client to Backend
    ApiClient -->|"HTTP / REST (Bearer Token)"| Backend

    %% Backend Routing
    Backend --> Router_Auth
    Backend --> Router_Problems
    Backend --> Router_Goals
    Backend --> Router_Attempts
    Backend --> Router_Knowledge
    Backend --> Router_Recs
    Backend --> Router_Companies

    %% Dependency & Core Flow
    Router_Attempts --> Dep_Auth
    Router_Attempts --> Repo_SqliteAttempt
    Router_Goals --> Repo_SqliteGoal
    Router_Goals --> Engine_Planner
    Router_Knowledge --> Engine_BKT
    Router_Recs --> Engine_Recs

    %% Engine Dependencies
    Engine_BKT --> Repo_SqliteAttempt
    Engine_Recs --> Engine_BKT
    Engine_Planner --> Engine_BKT

    %% Persistence Flow
    Repo_SqliteAttempt --> DB_Attempts
    Repo_SqliteGoal --> DB_Goals
```

---

### 1.2 End-to-End Data Journey: From Student Click to BKT Update

```mermaid
sequenceDiagram
    autonumber
    actor Student as Student (Browser)
    participant Modal as AttemptReflectionModal
    participant Client as apiClient
    participant API as FastAPI (/api/v1/attempts)
    participant Auth as get_current_user
    participant Repo as SqliteAttemptRepository
    participant DB as SQLite (thoughttrace_local.db)
    participant Debrief as PostAttemptDebriefModal (Phase 20)
    participant BKT as BKT Engine (bkt.py)

    Student->>Modal: Clicks "Submit Reflection & Complete" (Outcome: Accepted)
    Modal->>Client: patchAttempt(attemptId, reflectionPayload)
    Client->>API: PATCH /api/v1/attempts/{id} (Bearer Token)
    API->>Auth: Verify Token & Derive studentId
    Auth-->>API: UserClaims(uid="usr_student_dev_local")
    API->>Repo: update(studentId, attemptId, updateData)
    Repo->>DB: UPDATE attempts SET status='completed', outcome='accepted' WHERE id=? AND student_id=?
    Note over DB: Atomically releases active-attempt lease\n(status changed from 'in_progress')
    DB-->>Repo: 1 row affected
    Repo-->>API: AttemptResponse(status="completed", outcome="accepted")
    API-->>Client: HTTP 200 OK
    Client-->>Modal: Success Response
    Modal->>Debrief: Mount PostAttemptDebriefModal(problem, outcome)
    Note over Debrief: Displays Canonical Approach, Pseudocode,\nComplexity Badges, and Common Pitfalls
    Debrief-->>Student: Renders Curated Pedagogical Walkthrough

    par Reactive Workspace Adaptation
        Client->>API: GET /api/v1/knowledge/me
        API->>Repo: get_all_for_student(studentId)
        Repo->>DB: SELECT * FROM attempts WHERE student_id=? ORDER BY completed_at
        DB-->>Repo: Attempt records
        Repo-->>API: Chronological attempts
        API->>BKT: reconstruct_student_knowledge_states(studentId, attempts)
        Note over BKT: Replays attempts chronologically through\nCorbett & Anderson equations: P(L_0)=0.15 -> P(L_t)=0.4984
        BKT-->>API: Updated KnowledgeStateList
        API-->>Client: HTTP 200 OK (Knowledge State)
    and
        Client->>API: GET /api/v1/recommendations
        API->>BKT: Get current student mastery states
        API->>API: Score catalog problems by prerequisite need & suitability
        API-->>Client: HTTP 200 OK (Refreshed Practice Queue)
    end
```

---

## 2. STUDENT TENANT ISOLATION & DATA SECURITY MODEL

### 2.1 Identity Derivation Invariant
- **Client Identity Tampering Strictly Prohibited:**  
  Clients **never** supply `student_id` in request bodies or query parameters for private data. The student identity is derived strictly on the server by `get_current_user()` from the cryptographically validated token (or gated development credential).
- **Scope Enforcement:**  
  Every database query in `SqliteAttemptRepository` and `SqliteGoalRepository` includes `WHERE student_id = ?`. Cross-tenant record lookups return `None`, translated by FastAPI to `HTTP 404 Not Found` without disclosing record existence.

### 2.2 Database-Engine Level Concurrency Guards
Thought Trace enforces single-active leases at the database storage engine layer rather than relying on unreliable in-memory Python locks:

1. **Single Active Attempt Guard:**
   ```sql
   CREATE UNIQUE INDEX IF NOT EXISTS uq_attempts_student_active
   ON attempts(student_id) WHERE status = 'in_progress';
   ```
   - Enforces that a student can have at most **one** attempt with status `in_progress` at any time.
   - Any concurrent attempt to start a second session raises `sqlite3.IntegrityError`, caught and converted into `ActiveAttemptConflictError` (`HTTP 409 Conflict`).
2. **Single Active Goal Guard:**
   ```sql
   CREATE UNIQUE INDEX IF NOT EXISTS uq_preparation_goals_student_active
   ON preparation_goals(student_id) WHERE status = 'active';
   ```
   - Guarantees at most **one** active preparation goal per student across all browser tabs.

### 2.3 Parameterized Query Defense Against SQL Injection
Every application query in the SQLite repositories utilizes parameterized query markers (`?`). Rather than dynamic SQL string concatenation or f-strings, values are passed strictly as bound parameters:
```python
# Authoritative Pattern in SqliteAttemptRepository
cursor.execute(
    "SELECT id, student_id, problem_id, status FROM attempts WHERE id = ? AND student_id = ?",
    (attempt_id, student_id),
)
```
This parameterized approach provides robust protection against first-order SQL injection within application-level repository operations. We refrain from claiming absolute or total immunity across the entire operational environment, as complete system security also depends on keeping database drivers updated, preventing unauthorized physical access to the local database file, and disallowing raw administrative SQL execution.

---

## 3. LOCAL DEVELOPMENT VS. PRODUCTION DEPLOYMENT COMPARISON

| Dimension | Local Development Mode (Current Demo Setup) | Production Cloud Target (Planned Deployment) |
| :--- | :--- | :--- |
| **Authentication Provider** | Gated deterministic token (`dev-local-student-token-tt-2026`) mapping to `usr_student_dev_local`. | Google Firebase Auth verifying signed JSON Web Tokens (JWT) via `firebase_admin.auth`. |
| **Persistence Engine** | Local embedded SQLite database (`thoughttrace_local.db`). Zero daemons required. | Google Cloud Firestore (NoSQL document store) with collection-group security rules. |
| **CORS Origins** | Localhost origins: `http://localhost:5173`, `http://127.0.0.1:5173`. | Strict HTTPS production domains (e.g. `https://app.thoughttrace.dev`). Wildcards rejected. |
| **Code Execution** | Student-reported reflection (zero untrusted code execution). | External platform integration (LeetCode/GitHub webhooks or dedicated gVisor sandbox). |
| **Configuration Safety** | Gitignored local environment files (`.env.development.local`). | Google Cloud Secret Manager / environment variables injected at container runtime. |
| **Startup Safety Guard** | Development flags allowed only when `ENVIRONMENT=development`. | Pydantic model validators strictly reject `ALLOW_DEV_LOCAL_AUTH`, `USE_IN_MEMORY_REPOSITORIES`, and localhost CORS in production mode. |

---

## 4. FORMAL ACADEMIC LIMITATIONS & SCIENTIFIC BOUNDARIES

To maintain the highest level of academic integrity, the following limitations must be stated during project presentation and major-project evaluation:

### 1. Provisional BKT Parameters (Uncalibrated Baseline)
- The Bayesian Knowledge Tracing parameters ($P(L_0)=0.15, P(T)=0.10, P(G)=0.20, P(S)=0.10$) are **literature-aligned provisional defaults**.
- They are **not** empirically calibrated psychometric models fitted on production student response logs using Expectation-Maximization or Markov Chain Monte Carlo.
- Mastery probabilities are diagnostic approximations, **not** certified guarantees of candidate hiring readiness.

### 2. Absence of Automated Code Sandbox Execution
- Thought Trace **does not execute or judge submitted student code**.
- Submission outcomes (`accepted`, `wrong_answer`, `time_limit_exceeded`, `runtime_error`) are **student-reported reflections**.
- This is a deliberate architectural decision to avoid untrusted code execution vulnerabilities (fork bombs, resource exhaustion, container breakout) in a diagnostic research platform.

### 3. Curriculum Catalog Scope
- The problem catalog contains **49 canonical problems across 10 knowledge components**.
- While sufficient to demonstrate prerequisite diagnostic pathways and multi-week planning, it is not an exhaustive repository like LeetCode (3,000+ problems).
- When a student completes all problems in a skill, the recommendation engine schedules spaced repetition of prior attempts rather than inventing uncurated problems.

### 4. Deterministic Rule-Based Recommendations
- The recommendation and planning engines are **expert heuristic systems**, not reinforcement learning or predictive machine learning models.
- They evaluate transparent pedagogical rules mapping to five clamped priority score tiers (`backend/app/core/recommendation.py`):
  1. **`prerequisite_reinforcement`** (UI Badge: *Prerequisite Scaffolding*, Band: $85.00 – 100.00$, Floor: $85.00$): Triggered when an attempted downstream skill has an unmastered prerequisite ($N \ge 1, P(L) < 0.60$).
  2. **`knowledge_gap_detected`** (UI Badge: *Knowledge Gap*, Band: $75.00 – 84.99$, Ceiling: $84.99$): Triggered for assessed skills with demonstrated concept deficit ($N \ge 1, P(L) < 0.70$).
  3. **`diagnostic_baseline`** (UI Badge: *Diagnostic Baseline*, Band: $50.00 – 74.99$): Triggered for unassessed skills ($N = 0$). Foundational skills rank higher ($60.00 – 74.99$) than dependent skills ($50.00 – 60.00$).
  4. **`confidence_building`** (UI Badge: *Fluency Building*, Band: $40.00 – 49.99$, Ceiling: $49.99$): Triggered for near-mastered skills ($N \ge 1, 0.70 \le P(L) < 0.85$).
  5. **`spaced_repetition`** (UI Badge: *Spaced Review*, Band: $20.00 – 39.99$, Base: $25.0$, Ceiling: $39.99$): Triggered for solidly mastered skills ($N \ge 1, P(L) \ge 0.85$).
- Behavioral signal adjustments ($+1.00$ AI assistance, $+0.75$ high-confidence failure, $+0.50$ tentative success) are capped at $+1.50$ and clamped strictly within these tiers to prevent reason inversion.

### 5. Absence of Empirical Placement Outcome Claims
- Thought Trace claims **cognitive state visibility, structured reflection, and adaptive roadmap generation**.
- The project **does not claim statistically validated improvement in job placement rates**, as that would require a controlled multi-year longitudinal study across university placement cohorts.
