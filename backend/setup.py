"""Human- and agent-friendly zero-dependency setup wizard for HoloTopo.

Generates a git-ignored local binding manifest (`holotopo.local.json` by default) from
`holotopo.manifest.json` without modifying any tracked files.

Usage (interactive):
    python3 backend/setup.py
    python3 holotopo.py setup

Usage (non-interactive / agent-friendly):
    python3 holotopo.py setup --yes --workspace /path/to/repos \
        --progress-url http://127.0.0.1:9000/api/progress.json \
        --port 8896 --out holotopo.local.json
"""

from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path
from typing import Any

if __package__ in (None, ""):
    sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from backend.manifest import (
    DEFAULT_MANIFEST_PATH,
    DEFAULT_MODULES,
    REPO_ROOT,
    SANDBOX_REPOS_ROOT,
    is_sandbox_workspace,
)


def count_git_repos(workspace_dir: Path) -> int:
    """Count immediate child directories containing a `.git` entry."""
    if not workspace_dir.is_dir():
        return 0
    return sum(
        1
        for entry in workspace_dir.iterdir()
        if entry.is_dir() and (entry / ".git").exists()
    )


def _prompt(label: str, default: str) -> str:
    suffix = f" [{default}]" if default else " [Enter to skip]"
    try:
        answer = input(f"{label}{suffix}: ").strip()
    except EOFError:
        return default
    return answer if answer else default


def build_local_manifest_data(
    *,
    base_manifest_path: Path = DEFAULT_MANIFEST_PATH,
    workspace: str | Path = "./sandbox/repos",
    port: int = 8896,
    progress_url: str | None = None,
    enabled_modules: list[str] | None = None,
    out_path: Path | None = None,
) -> tuple[dict[str, Any], dict[str, Any]]:
    """Build a schema 3.0.0 local manifest dict while preserving all base rules and laps."""
    base = json.loads(base_manifest_path.read_text(encoding="utf-8"))
    base["schemaVersion"] = str(base.get("schemaVersion", "3.0.0"))

    ws_raw = str(workspace).strip() or "./sandbox/repos"
    ws_candidate = Path(ws_raw).expanduser()
    if ws_raw == "./sandbox/repos":
        ws_resolved = SANDBOX_REPOS_ROOT
        ws_value = "./sandbox/repos"
    else:
        ws_resolved = (
            ws_candidate.resolve()
            if ws_candidate.is_absolute()
            else (Path.cwd() / ws_candidate).resolve()
        )
        ws_value = "./sandbox/repos" if ws_resolved == SANDBOX_REPOS_ROOT else str(ws_resolved)

    sandbox_mode = is_sandbox_workspace(ws_resolved)
    repo_count = count_git_repos(ws_resolved)

    base["workspaceRoot"] = ws_value
    if sandbox_mode:
        base["stateDir"] = "./sandbox/state"
    else:
        base_state_dir = (REPO_ROOT / "sandbox" / "local-state").resolve()
        if out_path is not None:
            try:
                rel_state = base_state_dir.relative_to(out_path.resolve().parent)
                base["stateDir"] = "./" + rel_state.as_posix()
            except ValueError:
                base["stateDir"] = str(base_state_dir)
        else:
            base["stateDir"] = "./sandbox/local-state"

    modules_cfg = dict(DEFAULT_MODULES)
    if isinstance(base.get("modules"), dict):
        for k, v in base["modules"].items():
            modules_cfg[str(k)] = bool(v)
    if enabled_modules is not None:
        selected_set = {m.strip() for m in enabled_modules if m.strip()}
        selected_set.add("core-topography")
        for mod_id in list(modules_cfg.keys()):
            modules_cfg[mod_id] = mod_id in selected_set
        for mod_id in sorted(selected_set):
            modules_cfg[mod_id] = True
    modules_cfg["core-topography"] = True
    base["modules"] = modules_cfg

    api_cfg = dict(base.get("api", {}))
    api_cfg["host"] = str(api_cfg.get("host", "127.0.0.1"))
    api_cfg["defaultPort"] = int(port)
    base["api"] = api_cfg

    otel_cfg = dict(base.get("otel", {}))
    otel_cfg["enabled"] = bool(modules_cfg.get("trace-theatre-otel", True))
    otel_cfg.setdefault("otlpHttpPath", "/v1/traces")
    otel_cfg.setdefault("maxStoredSpans", 2000)
    otel_cfg.setdefault("emitInternalScanSpans", True)
    base["otel"] = otel_cfg

    pf_cfg = dict(base.get("progressFeed", {}))
    clean_pf_url = str(progress_url).strip() if progress_url and str(progress_url).strip() else None
    pf_cfg["enabled"] = bool(clean_pf_url) and bool(modules_cfg.get("crew-progress-flow", True))
    pf_cfg["url"] = clean_pf_url
    pf_cfg.setdefault("pollSeconds", 30)
    pf_cfg.setdefault("timeoutSeconds", 3.0)
    pf_cfg.setdefault("threadRepoMap", {})
    base["progressFeed"] = pf_cfg

    meta = {
        "workspaceValue": ws_value,
        "workspaceExists": ws_resolved.is_dir(),
        "repoCount": repo_count,
        "isSandbox": sandbox_mode,
        "safetyTier": "sandbox (16-repo Acme Software Factory demo)"
        if sandbox_mode
        else "Tier-A Read-Only Observe",
        "port": int(port),
        "progressEnabled": bool(pf_cfg["enabled"]),
        "modules": modules_cfg,
    }
    return base, meta


def run_setup(
    *,
    workspace: str | Path = "./sandbox/repos",
    port: int = 8896,
    progress_url: str | None = None,
    enabled_modules: list[str] | None = None,
    out_path: str | Path = "holotopo.local.json",
    base_manifest_path: Path = DEFAULT_MANIFEST_PATH,
) -> dict[str, Any]:
    """Generate and write a local binding manifest JSON without touching tracked files."""
    target_out = Path(out_path)
    resolved_out = (
        target_out.resolve() if target_out.is_absolute() else (Path.cwd() / target_out).resolve()
    )
    if resolved_out == DEFAULT_MANIFEST_PATH:
        raise ValueError(
            "Refusing to overwrite tracked holotopo.manifest.json; choose a *.local.json path."
        )

    manifest_data, meta = build_local_manifest_data(
        base_manifest_path=base_manifest_path,
        workspace=workspace,
        port=port,
        progress_url=progress_url,
        enabled_modules=enabled_modules,
        out_path=resolved_out,
    )
    resolved_out.parent.mkdir(parents=True, exist_ok=True)
    resolved_out.write_text(json.dumps(manifest_data, indent=2) + "\n", encoding="utf-8")

    try:
        display_out = resolved_out.relative_to(Path.cwd().resolve()).as_posix()
    except ValueError:
        display_out = str(resolved_out)

    meta["outPath"] = display_out
    meta["manifest"] = manifest_data
    return meta


def format_ready_summary(meta: dict[str, Any]) -> str:
    port = int(meta["port"])
    out_display = str(meta["outPath"])
    repo_note = (
        f"{meta['repoCount']} git repo(s) detected"
        if meta["repoCount"] > 0
        else (
            "demo sandbox will auto-seed 16 Acme Software Factory repos on launch"
            if meta["isSandbox"]
            else "0 git repos detected yet"
        )
    )
    lines = [
        f"Saved local config : {out_display} ({meta['safetyTier']}; {repo_note})",
        f"Start (1 command)  : python3 holotopo.py --manifest {out_display} --port {port}",
        f"3D Cockpit URL     : http://127.0.0.1:{port}/",
        f"Feature Builder    : http://127.0.0.1:{port}/builder",
        f"Interactive Guide  : http://127.0.0.1:{port}/guide (offline: /guide-offline)",
        f"OTLP/HTTP Endpoint : http://127.0.0.1:{port}/v1/traces",
        "Safety guarantee   : Tracked holotopo.manifest.json untouched; external workspaces stay Read-Only Observe.",
    ]
    return "\n".join(lines)


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(
        description="Interactive or scripted setup wizard writing a git-ignored holotopo.local.json."
    )
    parser.add_argument(
        "--yes",
        "-y",
        action="store_true",
        help="Non-interactive mode: accept provided flags and defaults without prompting.",
    )
    parser.add_argument(
        "--workspace",
        default=None,
        help="Folder containing your local git repos (default: ./sandbox/repos demo mode).",
    )
    parser.add_argument(
        "--progress-url",
        default=None,
        help="Optional read-only progressFeed status JSON URL (enables Crew & Tripartite Flow).",
    )
    parser.add_argument(
        "--modules",
        default=None,
        help="Optional comma-separated module IDs to enable (core-topography is always enabled).",
    )
    parser.add_argument(
        "--port",
        type=int,
        default=None,
        help="Loopback port for single-process cockpit (default: 8896).",
    )
    parser.add_argument(
        "--out",
        default="holotopo.local.json",
        help="Output local binding manifest path (default: holotopo.local.json, git-ignored).",
    )
    parser.add_argument(
        "--manifest",
        default=None,
        help="Base manifest template path (default: holotopo.manifest.json).",
    )
    args = parser.parse_args(argv)

    base_manifest = Path(args.manifest).resolve() if args.manifest else DEFAULT_MANIFEST_PATH
    workspace = args.workspace if args.workspace is not None else "./sandbox/repos"
    progress_url = args.progress_url
    port = args.port if args.port is not None else 8896
    out_path = args.out
    enabled_modules = (
        [m.strip() for m in args.modules.split(",") if m.strip()]
        if args.modules is not None
        else None
    )

    if not args.yes:
        print("HoloTopo — Local Setup Wizard (writes git-ignored local config only)\n")
        workspace = _prompt(
            "1. Local repositories folder (or ./sandbox/repos for 16-repo Acme Software Factory demo)",
            workspace,
        )
        ws_preview = (
            SANDBOX_REPOS_ROOT
            if workspace == "./sandbox/repos"
            else Path(workspace).expanduser().resolve()
        )
        print(f"   -> Detected {count_git_repos(ws_preview)} git repo(s) in {workspace}")
        progress_ans = _prompt(
            "2. Optional read-only progressFeed JSON URL (leave blank to skip)",
            progress_url or "",
        )
        progress_url = progress_ans or None
        port_raw = _prompt("3. Loopback port", str(port))
        try:
            port = int(port_raw)
        except ValueError:
            print(f"Invalid port '{port_raw}'; falling back to 8896.", file=sys.stderr)
            port = 8896
        out_path = _prompt("4. Local manifest output file (git-ignored)", out_path)
        print()

    try:
        meta = run_setup(
            workspace=workspace,
            port=port,
            progress_url=progress_url,
            enabled_modules=enabled_modules,
            out_path=out_path,
            base_manifest_path=base_manifest,
        )
    except ValueError as exc:
        print(f"Error: {exc}", file=sys.stderr)
        return 1

    print(format_ready_summary(meta))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
