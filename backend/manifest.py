"""Declarative manifest loader and sandbox/quarantine boundary resolution (v3.0)."""

from __future__ import annotations

import json
import os
from dataclasses import dataclass
from pathlib import Path
from typing import Any

REPO_ROOT: Path = Path(__file__).resolve().parent.parent
DEFAULT_MANIFEST_PATH: Path = (REPO_ROOT / "holotopo.manifest.json").resolve()
LOCAL_MANIFEST_PATH: Path = (REPO_ROOT / "holotopo.local.json").resolve()
SANDBOX_ROOT: Path = (REPO_ROOT / "sandbox").resolve()
SANDBOX_REPOS_ROOT: Path = (SANDBOX_ROOT / "repos").resolve()
SANDBOX_STATE_ROOT: Path = (SANDBOX_ROOT / "state").resolve()
SANDBOX_WORKTREES_ROOT: Path = (SANDBOX_ROOT / "worktrees").resolve()
QUARANTINE_ROOT: Path = (SANDBOX_ROOT / "quarantine").resolve()

DEFAULT_MODULES: dict[str, bool] = {
    "core-topography": True,
    "structural-similarity": True,
    "trace-theatre-otel": True,
    "safety-quarantine": True,
    "crew-progress-flow": True,
    "broadcast-obs": True,
    "self-tap-onboarding": True,
}

DEFAULT_ONTOLOGY_MARKERS: list[str] = [
    "DECISIONS.md",
    "CHARTER.md",
    "SPEC.md",
    "CONTRACT.md",
    "AGENTS.md",
    "registry.json",
    "app-registry.json",
    "contracts/TEMPLATE.contract.json",
    "holotopo.manifest.json",
    ".holotopo/certified.json",
]


def is_sandbox_workspace(workspace_root: Path | str) -> bool:
    """Return True iff workspace_root resolves exactly to SANDBOX_REPOS_ROOT."""
    resolved = Path(workspace_root).resolve()
    return resolved == SANDBOX_REPOS_ROOT


def _resolve_manifest_path(base_dir: Path, raw_path: str) -> Path:
    candidate = Path(raw_path)
    if candidate.is_absolute():
        return candidate.resolve()
    return (base_dir / candidate).resolve()


@dataclass(frozen=True)
class ManifestConfig:
    """Resolved view of holotopo.manifest.json (v3.0)."""

    manifest_path: Path
    repo_root: Path
    workspace_root: Path
    state_dir: Path
    quarantine_dir: Path
    is_sandbox_workspace: bool
    read_only_external: bool
    raw: dict[str, Any]
    progress_url_override: str | None = None
    auto_detected_local: bool = False

    @property
    def schema_version(self) -> str:
        return str(self.raw.get("schemaVersion", "3.0.0"))

    @property
    def project_title(self) -> str:
        return str(self.raw.get("projectTitle", "HoloTopo · Holographic Topography"))

    @property
    def modules(self) -> dict[str, bool]:
        resolved = dict(DEFAULT_MODULES)
        raw_modules = self.raw.get("modules")
        if isinstance(raw_modules, dict):
            for key, val in raw_modules.items():
                clean_key = str(key).strip()
                if clean_key:
                    resolved[clean_key] = bool(val)
        # Base topography module is always enabled.
        resolved["core-topography"] = True
        return resolved

    @property
    def api_host(self) -> str:
        return str(self.raw.get("api", {}).get("host", "127.0.0.1"))

    @property
    def api_default_port(self) -> int:
        return int(self.raw.get("api", {}).get("defaultPort", 8896))

    @property
    def hud_port(self) -> int:
        return int(self.raw.get("api", {}).get("hudPort", 4176))

    @property
    def otel(self) -> dict[str, Any]:
        raw_otel = dict(self.raw.get("otel", {}))
        module_enabled = self.modules.get("trace-theatre-otel", True)
        return {
            "enabled": bool(raw_otel.get("enabled", True)) and module_enabled,
            "otlpHttpPath": str(raw_otel.get("otlpHttpPath", "/v1/traces")),
            "maxStoredSpans": int(raw_otel.get("maxStoredSpans", 2000)),
            "emitInternalScanSpans": bool(raw_otel.get("emitInternalScanSpans", True))
            and module_enabled,
        }

    @property
    def progress_feed(self) -> dict[str, Any]:
        raw_pf = dict(self.raw.get("progressFeed", {}))
        module_enabled = self.modules.get("crew-progress-flow", True)
        override_url = (
            self.progress_url_override
            if self.progress_url_override is not None
            else os.environ.get("HOLOTOPO_PROGRESS_URL")
        )
        if override_url is not None and str(override_url).strip():
            url: str | None = str(override_url).strip()
            enabled = True
        else:
            raw_url = raw_pf.get("url")
            url = str(raw_url).strip() if raw_url is not None and str(raw_url).strip() else None
            enabled = bool(raw_pf.get("enabled", False)) and bool(url) and module_enabled

        raw_map = raw_pf.get("threadRepoMap")
        thread_repo_map = (
            {
                str(k).strip().lower(): str(v).strip()
                for k, v in raw_map.items()
                if str(k).strip() and str(v).strip()
            }
            if isinstance(raw_map, dict)
            else {}
        )
        return {
            "enabled": enabled,
            "url": url,
            "pollSeconds": max(0.0, float(raw_pf.get("pollSeconds", 30))),
            "timeoutSeconds": max(0.2, float(raw_pf.get("timeoutSeconds", 3.0))),
            "threadRepoMap": thread_repo_map,
        }

    @property
    def topography(self) -> dict[str, Any]:
        raw_topo = dict(self.raw.get("topography", {}))
        return {
            "maxPeaks": int(raw_topo.get("maxPeaks", 36)),
            "westTerritoryLabel": str(raw_topo.get("westTerritoryLabel", "PRODUCTION & PRODUCT")),
            "eastTerritoryLabel": str(raw_topo.get("eastTerritoryLabel", "R&D LAB & CREATIVE")),
            "ontologyMarkers": list(raw_topo.get("ontologyMarkers", DEFAULT_ONTOLOGY_MARKERS)),
            "similarityThreshold": float(raw_topo.get("similarityThreshold", 0.14)),
            "copyForkThreshold": float(raw_topo.get("copyForkThreshold", 0.72)),
        }

    @property
    def wip_cap(self) -> dict[str, Any]:
        return dict(self.raw.get("wipCap", {}))

    @property
    def guardrails(self) -> list[dict[str, Any]]:
        return list(self.raw.get("guardrails", []))

    @property
    def practice_ontology_rules(self) -> list[dict[str, Any]]:
        return list(self.raw.get("practiceOntologyRules", []))

    @property
    def laps(self) -> list[dict[str, Any]]:
        return list(self.raw.get("laps", []))

    def workspace_summary(self) -> dict[str, Any]:
        """Return safe, portable workspace metadata without leaking host home paths."""
        try:
            display_root = "./" + self.workspace_root.relative_to(self.repo_root).as_posix()
        except ValueError:
            display_root = self.workspace_root.name or "external-workspace"
        try:
            q_label = "./" + self.quarantine_dir.relative_to(self.repo_root).as_posix()
        except ValueError:
            q_label = "./sandbox/quarantine"
        return {
            "root": display_root,
            "manifestFile": self.manifest_path.name,
            "workspaceLabel": display_root,
            "quarantineLabel": q_label,
            "isSandbox": self.is_sandbox_workspace,
            "readOnlyExternal": self.read_only_external,
            "mutationsAllowed": self.is_sandbox_workspace,
            "safetyTier": "sandbox" if self.is_sandbox_workspace else "tier-a-readonly",
        }


def load_manifest(
    manifest_path: str | Path | None = None,
    *,
    workspace_override: str | Path | None = None,
    progress_url_override: str | None = None,
) -> ManifestConfig:
    """Load and resolve HoloTopo manifest JSON with explicit precedence:

    1. Explicit `manifest_path` argument (`--manifest`)
    2. `HOLOTOPO_MANIFEST` environment variable
    3. Repo-root `holotopo.local.json` (auto-detected when present; `auto_detected_local=True`)
    4. Tracked default `holotopo.manifest.json`
    """
    auto_detected_local = False
    if manifest_path is None:
        env_path = (os.environ.get("HOLOTOPO_MANIFEST") or "").strip()
        if env_path:
            resolved_manifest = Path(env_path).resolve()
        elif LOCAL_MANIFEST_PATH.is_file():
            resolved_manifest = LOCAL_MANIFEST_PATH.resolve()
            auto_detected_local = True
        else:
            resolved_manifest = DEFAULT_MANIFEST_PATH
    else:
        resolved_manifest = Path(manifest_path).resolve()

    if not resolved_manifest.is_file():
        raise FileNotFoundError(f"Manifest file not found: {resolved_manifest}")

    with resolved_manifest.open("r", encoding="utf-8") as handle:
        raw = json.load(handle)

    base_dir = resolved_manifest.parent
    raw_ws_override = (
        workspace_override
        if workspace_override is not None
        else os.environ.get("HOLOTOPO_WORKSPACE_ROOT")
    )
    if raw_ws_override is not None and str(raw_ws_override).strip():
        candidate_ws = Path(str(raw_ws_override).strip())
        workspace_root = (
            candidate_ws.resolve()
            if candidate_ws.is_absolute()
            else (Path.cwd() / candidate_ws).resolve()
        )
    else:
        workspace_root = _resolve_manifest_path(
            base_dir, str(raw.get("workspaceRoot", "./sandbox/repos"))
        )

    state_dir = _resolve_manifest_path(base_dir, str(raw.get("stateDir", "./sandbox/state")))

    raw_q = str(raw.get("quarantineDir", "./sandbox/quarantine"))
    quarantine_candidate = _resolve_manifest_path(base_dir, raw_q)
    quarantine_dir = (
        quarantine_candidate
        if quarantine_candidate.is_relative_to(QUARANTINE_ROOT)
        else QUARANTINE_ROOT
    )

    sandbox_flag = is_sandbox_workspace(workspace_root)

    return ManifestConfig(
        manifest_path=resolved_manifest,
        repo_root=REPO_ROOT,
        workspace_root=workspace_root,
        state_dir=state_dir,
        quarantine_dir=quarantine_dir,
        is_sandbox_workspace=sandbox_flag,
        read_only_external=not sandbox_flag,
        raw=raw,
        progress_url_override=progress_url_override,
        auto_detected_local=auto_detected_local,
    )
