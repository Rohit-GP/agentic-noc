# Diagnostics Engine — Python Probing Engine

The **Diagnostics Engine** is the infrastructure evidence-collection component of **InfraPilot**. It runs diagnostic probes against a target and produces normalized `Evidence` results that can be consumed by the backend orchestration layer and AI reasoning layer.

The engine is **standalone by default** and does not require PostgreSQL, FastAPI, or LangGraph to execute probes locally. Redis publishing is optional and is used when the engine is integrated into the complete diagnostic pipeline.

```text
Diagnostics Engine
│
├── Network Layer
│   ├── DNS Probe
│   ├── Ping Probe
│   └── Port Probe
│
├── Application Layer
│   ├── HTTP Health Probe
│   └── SSL Probe
│
└── System Layer
    ├── CPU Probe
    ├── Memory Probe
    └── Disk Probe
```

## Role in the InfraPilot Architecture

In the complete system, the diagnostic flow is:

```text
Frontend
   │
   ▼
Backend Orchestration (FastAPI)
   │
   │ triggers diagnostics
   ▼
Diagnostics Engine
   │
   │ collects probe results
   ▼
Normalized Evidence
   │
   ▼
Redis Streams
   │
   ▼
AI Reasoning (LangGraph)
   │
   ▼
Diagnostic hypotheses
```

The backend can invoke the Diagnostics Engine as a subprocess. The engine itself remains independent of the backend and AI reasoning implementation.

## Evidence Output

Each probe produces a normalized evidence result containing information such as:

* `evidence_id`
* `probe_type`
* `observed_result`
* `result_status`
* `latency_ms`
* `evidence_confidence`
* `timestamp`

The normalized evidence format allows different probes to produce results that can be processed consistently by the downstream diagnostic and AI reasoning components.

### Evidence Confidence Scoring

`evidence_confidence` is assigned per probe result by `src/core/confidence.py`, based on the probe's `result_status`:

| Result Status | Base Evidence Confidence |
|----------------|---------------------------|
| OK             | 100%                      |
| DEGRADED       | 80%                       |
| FAILED         | 60%                       |
| ERROR          | 30%                       |

High probe latency can further reduce the base score. This gives every individual probe result a reliability score before it is ever passed downstream — the AI Reasoning Layer later combines these per-probe scores into an aggregate diagnosis confidence for a selected root cause.

## Setup

```bash
cd diagnostics-engine

python3 -m venv venv

# Linux/macOS
source venv/bin/activate

# Windows
# venv\Scripts\activate

pip install -r requirements.txt
```

## Usage

### Basic Run

Runs the default probes against the target:

```bash
python -m src.main --target example.com
```

### Custom Ports

```bash
python -m src.main --target example.com --ports 22,80,443,8080
```

### Run Specific Probes

```bash
python -m src.main --target example.com --probes dns,port
```

### Use a Specific DNS Server

Useful for diagnosing resolver-specific issues:

```bash
python -m src.main --target example.com --dns-server 8.8.8.8
```

### HTTP Health Check and Log Scan

These probes can be enabled when the required service URL or log path is available:

```bash
python -m src.main \
  --target localhost \
  --service-url http://localhost:8080/health \
  --log-path "C:\logs\myapp\app.log"
```

### Publish Evidence to Redis

Redis publishing is optional and is used when running the engine as part of the integrated InfraPilot pipeline.

```bash
python -m src.main --target example.com --publish
```

Redis must be running and configured correctly for this option.

### Exit Codes

The CLI returns:

* `0` — all executed probes completed without `failed` or `error` status.
* `1` — at least one probe returned `failed` or `error`.

This makes the engine suitable for scripting and CI environments.

## Running Tests

```bash
pip install pytest
pytest tests/ -v
```

The `port` and `dns` probe tests use loopback/localhost and therefore do not require external network access.

The `ping` probe is not unit-tested directly because it invokes a system-level `ping` binary whose behavior and availability vary across operating systems and container environments.

## Design Notes

### Probes Never Raise

Each probe handles its own exceptions and returns an `Evidence` result with an appropriate error status instead.

This keeps the runner and CLI simple because they do not need probe-specific exception handling.

### Port Probing Uses `connect_ex`

The port probe uses `connect_ex` instead of `connect`.

This avoids relying on raised exceptions for the normal connection-refused path and allows the result to distinguish conditions such as connection refusal and timeout, which can provide useful diagnostic information.

### Ping Uses the System Binary

The ping probe invokes the operating system's `ping` command instead of using raw ICMP sockets.

Raw ICMP sockets commonly require elevated privileges such as root or `CAP_NET_RAW`. Using the system binary allows the probe to operate without requiring those privileges in normal environments.

The Docker image installs `iputils-ping` so that the command is available inside the container.

### Extending the Probe System

Additional diagnostic probes can be added under:

```text
src/probes/
```

For example:

```text
src/probes/db_probe.py
src/probes/infra_probe.py
```

The new probe should then be registered in:

```text
src/core/runner.py
```

through the probe registry.

The CLI, runner, and Redis publisher are designed to remain independent of individual probe implementations.

## Integration Notes

The Diagnostics Engine is responsible for **evidence collection**, not diagnosis.

It does not:

* determine the final root cause;
* rank diagnostic hypotheses;
* make remediation decisions;
* manage diagnosis-job lifecycle;
* access PostgreSQL directly for job management.

Those responsibilities belong to the **Backend Orchestration** and **AI Reasoning** components.

The engine's responsibility is to collect reliable infrastructure evidence — including a per-probe confidence score — and expose it in a normalized format for downstream processing.