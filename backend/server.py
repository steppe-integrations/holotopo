"""Zero-dependency Python 3 stdlib ThreadingHTTPServer API + static UI server for HoloTopo (v3.0).

Usage:
    python3 backend/server.py
    HOLOTOPO_API_PORT=8896 python3 backend/server.py
    HOLOTOPO_WORKSPACE_ROOT=/path/to/repos python3 backend/server.py
    python3 backend/server.py --port 8896 --manifest holotopo.manifest.json --workspace /path/to/repos
"""

from __future__ import annotations

import argparse
import json
import mimetypes
import os
import re
import sys
import time
from datetime import datetime, timezone
from http import HTTPStatus
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path, PurePosixPath
from typing import Any
from urllib.parse import parse_qs, unquote, urlparse

if __package__ in (None, ""):
    sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from backend.actions import (
    PathJailError,
    execute_fault_action,
    execute_record_verdict,
    execute_selfcap_fix,
)
from backend.collector import collect_portfolio, discover_repo_ids
from backend.manifest import REPO_ROOT, ManifestConfig, load_manifest
from backend.otel import emit_internal_scan_span, ingest_otlp_json, summarize_otel
from backend.progress_feed import poll_progress_feed
from backend.quarantine import (
    apply_quarantine_fix,
    clone_to_quarantine,
    discard_quarantine,
    export_quarantine_patch,
)
from backend.seed_sandbox import seed_sandbox
from backend.store import StateStore, evaluate_laps

HOLOTOPO_VERSION = "1.0.0"

STATIC_DIST_DIR: Path = (REPO_ROOT / "frontend" / "dist").resolve()
OFFLINE_GUIDE_PATH: Path = (REPO_ROOT / "docs" / "GUIDE.html").resolve()

SPA_KNOWN_ROUTES: frozenset[str] = frozenset(
    {
        "/",
        "/demo",
        "/cockpit",
        "/handbook",
        "/otel",
        "/ontology",
        "/grill",
        "/builder",
        "/guide",
        "/landing",
    }
)

LIVE_RUNTIME_META_RE = re.compile(
    r"""<meta\s+(?:name=["']holotopo-runtime["']\s+content=["']static["']|content=["']static["']\s+name=["']holotopo-runtime["'])\s*/?>""",
    re.IGNORECASE,
)

STATIC_MIME_TYPES: dict[str, str] = {
    ".html": "text/html; charset=utf-8",
    ".js": "text/javascript; charset=utf-8",
    ".mjs": "text/javascript; charset=utf-8",
    ".css": "text/css; charset=utf-8",
    ".svg": "image/svg+xml",
    ".png": "image/png",
    ".jpg": "image/jpeg",
    ".jpeg": "image/jpeg",
    ".webp": "image/webp",
    ".gif": "image/gif",
    ".webm": "video/webm",
    ".mp4": "video/mp4",
    ".ico": "image/x-icon",
    ".json": "application/json; charset=utf-8",
    ".md": "text/markdown; charset=utf-8",
    ".txt": "text/plain; charset=utf-8",
    ".xml": "application/xml; charset=utf-8",
    ".map": "application/json; charset=utf-8",
    ".woff": "font/woff",
    ".woff2": "font/woff2",
    ".ttf": "font/ttf",
}


def inject_live_runtime_meta(html_text: str) -> str:
    """Replace static runtime meta tag with live runtime meta tag for zero-404 frontend detection."""
    return LIVE_RUNTIME_META_RE.sub(
        '<meta name="holotopo-runtime" content="live" />',
        html_text,
        count=1,
    )


class HoloTopoAPIContext:
    """Shared server state holding manifest path, CLI overrides, and SQLite store."""

    def __init__(
        self,
        manifest_path: str | Path | None = None,
        *,
        workspace_override: str | Path | None = None,
        progress_url_override: str | None = None,
    ) -> None:
        self.manifest_path = Path(manifest_path).resolve() if manifest_path else None
        self.workspace_override = str(workspace_override) if workspace_override else None
        self.progress_url_override = progress_url_override
        config = self.get_config()
        self.store = StateStore(config.state_dir)

    def get_config(self) -> ManifestConfig:
        return load_manifest(
            self.manifest_path,
            workspace_override=self.workspace_override,
            progress_url_override=self.progress_url_override,
        )

    def _ensure_store_dir(self, config: ManifestConfig) -> None:
        if self.store.state_dir != config.state_dir:
            self.store = StateStore(config.state_dir)

    def get_progress_snapshot(self, *, bypass_cache: bool = False) -> dict[str, Any]:
        config = self.get_config()
        known_ids = discover_repo_ids(config)
        return poll_progress_feed(config, known_ids, bypass_cache=bypass_cache)

    def build_full_state(self) -> dict[str, Any]:
        config = self.get_config()
        self._ensure_store_dir(config)
        mode = self.store.get_mode()
        faults = self.store.list_faults()
        snapshots = self.store.list_snapshots()
        verdicts = self.store.list_verdicts()
        intents = self.store.list_intents(limit=50)

        known_ids = discover_repo_ids(config)
        progress_feed = poll_progress_feed(config, known_ids)
        otel_summary = summarize_otel(self.store, limit=40)

        collected = collect_portfolio(
            config,
            active_faults=faults,
            verdicts=verdicts,
            otel_by_repo=otel_summary["byRepo"],
            crew_by_repo=progress_feed.get("byRepo", {}),
        )
        portfolio = dict(collected["portfolio"])
        portfolio["snapshotDeltaPct"] = StateStore.compute_snapshot_delta_pct(
            int(portfolio["overallHealthPct"]), snapshots
        )

        laps = evaluate_laps(
            config,
            repos=collected["repos"],
            verdicts=verdicts,
            faults=faults,
        )
        portfolio["lapsPassed"] = sum(1 for lap in laps if lap["passed"])
        portfolio["lapsTotal"] = len(laps)

        workspace_info = dict(config.workspace_summary())
        workspace_info["repoCount"] = len(collected["repos"])

        public_otel = {
            "totalSpans": otel_summary["totalSpans"],
            "errorSpans": otel_summary["errorSpans"],
            "activeTraceCount": otel_summary["activeTraceCount"],
            "p95DurationMs": otel_summary["p95DurationMs"],
            "sources": otel_summary["sources"],
            "recentSpans": otel_summary["recentSpans"],
            "otelTraceHops": otel_summary["otelTraceHops"],
        }

        modules = config.modules

        return {
            "collectedAt": collected["collectedAt"],
            "mode": mode,
            "modules": modules,
            "workspace": workspace_info,
            "manifest": {
                "schemaVersion": config.schema_version,
                "projectTitle": config.project_title,
                "modules": modules,
                "otel": config.otel,
                "topography": config.topography,
                "wipCap": config.wip_cap,
                "guardrails": config.guardrails,
                "practiceOntologyRules": config.practice_ontology_rules,
                "laps": config.laps,
            },
            "portfolio": portfolio,
            "topography": collected["topography"],
            "repos": collected["repos"],
            "lineageLinks": collected["lineageLinks"],
            "similarityLinks": collected["similarityLinks"],
            "traceHops": collected["traceHops"],
            "quarantineRepos": collected["quarantineRepos"],
            "ontologyCoverage": collected["ontologyCoverage"],
            "assessmentSummary": collected["assessmentSummary"],
            "otel": public_otel,
            "progressFeed": progress_feed,
            "snapshots": snapshots,
            "verdicts": verdicts,
            "faults": faults,
            "intents": intents,
            "laps": laps,
        }


class HoloTopoHTTPServer(ThreadingHTTPServer):
    allow_reuse_address = True
    daemon_threads = True

    def __init__(
        self,
        server_address: tuple[str, int],
        handler_cls: type[BaseHTTPRequestHandler],
        context: HoloTopoAPIContext,
    ) -> None:
        self.context = context
        super().__init__(server_address, handler_cls)


class HoloTopoRequestHandler(BaseHTTPRequestHandler):
    server: HoloTopoHTTPServer

    def log_message(self, format: str, *args: Any) -> None:
        if os.environ.get("HOLOTOPO_HTTP_LOG") == "1":
            super().log_message(format, *args)

    def _send_json(self, status_code: int, payload: dict[str, Any]) -> None:
        encoded = json.dumps(payload, indent=None, separators=(",", ":")).encode("utf-8")
        self.send_response(status_code)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(encoded)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(encoded)

    def _read_json_body(self) -> dict[str, Any]:
        raw_len = self.headers.get("Content-Length", "0").strip()
        try:
            length = int(raw_len)
        except ValueError:
            raise ValueError("Invalid Content-Length header.")
        if length == 0:
            return {}
        if length > 4 * 1024 * 1024:
            raise ValueError("Request body too large.")
        raw = self.rfile.read(length)
        if not raw.strip():
            return {}
        try:
            parsed = json.loads(raw.decode("utf-8"))
        except (UnicodeDecodeError, json.JSONDecodeError) as exc:
            raise ValueError(f"Malformed JSON payload: {exc}") from exc
        if not isinstance(parsed, dict):
            raise ValueError("JSON body must be an object.")
        return parsed

    def _send_bytes(
        self,
        status_code: int,
        data: bytes,
        content_type: str,
        *,
        cache_control: str = "no-cache",
        head_only: bool = False,
    ) -> None:
        self.send_response(status_code)
        self.send_header("Content-Type", content_type)
        self.send_header("Content-Length", str(len(data)))
        self.send_header("Cache-Control", cache_control)
        self.end_headers()
        if not head_only:
            self.wfile.write(data)

    def _serve_static(self, raw_path: str, *, head_only: bool = False) -> None:
        """Serve built frontend/dist/ single-process with strict path-jail enforcement and live meta injection."""
        decoded_once = unquote(raw_path)
        decoded_twice = unquote(decoded_once)
        for variant in (raw_path, decoded_once, decoded_twice):
            if "\x00" in variant or "\\" in variant:
                self._send_json(
                    HTTPStatus.FORBIDDEN,
                    {
                        "status": "refused",
                        "code": "PATH_JAIL_VIOLATION",
                        "reason": "Invalid characters in static asset path.",
                    },
                )
                return
            segments = variant.split("/")
            if ".." in segments:
                self._send_json(
                    HTTPStatus.FORBIDDEN,
                    {
                        "status": "refused",
                        "code": "PATH_JAIL_VIOLATION",
                        "reason": "Path traversal outside frontend/dist/ is forbidden.",
                    },
                )
                return

        dist_dir = STATIC_DIST_DIR.resolve()
        index_file = (dist_dir / "index.html").resolve()
        if not index_file.is_relative_to(dist_dir) or not index_file.is_file():
            self._send_json(
                HTTPStatus.SERVICE_UNAVAILABLE,
                {
                    "status": "unavailable",
                    "code": "FRONTEND_NOT_BUILT",
                    "reason": "Build frontend first: npm --prefix frontend run build",
                },
            )
            return

        norm_route = (decoded_once.rstrip("/") or "/")
        rel_path = decoded_once.lstrip("/")
        if norm_route in SPA_KNOWN_ROUTES or rel_path == "":
            target = index_file
            cache_control = "no-cache"
        else:
            candidate = (dist_dir / rel_path).resolve()
            if not candidate.is_relative_to(dist_dir):
                self._send_json(
                    HTTPStatus.FORBIDDEN,
                    {
                        "status": "refused",
                        "code": "PATH_JAIL_VIOLATION",
                        "reason": "Static path escapes frontend/dist/ jail.",
                    },
                )
                return

            if candidate.is_file():
                target = candidate
                cache_control = (
                    "public, max-age=3600"
                    if rel_path.startswith("assets/")
                    else "no-cache"
                )
            elif PurePosixPath(rel_path).suffix == "":
                target = index_file
                cache_control = "no-cache"
            else:
                self._send_json(
                    HTTPStatus.NOT_FOUND,
                    {
                        "status": "error",
                        "code": "NOT_FOUND",
                        "reason": f"Static asset not found: /{rel_path}",
                    },
                )
                return

        suffix = target.suffix.lower()
        mime_type = (
            STATIC_MIME_TYPES.get(suffix)
            or mimetypes.guess_type(target.name)[0]
            or "application/octet-stream"
        )
        if target == index_file:
            html_text = target.read_text(encoding="utf-8")
            data = inject_live_runtime_meta(html_text).encode("utf-8")
        else:
            data = target.read_bytes()

        self._send_bytes(
            HTTPStatus.OK,
            data,
            mime_type,
            cache_control=cache_control,
            head_only=head_only,
        )

    def _serve_offline_guide(self, *, head_only: bool = False) -> None:
        docs_root = (REPO_ROOT / "docs").resolve()
        guide_file = OFFLINE_GUIDE_PATH.resolve()
        if not guide_file.is_relative_to(docs_root) or not guide_file.is_file():
            self._send_json(
                HTTPStatus.NOT_FOUND,
                {
                    "status": "error",
                    "code": "NOT_FOUND",
                    "reason": "Offline guide not found (docs/GUIDE.html).",
                },
            )
            return
        data = guide_file.read_bytes()
        self._send_bytes(
            HTTPStatus.OK,
            data,
            "text/html; charset=utf-8",
            cache_control="no-cache",
            head_only=head_only,
        )

    def do_HEAD(self) -> None:
        parsed = urlparse(self.path)
        raw_path = parsed.path or "/"
        norm_path = raw_path.rstrip("/") or "/"
        if norm_path == "/guide-offline":
            self._serve_offline_guide(head_only=True)
            return
        if (
            raw_path.startswith("/api/")
            or raw_path == "/api"
            or raw_path.startswith("/v1/")
            or raw_path == "/v1"
        ):
            self.send_response(HTTPStatus.OK)
            self.send_header("Content-Type", "application/json; charset=utf-8")
            self.send_header("Cache-Control", "no-store")
            self.end_headers()
            return
        self._serve_static(raw_path, head_only=True)

    def do_GET(self) -> None:
        parsed = urlparse(self.path)
        raw_path = parsed.path or "/"
        path = raw_path.rstrip("/") or "/"
        ctx = self.server.context

        if path == "/guide-offline":
            try:
                self._serve_offline_guide(head_only=False)
            except Exception as exc:
                self._send_json(
                    HTTPStatus.INTERNAL_SERVER_ERROR,
                    {"status": "error", "code": "INTERNAL_ERROR", "reason": str(exc)},
                )
            return

        if not (
            raw_path.startswith("/api/")
            or raw_path == "/api"
            or raw_path.startswith("/v1/")
            or raw_path == "/v1"
        ):
            try:
                self._serve_static(raw_path, head_only=False)
            except Exception as exc:
                self._send_json(
                    HTTPStatus.INTERNAL_SERVER_ERROR,
                    {"status": "error", "code": "INTERNAL_ERROR", "reason": str(exc)},
                )
            return

        try:
            if path == "/api/health":
                config = ctx.get_config()
                self._send_json(
                    HTTPStatus.OK,
                    {
                        "status": "ok",
                        "service": "holotopo-api",
                        "version": HOLOTOPO_VERSION,
                        "schemaVersion": config.schema_version,
                        "mode": ctx.store.get_mode(),
                        "modules": config.modules,
                        "workspace": config.workspace_summary(),
                        "otelPath": config.otel["otlpHttpPath"],
                        "timestamp": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
                    },
                )
                return

            if path == "/api/state":
                self._send_json(HTTPStatus.OK, ctx.build_full_state())
                return

            if path == "/api/snapshots":
                state = ctx.build_full_state()
                self._send_json(
                    HTTPStatus.OK,
                    {
                        "snapshots": state["snapshots"],
                        "snapshotDeltaPct": state["portfolio"]["snapshotDeltaPct"],
                    },
                )
                return

            if path == "/api/laps":
                state = ctx.build_full_state()
                self._send_json(
                    HTTPStatus.OK,
                    {
                        "laps": state["laps"],
                        "lapsPassed": state["portfolio"]["lapsPassed"],
                        "lapsTotal": state["portfolio"]["lapsTotal"],
                    },
                )
                return

            if path == "/api/otel/traces":
                qs = parse_qs(parsed.query)
                repo_id = (qs.get("repoId") or [None])[0]
                raw_limit = (qs.get("limit") or ["50"])[0]
                try:
                    limit = max(1, min(500, int(raw_limit)))
                except ValueError:
                    limit = 50
                summary = summarize_otel(ctx.store, repo_id=repo_id, limit=limit)
                self._send_json(
                    HTTPStatus.OK,
                    {
                        "summary": {
                            "totalSpans": summary["totalSpans"],
                            "errorSpans": summary["errorSpans"],
                            "activeTraceCount": summary["activeTraceCount"],
                            "p95DurationMs": summary["p95DurationMs"],
                            "sources": summary["sources"],
                            "byRepo": summary["byRepo"],
                        },
                        "spans": summary["recentSpans"],
                        "traceHops": summary["traceHops"],
                    },
                )
                return

            if path == "/api/progress":
                qs = parse_qs(parsed.query)
                bypass = (qs.get("refresh") or ["0"])[0] in ("1", "true", "yes")
                self._send_json(HTTPStatus.OK, ctx.get_progress_snapshot(bypass_cache=bypass))
                return

            if path == "/api/quarantine/diff":
                qs = parse_qs(parsed.query)
                repo_id = (qs.get("repoId") or [""])[0]
                try:
                    diff_payload = export_quarantine_patch(ctx.get_config(), repo_id)
                    self._send_json(HTTPStatus.OK, diff_payload)
                except PathJailError as exc:
                    self._send_json(
                        HTTPStatus.FORBIDDEN,
                        {"status": "refused", "code": "PATH_JAIL_VIOLATION", "reason": str(exc)},
                    )
                except ValueError as exc:
                    self._send_json(
                        HTTPStatus.BAD_REQUEST,
                        {"status": "refused", "code": "VALIDATION_ERROR", "reason": str(exc)},
                    )
                return

            self._send_json(
                HTTPStatus.NOT_FOUND,
                {"status": "error", "code": "NOT_FOUND", "reason": f"Unknown route: {path}"},
            )
        except Exception as exc:
            self._send_json(
                HTTPStatus.INTERNAL_SERVER_ERROR,
                {"status": "error", "code": "INTERNAL_ERROR", "reason": str(exc)},
            )

    def do_POST(self) -> None:
        path = urlparse(self.path).path.rstrip("/") or "/"
        ctx = self.server.context

        try:
            body = self._read_json_body()
        except ValueError as exc:
            self._send_json(
                HTTPStatus.BAD_REQUEST,
                {"status": "refused", "code": "INVALID_JSON", "reason": str(exc)},
            )
            return

        # Standard OTLP/HTTP JSON receiver (passive telemetry — allowed in BOTH observe AND 3am mode).
        if path in ("/v1/traces", "/api/otel/traces"):
            config = ctx.get_config()
            if not config.otel["enabled"]:
                self._send_json(
                    HTTPStatus.SERVICE_UNAVAILABLE,
                    {
                        "status": "refused",
                        "code": "OTEL_DISABLED",
                        "reason": "OTLP receiver is disabled.",
                    },
                )
                return
            try:
                known_ids = discover_repo_ids(config)
                result = ingest_otlp_json(
                    ctx.store,
                    body,
                    known_ids,
                    default_source="otlp_direct",
                    max_stored_spans=int(config.otel["maxStoredSpans"]),
                )
                self._send_json(HTTPStatus.OK, result)
            except ValueError as exc:
                self._send_json(
                    HTTPStatus.BAD_REQUEST,
                    {"status": "refused", "code": "INVALID_OTLP", "reason": str(exc)},
                )
            except Exception as exc:
                self._send_json(
                    HTTPStatus.INTERNAL_SERVER_ERROR,
                    {"status": "error", "code": "INTERNAL_ERROR", "reason": str(exc)},
                )
            return

        # Read-only Tier-C patch export: allowed even in 3 AM mode (zero mutations, strictly path-jailed).
        if path == "/api/quarantine/diff":
            try:
                diff_payload = export_quarantine_patch(
                    ctx.get_config(), str(body.get("repoId", ""))
                )
                self._send_json(HTTPStatus.OK, diff_payload)
            except PathJailError as exc:
                self._send_json(
                    HTTPStatus.FORBIDDEN,
                    {"status": "refused", "code": "PATH_JAIL_VIOLATION", "reason": str(exc)},
                )
            except ValueError as exc:
                self._send_json(
                    HTTPStatus.BAD_REQUEST,
                    {"status": "refused", "code": "VALIDATION_ERROR", "reason": str(exc)},
                )
            except Exception as exc:
                self._send_json(
                    HTTPStatus.INTERNAL_SERVER_ERROR,
                    {"status": "error", "code": "INTERNAL_ERROR", "reason": str(exc)},
                )
            return

        # POST /api/mode is always permitted so operators can enter or leave 3 AM lock.
        if path == "/api/mode":
            intent = ctx.store.begin_intent(action="set_mode", repo_id=None, payload=body)
            try:
                new_mode = ctx.store.set_mode(str(body.get("mode", "")))
                final_intent = ctx.store.finalize_intent(
                    intent["id"], status="accepted", reason=f"Switched posture to {new_mode}"
                )
                self._send_json(
                    HTTPStatus.OK,
                    {
                        "status": "accepted",
                        "mode": new_mode,
                        "intent": final_intent,
                        "state": ctx.build_full_state(),
                    },
                )
            except ValueError as exc:
                final_intent = ctx.store.finalize_intent(
                    intent["id"], status="refused", reason=str(exc)
                )
                self._send_json(
                    HTTPStatus.BAD_REQUEST,
                    {
                        "status": "refused",
                        "code": "VALIDATION_ERROR",
                        "reason": str(exc),
                        "intent": final_intent,
                    },
                )
            return

        route_actions = {
            "/api/snapshots": ("create_snapshot", None),
            "/api/verdicts": ("record_verdict", body.get("repoId")),
            "/api/actions/selfcap-fix": (
                f"selfcap_fix:{body.get('action', '')}",
                body.get("repoId"),
            ),
            "/api/actions/fault": (
                f"fault:{body.get('op', '')}:{body.get('faultType', '')}",
                body.get("repoId"),
            ),
            "/api/sandbox/reset": ("sandbox_reset", None),
            "/api/quarantine/clone": ("quarantine_clone", body.get("repoId")),
            "/api/quarantine/fix": (
                f"quarantine_fix:{body.get('action', '')}",
                body.get("repoId"),
            ),
            "/api/quarantine/discard": ("quarantine_discard", body.get("repoId")),
        }

        if path not in route_actions:
            self._send_json(
                HTTPStatus.NOT_FOUND,
                {"status": "error", "code": "NOT_FOUND", "reason": f"Unknown route: {path}"},
            )
            return

        action_name, repo_id = route_actions[path]
        repo_id_str = str(repo_id) if repo_id is not None else None

        # Step 1: Durable Pre-Write Intent BEFORE checking 3 AM lock or executing side effects.
        intent = ctx.store.begin_intent(action=action_name, repo_id=repo_id_str, payload=body)

        # Step 2: Backend-enforced 3 AM Lock (HTTP 423 Locked).
        if ctx.store.get_mode() == "3am" and body.get("unlock3am") is not True:
            reason = (
                "Locked in 3 AM posture: mutating actions require switching to Observe mode "
                "(or passing unlock3am=true)."
            )
            final_intent = ctx.store.finalize_intent(intent["id"], status="refused", reason=reason)
            self._send_json(
                HTTPStatus.LOCKED,
                {
                    "status": "refused",
                    "code": "LOCKED_3AM",
                    "reason": reason,
                    "intent": final_intent,
                },
            )
            return

        # Step 3: Execute bounded mutation.
        config = ctx.get_config()
        started_perf = time.perf_counter()
        try:
            effect: dict[str, Any]
            if path == "/api/snapshots":
                if not config.is_sandbox_workspace:
                    raise PathJailError(
                        "External workspace is in read-only Observe mode; snapshot writes are disabled."
                    )
                collected = collect_portfolio(
                    config,
                    active_faults=ctx.store.list_faults(),
                    verdicts=ctx.store.list_verdicts(),
                )
                snap = ctx.store.create_snapshot(
                    collected=collected,
                    label=str(body.get("label", "")) if body.get("label") is not None else None,
                )
                effect = {"snapshot": snap}
                summary_reason = (
                    f"Recorded snapshot #{snap['id']} ({snap['overallHealthPct']}% health)"
                )
                final_intent = ctx.store.finalize_intent(
                    intent["id"], status="accepted", reason=summary_reason
                )
                if config.otel["enabled"] and config.otel["emitInternalScanSpans"]:
                    emit_internal_scan_span(
                        ctx.store,
                        operation="snapshot.capture",
                        known_repo_ids=discover_repo_ids(config),
                        duration_ms=(time.perf_counter() - started_perf) * 1000.0,
                        attributes={
                            "snapshot.id": snap["id"],
                            "health.pct": snap["overallHealthPct"],
                        },
                        max_stored_spans=int(config.otel["maxStoredSpans"]),
                    )

            elif path == "/api/verdicts":
                raw_sup = body.get("supersedesId")
                supersedes_id: int | None
                if raw_sup in (None, ""):
                    supersedes_id = None
                else:
                    try:
                        supersedes_id = int(raw_sup)
                    except (TypeError, ValueError) as exc:
                        raise ValueError("supersedesId must be an integer.") from exc
                effect = execute_record_verdict(
                    config,
                    ctx.store,
                    repo_id=str(body.get("repoId", "")),
                    action=str(body.get("action", "")),
                    rationale=str(body.get("rationale", "")),
                    supersedes_id=supersedes_id,
                )
                v = effect["verdict"]
                summary_reason = f"Appended verdict #{v['id']} ({v['action']}) on {v['repoId']}"
                final_intent = ctx.store.finalize_intent(
                    intent["id"], status="accepted", reason=summary_reason
                )

            elif path == "/api/actions/selfcap-fix":
                effect = execute_selfcap_fix(
                    config,
                    repo_id=str(body.get("repoId", "")),
                    action=str(body.get("action", "")),
                    target_path=body.get("targetPath"),
                )
                summary_reason = f"Applied {effect['action']} on {effect['repoId']}"
                final_intent = ctx.store.finalize_intent(
                    intent["id"], status="accepted", reason=summary_reason
                )

            elif path == "/api/actions/fault":
                effect = execute_fault_action(
                    config,
                    ctx.store,
                    op=str(body.get("op", "")),
                    repo_id=str(body.get("repoId", "")),
                    fault_type=str(body.get("faultType", "")),
                    worker_stopped=bool(body.get("workerStopped", False)),
                    rationale=str(body.get("rationale", "")),
                )
                f = effect["fault"]
                summary_reason = (
                    f"Fault {effect['op']} '{f['faultType']}' on {f['repoId']} -> {f['status']}"
                )
                final_intent = ctx.store.finalize_intent(
                    intent["id"], status="accepted", reason=summary_reason
                )

            elif path == "/api/quarantine/clone":
                effect = clone_to_quarantine(config, str(body.get("repoId", "")))
                summary_reason = (
                    f"Cloned {effect['repoId']} to {effect['pathLabel']} (source untouched)"
                )
                final_intent = ctx.store.finalize_intent(
                    intent["id"], status="accepted", reason=summary_reason
                )
                if config.otel["enabled"] and config.otel["emitInternalScanSpans"]:
                    emit_internal_scan_span(
                        ctx.store,
                        operation="quarantine.clone",
                        known_repo_ids=discover_repo_ids(config),
                        repo_id=effect["repoId"],
                        duration_ms=(time.perf_counter() - started_perf) * 1000.0,
                        max_stored_spans=int(config.otel["maxStoredSpans"]),
                    )

            elif path == "/api/quarantine/fix":
                effect = apply_quarantine_fix(
                    config,
                    repo_id=str(body.get("repoId", "")),
                    action=str(body.get("action", "")),
                    target_path=body.get("targetPath"),
                )
                summary_reason = (
                    f"Applied quarantine fix {effect['action']} inside {effect['pathLabel']}"
                )
                final_intent = ctx.store.finalize_intent(
                    intent["id"], status="accepted", reason=summary_reason
                )
                if config.otel["enabled"] and config.otel["emitInternalScanSpans"]:
                    emit_internal_scan_span(
                        ctx.store,
                        operation=f"quarantine.fix.{effect['action']}",
                        known_repo_ids=discover_repo_ids(config),
                        repo_id=effect["repoId"],
                        duration_ms=(time.perf_counter() - started_perf) * 1000.0,
                        max_stored_spans=int(config.otel["maxStoredSpans"]),
                    )

            elif path == "/api/quarantine/discard":
                effect = discard_quarantine(config, str(body.get("repoId", "")))
                summary_reason = f"Discarded quarantine clone for {effect['repoId']}"
                final_intent = ctx.store.finalize_intent(
                    intent["id"], status="accepted", reason=summary_reason
                )
                if config.otel["enabled"] and config.otel["emitInternalScanSpans"]:
                    emit_internal_scan_span(
                        ctx.store,
                        operation="quarantine.discard",
                        known_repo_ids=discover_repo_ids(config),
                        repo_id=effect["repoId"],
                        duration_ms=(time.perf_counter() - started_perf) * 1000.0,
                        max_stored_spans=int(config.otel["maxStoredSpans"]),
                    )

            elif path == "/api/sandbox/reset":
                if not config.is_sandbox_workspace:
                    raise PathJailError(
                        "Refusing sandbox reset when workspaceRoot is outside sandbox/repos."
                    )
                reset_summary = seed_sandbox(config.manifest_path, reset=True)
                ctx.store = StateStore(config.state_dir)
                fresh_intent = ctx.store.begin_intent(
                    action="sandbox_reset", repo_id=None, payload={"reset": True}
                )
                final_intent = ctx.store.finalize_intent(
                    fresh_intent["id"],
                    status="accepted",
                    reason=f"Reset {reset_summary['repoCount']} synthetic repos and baseline snapshot",
                )
                effect = reset_summary

            else:
                raise ValueError(f"Unhandled route: {path}")

            self._send_json(
                HTTPStatus.OK,
                {
                    "status": "accepted",
                    "effect": effect,
                    "intent": final_intent,
                    "state": ctx.build_full_state(),
                },
            )

        except PathJailError as exc:
            final_intent = ctx.store.finalize_intent(
                intent["id"], status="refused", reason=str(exc)
            )
            self._send_json(
                HTTPStatus.FORBIDDEN,
                {
                    "status": "refused",
                    "code": "PATH_JAIL_VIOLATION",
                    "reason": str(exc),
                    "intent": final_intent,
                },
            )
        except ValueError as exc:
            final_intent = ctx.store.finalize_intent(
                intent["id"], status="refused", reason=str(exc)
            )
            self._send_json(
                HTTPStatus.BAD_REQUEST,
                {
                    "status": "refused",
                    "code": "VALIDATION_ERROR",
                    "reason": str(exc),
                    "intent": final_intent,
                },
            )
        except Exception as exc:
            final_intent = ctx.store.finalize_intent(
                intent["id"], status="uncertain", reason=str(exc)
            )
            self._send_json(
                HTTPStatus.INTERNAL_SERVER_ERROR,
                {
                    "status": "uncertain",
                    "code": "EXECUTION_UNCERTAIN",
                    "reason": str(exc),
                    "intent": final_intent,
                },
            )


def create_server(
    *,
    manifest_path: str | Path | None = None,
    workspace_override: str | Path | None = None,
    progress_url_override: str | None = None,
    host: str | None = None,
    port: int | None = None,
) -> HoloTopoHTTPServer:
    context = HoloTopoAPIContext(
        manifest_path=manifest_path,
        workspace_override=workspace_override,
        progress_url_override=progress_url_override,
    )
    config = context.get_config()
    bind_host = host or config.api_host or "127.0.0.1"
    if port is not None:
        bind_port = int(port)
    else:
        env_port = os.environ.get("HOLOTOPO_API_PORT")
        bind_port = int(env_port) if env_port else config.api_default_port
    return HoloTopoHTTPServer((bind_host, bind_port), HoloTopoRequestHandler, context)


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Run the HoloTopo stdlib HTTP API server.")
    parser.add_argument(
        "--host", default=None, help="Bind host (default from manifest: 127.0.0.1)."
    )
    parser.add_argument(
        "--port",
        type=int,
        default=None,
        help="Bind port (default: HOLOTOPO_API_PORT or manifest api.defaultPort).",
    )
    parser.add_argument(
        "--manifest",
        default=None,
        help="Optional path to holotopo.manifest.json or local binding manifest.",
    )
    parser.add_argument(
        "--workspace",
        default=None,
        help="Optional local workspace folder override (auto-enables Tier-A Read-Only Observe mode).",
    )
    parser.add_argument(
        "--progress-url",
        default=None,
        help="Optional live progressFeed JSON URL (overrides HOLOTOPO_PROGRESS_URL and enables feed).",
    )
    args = parser.parse_args(argv)

    server = create_server(
        manifest_path=args.manifest,
        workspace_override=args.workspace,
        progress_url_override=args.progress_url,
        host=args.host,
        port=args.port,
    )
    host, port = server.server_address
    print(f"HoloTopo API listening on http://{host}:{port}", flush=True)
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass
    finally:
        server.server_close()
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
