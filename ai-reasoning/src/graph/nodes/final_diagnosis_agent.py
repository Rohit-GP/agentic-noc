"""
Final Diagnosis Agent.

Consumes the validated specialist findings and produces the final
diagnosis in two stages:

1. **Deterministic diagnosis** (always computed, never skipped): separates
   healthy findings from problematic ones, ranks problems by severity and
   evidence confidence, selects the strongest root-cause candidate,
   calculates confidence, and generates evidence-backed recommendations.
   Every result here is directly traceable to evidence - no LLM involved.

2. **Cloud LLM enhancement** (optional, best-effort): the deterministic
   result above is what's used if the LLM enhancement isn't configured,
   fails, times out, or returns something that fails validation (see
   src/llm/client.py's CloudLLMClient.diagnose() - it never raises, only
   ever returns None on failure). When it succeeds, its root_cause,
   confidence, recommendations, and hypotheses replace the deterministic
   ones - the LLM can notice things the fixed severity/ranking heuristics
   can't, like two findings sharing one underlying cause.

The diagnosis is never left unset - stage 1 guarantees that, regardless
of whether stage 2 is available.
"""

from __future__ import annotations

import json
from typing import Any

from src.graph.state import SEVERITY_WEIGHT, GraphState
from src.llm.client import CloudLLMClient, build_llm_input

DEFAULT_RECOMMENDATION = (
    "Continue monitoring the target and collect additional evidence if the problem persists."
)

# Evidence-backed remediation hints per probe. Only used when the probe's
# finding is actually a problem (severity above "low"); kept intentionally
# short/factual - this is the deterministic fallback, not the explanatory
# layer (that's the Cloud LLM's job, when it's available).
RECOMMENDATIONS_BY_PROBE: dict[str, str] = {
    "dns": "Verify the DNS record and resolver configuration for the target.",
    "ping": "Check network path/firewall rules between the diagnostics engine and the target.",
    "port": "Confirm the service is listening on the expected port and not blocked by a firewall.",
    "http": "Inspect the application/service logs for the failing HTTP endpoint.",
    "ssl": "Renew or reissue the TLS certificate before it expires.",
    "service": "Investigate the service health endpoint and recent application logs for errors.",
    "cpu": "Investigate processes consuming CPU on the target host, or scale compute resources.",
    "memory": "Investigate memory usage on the target host and consider scaling or restarting the affected process.",
    "disk": "Free up disk space on the affected mount or provision additional storage.",
}

# One shared client for the process - cheap to construct (no network call
# happens until .diagnose() is actually invoked), and this way the API key
# is only read from config once.
_llm_client = CloudLLMClient()


def _rank(findings: list[dict[str, Any]]) -> list[dict[str, Any]]:
    return sorted(
        findings,
        key=lambda f: (SEVERITY_WEIGHT.get(f["severity"], 0), f.get("confidence", 0)),
        reverse=True,
    )


def _corroborating_probes(root: dict[str, Any]) -> set[str]:
    """Return the probe set that can corroborate a given root cause.

    The current system has a few common failure patterns where multiple
    probes are expected to fail together when one underlying condition
    exists (for example, a host that is unreachable will usually break
    ping, port, service, http, and ssl checks). Any probes not in the
    corroborating set are treated as independent findings, not as
    evidence that weakens this root cause.
    """
    root_probe = root.get("probe")
    if root_probe in {"ping", "port", "service", "http", "ssl"}:
        return {"ping", "port", "service", "http", "ssl"}
    return {root_probe} if root_probe else set()


def _confidence(root: dict[str, Any], all_findings: list[dict[str, Any]]) -> float:
    """Aggregate confidence for a root cause using a noisy-OR corroboration model.

    aggregate_confidence represents the probability that this root cause is
    correct, given that independent probes corroborate it. It is NOT a share
    of total system severity, and healthy/ok findings are excluded from the
    denominator entirely.
    """
    corroborating_findings = [
        f
        for f in all_findings
        if f.get("probe") in _corroborating_probes(root) and f.get("severity") != "low"
    ]

    if not corroborating_findings:
        return 0.0

    product_term = 1.0
    for finding in corroborating_findings:
        confidence = max(0.0, min(1.0, finding.get("confidence", 0) / 100))
        product_term *= 1 - confidence

    return round(1 - product_term, 2)


def _legacy_confidence(root: dict[str, Any], all_findings: list[dict[str, Any]]) -> float:
    """Backward-compatible hypothesis confidence used only for ranked hypotheses.

    This preserves the previous severity-dominance calculation for
    per-hypothesis display while the top-level aggregate confidence uses the
    new corroboration model.
    """
    total_weight = sum(SEVERITY_WEIGHT.get(f["severity"], 0) for f in all_findings)
    if total_weight == 0:
        return 0.0

    root_weight = SEVERITY_WEIGHT.get(root["severity"], 0)
    evidence_confidence = root.get("confidence", 0) / 100

    return round((root_weight / total_weight) * evidence_confidence, 2)


def _recommendations(problems: list[dict[str, Any]]) -> list[str]:
    if not problems:
        return [DEFAULT_RECOMMENDATION]

    recs: list[str] = []
    for finding in problems:
        rec = RECOMMENDATIONS_BY_PROBE.get(finding["probe"])
        if rec and rec not in recs:
            recs.append(rec)

    return recs or [DEFAULT_RECOMMENDATION]


def _deterministic_diagnosis(validated_findings: list[dict[str, Any]]) -> dict[str, Any]:
    healthy = [f for f in validated_findings if f["severity"] == "low"]
    problems = _rank([f for f in validated_findings if f["severity"] != "low"])

    if problems:
        root = problems[0]
        root_cause = root["finding"]
        confidence = _confidence(root, validated_findings)
    else:
        root_cause = "No significant issues detected."
        confidence = round(len(healthy) / len(validated_findings), 2) if validated_findings else 0.0

    return {
        "root_cause": root_cause,
        "confidence": confidence,
        "recommendations": _recommendations(problems),
        # Ranked hypotheses - persisted as Hypothesis rows (+ SUPPORTS
        # HypothesisEvidence links back to the evidence that produced each
        # one) by ai-reasoning/src/persistence/repository.py.
        "hypotheses": [
            {
                "rank": i + 1,
                "agent": f["agent"],
                "probe": f["probe"],
                "finding": f["finding"],
                "severity": f["severity"],
                "confidence": f.get("confidence", 0),      # raw evidence confidence (0-100)
                "hypothesis_confidence": _legacy_confidence(f, validated_findings),  # 0-1
                "explanation": (
                    f"The {f['agent']} agent's {f['probe']} probe reported: {f['finding']} "
                    f"(severity={f['severity']}, evidence confidence={f.get('confidence', 0)}%)."
                ),
                # Deterministic hypotheses are always exactly one finding ->
                # one evidence row, but the field is still a list so the
                # persistence layer has one consistent shape to handle
                # whether the diagnosis came from here or from the LLM
                # (which can back one hypothesis with several probes).
                "evidence_ids": [f["evidence_id"]] if f.get("evidence_id") else [],
                "evidence_id": f.get("evidence_id"),  # back-compat single-link field
            }
            for i, f in enumerate(problems)
        ],
        "healthy_findings_count": len(healthy),
    }
    
    


def run(state: GraphState) -> dict:
    validated_findings = state.get("validated_findings", [])

    deterministic = _deterministic_diagnosis(validated_findings)

    # --- LLM input ---------------------------------------------------
    # Standardized, LLM-ready payload built from the validated findings
    # (not the raw diagnostic evidence) - see ai-reasoning/README.md ->
    # "LLM Input".
    llm_input = build_llm_input(state, validated_findings)

    # TEMPORARY: print the exact payload sent to the Cloud LLM, so it can
    # be inspected/verified during development.
    print("\n[final_diagnosis_agent] LLM input (temporary debug print):")
    print(json.dumps(llm_input, indent=2, default=str))
    print()

    # --- LLM enhancement (optional, best-effort) ----------------------
    # diagnose() never raises - on any failure it returns None and we keep
    # the deterministic result computed above untouched.
    enhanced = _llm_client.diagnose(llm_input, validated_findings)
    if enhanced is not None:
        print("[final_diagnosis_agent] using LLM-enhanced diagnosis")
        diagnosis_fields = enhanced
    else:
        print("[final_diagnosis_agent] using deterministic diagnosis (LLM unavailable or result rejected)")
        diagnosis_fields = deterministic

    diagnosis = {
        "job_id": state.get("job_id"),
        "target": state.get("target"),
        **diagnosis_fields,
    }

    return {"diagnosis": diagnosis, "llm_input": llm_input}
