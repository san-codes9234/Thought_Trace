# Thought Trace — Master Data Flow Inventory

**Date of Audit:** November 11, 2026  
**Auditor:** Principal Software Engineer, Senior QA Architect & Full-Stack Lead  
**Scope:** Complete frontend-to-backend data lineage, API routes, database tables, mathematical models, and UI mapping.

---

## 1. Complete Application Inventory

### 1.1 Frontend Routes & Application Pages
| Route Path | Component | Auth Requirement | Core Purpose |
| :--- | :--- | :---: | :--- |
| `/` | `LandingPage.tsx` | Public | Brand presentation, pedagogy overview, entrance CTA buttons (`/app`, `/login`). |
| `/login` | `LoginPage.tsx` | Public (Guest) | Student sign-in via email/password or local development student mode (`usr_student_dev_local`). |
| `/register` | `RegisterPage.tsx` | Public (Guest) | Student onboarding, password hashing, and local account initialization. |
| `/app` | `AppPlaceholder.tsx` | Authenticated (`ProtectedRoute.tsx`) | Primary application workspace hosting all 5 core learning and diagnostic tabs. |

---

### 1.2 Frontend Workspace Tabs & UI Components
| Tab Name | Main Component | Sub-Components | Data Feeds |
| :--- | :--- | :--- | :--- |
| **Tab 1: Dashboard** | `AppPlaceholder.tsx` | Onboarding Guide, Hub Cards, `RecommendationsOverview.tsx` | `GET /api/v1/recommendations`, `activeAttempt` state. |
| **Tab 2: Practice Catalog** | `ProblemCatalog.tsx` | `ProblemCard.tsx`, `ProblemDetailModal.tsx` | `GET /api/v1/problems`, `SEED_PROBLEMS`. |
| **Tab 3: My Preparation** | `PreparationPlanView.tsx` | `PreparationGoalModal.tsx`, `VenomButton.tsx` | `GET /api/v1/goals/me`, `GET /api/v1/goals/me/plan`, `GET /api/v1/companies`. |
| **Tab 4: Progress & Mastery** | `KnowledgeOverview.tsx`, `AttemptHistory.tsx` | Progress bars, Skill badges, Notes drawer | `GET /api/v1/knowledge/me`, `GET /api/v1/attempts`. |
| **Tab 5: Timed Assessment** | `AssessmentSimulatorView.tsx` | `AssessmentCountdownTimer.tsx`, `AssessmentHistoryTable.tsx`, Debrief Modal | `POST /api/v1/assessments`, `GET /api/v1/assessments/active`, `POST .../submit-problem`, `POST .../complete`, `POST .../abandon`, `GET /api/v1/assessments/history`. |
| **Global Session Banner** | `ActiveAttemptBanner.tsx` | Running wall-clock timer, Action buttons | `activeAttempt` state from `AppPlaceholder.tsx`. |
| **Global Modals** | `AttemptReflectionModal.tsx`, `PostAttemptDebriefModal.tsx` | Likert ratings, AI assistance radios, Notes textarea, Editorial viewer | `problemEditorials.ts`, `SEED_PROBLEM_MAP`. |

---

### 1.3 Backend API Endpoints & Routers
| HTTP Method | API Path | Router Module | Controller Function | Database Table / Source |
| :--- | :--- | :--- | :--- | :--- |
| `POST` | `/api/v1/auth/register` | `backend/app/api/auth.py` | `register` | `users`, `user_sessions` |
| `POST` | `/api/v1/auth/login` | `backend/app/api/auth.py` | `login` | `users`, `user_sessions` |
| `POST` | `/api/v1/auth/logout` | `backend/app/api/auth.py` | `logout` | `user_sessions` |
| `GET` | `/api/v1/auth/me` | `backend/app/api/auth.py` | `get_me` | `users`, `user_sessions` |
| `GET` | `/api/v1/health` | `backend/app/api/health.py` | `health_check` | In-memory health status |
| `GET` | `/api/v1/problems` | `backend/app/api/problems.py` | `list_problems` | `CuratedProblemRepository` (`SEED_PROBLEMS`) |
| `GET` | `/api/v1/problems/{id}` | `backend/app/api/problems.py` | `get_problem` | `CuratedProblemRepository` (`SEED_PROBLEMS`) |
| `POST` | `/api/v1/attempts` | `backend/app/api/attempts.py` | `create_attempt` | `attempts` |
| `PATCH` | `/api/v1/attempts/{id}` | `backend/app/api/attempts.py` | `update_attempt` | `attempts` |
| `GET` | `/api/v1/attempts` | `backend/app/api/attempts.py` | `list_attempts` | `attempts` |
| `GET` | `/api/v1/attempts/{id}` | `backend/app/api/attempts.py` | `get_attempt` | `attempts` |
| `GET` | `/api/v1/goals/me` | `backend/app/api/goals.py` | `get_my_goal` | `preparation_goals` |
| `POST` | `/api/v1/goals/me` | `backend/app/api/goals.py` | `create_or_update_my_goal` | `preparation_goals` |
| `GET` | `/api/v1/goals/me/plan` | `backend/app/api/goals.py` | `get_my_preparation_plan` | `preparation_goals` + `attempts` + BKT |
| `GET` | `/api/v1/companies` | `backend/app/api/companies.py` | `list_companies` | `COMPANY_ASSESSMENT_PROFILES` |
| `GET` | `/api/v1/companies/{id}` | `backend/app/api/companies.py` | `get_company` | `COMPANY_ASSESSMENT_PROFILES` |
| `GET` | `/api/v1/knowledge/me` | `backend/app/api/knowledge.py` | `get_my_knowledge_states` | Reconstructed dynamically from `attempts` |
| `GET` | `/api/v1/recommendations` | `backend/app/api/recommendations.py` | `get_my_recommendations` | Reconstructed dynamically from `attempts`, `goals`, BKT |
| `POST` | `/api/v1/assessments` | `backend/app/api/assessments.py` | `create_assessment` | `assessments` |
| `GET` | `/api/v1/assessments/active` | `backend/app/api/assessments.py` | `get_active_assessment` | `assessments` |
| `GET` | `/api/v1/assessments/{id}` | `backend/app/api/assessments.py` | `get_assessment_by_id` | `assessments` |
| `POST` | `/api/v1/assessments/{id}/submit-problem` | `backend/app/api/assessments.py` | `submit_assessment_problem` | `assessments` + `attempts` |
| `POST` | `/api/v1/assessments/{id}/complete` | `backend/app/api/assessments.py` | `complete_assessment` | `assessments` + `attempts` |
| `POST` | `/api/v1/assessments/{id}/abandon` | `backend/app/api/assessments.py` | `abandon_assessment` | `assessments` |
| `GET` | `/api/v1/assessments/history` | `backend/app/api/assessments.py` | `list_assessment_history` | `assessments` |

---

### 1.4 Database Tables (`thoughttrace_local.db`)
| Table Name | Primary Key | Key Columns | Indexes |
| :--- | :--- | :--- | :--- |
| `schema_versions` | `version` (INTEGER) | `applied_at`, `description` | Primary Key |
| `users` | `id` (TEXT) | `email`, `password_hash`, `display_name`, `created_at` | Unique on `email` |
| `user_sessions` | `token_hash` (TEXT) | `user_id`, `expires_at`, `created_at` | Index on `user_id` |
| `preparation_goals` | `id` (TEXT) | `student_id`, `target_company_id`, `target_role`, `deadline_date`, `daily_study_hours`, `study_days_per_week`, `status` | Unique on `student_id` where `status = 'active'` |
| `attempts` | `id` (TEXT) | `student_id`, `problem_id`, `assessment_profile_id`, `status`, `outcome`, `elapsed_time_seconds`, `active_time_seconds`, `confidence_rating`, `ai_assistance_level`, `started_at`, `completed_at` | Index on `(student_id, status)` |
| `assessments` | `id` (TEXT) | `student_id`, `title`, `status`, `preset`, `duration_minutes`, `started_at`, `expires_at`, `completed_at`, `problem_ids_json`, `problem_selections_json`, `submitted_problem_ids_json`, `summary_json` | Index on `(student_id, status)` |

---

## 2. Master UI Data Element to Source Mapping

| UI Data Element | Visual Location | API Endpoint Called | Backend Engine / File | Database Source | Calculation & Transformation Formula |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **Active Attempt Timer** | `ActiveAttemptBanner` | Client state (`startedAt`) | `src/utils/time.ts` | `attempts.started_at` | `Math.floor((Date.now() - new Date(startedAt).getTime()) / 1000)` |
| **Total Attempts Count** | `AttemptHistory.tsx` | `GET /api/v1/attempts` | `SqliteAttemptRepository` | `attempts` | `SELECT count(*) FROM attempts WHERE student_id = ?` |
| **Attempt Outcome Badge** | `AttemptHistory.tsx` | `GET /api/v1/attempts` | `SqliteAttemptRepository` | `attempts.outcome` | Direct enum mapping: `accepted`, `wrong_answer`, `time_limit_exceeded`, etc. |
| **Attempt Confidence** | `AttemptHistory.tsx` | `GET /api/v1/attempts` | `SqliteAttemptRepository` | `attempts.confidence_rating` | Integer rating [1–5] rendered as Likert indicator. |
| **Skill Mastery Probability** | `KnowledgeOverview.tsx` | `GET /api/v1/knowledge/me` | `backend/app/core/bkt.py` | `attempts` (completed) | Bayesian Knowledge Tracing HMM: Prior $0.150 \to$ Bayesian update per attempt. Displayed as `(P(L) * 100).toFixed(1)%`. |
| **Skill Evidence Badge** | `KnowledgeOverview.tsx` | `GET /api/v1/knowledge/me` | `backend/app/core/bkt.py` | `attempts` (completed) | `evidenceCount == 0 ? 'Not assessed yet' : evidenceCount <= 2 ? 'Limited evidence' : 'Assessed'`. |
| **Recommended Problems** | `RecommendationsOverview.tsx` | `GET /api/v1/recommendations` | `backend/app/core/recommendation.py` | BKT + `attempts` + `goals` | Heuristic multi-factor ranking score (diagnostic gap, prerequisite boost, target company weight). |
| **Recommendation Reason** | `RecommendationsOverview.tsx` | `GET /api/v1/recommendations` | `backend/app/core/recommendation.py` | Domain heuristics | `diagnostic_baseline`, `prerequisite_reinforcement`, `knowledge_gap_detected`, `confidence_building`. |
| **Target Company Name** | `PreparationPlanView.tsx` | `GET /api/v1/goals/me/plan` | `backend/app/core/planner.py` | `preparation_goals.target_company_id` | Profile lookup from `COMPANY_ASSESSMENT_PROFILES`. |
| **Preparation Feasibility** | `PreparationPlanView.tsx` | `GET /api/v1/goals/me/plan` | `backend/app/core/planner.py` | Calendar budget vs curriculum effort | `feasibilityRatio = available_hours / required_hours`. Enum: `expanded_buffer`, `balanced_adequate`, `compressed_tight`, `triage_insufficient`. |
| **Curriculum Coverage (CCR)** | `PreparationPlanView.tsx` | `GET /api/v1/goals/me/plan` | `backend/app/core/planner.py` | BKT evidence across skills | `assessed_skills / total_curriculum_skills`. Displayed as `(ccr * 100).toFixed(0)%`. |
| **Foundational Mastery (FMR)**| `PreparationPlanView.tsx` | `GET /api/v1/goals/me/plan` | `backend/app/core/planner.py` | BKT states for core skills | `sum(1 for s in CORE_SKILLS if P(L) >= 0.70) / len(CORE_SKILLS)`. Displayed as `(fmr * 100).toFixed(0)%`. |
| **Schedule Adherence (SAR)** | `PreparationPlanView.tsx` | `GET /api/v1/goals/me/plan` | `backend/app/core/planner.py` | Attempt active seconds vs plan | `completed_minutes / planned_minutes`. Displayed as `(sar * 100).toFixed(0)%`. |
| **Independent Retention (IRR)**| `PreparationPlanView.tsx`| `GET /api/v1/goals/me/plan` | `backend/app/core/planner.py` | Attempt assistance levels | `unassisted_accepted_attempts / total_accepted_attempts`. Displayed as `(irr * 100).toFixed(0)%` or `N/A`. |
| **Plan Progress (PPP)** | `PreparationPlanView.tsx` | `GET /api/v1/goals/me/plan` | `backend/app/core/planner.py` | Scheduled tasks completion | `completed_scheduled_tasks / total_scheduled_tasks`. Displayed as `(ppp * 100).toFixed(0)%`. |
| **Weekly Milestones List** | `PreparationPlanView.tsx` | `GET /api/v1/goals/me/plan` | `backend/app/core/planner.py` | Phased roadmap allocation | Monotonic 4-phase calendar allocation (Foundation $\to$ Gap $\to$ Fluency $\to$ Simulation). |
| **Daily Agenda Units** | `PreparationPlanView.tsx` | `GET /api/v1/goals/me/plan` | `backend/app/core/planner.py` | Dynamic task scheduler | Daily study units fitted to student's daily hour capacity. |
| **Assessment Timer** | `AssessmentCountdownTimer` | Client tick against server expiry | `AssessmentSimulatorView.tsx` | `assessments.expires_at` | `Math.max(0, Math.floor((new Date(expiresAt).getTime() - Date.now()) / 1000))`. |
| **Assessment Score** | Assessment Debrief Modal | `POST .../complete` response | `backend/app/core/assessment_simulator.py` | Evaluated problem attempts | Weighted average of problem difficulty weights and submission outcomes (0–100%). |
| **Past Assessment History** | `AssessmentHistoryTable.tsx`| `GET /api/v1/assessments/history`| `SqliteAssessmentRepository` | `assessments` | `SELECT ... FROM assessments WHERE student_id = ? ORDER BY started_at DESC`. |

---

## 3. Discovered Vulnerabilities, Edge Cases & Data Risks

1. **Catalog Pagination Limit Vulnerability**:
   - In `backend/app/api/goals.py:157` and `backend/app/api/assessments.py:79`, `problem_repo.get_all(limit=100)` was hardcoded to `limit=100`. Because the catalog now contains exactly 100 problems, any future problem addition will be silently dropped by plan generation and assessment sampling.
   - *Fix Needed*: Expand repository retrieval limit to `limit=500` or full catalog length.
2. **Missing `refreshTrigger` in `ProblemCatalog`**:
   - In `src/pages/AppPlaceholder.tsx`, `ProblemCatalog` receives `activeProblemId` and `isStartingAttempt`, but does **not** receive `refreshTrigger`. If a student completes an attempt and switches to the catalog, problem card status relies on local state rather than re-checking the active attempt.
3. **Assessment Completion Double-BKT Update Guard**:
   - BKT mastery is updated when problems are submitted via `/submit-problem`. When `/complete` is called, attempts must not be re-processed or double-counted. Verified protected by invariant test `test_bkt_mastery_updates_exactly_once_without_duplication`.
4. **Assessment Simulator Time Expiration Edge Case**:
   - When the client countdown timer reaches `00:00`, does the UI automatically trigger completion, or does it leave the session open?
   - Let's audit `AssessmentCountdownTimer.tsx` and `AssessmentSimulatorView.tsx` to verify auto-completion or expiration handling!

