"""
Cloud LLM client.

`build_llm_input()` turns validated findings into the compact,
standardized payload sent to the LLM - see the README's "LLM Input"
section for the exact shape.

`CloudLLMClient.diagnose()` is the enhancement layer: it prompts the LLM
to reason over that payload and produce a root cause + ranked hypotheses,
then validates and normalizes the response before handing it back.

Design contract, important for the caller (final_diagnosis_agent.py):
`diagnose()` NEVER raises and NEVER returns a malformed/unsafe result -
on any failure (no API key configured, network error, invalid JSON,
response that fails validation) it returns `None`, and the caller is
expected to fall back to the deterministic diagnosis it already computed.
The LLM is an optional enhancement, never a hard dependency for a job to
reach COMPLETED.

evidence_id handling: the LLM is never shown evidence_ids and is never
asked to produce one. Every probe type appears at most once per job, so
the LLM references findings by `probe` name (e.g. "memory", "http") in
`supporting_probes`, and this module maps those names back to the real
evidence_id(s) locally using `validated_findings` - the LLM can't
hallucinate a UUID it was never given.
"""

from __future__ import annotations

import json
import logging
from typing import Any

from src.core.config import LLMConfig
from src.graph.state import GraphState

logger = logging.getLogger("llm_client")

SYSTEM_PROMPT = """You are the Final Diagnosis Agent in an infrastructure monitoring system called InfraPilot.

You will be given a JSON object containing diagnostic findings collected by
Network, System, and Application probe agents for one target. Each finding
has already been validated against raw evidence and assigned a severity
(low, medium, high, critical) - you must NOT change or re-derive severity.

Your job is to reason over these findings and produce a root-cause diagnosis.

STRICT RULES:
1. Base your diagnosis ONLY on the findings provided. Never invent probes,
   metrics, or values that are not present in the input.
2. "supporting_probes" in each hypothesis must only contain probe names
   that appear in the input findings list. Never invent a probe name.
3. Rank hypotheses by how likely each is to be the actual root cause,
   starting at rank 1 (most likely). Ranks must be unique positive integers.
4. confidence and hypothesis_confidence must be a float between 0.0 and 1.0
   (not a percentage, not 0-100).
5. If all findings are low severity, return an empty "hypotheses" array,
   set "root_cause" to "No significant issues detected.", and set
   "confidence" based on the proportion of healthy findings.
6. Recommendations must be concrete, actionable, and directly traceable to
   a specific finding - no generic advice ("monitor the system") unless no
   findings suggest options.
7. A finding with severity "medium" or higher should generally produce or
   contribute to a hypothesis. Do not silently drop a medium+ finding
   without at least mentioning it in some hypothesis's supporting_probes,
   unless you explicitly judge it unrelated to the root cause - if so, you
   may omit it, but do not fabricate a connection either.
8. When multiple findings plausibly share one underlying cause (e.g. high
   memory usage AND slow HTTP response could stem from the same resource
   exhaustion), you may combine them into a single hypothesis with multiple
   supporting_probes - explain the causal link in "explanation".
9. Respond with ONLY the JSON object below. No markdown, no prose outside
   the JSON, no trailing commentary.

Output JSON schema:
{
  "root_cause": string,
  "confidence": float (0.0-1.0),
  "recommendations": [string, ...],
  "hypotheses": [
    {
      "rank": integer (>=1, unique),
      "description": string (brief),
      "explanation": string (detailed reasoning),
      "hypothesis_confidence": float (0.0-1.0),
      "supporting_probes": [string, ...]
    }
  ]
}"""


def build_llm_input(state: GraphState, validated_findings: list[dict[str, Any]]) -> dict[str, Any]:
    """Build the standardized LLM input payload.

    Deliberately compact: only `agent`, `probe`, `severity`, and `finding`
    per finding, plus job-level context. Raw probe evidence, confidence
    scores, and evidence_ids are left out on purpose - the LLM reasons over
    validated findings, not the complete raw diagnostic payload, and never
    needs to see or produce an evidence_id (see module docstring).
    """
    return {
        "job_id": state.get("job_id"),
        "target": state.get("target"),
        "required_agents": state.get("required_agents", []),
        "findings": [
            {
                "agent": f["agent"],
                "probe": f["probe"],
                "severity": f["severity"],
                "finding": f["finding"],
            }
            for f in validated_findings
        ],
    }


def _build_user_prompt(llm_input: dict[str, Any]) -> str:
    return (
        f"Diagnose the following job.\n\n"
        f"Target: {llm_input.get('target')}\n"
        f"Required agents: {json.dumps(llm_input.get('required_agents', []))}\n\n"
        f"Findings:\n{json.dumps(llm_input.get('findings', []), indent=2)}\n\n"
        f"Return your diagnosis as JSON matching the schema in your instructions."
    )


def _validate_and_normalize(
    parsed: dict[str, Any], validated_findings: list[dict[str, Any]]
) -> dict[str, Any] | None:
    """Validates the LLM's parsed JSON response against the actual findings
    and DB constraints, remaps probe names back to evidence_ids, and
    returns a dict in the exact shape final_diagnosis_agent/persistence
    already expect. Returns None if the response is unsalvageable - the
    caller falls back to the deterministic diagnosis in that case.
    """
    probe_to_finding = {f["probe"]: f for f in validated_findings if f.get("probe")}
    valid_probes = set(probe_to_finding.keys())

    try:
        root_cause = str(parsed["root_cause"]).strip()
        if not root_cause:
            raise ValueError("empty root_cause")
        confidence = _clamp01(parsed.get("confidence", 0.0))
        recommendations = [str(r).strip() for r in parsed.get("recommendations", []) if str(r).strip()]

        hypotheses: list[dict[str, Any]] = []
        for h in parsed.get("hypotheses", []):
            # Drop, don't fabricate: any probe name the LLM invents that
            # isn't in this job's actual findings is discarded rather than
            # trusted - this is the one place a hallucination could
            # otherwise slip into the DB (a fake FK-adjacent reference).
            supporting = [p for p in h.get("supporting_probes", []) if p in valid_probes]
            if not supporting:
                logger.warning("llm_client: dropping hypothesis with no valid supporting_probes: %r", h)
                continue

            primary = probe_to_finding[supporting[0]]
            evidence_ids = [probe_to_finding[p]["evidence_id"] for p in supporting if probe_to_finding[p].get("evidence_id")]

            hypotheses.append(
                {
                    "agent": primary.get("agent"),
                    "probe": primary.get("probe"),
                    "finding": str(h.get("description", primary.get("finding", ""))).strip()[:500],
                    "severity": primary.get("severity", "medium"),
                    "confidence": primary.get("confidence", 0),
                    "hypothesis_confidence": _clamp01(h.get("hypothesis_confidence", 0.0)),
                    "explanation": str(h.get("explanation", "")).strip(),
                    # Every evidence row this hypothesis is backed by (1 for
                    # a single-probe hypothesis, N when the LLM combined
                    # several findings into one root cause under rule 8) -
                    # persistence writes one hypothesis_evidence row per id.
                    "evidence_ids": evidence_ids,
                    "evidence_id": evidence_ids[0] if evidence_ids else None,  # back-compat single-link field
                }
            )

        if not hypotheses and parsed.get("hypotheses"):
            # The LLM tried to report problems but every single one referenced
            # bogus probes - that's a response we shouldn't trust at all.
            logger.warning("llm_client: all hypotheses failed validation, discarding entire LLM response")
            return None

        # Re-rank sequentially 1..N regardless of what the LLM sent -
        # guarantees uniqueness and no gaps, satisfying the DB's
        # UNIQUE(job_id, rank) constraint without trusting model output.
        for i, h in enumerate(hypotheses):
            h["rank"] = i + 1

        return {
            "root_cause": root_cause,
            "confidence": confidence,
            "recommendations": recommendations or ["Continue monitoring the target and collect additional evidence if the problem persists."],
            "hypotheses": hypotheses,
        }

    except (KeyError, TypeError, ValueError) as exc:
        logger.warning("llm_client: LLM response failed validation, discarding (%s)", exc)
        return None


def _clamp01(value: Any) -> float:
    try:
        return max(0.0, min(1.0, float(value)))
    except (TypeError, ValueError):
        return 0.0


class CloudLLMClient:
    """Cloud LLM enhancement layer. See module docstring for the
    never-raises / None-on-failure contract."""

    def __init__(self, config: LLMConfig | None = None) -> None:
        self.config = config or LLMConfig()
        self._client = None

    def _get_client(self):
        if self._client is None:
            import anthropic  # local import - keeps this an optional dependency

            self._client = anthropic.Anthropic(api_key=self.config.api_key, timeout=self.config.timeout_s)
        return self._client

    def diagnose(self, llm_input: dict[str, Any], validated_findings: list[dict[str, Any]]) -> dict[str, Any] | None:
        """Returns a normalized diagnosis dict (same shape
        final_diagnosis_agent produces deterministically), or None if the
        LLM enhancement isn't available/usable for this job."""
        if not self.config.api_key:
            logger.info("llm_client: no API key configured, skipping LLM enhancement")
            return None

        try:
            client = self._get_client()
            response = client.messages.create(
                model=self.config.model,
                max_tokens=self.config.max_tokens,
                system=SYSTEM_PROMPT,
                messages=[{"role": "user", "content": _build_user_prompt(llm_input)}],
            )
            text = "".join(block.text for block in response.content if getattr(block, "type", None) == "text")
            parsed = json.loads(text)
        except Exception as exc:  # noqa: BLE001 - any failure here means "fall back", never crash the job
            logger.warning("llm_client: LLM call failed (%s) - falling back to deterministic diagnosis", exc)
            return None

        return _validate_and_normalize(parsed, validated_findings)
