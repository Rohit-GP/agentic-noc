# AI Reasoning Layer (LangGraph)

The **AI Reasoning Layer** is the diagnostic reasoning component of **InfraPilot**. It consumes structured infrastructure evidence from Redis Streams, processes the evidence through specialized LangGraph agents, validates and correlates their findings, and produces an explainable, evidence-backed diagnostic result.

The current reasoning pipeline is **deterministic and evidence-backed**. Cloud LLM integration is implemented as an optional enhancement layer that can synthesize and explain the final diagnosis without replacing the evidence-driven workflow.

The AI Reasoning Layer is responsible for **diagnostic analysis**, not job lifecycle management or database persistence.

## Architecture

```text
Backend Orchestration (FastAPI)
              │
              │ triggers
              ▼
      Diagnostics Engine
              │
              │ publishes evidence
              ▼
        Redis Streams
              │
              ▼
       Redis Consumer
              │
              │ collects evidence by job
              ▼
       LangGraph Workflow
              │
              ▼
        Supervisor Agent
              │
       ┌──────┼──────┐
       ▼      ▼      ▼
    Network  System  Application
     Agent    Agent     Agent
       │      │        │
       └──────┼────────┘
              ▼
       Evidence Agent
              │
              ▼
      Validated Findings
              │
              ▼
    Final Diagnosis Agent
              │
              ▼
      Structured Diagnosis
              │
              ▼
        Cloud LLM
   (optional enhancement)
              │
              ▼
   Explainable Diagnostic
          Report
```

The specialized agents analyze evidence from different infrastructure domains.

The **Supervisor Agent** coordinates the reasoning workflow and determines the specialist processing path.

The **Evidence Agent** validates specialist findings against the underlying evidence and keeps the diagnostic reasoning connected to its supporting observations.

The **Final Diagnosis Agent** combines the validated findings, ranks problematic conditions, determines the strongest current root-cause candidate, calculates diagnosis confidence, and generates evidence-backed recommendations.

The planned **Cloud LLM** will operate on the structured validated diagnosis rather than replacing the deterministic evidence-processing pipeline.

## Current Status

The Redis Streams communication and consumer workflow have been implemented and tested as part of the integrated diagnostic pipeline.

To run the AI Reasoning service:

```bash
cd ai-reasoning

pip install -r requirements.txt

python -m src.main
```

The Diagnostics Engine can then be executed separately:

```bash
cd ../diagnostics-engine

python -m src.main --target example.com --publish
```

The Redis consumer receives individual evidence events and groups them by `job_id`.

Example:

```text
[redis] evidence received job=<job-id> probe=cpu status=ok
[redis] evidence received job=<job-id> probe=disk status=ok
[redis] evidence received job=<job-id> probe=dns status=ok
[redis] evidence received job=<job-id> probe=http status=ok
...
```

The reasoning workflow is executed after the complete evidence set for the diagnostic job has been collected.

This allows the agents to reason over the complete diagnostic context rather than making a final diagnosis from a single probe result.

## Agents

### Supervisor Agent

The Supervisor Agent coordinates the LangGraph workflow.

Its responsibilities include:

* Receiving the collected diagnostic state.
* Determining which specialist agents are required.
* Routing evidence to the appropriate domain-specific agents.
* Coordinating the specialist reasoning stage.
* Passing the resulting findings to the validation stage.

The Supervisor does not independently determine the final root cause.

### Network Agent

Analyzes network-related evidence:

* DNS
* Ping
* TCP ports

Produces structured findings describing network reachability, connectivity, and related network conditions.

### System Agent

Analyzes system-resource evidence:

* CPU
* Memory
* Disk
* Process
* Service

Produces structured findings describing system health and resource conditions.

### Application Agent

Analyzes application and service evidence:

* HTTP
* SSL/TLS
* Application/service health

Produces structured findings describing application-layer health and service availability.

### Evidence Agent

Validates specialist findings against the underlying diagnostic evidence.

Its responsibilities include:

* Verifying that findings are supported by available evidence.
* Correlating related observations.
* Preserving the relationship between findings and their source probes.
* Rejecting or qualifying unsupported conclusions.

The Evidence Agent ensures that the subsequent diagnosis remains evidence-backed. This also prevents hallucinated findings from moving downstream to the Final Diagnosis Agent.

### Final Diagnosis Agent

The Final Diagnosis Agent consumes the validated specialist findings and produces the current deterministic diagnosis.

Its responsibilities include:

* Separating healthy findings from problematic findings.
* Ranking problematic findings by severity and evidence confidence.
* Selecting the strongest current root-cause candidate.
* Calculating diagnosis confidence (see [Confidence Calculation](#confidence-calculation) below).
* Generating evidence-backed recommendations.
* Producing a structured diagnosis for downstream consumption.

The Final Diagnosis Agent currently does **not** use an LLM. Its logic lives in `src/graph/nodes/final_diagnosis_agent.py`.

## Confidence Calculation

Diagnosis confidence is built in two layers: per-probe **evidence confidence**, and a **corroboration-based aggregate confidence** computed by the Final Diagnosis Agent.

### Evidence Confidence

Each probe result carries its own reliability score, assigned by the Diagnostics Engine based on the probe's result status:

| Result Status | Evidence Confidence |
|----------------|---------------------|
| OK             | 100%                |
| DEGRADED       | 80%                 |
| FAILED         | 60%                 |
| ERROR          | 30%                 |

High latency can further reduce a probe's evidence confidence below its base value.

### Aggregate Diagnosis Confidence

The final diagnosis confidence is **not** taken from a single probe — it is derived from all the evidence that corroborates the selected root cause, using:

$$
\text{aggregate confidence} = 1 - \prod_{i} (1 - c_i)
$$

Where `c_i` is the evidence confidence of each corroborating (non-`OK`) finding that supports the chosen root cause. Healthy (`OK`) findings are excluded and do not lower the score.

This means:

* Several independent probe failures pointing to the same root cause **increase** confidence, since each additional piece of corroborating evidence pushes the score closer to 1.
* Healthy probes never drag the score down.
* The score reflects how strongly the available evidence supports the selected diagnosis, not an average across every probe.

**Example** — a root cause corroborated by five failing/degraded probes:

```text
ping    = 0.60
port    = 0.30
service = 0.30
http    = 0.30
ssl     = 0.30

aggregate confidence = 1 - (0.40 × 0.70 × 0.70 × 0.70 × 0.70) ≈ 0.90
```

The diagnosis confidence in this case is approximately **90%**.

This corroboration model replaces an earlier severity-share formula and is more intuitive for operators: it measures how well-supported a conclusion is, rather than diluting confidence across every finding in the job.

## Cloud LLM Enhancement Layer

The Cloud LLM is the optional natural-language reasoning and explanation layer.

It consumes the structured validated findings produced by the deterministic reasoning pipeline rather than the complete raw diagnostic payload, and it only runs when an API key is configured. If the API key is absent or a call fails, the deterministic diagnosis remains the source of truth and the job still reaches a completed state.

Responsibilities include:

* Correlating findings across infrastructure domains.
* Comparing competing root-cause hypotheses.
* Explaining the likely root cause.
* Providing evidence-grounded explanations.
* Generating a human-readable diagnostic report.

The Cloud LLM is **not a specialist infrastructure agent** and is intentionally kept as a best-effort enhancement, not a required dependency of the deterministic diagnosis pipeline.

## Data Flow

```text
Diagnostic Evidence
        │
        ▼
  Redis Streams
        │
        ▼
  Redis Consumer
        │
        │ collect evidence by job
        ▼
  LangGraph Workflow
        │
        ▼
  Supervisor Agent
        │
   ┌────┼────┐
   ▼    ▼    ▼
Network System Application
 Agent  Agent   Agent
   │    │    │
   └────┼────┘
        ▼
 Evidence Agent
        │
        ▼
Validated Findings
        │
        ▼
Final Diagnosis Agent
        │
        ▼
Structured Diagnosis
        │
        ▼
    Cloud LLM
 (optional enhancement)
        │
        ▼
Explainable Diagnostic
       Report
```

The reasoning layer maintains traceability between diagnostic conclusions and the evidence that produced them.

This supports transparent and evidence-driven diagnosis.

## LLM Input

The Cloud LLM input is a compact representation of the validated findings rather than the complete raw diagnostic payload, and the validation layer still enforces grounding before any result is accepted.

Example:

```json
{
  "job_id": "4dcfc8cc-299d-4d7e-ad15-e53e97b6bb94",
  "target": "x.com",
  "required_agents": [
    "application",
    "network",
    "system"
  ],
  "findings": [
    {
      "agent": "network",
      "probe": "dns",
      "severity": "low",
      "finding": "DNS resolution completed successfully."
    },
    {
      "agent": "network",
      "probe": "ping",
      "severity": "low",
      "finding": "Host is reachable using ICMP ping."
    },
    {
      "agent": "system",
      "probe": "cpu",
      "severity": "low",
      "finding": "CPU utilization is 24.0%."
    },
    {
      "agent": "system",
      "probe": "memory",
      "severity": "medium",
      "finding": "Memory utilization is elevated at 81.5%."
    },
    {
      "agent": "application",
      "probe": "http",
      "severity": "low",
      "finding": "Application returned HTTP 200."
    }
  ]
}
```

This keeps the future LLM input focused on validated observations while preserving the source agent and probe responsible for each finding.

Raw diagnostic evidence remains available through the diagnostic pipeline for traceability and evidence inspection.

## Current Diagnosis Output

The deterministic Final Diagnosis Agent currently produces a structured result such as:

```json
{
  "root_cause": "Memory utilization is elevated at 81.5%.",
  "confidence": 0.36,
  "recommendations": [
    "Continue monitoring the target and collect additional evidence if the problem persists."
  ]
}
```

This example reflects a job with a single corroborating finding, so the aggregate confidence reduces to that finding's own evidence confidence after any latency adjustment. When multiple findings corroborate the same root cause, the aggregate confidence rises according to the corroboration formula described in [Confidence Calculation](#confidence-calculation) — see the five-probe example above, which reaches ~90%.

The `recommendations` generated by the reasoning layer can subsequently be handled by the Backend Orchestration layer and persisted as individual job recommendations.

A single diagnosis job can therefore have multiple recommendations.

For example:

```text
DiagnosisJob
     │
     ├── JobRecommendation
     │      "Continue monitoring memory usage"
     │
     ├── JobRecommendation
     │      "Review memory-intensive processes"
     │
     └── JobRecommendation
            "Increase available memory if required"
```

The backend stores these as separate `JobRecommendation` records rather than as one comma-separated field.

## Responsibility Boundaries

The AI Reasoning Layer is responsible for:

* Consuming diagnostic evidence from Redis Streams.
* Coordinating LangGraph agents.
* Analyzing infrastructure evidence.
* Validating specialist findings.
* Producing ranked root-cause hypotheses/findings.
* Calculating diagnostic confidence.
* Generating evidence-backed recommendations.

The AI Reasoning Layer does **not** own:

* User authentication.
* Diagnosis-job lifecycle management.
* REST API management.
* WebSocket job-status updates.
* PostgreSQL persistence.
* Human approval/remediation safety decisions.
* Frontend/dashboard functionality.

These responsibilities belong to the **Backend Orchestration** and **Frontend** components.

## Implementation Status

* [x] Redis Streams communication
* [x] Redis consumer
* [x] Evidence collection by diagnostic job
* [x] LangGraph workflow
* [x] Supervisor Agent
* [x] Network Agent
* [x] System Agent
* [x] Application Agent
* [x] Evidence Agent
* [x] Final Diagnosis Agent
* [x] Deterministic diagnosis
* [x] Corroboration-based aggregate confidence
* [x] Evidence-backed recommendations
* [x] Cloud LLM integration
* [x] LLM-based cross-domain reasoning
* [x] LLM-generated explainable diagnostic report

> PostgreSQL persistence, REST APIs, WebSocket updates, authentication, remediation approval, and React dashboard integration are outside the responsibility of this component and are implemented by the corresponding system layers.

## Project Structure

```text
ai-reasoning/
│
├── src/
│   ├── graph/
│   │   ├── workflow.py
│   │   ├── state.py
│   │   └── nodes/
│   │       ├── network_agent.py
│   │       ├── system_agent.py
│   │       ├── application_agent.py
│   │       ├── evidence_agent.py
│   │       ├── supervisor_agent.py
│   │       └── final_diagnosis_agent.py
│   │
│   ├── llm/
│   │   └── client.py
│   │
│   ├── consumers/
│   │   └── redis_consumer.py
│   │
│   └── main.py
│
├── tests/
├── consumer_demo.py
├── requirements.txt
├── Dockerfile
└── README.md
```

## Configuration

LLM/API credentials must be provided through environment variables and must never be committed to the repository.

The AI Reasoning Layer is developed incrementally so that Redis communication, evidence collection, specialized reasoning, validation, deterministic diagnosis, future LLM integration, and diagnostic reporting can be developed and validated independently.