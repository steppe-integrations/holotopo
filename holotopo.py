#!/usr/bin/env python3
"""Unified zero-dependency CLI for HoloTopo.

Subcommands:
    launch   Start single-process API + OTLP receiver + static 3D UI (default if omitted)
    setup    Interactive or --yes setup wizard writing git-ignored holotopo.local.json
    builder  À La Carte feature configurator generating manifests, requirements, and agent prompts
    seed     Seed or reset the deterministic 16-repo Acme Software Factory sandbox estate

Examples:
    python3 holotopo.py
    python3 holotopo.py --manifest ./holotopo.local.json --port 8896
    python3 holotopo.py setup --yes --workspace /path/to/repos
    python3 holotopo.py builder --preset agent-observability --agent claude-code --format all --out ./pack
    python3 holotopo.py seed --reset
    python3 holotopo.py --version
"""

from __future__ import annotations

import sys
from pathlib import Path

REPO_ROOT = Path(__file__).resolve().parent
if str(REPO_ROOT) not in sys.path:
    sys.path.insert(0, str(REPO_ROOT))

from backend.launch import main as launch_main
from backend.seed_sandbox import main as seed_main
from backend.server import HOLOTOPO_VERSION
from backend.setup import main as setup_main
from cli.holotopo_builder import main as builder_main

HELP_TEXT = f"""HoloTopo v{HOLOTOPO_VERSION} — 3D Holographic Topography, Trace Theatre & Modular Onboarding CLI

Usage:
  python3 holotopo.py [launch] [launch options]     Start local API + OTLP + static 3D UI (default)
  python3 holotopo.py setup   [setup options]       Write git-ignored holotopo.local.json wizard
  python3 holotopo.py builder [builder options]     À La Carte feature stack & agent prompt builder
  python3 holotopo.py seed    [seed options]        Seed/reset 16-repo Acme Software Factory sandbox
  python3 holotopo.py --version                     Print HoloTopo CLI version

Quick Examples:
  python3 holotopo.py
  python3 holotopo.py --manifest ./holotopo.local.json --port 8896
  python3 holotopo.py setup --yes --workspace ./sandbox/repos --out holotopo.local.json
  python3 holotopo.py builder --list-modules
  python3 holotopo.py builder --preset minimal-monitor --agent codex --format big-prompt
  python3 holotopo.py seed --reset

Run `python3 holotopo.py <subcommand> --help` for subcommand options.
"""


def main(argv: list[str] | None = None) -> int:
    args = list(sys.argv[1:] if argv is None else argv)

    if not args:
        return launch_main([])

    first = args[0]
    if first in ("-V", "--version"):
        print(f"holotopo {HOLOTOPO_VERSION}")
        return 0

    if first in ("-h", "--help", "help"):
        print(HELP_TEXT.rstrip())
        return 0

    if first == "launch":
        return launch_main(args[1:])
    if first == "setup":
        return setup_main(args[1:])
    if first == "builder":
        return builder_main(args[1:])
    if first == "seed":
        return seed_main(args[1:])

    # Default to `launch` when flags (e.g. --port, --manifest, --workspace) are passed directly.
    if first.startswith("-"):
        return launch_main(args)

    print(
        f"Unknown subcommand '{first}'. Expected one of: launch, setup, builder, seed (or --help).",
        file=sys.stderr,
    )
    return 2


if __name__ == "__main__":
    raise SystemExit(main())
