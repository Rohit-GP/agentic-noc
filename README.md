# InfraPilot

> **An Agentic NOC for Explainable Network and System Diagnosis**

InfraPilot is a lightweight implementation of an **Agentic Network Operations Center (NOC)** that automates infrastructure diagnosis using structured evidence and multi-agent AI reasoning.

Instead of exposing raw diagnostic probe results, InfraPilot collects infrastructure evidence, analyzes it through specialized **LangGraph agents**, correlates the findings, and produces **explainable root-cause hypotheses, confidence scores, and remediation recommendations**.

The system is designed as an **evidence-driven and traceable diagnostic pipeline**. AI agents reason over collected evidence rather than directly executing infrastructure diagnostics.

---

## 1. Overview

Traditional infrastructure monitoring systems often provide metrics, logs, alerts, and probe results but leave the final diagnosis to an operator.

InfraPilot introduces an AI reasoning layer between infrastructure evidence and the operator.

```text
Infrastructure
     │
     ▼
Diagnostic Probes
     │
     ▼
Structured Evidence
     │
     ▼
Redis Streams
     │
     ▼
LangGraph Reasoning Layer
     │
     ├── Network Analysis
     ├── System Analysis
     ├── Application Analysis
     ├── Evidence Correlation
     └── Supervisor
     │
     ▼
Diagnostic Result
     │
     ▼
FastAPI Backend
     │
     ▼
React Dashboard
```

The architecture separates **evidence collection**, **AI reasoning**, **API orchestration**, and **presentation**, allowing each component to evolve independently.

---

## 2. Architecture

```text

                         ┌──────────────────────┐
                         │      React UI        │
                         │   Diagnostic Portal  │
                         └──────────┬───────────┘
                                    │
                                    │ HTTP / WebSocket
                                    ▼
                         ┌──────────────────────┐
                         │      FastAPI         │
                         │  Backend / API Layer │
                         └──────────┬───────────┘
                                    │
                                    │
                                    ▼
                         ┌──────────────────────┐
                         │ Python Diagnostics   │
                         │       Engine         │
                         └──────────┬───────────┘
                                    │
                                    │ Structured Evidence
                                    ▼
                         ┌──────────────────────┐
                         │    Redis Streams     │
                         │   Event Transport    │
                         └──────────┬───────────┘
                                    │
                                    │ Evidence Events
                                    ▼
                         ┌──────────────────────┐
                         │ LangGraph Reasoning  │
                         │       Layer          │
                         ├──────────────────────┤
                         │ Network Agent        │
                         │ System Agent         │
                         │ Application Agent    │
                         │ Evidence Agent       │
                         │ Supervisor Agent     │
                         └──────────┬───────────┘
                                    │
                                    │ Diagnostic Result
                                    ▼
                         ┌──────────────────────┐
                         │     PostgreSQL       │
                         │ Persistence / Audit  │
                         └──────────────────────┘
```

### Component Responsibilities

| Component              | Responsibility                                                                               |
| ---------------------- | -------------------------------------------------------------------------------------------- |
| **React**              | Provides the operator dashboard and visualization                                            |
| **FastAPI**            | Handles API requests, orchestration, authentication, job lifecycle, WebSocket updates, and the human-in-the-loop approval gate |
| **Diagnostics Engine** | Executes infrastructure probes and generates structured evidence                             |
| **Redis Streams**      | Provides asynchronous event-based communication between diagnostics and reasoning services   |
| **LangGraph**          | Orchestrates specialized reasoning agents                                                    |
| **PostgreSQL**         | Stores users, diagnostic results, hypotheses, recommendations, and persistent history        |
| **WebSocket**          | Enables real-time diagnostic/result updates                                                  |
| **Docker**             | Provides reproducible local development and service deployment                               |

---

## 3. Diagnostic Workflow

A typical diagnosis follows this pipeline:

```text
User
 │
 │ Start Diagnosis
 ▼
FastAPI
 │
 ▼
Diagnostics Engine
 │
 ├── Network Probes
 ├── Application Probes
 ├── System Probes
 └── Observability Probes
 │
 ▼
Structured Evidence
 │
 ▼
Redis Stream
 │
 ▼
Redis Consumer
 │
 ▼
LangGraph Workflow
 │
 ├── Network Agent
 ├── System Agent
 ├── Application Agent
 ├── Evidence Agent
 └── Supervisor Agent
 │
 ▼
Correlated Diagnostic Findings
 │
 ▼
Ranked Root-Cause Hypotheses
 │
 ▼
Confidence Assessment
 │
 ▼
Recommendations
 │
 ▼
PostgreSQL
 │
 ▼
FastAPI
 │
 ▼
React Dashboard
```

The important design principle is:

> **Diagnostics collect evidence; AI agents reason over evidence.**

The AI reasoning layer does not directly perform network or system probes. This separation makes the diagnostic process more **controlled, testable, reproducible, and explainable**.

---

## 4. Evidence-Driven AI Reasoning

InfraPilot uses a standardized evidence model so that different diagnostic probes can communicate with the reasoning layer in a consistent format.

A diagnostic observation can contain information such as:

```text
Evidence
├── source
├── category
├── target
├── metric
├── observed value
├── expected value
├── status
├── severity
├── timestamp
└── metadata
```

For example:

```text
Source: Network Probe
Category: Connectivity
Target: api.example.com
Metric: TCP Connection
Observed: Connection Timeout
Expected: Successful Connection
Status: Failure
Severity: High
```

This structured evidence is published to Redis Streams and consumed by the AI reasoning service.

---

## 5. LangGraph AI Reasoning Layer

The reasoning layer uses **LangGraph** to coordinate specialized agents.

```text
                  ┌─────────────────┐
                  │ Evidence Input  │
                  └────────┬────────┘
                           │
                           ▼
                ┌─────────────────────┐
                │   Supervisor Agent  │
                └─────────┬───────────┘
                          │
             ┌────────────┼────────────┐
             ▼            ▼            ▼
       ┌──────────┐ ┌──────────┐ ┌──────────────┐
       │ Network  │ │  System  │ │ Application  │
       │  Agent   │ │  Agent   │ │    Agent     │
       └─────┬────┘ └─────┬────┘ └──────┬───────┘
             │            │             │
             └────────────┼─────────────┘
                          ▼
                ┌─────────────────────┐
                │  Evidence Agent     │
                │ Correlation/Validate│
                └─────────┬───────────┘
                          │
                          ▼
                ┌─────────────────────┐
                │ Supervisor / Final   │
                │ Diagnostic Result    │
                └─────────────────────┘
```

### Specialized Agents

#### Network Agent

Analyzes evidence related to:

* Ping
* DNS resolution
* TCP connectivity
* Network latency
* Connection failures

#### System Agent

Analyzes:

* CPU utilization
* Memory utilization
* Disk utilization
* Resource saturation

#### Application Agent

Analyzes:

* HTTP health checks
* Application availability
* Response failures
* SSL/TLS certificate issues

#### Evidence Agent

Correlates observations from multiple diagnostic domains and validates whether the available evidence supports a hypothesis. It rejects or qualifies findings that aren't backed by an actual evidence record, which keeps hallucinated conclusions from moving downstream.

#### Supervisor Agent

Coordinates the reasoning workflow and produces the final diagnostic result containing ranked hypotheses and confidence information.

---

## 6. Current AI Reasoning Model

The current reasoning pipeline is designed to be **deterministic and evidence-backed**.

The system focuses on:

1. Receiving structured evidence.
2. Routing evidence to specialized agents.
3. Analyzing domain-specific observations.
4. Correlating findings across agents.
5. Generating diagnostic hypotheses.
6. Assigning evidence-based confidence.
7. Producing an explainable final result.

Cloud LLM integration is an optional enhancement layer that can refine the final diagnosis without replacing the deterministic evidence pipeline. When no API key is configured, the system gracefully falls back to the standard evidence-backed reasoning path.

### Confidence Model

Confidence is calculated in two layers:

* **Evidence confidence** — assigned per probe by the Diagnostics Engine, based on result status (`OK` = 100%, `DEGRADED` = 80%, `FAILED` = 60%, `ERROR` = 30%), further reduced by high latency.
* **Aggregate diagnosis confidence** — computed by the Final Diagnosis Agent from all evidence corroborating the selected root cause:

$$
\text{aggregate confidence} = 1 - \prod_{i} (1 - c_i)
$$

Only non-`OK` (corroborating) findings are included; healthy findings never lower the score. This means several independent probe failures pointing to the same root cause raise confidence rather than diluting it. See `ai-reasoning/README.md` for the full explanation and a worked example.

---

## 7. Diagnostic Coverage

### Network

* Ping / ICMP reachability
* DNS resolution
* TCP port connectivity

### Application

* HTTP health checks
* HTTP response validation
* SSL/TLS certificate validation

### System

* CPU utilization
* Memory utilization
* Disk utilization

### Observability

* Service health
* Log monitoring

The diagnostic engine is designed to be modular, allowing additional probes to be added without modifying the AI reasoning architecture.

---

## 8. Features

### Diagnostic Engine

* Modular Python-based diagnostic probes
* Asynchronous execution using `asyncio`
* Network, application, system, and observability diagnostics
* Standardized evidence generation with per-probe confidence scoring

### Event-Driven Architecture

* Redis Streams for asynchronous evidence transport
* Decoupled diagnostics and reasoning services
* Consumer-based processing model

### AI Reasoning

* LangGraph-based multi-agent workflow
* Specialized domain agents
* Evidence correlation and validation
* Ranked diagnostic hypotheses
* Corroboration-based, evidence-backed confidence scoring
* Explainable diagnostic results

### Backend

* FastAPI REST API
* JWT authentication and authorization
* Diagnostic job lifecycle management
* Diagnostic orchestration (triggers the Diagnostics Engine)
* PostgreSQL persistence
* WebSocket support for real-time job-status updates
* Human-in-the-loop approval gate for remediation actions

### Frontend

* React-based operator dashboard
* Diagnostic execution interface
* Live job status via WebSocket
* Evidence visualization
* Root-cause hypothesis presentation
* Confidence and recommendation display

### Development

* Dockerized infrastructure
* Modular service architecture
* Unit and integration testing

---

## 9. Technology Stack

| Layer                   | Technology        |
| ----------------------- | ----------------- |
| Frontend                | React (Vite)       |
| Backend / API           | FastAPI           |
| Diagnostics Engine      | Python, `asyncio` |
| AI Reasoning            | LangGraph         |
| Messaging               | Redis Streams     |
| Database                | PostgreSQL        |
| Real-Time Communication | WebSocket         |
| Containerization        | Docker            |
| API Documentation       | OpenAPI / Swagger |

---

## 10. Repository Structure

```text
InfraPilot/
│
├── ai-reasoning/
│   ├── src/
│   │   ├── graph/
│   │   │   ├── workflow.py
│   │   │   ├── state.py
│   │   │   └── nodes/
│   │   │       ├── network_agent.py
│   │   │       ├── system_agent.py
│   │   │       ├── application_agent.py
│   │   │       ├── evidence_agent.py
│   │   │       ├── supervisor_agent.py
│   │   │       └── final_diagnosis_agent.py
│   │   │
│   │   ├── core/
│   │   │   └── config.py
│   │   │
│   │   ├── llm/
│   │   │   └── client.py
│   │   │
│   │   ├── persistence/
│   │   │   ├── db.py
│   │   │   └── repository.py
│   │   │
│   │   ├── consumers/
│   │   │   └── redis_consumer.py
│   │   │
│   │   └── main.py
│   │
│   ├── tests/
│   ├── consumer_demo.py
│   ├── requirements.txt
│   ├── Dockerfile
│   └── README.md
│
├── backend-orchestration/
│   ├── src/
│   │   ├── api/
│   │   ├── core/
│   │   ├── models/
│   │   ├── schemas/
│   │   ├── services/
│   │   ├── websocket/
│   │   ├── __init__.py
│   │   └── main.py
│   │
│   ├── .env
│   ├── diagnostics-engine-requirements.txt
│   ├── Dockerfile
│   ├── requirements.txt
│   └── README.md
│
├── diagnostics-engine/
│   ├── src/
│   │   ├── probes/
│   │   │   ├── network/
│   │   │   ├── application/
│   │   │   ├── system/
│   │   │   └── observability/
│   │   └── core/
│   │
│   ├── tests/
│   ├── Dockerfile
│   ├── requirements.txt
│   └── README.md
│
├── frontend/
│   ├── src/
│   │   ├── components/
│   │   ├── pages/
│   │   ├── services/
│   │   └── App.jsx
│   └── ...
│
├── docs/
│   ├── er.png
│   ├── class diagram.png
│   ├── backend.md
│   ├── workflow.pdf
│   ├── architecture.pdf
│   └── activity diagram.pdf
│
├── docker-compose.yml
├── .env.example
├── .gitignore
└── README.md
```

---

## 11. Development Status

| Component                      | Status             |
| ------------------------------ | -----------------  |
| Repository structure           | ✅ Completed       |
| Diagnostics Engine             | ✅ Implemented     |
| Structured Evidence Model      | ✅ Implemented     |
| Redis Streams Integration      | ✅ Implemented     |
| LangGraph Multi-Agent Workflow | ✅ Implemented     |
| Evidence Correlation           | ✅ Implemented     |
| Corroboration-Based Confidence | ✅ Implemented     |
| FastAPI Backend                | ✅ Implemented     |
| PostgreSQL Persistence         | ✅ Implemented     |
| WebSocket Real-Time Updates    | ✅ Implemented     |
| Human-in-the-Loop Remediation  | ✅ Implemented (approval gate) |
| React Dashboard                | ✅ Implemented  |
| Cloud LLM Integration          | ✅ Implemented  |

See each component's README for its own detailed implementation checklist.

---

## 12. Quick Start

### Prerequisites

Make sure the following are installed:

* Python 3.10+
* Node.js
* Docker
* Docker Compose
* PostgreSQL
* Redis

---

### 12.1 Start Redis and Postgres

```bash
docker compose up -d redis postgres
```

---

### 12.2 Setup the Diagnostics Engine

```bash
cd diagnostics-engine

python3 -m venv venv
```

### Linux / macOS

```bash
source venv/bin/activate
```

### Windows

```bash
venv\Scripts\activate
```

Install dependencies:

```bash
pip install -r requirements.txt
```

---

### 12.3 Start the Backend Orchestration API

```bash
cd ../backend-orchestration
pip install -r requirements.txt

export DATABASE_URL=postgresql+psycopg2://infrapilot:infrapilot@localhost:5432/infrapilot
export JWT_SECRET_KEY=dev-secret
export DIAGNOSTICS_ENGINE_DIR=../diagnostics-engine
export DIAGNOSTICS_ENGINE_PYTHON=python3

uvicorn src.main:app --reload
```

API docs: `http://localhost:8000/docs`

---

### 12.4 Start the AI Reasoning Consumer

```bash
cd ../ai-reasoning

pip install -r requirements.txt

python consumer_demo.py
```

The consumer reads structured diagnostic evidence from Redis Streams and passes it to the LangGraph reasoning workflow.

---

### 12.5 Start the Frontend

```bash
cd ../frontend
npm install
npm run dev
```

---

### 12.6 Run Tests

```bash
cd ../diagnostics-engine
pytest tests/ -v

cd ../backend-orchestration
pytest tests/ -v
```

---

### 12.7 Or, run everything with Docker Compose

```bash
docker compose up --build
```

This starts Redis, PostgreSQL, the backend, and the AI reasoning service together. Local development can still run the consumer separately when needed, but the Compose stack already includes the service and its dependencies.

---

## 13. API

The backend exposes REST APIs for authentication, target management, diagnosis job execution, diagnostic result retrieval, and remediation approvals.

Interactive API documentation is available through FastAPI:

```text
http://localhost:8000/docs
```

and:

```text
http://localhost:8000/redoc
```

The API layer is responsible for communicating with the diagnostic and reasoning services while keeping the frontend independent from internal service implementations. See `backend-orchestration/README.md` for router details, the job lifecycle, and a note on how to authenticate through Swagger.

---

## 14. Database

PostgreSQL is used for persistent application and diagnostic data.

The database is responsible for maintaining information such as:

* Users
* Targets
* Diagnostic jobs
* Evidence
* Diagnostic hypotheses (and the hypothesis–evidence links that support them)
* Job recommendations
* Approval decisions
* Historical diagnostic information

Redis is used for **transient event communication**, while PostgreSQL is used for **persistent application data and audit/history**.

This separation prevents the messaging layer from becoming the primary persistence mechanism.

---

## 15. Explainability

A core objective of InfraPilot is to avoid producing unexplained AI conclusions.

A diagnostic result should establish a relationship between:

```text
Evidence
   │
   ▼
Observation
   │
   ▼
Agent Finding
   │
   ▼
Hypothesis
   │
   ▼
Confidence
   │
   ▼
Recommendation
```

For example:

```text
Evidence:
TCP connection to port 443 failed

        +
        
Evidence:
DNS resolution succeeded

        +
        
Evidence:
Host responded to ICMP

        ↓

Hypothesis:
Application service may be unavailable
or HTTPS service may be unreachable

        ↓

Confidence:
High — multiple independent probes corroborate
the same root cause

        ↓

Recommendation:
Verify HTTPS service availability and
inspect the service listening on port 443.
```

This allows an operator to understand **why** a diagnosis was produced rather than receiving only a final label.

---

## 16. AI Capabilities

InfraPilot extends the reasoning layer with:

* Optional Cloud LLM enhancement for natural-language synthesis and explanation
* Advanced root-cause analysis
* Multiple competing diagnostic hypotheses
* Improved confidence calibration
* Explainable evidence graphs
* Operator learning mode
* Interactive diagnostic assistance
* Context-aware remediation recommendations
* Automated remediation with explicit operator authorization (building on the existing approval gate)

---

## 17. Future Enhancements

### Diagnostic Expansion

* Additional network protocols
* Container diagnostics
* Database health checks
* Cloud infrastructure diagnostics
* Kubernetes diagnostics
* Distributed service diagnostics

### AI Reasoning

* Additional specialized agents
* Evidence graph generation
* Historical incident correlation
* Retrieval-augmented diagnosis
* LLM-assisted reasoning
* Continuous evaluation of diagnostic accuracy
* Semantic (non-probe-name) root-cause grouping

### Platform

* Real-time infrastructure topology visualization
* Persistent incident history
* Audit trails
* Role-based operator access
* Scalable distributed workers
* Advanced WebSocket event streaming
* Alembic-based schema migrations (replacing `create_all()`)
* WebSocket authentication

### Evaluation

The system can be evaluated using:

* Diagnostic accuracy
* Root-cause identification accuracy
* Confidence calibration
* End-to-end latency
* Evidence processing throughput
* Agent execution latency
* System scalability

---

## 18. Project Scope

InfraPilot is **not intended to replace enterprise Network Operations Centers (NOCs)**.

It is a lightweight, reproducible prototype for studying:

* Automated infrastructure diagnostics
* Structured evidence collection
* Event-driven diagnostic architectures
* Multi-agent AI reasoning
* Explainable root-cause analysis
* Evidence-backed confidence assessment
* AI-assisted operator workflows
* Human-in-the-loop decision making

The primary objective is to demonstrate how **structured infrastructure evidence can be transformed into explainable diagnostic intelligence through an agentic reasoning architecture**.

---

## 19. Design Principles

InfraPilot follows several core principles:

### Evidence First

AI reasoning should be grounded in collected infrastructure evidence.

### Separation of Concerns

Diagnostics, messaging, reasoning, persistence, and presentation are independent components.

### Explainability

Every diagnostic hypothesis should be traceable to supporting evidence.

### Modularity

New probes and reasoning agents should be addable without redesigning the entire system.

### Human Oversight

Potentially sensitive remediation actions should require explicit operator approval.

### Reproducibility

The diagnostic pipeline should produce deterministic and testable results wherever possible.

---

## 20. Documentation

Detailed implementation information is available in the individual module documentation:

```text
docs/
├── er.png
├── class diagram.png
├── backend.md
├── workflow.pdf
├── architecture.pdf
└── activity diagram.pdf
```

Module-specific documentation is also available in:

```text
ai-reasoning/README.md
backend-orchestration/README.md
diagnostics-engine/README.md
frontend/README.md
```

---

## License

This project is developed as an academic and research-oriented prototype for studying AI-assisted infrastructure diagnosis.