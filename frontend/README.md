# InfraPilot — Frontend

The **Frontend** is the operator-facing dashboard for **InfraPilot**, an agentic NOC (Network Operations Center) system for explainable infrastructure diagnosis. It is built with **React + Vite** and gives users a way to trigger diagnoses, watch them run in real time, and review the resulting root cause, evidence, hypotheses, and recommendations.

The frontend is a presentation layer only. It does not run probes, reason about evidence, or store data — it talks to the **Backend Orchestration (FastAPI)** service over REST and WebSockets.

## Role in the InfraPilot Architecture

```text
      React Frontend
            │
            │ REST API calls + WebSocket updates
            ▼
 Backend Orchestration (FastAPI)
            │
            ▼
   Diagnostics Engine → Redis Streams → AI Reasoning (LangGraph)
            │
            ▼
        PostgreSQL
```

The frontend's job is to:

* let a user log in and register a target (hostname or IP)
* let a user start a diagnosis job
* show job status live as it moves through the pipeline
* display the final diagnosis: root cause, confidence, evidence, hypotheses, timeline, recommendations
* let admins approve or reject remediation actions

## Features

* **Diagnosis dashboard** — create a new diagnosis job against a target and watch it progress
* **Live status updates** — job status (`QUEUED → RUNNING → AWAITING_DIAGNOSIS → COMPLETED / FAILED`) updates in real time over WebSockets, no manual refresh needed
* **Root cause & confidence display** — shows the selected root cause and the aggregate diagnosis confidence as a percentage
* **Evidence table** — lists every probe result (ping, DNS, HTTP, SSL, CPU, memory, disk, service) with status, latency, and evidence confidence
* **Hypotheses view** — ranked list of candidate root causes with supporting evidence links
* **Recommendations panel** — evidence-backed next steps for the operator
* **Job history** — browse and revisit past diagnosis jobs
* **Diagnosis timeline** — visualizes how a job progressed through the pipeline stages

## Project Structure

```text
src/
├── App.jsx                 # routing and page selection
├── DiagnosisPage.jsx       # main diagnosis dashboard
├── HistoryPage.jsx         # job history
├── AgentExecution.jsx      # probe execution summary
├── NextSteps.jsx           # recommendations
├── DiagnosisTimeline.jsx   # job progress timeline
├── api.js                  # backend API calls
├── normalize.js            # maps backend data into UI-friendly format
└── ...
```

`normalize.js` is the boundary between backend data shapes and the UI: it converts fields such as raw `aggregate_confidence` (0–1) into a display percentage, and reshapes evidence/hypotheses payloads into what the components expect.

## Getting Started

### Prerequisites

* Node.js 18+
* The Backend Orchestration service running and reachable (see the backend README for setup)

### Install

```bash
npm install
```

### Configure the API endpoint

Create a `.env` file in the project root:

```bash
VITE_API_BASE_URL=http://localhost:8000
VITE_WS_BASE_URL=ws://localhost:8000
```

Adjust these to match wherever the FastAPI backend is running.

### Run in development

```bash
npm run dev
```

This starts the Vite dev server with hot module reloading.

### Build for production

```bash
npm run build
```

### Preview the production build

```bash
npm run preview
```

## Available Scripts

| Command           | Description                              |
|--------------------|-------------------------------------------|
| `npm run dev`       | Start the Vite dev server with HMR        |
| `npm run build`      | Produce an optimized production build     |
| `npm run preview`    | Serve the production build locally        |
| `npm run lint`       | Run Oxlint against the project            |

## Real-Time Behavior

The dashboard uses WebSockets to stay in sync with job progress:

1. The backend creates a diagnosis job and status moves to `RUNNING`.
2. As the diagnostics engine and AI reasoning layer complete their work, the backend pushes status changes to connected clients.
3. The frontend refreshes the diagnosis page automatically — no polling required.

## Responsibility Boundaries

The frontend **is** responsible for:

* creating diagnosis jobs
* displaying evidence, hypotheses, confidence, and recommendations
* showing live job status
* letting admins approve/reject remediation actions

The frontend **is not** responsible for:

* running probes
* reasoning over evidence or calculating confidence
* persisting data
* user authentication logic (it consumes the backend's auth API, it doesn't implement it)

Those responsibilities belong to the **Diagnostics Engine**, **AI Reasoning Layer**, and **Backend Orchestration** components.

## Tooling Notes

This project was scaffolded with Vite's React template and uses [Oxc](https://oxc.rs)-based tooling (`@vitejs/plugin-react`) for fast dev/build performance and linting via Oxlint. The React Compiler is not enabled by default; see the [React Compiler docs](https://react.dev/learn/react-compiler/installation) if you want to add it. For a production build with stricter type-aware linting, consider migrating to the [TypeScript + Vite template](https://github.com/vitejs/vite/tree/main/packages/create-vite/template-react-ts).