# Thought Trace — Live Examiner Demonstration Runbook
## Major-Project Technical Demonstration Protocol (Windows PowerShell)

**Platform:** Thought Trace — Adaptive DSA Diagnostic & Placement Preparation Platform  
**Target Audience:** Academic Examiners, Project Reviewers, Viva Board  
**Target Duration:** 8–10 Minutes (Standard Track) | 4–5 Minutes (Fast-Track Fallback)  
**Database Isolation:** Strictly utilizes a fresh, clean local SQLite database state with zero pre-seeded records.

---

## 1. PRE-DEMONSTRATION SETUP & ENVIRONMENT STARTUP

Open **two separate Windows PowerShell terminals** in the project root directory: `c:\Users\KIIT0001\Downloads\project-bolt-sb1-jipnmqsa\project`.

### Terminal 1: FastAPI Backend Service
```powershell
# Set local development parameters and start the Uvicorn server
$env:ENVIRONMENT="development"
$env:ALLOW_DEV_LOCAL_AUTH="true"
$env:USE_SQLITE_REPOSITORY="true"
$env:SQLITE_DB_PATH="thoughttrace_local.db"
python -m uvicorn backend.app.main:app --host 127.0.0.1 --port 8000
```
**Expected Terminal Output:**
```text
INFO:     Started server process [PID]
INFO:     Waiting for application startup.
INFO:     Application startup complete.
INFO:     Uvicorn running on http://127.0.0.1:8000 (Press CTRL+C to quit)
```

### Terminal 2: React / Vite Frontend Client
```powershell
# Launch the Vite development server
npm run dev
```
**Expected Terminal Output:**
```text
  VITE v5.4.8  ready in 350 ms

  ➜  Local:   http://localhost:5173/
  ➜  Network: use --host to expose
```

---

## 2. STEP-BY-STEP LIVE DEMONSTRATION SCRIPT

```
┌────────────────────────────────────────────────────────────────────────┐
│                        DEMONSTRATION TIMELINE                          │
├─────────┬──────────────────────────────────────────────────────────────┤
│ 00:00   │ Step 1: Local Development Authentication                     │
│ 01:00   │ Step 2: Zero-State Presentation & Cognitive Baseline         │
│ 02:00   │ Step 3: Company Goal Configuration (Amazon SDE-1)            │
│ 03:30   │ Step 4: Multi-Week Roadmap, Feasibility & Pedagogical Badges │
│ 05:00   │ Step 5: Problem Selection & Active Session Banner            │
│ 06:00   │ Step 6: Cognitive Reflection & Likert Scoring                │
│ 07:00   │ Step 7: Phase 20 Post-Attempt Pedagogical Debrief            │
│ 08:30   │ Step 8: Dynamic BKT Update & Recommendation Adaptation       │
│ 09:30   │ Step 9: SQLite Durability & Process Recovery Proof           │
└─────────┴──────────────────────────────────────────────────────────────┘
```

---

### Step 1: Authenticate as Development Student (00:00 – 01:00)
1. **Action:** Open Chrome/Edge and navigate to `http://localhost:5173/login`.
2. **Observation:**
   - Sign In card displays standard email/password fields with local session capabilities.
   - "Local Development Mode" card appears with a prominent button: **`Sign In as Local Development Student`**.
3. **Action:** Click **`Sign In as Local Development Student`**.
4. **Observation:** Browser navigates cleanly to `http://localhost:5173/app`. Header displays student identity: `Local Dev Student` (`usr_student_dev_local`).
5. **Examiner Narration:**
   > *"We begin by authenticating through our gated local development authentication provider. Thought Trace provides a self-contained local Bearer token provider establishing a strictly scoped student tenant (`usr_student_dev_local`) with complete tenant data isolation and zero external cloud network dependencies."*

---

### Step 2: Honest Empty State & Baseline Cognitive Model (01:00 – 02:00)
1. **Observation:**
   - **Preparation Roadmap:** Displays honest empty state (*"No Active Preparation Goal Configured"*).
   - **Skill Knowledge State:** All 10 canonical DSA skills render with prior mastery probability $P(L_0) = 0.15$ (15.0%) with *Unassessed* status badges.
   - **Recommended Practice:** Suggests 5 diagnostic baseline problems ordered topologically (foundational structures first).
   - **Attempt History:** Shows *"No Problem Attempts Recorded"*.
2. **Examiner Narration:**
   > *"Notice that the application begins with zero pre-seeded records. Thought Trace rejects artificial vanity dashboards. In accordance with Corbett and Anderson's Bayesian Knowledge Tracing formulation, all skills initialize to an unobserved prior belief $P(L_0) = 0.15$. The system does not pretend the student is proficient until concrete empirical evidence is collected."*

---

### Step 3: Configure Target Company Goal (02:00 – 03:30)
1. **Action:** Under **Preparation Roadmap & Readiness**, click **`Configure Preparation Goal`**.
2. **Observation:** Goal configuration modal opens.
3. **Action:**
   - Target Company: Select **Amazon SDE-1** (`comp_amazon`).
   - Notice the provenance badge appears: *"Verified Candidate Guide • Tier 1 Product"*.
   - Target Role: Leave as `Software Engineer`.
   - Assessment Type: Select `Online Assessment (OA)`.
   - Daily Study Hours: `1.5` hours.
   - Study Days per Week: `5` days.
   - **Select Assessment Deadline (Explicitly select Scenario A or Scenario B):**
     - **Scenario A (Standard Comprehensive Demo — Verified Test Baseline):**  
       Set deadline to **`2027-02-20`** (121 calendar days runway, ~17 weeks).  
       *Yields:* $87$ active study days, $H_{\text{avail}} = 130.5$ hours vs $H_{\text{demand}} = 14.4$ hours ($R_{\text{feas}} \approx 9.06$, classification: **`Expanded Buffer`**). This corresponds to the verified automated end-to-end test journey.
     - **Scenario B (Accelerated 4-Week Demonstration):**  
       Set deadline to **`2026-11-20`** (29 calendar days runway, ~4.1 weeks).  
       *Yields:* $21$ active study days, $H_{\text{avail}} = 31.5$ hours vs $H_{\text{demand}} = 14.4$ hours ($R_{\text{feas}} \approx 2.19$, classification: **`Expanded Buffer`**).
4. **Action:** Click **`Create Preparation Goal`**.
5. **Observation:** Modal closes with `HTTP 200 OK`. The workspace re-renders with the multi-week preparation roadmap.
6. **Examiner Narration:**
   > *"We configure a goal targeting Amazon SDE-1. Company profiles are derived from verified candidate preparation documentation. The student defines their available runway: 1.5 hours daily across 5 days a week. In Scenario A (121-day runway to 2027-02-20), the engine calculates 130.5 available hours against 14.4 hours curriculum demand, providing an expanded buffer. In Scenario B (4-week runway to 2026-11-20), it computes 31.5 available hours against the same 14.4 hours demand."*

---

### Step 4: Explain Roadmap & Feasibility Indicators (03:30 – 05:00)
1. **Observation:**
   - **Feasibility Classification:** Displays `Expanded Buffer` with calculated metrics:
     - *If Scenario A (2027-02-20):* $130.5\text{h available} / 14.4\text{h demand}$ ($R_{\text{feas}} \approx 9.06$, 121 calendar days runway).
     - *If Scenario B (2026-11-20):* $31.5\text{h available} / 14.4\text{h demand}$ ($R_{\text{feas}} \approx 2.19$, 29 calendar days runway).
   - **Weekly Milestones:** Chronological milestones generated with explicit focus topics (e.g., Arrays & Hashing, Two Pointers, Trees).
   - **Pedagogical Badges:** Task items display explicit badges:
     - `Spaced Review & Retention`
     - `Core Practice`
     - `Diagnostic Baseline`
2. **Examiner Narration:**
   > *"The planning engine evaluates calendar runway against curriculum demand. Rather than generating an unrealistic linear list, it computes a feasibility ratio. If demand exceeds capacity, it automatically initiates emergency triage to protect foundational topics. Notice each practice task includes an explicit pedagogical badge explaining why that problem was scheduled."*

---

### Step 5: Start a Practice Session (05:00 – 06:00)
1. **Action:** Scroll to **Recommended Practice** or the **Problem Catalog** and find **Two Sum** (`prob_two_sum`).
2. **Action:** Click **`Start Practice`**.
3. **Observation:**
   - An amber **Active Attempt Banner** mounts at the very top of the workspace.
   - Live elapsed timer starts ticking: `00:01`, `00:02`...
   - All other *"Start Practice"* buttons in the catalog and recommendations become disabled, preventing duplicate active sessions.
4. **Examiner Narration:**
   > *"Starting a problem dispatches `POST /api/v1/attempts`. To prevent session drift, the database enforces a partial unique index: `uq_attempts_student_active`. A student can have at most one active attempt lease concurrently across all browser tabs."*

---

### Step 6: Submit Cognitive Reflection (06:00 – 07:00)
1. **Action:** On the Active Attempt Banner, click **`Finish & Reflect`**.
2. **Observation:** `AttemptReflectionModal` opens.
3. **Action:**
   - **Outcome:** Select **`Accepted`**. *(Clearly clarify to examiners: outcome is student-reported reflection, not an internal judge).*
   - **Confidence Rating:** Select **`4 / 5`** (High Confidence).
   - **Perceived Difficulty:** Select **`3 / 5`** (Medium).
   - **AI Assistance:** Select **`None (Autonomous)`**.
   - **Cognitive Reflection Notes:** Type:
     ```text
     Implemented single-pass hash map storing complement values. O(n) time and O(n) space complexity.
     ```
4. **Action:** Click **`Submit Reflection & Complete`**.
5. **Observation:** Attempt is persisted via `PATCH /api/v1/attempts/{id}` (`HTTP 200 OK`). Banner unmounts.
6. **Examiner Narration:**
   > *"Thought Trace emphasizes metacognitive calibration. In technical interviews, cognitive self-monitoring—assessing time, confidence, and difficulty—is as vital as raw code syntax. Notice that correctness is student-reported; the platform does not execute code, avoiding insecure sandboxing while maintaining focus on algorithmic diagnosis."*

---

### Step 7: Post-Attempt Pedagogical Debrief (Phase 20) (07:00 – 08:30)
1. **Observation:**
   - Immediately upon successful persistence, the **Post-Attempt Pedagogical Debrief Modal** opens.
   - Header shows: `Pedagogical Debrief • Two Sum`.
   - Framing badge: `Outcome: Accepted — Concept Solidified`.
   - Complexity Badges: `Time: O(n)` and `Space: O(n)`.
   - **Canonical Solution:** Displays *One-Pass Hash Map* walkthrough with key algorithmic insight.
   - **Pseudocode Tab:** Shows clean syntax-highlighted pseudocode for complement lookups.
   - **Common Pitfalls:** Highlights $O(n^2)$ nested loops and duplicate element index collisions.
2. **Action:** Press the **`Escape`** key (or click **`Return to Workspace`**).
3. **Observation:** Debrief closes smoothly without triggering duplicate POST requests or mutating student data.
4. **Examiner Narration:**
   > *"Phase 20 introduces immediate post-attempt debriefing. Regardless of outcome, the student receives curated expert feedback comparing their approach to the canonical optimal solution, highlighting asymptotic time/space complexities and edge-case pitfalls across all 49 catalog problems."*

---

### Step 8: Dynamic BKT Knowledge State Update (08:30 – 09:30)
1. **Observation:**
   - Scroll to **Skill Knowledge State**.
   - **Arrays & Hash-Map Lookups (`skill_arrays_hashing`):**
     - Mastery probability has updated from prior $P(L_0) = 0.15 \to 0.4984$ (49.8%).
     - Evidence counter displays `1 evaluated attempt`.
   - **Recommended Practice:**
     - The recommendation queue has dynamically refreshed.
     - Top recommendation adapts to **Group Anagrams** (`prob_group_anagrams`) with rationale:
       *"Strengthen foundational Arrays & Hash-Map Lookups... Practicing 'Group Anagrams' reinforces key prerequisite concepts."*
   - **Attempt History:** Lists Two Sum with `Accepted` badge, Likert ratings, and timestamp.
2. **Examiner Narration:**
   > *"Here is the computational core of Thought Trace. Upon receiving the `accepted` observation, the BKT engine reconstructed the student's mastery belief using Corbett and Anderson's formulation with slip ($P(S)=0.10$), guess ($P(G)=0.20$), and learning rate ($P(T)=0.10$), transitioning mastery from 15.0% to 49.8%. The recommendation engine immediately responded by prioritizing Group Anagrams to solidify the pattern."*

---

### Step 9: SQLite Durability & Recovery Verification (09:30 – 10:00)
1. **Action:** In the browser, press **`Ctrl + F5`** (Hard Refresh).
2. **Observation:**
   - The entire dashboard re-hydrates instantly.
   - The Amazon SDE-1 goal, multi-week roadmap, 49.8% BKT mastery state, and completed attempt history are fully preserved from SQLite.
3. **Examiner Narration:**
   > *"Finally, we perform a hard browser refresh. All state is reconstructed transactionally from SQLite local storage (`thoughttrace_local.db`). The knowledge state is never stored as an opaque mutable cache; it is dynamically re-projected from immutable attempt evidence, ensuring zero state drift."*

---

## 3. SHORT FALLBACK DEMONSTRATION (4-MINUTE FAST TRACK)

If examiner time is constrained, execute this abbreviated path:
1. **0:00 – 0:30:** Sign in via `Sign In as Local Development Student`. Point out honest empty state ($P(L_0) = 0.15$).
2. **0:30 – 1:30:** Open goal modal, choose `Amazon SDE-1`, select deadline (`2027-02-20` for verified 121-day baseline or `2026-11-20` for 4-week sprint), click Save. Highlight generated feasibility ratio and pedagogical purpose badges.
3. **1:30 – 2:30:** Start Two Sum, click *Finish & Reflect*, select *Accepted*, submit reflection.
4. **2:30 – 3:30:** Walk through the Phase 20 Debrief modal (pseudocode, $O(n)$ complexity, pitfalls). Close modal.
5. **3:30 – 4:00:** Show BKT mastery update from $15\% \to 49.8\%$ and refresh browser to prove durability.

---

## 4. TROUBLESHOOTING & RECOVERY RUNBOOK

| Symptom | Probable Cause | Immediate Recovery Action |
| :--- | :--- | :--- |
| **Login page shows "Configuration Error"** | Vite missing backend URL | Ensure `.env.development.local` exists with `VITE_API_BASE_URL=http://localhost:8000/api/v1`. Restart `npm run dev`. |
| **"Sign In as Local Development Student" button missing** | `VITE_ENABLE_DEV_LOCAL_AUTH` not set | Check `.env.development.local` contains `VITE_ENABLE_DEV_LOCAL_AUTH=true`. |
| **Backend requests return 500 or Connection Refused** | Uvicorn server not running | Ensure Terminal 1 is active with `python -m uvicorn backend.app.main:app --port 8000`. |
| **Active Attempt Banner stuck from previous session** | Unfinished session in browser cache | Click *"Abandon Session"* on banner or click *"Discard Stale Session"* in recovery dialog. |
| **Goal modal shows "Failed to load company profiles"** | Backend CORS or network error | Verify backend `/health` returns 200 OK. Ensure frontend is running on port 5173. |
