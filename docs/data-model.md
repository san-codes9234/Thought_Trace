# Thought Trace — Core Domain Model & Architectural Contracts
## Phase 3 Data Architecture Reference

---

## 1. Executive Overview

Thought Trace is an intelligent learning and assessment-readiness platform designed to make students' problem-solving patterns and cognitive knowledge states visible.

The Phase 3 data architecture formalizes the core entities, relationships, validation constraints, and evidence pipelines required to power the learning loop:

```
[Assessment Profile]
        │ targets
        ▼
    [Problem] ◄────── maps to ──────► [Skill] (Knowledge Component)
        │                                ▲
        │ interaction                    │ updates
        ▼                                │
    [Attempt] ──────── evidence ─────────┤
   (Self-reported)                       ▼
                                 [KnowledgeState] (BKT Latent Belief)
                                         │
                                         ▼
                                 [Recommendation] (Next Best Action)
```

---

## 2. Core Entities & Decoupling Rationale

### A. AssessmentProfile
- **Definition:** Represents a configurable assessment target, syllabus, or preparation track (e.g. *Diagnostic Baseline*, *Technical Screen Practice*).
- **Decoupling Rationale:** Kept strictly decoupled from company identity and specific problems. Thought Trace does **not** hardcode or fabricate proprietary company hiring rubrics without public verifiable documentation. Assessment profiles specify target skill categories and difficulty distributions, enabling students to configure customized goals without altering intrinsic problem metadata.

### B. Problem
- **Definition:** Intrinsic metadata of a coding problem (title, concise original summary, external platform link, difficulty score 1.0–5.0, status).
- **Decoupling Rationale:** Problems exist independently of any student, attempt, or assessment profile. A problem does not "belong" to a company; rather, assessment profiles draw from problems that exercise required skills.
- **Copyright Integrity:** Problem descriptions are original pedagogical summaries focusing on core algorithmic objectives and constraints. No copyrighted editorial text or platform-specific test suites are stored.

### C. Skill (Knowledge Component)
- **Definition:** A granular, assessable algorithmic or structural concept (e.g., `skill_two_pointers`, `skill_sliding_window`, `skill_dp_1d`).
- **Decoupling Rationale:** Avoids monolithic generic labels like "DSA". Granularity allows the Bayesian Knowledge Tracing (BKT) engine to model distinct learning transitions $P(T)$ and detect localized blind spots.

### D. ProblemSkillMapping
- **Definition:** Many-to-many relationship linking a Problem to one or more Skills, annotated with `relationship` (`primary` vs. `secondary`), `weight` bounded in $(0.0, 1.0]$, and `provenance` (`expert_curated`).
- **Decoupling Rationale:** Problems rarely test only one skill in isolation. A problem may primarily exercise two-pointer convergence while secondarily exercising array hashing. Weights reflect initial expert pedagogical estimates, explicitly distinguished from empirical measurements.

### E. Attempt
- **Definition:** A single student session interacting with an assigned or self-selected problem.
- **Decoupling Rationale:** Decouples objective platform metrics (outcome, elapsed time) from self-reported cognitive metrics (failed submissions, confidence Likert 1–5, perceived difficulty Likert 1–5, AI assistance disclosure).
- **Critical Semantic Invariants:**
  1. **Correctness Invariance:** Correctness is *never* inferred from confidence, elapsed time, or AI assistance.
  2. **Non-Punitive Incomplete Attempts:** In-progress, abandoned, or interrupted attempts are *never* automatically marked as incorrect answers. An abandoned attempt represents discontinued effort, not proven algorithmic failure.
  3. **Thinking Time vs. Wall-Clock Time:** Total elapsed wall-clock time is strictly distinguished from active solving time (`activeTimeSeconds`). Active time is stored as `null` when it cannot be reliably isolated.
  4. **Non-Silent Null/Zero Distinction:** An unknown failed-submission count is stored as `null`, strictly distinguished from `0` (which signifies passing on the very first submission).

### F. KnowledgeState
- **Definition:** Future-facing model output capturing the estimated probability $P(L_t) \in [0.0, 1.0]$ that a student has mastered a specific skill.
- **Decoupling Rationale:** Latent mastery probability is strictly separated from empirical percentage-correct stats. A student with 10 correct attempts who used full AI generation and reported low confidence has a very different latent mastery probability than a student who solved 3 problems independently on their first try.

### G. Recommendation
- **Definition:** An explainable pedagogical recommendation for what the student should practice next.
- **Decoupling Rationale:** Separates diagnosis from action. Every recommendation carries discrete reason codes (e.g. `knowledge_gap_detected`, `spaced_repetition`) and human-readable pedagogical rationale explaining *why* it was selected.

---

## 3. Decision on Attempt History & Events (`AttemptEvent`)

### Architectural Trade-Off Analysis:
1. **Option A: Complex Event Sourcing (Append-Only Event Stream):**
   - High complexity: Requires event-bus infrastructure, stream consumers, and state reconstruction on every query.
   - Premature for MVP: Thought Trace does not have in-browser code execution or keystroke telemetries.
2. **Option B: Single Attempt Record with Lightweight Event Log (Adopted):**
   - The `Attempt` record serves as the primary aggregate root.
   - An optional embedded `events` array records discrete session milestones (`started`, `paused`, `resumed`, `submitted`, `completed`, `abandoned`).
   - Clean, zero-infrastructure solution providing a full audit trail without operational overhead.

---

## 4. Bayesian Knowledge Tracing (BKT) On-Demand Architecture (Phase 6B)

Rather than storing mutable, potentially desynchronized knowledge state records in persistent databases or relying on asynchronous background queues, Thought Trace implements **on-demand knowledge state reconstruction** directly from persisted student attempt history:

$$P(L_0) = 0.15 \quad \text{(Provisional Prior Knowledge Probability)}$$
$$P(T) = 0.10 \quad \text{(Provisional Transition / Learning Probability)}$$
$$P(G) = 0.20 \quad \text{(Provisional Guess Probability, } P(G) < 0.5\text{)}$$
$$P(S) = 0.10 \quad \text{(Provisional Slip Probability, } P(S) < 0.5\text{)}$$

### Reconstruction & Evidence Ingestion Pipeline:
When `GET /api/v1/knowledge/me` is invoked:
1. Complete student attempt history is retrieved using pagination to guarantee no truncation.
2. Ineligible attempts (`in_progress`, `abandoned`, `unverified`, `unknown`, missing outcome) are filtered out without penalizing the student.
3. Correctness is strictly determined by reported completion outcome (`accepted` -> correct, error/wrong_answer -> incorrect). Correctness is **never** inferred from time spent, self-reported confidence, failed submissions, or AI hints.
4. Attempts are ordered in deterministic chronological sequence `(completed_at or started_at, id)` with stable attempt-ID tie-breaking.
5. Observations update mastery beliefs only for skills explicitly mapped to the attempted problem in the curated catalog.
6. Unobserved skills return baseline prior expectations ($P(L_0) = 0.15$) with `evidenceCount: 0` and `lastObservedAt: null`. This represents an absence of evidence, not evidence of lack of skill.
7. **Provenance & Non-Predictive Boundary:** Default BKT parameters are documented provisional assumptions for testing and developmental diagnostics. They are **not** empirically calibrated predictions of student hiring outcomes or interview readiness.
8. **Multi-Skill Allocation:** Single problem outcomes currently update all mapped skills equally without credit splitting ($w_s$).

---

## 5. Summary of Data Model Invariants

| Field / Concept | Allowed Values / Type | Boundary / Rule | Semantic Policy |
| :--- | :--- | :--- | :--- |
| **`id`** | `string` | Regex prefixed (`prof_`, `prob_`, `skill_`, `att_`, `rec_`) | Stable identifier. |
| **`timestamp`** | `string` (ISO 8601 UTC) | Regex `^\d{4}-\d{2}-\d{2}T...Z$` | All timestamps stored in UTC. |
| **`masteryProbability`** | `number` | Strictly $[0.0, 1.0]$ | Latent cognitive belief. |
| **`failedSubmissions`** | `number \| null` | Integer $\ge 0$ or `null` | `null` = unknown; `0` = first-try success. |
| **`confidenceRating`** | `number \| null` | Integer $1 \le x \le 5$ or `null` | 1 (Very Low) to 5 (Very High). |
| **`perceivedDifficultyRating`**| `number \| null` | Integer $1 \le x \le 5$ or `null` | 1 (Very Easy) to 5 (Very Difficult). |
| **`activeTimeSeconds`** | `number \| null` | $\ge 0$ and $\le$ `elapsedTimeSeconds` | Null when active time is unmeasured. |
| **`isDevelopmentSeed`** | `boolean` | Must be `true` for all v1 seed items | Distinguishes dev seed from company data. |
| **`isUrlVerified`** | `boolean` | Marked `false` for automated probes | WAF 403 blocks automated health checks. |

---

## 6. Problem URL Reachability & Verification Evidence

During the Phase 3 audit, an automated HTTP probe (`HEAD` and `GET` requests) was executed against all 16 canonical LeetCode problem URLs in the starter catalog:
- **Observation:** All 16 URLs returned `HTTP 403 Forbidden` to automated command-line HTTP clients due to Cloudflare anti-bot bot-management edge protections.
- **Architectural Policy:** Rather than falsely declaring `isUrlVerified: true`, all 16 seed records strictly set `isUrlVerified: false`.
- **User Experience:** When students click problem links in standard desktop browsers, standard TLS browser handshakes succeed. However, from a strict data-contract perspective, automated programmatic verification is categorized as unverified until platform API access or interactive browser sessions are established.

---

## 7. Timing Architecture: Built-in Stopwatch with Manual Correction

To capture reliable timing evidence without user frustration, Thought Trace implements a dual-mode timing strategy:
1. **Automated Session Stopwatch:** When a student opens an external problem from Thought Trace, an in-app timer initiates, tracking wall-clock seconds.
2. **Pre-Filled Manual Correction:** When the student returns to record their attempt, the elapsed time field is pre-filled with the stopwatch elapsed seconds, but remains **fully editable** so the student can adjust for off-screen interruptions, pauses, or late logging.
3. **Active Time Separation:** `activeTimeSeconds` is kept strictly separate and optional (`number | null`). If the student cannot estimate their pure active problem-solving time, it remains `null` rather than guessing or equating it with wall-clock time.

---

## 8. Product Strategy: Generic DSA Baseline & Student-Configured Goals

1. **Diagnostic Baseline:** The primary default assessment track is `prof_diagnostic_baseline_core`, evaluating general data structures and algorithms across balanced categories.
2. **Student-Configured Goals:** Students may create custom assessment targets (`user_configured`) reflecting personal preparation roadmaps.
3. **No Fabricated Company Rubrics:** Thought Trace strictly avoids claiming that a specific problem represents a proprietary interview question for any company unless backed by an official, verified public syllabus.

---
*Thought Trace &bull; Phase 3 Data Architecture*
