# Thought Trace — Strict Functionality Baseline Report
**Date:** November 9, 2026  
**Auditor / Lead:** Senior QA Engineer & Full-Stack Engineering Lead  
**Scope:** Phase 0 & Phase 1 Baseline Discovery across Architecture, Persistence, Assessment Simulator, BKT, and Browser Automation

---

## 1. Existing Features Discovered

1. **Deterministic DSA Problem Catalog:**
   - 100 curated algorithmic problems spanning 10 canonical knowledge components across Easy, Medium, and Hard difficulties.
   - Dual-side parity between backend static repository (`SEED_PROBLEMS_MAP`) and frontend data (`SEED_PROBLEMS`).
   - Detailed pedagogical editorials in `src/data/problemEditorials.ts`.

2. **Student Attempt Workflow & Reflection:**
   - Active attempt lease management enforcing a single concurrent attempt per student.
   - Self-reported cognitive behavioral evidence: evaluated outcome, active thinking time, Likert confidence rating (1–5), AI assistance level (none, conceptual_hint, syntax_debugging, partial_solution, full_solution_generated), and failed submissions count.
   - Pedagogical debrief modal with pattern identification and time/space complexity analysis.

3. **Bayesian Knowledge Tracing (BKT) Engine:**
   - Standard 4-parameter BKT model ($P(L_0)=0.15, P(T)=0.20, P(S)=0.10, P(G)=0.20$).
   - Dynamic mastery probability calculation per knowledge component.
   - Reconstructable from immutable attempt history.

4. **Deterministic Adaptive Recommendation Engine:**
   - Priority-scored problem queue factoring prerequisite reinforcement, mastery deficit, and target company weighting.
   - Scaffolding detection for students facing repeated setbacks or over-reliance on AI solutions.

5. **Company Preparation Planner & Roadmap:**
   - Target company profiles (Amazon, Google, Microsoft, Meta, TCS, Infosys, etc.) with specific difficulty mixes and topic weights.
   - Feasibility calculation based on calendar days, daily study hours, and remaining concept gaps.
   - 5 objective readiness metrics: CCR, FMR, SAR, IRR, PPP.

6. **Timed Coding-Round Assessment Simulator (Recently Implemented):**
   - Standard presets: Quick Diagnostic (30m, 1 prob), Standard OA (60m, 2 probs), Comprehensive Round (90m, 3 probs), Custom.
   - Live session countdown timer with color-coded urgency states.
   - Dynamic problem selection ensuring 0 duplicates and targeting weakest skills.
   - Problem reflection form recording directly into `AttemptRepository` with `assessment_profile_id = "asmt_{id}"`.
   - Objective debrief summary with verifiable metrics (no fabricated pass probability) and targeted skill remediation CTAs.

---

## 2. Current Architecture & Environment

- **Frontend:** React 18.3.1 + Vite 5.4.8 + TypeScript 5.5.3 + Tailwind CSS 3.4.1.
- **Backend:** Python 3.13.4 + FastAPI 0.123.4 + Starlette 0.50.0 + Uvicorn 0.38.0.
- **Database:** SQLite 3 (`thoughttrace_local.db`), WAL mode enabled, foreign keys enforced.
- **Authentication:** Salted PBKDF2 password hashing + cryptographically random 32-byte session tokens. Development local authentication mode (`ALLOW_DEV_LOCAL_AUTH=true`) supported for local test workflows.
- **Browser Automation Capability:**
  - Google Chrome 64-bit installed at `C:\Program Files\Google\Chrome\Application\chrome.exe`.
  - Microsoft Edge installed at `C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe`.
  - Chrome DevTools Protocol (CDP) via `--remote-debugging-port=9222` and Python `websockets`/`httpx`/`requests` for headless or visible browser driving and screenshot capture.

---

## 3. Database Status & Safety Verification

- **Database File:** `thoughttrace_local.db` (root directory).
- **Existing Tables:**
  - `schema_versions` (1 row)
  - `preparation_goals` (1 row)
  - `attempts` (4 rows)
  - `users` (1 row: `usr_choudharysankalp530`)
  - `user_sessions` (3 rows)
  - `assessments` (initialized idempotently via `SqliteAssessmentRepository`)
- **Safety Policy:**
  - Strict read/write non-destructive access.
  - Zero drops, truncates, or resets of existing database files.
  - No destructive migrations.

---

## 4. Tests Available

- **Backend Pytest Suite:**
  - `backend/tests/test_assessment_simulator.py` (4 tests)
  - `backend/tests/test_api_assessments.py` (8 tests)
  - Full suite: 287 tests passing in 11.95s.
- **Frontend Vitest Suite:**
  - `src/test/assessmentSimulator.test.tsx` (9 tests)
  - `src/test/apiClient.test.ts` (37 tests)
  - Full suite: 223 tests passing in 19.36s.
- **Static Analysis & Type Safety:**
  - `npm run lint`: 0 errors, 0 warnings.
  - `npm run typecheck`: 0 errors (`tsc -p tsconfig.app.json --noEmit`).
  - Production build: Vite built successfully.

---

## 5. Existing Known Defects & Initial Findings

1. **Configuration Gap in `.env` (Resolved):**
   - `VITE_API_BASE_URL` and `VITE_ENABLE_DEV_LOCAL_AUTH` were omitted from `.env`. Added `http://localhost:8000/api/v1` and `true` respectively to ensure client runtime works without throwing configuration errors.
2. **Real Browser Testing Readiness:**
   - Previous tests ran in virtual environments (`jsdom` for frontend, `httpx.AsyncClient` for backend). Real browser execution against live servers is required to verify network timing, DOM rendering, session persistence, and stopwatch behavior.

---

## 6. Features That Must Remain Unaffected

1. Existing 100-problem DSA catalog and canonical skill mappings.
2. Existing 4 attempts in `attempts` table.
3. Preparation goal and roadmap planning calculations.
4. BKT calculation parameters and mathematical formulas.
5. Adaptive recommendation scoring logic.
6. User authentication and session security.

