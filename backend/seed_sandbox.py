"""Deterministic generator for the 16-repo fictional Acme Software Factory sandbox estate in sandbox/repos/.

4 Spatial Zones (7 West `PRODUCTION & PRODUCT` | 9 East `R&D LAB & CREATIVE`):
  West — Product Offering (3 repos, `product_offering`):
    acme-storefront, acme-billing-api, acme-public-sdk
  West — Main Production Line (4 repos, `production_line`):
    acme-orchestrator, acme-build-line, acme-qa-gate, acme-telemetry-bus
  East — R&D Lab (5 repos, `rnd_lab`):
    rnd-drift-probe, rnd-telemetry-v2, rnd-prompt-forge, rnd-model-bench, rnd-chaos-sim
  East — Creative Space (4 repos, `creative_space`):
    studio-shader-toy, studio-ui-sketch, studio-story-decks, studio-audio-synth

Includes Lap 1-3 training hooks:
  - Lap 1: `.venv/` hygiene breach on `rnd-drift-probe` + 6 local branches on `acme-build-line` (3 stale >14d)
  - Lap 2: `acme-telemetry-bus` exemplar (100% health, WAL lease fencing) ready for stale_lease drill
  - Lap 3: `rnd-telemetry-v2` as high-similarity Superseded copy-fork of `acme-telemetry-bus` (>= 0.72)

All git commands run with GIT_OPTIONAL_LOCKS=0 and synthetic author
`HoloTopo Sandbox <sandbox@example.invalid>`.

Usage:
    python3 backend/seed_sandbox.py --reset
"""

from __future__ import annotations

import argparse
import json
import os
import shutil
import stat
import subprocess
import sys
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Any

if __package__ in (None, ""):
    sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from backend.manifest import (
    QUARANTINE_ROOT,
    SANDBOX_REPOS_ROOT,
    SANDBOX_WORKTREES_ROOT,
    ManifestConfig,
    load_manifest,
)

AUTHOR_NAME = "HoloTopo Sandbox"
AUTHOR_EMAIL = "sandbox@example.invalid"

MIT_LICENSE = """MIT License

Copyright (c) 2026 HoloTopo Sandbox Contributors

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
"""

STANDARD_GITIGNORE = """__pycache__/
*.py[cod]
.venv/
venv/
*.sqlite3
*.sqlite3-wal
*.sqlite3-shm
.env
node_modules/
dist/
"""

STANDARD_CI_YML = """name: Repository CI

on: [push, pull_request]

jobs:
  unittest:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-python@v5
        with:
          python-version: "3.12"
      - run: python3 -m unittest discover -s tests -v
"""

# Shared domain code used by acme-telemetry-bus (canonical) and rnd-telemetry-v2 (high-similarity copy-fork).
_TELEMETRY_BUS_LOCK_STORE = '''"""SQLite WAL lease lock store with explicit worker_stopped fencing."""

from __future__ import annotations

import sqlite3
from pathlib import Path


class LeaseLockStore:
    def __init__(self, db_path: Path) -> None:
        self.db_path = Path(db_path)
        self.conn = sqlite3.connect(str(self.db_path), isolation_level=None)
        self.conn.execute("PRAGMA journal_mode=WAL;")
        self.conn.execute(
            "CREATE TABLE IF NOT EXISTS leases ("
            "  name TEXT PRIMARY KEY,"
            "  holder TEXT NOT NULL,"
            "  stale INTEGER NOT NULL DEFAULT 0"
            ");"
        )

    def acquire(self, name: str, holder: str) -> None:
        self.conn.execute("BEGIN IMMEDIATE;")
        try:
            row = self.conn.execute(
                "SELECT holder FROM leases WHERE name = ?", (name,)
            ).fetchone()
            if row is not None:
                raise RuntimeError(f"Lease already held by {row[0]}")
            self.conn.execute(
                "INSERT INTO leases (name, holder, stale) VALUES (?, ?, 0)",
                (name, holder),
            )
            self.conn.execute("COMMIT;")
        except Exception:
            self.conn.execute("ROLLBACK;")
            raise

    def release_stale(
        self,
        name: str,
        *,
        worker_stopped: bool,
        rationale: str,
    ) -> bool:
        if not worker_stopped:
            raise ValueError("Cannot clear stale lease unless worker_stopped is True")
        if not rationale.strip():
            raise ValueError("A non-empty rationale is required to release a stale lease")
        self.conn.execute("BEGIN IMMEDIATE;")
        try:
            cur = self.conn.execute("DELETE FROM leases WHERE name = ?", (name,))
            self.conn.execute("COMMIT;")
            return cur.rowcount > 0
        except Exception:
            self.conn.execute("ROLLBACK;")
            raise

    def close(self) -> None:
        self.conn.close()
'''

_TELEMETRY_BUS_PIPELINE = '''"""OTLP span batch normalizer, ring buffer, and acme-telemetry-bus hop router."""

from __future__ import annotations

from dataclasses import dataclass
from typing import Any

RING_CAPACITY = 2048
INGEST_ENDPOINT = "/v1/traces"


@dataclass(frozen=True)
class TraceSpanRecord:
    trace_id: str
    span_id: str
    parent_span_id: str
    service_name: str
    operation_name: str
    duration_ms: float
    status_code: str = "OK"


class SpanRingBuffer:
    def __init__(self, capacity: int = RING_CAPACITY) -> None:
        self.capacity = max(1, int(capacity))
        self._items: list[TraceSpanRecord] = []

    def append_batch(self, spans: list[TraceSpanRecord]) -> int:
        for span in spans:
            self._items.append(span)
        if len(self._items) > self.capacity:
            self._items = self._items[-self.capacity :]
        return len(spans)

    def error_spans(self) -> list[TraceSpanRecord]:
        return [sp for sp in self._items if sp.status_code == "ERROR"]

    def summarize(self) -> dict[str, Any]:
        return {
            "count": len(self._items),
            "errors": len(self.error_spans()),
            "endpoint": INGEST_ENDPOINT,
        }
'''

_TELEMETRY_BUS_TOKEN_CUSTODY = '''"""Zero-trust 0600 O_EXCL token file creation."""

from __future__ import annotations

import os
from pathlib import Path


def write_secret_token(target: Path, token_value: str) -> Path:
    """Atomically create a 0600 secret token file, refusing overwrites."""
    path = Path(target)
    flags = os.O_CREAT | os.O_EXCL | os.O_WRONLY
    fd = os.open(str(path), flags, 0o600)
    try:
        os.write(fd, token_value.encode("utf-8"))
    finally:
        os.close(fd)
    os.chmod(path, 0o600)
    return path
'''

_TELEMETRY_BUS_OVERVIEW = '''"""Honest degraded overview reporting (unknown != 0)."""

from __future__ import annotations

from typing import Any

DEGRADED_OFFLINE = "DEGRADED_OFFLINE"


def fetch_overview(
    upstream_payload: dict[str, Any] | None,
) -> tuple[dict[str, Any] | None, str]:
    if upstream_payload is None:
        overview = None
        return overview, DEGRADED_OFFLINE
    return dict(upstream_payload), "OK"
'''


def _git_date(anchor_utc: datetime, days_ago: int = 0, hours_ago: int = 0) -> str:
    stamp = anchor_utc - timedelta(days=days_ago, hours=hours_ago)
    return stamp.strftime("%Y-%m-%dT%H:%M:%SZ")


def _run_git(
    repo_dir: Path,
    args: list[str],
    date_iso: str | None = None,
) -> subprocess.CompletedProcess[str]:
    env = {
        "PATH": os.environ.get("PATH", "/usr/bin:/bin"),
        "TZ": "UTC",
        "GIT_OPTIONAL_LOCKS": "0",
        "GIT_CONFIG_NOSYSTEM": "1",
        "GIT_CONFIG_GLOBAL": "/dev/null",
        "GIT_TERMINAL_PROMPT": "0",
        "GIT_AUTHOR_NAME": AUTHOR_NAME,
        "GIT_AUTHOR_EMAIL": AUTHOR_EMAIL,
        "GIT_COMMITTER_NAME": AUTHOR_NAME,
        "GIT_COMMITTER_EMAIL": AUTHOR_EMAIL,
    }
    if date_iso:
        env["GIT_AUTHOR_DATE"] = date_iso
        env["GIT_COMMITTER_DATE"] = date_iso

    result = subprocess.run(
        ["git", *args],
        cwd=str(repo_dir),
        env=env,
        capture_output=True,
        text=True,
        check=False,
    )
    if result.returncode != 0:
        raise RuntimeError(
            f"git {' '.join(args)} failed in {repo_dir.name}: {result.stderr.strip()}"
        )
    return result


def _write_files(
    repo_dir: Path, files: dict[str, str], executable: set[str] | None = None
) -> None:
    exec_set = executable or set()
    for rel_path, content in files.items():
        target = repo_dir / rel_path
        target.parent.mkdir(parents=True, exist_ok=True)
        target.write_text(content, encoding="utf-8")
        if rel_path in exec_set:
            mode = target.stat().st_mode
            target.chmod(mode | stat.S_IXUSR | stat.S_IXGRP | stat.S_IXOTH)


def _init_repo(repo_dir: Path) -> None:
    repo_dir.mkdir(parents=True, exist_ok=True)
    _run_git(repo_dir, ["init", "-b", "main"])
    _run_git(repo_dir, ["config", "user.name", AUTHOR_NAME])
    _run_git(repo_dir, ["config", "user.email", AUTHOR_EMAIL])


def _commit_all(
    repo_dir: Path, message: str, date_iso: str, force_paths: list[str] | None = None
) -> None:
    _run_git(repo_dir, ["add", "-A"])
    if force_paths:
        _run_git(repo_dir, ["add", "-f", *force_paths])
    _run_git(repo_dir, ["commit", "-m", message], date_iso=date_iso)


# ---------------------------------------------------------------------------
# West — Product Offering (3 repos, outer west ridge, `product_offering`)
# ---------------------------------------------------------------------------


def _seed_acme_storefront(
    repos_root: Path, worktrees_root: Path, anchor_utc: datetime
) -> None:
    """West Product Offering (T2): customer web portal, 1 extra worktree, 2 dirty files."""
    repo_dir = repos_root / "acme-storefront"
    _init_repo(repo_dir)

    _write_files(
        repo_dir,
        {
            ".gitignore": STANDARD_GITIGNORE,
            "LICENSE": MIT_LICENSE,
            ".github/workflows/ci.yml": STANDARD_CI_YML,
            "DECISIONS.md": (
                "# Acme Storefront Decisions\n\n"
                "## ADR-001 — Customer Portal Boundary & Degraded Checkout\n"
                "- Decision: Render honest offline posture on upstream API outages and enforce capability allow-lists.\n"
            ),
            "CONTRACT.md": (
                "# Acme Storefront Delivery Contract\n\n"
                "Consumes `acme-public-sdk` schemas and `acme-billing-api` metering endpoints.\n"
            ),
            "app-registry.json": json.dumps(
                {
                    "version": "1.0",
                    "apps": [
                        {
                            "id": "acme-customer-portal",
                            "name": "Acme Customer Storefront",
                            "status": "active",
                            "capabilities": ["catalog.view", "checkout.submit", "health.check"],
                            "state_events": ["session.started", "checkout.completed"],
                            "routes": ["/", "/catalog", "/checkout", "/account", "/status"],
                        }
                    ],
                },
                indent=2,
            )
            + "\n",
            "README.md": (
                "# Acme Storefront\n\n"
                "- Tier: T2\n"
                "- `lineage_parent: acme-public-sdk`\n"
                "- `canonical_slug: acme-storefront`\n"
                "- `display_name: Acme Storefront`\n\n"
                "Customer web portal consuming `acme-public-sdk` contracts and `acme-billing-api`.\n"
            ),
            "src/__init__.py": "",
            "src/portal.py": (
                '"""Customer web portal ingress with degraded offline fallback and capability guards."""\n\n'
                "from __future__ import annotations\n\n"
                'CAPABILITY_BOUNDARY = "storefront-portal"\n'
                'ALLOWED_CAPABILITIES = frozenset({"read_state", "write_audit"})\n'
                'DEGRADED_OFFLINE = "DEGRADED_OFFLINE"\n'
                'PRE_WRITE_INTENT = "PRE_WRITE_INTENT"\n\n\n'
                "def route_health(payload: dict | None) -> tuple[dict | None, str]:\n"
                "    if payload is None:\n"
                "        overview = None\n"
                "        return overview, DEGRADED_OFFLINE\n"
                '    return payload, "OK"\n'
            ),
            "tests/__init__.py": "",
            "tests/test_portal.py": (
                "import unittest\n"
                "from src.portal import DEGRADED_OFFLINE, route_health\n\n"
                "class StorefrontTests(unittest.TestCase):\n"
                "    def test_degraded(self) -> None:\n"
                "        ov, st = route_health(None)\n"
                "        self.assertIsNone(ov)\n"
                "        self.assertEqual(st, DEGRADED_OFFLINE)\n"
            ),
        },
    )
    _commit_all(
        repo_dir,
        "init: acme-storefront with CONTRACT.md, app-registry, and CI",
        _git_date(anchor_utc, days_ago=8),
    )

    _write_files(
        repo_dir,
        {
            "src/rate_limit.py": (
                '"""Deterministic storefront token-bucket rate limiter."""\n\n'
                "def allow_request(remaining: int) -> bool:\n"
                "    return remaining > 0\n"
            ),
        },
    )
    _commit_all(
        repo_dir,
        "M1: feat: add storefront rate-limit guard",
        _git_date(anchor_utc, hours_ago=10),
    )

    wt_path = worktrees_root / "acme-storefront-wt1"
    _run_git(repo_dir, ["worktree", "add", "-b", "wt/rate-limit", str(wt_path), "HEAD"])

    (repo_dir / "CONTRACT.md").write_text(
        "# Acme Storefront Delivery Contract\n\n"
        "Consumes `acme-public-sdk` schemas and `acme-billing-api` metering endpoints.\n"
        "- WIP: evaluating burst limit headers for storefront clients.\n",
        encoding="utf-8",
    )
    (repo_dir / "src/rate_limit.py").write_text(
        '"""Deterministic storefront token-bucket rate limiter."""\n\n'
        "DEFAULT_BURST = 30\n\n"
        "def allow_request(remaining: int) -> bool:\n"
        "    return remaining > 0\n",
        encoding="utf-8",
    )


def _seed_acme_billing_api(repos_root: Path, anchor_utc: datetime) -> None:
    """West Product Offering (T2): metering & payments API, append-only WAL ledger, 6/6 guardrails PASS."""
    repo_dir = repos_root / "acme-billing-api"
    _init_repo(repo_dir)

    _write_files(
        repo_dir,
        {
            ".gitignore": STANDARD_GITIGNORE,
            "LICENSE": MIT_LICENSE,
            ".github/workflows/ci.yml": STANDARD_CI_YML,
            "DECISIONS.md": (
                "# Acme Billing API Decisions\n\n"
                "## ADR-001 — Append-Only Metering & Payment Ledger\n"
                "- Status: Accepted\n"
                "- Decision: Persist PRE_WRITE_INTENT before charging and supersede adjustments strictly via `supersedes_id`.\n"
                "- SUPERSEDES: none\n"
            ),
            "registry.json": json.dumps(
                {
                    "schema_version": "1.0",
                    "scope": "acme-billing",
                    "secret_policy": "zero-tracked-secrets",
                    "dependencies": {"sqlite3": "stdlib"},
                    "tools": [
                        {
                            "id": "billing-meter-append",
                            "type": "service",
                            "runtime": "python3",
                            "endpoint": "http://127.0.0.1:9101/meter",
                            "status": "verified",
                        }
                    ],
                },
                indent=2,
            )
            + "\n",
            "README.md": (
                "# Acme Billing API\n\n"
                "- Tier: T2\n"
                "- `lineage_parent: acme-public-sdk`\n"
                "- `canonical_slug: acme-billing-api`\n"
                "- `display_name: Acme Billing API`\n\n"
                "Metering and payments API backed by SQLite WAL write-ahead intents and immutable supersession.\n"
            ),
            "src/__init__.py": "",
            "src/ledger.py": (
                '"""Write-ahead JSONL + SQLite WAL immutable metering ledger."""\n\n'
                "from __future__ import annotations\n\n"
                "import sqlite3\n"
                "from pathlib import Path\n\n"
                'PRE_WRITE_INTENT = "PRE_WRITE_INTENT"\n'
                "APPEND_ONLY = True\n"
                'AUDIT_LOG = "audit.jsonl"\n\n\n'
                "class BillingLedger:\n"
                "    def __init__(self, db_path: Path) -> None:\n"
                "        self.conn = sqlite3.connect(str(db_path), isolation_level=None)\n"
                '        self.conn.execute("PRAGMA journal_mode=WAL;")\n'
                "        self.conn.execute(\n"
                '            "CREATE TABLE IF NOT EXISTS entries ("\n'
                '            "  id INTEGER PRIMARY KEY AUTOINCREMENT,"\n'
                '            "  intent_id TEXT NOT NULL,"\n'
                '            "  supersedes_id INTEGER"\n'
                '            ");"\n'
                "        )\n\n"
                "    def write_ahead(self, intent_id: str, supersedes_id: int | None = None) -> int:\n"
                '        self.conn.execute("BEGIN IMMEDIATE;")\n'
                "        cur = self.conn.execute(\n"
                '            "INSERT INTO entries (intent_id, supersedes_id) VALUES (?, ?)",\n'
                "            (intent_id, supersedes_id),\n"
                "        )\n"
                '        self.conn.execute("COMMIT;")\n'
                "        return int(cur.lastrowid)\n\n"
                "    def close(self) -> None:\n"
                "        self.conn.close()\n"
            ),
            "tests/__init__.py": "",
            "tests/test_ledger.py": (
                "import tempfile\n"
                "import unittest\n"
                "from pathlib import Path\n"
                "from src.ledger import BillingLedger\n\n"
                "class BillingLedgerTests(unittest.TestCase):\n"
                "    def test_append_and_supersede(self) -> None:\n"
                "        with tempfile.TemporaryDirectory() as tmp:\n"
                '            ledger = BillingLedger(Path(tmp) / "billing.sqlite3")\n'
                "            try:\n"
                '                first = ledger.write_ahead("charge-1")\n'
                '                second = ledger.write_ahead("adjust-2", supersedes_id=first)\n'
                "                self.assertGreater(second, first)\n"
                "            finally:\n"
                "                ledger.close()\n"
            ),
        },
    )
    _commit_all(
        repo_dir,
        "init: acme-billing-api with WAL and immutable supersession",
        _git_date(anchor_utc, days_ago=7),
    )

    _write_files(
        repo_dir,
        {
            "docs/billing-invariants.md": (
                "# Billing Invariants\n\n"
                "- Write `PRE_WRITE_INTENT` before recording a metered charge.\n"
                "- Never mutate prior invoices; cite `supersedes_id` instead.\n"
            ),
        },
    )
    _commit_all(
        repo_dir,
        "ADR-001: M1: document append-only billing invariants",
        _git_date(anchor_utc, hours_ago=16),
    )


def _seed_acme_public_sdk(repos_root: Path, anchor_utc: datetime) -> None:
    """West Product Offering (T3): client SDK & public contracts, certified, 6/6 guardrails PASS."""
    repo_dir = repos_root / "acme-public-sdk"
    _init_repo(repo_dir)

    _write_files(
        repo_dir,
        {
            ".gitignore": STANDARD_GITIGNORE,
            "LICENSE": MIT_LICENSE,
            ".github/workflows/ci.yml": STANDARD_CI_YML,
            ".holotopo/certified.json": json.dumps(
                {"tier": "T3", "certified": True, "estate": "Acme Software Factory"}, indent=2
            )
            + "\n",
            "DECISIONS.md": (
                "# Acme Public SDK Decisions\n\n"
                "## ADR-001 — Canonical Public Contracts & Envelope Schemas\n"
                "- Status: Accepted\n"
                "- Decision: All customer SDKs and production services share immutable EnvelopeSchema, TelemetryRecord, and AuditEvent contracts.\n"
                "- SUPERSEDES: none\n"
            ),
            "SPEC.md": (
                "# Public SDK Contract Specification\n\n"
                "Defines versioned schema boundaries for `acme-storefront`, `acme-billing-api`, `acme-build-line`, and `acme-qa-gate`.\n"
            ),
            "README.md": (
                "# Acme Public SDK\n\n"
                "- Tier: T3\n"
                "- `canonical_slug: acme-public-sdk`\n"
                "- `display_name: Acme Public SDK`\n\n"
                "Client SDK and canonical public contracts shared across Acme Software Factory.\n"
            ),
            "src/__init__.py": '"""Shared public SDK contracts."""\n',
            "src/contracts.py": (
                '"""Shared SDK envelopes and capability boundary contracts."""\n\n'
                "from __future__ import annotations\n\n"
                "from dataclasses import dataclass\n"
                "from pathlib import Path\n\n"
                'SCHEMA_CONTRACT_VERSION = "3.0.0"\n'
                'CAPABILITY_BOUNDARY = "sdk-envelope-v3"\n'
                'ALLOWED_CAPABILITIES = frozenset({"read_state", "write_audit", "emit_telemetry"})\n\n\n'
                "@dataclass(frozen=True)\n"
                "class EnvelopeSchema:\n"
                "    schema_version: str\n"
                "    canonical_slug: str\n\n\n"
                "@dataclass(frozen=True)\n"
                "class TelemetryRecord:\n"
                "    repo_id: str\n"
                "    health_pct: int\n\n\n"
                "@dataclass(frozen=True)\n"
                "class AuditEvent:\n"
                "    intent_id: str\n"
                "    action: str\n"
                "    supersedes_id: int | None = None\n\n\n"
                "def validate_contract_path(root: Path, candidate: Path) -> bool:\n"
                "    return candidate.resolve().is_relative_to(root.resolve())\n"
            ),
            "tests/__init__.py": "",
            "tests/test_contracts.py": (
                '"""Public SDK contract validation tests."""\n\n'
                "import unittest\n"
                "from src.contracts import AuditEvent, EnvelopeSchema, SCHEMA_CONTRACT_VERSION\n\n\n"
                "class PublicSdkContractTests(unittest.TestCase):\n"
                "    def test_envelope(self) -> None:\n"
                '        env = EnvelopeSchema(SCHEMA_CONTRACT_VERSION, "acme-public-sdk")\n'
                '        self.assertEqual(env.canonical_slug, "acme-public-sdk")\n'
                '        ev = AuditEvent("intent-1", "read_state")\n'
                "        self.assertIsNone(ev.supersedes_id)\n"
            ),
        },
    )
    _commit_all(
        repo_dir,
        "init: acme-public-sdk T3 repository and SPEC.md",
        _git_date(anchor_utc, days_ago=10),
    )

    _write_files(
        repo_dir,
        {"docs/compatibility.md": "# Compatibility Matrix\n\nPublic SDK v3.0.0 backward checks.\n"},
    )
    _commit_all(
        repo_dir,
        "ADR-001: M1: ratify v3.0 SDK compatibility matrix",
        _git_date(anchor_utc, hours_ago=8),
    )


# ---------------------------------------------------------------------------
# West — Main Production Line (4 repos, inner west spine, `production_line`)
# ---------------------------------------------------------------------------


def _seed_acme_orchestrator(
    repos_root: Path, worktrees_root: Path, anchor_utc: datetime
) -> None:
    """West Production Line (T2): swarm dispatch & lease fencing, 2 extra worktrees + 4 dirty files."""
    repo_dir = repos_root / "acme-orchestrator"
    _init_repo(repo_dir)

    _write_files(
        repo_dir,
        {
            ".gitignore": STANDARD_GITIGNORE,
            "LICENSE": MIT_LICENSE,
            ".github/workflows/ci.yml": STANDARD_CI_YML,
            "CHARTER.md": (
                "# Acme Orchestrator Charter\n\n"
                "Dispatches factory build and QA jobs with 0600 O_EXCL token custody and explicit worker_stopped fencing.\n"
            ),
            "app-registry.json": json.dumps(
                {
                    "version": "1.0",
                    "apps": [
                        {
                            "id": "acme-line-orchestrator",
                            "name": "Acme Swarm Orchestrator",
                            "status": "active",
                            "capabilities": ["dispatch_job", "drain_worker"],
                            "state_events": ["lease.fenced", "worker.drained"],
                            "routes": ["/health", "/dispatch", "/drain"],
                        }
                    ],
                },
                indent=2,
            )
            + "\n",
            "README.md": (
                "# Acme Orchestrator\n\n"
                "- Tier: T2\n"
                "- `lineage_parent: acme-build-line`\n"
                "- `canonical_slug: acme-orchestrator`\n"
                "- `display_name: Acme Orchestrator`\n\n"
                "Swarm dispatch and lease fencing controller coordinating the Acme production line.\n"
            ),
            "scripts/custody.sh": (
                "#!/usr/bin/env bash\n"
                "set -euo pipefail\n"
                'SECRET_EXCLUDE="(\\.env|\\.key)$"\n'
                'if [ -f ".dispatch-token" ]; then chmod 600 .dispatch-token; fi\n'
            ),
            "src/__init__.py": "",
            "src/dispatcher.py": (
                '"""Bounded swarm dispatcher using 0600 O_EXCL token custody and WAL fencing."""\n\n'
                "from __future__ import annotations\n\n"
                "import os\n"
                "from pathlib import Path\n\n"
                'LOCK_MODE = "BEGIN IMMEDIATE"\n\n\n'
                "def stage_dispatch_token(path: Path, secret: str) -> Path:\n"
                "    fd = os.open(str(path), os.O_CREAT | os.O_EXCL | os.O_WRONLY, 0o600)\n"
                "    try:\n"
                '        os.write(fd, secret.encode("utf-8"))\n'
                "    finally:\n"
                "        os.close(fd)\n"
                "    return path\n\n\n"
                "def can_reclaim_worker(worker_stopped: bool) -> bool:\n"
                "    return bool(worker_stopped)\n"
            ),
            "tests/__init__.py": "",
            "tests/test_dispatcher.py": (
                "import unittest\n"
                "from src.dispatcher import can_reclaim_worker\n\n"
                "class OrchestratorTests(unittest.TestCase):\n"
                "    def test_fencing(self) -> None:\n"
                "        self.assertFalse(can_reclaim_worker(False))\n"
                "        self.assertTrue(can_reclaim_worker(True))\n"
            ),
        },
        executable={"scripts/custody.sh"},
    )
    _commit_all(
        repo_dir,
        "init: acme-orchestrator charter, custody script, and fenced dispatcher",
        _git_date(anchor_utc, days_ago=6),
    )

    _write_files(
        repo_dir,
        {
            "src/drain.py": (
                '"""Graceful worker drain helper."""\n\n'
                "def drain_timeout_seconds(active_jobs: int) -> int:\n"
                "    return max(15, active_jobs * 10)\n"
            ),
        },
    )
    _commit_all(
        repo_dir,
        "M1: feat: add graceful worker drain helper",
        _git_date(anchor_utc, hours_ago=6),
    )

    wt1 = worktrees_root / "acme-orchestrator-wt1"
    wt2 = worktrees_root / "acme-orchestrator-wt2"
    _run_git(repo_dir, ["worktree", "add", "-b", "wt/canary", str(wt1), "HEAD"])
    _run_git(repo_dir, ["worktree", "add", "--detach", str(wt2), "HEAD"])

    (repo_dir / "CHARTER.md").write_text(
        "# Acme Orchestrator Charter\n\n"
        "Dispatches factory build and QA jobs with 0600 O_EXCL token custody and explicit worker_stopped fencing.\n"
        "- Draft: add canary drain window.\n",
        encoding="utf-8",
    )
    (repo_dir / "src/drain.py").write_text(
        '"""Graceful worker drain helper."""\n\n'
        "def drain_timeout_seconds(active_jobs: int) -> int:\n"
        "    return max(30, active_jobs * 15)\n",
        encoding="utf-8",
    )
    (repo_dir / "canary_checklist.md").write_text(
        "# Canary Checklist\n\nPending review.\n", encoding="utf-8"
    )
    (repo_dir / "drain_notes.md").write_text(
        "# Drain Notes\n\nLocal working scratch.\n", encoding="utf-8"
    )


def _seed_acme_build_line(repos_root: Path, anchor_utc: datetime) -> None:
    """West Production Line (T1 -> T3): Lap 1 branch-cap target (6 branches, main ~24d dormant, 3 stale >14d)."""
    repo_dir = repos_root / "acme-build-line"
    _init_repo(repo_dir)

    _write_files(
        repo_dir,
        {
            ".gitignore": STANDARD_GITIGNORE,
            "LICENSE": MIT_LICENSE,
            "DECISIONS.md": (
                "# Acme Build Line Decisions\n\n"
                "## ADR-001 — Deterministic Builds & Write-Ahead Signing Audit\n"
                "- Status: Accepted\n"
                "- Decision: All release signing checks conform to `acme-public-sdk` envelopes and write PRE_WRITE_INTENT before mutation.\n"
                "- SUPERSEDES: ad-hoc inline release scripts\n"
            ),
            "AGENTS.md": (
                "# Acme Build Line Agent Contract\n\n"
                "- Default posture is Observe; keep local branches at or below 3.\n"
            ),
            "contracts/TEMPLATE.contract.json": json.dumps(
                {
                    "task_id": "template",
                    "allowed_files": ["src/capabilities.py"],
                    "forbidden_actions": ["git push --force"],
                },
                indent=2,
            )
            + "\n",
            "contracts/active/build-line-boundary.contract.json": json.dumps(
                {
                    "task_id": "ACME-101",
                    "task_name": "Harden deterministic release signing jail",
                    "priority": "high",
                    "owner": "Forge-Bot",
                    "allowed_files": ["src/capabilities.py", "src/audit.py"],
                    "forbidden_actions": ["bypass_jail"],
                    "acceptance_criteria": ["All path escapes raise PermissionError"],
                    "validation_commands": ["python3 -m unittest discover -s tests -v"],
                },
                indent=2,
            )
            + "\n",
            "README.md": (
                "# Acme Build Line\n\n"
                "- Tier: T1 (target: T3)\n"
                "- `lineage_parent: acme-public-sdk`\n"
                "- `canonical_slug: acme-build-line`\n"
                "- `display_name: Acme Build Line`\n\n"
                "Deterministic builds, release signing, path-jail boundary checks, and write-ahead intent capture.\n"
            ),
            "docs/architecture.md": (
                "# Architecture Overview\n\n"
                "Defines deterministic build surfaces, release signing intents, and tier graduation criteria.\n"
            ),
            "docs/operations.md": (
                "# Operations Runbook\n\n"
                "Trunk `main` must remain releasable; keep active branches at or below 3.\n"
            ),
            "src/__init__.py": '"""Acme build line package."""\n',
        },
    )
    _commit_all(
        repo_dir,
        "init: acme-build-line skeleton and docs",
        _git_date(anchor_utc, days_ago=45),
    )

    # Stale branch 1 (~45d ago)
    _run_git(repo_dir, ["checkout", "-b", "hotfix/stale-signer"])
    _write_files(
        repo_dir,
        {
            "docs/hotfix-stale-note.md": "# Legacy Signer Note\n\nSuperseded patch draft from prior cycle.\n"
        },
    )
    _commit_all(
        repo_dir,
        "hotfix: draft legacy signer timeout adjustment",
        _git_date(anchor_utc, days_ago=45, hours_ago=2),
    )

    # Back to main (~35d ago)
    _run_git(repo_dir, ["checkout", "main"])
    _write_files(
        repo_dir,
        {
            "docs/capability-model.md": (
                "# Capability Model\n\n"
                "Builders, permitted signing capabilities, and filesystem jails stay strictly orthogonal.\n"
            ),
        },
    )
    _commit_all(
        repo_dir,
        "ADR-001: document signing capability model and tier checklist",
        _git_date(anchor_utc, days_ago=35),
    )

    # Stale branch 2 (~31d ago)
    _run_git(repo_dir, ["checkout", "-b", "spike/proto-sbom"])
    _write_files(
        repo_dir,
        {"docs/proto-sbom.md": "# Proto SBOM Sketch\n\nAbandoned prototype note.\n"},
    )
    _commit_all(
        repo_dir,
        "spike: sketch deterministic SBOM handshake",
        _git_date(anchor_utc, days_ago=31),
    )

    # Back to main (~24d ago -> main dormant >14d)
    _run_git(repo_dir, ["checkout", "main"])
    _write_files(
        repo_dir,
        {
            "docs/audit-protocol.md": (
                "# Write-Ahead Audit Protocol\n\n"
                "Every mutating build step records a `PRE_WRITE_INTENT` entry before touching artifacts.\n"
            ),
        },
    )
    _commit_all(
        repo_dir,
        "docs: document write-ahead signing audit protocol",
        _git_date(anchor_utc, days_ago=24),
    )

    # Stale branch 3 (~22d ago)
    _run_git(repo_dir, ["checkout", "-b", "chore/old-cache"])
    _write_files(
        repo_dir,
        {"docs/cache-cleanup.md": "# Cache Cleanup\n\nOld build cache experiment.\n"},
    )
    _commit_all(
        repo_dir,
        "chore: experiment with artifact cache eviction",
        _git_date(anchor_utc, days_ago=22),
    )

    # Active branch: feature/signing-jail (~5d ago)
    _run_git(repo_dir, ["checkout", "main"])
    _run_git(repo_dir, ["checkout", "-b", "feature/signing-jail"])
    _write_files(
        repo_dir,
        {
            "src/capabilities.py": (
                '"""Capability allow-list and strict path-jail boundary checks."""\n\n'
                "from __future__ import annotations\n\n"
                "from pathlib import Path\n\n"
                'SCHEMA_CONTRACT_REF = "acme-public-sdk:v1"\n'
                'CAPABILITY_BOUNDARY = "build-jail-v1"\n'
                'ALLOWED_CAPABILITIES = frozenset({"read_state", "write_audit", "sign_release"})\n\n\n'
                "def check_capability(action: str) -> bool:\n"
                "    return action in ALLOWED_CAPABILITIES\n\n\n"
                "def enforce_path_boundary(root: Path, candidate: Path) -> Path:\n"
                "    resolved_root = root.resolve()\n"
                "    resolved_target = candidate.resolve()\n"
                "    if not resolved_target.is_relative_to(resolved_root):\n"
                '        raise PermissionError(f"Path escapes {CAPABILITY_BOUNDARY}: {candidate}")\n'
                "    return resolved_target\n"
            ),
            "tests/__init__.py": "",
            "tests/test_build_line.py": (
                '"""Unit tests for acme-build-line capability boundary."""\n\n'
                "import tempfile\n"
                "import unittest\n"
                "from pathlib import Path\n\n"
                "from src.capabilities import check_capability, enforce_path_boundary\n\n\n"
                "class BuildLineTests(unittest.TestCase):\n"
                "    def test_allowed_capability(self) -> None:\n"
                '        self.assertTrue(check_capability("read_state"))\n'
                '        self.assertFalse(check_capability("arbitrary_exec"))\n\n'
                "    def test_path_boundary_blocks_escape(self) -> None:\n"
                "        with tempfile.TemporaryDirectory() as tmp:\n"
                "            root = Path(tmp)\n"
                '            inside = enforce_path_boundary(root, root / "artifact.tar")\n'
                "            self.assertTrue(inside.is_relative_to(root.resolve()))\n"
                "            with self.assertRaises(PermissionError):\n"
                '                enforce_path_boundary(root, root / ".." / "escape.txt")\n'
            ),
        },
    )
    _commit_all(
        repo_dir,
        "feat: add signing capability allow-list and path boundary tests",
        _git_date(anchor_utc, days_ago=5),
    )

    # Active HEAD branch: feature/audit-v2 (~18h ago -> 6 local branches total!)
    _run_git(repo_dir, ["checkout", "-b", "feature/audit-v2"])
    _write_files(
        repo_dir,
        {
            "src/audit.py": (
                '"""Durable write-ahead JSONL build audit stub."""\n\n'
                "from __future__ import annotations\n\n"
                "import json\n"
                "from pathlib import Path\n"
                "from typing import Any\n\n"
                'PRE_WRITE_INTENT = "PRE_WRITE_INTENT"\n'
                "APPEND_ONLY = True\n"
                'DEFAULT_AUDIT_FILE = "audit.jsonl"\n\n\n'
                "def write_ahead_intent(\n"
                "    audit_dir: Path,\n"
                "    intent_id: str,\n"
                "    action: str,\n"
                "    payload: dict[str, Any],\n"
                ") -> Path:\n"
                "    target = audit_dir / DEFAULT_AUDIT_FILE\n"
                "    record = {\n"
                '        "kind": PRE_WRITE_INTENT,\n'
                '        "intent_id": intent_id,\n'
                '        "action": action,\n'
                '        "payload": payload,\n'
                '        "append_only": APPEND_ONLY,\n'
                "    }\n"
                '    with target.open("a", encoding="utf-8") as handle:\n'
                '        handle.write(json.dumps(record, sort_keys=True) + "\\n")\n'
                "    return target\n"
            ),
        },
    )
    _commit_all(
        repo_dir,
        "M1: feat: add write-ahead JSONL build audit intent logger",
        _git_date(anchor_utc, hours_ago=18),
    )


def _seed_acme_qa_gate(repos_root: Path, anchor_utc: datetime) -> None:
    """West Production Line (T2): automated policy & contract gate, 3 branches (staging +2 vs prod), NO CI initially."""
    repo_dir = repos_root / "acme-qa-gate"
    _init_repo(repo_dir)

    _write_files(
        repo_dir,
        {
            ".gitignore": STANDARD_GITIGNORE,
            "LICENSE": MIT_LICENSE,
            "CONTRACT.md": (
                "# Acme QA Gate Posture Contract\n\n"
                "Evaluates `acme-public-sdk` telemetry envelopes and enforces Observe / 3 AM release policy gates.\n"
            ),
            "README.md": (
                "# Acme QA Gate\n\n"
                "- Tier: T2\n"
                "- `lineage_parent: acme-build-line`\n"
                "- `canonical_slug: acme-qa-gate`\n"
                "- `display_name: Acme QA Gate`\n\n"
                "Automated policy and contract gate validating releases from `acme-build-line`.\n"
            ),
            "scripts/check_secrets.sh": (
                "#!/usr/bin/env bash\n"
                "set -euo pipefail\n\n"
                'SECRET_EXCLUDE="(\\.env|\\.pem|token\\.secret)$"\n'
                'if git ls-files | grep -Eq "${SECRET_EXCLUDE}"; then\n'
                '  echo "Refusing tracked secret artifact" >&2\n'
                "  exit 1\n"
                "fi\n"
                'if [ -f ".local-token" ]; then\n'
                "  chmod 600 .local-token\n"
                "fi\n"
            ),
            "src/policy.ts": (
                "export interface PostureOverview {\n"
                "  status: 'OK' | 'DEGRADED_OFFLINE';\n"
                "  healthLabel: string;\n"
                "}\n\n"
                "export function formatDegradedOverview(connected: boolean, pct?: number): PostureOverview {\n"
                "  if (!connected || pct === undefined) {\n"
                "    return { status: 'DEGRADED_OFFLINE', healthLabel: 'ctx ?' };\n"
                "  }\n"
                "  return { status: 'OK', healthLabel: `${pct}%` };\n"
                "}\n"
            ),
        },
        executable={"scripts/check_secrets.sh"},
    )
    _commit_all(
        repo_dir,
        "init: acme-qa-gate shell and secret check script",
        _git_date(anchor_utc, days_ago=12),
    )

    _run_git(repo_dir, ["checkout", "-b", "prod"])
    _write_files(
        repo_dir,
        {
            "src/config.ts": (
                "export const GATE_CONFIG = {\n"
                "  defaultPosture: 'observe',\n"
                "  retryOnOffline: false,\n"
                "} as const;\n"
            ),
        },
    )
    _commit_all(
        repo_dir,
        "release: pin prod QA gate configuration",
        _git_date(anchor_utc, days_ago=10),
    )

    _run_git(repo_dir, ["checkout", "-b", "staging"])
    _write_files(
        repo_dir,
        {
            "src/rules.ts": (
                "export const LOCK_RULES = {\n"
                "  lockHttpStatus: 423,\n"
                "  tierAReadOnlyStatus: 403,\n"
                "} as const;\n"
            ),
        },
    )
    _commit_all(
        repo_dir,
        "feat: add 3am lock and tier-a policy constants",
        _git_date(anchor_utc, days_ago=5),
    )

    _write_files(
        repo_dir,
        {
            "src/policy.ts": (
                "export interface PostureOverview {\n"
                "  status: 'OK' | 'DEGRADED_OFFLINE';\n"
                "  healthLabel: string;\n"
                "}\n\n"
                "export function formatDegradedOverview(connected: boolean, pct?: number): PostureOverview {\n"
                "  if (!connected || pct === undefined) {\n"
                "    return { status: 'DEGRADED_OFFLINE', healthLabel: 'ctx ?' };\n"
                "  }\n"
                "  return { status: 'OK', healthLabel: `${pct}%` };\n"
                "}\n\n"
                "export function isReadOnlyPosture(mode: string): boolean {\n"
                "  return mode === 'observe' || mode === '3am';\n"
                "}\n"
            ),
        },
    )
    _commit_all(
        repo_dir,
        "feat: guard read-only posture helper",
        _git_date(anchor_utc, days_ago=3),
    )

    _run_git(repo_dir, ["checkout", "main"])
    _run_git(
        repo_dir,
        ["merge", "--ff-only", "staging"],
        date_iso=_git_date(anchor_utc, days_ago=3),
    )
    _write_files(
        repo_dir,
        {
            "src/formatters.ts": (
                "export function formatDelta(deltaPct: number): string {\n"
                "  if (deltaPct > 0) return `+${deltaPct}%`;\n"
                "  return `${deltaPct}%`;\n"
                "}\n"
            ),
        },
    )
    _commit_all(
        repo_dir,
        "M1: feat: add snapshot delta formatter on main",
        _git_date(anchor_utc, hours_ago=22),
    )


def _seed_acme_telemetry_bus(repos_root: Path, anchor_utc: datetime) -> None:
    """West Production Line (T2 exemplar): 6/6 guardrails PASS (100% health), Lap 2 target, copy-fork parent."""
    repo_dir = repos_root / "acme-telemetry-bus"
    _init_repo(repo_dir)

    _write_files(
        repo_dir,
        {
            ".gitignore": STANDARD_GITIGNORE,
            "LICENSE": MIT_LICENSE,
            "DECISIONS.md": (
                "# Acme Telemetry Bus Decisions\n\n"
                "## ADR-001 — Lease Fencing Precondition\n"
                "- Status: Accepted\n"
                "- Decision: Never clear a stale SQLite WAL lease without explicit `worker_stopped=True` and dated rationale.\n"
                "- SUPERSEDES: rnd-telemetry-v2 experimental streaming replay\n"
            ),
            "CONTRACT.md": (
                "# Acme Telemetry Bus OTLP Contract\n\n"
                "Accepts OTLP/HTTP JSON span batches, buffers in SQLite WAL with lease fencing, and reports honest degraded status.\n"
            ),
            "README.md": (
                "# Acme Telemetry Bus\n\n"
                "- Tier: T2\n"
                "- `lineage_parent: acme-build-line`\n"
                "- `canonical_slug: acme-telemetry-bus`\n"
                "- `display_name: Acme Telemetry Bus`\n\n"
                "Exemplar OTLP ingest and audit collector demonstrating SQLite WAL lease fencing, 0600 O_EXCL token custody,\n"
                "and honest degraded status reporting.\n"
            ),
            ".github/workflows/test.yml": STANDARD_CI_YML,
            "src/__init__.py": '"""Acme telemetry bus exemplar package."""\n',
        },
    )
    _commit_all(
        repo_dir,
        "init: acme-telemetry-bus exemplar repo with CI workflow",
        _git_date(anchor_utc, days_ago=9),
    )

    _write_files(
        repo_dir,
        {
            "src/lock_store.py": _TELEMETRY_BUS_LOCK_STORE,
            "src/ingest_pipeline.py": _TELEMETRY_BUS_PIPELINE,
        },
    )
    _commit_all(
        repo_dir,
        "ADR-001: feat: add WAL BEGIN IMMEDIATE lease fencing and OTLP pipeline",
        _git_date(anchor_utc, days_ago=6),
    )

    _write_files(
        repo_dir,
        {
            "src/token_custody.py": _TELEMETRY_BUS_TOKEN_CUSTODY,
            "src/overview.py": _TELEMETRY_BUS_OVERVIEW,
        },
    )
    _commit_all(
        repo_dir,
        "feat: add 0600 O_EXCL token custody and honest degraded overview",
        _git_date(anchor_utc, days_ago=3),
    )

    _write_files(
        repo_dir,
        {
            "tests/__init__.py": "",
            "tests/test_telemetry.py": (
                '"""Real stdlib unittest suite for acme-telemetry-bus."""\n\n'
                "import stat\n"
                "import tempfile\n"
                "import unittest\n"
                "from pathlib import Path\n\n"
                "from src.ingest_pipeline import SpanRingBuffer, TraceSpanRecord\n"
                "from src.lock_store import LeaseLockStore\n"
                "from src.overview import DEGRADED_OFFLINE, fetch_overview\n"
                "from src.token_custody import write_secret_token\n\n\n"
                "class TelemetryBusTests(unittest.TestCase):\n"
                "    def test_stale_lease_requires_worker_stopped(self) -> None:\n"
                "        with tempfile.TemporaryDirectory() as tmp:\n"
                '            store = LeaseLockStore(Path(tmp) / "leases.sqlite3")\n'
                "            try:\n"
                '                store.acquire("ingest-job-1", "worker-a")\n'
                "                with self.assertRaises(ValueError):\n"
                "                    store.release_stale(\n"
                '                        "ingest-job-1", worker_stopped=False, rationale="still running"\n'
                "                    )\n"
                "                released = store.release_stale(\n"
                '                    "ingest-job-1", worker_stopped=True, rationale="confirmed worker exited"\n'
                "                )\n"
                "                self.assertTrue(released)\n"
                "            finally:\n"
                "                store.close()\n\n"
                "    def test_token_custody_creates_0600_exclusive_file(self) -> None:\n"
                "        with tempfile.TemporaryDirectory() as tmp:\n"
                '            token_file = Path(tmp) / "session.tok"\n'
                '            write_secret_token(token_file, "ephemeral-sandbox-token")\n'
                "            mode = stat.S_IMODE(token_file.stat().st_mode)\n"
                "            self.assertEqual(mode, 0o600)\n"
                "            with self.assertRaises(FileExistsError):\n"
                '                write_secret_token(token_file, "overwrite-attempt")\n\n'
                "    def test_ring_buffer_and_honest_degraded_overview(self) -> None:\n"
                "        buf = SpanRingBuffer(capacity=4)\n"
                '        buf.append_batch([TraceSpanRecord("a" * 32, "b" * 16, "", "acme-telemetry-bus", "ingest", 4.2, "OK")])\n'
                '        self.assertEqual(buf.summarize()["count"], 1)\n'
                "        overview, status = fetch_overview(None)\n"
                "        self.assertIsNone(overview)\n"
                "        self.assertEqual(status, DEGRADED_OFFLINE)\n\n"
                'if __name__ == "__main__":\n'
                "    unittest.main()\n"
            ),
        },
    )
    _commit_all(
        repo_dir,
        "M1: test: add passing unittest suite for lock, token custody, and telemetry pipeline",
        _git_date(anchor_utc, hours_ago=14),
    )


# ---------------------------------------------------------------------------
# East — R&D Lab (5 repos, inner east frontier, `rnd_lab`)
# ---------------------------------------------------------------------------


def _seed_rnd_drift_probe(repos_root: Path, anchor_utc: datetime) -> None:
    """East R&D Lab (Undeclared): Lap 1 hygiene breach (tracked .venv/), NO .gitignore/LICENSE/CI."""
    repo_dir = repos_root / "rnd-drift-probe"
    _init_repo(repo_dir)

    _write_files(
        repo_dir,
        {
            "README.md": (
                "# R&D Drift Probe\n\n"
                "Agent benchmark and drift harness with accidental tracked virtualenv artifacts and undeclared lifecycle tier.\n"
            ),
            "probe.py": (
                '"""Agent drift measurement harness.\n\n'
                "lineage_parent: acme-telemetry-bus\n"
                '"""\n\n'
                "def parse_lines(raw: str) -> list[str]:\n"
                "    return [line.strip() for line in raw.splitlines() if line.strip()]\n"
            ),
            ".venv/pyvenv.cfg": (
                "home = /usr/bin\n"
                "include-system-site-packages = false\n"
                "version = 3.12.0\n"
            ),
            ".venv/lib/site-packages/probe_stub.py": '"""Accidental tracked venv stub."""\nVERSION = "0.1"\n',
        },
    )
    _commit_all(
        repo_dir,
        "spike: commit rnd-drift-probe experiment and accidental venv",
        _git_date(anchor_utc, days_ago=4),
        force_paths=[".venv/pyvenv.cfg", ".venv/lib/site-packages/probe_stub.py"],
    )

    _run_git(repo_dir, ["checkout", "-b", "spike/parser"])
    _write_files(
        repo_dir,
        {"probe_notes.md": "# Probe Notes\n\nComparing agent drift scoring approaches.\n"},
    )
    _commit_all(
        repo_dir,
        "spike: add agent drift tokenization notes",
        _git_date(anchor_utc, days_ago=2),
    )

    _run_git(repo_dir, ["checkout", "main"])
    _write_files(
        repo_dir,
        {
            "probe.py": (
                '"""Agent drift measurement harness.\n\n'
                "lineage_parent: acme-telemetry-bus\n"
                '"""\n\n'
                "def parse_lines(raw: str) -> list[str]:\n"
                "    return [line.strip() for line in raw.splitlines() if line.strip()]\n\n\n"
                "def count_tokens(raw: str) -> int:\n"
                "    return sum(len(line.split()) for line in parse_lines(raw))\n"
            ),
        },
    )
    _commit_all(
        repo_dir,
        "feat: add drift token counter helper",
        _git_date(anchor_utc, hours_ago=12),
    )


def _seed_rnd_telemetry_v2(repos_root: Path, anchor_utc: datetime) -> None:
    """East R&D Lab (Superseded): Lap 3 verdict target + high-similarity copy-fork of acme-telemetry-bus (>= 0.72)."""
    repo_dir = repos_root / "rnd-telemetry-v2"
    _init_repo(repo_dir)

    _write_files(
        repo_dir,
        {
            ".gitignore": STANDARD_GITIGNORE,
            "LICENSE": MIT_LICENSE,
            "README.md": (
                "# R&D Telemetry v2\n\n"
                "- Tier: Superseded\n"
                "- `lineage_parent: acme-telemetry-bus`\n"
                "- `canonical_slug: acme-telemetry-bus`\n"
                "- `SUPERSEDES: none (superseded by acme-telemetry-bus; archive via immutable verdict)`\n\n"
                "## Copy-Fork Cutover Note\n\n"
                "Originated as an experimental streaming replay copy-fork of `acme-telemetry-bus` sharing its WAL lease\n"
                "lock store, OTLP span ring buffer, 0600 O_EXCL token custody, and degraded overview logic. Record an\n"
                "append-only archive verdict and supersede decisions via `supersedes_id` instead of mutating history.\n"
            ),
            "config/lineage.json": json.dumps(
                {
                    "display_name": "R&D Telemetry v2 (Streaming Replay Copy-Fork)",
                    "canonical_slug": "acme-telemetry-bus",
                    "lineage_parent": "acme-telemetry-bus",
                    "status": "superseded",
                },
                indent=2,
            )
            + "\n",
            "src/__init__.py": '"""Experimental telemetry streaming replay copy-fork package."""\n',
            "src/lock_store.py": _TELEMETRY_BUS_LOCK_STORE,
            "src/ingest_pipeline.py": _TELEMETRY_BUS_PIPELINE,
            "src/token_custody.py": _TELEMETRY_BUS_TOKEN_CUSTODY,
            "src/overview.py": _TELEMETRY_BUS_OVERVIEW,
        },
    )
    _commit_all(
        repo_dir,
        "legacy: initial copy-fork snapshot of acme-telemetry-bus",
        _git_date(anchor_utc, days_ago=44),
    )

    _run_git(repo_dir, ["checkout", "-b", "archive/v2-freeze"])
    _write_files(
        repo_dir,
        {
            "FREEZE.md": "# R&D Telemetry v2 Freeze\n\nFrozen ahead of acme-telemetry-bus consolidation.\n"
        },
    )
    _commit_all(
        repo_dir,
        "chore: tag rnd-telemetry-v2 freeze notes",
        _git_date(anchor_utc, days_ago=42),
    )

    _run_git(repo_dir, ["checkout", "main"])
    _write_files(
        repo_dir,
        {
            "README.md": (
                "# R&D Telemetry v2\n\n"
                "- Tier: Superseded\n"
                "- `lineage_parent: acme-telemetry-bus`\n"
                "- `canonical_slug: acme-telemetry-bus`\n"
                "- `SUPERSEDES: none (superseded by acme-telemetry-bus; archive via immutable verdict)`\n\n"
                "## Copy-Fork Cutover Note\n\n"
                "Originated as an experimental streaming replay copy-fork of `acme-telemetry-bus` sharing its WAL lease\n"
                "lock store, OTLP span ring buffer, 0600 O_EXCL token custody, and degraded overview logic. Record an\n"
                "append-only archive verdict and supersede decisions via `supersedes_id` instead of mutating history.\n\n"
                "## Cutover Status\n\n"
                "All active work moved to `acme-telemetry-bus`. Pending immutable archive verdict.\n"
            ),
        },
    )
    _commit_all(
        repo_dir,
        "docs: record cutover notice on superseded rnd-telemetry-v2 trunk",
        _git_date(anchor_utc, days_ago=38),
    )


def _seed_rnd_prompt_forge(repos_root: Path, anchor_utc: datetime) -> None:
    """East R&D Lab (Undeclared): 2 branches, 3 dirty files, prompt routing & eval experiments."""
    repo_dir = repos_root / "rnd-prompt-forge"
    _init_repo(repo_dir)

    _write_files(
        repo_dir,
        {
            ".gitignore": STANDARD_GITIGNORE,
            "LICENSE": MIT_LICENSE,
            "README.md": (
                "# R&D Prompt Forge\n\n"
                "Exploratory prompt routing and evaluation scoring spike.\n"
            ),
            "router.py": (
                '"""Prompt routing eval scorer spike.\n\n'
                "lineage_parent: rnd-drift-probe\n"
                '"""\n\n'
                "def score_batch(passed: int, total: int) -> float:\n"
                "    return round(passed / total, 3) if total else 0.0\n"
            ),
        },
    )
    _commit_all(
        repo_dir,
        "spike: initial prompt routing scorer",
        _git_date(anchor_utc, days_ago=5),
    )

    _run_git(repo_dir, ["checkout", "-b", "spike/routing-eval"])
    _write_files(repo_dir, {"evals.md": "# Prompt Variants\n\nRoute A vs Route B.\n"})
    _commit_all(
        repo_dir,
        "spike: record prompt routing variants",
        _git_date(anchor_utc, days_ago=3),
    )

    _run_git(repo_dir, ["checkout", "main"])
    _write_files(
        repo_dir,
        {
            "router.py": (
                '"""Prompt routing eval scorer spike.\n\n'
                "lineage_parent: rnd-drift-probe\n"
                '"""\n\n'
                "def score_batch(passed: int, total: int) -> float:\n"
                "    return round(passed / total, 3) if total else 0.0\n\n\n"
                "def summarize_prompts(prompts: list[str]) -> int:\n"
                "    return len([s for s in prompts if s.strip()])\n"
            ),
        },
    )
    _commit_all(
        repo_dir,
        "M1: feat: add prompt batch summary",
        _git_date(anchor_utc, hours_ago=20),
    )

    (repo_dir / "router.py").write_text(
        '"""Prompt routing eval scorer spike."""\n\nDEFAULT_SEED = 42\n',
        encoding="utf-8",
    )
    (repo_dir / "scratch_scores.txt").write_text("trial_1=0.84\n", encoding="utf-8")
    (repo_dir / "prompt_todo.md").write_text(
        "# Prompt Forge TODO\n\nAdd baseline fixtures.\n", encoding="utf-8"
    )


def _seed_rnd_model_bench(repos_root: Path, anchor_utc: datetime) -> None:
    """East R&D Lab (T0): local inference quantization benchmark scratchpad with passing unit test."""
    repo_dir = repos_root / "rnd-model-bench"
    _init_repo(repo_dir)

    _write_files(
        repo_dir,
        {
            ".gitignore": STANDARD_GITIGNORE,
            "LICENSE": MIT_LICENSE,
            "README.md": (
                "# R&D Model Bench\n\n"
                "- Tier: T0\n"
                "- `lineage_parent: acme-public-sdk`\n\n"
                "Local inference quantization throughput and token similarity benchmark harness.\n"
            ),
            "src/__init__.py": "",
            "src/quant_bench.py": (
                '"""Lightweight quantization metric and Jaccard helpers."""\n\n'
                "def jaccard(a: set[str], b: set[str]) -> float:\n"
                "    union = a | b\n"
                "    return round(len(a & b) / len(union), 3) if union else 0.0\n"
            ),
            "tests/__init__.py": "",
            "tests/test_quant_bench.py": (
                "import unittest\n"
                "from src.quant_bench import jaccard\n\n"
                "class ModelBenchTests(unittest.TestCase):\n"
                "    def test_jaccard(self) -> None:\n"
                '        self.assertEqual(jaccard({"q4", "q8"}, {"q8", "fp16"}), 0.333)\n'
            ),
        },
    )
    _commit_all(
        repo_dir,
        "init: rnd-model-bench quantization helper and test",
        _git_date(anchor_utc, days_ago=4),
    )
    (repo_dir / "bench_notes.md").write_text(
        "# Quantization Bench\n\nComparing 4-bit vs 8-bit latency.\n", encoding="utf-8"
    )


def _seed_rnd_chaos_sim(repos_root: Path, anchor_utc: datetime) -> None:
    """East R&D Lab (T1, 0 file markers, 0 practice patterns): 4 branches (2 stale >14d -> branch_cap breach), 4 dirty files."""
    repo_dir = repos_root / "rnd-chaos-sim"
    _init_repo(repo_dir)

    _write_files(
        repo_dir,
        {
            ".gitignore": STANDARD_GITIGNORE,
            "LICENSE": MIT_LICENSE,
            "README.md": (
                "# R&D Chaos Sim\n\n"
                "- Tier: T1\n"
                "- `lineage_parent: acme-orchestrator`\n\n"
                "Chaos and failure-mode workload simulator for burst latency and lease drops.\n"
            ),
            "src/__init__.py": "",
            "src/sim.py": (
                '"""Failure-mode and jitter ring-buffer simulator."""\n\n'
                "def mean_latency(values: list[float]) -> float:\n"
                "    return round(sum(values) / len(values), 3) if values else 0.0\n"
            ),
            "tests/__init__.py": "",
            "tests/test_sim.py": (
                "import unittest\n"
                "from src.sim import mean_latency\n\n"
                "class ChaosSimTests(unittest.TestCase):\n"
                "    def test_mean(self) -> None:\n"
                "        self.assertEqual(mean_latency([1.0, 3.0]), 2.0)\n"
            ),
        },
    )
    _commit_all(
        repo_dir,
        "init: rnd-chaos-sim failure-mode simulator",
        _git_date(anchor_utc, days_ago=26),
    )

    # Stale branch 1 (~25d ago)
    _run_git(repo_dir, ["checkout", "-b", "exp/old-burst"])
    _write_files(repo_dir, {"src/old_burst.py": "BURST_WINDOW = 16\n"})
    _commit_all(
        repo_dir,
        "spike: old chaos burst prototype",
        _git_date(anchor_utc, days_ago=25),
    )

    # Stale branch 2 (~18d ago)
    _run_git(repo_dir, ["checkout", "main"])
    _run_git(repo_dir, ["checkout", "-b", "exp/packet-drop"])
    _write_files(repo_dir, {"src/packet_drop.py": "DROP_RATE = 0.05\n"})
    _commit_all(
        repo_dir,
        "spike: packet drop fault draft",
        _git_date(anchor_utc, days_ago=18),
    )

    # Fresh main commit (~16h ago)
    _run_git(repo_dir, ["checkout", "main"])
    _write_files(
        repo_dir,
        {
            "src/sim.py": (
                '"""Failure-mode and jitter ring-buffer simulator."""\n\n'
                "RING_CAPACITY = 256\n\n"
                "def mean_latency(values: list[float]) -> float:\n"
                "    return round(sum(values) / len(values), 3) if values else 0.0\n"
            ),
        },
    )
    _commit_all(
        repo_dir,
        "feat: add ring capacity bound on chaos simulator",
        _git_date(anchor_utc, hours_ago=16),
    )

    # 4th branch checked out -> breaches branch_cap (>3) and shows 2 unpushed commits!
    _run_git(repo_dir, ["checkout", "-b", "exp/ring-buffer"])
    _write_files(
        repo_dir,
        {
            "src/ring.py": "class ChaosRing:\n    def __init__(self, cap: int = 256) -> None:\n        self.cap = cap\n"
        },
    )
    _commit_all(
        repo_dir,
        "feat: prototype chaos ring buffer",
        _git_date(anchor_utc, hours_ago=9),
    )
    _write_files(
        repo_dir,
        {
            "src/ring.py": "class ChaosRing:\n    def __init__(self, cap: int = 512) -> None:\n        self.cap = cap\n"
        },
    )
    _commit_all(
        repo_dir,
        "M1: feat: bump chaos ring default to 512",
        _git_date(anchor_utc, hours_ago=4),
    )

    (repo_dir / "src/sim.py").write_text(
        '"""Failure-mode and jitter ring-buffer simulator."""\n\nRING_CAPACITY = 512\n',
        encoding="utf-8",
    )
    (repo_dir / "src/ring.py").write_text(
        "class ChaosRing:\n    def __init__(self, cap: int = 1024) -> None:\n        self.cap = cap\n",
        encoding="utf-8",
    )
    (repo_dir / "bench_capture.md").write_text(
        "# Chaos Bench Capture\n\nRaw measurements.\n", encoding="utf-8"
    )
    (repo_dir / "jitter_log.txt").write_text("sample_ms=1.4\n", encoding="utf-8")


# ---------------------------------------------------------------------------
# East — Creative Space (4 repos, outer east ridge, `creative_space`)
# ---------------------------------------------------------------------------


def _seed_studio_shader_toy(repos_root: Path, anchor_utc: datetime) -> None:
    """East Creative Space (T0): 2 branches, 2 dirty files, 3D WebGL visual sketches."""
    repo_dir = repos_root / "studio-shader-toy"
    _init_repo(repo_dir)

    _write_files(
        repo_dir,
        {
            ".gitignore": STANDARD_GITIGNORE,
            "LICENSE": MIT_LICENSE,
            "README.md": (
                "# Studio Shader Toy\n\n"
                "- Tier: T0\n"
                "- `lineage_parent: acme-qa-gate`\n\n"
                "3D WebGL visual sketches, contour isoline shaders, and damped orbit camera studies.\n"
            ),
            "src/contour_shader.ts": (
                "export const CONTOUR_FRAG = `#version 300 es\n"
                "precision highp float;\n"
                "out vec4 fragColor;\n"
                "void main() { fragColor = vec4(0.18, 0.72, 0.66, 1.0); }\n"
                "`;\n"
            ),
        },
    )
    _commit_all(
        repo_dir,
        "init: studio-shader-toy contour prototype",
        _git_date(anchor_utc, days_ago=6),
    )

    _run_git(repo_dir, ["checkout", "-b", "spike/contour-grid"])
    _write_files(repo_dir, {"src/grid.ts": "export const GRID_STEP = 0.5;\n"})
    _commit_all(
        repo_dir,
        "spike: tune contour grid spacing",
        _git_date(anchor_utc, days_ago=4),
    )

    _run_git(repo_dir, ["checkout", "main"])
    _write_files(
        repo_dir,
        {
            "src/camera.ts": (
                "export interface OrbitCamera {\n"
                "  yaw: number;\n"
                "  pitch: number;\n"
                "  distance: number;\n"
                "}\n"
            ),
        },
    )
    _commit_all(
        repo_dir,
        "feat: add damped orbit camera prototype",
        _git_date(anchor_utc, hours_ago=11),
    )

    (repo_dir / "src/camera.ts").write_text(
        "export interface OrbitCamera {\n"
        "  yaw: number;\n"
        "  pitch: number;\n"
        "  distance: number;\n"
        "  damping: number;\n"
        "}\n",
        encoding="utf-8",
    )
    (repo_dir / "shader_notes.md").write_text(
        "# Shader Notes\n\nTesting fwidth contour lines.\n", encoding="utf-8"
    )


def _seed_studio_ui_sketch(repos_root: Path, anchor_utc: datetime) -> None:
    """East Creative Space (T0): motion & spatial layout prototypes with tests and 2 dirty files."""
    repo_dir = repos_root / "studio-ui-sketch"
    _init_repo(repo_dir)

    _write_files(
        repo_dir,
        {
            ".gitignore": STANDARD_GITIGNORE,
            "LICENSE": MIT_LICENSE,
            "README.md": (
                "# Studio UI Sketch\n\n"
                "- Tier: T0\n"
                "- `lineage_parent: studio-shader-toy`\n\n"
                "Motion curves, Gaussian peak elevation easing, and spatial layout prototypes.\n"
            ),
            "src/__init__.py": "",
            "src/motion_curve.py": (
                "import math\n\n"
                "def gaussian_peak(dx: float, dz: float, amp: float = 1.0, sigma: float = 0.6) -> float:\n"
                "    return amp * math.exp(-(dx * dx + dz * dz) / (2.0 * sigma * sigma))\n"
            ),
            "tests/__init__.py": "",
            "tests/test_motion_curve.py": (
                "import unittest\n"
                "from src.motion_curve import gaussian_peak\n\n"
                "class MotionCurveTests(unittest.TestCase):\n"
                "    def test_peak_center(self) -> None:\n"
                "        self.assertAlmostEqual(gaussian_peak(0.0, 0.0, 1.5), 1.5)\n"
            ),
        },
    )
    _commit_all(
        repo_dir,
        "init: studio-ui-sketch motion curve formula and test",
        _git_date(anchor_utc, days_ago=3),
    )
    (repo_dir / "motion_tuning.md").write_text(
        "# Motion Tuning\n\nSigma 0.55 vs 0.65.\n", encoding="utf-8"
    )
    (repo_dir / "layout_samples.txt").write_text("peak=1.25\n", encoding="utf-8")


def _seed_studio_story_decks(repos_root: Path, anchor_utc: datetime) -> None:
    """East Creative Space (T0): interactive launch visuals with tests, 2 branches, 2 dirty files."""
    repo_dir = repos_root / "studio-story-decks"
    _init_repo(repo_dir)

    _write_files(
        repo_dir,
        {
            ".gitignore": STANDARD_GITIGNORE,
            "LICENSE": MIT_LICENSE,
            "README.md": (
                "# Studio Story Decks\n\n"
                "- Tier: T0\n"
                "- `lineage_parent: acme-telemetry-bus`\n\n"
                "Interactive launch visuals, trace storyboard stitching, and comet arc easing.\n"
            ),
            "src/__init__.py": "",
            "src/storyboard.py": (
                "def stitch_beats(beats: list[dict]) -> list[tuple[str, str]]:\n"
                '    return [(beats[i]["repoId"], beats[i + 1]["repoId"]) for i in range(len(beats) - 1)]\n'
            ),
            "tests/__init__.py": "",
            "tests/test_storyboard.py": (
                "import unittest\n"
                "from src.storyboard import stitch_beats\n\n"
                "class StoryDeckTests(unittest.TestCase):\n"
                "    def test_stitch(self) -> None:\n"
                '        pairs = stitch_beats([{"repoId": "a"}, {"repoId": "b"}])\n'
                '        self.assertEqual(pairs, [("a", "b")])\n'
            ),
        },
    )
    _commit_all(
        repo_dir,
        "init: studio-story-decks storyboard stitcher and test",
        _git_date(anchor_utc, hours_ago=15),
    )

    _run_git(repo_dir, ["checkout", "-b", "spike/comet-easing"])
    _write_files(
        repo_dir,
        {"src/easing.py": "def ease_out_quad(t: float) -> float:\n    return t * (2.0 - t)\n"},
    )
    _commit_all(
        repo_dir,
        "spike: launch deck arc easing curve",
        _git_date(anchor_utc, hours_ago=9),
    )

    _run_git(repo_dir, ["checkout", "main"])
    (repo_dir / "deck_notes.md").write_text(
        "# Story Deck Notes\n\nPulse halo on arrival.\n", encoding="utf-8"
    )
    (repo_dir / "timing.txt").write_text("default_speed=1.0x\n", encoding="utf-8")


def _seed_studio_audio_synth(repos_root: Path, anchor_utc: datetime) -> None:
    """East Creative Space (T0): ambient audio cues & sketches, 2 branches, 1 dirty file, no CI."""
    repo_dir = repos_root / "studio-audio-synth"
    _init_repo(repo_dir)

    _write_files(
        repo_dir,
        {
            ".gitignore": STANDARD_GITIGNORE,
            "LICENSE": MIT_LICENSE,
            "README.md": (
                "# Studio Audio Synth\n\n"
                "- Tier: T0\n"
                "- `lineage_parent: acme-qa-gate`\n\n"
                "Ambient audio cues, Web Audio envelope sketches, and status chime layouts.\n"
            ),
            "src/cues.ts": (
                "export interface AudioCue {\n"
                "  label: string;\n"
                "  freqHz: number;\n"
                "}\n\n"
                "export const CUES: AudioCue[] = [\n"
                "  { label: 'Arrival', freqHz: 440 },\n"
                "  { label: 'Snapshot', freqHz: 528 },\n"
                "  { label: 'Fault', freqHz: 220 },\n"
                "];\n"
            ),
        },
    )
    _commit_all(
        repo_dir,
        "init: studio-audio-synth ambient audio cues",
        _git_date(anchor_utc, days_ago=5),
    )

    _run_git(repo_dir, ["checkout", "-b", "spike/envelope-curves"])
    _write_files(repo_dir, {"src/envelope.ts": "export const ATTACK_MS = 45;\n"})
    _commit_all(
        repo_dir,
        "spike: test ambient audio envelope attack",
        _git_date(anchor_utc, days_ago=2),
    )

    _run_git(repo_dir, ["checkout", "main"])
    (repo_dir / "synth_notes.md").write_text(
        "# Synth Notes\n\nKeep cues subtle and muted by default.\n", encoding="utf-8"
    )


def seed_sandbox(
    manifest_path: str | Path | None = None,
    *,
    reset: bool = True,
    now_utc: datetime | None = None,
) -> dict[str, Any]:
    """Deterministically generate the 16-repo Acme Software Factory estate, worktrees, and clean SQLite baseline."""
    config: ManifestConfig = load_manifest(manifest_path)
    if not config.is_sandbox_workspace:
        raise PermissionError(
            "Refusing to seed outside SANDBOX_REPOS_ROOT; external workspaces are read-only."
        )

    repos_root = config.workspace_root.resolve()
    if repos_root != SANDBOX_REPOS_ROOT:
        raise PermissionError(f"Target workspace escapes sandbox jail: {repos_root}")

    if reset:
        for path in (repos_root, SANDBOX_WORKTREES_ROOT, QUARANTINE_ROOT):
            if path.exists():
                shutil.rmtree(path)
    repos_root.mkdir(parents=True, exist_ok=True)
    SANDBOX_WORKTREES_ROOT.mkdir(parents=True, exist_ok=True)
    QUARANTINE_ROOT.mkdir(parents=True, exist_ok=True)

    anchor = (now_utc or datetime.now(timezone.utc)).astimezone(timezone.utc).replace(
        minute=0, second=0, microsecond=0
    )

    # West — Product Offering (3 repos)
    _seed_acme_storefront(repos_root, SANDBOX_WORKTREES_ROOT, anchor)
    _seed_acme_billing_api(repos_root, anchor)
    _seed_acme_public_sdk(repos_root, anchor)

    # West — Main Production Line (4 repos)
    _seed_acme_orchestrator(repos_root, SANDBOX_WORKTREES_ROOT, anchor)
    _seed_acme_build_line(repos_root, anchor)
    _seed_acme_qa_gate(repos_root, anchor)
    _seed_acme_telemetry_bus(repos_root, anchor)

    # East — R&D Lab (5 repos)
    _seed_rnd_drift_probe(repos_root, anchor)
    _seed_rnd_telemetry_v2(repos_root, anchor)
    _seed_rnd_prompt_forge(repos_root, anchor)
    _seed_rnd_model_bench(repos_root, anchor)
    _seed_rnd_chaos_sim(repos_root, anchor)

    # East — Creative Space (4 repos)
    _seed_studio_shader_toy(repos_root, anchor)
    _seed_studio_ui_sketch(repos_root, anchor)
    _seed_studio_story_decks(repos_root, anchor)
    _seed_studio_audio_synth(repos_root, anchor)

    seeded_repos = sorted(
        p.name for p in repos_root.iterdir() if p.is_dir() and (p / ".git").exists()
    )

    baseline_snapshot: dict[str, Any] | None = None
    try:
        from backend.collector import collect_portfolio
        from backend.store import StateStore
    except ImportError:
        collect_portfolio = None  # type: ignore[assignment]
        StateStore = None  # type: ignore[assignment]

    if reset and collect_portfolio is not None and StateStore is not None:
        store = StateStore(config.state_dir)
        store.reset_database()
        collected = collect_portfolio(config, active_faults=[])
        baseline_snapshot = store.create_snapshot(
            collected=collected,
            label="Baseline Seed",
        )

    return {
        "estateName": "Acme Software Factory",
        "seededRepos": seeded_repos,
        "repoCount": len(seeded_repos),
        "anchorUtc": anchor.strftime("%Y-%m-%dT%H:%M:%SZ"),
        "baselineSnapshot": baseline_snapshot,
    }


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(
        description="Seed deterministic HoloTopo 16-repo Acme Software Factory sandbox estate."
    )
    parser.add_argument(
        "--reset",
        action="store_true",
        help="Wipe and recreate sandbox/repos/, sandbox/worktrees/, sandbox/quarantine/, and SQLite WAL baseline.",
    )
    parser.add_argument(
        "--manifest",
        default=None,
        help="Optional path to holotopo.manifest.json.",
    )
    args = parser.parse_args(argv)
    summary = seed_sandbox(args.manifest, reset=args.reset or True)
    print(json.dumps(summary, indent=2))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
