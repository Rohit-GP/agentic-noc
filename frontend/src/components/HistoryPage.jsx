import { useEffect, useState } from "react";
import { AlertTriangle, ArrowRight, Clock3, Plus, RefreshCw } from "lucide-react";
import { getDiagnosisJobs, getTargets, getUserDiagnosisJobs } from "../api/api";
import { formatDateTime, formatFraction, normalizeTarget } from "../api/normalize";

export default function HistoryPage({ user, onOpenJob, onStartDiagnosis, onUnauthorized }) {
  const [jobs, setJobs] = useState([]); const [targets, setTargets] = useState({}); const [loading, setLoading] = useState(true); const [error, setError] = useState(null);
  const isAdmin = user?.role === "ADMIN";
  async function loadHistory() { setLoading(true); setError(null); try { const [rawTargets, rawJobs] = await Promise.all([getTargets(), isAdmin ? getDiagnosisJobs() : getUserDiagnosisJobs(user?.user_id)]); setTargets(Object.fromEntries(rawTargets.map(normalizeTarget).map((target) => [target.id, target]))); setJobs(rawJobs); } catch (err) { if (err.status === 401) onUnauthorized?.(); else setError(err.message || "Could not load diagnosis history."); } finally { setLoading(false); } }
  useEffect(() => { loadHistory(); }, []);
  return <main className="page-content history-page"><div className="page-heading"><div><span className="eyebrow">Diagnosis records</span><h1>History</h1><p>{isAdmin ? "System-wide diagnosis history for administrators." : "Your completed and in-progress diagnoses."}</p></div><button className="primary-button" onClick={onStartDiagnosis}><Plus size={14} /> New Diagnosis</button></div>
    {loading && <div className="loading-state">Loading diagnosis history...</div>}
    {error && <div className="banner banner-error"><AlertTriangle size={18} /><div><strong>Could not load history.</strong><p>{error}</p></div><div className="banner-actions"><button className="secondary-button" onClick={loadHistory}><RefreshCw size={14} /> Retry</button></div></div>}
    {!loading && !error && jobs.length === 0 && <div className="history-empty"><Clock3 size={26} /><h2>No diagnosis history yet</h2><p>Start a diagnosis to create an evidence-backed operational record.</p><button className="primary-button" onClick={onStartDiagnosis}><Plus size={14} /> Start a diagnosis</button></div>}
    {!loading && !error && jobs.length > 0 && <div className="history-list">{jobs.map((job) => { const target = targets[job.target_id]; return <button className="history-row" key={job.job_id} onClick={() => onOpenJob(job.job_id)}><div className="history-main"><strong>{target?.name || target?.identifier || `Target #${job.target_id}`}</strong><span className="history-id">{job.job_id}</span></div><div><span className={`history-status ${job.status?.toLowerCase()}`}>{job.status}</span>{isAdmin && <span className="history-user">User #{job.user_id}</span>}</div><div className="history-diagnosis">{job.root_cause || "Diagnosis in progress"}</div><div className="history-confidence">{formatFraction(job.aggregate_confidence)}</div><div className="history-time">{formatDateTime(job.created_at)}</div><ArrowRight className="history-arrow" size={17} /></button>; })}</div>}
  </main>;
}
