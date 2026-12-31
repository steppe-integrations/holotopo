"""Comprehensive zero-dependency unittest suite for the HoloTopo backend."""

from __future__ import annotations

import json
import os
import sqlite3
import subprocess
import sys
import tempfile
import threading
import unittest
import urllib.error
import urllib.request
from http import HTTPStatus
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from typing import Any
from unittest import mock

REPO_ROOT = Path(__file__).resolve().parent.parent.parent
if str(REPO_ROOT) not in sys.path:
    sys.path.insert(0, str(REPO_ROOT))

from backend import launch as launch_mod
from backend import manifest as manifest_mod
from backend import server as server_mod
from backend.collector import collect_portfolio
from backend.manifest import (
    DEFAULT_MANIFEST_PATH,
    QUARANTINE_ROOT,
    SANDBOX_REPOS_ROOT,
    SANDBOX_WORKTREES_ROOT,
    load_manifest,
)
from backend.otel import build_otlp_payload
from backend.progress_feed import clear_progress_cache
from backend.seed_sandbox import AUTHOR_EMAIL, AUTHOR_NAME, seed_sandbox
from backend.server import create_server, inject_live_runtime_meta
from backend.setup import run_setup

EXPECTED_PRODUCT_OFFERING = {
    "acme-storefront",
    "acme-billing-api",
    "acme-public-sdk",
}
EXPECTED_PRODUCTION_LINE = {
    "acme-orchestrator",
    "acme-build-line",
    "acme-qa-gate",
    "acme-telemetry-bus",
}
EXPECTED_RND_LAB = {
    "rnd-drift-probe",
    "rnd-telemetry-v2",
    "rnd-prompt-forge",
    "rnd-model-bench",
    "rnd-chaos-sim",
}
EXPECTED_CREATIVE_SPACE = {
    "studio-shader-toy",
    "studio-ui-sketch",
    "studio-story-decks",
    "studio-audio-synth",
}
EXPECTED_WEST_REPOS = EXPECTED_PRODUCT_OFFERING | EXPECTED_PRODUCTION_LINE
EXPECTED_EAST_REPOS = EXPECTED_RND_LAB | EXPECTED_CREATIVE_SPACE
EXPECTED_ALL_REPOS = EXPECTED_WEST_REPOS | EXPECTED_EAST_REPOS


def _http_request(
    base_url: str,
    path: str,
    *,
    method: str = "GET",
    body: dict[str, Any] | None = None,
) -> tuple[int, dict[str, str], bytes]:
    data = json.dumps(body).encode("utf-8") if body is not None else None
    headers = {"Content-Type": "application/json"} if data is not None else {}
    req = urllib.request.Request(
        f"{base_url}{path}",
        data=data,
        headers=headers,
        method=method,
    )
    try:
        with urllib.request.urlopen(req, timeout=15) as resp:
            return resp.status, dict(resp.headers.items()), resp.read()
    except urllib.error.HTTPError as err:
        try:
            payload = err.read()
            hdrs = dict(err.headers.items())
            code = int(err.code)
        finally:
            err.close()
        return code, hdrs, payload


def _http_json(
    base_url: str,
    path: str,
    *,
    method: str = "GET",
    body: dict[str, Any] | None = None,
) -> tuple[int, dict[str, Any]]:
    status, _, raw = _http_request(base_url, path, method=method, body=body)
    return status, json.loads(raw.decode("utf-8"))


def _git_cmd(cwd: Path, args: list[str]) -> subprocess.CompletedProcess[str]:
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
    return subprocess.run(
        ["git", *args],
        cwd=str(cwd),
        env=env,
        capture_output=True,
        text=True,
        check=True,
    )


class HoloTopoBackendTestSuite(unittest.TestCase):
    @classmethod
    def setUpClass(cls) -> None:
        seed_sandbox(reset=True)
        cls.server = create_server(host="127.0.0.1", port=0)
        host, port = cls.server.server_address
        cls.base_url = f"http://{host}:{port}"
        cls.thread = threading.Thread(target=cls.server.serve_forever, daemon=True)
        cls.thread.start()

    @classmethod
    def tearDownClass(cls) -> None:
        cls.server.shutdown()
        cls.server.server_close()
        cls.thread.join(timeout=5)

    def _reset_sandbox(self) -> dict[str, Any]:
        code, mode_resp = _http_json(
            self.base_url, "/api/mode", method="POST", body={"mode": "observe"}
        )
        self.assertEqual(code, HTTPStatus.OK, mode_resp)
        code, resp = _http_json(self.base_url, "/api/sandbox/reset", method="POST", body={})
        self.assertEqual(code, HTTPStatus.OK, resp)
        return resp["state"]

    def test_01_deterministic_16_repo_acme_factory_seeding_and_telemetry_bus_unittest(self) -> None:
        summary = seed_sandbox(reset=True)
        self.assertEqual(summary["estateName"], "Acme Software Factory")
        self.assertEqual(summary["repoCount"], 16)
        self.assertEqual(set(summary["seededRepos"]), EXPECTED_ALL_REPOS)
        self.assertIsNotNone(summary["baselineSnapshot"])
        self.assertEqual(summary["baselineSnapshot"]["id"], 1)

        # Verify synthetic author identity on seeded commits (no personal email).
        log_proc = _git_cmd(
            SANDBOX_REPOS_ROOT / "acme-telemetry-bus",
            ["log", "-n", "1", "--format=%an <%ae>"],
        )
        self.assertEqual(log_proc.stdout.strip(), f"{AUTHOR_NAME} <{AUTHOR_EMAIL}>")

        # Verify worktrees under sandbox/worktrees/
        self.assertTrue((SANDBOX_WORKTREES_ROOT / "acme-orchestrator-wt1").is_dir())
        self.assertTrue((SANDBOX_WORKTREES_ROOT / "acme-orchestrator-wt2").is_dir())
        self.assertTrue((SANDBOX_WORKTREES_ROOT / "acme-storefront-wt1").is_dir())

        # Run acme-telemetry-bus's own real unittest suite.
        test_proc = subprocess.run(
            [sys.executable, "-m", "unittest", "discover", "-s", "tests", "-v"],
            cwd=str(SANDBOX_REPOS_ROOT / "acme-telemetry-bus"),
            capture_output=True,
            text=True,
            check=False,
        )
        self.assertEqual(test_proc.returncode, 0, test_proc.stderr + test_proc.stdout)

    def test_02_collector_4zone_topography_guardrails_ontology_and_modules(self) -> None:
        state = self._reset_sandbox()

        # Check /api/health exposes modules & version cleanly
        code, health = _http_json(self.base_url, "/api/health")
        self.assertEqual(code, HTTPStatus.OK)
        self.assertEqual(health["service"], "holotopo-api")
        self.assertEqual(health["mode"], "observe")
        self.assertIn("modules", health)
        self.assertTrue(health["modules"]["core-topography"])
        self.assertEqual(len(health["modules"]), 7)

        # Clean HudState schema (exact public allow-listed keys; zero legacy bridge fields)
        expected_state_keys = {
            "collectedAt",
            "mode",
            "modules",
            "workspace",
            "manifest",
            "portfolio",
            "topography",
            "repos",
            "lineageLinks",
            "similarityLinks",
            "traceHops",
            "quarantineRepos",
            "ontologyCoverage",
            "assessmentSummary",
            "otel",
            "progressFeed",
            "snapshots",
            "verdicts",
            "faults",
            "intents",
            "laps",
        }
        self.assertEqual(set(state.keys()), expected_state_keys)
        self.assertEqual(state["modules"], health["modules"])
        self.assertEqual(state["manifest"]["modules"], health["modules"])
        self.assertEqual(state["portfolio"]["repoCount"], 16)
        self.assertEqual(state["topography"]["westCount"], 7)
        self.assertEqual(state["topography"]["eastCount"], 9)
        self.assertEqual(state["topography"]["westLabel"], "PRODUCTION & PRODUCT")
        self.assertEqual(state["topography"]["eastLabel"], "R&D LAB & CREATIVE")
        self.assertEqual(
            state["topography"]["zoneCounts"],
            {
                "product_offering": 3,
                "production_line": 4,
                "rnd_lab": 5,
                "creative_space": 4,
            },
        )

        repos_by_id = {r["id"]: r for r in state["repos"]}
        west_ids = {r["id"] for r in state["repos"] if r["governanceSide"] == "ontology"}
        east_ids = {r["id"] for r in state["repos"] if r["governanceSide"] != "ontology"}
        self.assertEqual(west_ids, EXPECTED_WEST_REPOS)
        self.assertEqual(east_ids, EXPECTED_EAST_REPOS)

        # Verify exact 4-zone assignments & monotonic West->East X ordering
        by_zone: dict[str, set[str]] = {}
        for r in state["repos"]:
            by_zone.setdefault(r["factoryZone"], set()).add(r["id"])
        self.assertEqual(by_zone["product_offering"], EXPECTED_PRODUCT_OFFERING)
        self.assertEqual(by_zone["production_line"], EXPECTED_PRODUCTION_LINE)
        self.assertEqual(by_zone["rnd_lab"], EXPECTED_RND_LAB)
        self.assertEqual(by_zone["creative_space"], EXPECTED_CREATIVE_SPACE)

        max_po_x = max(repos_by_id[rid]["x"] for rid in EXPECTED_PRODUCT_OFFERING)
        min_pl_x = min(repos_by_id[rid]["x"] for rid in EXPECTED_PRODUCTION_LINE)
        max_pl_x = max(repos_by_id[rid]["x"] for rid in EXPECTED_PRODUCTION_LINE)
        min_rl_x = min(repos_by_id[rid]["x"] for rid in EXPECTED_RND_LAB)
        max_rl_x = max(repos_by_id[rid]["x"] for rid in EXPECTED_RND_LAB)
        min_cs_x = min(repos_by_id[rid]["x"] for rid in EXPECTED_CREATIVE_SPACE)
        self.assertLess(max_po_x, min_pl_x)
        self.assertLess(max_pl_x, -1.0)
        self.assertGreater(min_rl_x, 1.0)
        self.assertLess(max_rl_x, min_cs_x)

        expected_repo_keys = {
            "id",
            "name",
            "displayName",
            "canonicalSlug",
            "tier",
            "targetTier",
            "tierLabel",
            "isActive",
            "healthPct",
            "passingGuardrails",
            "totalGuardrails",
            "riskScore",
            "hasCriticalBreach",
            "activeFaultCount",
            "activeFaults",
            "currentBranch",
            "defaultBranch",
            "branchCount",
            "staleBranchCount",
            "branches",
            "commitCount",
            "sessionCount",
            "mainAgeDays",
            "stagingAheadOfProd",
            "trackedFiles",
            "docFiles",
            "codeFiles",
            "docToCodeRatio",
            "dirtyCount",
            "dirtyFiles",
            "stagedFiles",
            "untrackedFiles",
            "unpushedCommits",
            "worktreeCount",
            "milestoneCount",
            "recentCommits",
            "commitsLast24h",
            "commitsLast7d",
            "lineageParents",
            "guardrails",
            "failingGuardrails",
            "practices",
            "practiceEvidence",
            "governanceSide",
            "governanceMarkers",
            "factoryZone",
            "factoryZoneLabel",
            "x",
            "z",
            "elevation",
            "driftScore",
            "entropyScore",
            "ontologyScore",
            "resourceCluster",
            "similarRepos",
            "quarantine",
            "assessment",
            "otel",
            "crew",
        }
        zone_labels = {
            "product_offering": "Product Offering",
            "production_line": "Production Line",
            "rnd_lab": "R&D Lab",
            "creative_space": "Creative Space",
        }
        for r in state["repos"]:
            self.assertEqual(set(r.keys()), expected_repo_keys)
            self.assertEqual(r["factoryZoneLabel"], zone_labels[r["factoryZone"]])
            if r["governanceSide"] == "ontology":
                self.assertLess(r["x"], -0.55)
            else:
                self.assertGreater(r["x"], 0.55)

        # Key training repos
        drift = repos_by_id["rnd-drift-probe"]
        self.assertTrue(drift["hasCriticalBreach"])
        self.assertGreaterEqual(drift["driftScore"], 90)
        hygiene = next(g for g in drift["guardrails"] if g["id"] == "hygiene_clean")
        self.assertFalse(hygiene["passed"])

        build_line = repos_by_id["acme-build-line"]
        self.assertGreater(build_line["branchCount"], 3)
        self.assertTrue(build_line["hasCriticalBreach"])

        telemetry_bus = repos_by_id["acme-telemetry-bus"]
        self.assertEqual(telemetry_bus["healthPct"], 100)
        self.assertFalse(telemetry_bus["hasCriticalBreach"])
        self.assertLess(telemetry_bus["driftScore"], 90)

        # Assessment coverage across contracts, registry.json, app-registry.json
        self.assertGreaterEqual(state["assessmentSummary"]["totalContracts"], 1)
        self.assertGreaterEqual(state["assessmentSummary"]["totalRegisteredTools"], 1)
        self.assertGreaterEqual(state["assessmentSummary"]["totalRegisteredApps"], 1)

        # Practice-to-Ontology rules detected
        self.assertEqual(len(state["ontologyCoverage"]), 7)
        matched_rules = [r for r in state["ontologyCoverage"] if r["matchedRepoCount"] > 0]
        self.assertEqual(len(matched_rules), 7)

        # Verify disabling structural-similarity in manifest suppresses similarityLinks while keeping coords
        with tempfile.TemporaryDirectory() as tmp:
            raw = json.loads(DEFAULT_MANIFEST_PATH.read_text(encoding="utf-8"))
            raw["workspaceRoot"] = str(SANDBOX_REPOS_ROOT)
            raw["modules"]["structural-similarity"] = False
            custom_manifest = Path(tmp) / "custom.local.json"
            custom_manifest.write_text(json.dumps(raw), encoding="utf-8")
            cfg = load_manifest(custom_manifest)
            self.assertFalse(cfg.modules["structural-similarity"])
            self.assertTrue(cfg.modules["core-topography"])
            collected = collect_portfolio(cfg)
            self.assertEqual(collected["similarityLinks"], [])
            self.assertEqual(len(collected["repos"]), 16)
            self.assertTrue(all(r["x"] != 0.0 for r in collected["repos"]))

    def test_03_tfidf_similarity_and_rnd_telemetry_v2_copy_fork(self) -> None:
        state = self._reset_sandbox()
        pairs = state["assessmentSummary"]["copyForkPairs"]
        match = next(
            (
                p
                for p in pairs
                if {p["source"], p["target"]} == {"rnd-telemetry-v2", "acme-telemetry-bus"}
            ),
            None,
        )
        self.assertIsNotNone(
            match, f"Expected rnd-telemetry-v2 <-> acme-telemetry-bus copy-fork; got {pairs}"
        )
        self.assertGreaterEqual(match["score"], 0.72)

        repos_by_id = {r["id"]: r for r in state["repos"]}
        v2_forks = repos_by_id["rnd-telemetry-v2"]["assessment"]["copyForkOf"]
        self.assertTrue(any(f["repoId"] == "acme-telemetry-bus" for f in v2_forks))
        self.assertTrue(len(state["similarityLinks"]) >= 1)

    def test_04_live_snapshot_and_delta_calculation(self) -> None:
        state0 = self._reset_sandbox()
        self.assertEqual(len(state0["snapshots"]), 1)

        # Improve one guardrail so snapshot #2 has a positive delta
        code, fix_resp = _http_json(
            self.base_url,
            "/api/actions/selfcap-fix",
            method="POST",
            body={"repoId": "acme-qa-gate", "action": "add_ci_workflow"},
        )
        self.assertEqual(code, HTTPStatus.OK, fix_resp)

        code, snap_resp = _http_json(
            self.base_url,
            "/api/snapshots",
            method="POST",
            body={"label": "Post CI Fix"},
        )
        self.assertEqual(code, HTTPStatus.OK, snap_resp)
        self.assertEqual(len(snap_resp["state"]["snapshots"]), 2)
        self.assertGreater(snap_resp["state"]["portfolio"]["snapshotDeltaPct"], 0)
        self.assertGreaterEqual(snap_resp["state"]["otel"]["sources"]["internal_scan"], 1)

    def test_05_lap_1_hygiene_and_branch_cap(self) -> None:
        state0 = self._reset_sandbox()
        lap1_before = next(l for l in state0["laps"] if l["id"] == "lap-1")
        self.assertFalse(lap1_before["passed"])

        code, r1 = _http_json(
            self.base_url,
            "/api/actions/selfcap-fix",
            method="POST",
            body={"repoId": "rnd-drift-probe", "action": "clean_venv_leak"},
        )
        self.assertEqual(code, HTTPStatus.OK, r1)

        code, r2 = _http_json(
            self.base_url,
            "/api/actions/selfcap-fix",
            method="POST",
            body={"repoId": "acme-build-line", "action": "prune_stale_branches"},
        )
        self.assertEqual(code, HTTPStatus.OK, r2)

        lap1_after = next(l for l in r2["state"]["laps"] if l["id"] == "lap-1")
        self.assertTrue(lap1_after["passed"], lap1_after)
        repos_by_id = {r["id"]: r for r in r2["state"]["repos"]}
        self.assertLessEqual(repos_by_id["acme-build-line"]["branchCount"], 3)

    def test_06_lap_2_fault_inject_refuse_and_fenced_resolve(self) -> None:
        self._reset_sandbox()

        code, inj = _http_json(
            self.base_url,
            "/api/actions/fault",
            method="POST",
            body={
                "op": "inject",
                "repoId": "acme-telemetry-bus",
                "faultType": "stale_lease",
                "rationale": "Simulated crashed telemetry collector worker lease",
            },
        )
        self.assertEqual(code, HTTPStatus.OK, inj)
        tb = next(r for r in inj["state"]["repos"] if r["id"] == "acme-telemetry-bus")
        self.assertEqual(tb["driftScore"], 98)
        self.assertTrue(tb["hasCriticalBreach"])

        # Refuse resolve without workerStopped=True
        code, bad1 = _http_json(
            self.base_url,
            "/api/actions/fault",
            method="POST",
            body={
                "op": "resolve",
                "repoId": "acme-telemetry-bus",
                "faultType": "stale_lease",
                "workerStopped": False,
                "rationale": "premature clear",
            },
        )
        self.assertEqual(code, HTTPStatus.BAD_REQUEST, bad1)

        # Refuse resolve with blank rationale
        code, bad2 = _http_json(
            self.base_url,
            "/api/actions/fault",
            method="POST",
            body={
                "op": "resolve",
                "repoId": "acme-telemetry-bus",
                "faultType": "stale_lease",
                "workerStopped": True,
                "rationale": "   ",
            },
        )
        self.assertEqual(code, HTTPStatus.BAD_REQUEST, bad2)

        # Fenced resolve succeeds and passes Lap 2
        code, ok = _http_json(
            self.base_url,
            "/api/actions/fault",
            method="POST",
            body={
                "op": "resolve",
                "repoId": "acme-telemetry-bus",
                "faultType": "stale_lease",
                "workerStopped": True,
                "rationale": "2026-12-30: confirmed worker process exited cleanly",
            },
        )
        self.assertEqual(code, HTTPStatus.OK, ok)
        lap2 = next(l for l in ok["state"]["laps"] if l["id"] == "lap-2")
        self.assertTrue(lap2["passed"], lap2)

    def test_07_lap_3_immutable_verdict_and_supersession(self) -> None:
        self._reset_sandbox()

        code, v1_resp = _http_json(
            self.base_url,
            "/api/verdicts",
            method="POST",
            body={
                "repoId": "rnd-telemetry-v2",
                "action": "archive",
                "rationale": "Superseded copy-fork of acme-telemetry-bus.",
            },
        )
        self.assertEqual(code, HTTPStatus.OK, v1_resp)
        v1_id = v1_resp["effect"]["verdict"]["id"]

        # Verify SQLite append-only triggers block UPDATE & DELETE directly
        conn = sqlite3.connect(str(self.server.context.store.db_path))
        try:
            with self.assertRaises(sqlite3.IntegrityError):
                conn.execute("UPDATE verdicts SET action = 'keep' WHERE id = ?", (v1_id,))
            with self.assertRaises(sqlite3.IntegrityError):
                conn.execute("DELETE FROM verdicts WHERE id = ?", (v1_id,))
        finally:
            conn.close()

        code, v2_resp = _http_json(
            self.base_url,
            "/api/verdicts",
            method="POST",
            body={
                "repoId": "rnd-telemetry-v2",
                "action": "consolidate",
                "rationale": "Supersede with explicit lineage tag before archival.",
                "supersedesId": v1_id,
            },
        )
        self.assertEqual(code, HTTPStatus.OK, v2_resp)
        verdicts = v2_resp["state"]["verdicts"]
        self.assertEqual(len(verdicts), 2)
        self.assertTrue(verdicts[0]["isSuperseded"])
        self.assertEqual(verdicts[1]["supersedesId"], v1_id)

        lap3 = next(l for l in v2_resp["state"]["laps"] if l["id"] == "lap-3")
        self.assertTrue(lap3["passed"], lap3)

    def test_08_all_selfcap_fixes_reach_100_pct_health(self) -> None:
        state = self._reset_sandbox()
        for repo in state["repos"]:
            for g in repo["failingGuardrails"]:
                code, resp = _http_json(
                    self.base_url,
                    "/api/actions/selfcap-fix",
                    method="POST",
                    body={"repoId": repo["id"], "action": g["remediationAction"]},
                )
                self.assertEqual(code, HTTPStatus.OK, resp)

        code, final_state = _http_json(self.base_url, "/api/state")
        self.assertEqual(code, HTTPStatus.OK)
        self.assertEqual(final_state["portfolio"]["overallHealthPct"], 100)
        self.assertEqual(final_state["portfolio"]["criticalBreachCount"], 0)

    def test_09_3am_lock_http_423_negative_control_including_quarantine(self) -> None:
        self._reset_sandbox()

        code, mode_resp = _http_json(
            self.base_url, "/api/mode", method="POST", body={"mode": "3am"}
        )
        self.assertEqual(code, HTTPStatus.OK, mode_resp)
        self.assertEqual(mode_resp["mode"], "3am")

        mutating_cases = [
            ("/api/snapshots", {"label": "blocked"}),
            (
                "/api/verdicts",
                {"repoId": "rnd-telemetry-v2", "action": "archive", "rationale": "blocked"},
            ),
            (
                "/api/actions/selfcap-fix",
                {"repoId": "rnd-drift-probe", "action": "clean_venv_leak"},
            ),
            (
                "/api/actions/fault",
                {"op": "inject", "repoId": "acme-telemetry-bus", "faultType": "stale_lease"},
            ),
            ("/api/sandbox/reset", {}),
            ("/api/quarantine/clone", {"repoId": "rnd-drift-probe"}),
            (
                "/api/quarantine/fix",
                {"repoId": "rnd-drift-probe", "action": "clean_venv_leak"},
            ),
            ("/api/quarantine/discard", {"repoId": "rnd-drift-probe"}),
        ]
        for route, payload in mutating_cases:
            st, body = _http_json(self.base_url, route, method="POST", body=payload)
            self.assertEqual(st, HTTPStatus.LOCKED, f"{route}: {body}")
            self.assertEqual(body["code"], "LOCKED_3AM")
            self.assertEqual(body["intent"]["status"], "refused")

        # Passive OTLP ingest remains allowed in 3 AM posture!
        otlp = build_otlp_payload(
            service_name="acme-telemetry-bus",
            spans=[{"name": "passive.heartbeat", "durationMs": 2.5, "statusCode": "OK"}],
        )
        st_otel, body_otel = _http_json(self.base_url, "/v1/traces", method="POST", body=otlp)
        self.assertEqual(st_otel, HTTPStatus.OK, body_otel)
        self.assertEqual(body_otel["acceptedSpans"], 1)

        # Unlock back to observe
        code, back = _http_json(
            self.base_url, "/api/mode", method="POST", body={"mode": "observe"}
        )
        self.assertEqual(code, HTTPStatus.OK, back)

    def test_10_path_traversal_jail_negative_control(self) -> None:
        self._reset_sandbox()
        for bad_repo in ("../etc", "a/b", "..", ".hidden"):
            code, body = _http_json(
                self.base_url,
                "/api/actions/selfcap-fix",
                method="POST",
                body={"repoId": bad_repo, "action": "clean_venv_leak"},
            )
            self.assertEqual(code, HTTPStatus.FORBIDDEN, f"{bad_repo}: {body}")
            self.assertEqual(body["code"], "PATH_JAIL_VIOLATION")

        code, body = _http_json(
            self.base_url,
            "/api/actions/selfcap-fix",
            method="POST",
            body={
                "repoId": "rnd-drift-probe",
                "action": "clean_venv_leak",
                "targetPath": "../../outside",
            },
        )
        self.assertEqual(code, HTTPStatus.FORBIDDEN, body)

        code, body = _http_json(
            self.base_url,
            "/api/quarantine/clone",
            method="POST",
            body={"repoId": "../escape"},
        )
        self.assertEqual(code, HTTPStatus.FORBIDDEN, body)

        status, _, raw = _http_request(self.base_url, "/%2e%2e/holotopo.manifest.json")
        self.assertEqual(status, HTTPStatus.FORBIDDEN, raw)

    def test_11_external_workspace_tier_a_403_and_tier_b_c_quarantine_e2e(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            ext_ws = Path(tmp) / "external-ws"
            ext_repo = ext_ws / "alpha-service"
            ext_repo.mkdir(parents=True)
            _git_cmd(ext_repo, ["init", "-b", "main"])
            _git_cmd(ext_repo, ["config", "user.name", AUTHOR_NAME])
            _git_cmd(ext_repo, ["config", "user.email", AUTHOR_EMAIL])
            (ext_repo / "README.md").write_text("# Alpha Service\n\nNo tier yet.\n", encoding="utf-8")
            (ext_repo / ".venv").mkdir()
            (ext_repo / ".venv" / "pyvenv.cfg").write_text("version = 3.12\n", encoding="utf-8")
            _git_cmd(ext_repo, ["add", "-A"])
            _git_cmd(ext_repo, ["add", "-f", ".venv/pyvenv.cfg"])
            _git_cmd(ext_repo, ["commit", "-m", "init external repo"])
            orig_head = _git_cmd(ext_repo, ["rev-parse", "HEAD"]).stdout.strip()

            ext_server = create_server(
                workspace_override=ext_ws,
                host="127.0.0.1",
                port=0,
            )
            ext_host, ext_port = ext_server.server_address
            ext_url = f"http://{ext_host}:{ext_port}"
            t = threading.Thread(target=ext_server.serve_forever, daemon=True)
            t.start()
            try:
                code, state = _http_json(ext_url, "/api/state")
                self.assertEqual(code, HTTPStatus.OK)
                self.assertEqual(state["workspace"]["safetyTier"], "tier-a-readonly")
                self.assertTrue(state["workspace"]["readOnlyExternal"])
                # Sensible external fallback zone
                self.assertEqual(state["repos"][0]["factoryZone"], "rnd_lab")
                self.assertEqual(state["repos"][0]["factoryZoneLabel"], "R&D Lab")

                # All direct mutations must return HTTP 403
                for route, payload in (
                    ("/api/snapshots", {"label": "no"}),
                    ("/api/verdicts", {"repoId": "alpha-service", "action": "archive", "rationale": "no"}),
                    ("/api/actions/selfcap-fix", {"repoId": "alpha-service", "action": "clean_venv_leak"}),
                    ("/api/actions/fault", {"op": "inject", "repoId": "alpha-service", "faultType": "stale_lease"}),
                    ("/api/sandbox/reset", {}),
                ):
                    st, err_body = _http_json(ext_url, route, method="POST", body=payload)
                    self.assertEqual(st, HTTPStatus.FORBIDDEN, f"{route}: {err_body}")
                    self.assertEqual(err_body["code"], "PATH_JAIL_VIOLATION")

                # Tier-B clone into sandbox/quarantine/alpha-service
                st, clone_resp = _http_json(
                    ext_url, "/api/quarantine/clone", method="POST", body={"repoId": "alpha-service"}
                )
                self.assertEqual(st, HTTPStatus.OK, clone_resp)
                self.assertTrue((QUARANTINE_ROOT / "alpha-service" / ".git").exists())

                # Tier-B fix strictly inside quarantine
                st, fix_resp = _http_json(
                    ext_url,
                    "/api/quarantine/fix",
                    method="POST",
                    body={"repoId": "alpha-service", "action": "clean_venv_leak"},
                )
                self.assertEqual(st, HTTPStatus.OK, fix_resp)
                self.assertTrue(fix_resp["effect"]["quarantine"])

                # Switch to 3 AM lock and confirm Tier-C diff export STILL works (read-only!)
                _http_json(ext_url, "/api/mode", method="POST", body={"mode": "3am"})
                st, diff_resp = _http_json(ext_url, "/api/quarantine/diff?repoId=alpha-service")
                self.assertEqual(st, HTTPStatus.OK, diff_resp)
                self.assertGreaterEqual(diff_resp["aheadCommits"], 1)
                self.assertIn(".gitignore", diff_resp["patch"])
                self.assertTrue(len(diff_resp["recipeCommands"]) >= 3)

                # Confirm source external repo was NOT touched (0 bytes written!)
                self.assertEqual(
                    _git_cmd(ext_repo, ["rev-parse", "HEAD"]).stdout.strip(), orig_head
                )
                self.assertTrue((ext_repo / ".venv" / "pyvenv.cfg").is_file())

                # Unlock and discard quarantine clone cleanly
                _http_json(ext_url, "/api/mode", method="POST", body={"mode": "observe"})
                st, disc = _http_json(
                    ext_url,
                    "/api/quarantine/discard",
                    method="POST",
                    body={"repoId": "alpha-service"},
                )
                self.assertEqual(st, HTTPStatus.OK, disc)
                self.assertFalse((QUARANTINE_ROOT / "alpha-service").exists())
            finally:
                ext_server.shutdown()
                ext_server.server_close()
                t.join(timeout=5)

    def test_12_otlp_http_traces_ingest_parent_child_errors_and_sources(self) -> None:
        self._reset_sandbox()
        trace_id = "11" * 16
        root_span_id = "aa" * 8
        child_span_id = "bb" * 8
        payload = build_otlp_payload(
            service_name="acme-build-line-api",
            spans=[
                {
                    "traceId": trace_id,
                    "spanId": root_span_id,
                    "name": "build.dispatch",
                    "durationMs": 14.5,
                    "statusCode": "OK",
                    "attributes": {"repo.id": "acme-build-line"},
                },
                {
                    "traceId": trace_id,
                    "spanId": child_span_id,
                    "parentSpanId": root_span_id,
                    "name": "storefront.publish",
                    "durationMs": 42.0,
                    "statusCode": "ERROR",
                    "attributes": {"repo.id": "acme-storefront"},
                },
            ],
        )
        code, ingest = _http_json(self.base_url, "/v1/traces", method="POST", body=payload)
        self.assertEqual(code, HTTPStatus.OK, ingest)
        self.assertEqual(ingest["acceptedSpans"], 2)
        self.assertEqual(ingest["errorSpans"], 1)

        code, traces = _http_json(self.base_url, "/api/otel/traces?limit=20")
        self.assertEqual(code, HTTPStatus.OK)
        self.assertEqual(set(traces["summary"]["sources"].keys()), {"otlp_direct", "internal_scan"})
        self.assertEqual(traces["summary"]["sources"]["otlp_direct"], 2)
        self.assertEqual(traces["summary"]["errorSpans"], 1)

        code, state = _http_json(self.base_url, "/api/state")
        self.assertEqual(code, HTTPStatus.OK)
        sf = next(r for r in state["repos"] if r["id"] == "acme-storefront")
        self.assertEqual(sf["otel"]["errorCount"], 1)
        self.assertGreaterEqual(sf["driftScore"], 92)
        self.assertTrue(sf["hasCriticalBreach"])

    def test_13_progress_feed_disabled_live_mock_and_honest_offline(self) -> None:
        self._reset_sandbox()
        clear_progress_cache()

        # Disabled by default in holotopo.manifest.json
        code, disabled_pf = _http_json(self.base_url, "/api/progress")
        self.assertEqual(code, HTTPStatus.OK)
        self.assertFalse(disabled_pf["enabled"])
        self.assertEqual(disabled_pf["status"], "disabled")
        self.assertIsNone(disabled_pf["pct"])

        # Spin up mock read-only progress JSON server using Factory Crew roster
        mock_payload = {
            "generated": 1798620000,
            "leader": "Forge-Bot",
            "agents": [
                {
                    "name": "Forge-Bot",
                    "role": "Line Builder",
                    "status": "active",
                    "thread": "#acme-build-line",
                    "last_seen": 1798619900,
                },
                {
                    "name": "forge-bot",
                    "role": "Line Builder helper",
                    "status": "recent",
                    "thread": "#acme-build-line",
                    "last_seen": 1798619500,
                },
                {
                    "name": "Sentinel",
                    "role": "QA Gatekeeper",
                    "status": "idle",
                    "thread": "#acme-telemetry-bus",
                    "last_seen": 1798610000,
                },
            ],
            "sections": [
                {
                    "title": "Acme Build Line Hardening",
                    "items": [
                        {"title": "Path jail audit", "state": "done"},
                        {"title": "Branch cap cleanup", "state": "open"},
                    ],
                },
                {
                    "title": "Acme Telemetry Bus Recovery",
                    "items": [
                        {"title": "Clear stale WAL lease", "state": "blocked"},
                    ],
                },
            ],
            "jobs": [
                {"name": "nightly-topography-snapshot", "state": "scheduled", "next_run": 1798630000}
            ],
        }

        class MockProgressHandler(BaseHTTPRequestHandler):
            def log_message(self, format: str, *args: Any) -> None:
                return

            def do_GET(self) -> None:
                raw = json.dumps(mock_payload).encode("utf-8")
                self.send_response(HTTPStatus.OK)
                self.send_header("Content-Type", "application/json")
                self.send_header("Content-Length", str(len(raw)))
                self.end_headers()
                self.wfile.write(raw)

        mock_srv = ThreadingHTTPServer(("127.0.0.1", 0), MockProgressHandler)
        m_host, m_port = mock_srv.server_address
        m_url = f"http://{m_host}:{m_port}/api/progress.json"
        m_thread = threading.Thread(target=mock_srv.serve_forever, daemon=True)
        m_thread.start()

        pf_server = create_server(progress_url_override=m_url, host="127.0.0.1", port=0)
        p_host, p_port = pf_server.server_address
        p_url = f"http://{p_host}:{p_port}"
        p_thread = threading.Thread(target=pf_server.serve_forever, daemon=True)
        p_thread.start()

        try:
            code, pf = _http_json(p_url, "/api/progress?refresh=1")
            self.assertEqual(code, HTTPStatus.OK)
            self.assertTrue(pf["connected"])
            self.assertEqual(pf["status"], "connected")
            self.assertEqual(len(pf["flow"]["identityCollisions"]), 1)
            self.assertEqual(pf["flow"]["identityCollisions"][0]["canonical"], "forge-bot")
            self.assertEqual(pf["flow"]["orphanBlockerCount"], 1)
            self.assertIn("acme-build-line", pf["byRepo"])
            self.assertTrue(len(pf["checkinHops"]) >= 3)

            # Shut down upstream mock server -> honest offline degradation (pct is None, NOT 0!)
            mock_srv.shutdown()
            mock_srv.server_close()
            m_thread.join(timeout=5)
            clear_progress_cache()

            code, offline = _http_json(p_url, "/api/progress?refresh=1")
            self.assertEqual(code, HTTPStatus.OK)
            self.assertTrue(offline["enabled"])
            self.assertFalse(offline["connected"])
            self.assertEqual(offline["status"], "offline")
            self.assertIsNone(offline["pct"])
        finally:
            pf_server.shutdown()
            pf_server.server_close()
            p_thread.join(timeout=5)

    def test_14_static_serving_live_meta_injection_spa_routes_and_guide_offline(self) -> None:
        # Unit check for inject_live_runtime_meta
        sample_html = (
            '<!doctype html><html><head>'
            '<meta name="holotopo-runtime" content="static" />'
            "<title>HoloTopo</title></head><body>ok</body></html>"
        )
        live_html = inject_live_runtime_meta(sample_html)
        self.assertIn('<meta name="holotopo-runtime" content="live" />', live_html)
        self.assertNotIn('content="static"', live_html)

        with tempfile.TemporaryDirectory() as tmp:
            fake_dist = Path(tmp) / "dist"
            (fake_dist / "assets").mkdir(parents=True)
            (fake_dist / "index.html").write_text(sample_html, encoding="utf-8")
            (fake_dist / "assets" / "app.js").write_text("console.log('ok');", encoding="utf-8")
            (fake_dist / "assets" / "clip.webm").write_bytes(b"WEBM")

            with mock.patch.object(server_mod, "STATIC_DIST_DIR", fake_dist):
                for route in ("/", "/demo", "/cockpit", "/builder", "/guide", "/landing"):
                    status, hdrs, raw = _http_request(self.base_url, route)
                    self.assertEqual(status, HTTPStatus.OK, f"Route {route} failed")
                    text = raw.decode("utf-8")
                    self.assertIn('<meta name="holotopo-runtime" content="live" />', text)
                    self.assertNotIn('content="static"', text)

                status, hdrs, _ = _http_request(self.base_url, "/assets/clip.webm")
                self.assertEqual(status, HTTPStatus.OK)
                self.assertIn("video/webm", hdrs.get("Content-Type", ""))

            # Test /guide-offline serves docs/GUIDE.html if present, or 404 if missing
            guide_path = REPO_ROOT / "docs" / "GUIDE.html"
            if guide_path.is_file():
                status, hdrs, raw = _http_request(self.base_url, "/guide-offline")
                self.assertEqual(status, HTTPStatus.OK)
                self.assertIn("text/html", hdrs.get("Content-Type", ""))
            else:
                # Test serving a temporary path within docs/ via mock
                fake_guide = REPO_ROOT / "docs" / ".test-guide-tmp.html"
                try:
                    fake_guide.write_text("<!doctype html><h1>Offline Guide</h1>", encoding="utf-8")
                    with mock.patch.object(server_mod, "OFFLINE_GUIDE_PATH", fake_guide):
                        status, hdrs, raw = _http_request(self.base_url, "/guide-offline")
                        self.assertEqual(status, HTTPStatus.OK)
                        self.assertIn("Offline Guide", raw.decode("utf-8"))
                finally:
                    if fake_guide.exists():
                        fake_guide.unlink()

    def test_15_setup_wizard_launch_prepare_and_holotopo_cli(self) -> None:
        # Refuse overwriting tracked holotopo.manifest.json
        with self.assertRaises(ValueError):
            run_setup(out_path=DEFAULT_MANIFEST_PATH)

        with tempfile.TemporaryDirectory() as tmp:
            out_file = Path(tmp) / "holotopo.local.json"
            meta = run_setup(
                workspace="./sandbox/repos",
                port=8911,
                progress_url="http://127.0.0.1:9001/status.json",
                enabled_modules=["structural-similarity", "trace-theatre-otel"],
                out_path=out_file,
            )
            self.assertTrue(out_file.is_file())
            self.assertEqual(meta["port"], 8911)
            self.assertTrue(meta["modules"]["core-topography"])
            self.assertTrue(meta["modules"]["structural-similarity"])
            self.assertTrue(meta["modules"]["trace-theatre-otel"])
            self.assertFalse(meta["modules"]["broadcast-obs"])

            loaded = load_manifest(out_file)
            self.assertEqual(loaded.api_default_port, 8911)
            self.assertTrue(loaded.modules["core-topography"])
            self.assertFalse(loaded.modules["broadcast-obs"])

            # Verify launch.prepare_launch with mocked dist bundle
            fake_dist = Path(tmp) / "dist"
            fake_dist.mkdir()
            (fake_dist / "index.html").write_text("<html></html>", encoding="utf-8")
            with mock.patch.object(launch_mod, "STATIC_DIST_DIR", fake_dist):
                cfg, info = launch_mod.prepare_launch(manifest_path=str(out_file))
                self.assertTrue(info["distReady"])
                self.assertEqual(cfg.api_default_port, 8911)

        # Top-level holotopo.py --version and --help
        ver = subprocess.run(
            [sys.executable, str(REPO_ROOT / "holotopo.py"), "--version"],
            cwd=str(REPO_ROOT),
            capture_output=True,
            text=True,
            check=False,
        )
        self.assertEqual(ver.returncode, 0, ver.stderr)
        self.assertIn("holotopo 1.0.0", ver.stdout)

        hlp = subprocess.run(
            [sys.executable, str(REPO_ROOT / "holotopo.py"), "--help"],
            cwd=str(REPO_ROOT),
            capture_output=True,
            text=True,
            check=False,
        )
        self.assertEqual(hlp.returncode, 0, hlp.stderr)
        for sub in ("launch", "setup", "builder", "seed"):
            self.assertIn(sub, hlp.stdout)

    def test_16_env_var_overrides_and_sandbox_reset(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            ws = Path(tmp) / "env-ws"
            ws.mkdir()
            with mock.patch.dict(
                os.environ,
                {
                    "HOLOTOPO_WORKSPACE_ROOT": str(ws),
                    "HOLOTOPO_PROGRESS_URL": "http://127.0.0.1:9999/progress.json",
                    "HOLOTOPO_API_PORT": "8944",
                },
                clear=False,
            ):
                cfg = load_manifest()
                self.assertEqual(cfg.workspace_root, ws.resolve())
                self.assertTrue(cfg.read_only_external)
                self.assertTrue(cfg.progress_feed["enabled"])
                self.assertEqual(cfg.progress_feed["url"], "http://127.0.0.1:9999/progress.json")

        state = self._reset_sandbox()
        self.assertEqual(state["portfolio"]["repoCount"], 16)
        self.assertEqual(len(state["snapshots"]), 1)
        self.assertEqual(state["verdicts"], [])
        self.assertEqual(state["faults"], [])

    def test_load_manifest_prefers_local_when_present(self) -> None:
        base_raw = json.loads(DEFAULT_MANIFEST_PATH.read_text(encoding="utf-8"))
        with tempfile.TemporaryDirectory() as tmp:
            tmp_root = Path(tmp)
            ext_ws = tmp_root / "custom-ws"
            ext_ws.mkdir()

            local_raw = json.loads(json.dumps(base_raw))
            local_raw["workspaceRoot"] = str(ext_ws)
            local_raw["api"]["defaultPort"] = 8923
            local_raw["modules"]["broadcast-obs"] = False
            local_manifest = tmp_root / "holotopo.local.json"
            local_manifest.write_text(json.dumps(local_raw, indent=2), encoding="utf-8")

            custom_raw = json.loads(json.dumps(base_raw))
            custom_raw["api"]["defaultPort"] = 8930
            custom_manifest = tmp_root / "explicit-custom.json"
            custom_manifest.write_text(json.dumps(custom_raw, indent=2), encoding="utf-8")

            clean_env = {"HOLOTOPO_MANIFEST": "", "HOLOTOPO_WORKSPACE_ROOT": ""}

            # (a) Auto-detect prefers holotopo.local.json when present and sets auto_detected_local=True
            with (
                mock.patch.object(manifest_mod, "LOCAL_MANIFEST_PATH", local_manifest),
                mock.patch.dict(os.environ, clean_env, clear=False),
            ):
                cfg_auto = load_manifest()
                self.assertTrue(cfg_auto.auto_detected_local)
                self.assertEqual(cfg_auto.manifest_path, local_manifest.resolve())
                self.assertEqual(cfg_auto.api_default_port, 8923)
                self.assertEqual(cfg_auto.workspace_root, ext_ws.resolve())
                self.assertTrue(cfg_auto.read_only_external)
                self.assertFalse(cfg_auto.modules["broadcast-obs"])
                banner_auto = launch_mod.format_startup_banner("127.0.0.1", 8923, cfg_auto)
                self.assertIn("Manifest  : holotopo.local.json (auto-detected)", banner_auto)

                # (b) Explicit manifest_path overrides holotopo.local.json cleanly
                cfg_default = load_manifest(DEFAULT_MANIFEST_PATH)
                self.assertFalse(cfg_default.auto_detected_local)
                self.assertEqual(cfg_default.manifest_path, DEFAULT_MANIFEST_PATH)
                self.assertTrue(cfg_default.is_sandbox_workspace)
                banner_default = launch_mod.format_startup_banner("127.0.0.1", 8896, cfg_default)
                self.assertIn("Manifest  : holotopo.manifest.json (Acme sample)", banner_default)

                cfg_custom = load_manifest(custom_manifest)
                self.assertFalse(cfg_custom.auto_detected_local)
                self.assertEqual(cfg_custom.manifest_path, custom_manifest.resolve())
                self.assertEqual(cfg_custom.api_default_port, 8930)
                banner_custom = launch_mod.format_startup_banner("127.0.0.1", 8930, cfg_custom)
                self.assertIn(f"Manifest  : {custom_manifest.resolve()}", banner_custom)

                # HOLOTOPO_MANIFEST env var also takes strict precedence over holotopo.local.json
                with mock.patch.dict(
                    os.environ, {"HOLOTOPO_MANIFEST": str(DEFAULT_MANIFEST_PATH)}, clear=False
                ):
                    cfg_env = load_manifest()
                    self.assertFalse(cfg_env.auto_detected_local)
                    self.assertEqual(cfg_env.manifest_path, DEFAULT_MANIFEST_PATH)

            # (c) Falls back cleanly to DEFAULT_MANIFEST_PATH when holotopo.local.json is absent
            missing_local = tmp_root / "absent.local.json"
            with (
                mock.patch.object(manifest_mod, "LOCAL_MANIFEST_PATH", missing_local),
                mock.patch.dict(os.environ, clean_env, clear=False),
            ):
                cfg_fallback = load_manifest()
                self.assertFalse(cfg_fallback.auto_detected_local)
                self.assertEqual(cfg_fallback.manifest_path, DEFAULT_MANIFEST_PATH)
                self.assertTrue(cfg_fallback.is_sandbox_workspace)
                banner_fallback = launch_mod.format_startup_banner("127.0.0.1", 8896, cfg_fallback)
                self.assertIn("Manifest  : holotopo.manifest.json (Acme sample)", banner_fallback)


if __name__ == "__main__":
    unittest.main()
