# Backend Orchestration (FastAPI)

The **Backend Orchestration** service is the coordination layer of **InfraPilot**. It owns the diagnostic job lifecycle, the REST API, real-time job-status updates over WebSocket, JWT-based authentication and authorization, and the human-in-the-loop safety gate for remediation actions.

It does **not** run probes and it does **not** reason about evidence — it triggers the Diagnostics Engine, waits for the AI Reasoning Layer to write results back to PostgreSQL, and exposes everything to the frontend through a consistent API.

**Status:** implemented and tested end-to-end against a live PostgreSQL + Redis + diagnostics-engine + ai-reasoning stack, including every endpoint listed in Swagger (`/docs`). See [`docs/backend.md`](../docs/backend.md) for the full request flow and API reference.

## Role in the InfraPilot Architecture

```text
        React Frontend
              │
              │ REST + WebSocket
              ▼
   Backend Orchestration (FastAPI)   ◄── this service
              │
              │ triggers (subprocess)
              ▼
      Diagnostics Engine
              │
              │ publishes evidence
              ▼
        Redis Streams
              │
              ▼
   AI Reasoning (LangGraph)
              │
              │ writes results back
              ▼
          PostgreSQL
              ▲
              │ read/write
              └── Backend Orchestration
```

The backend sits at the center of the pipeline: it starts jobs, hands evidence collection off to the Diagnostics Engine, lets the AI Reasoning Layer do the reasoning independently, and then serves whatever ends up in PostgreSQL back to the frontend.

## Responsibilities

The backend **owns**:

* User authentication and authorization (JWT, bcrypt password hashing)
* Target management (registering hosts/IPs to diagnose)
* The `DiagnosisJob` lifecycle and its state transitions
* Triggering the Diagnostics Engine as a subprocess
* Real-time job-status push over WebSocket
* The human-in-the-loop approval gate for remediation actions
* Persisting evidence, hypotheses, and recommendations that the AI Reasoning Layer produces
* The REST API surface (`/docs`, `/redoc`) consumed by the frontend

The backend does **not** own:

* Running diagnostic probes (Diagnostics Engine)
* Reasoning over evidence or calculating confidence (AI Reasoning Layer)
* The React dashboard UI (Frontend)

## Job Lifecycle

```text
QUEUED ──► RUNNING ──► AWAITING_DIAGNOSIS ──► COMPLETED
                                          └──► FAILED
```

* `QUEUED` — job created, not yet started.
* `RUNNING` — the Diagnostics Engine is executing probes.
* `AWAITING_DIAGNOSIS` — evidence has been collected and published; waiting on the AI Reasoning Layer.
* `COMPLETED` — a diagnosis was written back successfully.
* `FAILED` — a system-level execution failure occurred (probe *failures* are normal evidence, not job failures — only pipeline execution errors move a job to `FAILED`).

The backend orchestrates these transitions but never decides the diagnosis itself; that decision belongs entirely to the AI Reasoning Layer.

## Modules

```text
src/
├── core/
│   ├── config.py        # env-driven settings
│   ├── database.py       # SQLAlchemy engine/session
│   └── security.py       # bcrypt password hashing + JWT
│
├── models/                # SQLAlchemy ORM models
├── schemas/                # Pydantic request/response models
│
├── services/
│   ├── auth_service.py
│   ├── job_service.py      # DiagnosisJob lifecycle
│   ├── approval_service.py # human-in-the-loop safety gate
│   └── probe_trigger.py    # invokes diagnostics-engine as a subprocess
│
├── api/
│   ├── auth.py
│   ├── targets.py
│   ├── diagnosis_jobs.py
│   ├── approvals.py
│   └── users.py
│
├── websocket/
│   └── job_status.py       # /ws/jobs/{job_id}
│
└── main.py
```

## Data Model

7 logical entities from the project's class diagram, persisted across 8 physical tables:

| Entity / Table         | Purpose                                                                 |
|--------------------------|--------------------------------------------------------------------------|
| `User`                    | Accounts and authentication                                              |
| `Target`                  | A hostname or IP registered for diagnosis                                |
| `DiagnosisJob`             | A single diagnostic run: status, root cause, aggregate confidence        |
| `Evidence`                 | Normalized probe results: type, observed result, status, latency, evidence confidence |
| `Hypothesis`               | A ranked candidate root cause, with its own confidence and explanation   |
| `HypothesisEvidence`        | Join table linking hypotheses to the evidence that supports them         |
| `JobRecommendation`         | Individual recommendation rows for a job (normalization table, not a distinct domain entity — see `docs/backend.md` §5.1) |
| `ApprovalDecision`           | Records of human approve/reject decisions on remediation actions         |

`JobRecommendation` exists purely so a job can have multiple recommendations as separate rows instead of one comma-separated field — that's why it's counted as a table but not as one of the 7 logical entities.

## API

Interactive API documentation is available once the service is running:

```text
http://localhost:8000/docs      # Swagger UI
http://localhost:8000/redoc     # ReDoc
```

Routers:

* **`auth`** — registration, login, logout, token issuance, current-user profile
* **`targets`** — create/list/manage diagnostic targets
* **`diagnosis_jobs`** — start jobs, fetch job status, fetch full diagnosis results (evidence, hypotheses, recommendations, timeline), list a specific user's jobs
* **`approvals`** — the human-in-the-loop gate for remediation actions
* **`users`** — update your own profile, and (admin-only) list all users and change a user's role

> Swagger's built-in **Authorize** button won't authenticate directly, because `/api/auth/login` takes a JSON body (to match the frontend's contract) rather than the OAuth2 form-encoded body that FastAPI's `OAuth2PasswordBearer` expects. Use **Try it out** on `/api/auth/login`, copy the returned token, and paste it into **Authorize** manually.

## Real-Time Updates

`/ws/jobs/{job_id}` pushes job-status changes to connected clients as a job moves through `QUEUED → RUNNING → AWAITING_DIAGNOSIS → COMPLETED/FAILED`, so the frontend dashboard updates live without polling.

## Human-in-the-Loop Approval Gate

Remediation actions are never executed automatically. `approval_service` records each proposed action as an `ApprovalDecision` and requires an explicit operator approve/reject decision through the `approvals` router before anything downstream can act on a recommendation. This keeps InfraPilot in an advisory role by default.

## Quickstart (local, without Docker)

```bash
cd backend-orchestration
pip install -r requirements.txt

# Postgres must be running and reachable at DATABASE_URL (see .env.example
# at the repo root). Tables are created automatically on startup.
export DATABASE_URL=postgresql+psycopg2://infrapilot:infrapilot@localhost:5432/infrapilot
export JWT_SECRET_KEY=dev-secret
export DIAGNOSTICS_ENGINE_DIR=../diagnostics-engine
export DIAGNOSTICS_ENGINE_PYTHON=python3   # or the diagnostics-engine venv's python

uvicorn src.main:app --reload
```

Then open `http://localhost:8000/docs` for interactive Swagger docs.

## Quickstart (Docker Compose)

From the repo root:

```bash
docker compose up --build
```

This starts Redis, Postgres, the backend, and the AI reasoning service together (the backend bundles the diagnostics engine dependencies into its image so the subprocess invocation still works inside the container — see `Dockerfile`). Local development may still run the AI reasoning consumer separately when needed, but the Compose stack already includes the service.

## Environment Variables

| Variable                     | Purpose                                                    |
|--------------------------------|--------------------------------------------------------------|
| `DATABASE_URL`                 | SQLAlchemy connection string for PostgreSQL                  |
| `JWT_SECRET_KEY`                | Signing key for issued JWTs — must never be committed         |
| `DIAGNOSTICS_ENGINE_DIR`         | Path to the diagnostics-engine project, for subprocess invocation |
| `DIAGNOSTICS_ENGINE_PYTHON`      | Python interpreter (or venv) used to run the diagnostics engine  |

See `.env.example` at the repo root for a full template.

## Known Simplifications (prototype-stage, documented deliberately)

* **`job_id` / `evidence_id` are UUIDs, not `Long`s**, deviating from the class diagram — see `src/models/diagnosis_job.py` for why.
* **Schema bootstrap via `Base.metadata.create_all()`**, not Alembic migrations — fine for a prototype, but would need real migrations before any production use. Because `create_all()` only creates missing tables and never alters existing ones, changing a model on a database that already has that table (e.g. adding new CHECK constraints) requires a manual `DROP TABLE`/recreate on that database first.
* **No auth on the WebSocket endpoint** — a production version should validate a JWT passed as a query param before accepting the connection.
* **Swagger's "Authorize" button won't authenticate out of the box** — see the note under [API](#api) above.

## Implementation Status

* [x] JWT authentication and authorization
* [x] Target management
* [x] DiagnosisJob lifecycle and state machine
* [x] Diagnostics Engine subprocess invocation
* [x] PostgreSQL persistence (all 8 tables)
* [x] REST API (`auth`, `targets`, `diagnosis_jobs`, `approvals`)
* [x] WebSocket real-time job-status updates
* [x] Human-in-the-loop approval gate
* [ ] Alembic migrations (currently `create_all()`)
* [ ] WebSocket authentication

## Responsibility Boundaries

The Backend Orchestration layer does **not** run probes, does **not** reason over evidence, and does **not** decide root causes or confidence — those belong to the **Diagnostics Engine** and **AI Reasoning Layer** respectively. It also does not implement the dashboard UI, which is owned by the **Frontend**.