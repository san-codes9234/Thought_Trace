# Thought Trace — Master Data Source of Truth Audit

**Date of Audit:** November 11, 2026  
**Auditor:** Principal Software Engineer, Senior QA Architect & Data Integrity Specialist  
**Objective:** Establish authoritative origins, contribution filters, calculation engines, caching behavior, and synchronization triggers for all dashboard and progress metrics.

---

## 1. Metric Authority & Lineage Matrix

| Metric Name | Authority | Stored vs Calculated | Contributing Records | Student Scope | Exclusions / Filters | Refresh Trigger |
| :--- | :--- | :---: | :--- | :---: | :--- | :--- |
| **BKT Skill Mastery $P(L)$** | Backend (`bkt.py`) | Calculated on-demand | Completed rows in `attempts` | Strictly `student_id == claims.uid` | Excludes `in_progress`, `abandoned`. Only evaluable outcomes (`accepted`, `wrong_answer`, `time_limit`, `memory_limit`, `runtime_error`). | Attempt completed, problem submitted in assessment. |
| **Evidence Count** | Backend (`bkt.py`) | Calculated on-demand | Evaluated attempts for skill | Strictly `student_id == claims.uid` | Only attempts mapping to target `skill_id`. | Attempt completed. |
| **Total Attempts** | Backend (`sqlite_attempt_repository.py`) | Stored row count | `attempts` table | Strictly `student_id == claims.uid` | None (all statuses counted in history table). | Attempt started, completed, or abandoned. |
| **Curriculum Coverage (CCR)** | Backend (`planner.py`) | Calculated on-demand | BKT knowledge states | Strictly `student_id == claims.uid` | Evaluated against target company curriculum skills. Skills with $\ge 1$ evidence count as covered. | Attempt completed. |
| **Foundational Mastery (FMR)** | Backend (`planner.py`) | Calculated on-demand | BKT knowledge states | Strictly `student_id == claims.uid` | Only 5 core foundational skills (`skill_arrays_hashing`, `skill_two_pointers`, `skill_sliding_window`, `skill_binary_search`, `skill_linked_lists`) with $P(L) \ge 0.70$. | Attempt completed. |
| **Schedule Adherence (SAR)** | Backend (`planner.py`) | Calculated on-demand | `attempts` + `goals` | Strictly `student_id == claims.uid` | Compares total completed active minutes logged vs planned minutes in scheduled units. Bounded to $[0.0, 1.0]$. | Attempt completed. |
| **Independent Retention (IRR)**| Backend (`planner.py`) | Calculated on-demand | `attempts` | Strictly `student_id == claims.uid` | Only accepted attempts. Measures proportion with `ai_assistance_level == 'none'`. Returns `None` if zero accepted attempts. | Attempt completed. |
| **Plan Progress (PPP)** | Backend (`planner.py`) | Calculated on-demand | `scheduled_tasks` | Strictly `student_id == claims.uid` | Proportion of scheduled practice units completed in active plan. | Attempt completed. |
| **Recommendation Ranking** | Backend (`recommendation.py`) | Calculated on-demand | BKT states + `attempts` + `goals` | Strictly `student_id == claims.uid` | Excludes currently active attempt problem. Filters for unattempted or spaced-review eligible candidates. | Attempt completed, goal updated. |
| **Assessment Score** | Backend (`assessment_simulator.py`)| Calculated upon completion | `attempts` linked to assessment | Strictly `student_id == claims.uid` | Evaluates submitted problems within that session. Abandoned sessions score 0.0%. | Assessment completed. |
| **Assessment Duration** | Backend (`sqlite_assessment_repository.py`) | Stored integer (minutes) | `assessments.duration_minutes` | Strictly `student_id == claims.uid` | Set at creation (15 to 180 min). | Assessment created. |
| **Elapsed Session Time** | Frontend (`ActiveAttemptBanner`) | Real-time calculation | `attempts.started_at` | Client session | Calculated from server `started_at` without timer drift: `Math.floor((Date.now() - startedAt) / 1000)`. | 1-second interval tick. |

---

## 2. Invalidation & Data Synchronization Rules

When any mutating action occurs in Thought Trace, dependent modules must synchronize without requiring a full page refresh:

```
[Student Action: Complete Attempt / Reflection]
               │
               ▼
      PATCH /api/v1/attempts/{id}
               │
               ├─► Updates `attempts` SQLite table
               │
               └─► Frontend receives HTTP 200
                         │
                         ▼
              setHistoryRefreshTrigger(prev + 1)
                         │
         ┌───────────────┼───────────────┬────────────────┐
         ▼               ▼               ▼                ▼
Recommendations  KnowledgeOverview  AttemptHistory  PreparationPlanView
     Queue        (BKT Updates)      (Row Appended)   (Metrics Sync)
```

1. **Attempt Completion**:
   - Triggers `setHistoryRefreshTrigger((prev) => prev + 1)`.
   - `KnowledgeOverview` queries `GET /api/v1/knowledge/me` $\to$ BKT re-evaluates and redraws progress bars.
   - `RecommendationsOverview` queries `GET /api/v1/recommendations` $\to$ Priority scores update based on new mastery.
   - `AttemptHistory` queries `GET /api/v1/attempts` $\to$ New attempt row appears at top of table.
   - `PreparationPlanView` queries `GET /api/v1/goals/me/plan` $\to$ CCR, FMR, SAR, IRR re-compute against new attempt.

2. **Assessment Problem Submission**:
   - Dispatches `POST /api/v1/assessments/{id}/submit-problem`.
   - Creates attempt in `attempts` table with `assessment_profile_id = asmt_{id}`.
   - BKT mastery is updated immediately.
   - Active assessment view marks problem with completed checkmark.

3. **Assessment Completion**:
   - Dispatches `POST /api/v1/assessments/{id}/complete`.
   - Calculates overall score, status transitions from `in_progress` to `completed`.
   - Triggers debrief modal.
   - On modal dismiss, triggers `onSessionCompleted` which increments `historyRefreshTrigger`, refreshing all workspace tabs.

4. **Goal Creation or Edit**:
   - Dispatches `POST /api/v1/goals/me`.
   - Saves to `preparation_goals` table.
   - Automatically triggers `GET /api/v1/goals/me/plan` to re-sequence daily practice units according to new deadline or study hours.

---

## 3. Data Integrity Invariants

1. **Strict Single-Update Invariant**:
   - BKT updates occurs once per attempt submission.
   - Completing an assessment does NOT re-process already submitted problem attempts.
2. **Strict Tenant Scoping**:
   - No endpoint allows a client to query or update another student's data via URL parameters or headers.
3. **No Fabricated Hiring Probabilities**:
   - Scores and percentages reflect empirical task completion, difficulty weights, and BKT mastery thresholds.
   - No algorithm outputs a single "Placement Pass Probability" percentage.

