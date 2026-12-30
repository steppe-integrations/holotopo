"""Zero-dependency OpenTelemetry OTLP/HTTP JSON receiver and span summarizer."""

from __future__ import annotations

import math
import re
import secrets
import time
from datetime import datetime, timezone
from typing import Any, Iterable

from .store import StateStore

_HEX_CLEAN_RE = re.compile(r"[^0-9a-fA-F]")


def _decode_any_value(value_obj: Any) -> Any:
    if not isinstance(value_obj, dict):
        return value_obj
    if "stringValue" in value_obj:
        return str(value_obj["stringValue"])
    if "intValue" in value_obj:
        try:
            return int(value_obj["intValue"])
        except (TypeError, ValueError):
            return str(value_obj["intValue"])
    if "doubleValue" in value_obj:
        try:
            return float(value_obj["doubleValue"])
        except (TypeError, ValueError):
            return 0.0
    if "boolValue" in value_obj:
        return bool(value_obj["boolValue"])
    if "arrayValue" in value_obj and isinstance(value_obj["arrayValue"], dict):
        return [_decode_any_value(v) for v in value_obj["arrayValue"].get("values", [])]
    if "kvlistValue" in value_obj and isinstance(value_obj["kvlistValue"], dict):
        return _decode_attributes(value_obj["kvlistValue"].get("values", []))
    return value_obj


def _encode_any_value(value: Any) -> dict[str, Any]:
    if isinstance(value, bool):
        return {"boolValue": value}
    if isinstance(value, int):
        return {"intValue": str(value)}
    if isinstance(value, float):
        return {"doubleValue": value}
    if isinstance(value, (list, tuple)):
        return {"arrayValue": {"values": [_encode_any_value(v) for v in value]}}
    return {"stringValue": str(value)}


def _decode_attributes(attr_list: Any) -> dict[str, Any]:
    result: dict[str, Any] = {}
    if isinstance(attr_list, dict):
        return dict(attr_list)
    if not isinstance(attr_list, list):
        return result
    for entry in attr_list:
        if not isinstance(entry, dict):
            continue
        key = entry.get("key")
        if key:
            result[str(key)] = _decode_any_value(entry.get("value"))
    return result


def _normalize_status_code(status_obj: Any) -> str:
    if isinstance(status_obj, dict):
        raw = status_obj.get("code", 0)
    else:
        raw = status_obj
    if isinstance(raw, int):
        if raw == 2:
            return "ERROR"
        if raw == 1:
            return "OK"
        return "UNSET"
    text = str(raw or "").strip().upper()
    if text in ("2", "ERROR", "STATUS_CODE_ERROR"):
        return "ERROR"
    if text in ("1", "OK", "STATUS_CODE_OK"):
        return "OK"
    return "UNSET"


def _parse_unix_nano(raw: Any) -> int | None:
    if raw is None or raw == "":
        return None
    try:
        return int(raw)
    except (TypeError, ValueError):
        return None


def _ns_to_iso(ns: int | None) -> str:
    if ns is None or ns <= 0:
        dt = datetime.now(timezone.utc)
    else:
        dt = datetime.fromtimestamp(ns / 1_000_000_000.0, tz=timezone.utc)
    return dt.strftime("%Y-%m-%dT%H:%M:%S.") + f"{dt.microsecond // 1000:03d}Z"


def _normalize_hex_id(raw: Any, length: int) -> str:
    cleaned = _HEX_CLEAN_RE.sub("", str(raw or "")).lower()
    if not cleaned:
        return secrets.token_hex(length // 2)
    if len(cleaned) >= length:
        return cleaned[:length]
    return cleaned.rjust(length, "0")


def extract_repo_id(
    service_name: str,
    attributes: dict[str, Any],
    known_repo_ids: Iterable[str],
) -> str | None:
    """Resolve an OTLP span to a workspace repoId via repo.id, resource_key, or service.name."""
    known = sorted({str(r) for r in known_repo_ids if r}, key=lambda s: (-len(s), s))
    known_lower = {r.lower(): r for r in known}

    def match_candidate(raw_val: Any) -> str | None:
        if raw_val is None:
            return None
        text = str(raw_val).strip()
        if not text:
            return None
        lower = text.lower()
        if lower in known_lower:
            return known_lower[lower]
        stripped = lower[5:] if lower.startswith("repo:") else lower
        segments = [seg for seg in re.split(r"[/:#\s]+", stripped) if seg]
        for seg in segments:
            if seg in known_lower:
                return known_lower[seg]
        for rid in known:
            if rid.lower() in stripped:
                return rid
        return None

    for key in ("repo.id", "repo_id", "repository", "code.repo"):
        val = attributes.get(key)
        hit = match_candidate(val)
        if hit:
            return hit
        if not known and isinstance(val, str) and val.strip():
            return val.strip()

    for key in ("resource_key", "holotopo.resource_key", "resource.key"):
        hit = match_candidate(attributes.get(key))
        if hit:
            return hit

    return match_candidate(service_name)


def build_otlp_payload(
    *,
    service_name: str,
    spans: list[dict[str, Any]],
    resource_attributes: dict[str, Any] | None = None,
) -> dict[str, Any]:
    """Construct a standard OTLP/HTTP JSON payload (`resourceSpans[].scopeSpans[].spans[]`)."""
    res_attrs = {"service.name": service_name, **(resource_attributes or {})}
    otlp_spans: list[dict[str, Any]] = []
    now_ns = time.time_ns()

    for sp in spans:
        start_ns = _parse_unix_nano(sp.get("startTimeUnixNano")) or now_ns
        if sp.get("endTimeUnixNano") is not None:
            end_ns = _parse_unix_nano(sp.get("endTimeUnixNano")) or start_ns
        else:
            dur_ms = float(sp.get("durationMs", 1.0))
            end_ns = start_ns + int(max(0.0, dur_ms) * 1_000_000.0)

        status_raw = str(sp.get("statusCode", "OK")).upper()
        status_int = 2 if status_raw == "ERROR" else (1 if status_raw == "OK" else 0)
        span_attrs = sp.get("attributes", {})
        encoded_attrs = [
            {"key": str(k), "value": _encode_any_value(v)}
            for k, v in span_attrs.items()
        ]
        otlp_spans.append(
            {
                "traceId": _normalize_hex_id(sp.get("traceId"), 32),
                "spanId": _normalize_hex_id(sp.get("spanId"), 16),
                "parentSpanId": _normalize_hex_id(sp["parentSpanId"], 16)
                if sp.get("parentSpanId")
                else "",
                "name": str(sp.get("name", sp.get("operation", "operation"))),
                "kind": int(sp.get("kind", 1)),
                "startTimeUnixNano": str(start_ns),
                "endTimeUnixNano": str(end_ns),
                "attributes": encoded_attrs,
                "status": {"code": status_int, "message": str(sp.get("statusMessage", ""))},
            }
        )

    return {
        "resourceSpans": [
            {
                "resource": {
                    "attributes": [
                        {"key": str(k), "value": _encode_any_value(v)}
                        for k, v in res_attrs.items()
                    ]
                },
                "scopeSpans": [
                    {
                        "scope": {"name": "holotopo", "version": "1.0.0"},
                        "spans": otlp_spans,
                    }
                ],
            }
        ]
    }


def ingest_otlp_json(
    store: StateStore,
    payload: dict[str, Any],
    known_repo_ids: Iterable[str],
    *,
    default_source: str = "otlp_direct",
    max_stored_spans: int = 2000,
) -> dict[str, Any]:
    """Parse standard OTLP/HTTP JSON `resourceSpans` and persist spans into SQLite WAL."""
    if not isinstance(payload, dict):
        raise ValueError("OTLP payload must be a JSON object.")

    resource_spans = payload.get("resourceSpans")
    if resource_spans is None:
        raise ValueError("OTLP payload must include 'resourceSpans'.")
    if not isinstance(resource_spans, list):
        raise ValueError("'resourceSpans' must be an array.")

    known_list = list(known_repo_ids)
    rows_to_insert: list[dict[str, Any]] = []
    trace_ids: list[str] = []
    seen_traces: set[str] = set()
    error_count = 0

    for res_span in resource_spans:
        if not isinstance(res_span, dict):
            continue
        resource = res_span.get("resource") or {}
        res_attrs = _decode_attributes(resource.get("attributes", []))
        service_name = str(res_attrs.get("service.name", "unknown-service"))

        scope_lists = (
            res_span.get("scopeSpans")
            or res_span.get("instrumentationLibrarySpans")
            or []
        )
        if not isinstance(scope_lists, list):
            continue

        for scope_block in scope_lists:
            if not isinstance(scope_block, dict):
                continue
            spans = scope_block.get("spans") or []
            if not isinstance(spans, list):
                continue

            for sp in spans:
                if not isinstance(sp, dict):
                    continue
                span_attrs = _decode_attributes(sp.get("attributes", []))
                merged_attrs = {**res_attrs, **span_attrs}
                events = sp.get("events")
                if isinstance(events, list) and events:
                    merged_attrs["event.count"] = len(events)

                trace_id = _normalize_hex_id(sp.get("traceId"), 32)
                span_id = _normalize_hex_id(sp.get("spanId"), 16)
                raw_parent = str(sp.get("parentSpanId") or "").strip()
                parent_span_id = _normalize_hex_id(raw_parent, 16) if raw_parent else ""

                start_ns = _parse_unix_nano(sp.get("startTimeUnixNano"))
                end_ns = _parse_unix_nano(sp.get("endTimeUnixNano"))
                if start_ns is not None and end_ns is not None and end_ns >= start_ns:
                    duration_ms = round((end_ns - start_ns) / 1_000_000.0, 2)
                else:
                    duration_ms = 0.0

                status_code = _normalize_status_code(sp.get("status"))
                if status_code == "ERROR":
                    error_count += 1

                repo_id = extract_repo_id(service_name, merged_attrs, known_list)
                operation = str(sp.get("name") or "span").strip() or "span"
                started_at = _ns_to_iso(start_ns)

                source = str(merged_attrs.get("holotopo.source") or default_source)
                if source not in ("otlp_direct", "internal_scan"):
                    source = default_source

                rows_to_insert.append(
                    {
                        "trace_id": trace_id,
                        "span_id": span_id,
                        "parent_span_id": parent_span_id,
                        "service_name": service_name,
                        "repo_id": repo_id,
                        "operation": operation,
                        "status_code": status_code,
                        "duration_ms": duration_ms,
                        "started_at": started_at,
                        "source": source,
                        "attributes": merged_attrs,
                    }
                )
                if trace_id not in seen_traces:
                    seen_traces.add(trace_id)
                    trace_ids.append(trace_id)

    accepted = store.insert_otel_spans(rows_to_insert, max_stored_spans=max_stored_spans)
    return {
        "partialSuccess": {},
        "acceptedSpans": accepted,
        "errorSpans": error_count,
        "traceIds": trace_ids,
    }


def emit_internal_scan_span(
    store: StateStore,
    *,
    operation: str,
    known_repo_ids: Iterable[str],
    repo_id: str | None = None,
    duration_ms: float = 1.0,
    status_code: str = "OK",
    attributes: dict[str, Any] | None = None,
    max_stored_spans: int = 2000,
) -> dict[str, Any]:
    """Emit a self-instrumented internal_scan OTLP span for explicit snapshots or quarantine actions."""
    span_attrs = dict(attributes or {})
    if repo_id:
        span_attrs["repo.id"] = repo_id
    payload = build_otlp_payload(
        service_name="holotopo",
        spans=[
            {
                "name": operation,
                "durationMs": max(0.1, round(duration_ms, 2)),
                "statusCode": status_code,
                "attributes": span_attrs,
            }
        ],
    )
    return ingest_otlp_json(
        store,
        payload,
        known_repo_ids,
        default_source="internal_scan",
        max_stored_spans=max_stored_spans,
    )


def _p95(values: list[float]) -> float:
    if not values:
        return 0.0
    ordered = sorted(values)
    idx = min(len(ordered) - 1, max(0, math.ceil(0.95 * len(ordered)) - 1))
    return round(ordered[idx], 2)


def summarize_otel(
    store: StateStore,
    *,
    repo_id: str | None = None,
    limit: int = 40,
) -> dict[str, Any]:
    """Aggregate stored OTel spans into portfolio metrics, per-repo stats, recentSpans, and traceHops."""
    all_spans = store.list_otel_spans(limit=2000)
    sources = {"otlp_direct": 0, "internal_scan": 0}
    durations: list[float] = []
    trace_ids: set[str] = set()
    error_spans = 0

    by_repo_raw: dict[str, list[dict[str, Any]]] = {}
    for sp in all_spans:
        src = sp["source"]
        if src in sources:
            sources[src] += 1
        durations.append(float(sp["durationMs"]))
        trace_ids.add(sp["traceId"])
        if sp["statusCode"] == "ERROR":
            error_spans += 1
        rid = sp.get("repoId")
        if rid:
            by_repo_raw.setdefault(str(rid), []).append(sp)

    by_repo: dict[str, dict[str, Any]] = {}
    for rid, items in by_repo_raw.items():
        by_repo[rid] = {
            "spanCount": len(items),
            "errorCount": sum(1 for item in items if item["statusCode"] == "ERROR"),
            "p95DurationMs": _p95([float(item["durationMs"]) for item in items]),
            "lastSpanAt": items[0]["startedAt"],
            "latestTraceId": items[0]["traceId"],
        }

    filtered = (
        [sp for sp in all_spans if sp.get("repoId") == repo_id]
        if repo_id
        else all_spans
    )
    recent_spans = filtered[: max(1, int(limit))]

    chrono = sorted(
        filtered,
        key=lambda sp: (sp["startedAt"], 0 if not sp["parentSpanId"] else 1, sp["id"]),
    )[-60:]
    trace_hops = [
        {
            "id": f"otel-{sp['id']}",
            "traceId": sp["traceId"],
            "spanId": sp["spanId"],
            "parentSpanId": sp["parentSpanId"],
            "repoId": sp["repoId"] or "",
            "serviceName": sp["serviceName"],
            "operation": sp["operation"],
            "durationMs": sp["durationMs"],
            "statusCode": sp["statusCode"],
            "source": sp["source"],
            "timestamp": sp["startedAt"],
        }
        for sp in chrono
    ]

    return {
        "totalSpans": len(all_spans),
        "errorSpans": error_spans,
        "activeTraceCount": len(trace_ids),
        "p95DurationMs": _p95(durations),
        "sources": sources,
        "byRepo": by_repo,
        "recentSpans": recent_spans,
        "traceHops": trace_hops,
        "otelTraceHops": trace_hops,
    }
