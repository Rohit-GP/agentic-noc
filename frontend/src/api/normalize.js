// These helpers map the real backend-orchestration response shapes
// (see backend src/schemas/*.py) into the shape the dashboard components
// use. Field names and scales below are taken directly from the backend
// source, not guessed:
//
//   DiagnosisJobResponse: job_id, user_id, target_id, status, created_at,
//     aggregate_confidence (0-1 or null), root_cause (plain string or
//     null), recommendations (string[] or null), error_message
//   DiagnosisJobDetailResponse: adds evidence[], hypotheses[]
//   EvidenceResponse: evidence_id, job_id, probe_type, observed_result,
//     result_status ('ok'|'degraded'|'failed'|'error'),
//     evidence_confidence (0-100 scale!), latency_ms, timestamp
//   HypothesisResponse: hypothesis_id, job_id, rank, description,
//     explanation, hypothesis_confidence (0-1 scale!), evidence_links
//   TargetResponse: target_id, name, identifier, type
//
// Note the confidence scale mismatch is real, not a typo:
// evidence_confidence is 0-100, aggregate_confidence/hypothesis_confidence
// are 0-1 fractions (see backend src/models/evidence.py and
// src/models/diagnosis_job.py comments).
//
// The backend has no concept of "agents", "timeline", "MTTR", or
// "duration" as first-class fields - those were placeholders in the
// original mock data. Where the UI wants that shape (e.g. the
// AgentExecution / DiagnosisTimeline components), it's honestly derived
// below from evidence/status rather than invented.

export const JOB_STATUS_STEPS = ["QUEUED", "RUNNING", "AWAITING_DIAGNOSIS", "COMPLETED"];

export function isTerminalStatus(status) {
  return status === "COMPLETED" || status === "FAILED";
}

export function formatDateTime(iso) {
  if (!iso) return "";
  try {
    return new Date(iso).toLocaleString();
  } catch {
    return iso;
  }
}

export function formatTime(iso) {
  if (!iso) return "";
  try {
    return new Date(iso).toLocaleTimeString();
  } catch {
    return iso;
  }
}

// aggregate_confidence / hypothesis_confidence are 0-1 fractions.
export function formatFraction(value) {
  if (value == null) return "-";
  return `${Math.round(value * 100)}%`;
}

// evidence_confidence is already 0-100.
export function formatPercent0to100(value) {
  if (value == null) return "-";
  return `${Math.round(value)}%`;
}

export function normalizeTarget(t = {}) {
  return {
    id: t.target_id ?? t.id,
    name: t.name,
    identifier: t.identifier,
    type: t.type,
  };
}

export function normalizeEvidenceItem(e = {}) {
  return {
    id: e.evidence_id,
    probeType: e.probe_type ?? "PROBE",
    result: e.observed_result ?? "",
    status: e.result_status ?? "", // ok | degraded | failed | error
    latencyMs: e.latency_ms ?? null,
    confidence: e.evidence_confidence ?? null, // 0-100
    timestamp: e.timestamp ?? "",
  };
}

export function normalizeHypothesis(h = {}) {
  return {
    id: h.hypothesis_id,
    rank: h.rank,
    title: h.description ?? "Hypothesis",
    explanation: h.explanation ?? "",
    confidence: h.hypothesis_confidence ?? null, // 0-1
    evidenceLinks: h.evidence_links ?? [],
  };
}

// Real probe_type values come from the diagnostics engine (PING, DNS,
// TCP_PORT, HTTP, SSL, CPU, MEMORY, DISK, SERVICE, ...). Bucketing them
// into network/system/application groups mirrors the paper's Network /
// System / Application agent split, since the backend itself doesn't
// expose a per-agent breakdown - only the underlying probe evidence.
const PROBE_CATEGORY = {
  PING: "network",
  DNS: "network",
  TCP_PORT: "network",
  PORT: "network",
  SSL: "application",
  CPU: "system",
  MEMORY: "system",
  DISK: "system",
  HTTP: "application",
  SERVICE: "application",
};

function categorizeProbe(probeType = "") {
  const key = probeType.toUpperCase().replace(/[\s-]+/g, "_");
  return PROBE_CATEGORY[key] || "evidence";
}

const GROUP_LABELS = {
  network: "Network Probes",
  system: "System Probes",
  application: "Application Probes",
  evidence: "Other Probes",
};

const BAD_STATUSES = new Set(["failed", "error"]);

function summarizeProbeGroup(type, items, status) {
  const firstResult = items.find((item) => item.result)?.result || "";

  if (type === "network") {
    if (status === "OK") {
      return firstResult && /reachable|healthy|ok/i.test(firstResult)
        ? "Network connectivity is OK."
        : "Network connectivity is healthy.";
    }

    if (status === "Degraded") {
      return "Network connectivity is degraded.";
    }

    return firstResult && /unreachable|failed|timeout/i.test(firstResult)
      ? "Host unreachable."
      : "Network connectivity is unavailable.";
  }

  if (type === "system") {
    if (status === "OK") {
      return "System resources are healthy.";
    }

    if (status === "Degraded") {
      return "System resources are degraded.";
    }

    return "System resources are experiencing issues.";
  }

  if (type === "application") {
    if (status === "OK") {
      return "Application is reachable and responding normally.";
    }

    if (status === "Degraded") {
      return "Application reachable but experiencing slow response.";
    }

    return firstResult && /unreachable|failed|error/i.test(firstResult)
      ? "Application is unreachable."
      : "Application is experiencing issues.";
  }

  return firstResult || "Probe group completed.";
}

// Derived, clearly-labeled stand-in for the "agent execution" rows the UI
// was originally designed around - grouped from real evidence, not
// fabricated per-agent state the backend doesn't track.
export function buildProbeGroups(evidenceList = []) {
  const groups = {};
  for (const e of evidenceList) {
    const cat = categorizeProbe(e.probeType);
    (groups[cat] ??= []).push(e);
  }

  return Object.entries(groups).map(([type, items]) => {
    const hasBad = items.some((i) => BAD_STATUSES.has(i.status));
    const hasDegraded = items.some((i) => i.status === "degraded");
    const status = hasBad ? "Issue detected" : hasDegraded ? "Degraded" : "OK";

    return {
      name: GROUP_LABELS[type] || "Probes",
      type,
      status,
      description: summarizeProbeGroup(type, items, status),
      started: items[0]?.timestamp ? formatTime(items[0].timestamp) : "",
      duration: `${items.length} probe${items.length === 1 ? "" : "s"}`,
    };
  });
}

// Synthesizes a progress timeline from the job's lifecycle status, since
// the backend doesn't persist a discrete event log. Only shows steps
// actually reached so far.
export function buildTimeline(job) {
  const failed = job.status === "FAILED";
  const finalStep = failed
    ? { key: "FAILED", title: "Diagnosis Failed" }
    : { key: "COMPLETED", title: "Diagnosis Completed" };

  const steps = [
    { key: "QUEUED", title: "Diagnosis Queued"},
    { key: "RUNNING", title: "Probe Execution" },
    { key: "AWAITING_DIAGNOSIS", title: "AI Reasoning"},
    { key: finalStep.key, title: finalStep.title},
  ];

  const order = ["QUEUED", "RUNNING", "AWAITING_DIAGNOSIS", finalStep.key];
  const currentIndex = order.indexOf(job.status === "FAILED" ? "FAILED" : job.status);
  const reached = steps.slice(0, Math.max(currentIndex, 0) + 1);

  return reached.map((s, i) => ({
    title: s.title,
    time: s.time,
    completed: i < reached.length - 1 || isTerminalStatus(job.status),
  }));
}

export function normalizeJob(raw, targetsById = {}) {
  if (!raw) return null;

  const target = targetsById[raw.target_id];
  const evidence = (raw.evidence || []).map(normalizeEvidenceItem);
  const hypotheses = (raw.hypotheses || []).map(normalizeHypothesis);

  return {
    id: raw.job_id,
    targetId: raw.target_id,
    target:
      target?.name ||
      target?.identifier ||
      (raw.target_id != null ? `Target #${raw.target_id}` : "Unknown target"),
    status: raw.status || "QUEUED",
    createdAt: raw.created_at,
    confidence: raw.aggregate_confidence, // 0-1 or null
    rootCause: raw.root_cause || null, // plain string or null - no title/impact fields exist
    recommendations: raw.recommendations || [],
    errorMessage: raw.error_message || null,
    evidence,
    hypotheses,
    probeGroups: buildProbeGroups(evidence),
  };
}
