"""
Unit tests for src/llm/client.py - specifically `_validate_and_normalize()`,
since that's the one place an LLM's raw output meets the DB's constraints
(UNIQUE(job_id, rank), 0-1 confidence range, FK-adjacent evidence_id
correctness) and where a hallucination has to be caught rather than
persisted. No real API calls are made here - these test the validation
logic directly against synthetic "already parsed" LLM JSON.
"""

from __future__ import annotations

from src.llm.client import CloudLLMClient, _validate_and_normalize
from src.core.config import LLMConfig

VALIDATED_FINDINGS = [
    {
        "agent": "system",
        "probe": "memory",
        "status": "degraded",
        "severity": "medium",
        "finding": "Memory usage 82.7% >= warning threshold 80.0%",
        "confidence": 80,
        "evidence_id": "ev-memory-1",
    },
    {
        "agent": "application",
        "probe": "http",
        "status": "degraded",
        "severity": "medium",
        "finding": "Response time 1397ms exceeds warning threshold 1000.0ms",
        "confidence": 50,
        "evidence_id": "ev-http-1",
    },
    {
        "agent": "network",
        "probe": "dns",
        "status": "ok",
        "severity": "low",
        "finding": "Resolved to 3 address(es) via system default",
        "confidence": 100,
        "evidence_id": "ev-dns-1",
    },
]


def test_valid_response_is_normalized_correctly():
    llm_response = {
        "root_cause": "Memory pressure degrading application performance.",
        "confidence": 0.62,
        "recommendations": ["Investigate memory usage on the target host."],
        "hypotheses": [
            {
                "rank": 1,
                "description": "Memory pressure causing slow responses",
                "explanation": "Both findings point at resource exhaustion on the same host.",
                "hypothesis_confidence": 0.62,
                "supporting_probes": ["memory", "http"],
            }
        ],
    }

    result = _validate_and_normalize(llm_response, VALIDATED_FINDINGS)

    assert result is not None
    assert result["root_cause"] == "Memory pressure degrading application performance."
    assert result["confidence"] == 0.62
    assert len(result["hypotheses"]) == 1

    h = result["hypotheses"][0]
    assert h["rank"] == 1
    # Multi-probe hypothesis -> multiple evidence_ids, mapped from probe
    # names back to the real evidence_id values (never sent to the LLM).
    assert set(h["evidence_ids"]) == {"ev-memory-1", "ev-http-1"}
    assert h["evidence_id"] == "ev-memory-1"  # first supporting probe, back-compat field


def test_hallucinated_probe_name_is_dropped_not_trusted():
    """A probe name the LLM invents (not present in this job's findings)
    must never reach the database - it has no real evidence_id to map to."""
    llm_response = {
        "root_cause": "Disk pressure.",
        "confidence": 0.5,
        "recommendations": [],
        "hypotheses": [
            {
                "rank": 1,
                "description": "Disk full",
                "explanation": "invented",
                "hypothesis_confidence": 0.9,
                "supporting_probes": ["disk"],  # "disk" was never in VALIDATED_FINDINGS
            }
        ],
    }

    result = _validate_and_normalize(llm_response, VALIDATED_FINDINGS)

    # Every hypothesis referenced only a hallucinated probe -> nothing
    # left to trust -> the whole response is discarded so the caller
    # falls back to the deterministic diagnosis.
    assert result is None


def test_mixed_valid_and_hallucinated_probes_keeps_only_the_valid_hypothesis():
    llm_response = {
        "root_cause": "Memory pressure.",
        "confidence": 0.5,
        "recommendations": [],
        "hypotheses": [
            {
                "rank": 1,
                "description": "Real finding",
                "explanation": "ok",
                "hypothesis_confidence": 0.5,
                "supporting_probes": ["memory"],
            },
            {
                "rank": 2,
                "description": "Hallucinated finding",
                "explanation": "bad",
                "hypothesis_confidence": 0.9,
                "supporting_probes": ["nonexistent_probe"],
            },
        ],
    }

    result = _validate_and_normalize(llm_response, VALIDATED_FINDINGS)

    assert result is not None
    assert len(result["hypotheses"]) == 1
    assert result["hypotheses"][0]["evidence_ids"] == ["ev-memory-1"]
    # Re-ranked sequentially despite the dropped hypothesis leaving a gap.
    assert result["hypotheses"][0]["rank"] == 1


def test_out_of_range_confidence_is_clamped_not_rejected():
    llm_response = {
        "root_cause": "Something is wrong.",
        "confidence": 1.5,  # LLM sent a percentage-looking number by mistake
        "recommendations": [],
        "hypotheses": [
            {
                "rank": 1,
                "description": "x",
                "explanation": "x",
                "hypothesis_confidence": -0.3,
                "supporting_probes": ["memory"],
            }
        ],
    }

    result = _validate_and_normalize(llm_response, VALIDATED_FINDINGS)

    assert result is not None
    assert result["confidence"] == 1.0
    assert result["hypotheses"][0]["hypothesis_confidence"] == 0.0


def test_duplicate_ranks_are_resolved_by_resequencing():
    llm_response = {
        "root_cause": "Two problems.",
        "confidence": 0.5,
        "recommendations": [],
        "hypotheses": [
            {"rank": 1, "description": "a", "explanation": "a", "hypothesis_confidence": 0.5, "supporting_probes": ["memory"]},
            {"rank": 1, "description": "b", "explanation": "b", "hypothesis_confidence": 0.4, "supporting_probes": ["http"]},
        ],
    }

    result = _validate_and_normalize(llm_response, VALIDATED_FINDINGS)

    assert result is not None
    ranks = sorted(h["rank"] for h in result["hypotheses"])
    assert ranks == [1, 2]  # never two hypotheses sharing a rank - would violate UNIQUE(job_id, rank)


def test_missing_root_cause_rejects_entire_response():
    result = _validate_and_normalize({"confidence": 0.5, "hypotheses": []}, VALIDATED_FINDINGS)
    assert result is None


def test_diagnose_returns_none_without_api_key():
    """The never-raises / None-on-failure contract: no API key configured
    means the LLM enhancement is skipped entirely, no network call attempted."""
    client = CloudLLMClient(config=LLMConfig(api_key=None))
    result = client.diagnose({"job_id": "x"}, VALIDATED_FINDINGS)
    assert result is None
