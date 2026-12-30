"""SQLite WAL durable state store, pre-write intent ledger, immutable verdicts, OTel spans, and Lap grader."""

from __future__ import annotations

import json
import sqlite3
import threading
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

from .manifest import ManifestConfig

VALID_MODES = frozenset({"observe", "3am"})
VALID_INTENT_STATUSES = frozenset({"pending", "accepted", "refused", "uncertain"})
VALID_OTEL_STATUSES = frozenset({"OK", "ERROR", "UNSET"})
VALID_OTEL_SOURCES = frozenset({"otlp_direct", "internal_scan"})


def _utc_now_iso() -> str:
    return datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")


SCHEMA_SQL = """
CREATE TABLE IF NOT EXISTS runtime_state (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL,
    updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS snapshots (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    created_at TEXT NOT NULL,
    label TEXT NOT NULL,
    overall_health_pct INTEGER NOT NULL,
    passing_guardrails INTEGER NOT NULL,
    total_guardrails INTEGER NOT NULL,
    active_fault_count INTEGER NOT NULL,
    repo_scores_json TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS write_intents (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    created_at TEXT NOT NULL,
    action TEXT NOT NULL,
    repo_id TEXT,
    payload_json TEXT NOT NULL,
    status TEXT NOT NULL CHECK(status IN ('pending', 'accepted', 'refused', 'uncertain')),
    reason TEXT NOT NULL DEFAULT '',
    completed_at TEXT
);

CREATE TABLE IF NOT EXISTS verdicts (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    created_at TEXT NOT NULL,
    repo_id TEXT NOT NULL,
    action TEXT NOT NULL,
    rationale TEXT NOT NULL,
    supersedes_id INTEGER REFERENCES verdicts(id)
);

CREATE TRIGGER IF NOT EXISTS verdicts_no_update
BEFORE UPDATE ON verdicts
BEGIN
    SELECT RAISE(ABORT, 'verdicts table is append-only; supersede via supersedes_id');
END;

CREATE TRIGGER IF NOT EXISTS verdicts_no_delete
BEFORE DELETE ON verdicts
BEGIN
    SELECT RAISE(ABORT, 'verdicts table is append-only; deletion is forbidden');
END;

CREATE TABLE IF NOT EXISTS faults (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    repo_id TEXT NOT NULL,
    fault_type TEXT NOT NULL,
    status TEXT NOT NULL CHECK(status IN ('active', 'resolved')),
    injected_at TEXT NOT NULL,
    resolved_at TEXT,
    worker_stopped INTEGER NOT NULL DEFAULT 0,
    rationale TEXT NOT NULL DEFAULT ''
);

CREATE TABLE IF NOT EXISTS otel_spans (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    trace_id TEXT NOT NULL,
    span_id TEXT NOT NULL,
    parent_span_id TEXT NOT NULL DEFAULT '',
    service_name TEXT NOT NULL,
    repo_id TEXT,
    operation TEXT NOT NULL,
    status_code TEXT NOT NULL CHECK(status_code IN ('OK', 'ERROR', 'UNSET')),
    duration_ms REAL NOT NULL DEFAULT 0.0,
    started_at TEXT NOT NULL,
    source TEXT NOT NULL CHECK(source IN ('otlp_direct', 'internal_scan')),
    attributes_json TEXT NOT NULL DEFAULT '{}'
);

CREATE INDEX IF NOT EXISTS idx_otel_spans_started ON otel_spans(started_at, id);
CREATE INDEX IF NOT EXISTS idx_otel_spans_repo ON otel_spans(repo_id);
"""


class StateStore:
    """Thread-safe SQLite WAL store using BEGIN IMMEDIATE for every write."""

    def __init__(self, state_dir: Path | str) -> None:
        self.state_dir = Path(state_dir).resolve()
        self.state_dir.mkdir(parents=True, exist_ok=True)
        self.db_path = self.state_dir / "holotopo.sqlite3"
        self._lock = threading.RLock()
        self.ensure_schema()

    def _connect(self) -> sqlite3.Connection:
        conn = sqlite3.connect(
            str(self.db_path),
            timeout=10.0,
            isolation_level=None,
            check_same_thread=False,
        )
        conn.row_factory = sqlite3.Row
        conn.execute("PRAGMA journal_mode=WAL;")
        conn.execute("PRAGMA busy_timeout=5000;")
        conn.execute("PRAGMA foreign_keys=ON;")
        return conn

    def ensure_schema(self) -> None:
        with self._lock:
            self.state_dir.mkdir(parents=True, exist_ok=True)
            conn = self._connect()
            try:
                conn.executescript(SCHEMA_SQL)
                conn.execute("BEGIN IMMEDIATE;")
                conn.execute(
                    "INSERT OR IGNORE INTO runtime_state (key, value, updated_at) "
                    "VALUES ('mode', 'observe', ?)",
                    (_utc_now_iso(),),
                )
                conn.execute("COMMIT;")
            except Exception:
                try:
                    conn.execute("ROLLBACK;")
                except sqlite3.Error:
                    pass
                raise
            finally:
                conn.close()

    def reset_database(self) -> None:
        """Delete SQLite files cleanly and recreate empty WAL schema."""
        with self._lock:
            for suffix in ("", "-wal", "-shm"):
                candidate = Path(f"{self.db_path}{suffix}")
                if candidate.exists():
                    candidate.unlink()
            self.ensure_schema()

    # --- Runtime posture mode ---

    def get_mode(self) -> str:
        with self._lock:
            conn = self._connect()
            try:
                row = conn.execute(
                    "SELECT value FROM runtime_state WHERE key = 'mode'"
                ).fetchone()
                mode = str(row["value"]) if row else "observe"
                return mode if mode in VALID_MODES else "observe"
            finally:
                conn.close()

    def set_mode(self, mode: str) -> str:
        normalized = mode.strip().lower()
        if normalized not in VALID_MODES:
            raise ValueError(f"Unsupported mode '{mode}'. Expected 'observe' or '3am'.")
        now = _utc_now_iso()
        with self._lock:
            conn = self._connect()
            try:
                conn.execute("BEGIN IMMEDIATE;")
                conn.execute(
                    "INSERT INTO runtime_state (key, value, updated_at) "
                    "VALUES ('mode', ?, ?) "
                    "ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at",
                    (normalized, now),
                )
                conn.execute("COMMIT;")
                return normalized
            except Exception:
                conn.execute("ROLLBACK;")
                raise
            finally:
                conn.close()

    # --- Durable Pre-Write Intents ---

    def begin_intent(
        self,
        *,
        action: str,
        repo_id: str | None = None,
        payload: dict[str, Any] | None = None,
    ) -> dict[str, Any]:
        now = _utc_now_iso()
        payload_json = json.dumps(payload or {}, sort_keys=True)
        with self._lock:
            conn = self._connect()
            try:
                conn.execute("BEGIN IMMEDIATE;")
                cur = conn.execute(
                    "INSERT INTO write_intents "
                    "(created_at, action, repo_id, payload_json, status, reason, completed_at) "
                    "VALUES (?, ?, ?, ?, 'pending', '', NULL)",
                    (now, action, repo_id, payload_json),
                )
                intent_id = int(cur.lastrowid)
                conn.execute("COMMIT;")
                row = conn.execute(
                    "SELECT * FROM write_intents WHERE id = ?", (intent_id,)
                ).fetchone()
                return self._format_intent(row)
            except Exception:
                conn.execute("ROLLBACK;")
                raise
            finally:
                conn.close()

    def finalize_intent(
        self,
        intent_id: int,
        *,
        status: str,
        reason: str = "",
    ) -> dict[str, Any]:
        if status not in VALID_INTENT_STATUSES:
            raise ValueError(f"Invalid intent status: {status}")
        now = _utc_now_iso()
        with self._lock:
            conn = self._connect()
            try:
                conn.execute("BEGIN IMMEDIATE;")
                conn.execute(
                    "UPDATE write_intents SET status = ?, reason = ?, completed_at = ? WHERE id = ?",
                    (status, reason, now, intent_id),
                )
                conn.execute("COMMIT;")
                row = conn.execute(
                    "SELECT * FROM write_intents WHERE id = ?", (intent_id,)
                ).fetchone()
                return self._format_intent(row)
            except Exception:
                conn.execute("ROLLBACK;")
                raise
            finally:
                conn.close()

    def list_intents(self, limit: int = 50) -> list[dict[str, Any]]:
        with self._lock:
            conn = self._connect()
            try:
                rows = conn.execute(
                    "SELECT * FROM write_intents ORDER BY id DESC LIMIT ?", (limit,)
                ).fetchall()
                return [self._format_intent(r) for r in rows]
            finally:
                conn.close()

    @staticmethod
    def _format_intent(row: sqlite3.Row) -> dict[str, Any]:
        return {
            "id": int(row["id"]),
            "createdAt": str(row["created_at"]),
            "action": str(row["action"]),
            "repoId": row["repo_id"],
            "payload": json.loads(row["payload_json"]) if row["payload_json"] else {},
            "status": str(row["status"]),
            "reason": str(row["reason"]),
            "completedAt": row["completed_at"],
        }

    # --- Snapshots ---

    def create_snapshot(
        self,
        *,
        collected: dict[str, Any],
        label: str | None = None,
    ) -> dict[str, Any]:
        portfolio = collected["portfolio"]
        repos = collected["repos"]
        repo_scores = {r["id"]: int(r["healthPct"]) for r in repos}
        now = _utc_now_iso()
        clean_label = (label or "").strip() or f"Snapshot {now}"
        with self._lock:
            conn = self._connect()
            try:
                conn.execute("BEGIN IMMEDIATE;")
                cur = conn.execute(
                    "INSERT INTO snapshots "
                    "(created_at, label, overall_health_pct, passing_guardrails, total_guardrails, "
                    " active_fault_count, repo_scores_json) "
                    "VALUES (?, ?, ?, ?, ?, ?, ?)",
                    (
                        now,
                        clean_label,
                        int(portfolio["overallHealthPct"]),
                        int(portfolio["passingGuardrails"]),
                        int(portfolio["totalGuardrails"]),
                        int(portfolio["activeFaultCount"]),
                        json.dumps(repo_scores, sort_keys=True),
                    ),
                )
                snap_id = int(cur.lastrowid)
                conn.execute("COMMIT;")
                row = conn.execute("SELECT * FROM snapshots WHERE id = ?", (snap_id,)).fetchone()
                return self._format_snapshot(row)
            except Exception:
                conn.execute("ROLLBACK;")
                raise
            finally:
                conn.close()

    def list_snapshots(self) -> list[dict[str, Any]]:
        with self._lock:
            conn = self._connect()
            try:
                rows = conn.execute("SELECT * FROM snapshots ORDER BY id ASC").fetchall()
                return [self._format_snapshot(r) for r in rows]
            finally:
                conn.close()

    @staticmethod
    def _format_snapshot(row: sqlite3.Row) -> dict[str, Any]:
        return {
            "id": int(row["id"]),
            "createdAt": str(row["created_at"]),
            "label": str(row["label"]),
            "overallHealthPct": int(row["overall_health_pct"]),
            "passingGuardrails": int(row["passing_guardrails"]),
            "totalGuardrails": int(row["total_guardrails"]),
            "activeFaultCount": int(row["active_fault_count"]),
            "repoScores": json.loads(row["repo_scores_json"]) if row["repo_scores_json"] else {},
        }

    @staticmethod
    def compute_snapshot_delta_pct(
        current_health_pct: int, snapshots: list[dict[str, Any]]
    ) -> int:
        if not snapshots:
            return 0
        latest = int(snapshots[-1]["overallHealthPct"])
        if current_health_pct != latest:
            return current_health_pct - latest
        if len(snapshots) >= 2:
            prior = int(snapshots[-2]["overallHealthPct"])
            return latest - prior
        return 0

    # --- Append-only Verdicts ---

    def append_verdict(
        self,
        *,
        repo_id: str,
        action: str,
        rationale: str,
        supersedes_id: int | None = None,
    ) -> dict[str, Any]:
        clean_repo = repo_id.strip()
        clean_action = action.strip()
        clean_rationale = rationale.strip()
        if not clean_repo:
            raise ValueError("repoId is required.")
        if not clean_action:
            raise ValueError("Verdict action is required.")
        if not clean_rationale:
            raise ValueError("Verdict rationale is required.")

        now = _utc_now_iso()
        with self._lock:
            conn = self._connect()
            try:
                conn.execute("BEGIN IMMEDIATE;")
                if supersedes_id is not None:
                    prior = conn.execute(
                        "SELECT id, repo_id FROM verdicts WHERE id = ?", (int(supersedes_id),)
                    ).fetchone()
                    if prior is None:
                        raise ValueError(f"supersedesId #{supersedes_id} does not exist.")
                    if str(prior["repo_id"]) != clean_repo:
                        raise ValueError(
                            f"supersedesId #{supersedes_id} belongs to repo '{prior['repo_id']}', "
                            f"not '{clean_repo}'."
                        )
                cur = conn.execute(
                    "INSERT INTO verdicts (created_at, repo_id, action, rationale, supersedes_id) "
                    "VALUES (?, ?, ?, ?, ?)",
                    (
                        now,
                        clean_repo,
                        clean_action,
                        clean_rationale,
                        int(supersedes_id) if supersedes_id is not None else None,
                    ),
                )
                verdict_id = int(cur.lastrowid)
                conn.execute("COMMIT;")
            except Exception:
                conn.execute("ROLLBACK;")
                raise
            finally:
                conn.close()

        for v in self.list_verdicts():
            if v["id"] == verdict_id:
                return v
        raise RuntimeError(f"Inserted verdict #{verdict_id} not found.")

    def list_verdicts(self) -> list[dict[str, Any]]:
        with self._lock:
            conn = self._connect()
            try:
                rows = conn.execute("SELECT * FROM verdicts ORDER BY id ASC").fetchall()
            finally:
                conn.close()

        superseded_by: dict[int, list[int]] = {}
        for row in rows:
            sid = row["supersedes_id"]
            if sid is not None:
                superseded_by.setdefault(int(sid), []).append(int(row["id"]))

        result: list[dict[str, Any]] = []
        for row in rows:
            vid = int(row["id"])
            children = superseded_by.get(vid, [])
            result.append(
                {
                    "id": vid,
                    "createdAt": str(row["created_at"]),
                    "repoId": str(row["repo_id"]),
                    "action": str(row["action"]),
                    "rationale": str(row["rationale"]),
                    "supersedesId": int(row["supersedes_id"])
                    if row["supersedes_id"] is not None
                    else None,
                    "supersededByIds": children,
                    "isSuperseded": len(children) > 0,
                }
            )
        return result

    # --- Faults ---

    def inject_fault(
        self,
        *,
        repo_id: str,
        fault_type: str,
        rationale: str = "",
    ) -> dict[str, Any]:
        clean_repo = repo_id.strip()
        clean_type = fault_type.strip()
        if not clean_repo or not clean_type:
            raise ValueError("repoId and faultType are required to inject a fault.")
        now = _utc_now_iso()
        with self._lock:
            conn = self._connect()
            try:
                conn.execute("BEGIN IMMEDIATE;")
                existing = conn.execute(
                    "SELECT * FROM faults WHERE repo_id = ? AND fault_type = ? AND status = 'active'",
                    (clean_repo, clean_type),
                ).fetchone()
                if existing is not None:
                    conn.execute("COMMIT;")
                    return self._format_fault(existing)
                cur = conn.execute(
                    "INSERT INTO faults "
                    "(repo_id, fault_type, status, injected_at, resolved_at, worker_stopped, rationale) "
                    "VALUES (?, ?, 'active', ?, NULL, 0, ?)",
                    (clean_repo, clean_type, now, rationale.strip()),
                )
                fid = int(cur.lastrowid)
                conn.execute("COMMIT;")
                row = conn.execute("SELECT * FROM faults WHERE id = ?", (fid,)).fetchone()
                return self._format_fault(row)
            except Exception:
                conn.execute("ROLLBACK;")
                raise
            finally:
                conn.close()

    def resolve_fault(
        self,
        *,
        repo_id: str,
        fault_type: str,
        worker_stopped: bool,
        rationale: str,
    ) -> dict[str, Any]:
        clean_repo = repo_id.strip()
        clean_type = fault_type.strip()
        clean_rationale = rationale.strip()
        if not clean_repo or not clean_type:
            raise ValueError("repoId and faultType are required to resolve a fault.")
        if clean_type == "stale_lease" and not worker_stopped:
            raise ValueError(
                "Refusing stale_lease resolution: explicit workerStopped=true confirmation is required."
            )
        if not clean_rationale:
            raise ValueError(
                "Refusing fault resolution: a non-empty dated rationale is required."
            )

        now = _utc_now_iso()
        with self._lock:
            conn = self._connect()
            try:
                conn.execute("BEGIN IMMEDIATE;")
                active = conn.execute(
                    "SELECT * FROM faults "
                    "WHERE repo_id = ? AND fault_type = ? AND status = 'active' "
                    "ORDER BY id DESC LIMIT 1",
                    (clean_repo, clean_type),
                ).fetchone()
                if active is None:
                    raise ValueError(
                        f"No active '{clean_type}' fault found on repository '{clean_repo}'."
                    )
                fid = int(active["id"])
                conn.execute(
                    "UPDATE faults "
                    "SET status = 'resolved', resolved_at = ?, worker_stopped = ?, rationale = ? "
                    "WHERE id = ?",
                    (now, 1 if worker_stopped else 0, clean_rationale, fid),
                )
                conn.execute("COMMIT;")
                row = conn.execute("SELECT * FROM faults WHERE id = ?", (fid,)).fetchone()
                return self._format_fault(row)
            except Exception:
                conn.execute("ROLLBACK;")
                raise
            finally:
                conn.close()

    def list_faults(self) -> list[dict[str, Any]]:
        with self._lock:
            conn = self._connect()
            try:
                rows = conn.execute("SELECT * FROM faults ORDER BY id DESC").fetchall()
                return [self._format_fault(r) for r in rows]
            finally:
                conn.close()

    @staticmethod
    def _format_fault(row: sqlite3.Row) -> dict[str, Any]:
        return {
            "id": int(row["id"]),
            "repoId": str(row["repo_id"]),
            "faultType": str(row["fault_type"]),
            "status": str(row["status"]),
            "injectedAt": str(row["injected_at"]),
            "resolvedAt": row["resolved_at"],
            "workerStopped": bool(row["worker_stopped"]),
            "rationale": str(row["rationale"]),
        }

    # --- OpenTelemetry Spans ---

    def insert_otel_spans(
        self,
        spans: list[dict[str, Any]],
        *,
        max_stored_spans: int = 2000,
    ) -> int:
        if not spans:
            return 0
        cap = max(1, int(max_stored_spans))
        with self._lock:
            conn = self._connect()
            try:
                conn.execute("BEGIN IMMEDIATE;")
                for sp in spans:
                    status_code = str(sp.get("status_code", "UNSET")).upper()
                    if status_code not in VALID_OTEL_STATUSES:
                        status_code = "UNSET"
                    source = str(sp.get("source", "otlp_direct"))
                    if source not in VALID_OTEL_SOURCES:
                        source = "otlp_direct"
                    conn.execute(
                        "INSERT INTO otel_spans "
                        "(trace_id, span_id, parent_span_id, service_name, repo_id, operation, "
                        " status_code, duration_ms, started_at, source, attributes_json) "
                        "VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
                        (
                            str(sp["trace_id"]),
                            str(sp["span_id"]),
                            str(sp.get("parent_span_id", "")),
                            str(sp.get("service_name", "unknown-service")),
                            sp.get("repo_id"),
                            str(sp.get("operation", "span")),
                            status_code,
                            float(sp.get("duration_ms", 0.0)),
                            str(sp.get("started_at", _utc_now_iso())),
                            source,
                            json.dumps(sp.get("attributes", {}), sort_keys=True),
                        ),
                    )
                # FIFO cap: keep newest `cap` spans by id.
                conn.execute(
                    "DELETE FROM otel_spans "
                    "WHERE id NOT IN (SELECT id FROM otel_spans ORDER BY id DESC LIMIT ?)",
                    (cap,),
                )
                conn.execute("COMMIT;")
                return len(spans)
            except Exception:
                conn.execute("ROLLBACK;")
                raise
            finally:
                conn.close()

    def list_otel_spans(
        self,
        *,
        repo_id: str | None = None,
        limit: int = 2000,
    ) -> list[dict[str, Any]]:
        safe_limit = max(1, min(5000, int(limit)))
        with self._lock:
            conn = self._connect()
            try:
                if repo_id:
                    rows = conn.execute(
                        "SELECT * FROM otel_spans WHERE repo_id = ? ORDER BY id DESC LIMIT ?",
                        (repo_id, safe_limit),
                    ).fetchall()
                else:
                    rows = conn.execute(
                        "SELECT * FROM otel_spans ORDER BY id DESC LIMIT ?",
                        (safe_limit,),
                    ).fetchall()
                return [self._format_otel_span(r) for r in rows]
            finally:
                conn.close()

    @staticmethod
    def _format_otel_span(row: sqlite3.Row) -> dict[str, Any]:
        return {
            "id": int(row["id"]),
            "traceId": str(row["trace_id"]),
            "spanId": str(row["span_id"]),
            "parentSpanId": str(row["parent_span_id"] or ""),
            "serviceName": str(row["service_name"]),
            "repoId": row["repo_id"],
            "operation": str(row["operation"]),
            "statusCode": str(row["status_code"]),
            "durationMs": round(float(row["duration_ms"]), 2),
            "startedAt": str(row["started_at"]),
            "source": str(row["source"]),
            "attributes": json.loads(row["attributes_json"]) if row["attributes_json"] else {},
        }


def evaluate_laps(
    config: ManifestConfig,
    *,
    repos: list[dict[str, Any]],
    verdicts: list[dict[str, Any]],
    faults: list[dict[str, Any]],
) -> list[dict[str, Any]]:
    """Declaratively grade all Laps defined in holotopo.manifest.json."""
    repos_by_id = {r["id"]: r for r in repos}
    verdicts_by_id = {v["id"]: v for v in verdicts}
    evaluated: list[dict[str, Any]] = []

    for lap in config.laps:
        criteria_results: list[dict[str, Any]] = []
        for criterion in lap.get("criteria", []):
            c_type = str(criterion.get("type", ""))
            c_repo = str(criterion.get("repo", ""))
            c_label = str(criterion.get("label", c_type))
            passed = False
            detail = ""

            if c_type == "guardrail_pass":
                g_id = str(criterion.get("guardrail", ""))
                repo = repos_by_id.get(c_repo)
                if repo:
                    g_match = next((g for g in repo["guardrails"] if g["id"] == g_id), None)
                    if g_match:
                        passed = bool(g_match["passed"])
                        detail = str(g_match["detail"])
                    else:
                        detail = f"Guardrail '{g_id}' not found"
                else:
                    detail = f"Repo '{c_repo}' not present in workspace"

            elif c_type == "branch_count_lte":
                limit = int(criterion.get("value", 3))
                repo = repos_by_id.get(c_repo)
                if repo:
                    count = int(repo["branchCount"])
                    passed = count <= limit
                    detail = f"{c_repo} currently has {count} local branches (target <= {limit})"
                else:
                    detail = f"Repo '{c_repo}' not present in workspace"

            elif c_type == "fault_resolved_with_worker_stopped":
                f_type = str(criterion.get("faultType", "stale_lease"))
                matching_resolved = [
                    f
                    for f in faults
                    if f["repoId"] == c_repo
                    and f["faultType"] == f_type
                    and f["status"] == "resolved"
                    and f["workerStopped"] is True
                    and bool(str(f["rationale"]).strip())
                ]
                matching_active = [
                    f
                    for f in faults
                    if f["repoId"] == c_repo
                    and f["faultType"] == f_type
                    and f["status"] == "active"
                ]
                passed = len(matching_resolved) > 0 and len(matching_active) == 0
                if matching_active:
                    detail = f"Active '{f_type}' fault awaiting fenced resolution on {c_repo}"
                elif matching_resolved:
                    detail = f"Resolved #{matching_resolved[0]['id']} with worker_stopped=true"
                else:
                    detail = f"Inject and resolve '{f_type}' on {c_repo} with worker_stopped=true"

            elif c_type == "verdict_exists":
                expected_action = str(criterion.get("action", "")).lower()
                matches = [
                    v
                    for v in verdicts
                    if v["repoId"] == c_repo and v["action"].lower() == expected_action
                ]
                passed = len(matches) > 0
                detail = (
                    f"Recorded verdict #{matches[0]['id']} ({matches[0]['action']})"
                    if passed
                    else f"No '{expected_action}' verdict recorded on {c_repo} yet"
                )

            elif c_type == "verdict_superseded":
                matches = [
                    v
                    for v in verdicts
                    if v["repoId"] == c_repo
                    and v["supersedesId"] is not None
                    and v["supersedesId"] in verdicts_by_id
                ]
                passed = len(matches) > 0
                detail = (
                    f"Verdict #{matches[0]['id']} supersedes #{matches[0]['supersedesId']} (original intact)"
                    if passed
                    else f"Append a superseding verdict on {c_repo} referencing supersedes_id"
                )
            else:
                detail = f"Unknown criterion type: {c_type}"

            criteria_results.append(
                {
                    **criterion,
                    "label": c_label,
                    "passed": passed,
                    "detail": detail,
                }
            )

        passed_count = sum(1 for c in criteria_results if c["passed"])
        total_count = len(criteria_results)
        lap_passed = total_count > 0 and passed_count == total_count
        evaluated.append(
            {
                "id": str(lap.get("id", "")),
                "number": int(lap.get("number", 0)),
                "title": str(lap.get("title", "")),
                "goal": str(lap.get("goal", "")),
                "ontologyFocus": str(lap.get("ontologyFocus", "")),
                "passed": lap_passed,
                "status": "PASS" if lap_passed else "PENDING",
                "passedCriteria": passed_count,
                "totalCriteria": total_count,
                "criteria": criteria_results,
            }
        )

    return evaluated
