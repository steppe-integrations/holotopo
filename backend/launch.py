"""Turnkey 1-command single-process launcher for HoloTopo (zero Node.js required at runtime).

Usage:
    python3 holotopo.py
    python3 backend/launch.py --port 8896 --workspace /path/to/repos
    python3 backend/launch.py --manifest ./holotopo.local.json --seed-if-empty --auto-build
"""

from __future__ import annotations

import argparse
import signal
import subprocess
import sys
import threading
from pathlib import Path
from typing import Any

if __package__ in (None, ""):
    sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from backend.manifest import DEFAULT_MANIFEST_PATH, REPO_ROOT, ManifestConfig, load_manifest
from backend.seed_sandbox import seed_sandbox
from backend.server import STATIC_DIST_DIR, create_server


def _has_git_repos(workspace_root: Path) -> bool:
    if not workspace_root.is_dir():
        return False
    return any(
        entry.is_dir() and (entry / ".git").exists()
        for entry in workspace_root.iterdir()
    )


def ensure_frontend_bundle(*, auto_build: bool = False) -> Path:
    """Verify frontend/dist/index.html exists (optionally running npm build if --auto-build)."""
    index_path = (STATIC_DIST_DIR / "index.html").resolve()
    if index_path.is_file():
        return index_path

    if not auto_build:
        raise FileNotFoundError(
            "Frontend bundle missing (frontend/dist/index.html). "
            "Build once with: npm --prefix frontend run build (or pass --auto-build)."
        )

    frontend_dir = REPO_ROOT / "frontend"
    print("Building frontend bundle via `npm --prefix frontend run build`...", flush=True)
    proc = subprocess.run(
        ["npm", "--prefix", str(frontend_dir), "run", "build"],
        cwd=str(REPO_ROOT),
        check=False,
    )
    if proc.returncode != 0 or not index_path.is_file():
        raise RuntimeError(
            "Frontend build failed; verify Node/npm are installed and run `npm --prefix frontend run build`."
        )
    return index_path


def prepare_launch(
    *,
    manifest_path: str | None = None,
    workspace_override: str | None = None,
    progress_url_override: str | None = None,
    seed_if_empty: bool = False,
    auto_build: bool = False,
) -> tuple[ManifestConfig, dict[str, Any]]:
    """Validate frontend bundle and seed default 16-repo Acme Software Factory sandbox if empty."""
    ensure_frontend_bundle(auto_build=auto_build)
    config = load_manifest(
        manifest_path,
        workspace_override=workspace_override,
        progress_url_override=progress_url_override,
    )

    seeded = False
    if config.is_sandbox_workspace and not _has_git_repos(config.workspace_root):
        seed_sandbox(config.manifest_path, reset=True)
        seeded = True
    elif seed_if_empty and config.is_sandbox_workspace and not _has_git_repos(config.workspace_root):
        seed_sandbox(config.manifest_path, reset=True)
        seeded = True

    return config, {"seeded": seeded, "distReady": True}


def _format_manifest_label(config: ManifestConfig) -> str:
    if config.auto_detected_local:
        return f"{config.manifest_path.name} (auto-detected)"
    resolved = config.manifest_path.resolve()
    if resolved == DEFAULT_MANIFEST_PATH:
        return f"{config.manifest_path.name} (Acme sample)"
    try:
        rel = resolved.relative_to(config.repo_root.resolve()).as_posix()
        return f"./{rel}"
    except ValueError:
        return str(resolved)


def format_startup_banner(host: str, port: int, config: ManifestConfig) -> str:
    ws = config.workspace_summary()
    enabled_count = sum(1 for v in config.modules.values() if v)
    total_count = len(config.modules)
    manifest_label = _format_manifest_label(config)
    return "\n".join(
        [
            f"HoloTopo 3D Cockpit (single-process, zero-Node) : http://{host}:{port}/",
            f"À La Carte Feature Builder                      : http://{host}:{port}/builder",
            f"Interactive Guide (offline: /guide-offline)     : http://{host}:{port}/guide",
            f"Native OTLP/HTTP JSON Receiver                  : http://{host}:{port}{config.otel['otlpHttpPath']}",
            f"Manifest  : {manifest_label}",
            f"Workspace: {ws['workspaceLabel']} ({ws['safetyTier']}) · Modules: {enabled_count}/{total_count} · Press Ctrl+C to stop",
        ]
    )


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(
        description="Single-process turnkey launcher for HoloTopo (serves API + OTLP + static 3D UI)."
    )
    parser.add_argument(
        "--manifest",
        default=None,
        help="Path to manifest JSON (auto-detects ./holotopo.local.json if present, else holotopo.manifest.json).",
    )
    parser.add_argument(
        "--workspace",
        default=None,
        help="Local workspace folder override (auto-enables Tier-A Read-Only Observe mode).",
    )
    parser.add_argument("--host", default=None, help="Loopback bind host (default: 127.0.0.1).")
    parser.add_argument("--port", type=int, default=None, help="Loopback port (default: 8896).")
    parser.add_argument(
        "--progress-url", default=None, help="Optional live read-only progressFeed JSON URL."
    )
    parser.add_argument(
        "--seed-if-empty",
        action="store_true",
        help="Seed the 16-repo Acme Software Factory sandbox automatically when sandbox/repos/ is empty.",
    )
    parser.add_argument(
        "--auto-build",
        action="store_true",
        help="Run `npm --prefix frontend run build` automatically if frontend/dist/index.html is missing.",
    )
    args = parser.parse_args(argv)

    try:
        config, _ = prepare_launch(
            manifest_path=args.manifest,
            workspace_override=args.workspace,
            progress_url_override=args.progress_url,
            seed_if_empty=args.seed_if_empty,
            auto_build=args.auto_build,
        )
    except (FileNotFoundError, RuntimeError) as exc:
        print(str(exc), file=sys.stderr)
        return 1

    server = create_server(
        manifest_path=args.manifest,
        workspace_override=args.workspace,
        progress_url_override=args.progress_url,
        host=args.host,
        port=args.port,
    )
    host, port = server.server_address
    print(format_startup_banner(str(host), int(port), config), flush=True)

    stop_once = threading.Event()

    def _handle_signal(_signum: int, _frame: Any) -> None:
        if not stop_once.is_set():
            stop_once.set()
            threading.Thread(target=server.shutdown, daemon=True).start()

    signal.signal(signal.SIGINT, _handle_signal)
    signal.signal(signal.SIGTERM, _handle_signal)

    try:
        server.serve_forever()
    finally:
        server.server_close()
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
