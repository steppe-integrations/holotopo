#!/usr/bin/env python3
"""À La Carte Feature Configurator CLI for HoloTopo (zero-dependency Python 3 stdlib).

Reads `shared/modules_catalog.json` (100% parity with the Web Builder) and generates:
  - Tailored Requirements & Incremental Rollout Plan (`requirements`)
  - Valid `holotopo.manifest.json` with exact `modules` flags (`manifest`)
  - One Big Full-Send Agent Prompt tailored to your target coding agent (`big-prompt`)
  - Step-by-Step Modular Prompts (`modular`)
  - Full multi-file pack (`all`) or structured machine-readable JSON (`--json`)

Usage:
    python3 cli/holotopo_builder.py --list-modules
    python3 cli/holotopo_builder.py --preset agent-observability --agent claude-code --format all --out ./pack
    python3 cli/holotopo_builder.py --modules core-topography,trace-theatre-otel --agent codex --format big-prompt
    python3 cli/holotopo_builder.py --interactive
"""

from __future__ import annotations

import argparse
import copy
import json
import shlex
import sys
from pathlib import Path
from typing import Any

REPO_ROOT = Path(__file__).resolve().parent.parent
if str(REPO_ROOT) not in sys.path:
    sys.path.insert(0, str(REPO_ROOT))

CATALOG_PATH: Path = (REPO_ROOT / "shared" / "modules_catalog.json").resolve()
BASE_MANIFEST_PATH: Path = (REPO_ROOT / "holotopo.manifest.json").resolve()

AGENT_PROFILES: dict[str, dict[str, str]] = {
    "claude-code": {
        "id": "claude-code",
        "label": "Claude Code",
        "executionStyle": (
            "Work directly in the local shell and file tools. Keep edits scoped strictly to "
            "git-ignored `holotopo.local.json` (never mutate tracked `holotopo.manifest.json` or target repos), "
            "and verify every step with live curl + process checks before reporting done."
        ),
    },
    "codex": {
        "id": "codex",
        "label": "Codex",
        "executionStyle": (
            "Apply minimal deterministic configuration changes to `holotopo.local.json`, run all "
            "verification commands via bash, and output concise pass/fail command receipts."
        ),
    },
    "cursor": {
        "id": "cursor",
        "label": "Cursor",
        "executionStyle": (
            "Use the workspace terminal to write git-ignored `holotopo.local.json` and start HoloTopo "
            "in Observe mode; verify endpoints and summarize exact localhost URLs to open in the browser."
        ),
    },
    "hermes": {
        "id": "hermes",
        "label": "Hermes",
        "executionStyle": (
            "Execute non-interactively using `--yes` flags and deterministic loopback checks, keeping "
            "target repositories strictly Tier-A Read-Only with `GIT_OPTIONAL_LOCKS=0`."
        ),
    },
    "antigravity": {
        "id": "antigravity",
        "label": "Antigravity",
        "executionStyle": (
            "Batch checks cleanly, keep tracked files untouched by writing `holotopo.local.json`, "
            "verify HTTP 200 responses and module flags, and confirm browser rendering with zero console errors."
        ),
    },
}

VALID_FORMATS = ("big-prompt", "modular", "manifest", "requirements", "all")


def load_catalog(catalog_path: Path = CATALOG_PATH) -> dict[str, Any]:
    """Load and return `shared/modules_catalog.json`."""
    if not catalog_path.is_file():
        raise FileNotFoundError(f"Modules catalog not found: {catalog_path}")
    return json.loads(catalog_path.read_text(encoding="utf-8"))


def _substitute_port(text: str, port: int) -> str:
    if port == 8896:
        return text
    return text.replace(":8896", f":{port}").replace("port 8896", f"port {port}")


def resolve_selected_modules(
    catalog: dict[str, Any],
    *,
    preset_id: str | None = None,
    module_ids: list[str] | None = None,
) -> tuple[list[dict[str, Any]], str | None]:
    """Resolve selected module objects ordered by catalog `order`, always including `core-topography`."""
    modules_list: list[dict[str, Any]] = sorted(
        list(catalog.get("modules", [])), key=lambda m: int(m.get("order", 999))
    )
    by_id = {str(m["id"]): m for m in modules_list}
    presets_by_id = {str(p["id"]): p for p in catalog.get("presets", [])}

    chosen_ids: set[str] = set()
    resolved_preset: str | None = None

    if preset_id is not None:
        clean_preset = preset_id.strip()
        if clean_preset not in presets_by_id:
            valid = ", ".join(sorted(presets_by_id.keys()))
            raise ValueError(f"Unknown preset '{preset_id}'. Valid presets: {valid}.")
        resolved_preset = clean_preset
        chosen_ids.update(str(mid) for mid in presets_by_id[clean_preset].get("modules", []))

    if module_ids is not None:
        unknown = [mid for mid in module_ids if mid not in by_id]
        if unknown:
            valid = ", ".join(m["id"] for m in modules_list)
            raise ValueError(
                f"Unknown module ID(s): {', '.join(unknown)}. Valid modules: {valid}."
            )
        chosen_ids.update(module_ids)

    if preset_id is None and module_ids is None:
        chosen_ids.update(m["id"] for m in modules_list if m.get("defaultEnabled", True))
        resolved_preset = "full-stack"

    # Always include required base module(s).
    for mod in modules_list:
        if mod.get("required"):
            chosen_ids.add(str(mod["id"]))
    chosen_ids.add("core-topography")

    ordered_selected = [m for m in modules_list if m["id"] in chosen_ids]

    # Detect exact preset match if user supplied custom --modules matching a preset.
    if resolved_preset is None:
        selected_set = {m["id"] for m in ordered_selected}
        for pid, preset in presets_by_id.items():
            if set(preset.get("modules", [])) == selected_set:
                resolved_preset = pid
                break

    return ordered_selected, resolved_preset


def _deep_merge(target: dict[str, Any], patch: dict[str, Any]) -> dict[str, Any]:
    merged = copy.deepcopy(target)
    for k, v in patch.items():
        if isinstance(v, dict) and isinstance(merged.get(k), dict):
            merged[k] = _deep_merge(merged[k], v)
        else:
            merged[k] = copy.deepcopy(v)
    return merged


def generate_manifest(
    catalog: dict[str, Any],
    selected_modules: list[dict[str, Any]],
    *,
    workspace: str = "./sandbox/repos",
    port: int = 8896,
    progress_url: str | None = None,
    base_manifest_path: Path = BASE_MANIFEST_PATH,
) -> dict[str, Any]:
    """Generate a valid schema-3.0.0 holotopo.manifest.json tailored to selected modules."""
    manifest = json.loads(base_manifest_path.read_text(encoding="utf-8"))
    selected_ids = {str(m["id"]) for m in selected_modules}
    all_catalog_ids = [str(m["id"]) for m in catalog.get("modules", [])]

    # Apply manifestPatch from selected modules first (except progressFeed default mock URL).
    for mod in selected_modules:
        patch = mod.get("manifestPatch")
        if not isinstance(patch, dict):
            continue
        clean_patch = copy.deepcopy(patch)
        if mod["id"] == "crew-progress-flow" and "progressFeed" in clean_patch:
            # Keep progressFeed Observe-safe (disabled until user configures a real URL).
            pf_patch = dict(clean_patch["progressFeed"])
            if progress_url and str(progress_url).strip():
                pf_patch["enabled"] = True
                pf_patch["url"] = str(progress_url).strip()
            else:
                pf_patch["enabled"] = False
                pf_patch["url"] = None
            clean_patch["progressFeed"] = pf_patch
        manifest = _deep_merge(manifest, clean_patch)

    # Set explicit true/false boolean for every catalog module.
    modules_map: dict[str, bool] = {}
    for mid in all_catalog_ids:
        modules_map[mid] = mid in selected_ids
    modules_map["core-topography"] = True
    manifest["modules"] = modules_map

    clean_ws = workspace.strip() or "./sandbox/repos"
    manifest["workspaceRoot"] = clean_ws
    manifest["stateDir"] = "./sandbox/state" if clean_ws == "./sandbox/repos" else "./sandbox/local-state"
    manifest["quarantineDir"] = "./sandbox/quarantine"

    api_cfg = dict(manifest.get("api", {}))
    api_cfg["host"] = str(api_cfg.get("host", "127.0.0.1"))
    api_cfg["defaultPort"] = int(port)
    api_cfg["hudPort"] = int(api_cfg.get("hudPort", 4176))
    manifest["api"] = api_cfg

    otel_cfg = dict(manifest.get("otel", {}))
    otel_enabled = "trace-theatre-otel" in selected_ids
    otel_cfg["enabled"] = otel_enabled
    otel_cfg.setdefault("otlpHttpPath", "/v1/traces")
    otel_cfg.setdefault("maxStoredSpans", 2000)
    otel_cfg["emitInternalScanSpans"] = otel_enabled
    manifest["otel"] = otel_cfg

    pf_cfg = dict(manifest.get("progressFeed", {}))
    if "crew-progress-flow" in selected_ids:
        if progress_url and str(progress_url).strip():
            pf_cfg["enabled"] = True
            pf_cfg["url"] = str(progress_url).strip()
        else:
            pf_cfg["enabled"] = False
            pf_cfg["url"] = None
    else:
        pf_cfg["enabled"] = False
        pf_cfg["url"] = None
    pf_cfg.setdefault("pollSeconds", 30)
    pf_cfg.setdefault("timeoutSeconds", 3.0)
    pf_cfg.setdefault("threadRepoMap", {})
    manifest["progressFeed"] = pf_cfg

    return manifest


def build_cli_command(
    selected_modules: list[dict[str, Any]],
    *,
    agent: str,
    workspace: str,
    port: int,
    output_format: str = "all",
    out_target: str = "./holotopo-pack",
    progress_url: str | None = None,
) -> str:
    """Return the exact reproducible CLI command matching the chosen configuration."""
    mod_csv = ",".join(m["id"] for m in selected_modules)
    parts = [
        "python3",
        "holotopo.py",
        "builder",
        "--modules",
        mod_csv,
        "--agent",
        agent,
        "--workspace",
        workspace,
        "--port",
        str(port),
    ]
    if progress_url:
        parts.extend(["--progress-url", progress_url])
    parts.extend(["--format", output_format, "--out", out_target])
    return " ".join(shlex.quote(p) for p in parts)


def build_requirements(
    catalog: dict[str, Any],
    selected_modules: list[dict[str, Any]],
    *,
    workspace: str,
    port: int,
) -> dict[str, Any]:
    """Build structured requirements, files, ports, and incremental rollout order."""
    selected_ids = {m["id"] for m in selected_modules}
    all_modules = sorted(catalog.get("modules", []), key=lambda m: int(m.get("order", 999)))
    excluded_modules = [m for m in all_modules if m["id"] not in selected_ids]

    prereqs: list[str] = []
    ports: list[str] = []
    files: list[str] = []
    rollout_steps: list[dict[str, Any]] = []

    for idx, mod in enumerate(selected_modules, start=1):
        for p in mod.get("runtimePrereqs", []):
            val = _substitute_port(str(p), port)
            if val not in prereqs:
                prereqs.append(val)
        for p in mod.get("ports", []):
            val = _substitute_port(str(p), port)
            if val not in ports:
                ports.append(val)
        for f in mod.get("files", []):
            val = str(f)
            if val not in files:
                files.append(val)
        rollout_steps.append(
            {
                "step": idx,
                "moduleId": mod["id"],
                "title": mod["title"],
                "badge": mod.get("badge", ""),
                "hotkey": mod.get("hotkey", ""),
                "verificationCheck": _substitute_port(str(mod.get("verificationCheck", "")), port),
            }
        )

    return {
        "workspace": workspace,
        "port": port,
        "selectedCount": len(selected_modules),
        "totalCatalogCount": len(all_modules),
        "selectedModuleIds": [m["id"] for m in selected_modules],
        "excludedModuleIds": [m["id"] for m in excluded_modules],
        "runtimePrereqs": prereqs,
        "ports": ports,
        "files": files,
        "rolloutOrder": rollout_steps,
    }


def format_requirements_markdown(
    req: dict[str, Any],
    selected_modules: list[dict[str, Any]],
    *,
    preset_id: str | None,
    agent_label: str,
) -> str:
    lines = [
        "# HoloTopo — Tailored Requirements & Rollout Plan",
        "",
        f"- **Selected Modules:** {req['selectedCount']} / {req['totalCatalogCount']} "
        f"({', '.join(req['selectedModuleIds'])})",
        f"- **Preset:** {preset_id or 'custom'}",
        f"- **Target Agent:** {agent_label}",
        f"- **Workspace:** `{req['workspace']}`",
        f"- **Loopback Port:** `127.0.0.1:{req['port']}`",
        "",
        "## Runtime Prerequisites",
    ]
    for item in req["runtimePrereqs"]:
        lines.append(f"- {item}")

    lines.extend(["", "## Loopback Endpoints & Ports"])
    if req["ports"]:
        for item in req["ports"]:
            lines.append(f"- `{item}`")
    else:
        lines.append(f"- `127.0.0.1:{req['port']}`")

    lines.extend(["", "## Incremental Rollout Order"])
    for step in req["rolloutOrder"]:
        lines.append(
            f"{step['step']}. **{step['title']}** (`{step['moduleId']}` · {step['hotkey']})\n"
            f"   - Verify: {step['verificationCheck']}"
        )

    lines.extend(["", "## Relevant Files"])
    for f in req["files"]:
        lines.append(f"- `{f}`")

    if req["excludedModuleIds"]:
        lines.extend(
            [
                "",
                "## Intentionally Disabled Modules",
                f"- {', '.join(f'`{mid}`' for mid in req['excludedModuleIds'])}",
            ]
        )

    lines.extend(
        [
            "",
            "## Quick Launch & Rollback (< 30 s)",
            "```bash",
            f"python3 holotopo.py --manifest ./holotopo.local.json --port {req['port']}",
            "# Rollback: Ctrl+C to stop server; rm -f holotopo.local.json (tracked repo stays clean)",
            "```",
            "",
        ]
    )
    return "\n".join(lines)


def build_big_prompt(
    catalog: dict[str, Any],
    selected_modules: list[dict[str, Any]],
    *,
    agent_id: str,
    workspace: str,
    port: int,
    progress_url: str | None = None,
) -> str:
    """Generate One Big Full-Send Agent Prompt tailored strictly to checked modules & agent."""
    profile = AGENT_PROFILES[agent_id]
    selected_ids = {m["id"] for m in selected_modules}
    all_modules = sorted(catalog.get("modules", []), key=lambda m: int(m.get("order", 999)))
    disabled_ids = [m["id"] for m in all_modules if m["id"] not in selected_ids]

    module_bullets = "\n".join(
        f"- `{m['id']}` — **{m['title']}**: {m['tagline']}" for m in selected_modules
    )
    verify_bullets = "\n".join(
        f"{idx}. [{m['id']}] {_substitute_port(str(m.get('verificationCheck', '')), port)}"
        for idx, m in enumerate(selected_modules, start=1)
    )

    extra_notes: list[str] = []
    if "trace-theatre-otel" in selected_ids:
        extra_notes.append(
            f"- Configure OTLP/HTTP JSON trace export to `http://127.0.0.1:{port}/v1/traces` "
            "and send one smoke-test trace referencing a local repository name."
        )
    if "crew-progress-flow" in selected_ids:
        if progress_url:
            extra_notes.append(
                f"- Bind `progressFeed.url` to `{progress_url}` (`enabled: true`) in `holotopo.local.json` "
                "and verify `GET /api/progress`."
            )
        else:
            extra_notes.append(
                "- Keep `progressFeed.enabled: false` until a read-only progress JSON URL is ready; "
                "when ready, set `progressFeed.url` in `holotopo.local.json`."
            )
    if "broadcast-obs" in selected_ids:
        extra_notes.append(
            f"- Verify clean 16:9 OBS overlay URL: `http://127.0.0.1:{port}/?obs=1&drape=1`."
        )

    enabled_line = ", ".join(f"`{m['id']}`" for m in selected_modules)
    disabled_line = (
        ", ".join(f"`{mid}`" for mid in disabled_ids) if disabled_ids else "none (all 7 enabled)"
    )
    extra_block = ("\n".join(extra_notes) + "\n") if extra_notes else ""

    return (
        f"# HoloTopo Full-Send Setup Prompt ({profile['label']})\n\n"
        f"You are configuring and launching **HoloTopo** (zero-pip Python 3 stdlib backend + prebuilt WebGL2 UI) "
        f"using **{profile['label']}**.\n\n"
        f"## Execution Posture ({profile['label']})\n"
        f"{profile['executionStyle']}\n\n"
        "## Hard Safety Invariants\n"
        "- NEVER modify tracked `holotopo.manifest.json`; write all local settings to git-ignored `holotopo.local.json`.\n"
        "- Keep external workspaces strictly Tier-A Read-Only (Observe posture by default, `GIT_OPTIONAL_LOCKS=0`).\n"
        "- Do not install global pip packages (runtime is pure Python 3 stdlib).\n\n"
        "## Target Configuration\n"
        f"- Repository: `https://github.com/steppe-integrations/holotopo.git`\n"
        f"- Target workspace: `{workspace}`\n"
        f"- Loopback URL: `http://127.0.0.1:{port}/`\n"
        f"- Enabled modules ({len(selected_modules)}): {enabled_line}\n"
        f"- Disabled modules: {disabled_line}\n\n"
        "## Modules to Enable & Configure\n"
        f"{module_bullets}\n\n"
        "## Step-by-Step Execution\n"
        "1. Clone `https://github.com/steppe-integrations/holotopo.git` (or enter your existing checkout).\n"
        f"2. Generate git-ignored `holotopo.local.json` with your exact module flags:\n"
        f"   ```bash\n"
        f"   python3 holotopo.py builder --modules {','.join(m['id'] for m in selected_modules)} "
        f"--workspace {shlex.quote(workspace)} --port {port} --format manifest --out holotopo.local.json\n"
        f"   ```\n"
        f"3. Launch HoloTopo single-process (no Node.js needed):\n"
        f"   ```bash\n"
        f"   python3 holotopo.py --manifest ./holotopo.local.json --port {port}\n"
        f"   ```\n"
        f"{extra_block}"
        f"4. Confirm `GET http://127.0.0.1:{port}/api/health` returns `200 OK` with exact `modules` flags "
        f"and `git status --short` shows zero modified tracked files.\n\n"
        "## Verification Checklist\n"
        f"{verify_bullets}\n"
    )


def build_modular_prompts(
    selected_modules: list[dict[str, Any]],
    *,
    agent_id: str,
    workspace: str,
    port: int,
    progress_url: str | None = None,
) -> list[dict[str, Any]]:
    """Generate ordered Step-by-Step Modular Prompts for incremental rollout."""
    profile = AGENT_PROFILES[agent_id]
    steps: list[dict[str, Any]] = []

    for idx, mod in enumerate(selected_modules, start=1):
        base_prompt = _substitute_port(str(mod.get("stepPrompt", "")), port)
        extra = (
            f"\n\nTarget settings for {profile['label']}: workspace=`{workspace}`, "
            f"port=`{port}`, manifest=`./holotopo.local.json` (git-ignored)."
        )
        if mod["id"] == "crew-progress-flow" and progress_url:
            extra += f" Use `progressFeed.url = \"{progress_url}\"`."
        steps.append(
            {
                "step": idx,
                "id": mod["id"],
                "title": mod["title"],
                "badge": mod.get("badge", ""),
                "hotkey": mod.get("hotkey", ""),
                "prompt": base_prompt + extra,
                "verificationCheck": _substitute_port(str(mod.get("verificationCheck", "")), port),
            }
        )

    final_step_num = len(steps) + 1
    steps.append(
        {
            "step": final_step_num,
            "id": "connect-and-verify",
            "title": "Connect Workspace & Final Health Verification",
            "badge": "FINAL CHECK",
            "hotkey": "/api/health",
            "prompt": (
                f"Using {profile['label']}, confirm `holotopo.local.json` points to `{workspace}` on port `{port}`, "
                f"run `curl -fsS http://127.0.0.1:{port}/api/health`, verify `modules` matches "
                f"[{', '.join(m['id'] for m in selected_modules)}], confirm `git status --short` is clean "
                "(zero edits to tracked files), and note the <30s rollback: stop server with Ctrl+C and remove `holotopo.local.json`."
            ),
            "verificationCheck": (
                f"`GET http://127.0.0.1:{port}/api/health` returns 200 OK with expected `modules` and clean `git status`."
            ),
        }
    )
    return steps


def format_modular_prompts_markdown(
    steps: list[dict[str, Any]],
    *,
    agent_label: str,
    workspace: str,
    port: int,
) -> str:
    lines = [
        f"# HoloTopo — Step-by-Step Modular Agent Prompts ({agent_label})",
        "",
        f"Workspace: `{workspace}` · Loopback Port: `{port}` · Total Steps: `{len(steps)}`",
        "",
    ]
    for item in steps:
        lines.extend(
            [
                f"## Step {item['step']} — {item['title']} (`{item['id']}`)",
                "",
                item["prompt"],
                "",
                f"**Verify:** {item['verificationCheck']}",
                "",
            ]
        )
    return "\n".join(lines)


def build_bundle(
    *,
    preset_id: str | None = None,
    module_ids: list[str] | None = None,
    agent_id: str = "claude-code",
    workspace: str = "./sandbox/repos",
    port: int = 8896,
    progress_url: str | None = None,
    output_format: str = "all",
    out_target: str | None = None,
    catalog_path: Path = CATALOG_PATH,
    base_manifest_path: Path = BASE_MANIFEST_PATH,
) -> dict[str, Any]:
    """Build the complete À La Carte bundle (manifest, requirements, big prompt, modular prompts)."""
    clean_agent = agent_id.strip().lower()
    if clean_agent not in AGENT_PROFILES:
        valid = ", ".join(sorted(AGENT_PROFILES.keys()))
        raise ValueError(f"Unknown agent '{agent_id}'. Valid agents: {valid}.")
    if output_format not in VALID_FORMATS:
        raise ValueError(
            f"Unknown format '{output_format}'. Valid formats: {', '.join(VALID_FORMATS)}."
        )

    catalog = load_catalog(catalog_path)
    selected_modules, resolved_preset = resolve_selected_modules(
        catalog, preset_id=preset_id, module_ids=module_ids
    )
    manifest = generate_manifest(
        catalog,
        selected_modules,
        workspace=workspace,
        port=port,
        progress_url=progress_url,
        base_manifest_path=base_manifest_path,
    )
    requirements = build_requirements(
        catalog, selected_modules, workspace=workspace, port=port
    )
    agent_label = AGENT_PROFILES[clean_agent]["label"]
    requirements_md = format_requirements_markdown(
        requirements,
        selected_modules,
        preset_id=resolved_preset,
        agent_label=agent_label,
    )
    big_prompt = build_big_prompt(
        catalog,
        selected_modules,
        agent_id=clean_agent,
        workspace=workspace,
        port=port,
        progress_url=progress_url,
    )
    modular_prompts = build_modular_prompts(
        selected_modules,
        agent_id=clean_agent,
        workspace=workspace,
        port=port,
        progress_url=progress_url,
    )
    modular_md = format_modular_prompts_markdown(
        modular_prompts,
        agent_label=agent_label,
        workspace=workspace,
        port=port,
    )
    cli_command = build_cli_command(
        selected_modules,
        agent=clean_agent,
        workspace=workspace,
        port=port,
        output_format=output_format,
        out_target=out_target or "./holotopo-pack",
        progress_url=progress_url,
    )

    return {
        "schemaVersion": str(catalog.get("schemaVersion", "1.0.0")),
        "preset": resolved_preset,
        "agent": clean_agent,
        "agentLabel": agent_label,
        "workspace": workspace,
        "port": int(port),
        "selectedModules": [m["id"] for m in selected_modules],
        "requirements": requirements,
        "requirementsMarkdown": requirements_md,
        "manifest": manifest,
        "bigPrompt": big_prompt,
        "modularPrompts": modular_prompts,
        "modularPromptsMarkdown": modular_md,
        "cliCommand": cli_command,
    }


def write_bundle_output(
    bundle: dict[str, Any],
    *,
    output_format: str,
    out_path: str | Path,
) -> list[Path]:
    """Write generated output to a single file or multi-file directory."""
    target = Path(out_path)
    resolved = target.resolve() if target.is_absolute() else (Path.cwd() / target).resolve()
    written: list[Path] = []

    if output_format == "all":
        resolved.mkdir(parents=True, exist_ok=True)
        files_to_write = {
            "holotopo.manifest.json": json.dumps(bundle["manifest"], indent=2) + "\n",
            "REQUIREMENTS.md": bundle["requirementsMarkdown"],
            "PROMPT-FULL.md": bundle["bigPrompt"],
            "PROMPTS-MODULAR.md": bundle["modularPromptsMarkdown"],
            "SUMMARY.json": json.dumps(bundle, indent=2) + "\n",
        }
        for name, content in files_to_write.items():
            dest = resolved / name
            dest.write_text(content, encoding="utf-8")
            written.append(dest)
        return written

    default_names = {
        "manifest": ("holotopo.manifest.json", json.dumps(bundle["manifest"], indent=2) + "\n"),
        "requirements": ("REQUIREMENTS.md", bundle["requirementsMarkdown"]),
        "big-prompt": ("PROMPT-FULL.md", bundle["bigPrompt"]),
        "modular": ("PROMPTS-MODULAR.md", bundle["modularPromptsMarkdown"]),
    }
    default_name, content = default_names[output_format]
    if resolved.is_dir() or str(out_path).endswith(("/", "\\")):
        resolved.mkdir(parents=True, exist_ok=True)
        dest = resolved / default_name
    else:
        resolved.parent.mkdir(parents=True, exist_ok=True)
        dest = resolved
    dest.write_text(content, encoding="utf-8")
    written.append(dest)
    return written


def _prompt_line(label: str, default: str) -> str:
    try:
        ans = input(f"{label} [{default}]: ").strip()
    except EOFError:
        return default
    return ans if ans else default


def run_interactive_prompts(
    catalog: dict[str, Any],
    *,
    default_agent: str = "claude-code",
    default_workspace: str = "./sandbox/repos",
    default_port: int = 8896,
    default_format: str = "all",
) -> dict[str, Any]:
    """Interactive terminal selector for modules, preset, agent, workspace, port, and format."""
    presets = list(catalog.get("presets", []))
    modules = sorted(catalog.get("modules", []), key=lambda m: int(m.get("order", 999)))

    print("HoloTopo — À La Carte Feature Configurator (Interactive)\n")
    print("Presets:")
    for idx, p in enumerate(presets, start=1):
        print(f"  {idx}. {p['id']} — {p['label']}: {p['description']}")
    print("  c. custom — pick individual modules\n")

    choice = _prompt_line("Select preset (1-4 or preset id or 'c' for custom)", "1").lower()
    preset_id: str | None = None
    selected_ids: list[str] | None = None

    if choice in ("c", "custom"):
        chosen: list[str] = ["core-topography"]
        print("\nToggle modules (core-topography is always included):")
        for mod in modules:
            if mod.get("required"):
                print(f"  [x] {mod['id']} ({mod['shortName']}) — REQUIRED")
                continue
            default_yn = "y" if mod.get("defaultEnabled", True) else "n"
            ans = _prompt_line(f"  Include {mod['id']} ({mod['shortName']})? (y/n)", default_yn).lower()
            if ans in ("y", "yes", "1", "true"):
                chosen.append(mod["id"])
        selected_ids = chosen
    elif choice.isdigit() and 1 <= int(choice) <= len(presets):
        preset_id = str(presets[int(choice) - 1]["id"])
    else:
        preset_id = choice if any(p["id"] == choice for p in presets) else str(presets[0]["id"])

    agent = _prompt_line(
        "Target agent (claude-code|codex|cursor|hermes|antigravity)", default_agent
    ).lower()
    if agent not in AGENT_PROFILES:
        agent = default_agent
    workspace = _prompt_line("Workspace folder", default_workspace)
    port_raw = _prompt_line("Loopback port", str(default_port))
    try:
        port = int(port_raw)
    except ValueError:
        port = default_port
    fmt = _prompt_line(
        "Output format (big-prompt|modular|manifest|requirements|all)", default_format
    ).lower()
    if fmt not in VALID_FORMATS:
        fmt = default_format

    return {
        "preset_id": preset_id,
        "module_ids": selected_ids,
        "agent": agent,
        "workspace": workspace,
        "port": port,
        "format": fmt,
    }


def format_module_listing(catalog: dict[str, Any]) -> str:
    lines = ["HoloTopo Modules Catalog\n", "Modules:"]
    for mod in sorted(catalog.get("modules", []), key=lambda m: int(m.get("order", 999))):
        req_tag = " [REQUIRED]" if mod.get("required") else ""
        lines.append(
            f"  {mod['order']}. {mod['id']:<24} {mod['shortName']}{req_tag}\n"
            f"     {mod['tagline']}"
        )
    lines.append("\nPresets:")
    for preset in catalog.get("presets", []):
        mods = ", ".join(preset.get("modules", []))
        lines.append(f"  - {preset['id']:<22} {preset['label']} -> {mods}")
    return "\n".join(lines)


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(
        description="HoloTopo À La Carte Feature Configurator (manifests, requirements, and agent prompts)."
    )
    parser.add_argument(
        "--modules",
        default=None,
        help="Comma-separated module IDs (core-topography is always included).",
    )
    parser.add_argument(
        "--preset",
        default=None,
        choices=["full-stack", "minimal-monitor", "agent-observability", "creator-broadcast"],
        help="Preset module bundle from shared/modules_catalog.json.",
    )
    parser.add_argument(
        "--agent",
        default="claude-code",
        choices=list(AGENT_PROFILES.keys()),
        help="Target coding agent for tailored prompts (default: claude-code).",
    )
    parser.add_argument(
        "--workspace",
        default="./sandbox/repos",
        help="Workspace folder for generated manifest and prompts (default: ./sandbox/repos).",
    )
    parser.add_argument(
        "--port",
        type=int,
        default=8896,
        help="Loopback port for generated manifest and prompts (default: 8896).",
    )
    parser.add_argument(
        "--progress-url",
        default=None,
        help="Optional read-only progressFeed JSON URL when crew-progress-flow is enabled.",
    )
    parser.add_argument(
        "--format",
        dest="output_format",
        default="all",
        choices=list(VALID_FORMATS),
        help="Output artifact format (default: all).",
    )
    parser.add_argument(
        "--out",
        default=None,
        help="Output file or directory path (prints to stdout when omitted).",
    )
    parser.add_argument(
        "--interactive",
        action="store_true",
        help="Launch interactive module & agent picker.",
    )
    parser.add_argument(
        "--list-modules",
        action="store_true",
        help="List all catalog modules and presets and exit.",
    )
    parser.add_argument(
        "--json",
        dest="as_json",
        action="store_true",
        help="Emit machine-readable JSON output.",
    )
    args = parser.parse_args(argv)

    catalog = load_catalog()

    if args.list_modules:
        if args.as_json:
            print(json.dumps(catalog, indent=2))
        else:
            print(format_module_listing(catalog))
        return 0

    preset_id = args.preset
    module_ids = (
        [m.strip() for m in args.modules.split(",") if m.strip()]
        if args.modules is not None
        else None
    )
    agent = args.agent
    workspace = args.workspace
    port = args.port
    output_format = args.output_format

    if args.interactive:
        picked = run_interactive_prompts(
            catalog,
            default_agent=agent,
            default_workspace=workspace,
            default_port=port,
            default_format=output_format,
        )
        preset_id = picked["preset_id"]
        module_ids = picked["module_ids"]
        agent = picked["agent"]
        workspace = picked["workspace"]
        port = picked["port"]
        output_format = picked["format"]

    try:
        bundle = build_bundle(
            preset_id=preset_id,
            module_ids=module_ids,
            agent_id=agent,
            workspace=workspace,
            port=port,
            progress_url=args.progress_url,
            output_format=output_format,
            out_target=args.out,
        )
    except ValueError as exc:
        print(f"Error: {exc}", file=sys.stderr)
        return 2

    if args.out:
        written = write_bundle_output(bundle, output_format=output_format, out_path=args.out)
        if args.as_json:
            print(
                json.dumps(
                    {
                        "status": "ok",
                        "writtenFiles": [str(p) for p in written],
                        "selectedModules": bundle["selectedModules"],
                        "preset": bundle["preset"],
                        "agent": bundle["agent"],
                        "port": bundle["port"],
                    },
                    indent=2,
                )
            )
        else:
            print(f"Wrote HoloTopo À La Carte pack ({len(written)} file(s)):")
            for p in written:
                print(f"  - {p}")
            print(f"\nReproducible CLI: {bundle['cliCommand']}")
        return 0

    if args.as_json:
        print(json.dumps(bundle, indent=2))
        return 0

    if output_format == "manifest":
        print(json.dumps(bundle["manifest"], indent=2))
    elif output_format == "requirements":
        print(bundle["requirementsMarkdown"])
    elif output_format == "big-prompt":
        print(bundle["bigPrompt"])
    elif output_format == "modular":
        print(bundle["modularPromptsMarkdown"])
    else:
        sections = [
            bundle["requirementsMarkdown"].rstrip(),
            "\n---\n",
            "## Generated `holotopo.manifest.json`\n\n```json\n"
            + json.dumps(bundle["manifest"], indent=2)
            + "\n```\n",
            "\n---\n",
            bundle["bigPrompt"].rstrip(),
            "\n---\n",
            bundle["modularPromptsMarkdown"].rstrip(),
            "\n---\n",
            f"Reproducible CLI:\n  {bundle['cliCommand']}",
        ]
        print("\n".join(sections))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
