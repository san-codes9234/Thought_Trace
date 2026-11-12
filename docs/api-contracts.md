# Thought Trace — Backend API Contracts Specification
## Future FastAPI REST Endpoints & Schemas Reference

> **SPECIFICATION ONLY:**
> This document defines the intended HTTP interfaces, request/response payload schemas, authentication expectations, and error structures for the future Python FastAPI backend service planned for Phase 4 & Phase 6.
> **No live backend endpoints or network servers are implemented in Phase 3.**

---

## 1. Global Standards & Protocols

### Base URL
`/api/v1`

### Authentication Protocol
- **Public Endpoints:** Catalog read endpoints (`/problems`, `/assessment-profiles`) are publicly accessible or optionally authenticated.
- **Protected Endpoints:** All student-specific endpoints (`/attempts`, `/knowledge/me`, `/recommendations`, `/goals`) require a student Bearer token in the authorization header:
  ```http
  Authorization: Bearer <student_token>
  ```
- The backend verifies token validity and extracts the caller's authoritative `uid` (`studentId`).

### Error Response Format
All validation errors and operational failures return standard RFC 7807 problem details:
```json
{
  "type": "https://thoughttrace.dev/errors/validation-error",
  "title": "Unprocessable Entity",
  "status": 422,
  "detail": "activeTimeSeconds cannot exceed elapsedTimeSeconds",
  "errors": [
    {
      "field": "activeTimeSeconds",
      "message": "Must be less than or equal to elapsedTimeSeconds (1200)"
    }
  ]
}
```

---

## 2. API Endpoints Specification

### 2.1 Retrieve Assessment Profiles
- **Path:** `GET /api/v1/assessment-profiles`
- **Scope:** Public catalog data
- **Authentication:** Optional
- **Query Parameters:**
  - `assessmentType` (optional, string): Filter by type (`diagnostic_baseline`, `technical_screen`)
- **Response `200 OK`:**
  ```json
  {
    "items": [
      {
        "id": "prof_diagnostic_baseline_core",
        "displayName": "Core Algorithms Diagnostic Baseline",
        "description": "A general baseline assessment covering fundamental linear and hierarchical data structures.",
        "targetRole": "Software Engineer (General Baseline)",
        "organization": null,
        "assessmentType": "diagnostic_baseline",
        "targetSkillCategories": ["arrays_and_hashing", "two_pointers", "trees_and_traversals"],
        "supportedLanguages": ["python", "typescript", "javascript", "java", "cpp"],
        "sourceUrl": null,
        "evidenceStatus": "unverified",
        "lastReviewedAt": null,
        "createdAt": "2026-10-12T00:00:00Z"
      }
    ],
    "total": 1
  }
  ```

---

### 2.2 Retrieve Curated Problem Catalog
- **Path:** `GET /api/v1/problems`
- **Scope:** Public catalog data
- **Authentication:** Optional
- **Query Parameters:**
  - `difficulty` (optional): `beginner | easy | medium | hard | expert`
  - `skillId` (optional): Filter problems by mapped skill ID (e.g., `skill_two_pointers`)
  - `status` (optional, default `active`): `active | retired`
  - `limit` (optional, default 20, max 50): Integer
  - `offset` (optional, default 0): Integer
- **Response `200 OK`:**
  ```json
  {
    "items": [
      {
        "id": "prob_two_sum",
        "title": "Two Sum",
        "summary": "Identify the indices of two array elements that sum up to a specific target value in linear time.",
        "platform": "leetcode",
        "externalUrl": "https://leetcode.com/problems/two-sum/",
        "difficulty": "easy",
        "normalizedDifficulty": 1.5,
        "prerequisiteSkillIds": [],
        "supportedLanguages": ["python", "typescript", "javascript", "java", "cpp"],
        "isUrlVerified": true,
        "isDevelopmentSeed": true,
        "status": "active",
        "createdAt": "2026-10-12T00:00:00Z",
        "skillMappings": [
          {
            "problemId": "prob_two_sum",
            "skillId": "skill_arrays_hashing",
            "relationship": "primary",
            "weight": 0.8,
            "provenance": "expert_curated"
          }
        ]
      }
    ],
    "total": 16,
    "limit": 20,
    "offset": 0
  }
  ```

---

### 2.3 Retrieve Problem Details
- **Path:** `GET /api/v1/problems/{id}`
- **Scope:** Public catalog data
- **Authentication:** Optional
- **Response `200 OK`:** Single `Problem` JSON object.
- **Errors:**
  - `404 Not Found`: Problem ID does not exist.

---

### 2.4 Create Attempt Session
- **Path:** `POST /api/v1/attempts`
- **Scope:** User-owned data
- **Authentication:** Required (`Bearer <token>`)
- **Request Body:**
  ```json
  {
    "problemId": "prob_two_sum",
    "assessmentProfileId": "prof_diagnostic_baseline_core"
  }
  ```
- **Validation Rules:**
  - `problemId` must exist in active problem catalog.
  - `studentId` is injected securely from verified student token.
  - Initializes `status = "in_progress"`, `outcome = "unverified"`, `startedAt = <now_utc>`, `completedAt = null`.
- **Response `201 Created`:** Full newly created `Attempt` record.

---

### 2.5 Update or Complete Attempt
- **Path:** `PATCH /api/v1/attempts/{id}`
- **Scope:** User-owned data (student may only update their own attempts)
- **Authentication:** Required (`Bearer <token>`)
- **Request Body (Submission Completion):**
  ```json
  {
    "status": "completed",
    "outcome": "accepted",
    "elapsedTimeSeconds": 720,
    "activeTimeSeconds": 600,
    "failedSubmissions": 1,
    "confidenceRating": 4,
    "perceivedDifficultyRating": 2,
    "aiAssistanceLevel": "conceptual_hint",
    "aiAssistanceNotes": "Looked up hash map collision behavior.",
    "studentNotes": "Understood single-pass map complement technique."
  }
  ```
- **Validation Invariants:**
  - `elapsedTimeSeconds >= 0`
  - `activeTimeSeconds <= elapsedTimeSeconds` (when provided)
  - `failedSubmissions >= 0` (or `null`)
  - `confidenceRating` integer between 1 and 5 (or `null`)
  - `perceivedDifficultyRating` integer between 1 and 5 (or `null`)
  - In-progress attempts cannot have a completion timestamp.
  - Incomplete attempts are NOT forced to `wrong_answer`.
- **Response `200 OK`:** Updated `Attempt` record.
- **Side Effect (Phase 6):** Enqueues synchronous BKT posterior calculation for mapped skills.

---

### 2.6 Retrieve Attempt History
- **Path:** `GET /api/v1/attempts`
- **Scope:** User-owned data (scoped strictly to authenticated `studentId`)
- **Authentication:** Required (`Bearer <token>`)
- **Query Parameters:**
  - `problemId` (optional): Filter history by problem
  - `status` (optional): Filter by attempt status
  - `limit` (optional, default 20, max 100)
  - `offset` (optional, default 0)
- **Response `200 OK`:**
  ```json
  {
    "items": [ /* Array of Attempt records */ ],
    "total": 12,
    "limit": 20,
    "offset": 0
  }
  ```

---

### 2.7 Retrieve Authenticated Student Knowledge States
- **Path:** `GET /api/v1/knowledge/me`
- **Scope:** User-owned data (strictly bound to the authenticated caller's identity)
- **Authentication:** Required (`Bearer <student_token>`)
- **Parameters:** None. Does not accept student UID or student ID parameters; identity is derived exclusively from the verified token UID.
- **On-Demand Reconstruction Behavior:**
  - Evaluated on-demand from the student's complete historical attempt log.
  - Fully paginates all student attempts to ensure no history truncation.
  - Replay is completely idempotent and pure; repeated calls do not mutate attempts or double-count observations.
- **Evidence Eligibility & Correctness Mapping:**
  - Only `completed` attempts with explicitly recorded, evaluated outcomes update BKT.
  - `accepted` maps to a correct observation.
  - `wrong_answer`, `time_limit_exceeded`, `memory_limit_exceeded`, and `runtime_error` map to incorrect observations.
  - `in_progress`, `abandoned`, `unverified`, `unknown`, and missing-outcome attempts are strictly excluded.
  - Correctness is never inferred from elapsed time, active time, confidence ratings, perceived difficulty, failed submissions, or AI assistance disclosure.
- **Skill Mapping & Isolation:**
  - Evidence updates only skills explicitly mapped to the attempted problem in the curated catalog.
  - Student isolation is enforced at the repository and calculation layers; evidence from other students is strictly ignored.
- **Chronological Ordering & Tie-Breaking:**
  - Observations are sorted chronologically by observation timestamp `(completed_at or started_at)`.
  - Deterministic tie-breaking is enforced using `attempt.id` as the secondary sort key for equal timestamps.
- **Unobserved Skills & Prior Semantics:**
  - All supported skills from the curated skill catalog are returned.
  - Skills with zero eligible observations return `evidenceCount: 0`, `lastAttemptId: null`, `lastObservedAt: null`, and `masteryProbability: 0.15` (provisional prior $P(L_0)$).
  - An unobserved state reflects absence of evidence, not evidence of lack of skill.
- **Provisional Parameter Provenance & Modeling Limitations:**
  - Parameters ($P(L_0)=0.15, P(T)=0.10, P(G)=0.20, P(S)=0.10$) are provisional development assumptions, not empirically calibrated against real student populations.
  - Current v1 engine applies single-problem outcomes equally across all mapped skills on that problem without fractional credit assignment ($w_s$).
- **Response `200 OK`:**
  ```json
  {
    "studentId": "usr_9a8b7c6d",
    "states": [
      {
        "studentId": "usr_9a8b7c6d",
        "skillId": "skill_arrays_hashing",
        "masteryProbability": 0.49836,
        "modelVersion": "bkt_standard_v1",
        "evidenceCount": 1,
        "lastAttemptId": "att_1760000000_abc123",
        "lastObservedAt": "2026-10-12T01:15:00Z",
        "updatedAt": "2026-10-12T01:15:00Z"
      },
      {
        "studentId": "usr_9a8b7c6d",
        "skillId": "skill_two_pointers",
        "masteryProbability": 0.15,
        "modelVersion": "bkt_standard_v1",
        "evidenceCount": 0,
        "lastAttemptId": null,
        "lastObservedAt": null,
        "updatedAt": "2026-10-12T01:20:00Z"
      }
    ]
  }
  ```
- **Error Codes:**
  - `401 Unauthorized`: Missing, invalid, or expired Bearer token.
  - `503 Service Unavailable`: Attempt persistence repository or problem catalog service unreachable.


---

### 2.8 Retrieve Personalized Practice Recommendations
- **Path:** `GET /api/v1/recommendations`
- **Scope:** User-owned data (strictly bound to the authenticated student's identity)
- **Authentication:** Required (`Bearer <student_token>`)
- **Query Parameters:**
  - `limit` (optional, integer, default: 5, min: 1, max: 20): Maximum number of ranked recommendations to return in a single batch.
- **Dynamic On-Demand Generation vs Persistence:**
  - Recommendations are generated dynamically on-demand from current evidence.
  - No recommendations are written or mutated in the database during this GET request (strictly read-only and idempotent).
  - `createdAt` represents generation timestamp (ISO 8601 UTC).
  - `id` values are deterministic and stable across repeated calls for identical underlying inputs: `"rec_" + sha256(student_id:skill_id:problem_id:primary_reason)[:12]`.
- **Student-Isolation Guarantees:**
  - Student identity is derived exclusively from verified token claims (`current_user.uid`).
  - No client-supplied student UID, mastery probabilities, or attempt histories are accepted in query parameters or request body.
  - Attempt retrieval and BKT reconstruction are strictly scoped to the authenticated caller's attempt history.
- **Pedagogical Recommendation Rules & Reason Codes:**
  - `prerequisite_reinforcement`: Triggered ONLY when a foundational prerequisite skill has demonstrated evidence (`evidence_count > 0`) AND mastery below the prerequisite threshold ($P(L) < 0.60$). Crucially, the recommendation targets the prerequisite skill itself, selects an active problem mapped to that prerequisite, and provides an explainable rationale with evidence attribution.
  - `knowledge_gap_detected`: Triggered when an assessed skill has demonstrated low mastery ($P(L) < 0.70$) based on active attempt evidence.
  - `diagnostic_baseline`: Generated for unassessed skills (`evidence_count == 0`). Unassessed skills are classified as unknown, NOT weak. Foundational skills without prerequisites rank before downstream unassessed skills. Unassessed skills never trigger `prerequisite_reinforcement`.
  - `confidence_building`: Triggered for near-mastered skills ($0.70 \le P(L) < 0.85$).
  - `spaced_repetition`: Deprioritized practice for solidly mastered skills ($P(L) \ge 0.85$).
- **Priority Scoring Hierarchy & Clamped Reason Bands:**
  - `prerequisite_reinforcement` (*Prerequisite Scaffolding*): 85.00 – 100.00 (Base: 85.0 – 95.0, with behavioral boost up to 96.50; floor at 85.00)
  - `knowledge_gap_detected` (*Knowledge Gap*): 75.00 – 84.99 (Base: 75.0 – 85.0 + boost, strictly clamped $\le 84.99$)
  - `diagnostic_baseline` (*Diagnostic Baseline* — Unassessed Prerequisite of Attempted Skill): 68.00 – 69.50 (Base: 68.0 + boost)
  - `diagnostic_baseline` (*Diagnostic Baseline* — Foundational Skills): 60.00 – 61.50 (Base: 60.0 + boost, clamped $\le 74.99$)
  - `diagnostic_baseline` (*Diagnostic Baseline* — Dependent Unassessed Skills): 50.00 – 51.50 (Base: 50.0 + boost)
  - `confidence_building` (*Fluency Building*): 40.00 – 49.99 (Base: 40.0 + P(L)*10.0 + boost, clamped $\le 49.99$)
  - `spaced_repetition` (*Spaced Review*): 20.00 – 39.99 (Base: 25.0 + boost, clamped $\le 39.99$)
- **Provisional Threshold Disclaimer:**
  - Thresholds ($0.70$ mastery, $0.60$ prerequisite, $0.85$ high mastery) are provisional development heuristics for curriculum sequencing and are not psychometrically validated commercial interview readiness claims.
- **Catalog & Problem Mapping Parity:**
  - Every recommendation references an active problem from the curated catalog.
  - Problems are prioritized: uncompleted problems are recommended before completed problems.
  - All recommended items are deduplicated by target skill and problem ID.
- **Response `200 OK`:**
  ```json
  {
    "items": [
      {
        "id": "rec_7f8a9b0c1d2e",
        "studentId": "usr_9a8b7c6d",
        "problemId": "prob_two_sum",
        "assessmentProfileId": "prof_diagnostic_baseline_core",
        "reasonCodes": [
          "prerequisite_reinforcement",
          "knowledge_gap_detected"
        ],
        "targetSkillIds": [
          "skill_arrays_hashing"
        ],
        "rationale": "Strengthen foundational Arrays & Hash-Map Lookups before advancing in Two-Pointer Technique. Estimated mastery is 35.0% based on 2 attempts. Practicing 'Two Sum' reinforces key prerequisite concepts.",
        "priorityScore": 91.5,
        "status": "pending",
        "createdAt": "2026-10-16T18:30:00Z",
        "actedAt": null
      },
      {
        "id": "rec_1a2b3c4d5e6f",
        "studentId": "usr_9a8b7c6d",
        "problemId": "prob_two_sum_ii",
        "assessmentProfileId": "prof_diagnostic_baseline_core",
        "reasonCodes": [
          "knowledge_gap_detected"
        ],
        "targetSkillIds": [
          "skill_two_pointers"
        ],
        "rationale": "Estimated mastery for Two-Pointer Technique is 25.0% based on 2 attempts. Practicing 'Two Sum II - Input Array Is Sorted' directly targets identified concept gaps.",
        "priorityScore": 82.5,
        "status": "pending",
        "createdAt": "2026-10-16T18:30:00Z",
        "actedAt": null
      }
    ],
    "total": 2
  }
  ```
- **Error Codes:**
  - `401 Unauthorized`: Missing, invalid, or expired Bearer token.
  - `422 Unprocessable Entity`: Invalid query parameters (e.g., `limit < 1` or `limit > 20`).
  - `503 Service Unavailable`: Attempt persistence repository or problem catalog service unreachable.

---

### 2.6 Timed Coding-Round Assessment Simulator Endpoints

#### 2.6.1 Start a Timed Assessment Session
- **Path:** `POST /api/v1/assessments`
- **Scope:** Student authenticated session
- **Authentication:** Required (`Bearer <token>`)
- **Request Body:**
  ```json
  {
    "title": "Amazon OA Simulation",
    "preset": "standard_oa",
    "durationMinutes": 60,
    "problemCount": 2,
    "targetCompanyId": "comp_amazon"
  }
  ```
- **Response `201 Created`:**
  Returns `AssessmentResponse` with dynamically selected, deduplicated problems tailored to student's weakest skills and company difficulty distribution.
- **Error Codes:**
  - `409 Conflict`: Student already has an active assessment in progress.
  - `422 Unprocessable Entity`: Invalid duration or problem count bounds.

#### 2.6.2 Retrieve Active Assessment Session
- **Path:** `GET /api/v1/assessments/active`
- **Scope:** Student authenticated session
- **Response `200 OK`:** Active `AssessmentResponse`.
- **Response `404 Not Found`:** No assessment currently in progress.

#### 2.6.3 Submit Problem Reflection in Assessment
- **Path:** `POST /api/v1/assessments/{id}/submit-problem`
- **Scope:** Student authenticated session
- **Request Body:**
  ```json
  {
    "problemId": "prob_two_sum",
    "outcome": "accepted",
    "activeTimeSeconds": 900,
    "confidenceRating": 4,
    "aiAssistanceLevel": "none",
    "failedSubmissions": 0,
    "studentNotes": "Optimal hash map solution."
  }
  ```
- **Semantics:**
  - Creates/completes a linked attempt record in the global `AttemptRepository` with `assessment_profile_id = "asmt_{id}"`.
  - Immediately updates Bayesian Knowledge Tracing without double counting.

#### 2.6.4 Complete Assessment & Generate Debrief
- **Path:** `POST /api/v1/assessments/{id}/complete`
- **Scope:** Student authenticated session
- **Response `200 OK`:** `AssessmentResponse` with calculated `summary` containing completion rate, active time, independence metrics, difficulty breakdown, skill performance, and honest evidence statement (no fabricated pass probabilities).

#### 2.6.5 Abandon Assessment Session
- **Path:** `POST /api/v1/assessments/{id}/abandon`
- **Scope:** Student authenticated session
- **Response `200 OK`:** Updated assessment marked with `status = "abandoned"`.

#### 2.6.6 List Assessment History
- **Path:** `GET /api/v1/assessments`
- **Query Parameters:** `limit`, `offset`, `status`
- **Response `200 OK`:** Paginated `AssessmentListResponse`.

---
*Thought Trace &bull; API Contracts Specification*

