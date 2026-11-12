# Thought Trace — Backend Service Foundation
## FastAPI Modular Monolith, Local Token Authentication & SQLite Persistence

This directory houses the Python FastAPI backend service for the Thought Trace intelligent learning platform.

> **Architecture Status:** 100% self-contained, lightweight, testable backend foundation implemented with local student Bearer token verification, durable SQLite persistence, BKT Bayesian Knowledge Tracing, deterministic recommendation ranking, multi-week preparation planner, liveness/readiness probes, and RFC 7807 error formatting.
> **Persistence Engine:** SQLite 3 in WAL mode (`thoughttrace_local.db`) with partial unique indexes enforcing single-active-attempt and single-active-goal invariants.

---

## 1. Architecture Overview

The backend is organized as a clean modular monolith:

```text
backend/
├── app/
│   ├── __init__.py
│   ├── main.py                  # FastAPI application, CORS middleware & error handlers
│   ├── core/
│   │   ├── __init__.py
│   │   ├── config.py            # Validated environment configuration via pydantic-settings
│   │   ├── bkt.py               # Corbett & Anderson standard Bayesian Knowledge Tracing HMM
│   │   ├── recommendation.py    # Transparent 6-tier practice recommendation ranking engine
│   │   ├── planner.py           # Constraint-based multi-week roadmap preparation planner
│   │   └── rate_limit.py        # Token-bucket sliding window rate limiter
│   ├── api/
│   │   ├── __init__.py          # API router registry (v1 prefix: /api/v1)
│   │   ├── health.py            # Liveness (/health) and readiness (/ready) probe endpoints
│   │   ├── auth.py              # Identity claim verification (/auth/me)
│   │   ├── problems.py          # Curated problem catalog endpoints (/problems)
│   │   ├── attempts.py          # Student attempt lifecycle endpoints (/attempts)
│   │   ├── knowledge.py         # On-demand BKT knowledge state reconstruction (/knowledge/me)
│   │   ├── recommendations.py   # Ranked recommendations endpoint (/recommendations)
│   │   ├── goals.py             # Preparation goals & roadmap schedule (/goals)
│   │   └── companies.py         # Hiring company target profiles (/companies)
│   ├── data/
│   │   ├── problems.py          # 49 canonical seed problems
│   │   ├── skills.py            # 10 canonical algorithmic skill definitions
│   │   └── companies.py         # 8 curated company hiring profile definitions
│   ├── dependencies/
│   │   ├── __init__.py
│   │   ├── auth.py              # Reusable FastAPI dependency: verifies student Bearer token
│   │   └── repositories.py      # Dependency injection providers for SQLite & in-memory repos
│   ├── repositories/
│   │   ├── __init__.py
│   │   ├── base.py              # Abstract repository protocols
│   │   ├── problem_repository.py# Problem catalog repository
│   │   ├── sqlite_attempt_repository.py # SQLite attempt persistence with WAL mode
│   │   ├── sqlite_goal_repository.py    # SQLite preparation goal persistence
│   │   ├── in_memory_attempt_repository.py # In-memory attempt repository (for test isolation)
│   │   └── in_memory_goal_repository.py    # In-memory goal repository (for test isolation)
│   └── schemas/
│       ├── __init__.py
│       ├── health.py            # HealthStatus and ReadinessStatus response schemas
│       ├── auth.py              # UserClaims schema (uid, email, verified status)
│       ├── problem.py           # Problem catalog schemas
│       ├── attempt.py           # Student attempt & reflection schemas
│       ├── knowledge.py         # BKT mastery state schemas
│       ├── recommendation.py    # Recommendation item schemas
│       ├── goal.py              # Preparation goal & roadmap schemas
│       └── company.py           # Company benchmark schemas
├── tests/                       # Complete pytest suite (266 passing tests)
├── requirements.txt             # Pinned backend dependencies
├── .env.example                 # Environment configuration template
└── README.md                    # Backend setup and architectural documentation
```

---

## 2. Prerequisites & Environment Setup

- **Python:** 3.10, 3.11, 3.12, or 3.13
- **Virtual Environment:** Recommended (`venv` or `conda`)

```bash
# 1. Create and activate a virtual environment
python -m venv venv
# Windows:
.\venv\Scripts\Activate.ps1
# Unix/macOS:
source venv/bin/activate

# 2. Install dependencies
pip install -r backend/requirements.txt
```

---

## 3. Environment Configuration

Copy `backend/.env.example` to `backend/.env` (or root `.env`):

```bash
cp backend/.env.example backend/.env
```

| Variable | Type | Default | Description |
| :--- | :--- | :--- | :--- |
| `ENVIRONMENT` | string | `"development"` | Mode: `development`, `test`, or `production` |
| `PROJECT_NAME` | string | `"Thought Trace API"` | Application display name |
| `API_V1_STR` | string | `"/api/v1"` | URL prefix for versioned API endpoints |
| `HOST` | string | `"0.0.0.0"` | Bind host address |
| `PORT` | integer | `8000` | HTTP listening port |
| `CORS_ORIGINS` | list | `["http://localhost:5173", ...]` | Permitted CORS origins |
| `ALLOW_DEV_LOCAL_AUTH` | boolean | `true` | Allows designated local dev student credentials |
| `USE_IN_MEMORY_REPOSITORIES` | boolean | `false` | Switches to isolated in-memory storage (for tests) |
| `SQLITE_DB_PATH` | string | `None` | Path to SQLite file (defaults to `thoughttrace_local.db`) |

---

## 4. Local Authentication Strategy

Thought Trace uses a self-contained, deterministic token verification model:
- `dev-local-student-token-tt-2026`: Designated development student token mapping to `usr_student_dev_local`.
- `student:<uid>`: Structured local student token verifying tenant identity directly from token claims.
- Missing, empty, or unrecognized tokens are rejected with `401 Unauthorized`.
- Cross-student data isolation is strictly enforced across all repository operations.

---

## 5. Running the Backend Service

```bash
# Start FastAPI with live reload
python -m uvicorn backend.app.main:app --host 0.0.0.0 --port 8000 --reload
```

Interactive OpenAPI documentation is available at `http://localhost:8000/docs`.

---

## 6. Running Tests

```bash
# Execute the complete backend test suite
python -m pytest backend/tests
```
