# Thought Trace
## Adaptive DSA Learning & Diagnostic Platform for Placement Preparation

> **Major-Project Engineering & Academic Documentation Package**  
> *School of Computer Engineering, Kalinga Institute of Industrial Technology (KIIT)*  
> **Evaluation Status:** Post-Phase 20B (49 Canonical Problems, 10 Knowledge Components, 8 Company Profiles)

---

## 1. PROJECT OVERVIEW

**Thought Trace** transforms campus technical placement preparation from brute-force random problem grinding into an explainable, cognitive diagnostic experience. 

By modeling individual student mastery through **Bayesian Knowledge Tracing (BKT)**, diagnosing prerequisite gaps, tracking metacognitive signals (self-reported confidence, perceived difficulty, and AI assistance), and generating company-aware roadmaps, Thought Trace provides structured scaffolding tailored to university placement benchmarks.

### Key Capabilities
1. **Bayesian Knowledge Tracing:** Pure calculation engine implementing Corbett & Anderson's Two-State Hidden Markov Model to track latent mastery across 10 DSA knowledge components.
2. **Transparent Practice Recommendations:** Deterministic, explainable recommendation engine prioritizing foundational prerequisite reinforcement, knowledge gaps, and spaced repetition.
3. **Company-Aware Preparation Planning:** Multi-week roadmap generator evaluating student runway against curriculum demand across 8 company profiles (e.g. Amazon SDE-1, TCS Digital, Infosys SP).
4. **Metacognitive Reflection & Calibrated Logging:** Session time tracking, 5-point Likert ratings, AI assistance disclosures, and cognitive problem-solving notes.
5. **Phase 20 Post-Attempt Pedagogical Debrief:** Immediate post-attempt expert feedback covering canonical solution intuition, asymptotic time/space complexities, pseudocode walkthroughs, and interview edge-case pitfalls across all 49 problems.
6. **Durable Local Persistence & Zero Demo Data:** Transactional ACID persistence in SQLite (`thoughttrace_local.db`) with database engine-enforced single-active session constraints.

---

## 2. EXAMINER & VIVA DOCUMENTATION SUITE

For project evaluators, viva boards, and technical examiners, comprehensive academic references are provided under `docs/`:

- **[Live Demonstration Runbook (docs/live-demo-runbook.md)](file:///c:/Users/KIIT0001/Downloads/project-bolt-sb1-jipnmqsa/project/docs/live-demo-runbook.md)**  
  *Step-by-step 8–10 minute live presentation protocol for Windows PowerShell, with expected observations, examiner narration scripts, and 4-minute fast-track fallback.*
- **[Viva Defense Guide & Q&A Bank (docs/viva-defense-guide.md)](file:///c:/Users/KIIT0001/Downloads/project-bolt-sb1-jipnmqsa/project/docs/viva-defense-guide.md)**  
  *Complete mathematical formulations of BKT equations, parameter justifications, ranking formulas, and 40 defensive examiner questions and answers.*
- **[System Architecture & Limitations Reference (docs/architecture-and-limitations.md)](file:///c:/Users/KIIT0001/Downloads/project-bolt-sb1-jipnmqsa/project/docs/architecture-and-limitations.md)**  
  *Grounded Mermaid diagrams, end-to-end data flow journeys, student tenant-isolation invariants, and formal scientific boundaries.*
- **[Backend API Contracts (docs/api-contracts.md)](file:///c:/Users/KIIT0001/Downloads/project-bolt-sb1-jipnmqsa/project/docs/api-contracts.md)**  
  *REST endpoint interfaces, query schemas, and RFC 7807 problem details error specifications.*
- **[Domain Data Model (docs/data-model.md)](file:///c:/Users/KIIT0001/Downloads/project-bolt-sb1-jipnmqsa/project/docs/data-model.md)**  
  *Domain entity contracts, Pydantic v2 schemas, and SQLite database storage mappings.*

---

## 3. REPRODUCIBLE LOCAL STARTUP INSTRUCTIONS

Thought Trace operates **100% offline** with zero external cloud dependencies or paid services.

### Prerequisites
- Node.js $\ge 18.0.0$ and npm $\ge 9.0.0$
- Python $\ge 3.11.0$ (Tested on Python 3.13.4)

### Terminal 1: Start Backend (FastAPI + SQLite)
In Windows PowerShell from project root:
```powershell
$env:ENVIRONMENT="development"
$env:ALLOW_DEV_LOCAL_AUTH="true"
$env:USE_SQLITE_REPOSITORY="true"
$env:SQLITE_DB_PATH="thoughttrace_local.db"
python -m uvicorn backend.app.main:app --host 127.0.0.1 --port 8000
```

### Terminal 2: Start Frontend (React + Vite)
In a second Windows PowerShell terminal from project root:
```powershell
npm run dev
```

### Step 3: Access Workspace
Open browser to **`http://localhost:5173/login`** and click **`Sign In as Local Development Student`**.

---

## 4. VERIFICATION EVIDENCE & TEST STATUS

The active repository exhibits 100% verification coverage across all test suites:

```text
┌──────────────────────────────────────┬─────────────┬──────────┐
│ Test Suite / Static Analysis Tool   │ Test Count  │ Verdict  │
├──────────────────────────────────────┼─────────────┼──────────┤
│ Frontend Vitest Suite (`vitest`)     │ 223 passed  │ 100% PASS│
│ Backend Pytest Suite (`pytest`)      │ 307 passed  │ 100% PASS│
│ TypeScript Type Check (`tsc`)        │ 0 errors    │ 100% PASS│
│ ESLint Code Quality (`npm run lint`) │ 0 errors    │ 100% PASS│
│ Production Bundle (`npm run build`)  │ dist bundle │ 100% PASS│
│ Application Database (`*.db`)        │ 0 records   │ PRISTINE │
└──────────────────────────────────────┴─────────────┴──────────┘
```

---

## 5. ACADEMIC LIMITATIONS & ETHICAL DISCLOSURES

1. **Uncalibrated BKT Baseline:** Parameters ($P(L_0)=0.15, P(T)=0.10, P(G)=0.20, P(S)=0.10$) are literature-aligned provisional baselines, not empirically fitted via EM algorithm on production populations.
2. **Student-Reported Reflection:** Thought Trace does not execute or sandbox untrusted student code; outcomes are self-reported reflections to avoid severe container security vulnerabilities.
3. **No Empirical Placement Claims:** The platform claims diagnostic visibility, metacognitive calibration, and structured planning, not guaranteed placement probability.
4. **Curated Catalog Scope:** The curriculum includes 49 curated canonical DSA problems across 10 knowledge components.

---

## 6. LANDING PAGE & HERO FRAME INTEGRATION

The landing page is built with React, Vite, and Tailwind CSS. The future hero frame sequence belongs in `public/frames/` and should remain separate from the application bundle. The dedicated hero visual is intentionally prepared as an integration point for the frame sequence and scroll storytelling work that will be continued later in Google Antigravity.

