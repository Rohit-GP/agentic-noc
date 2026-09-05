import { useEffect, useRef, useState } from "react";
import { AlertTriangle, Plus, RefreshCw } from "lucide-react";

import StatCard from "./StatCard";
import DiagnosisTimeline from "./DiagnosisTimeline";
import AgentExecution from "./AgentExecution";
import NextSteps from "./NextSteps";

import {
  getTargets,
  createTarget,
  getDiagnosisJobs,
  getDiagnosisJob,
  createDiagnosis,
  submitApproval,
  createJobSocket,
} from "../api/api";

import {
  normalizeJob,
  normalizeTarget,
  buildTimeline,
  isTerminalStatus,
  formatFraction,
  formatPercent0to100,
  formatDateTime,
} from "../api/normalize";

const POLL_INTERVAL_MS = 4000;

export default function DiagnosisPage({ isAdmin, onUnauthorized }) {
  const [jobs, setJobs] = useState([]);
  const [selectedJobId, setSelectedJobId] = useState(null);
  const [job, setJob] = useState(null);

  const [targetsById, setTargetsById] = useState({});
  const [targetsList, setTargetsList] = useState([]);

  const [loading, setLoading] = useState(true);
  const [connectionError, setConnectionError] = useState(null);

  const [targetIdentifier, setTargetIdentifier] = useState("");
  const [showNewDiagnosis, setShowNewDiagnosis] = useState(false);
  const [creating, setCreating] = useState(false);

  const [activeTab, setActiveTab] = useState("overview");

  const [remediationAction, setRemediationAction] = useState("");
  const [approvalSubmitting, setApprovalSubmitting] = useState(false);
  const [approvalMessage, setApprovalMessage] = useState(null);

  const wsRef = useRef(null);
  const pollRef = useRef(null);
  const targetsByIdRef = useRef({});

  useEffect(() => {
    targetsByIdRef.current = targetsById;
  }, [targetsById]);

  function handleAuthOrConnectionError(err) {
    if (err.status === 401) {
      onUnauthorized?.();
      return;
    }
    setConnectionError(err.message || "Could not reach the backend.");
  }

  // ---- initial load: targets first (job rows need target names), then jobs ----
  useEffect(() => {
    (async () => {
      let map = {};
      try {
        const rawTargets = await getTargets();
        const normalized = rawTargets.map(normalizeTarget);
        map = Object.fromEntries(normalized.map((t) => [t.id, t]));
        setTargetsById(map);
        setTargetsList(normalized);
      } catch (err) {
        if (err.status === 401) {
          onUnauthorized?.();
          return;
        }
        // targets failing isn't fatal - the "new diagnosis" picker just stays empty
      }
      await loadJobs(map);
    })();

    return () => {
      wsRef.current?.close();
      clearInterval(pollRef.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function loadJobs(targetMap = targetsByIdRef.current) {
    setLoading(true);
    try {
      const data = await getDiagnosisJobs();
      setJobs(data);
      setConnectionError(null);
      const latestId = data?.[0]?.job_id;
      if (latestId) {
        await selectJob(latestId, targetMap);
      } else {
        setLoading(false);
      }
    } catch (err) {
      handleAuthOrConnectionError(err);
      setLoading(false);
    }
  }

  async function selectJob(jobId, targetMap = targetsByIdRef.current) {
    if (!jobId) return;
    setSelectedJobId(jobId);
    setActiveTab("overview");
    setApprovalMessage(null);
    setRemediationAction("");
    setLoading(true);

    try {
      const raw = await getDiagnosisJob(jobId);
      setJob(normalizeJob(raw, targetMap));
      setConnectionError(null);
      attachLiveUpdates(jobId, raw.status);
    } catch (err) {
      handleAuthOrConnectionError(err);
    } finally {
      setLoading(false);
    }
  }

  // ---- live updates: the WS push carries the same fields as GET /{job_id}
  // (see backend websocket/job_status.py), so any message is used purely as
  // a "something changed, go refetch the full detail" signal. Polling runs
  // alongside it as a fallback in case the socket drops. ----
  function attachLiveUpdates(jobId, status) {
    wsRef.current?.close();
    clearInterval(pollRef.current);

    if (isTerminalStatus(status)) return;

    try {
      const socket = createJobSocket(jobId);
      socket.onmessage = () => refreshJob(jobId);
      wsRef.current = socket;
    } catch {
      /* WebSocket unavailable; rely on polling */
    }

    pollRef.current = setInterval(() => refreshJob(jobId), POLL_INTERVAL_MS);
  }

  async function refreshJob(jobId) {
    try {
      const raw = await getDiagnosisJob(jobId);
      setJob(normalizeJob(raw, targetsByIdRef.current));
      setConnectionError(null);
      if (isTerminalStatus(raw.status)) {
        wsRef.current?.close();
        clearInterval(pollRef.current);
      }
    } catch (err) {
      if (err.status === 401) onUnauthorized?.();
      // otherwise: transient failure during polling, keep last known state
    }
  }

  // ---- new diagnosis ----
  async function handleCreateDiagnosis() {
    const identifier = targetIdentifier.trim();
    if (!identifier) return;

    setCreating(true);
    try {
      let target = targetsList.find(
        (item) => item.identifier?.toLowerCase() === identifier.toLowerCase()
      );

      if (!target) {
        try {
          target = normalizeTarget(await createTarget(identifier, identifier));
        } catch (err) {
          if (err.status !== 409) throw err;

          const normalized = (await getTargets()).map(normalizeTarget);
          target = normalized.find(
            (item) => item.identifier?.toLowerCase() === identifier.toLowerCase()
          );
          if (!target) throw err;
        }

        const updatedTargets = [...targetsList.filter((item) => item.id !== target.id), target];
        setTargetsList(updatedTargets);
        setTargetsById(Object.fromEntries(updatedTargets.map((item) => [item.id, item])));
      }

      const res = await createDiagnosis(target.id);
      const jobsList = await getDiagnosisJobs();
      setJobs(jobsList);
      setTargetIdentifier("");
      setShowNewDiagnosis(false);
      if (res?.job_id) await selectJob(res.job_id);
    } catch (err) {
      handleAuthOrConnectionError(err);
    } finally {
      setCreating(false);
    }
  }

  // ---- approval (admin-only on the backend - see api/approvals.py::require_admin) ----
  async function handleApproval(decision) {
    if (!job) return;
    setApprovalSubmitting(true);
    setApprovalMessage(null);
    try {
      await submitApproval(
        job.id,
        decision, // "APPROVED" | "REJECTED" - backend enforces this exact casing
        remediationAction || job.recommendations?.[0] || "No remediation action specified."
      );
      setApprovalMessage(
        decision === "APPROVED"
          ? "Approved - remediation action logged."
          : "Rejected. No remediation action will be taken."
      );
      await refreshJob(job.id);
    } catch (err) {
      if (err.status === 401) {
        onUnauthorized?.();
        return;
      }
      setApprovalMessage(`Could not submit decision: ${err.message}`);
    } finally {
      setApprovalSubmitting(false);
    }
  }

  // ---------------------------------------------------------------------

  if (loading && !job) {
    return (
      <div className="page-content">
        <div className="loading-state">Loading diagnosis data...</div>
      </div>
    );
  }

  if (connectionError && !job) {
    return (
      <div className="page-content">
        <div className="banner banner-error">
          <AlertTriangle size={18} />
          <div>
            <strong>Can't reach the backend.</strong>
            <p>{connectionError}</p>
          </div>
          <div className="banner-actions">
            <button className="secondary-button" onClick={() => loadJobs()}>
              <RefreshCw size={14} /> Retry
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (!job) {
    return (
      <div className="page-content">
        <div className="empty-state">
          <p>No diagnosis jobs yet.</p>
          <button className="primary-button" onClick={() => setShowNewDiagnosis(true)}>
            <Plus size={14} /> Start a diagnosis
          </button>
        </div>
        {renderNewDiagnosisPanel()}
      </div>
    );
  }

  const timeline = buildTimeline(job);

  return (
    <div className="page-content">

      <div className="diagnosis-header">
        <div className="diagnosis-title-section">
          <div className="target-icon">◎</div>
          <div>
            <div className="target-title">
              <h1>{job.target}</h1>
              <span className="status-badge">{job.status}</span>
            </div>
            <div className="diagnosis-meta">
              <span>Created {formatDateTime(job.createdAt)}</span>
              {job.errorMessage && (
                <>
                  <span>·</span>
                  <span className="high-impact">{job.errorMessage}</span>
                </>
              )}
            </div>
          </div>
        </div>

        <div className="header-actions">
          {jobs.length > 0 && (
            <select
              className="job-select"
              value={selectedJobId || ""}
              onChange={(e) => selectJob(e.target.value)}
            >
              {jobs.map((j) => {
                const t = targetsById[j.target_id];
                const label = t?.name || t?.identifier || `Target #${j.target_id}`;
                return (
                  <option key={j.job_id} value={j.job_id}>
                    {label} — {j.status}
                  </option>
                );
              })}
            </select>
          )}
          <button className="secondary-button" onClick={() => refreshJob(job.id)}>
            <RefreshCw size={14} /> Refresh
          </button>
          <button className="primary-button" onClick={() => setShowNewDiagnosis((v) => !v)}>
            <Plus size={14} /> New Diagnosis
          </button>
        </div>
      </div>

      {renderNewDiagnosisPanel()}

      <div className="stat-grid">
        <StatCard type="status" title="Job Status" value={job.status} variant="orange" />
        <StatCard
          type="root"
          title="Root Cause"
          value={job.rootCause || "Not yet determined"}
          variant="blue"
        />
        <StatCard
          type="confidence"
          title="Diagnosis Confidence"
          value={formatFraction(job.confidence)}
          subtitle="Aggregate confidence"
          variant="purple"
        />
        <StatCard
          type="evidence"
          title="Evidence Collected"
          value={job.evidence.length}
          subtitle={`${job.hypotheses.length} hypotheses generated`}
          variant="green"
        />
      </div>

      <div className="content-grid">
        <div className="content-card">
          <div className="tabs">
            <button
              className={`tab ${activeTab === "overview" ? "active" : ""}`}
              onClick={() => setActiveTab("overview")}
            >
              Overview
            </button>
            <button
              className={`tab ${activeTab === "evidence" ? "active" : ""}`}
              onClick={() => setActiveTab("evidence")}
            >
              Evidence ({job.evidence.length})
            </button>
            <button
              className={`tab ${activeTab === "hypotheses" ? "active" : ""}`}
              onClick={() => setActiveTab("hypotheses")}
            >
              Hypotheses ({job.hypotheses.length})
            </button>
          </div>

          {activeTab === "overview" && (
            <div className="overview-content">
              <h3>Diagnostic Probes</h3>
              <AgentExecution agents={job.probeGroups} />

              {job.rootCause && (
                <div className="root-cause-alert">
                  <div className="root-cause-icon">
                    <AlertTriangle size={16} />
                  </div>
                  <div>
                    <strong>{job.rootCause}</strong>
                    <p>Confidence: {formatFraction(job.confidence)}</p>
                  </div>
                </div>
              )}

              {renderApprovalPanel()}
            </div>
          )}

          {activeTab === "evidence" && (
            <div className="overview-content">
              {job.evidence.length === 0 && (
                <div className="empty-state">No evidence recorded for this job yet.</div>
              )}
              {job.evidence.length > 0 && (
                <div className="evidence-table">
                  {job.evidence.map((e) => (
                    <div className="evidence-row" key={e.id}>
                      <span className="evidence-probe">{e.probeType}</span>
                      <span>{e.result || "—"}</span>
                      <span className="status-badge">{e.status || "—"}</span>
                      <span>{formatPercent0to100(e.confidence)}</span>
                      <span>{e.latencyMs != null ? `${Math.round(e.latencyMs)}ms` : "—"}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {activeTab === "hypotheses" && (
            <div className="overview-content">
              {job.hypotheses.length === 0 && (
                <div className="empty-state">No hypotheses generated yet.</div>
              )}
              {job.hypotheses.map((h) => (
                <div
                  className="root-cause-alert"
                  key={h.id}
                  style={{ borderColor: "#dbe3ed", background: "#fafbfc" }}
                >
                  <div>
                    <strong style={{ color: "#172033" }}>
                      #{h.rank} {h.title} — {formatFraction(h.confidence)}
                    </strong>
                    <p>{h.explanation}</p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div>
          <div className="side-card">
            <h3>Diagnosis Timeline</h3>
            <DiagnosisTimeline events={timeline} />
          </div>

          <div className="side-card">
            <h3>Recommendations</h3>
            {job.recommendations.length > 0 ? (
              <NextSteps steps={job.recommendations} />
            ) : (
              <div className="empty-state">No recommendations yet.</div>
            )}
          </div>
        </div>
      </div>
    </div>
  );

  function renderApprovalPanel() {
    if (!job.rootCause) return null;

    if (!isAdmin) {
      return (
        <div className="approval-panel">
          <h3>Human-in-the-loop Approval</h3>
          <div className="empty-state">
            Approving or rejecting the recommended remediation requires an admin account.
          </div>
        </div>
      );
    }

    return (
      <div className="approval-panel">
        <h3>Human-in-the-loop Approval</h3>
        <textarea
          className="remediation-input"
          placeholder="Remediation action to log (defaults to the first recommendation)"
          value={remediationAction}
          onChange={(e) => setRemediationAction(e.target.value)}
        />
        <div className="approval-buttons">
          <button
            className="approve-button"
            disabled={approvalSubmitting}
            onClick={() => handleApproval("APPROVED")}
          >
            Approve
          </button>
          <button
            className="reject-button"
            disabled={approvalSubmitting}
            onClick={() => handleApproval("REJECTED")}
          >
            Reject
          </button>
        </div>
        {approvalMessage && <div className="approval-message">{approvalMessage}</div>}
      </div>
    );
  }

  function renderNewDiagnosisPanel() {
    if (!showNewDiagnosis) return null;
    return (
      <div className="banner banner-info new-diagnosis-panel">
        <div style={{ flex: 1 }}>
          <strong>Start a new diagnosis</strong>
          <input
            className="job-select"
            type="text"
            value={targetIdentifier}
            onChange={(e) => setTargetIdentifier(e.target.value)}
            placeholder="Enter hostname or IP address"
            aria-label="Target hostname or IP address"
          />
        </div>
        <button
          className="primary-button"
          disabled={!targetIdentifier.trim() || creating}
          onClick={handleCreateDiagnosis}
        >
          {creating ? "Starting..." : "Run Diagnosis"}
        </button>
      </div>
    );
  }
}
