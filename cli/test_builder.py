"""Unit and CLI tests for the HoloTopo À La Carte Feature Configurator (`cli/holotopo_builder.py`)."""

from __future__ import annotations

import json
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path
from unittest import mock

REPO_ROOT = Path(__file__).resolve().parent.parent
if str(REPO_ROOT) not in sys.path:
    sys.path.insert(0, str(REPO_ROOT))

from backend.manifest import load_manifest
from cli.holotopo_builder import (
    AGENT_PROFILES,
    VALID_FORMATS,
    build_bundle,
    load_catalog,
    main as builder_main,
    run_interactive_prompts,
    write_bundle_output,
)


class HoloTopoBuilderTests(unittest.TestCase):
    def test_01_list_modules_text_and_json(self) -> None:
        proc_txt = subprocess.run(
            [sys.executable, str(REPO_ROOT / "holotopo.py"), "builder", "--list-modules"],
            cwd=str(REPO_ROOT),
            capture_output=True,
            text=True,
            check=False,
        )
        self.assertEqual(proc_txt.returncode, 0, proc_txt.stderr)
        self.assertIn("core-topography", proc_txt.stdout)
        self.assertIn("trace-theatre-otel", proc_txt.stdout)
        self.assertIn("minimal-monitor", proc_txt.stdout)

        proc_json = subprocess.run(
            [sys.executable, str(REPO_ROOT / "cli" / "holotopo_builder.py"), "--list-modules", "--json"],
            cwd=str(REPO_ROOT),
            capture_output=True,
            text=True,
            check=False,
        )
        self.assertEqual(proc_json.returncode, 0, proc_json.stderr)
        parsed = json.loads(proc_json.stdout)
        self.assertEqual(len(parsed["modules"]), 7)
        self.assertEqual(len(parsed["presets"]), 4)

    def test_02_all_presets_and_manifest_validity(self) -> None:
        catalog = load_catalog()
        expected_counts = {
            "full-stack": 7,
            "minimal-monitor": 2,
            "agent-observability": 5,
            "creator-broadcast": 4,
        }
        for preset_id, expected_n in expected_counts.items():
            bundle = build_bundle(preset_id=preset_id, agent_id="claude-code", port=8899)
            self.assertEqual(bundle["preset"], preset_id)
            self.assertEqual(len(bundle["selectedModules"]), expected_n)
            self.assertIn("core-topography", bundle["selectedModules"])
            self.assertEqual(bundle["manifest"]["api"]["defaultPort"], 8899)

            # Verify generated manifest loads cleanly through backend.manifest.load_manifest()
            with tempfile.TemporaryDirectory() as tmp:
                m_path = Path(tmp) / "holotopo.local.json"
                m_path.write_text(json.dumps(bundle["manifest"], indent=2), encoding="utf-8")
                cfg = load_manifest(m_path)
                self.assertEqual(cfg.api_default_port, 8899)
                self.assertTrue(cfg.modules["core-topography"])
                for mod in catalog["modules"]:
                    mid = mod["id"]
                    self.assertEqual(cfg.modules[mid], mid in bundle["selectedModules"])

    def test_03_custom_subset_always_includes_core_topography(self) -> None:
        bundle = build_bundle(
            module_ids=["broadcast-obs", "trace-theatre-otel"],
            agent_id="codex",
            workspace="/tmp/my-repos",
            port=8905,
        )
        self.assertEqual(
            bundle["selectedModules"],
            ["core-topography", "trace-theatre-otel", "broadcast-obs"],
        )
        self.assertTrue(bundle["manifest"]["modules"]["core-topography"])
        self.assertTrue(bundle["manifest"]["modules"]["trace-theatre-otel"])
        self.assertTrue(bundle["manifest"]["modules"]["broadcast-obs"])
        self.assertFalse(bundle["manifest"]["modules"]["structural-similarity"])
        self.assertFalse(bundle["manifest"]["modules"]["crew-progress-flow"])
        self.assertTrue(bundle["manifest"]["otel"]["enabled"])
        self.assertFalse(bundle["manifest"]["progressFeed"]["enabled"])
        self.assertIn("8905", bundle["bigPrompt"])
        self.assertIn("/tmp/my-repos", bundle["bigPrompt"])
        self.assertIn("Codex", bundle["bigPrompt"])

    def test_04_disabling_otel_sets_otel_enabled_false(self) -> None:
        bundle = build_bundle(preset_id="minimal-monitor")
        self.assertFalse(bundle["manifest"]["modules"]["trace-theatre-otel"])
        self.assertFalse(bundle["manifest"]["otel"]["enabled"])
        self.assertFalse(bundle["manifest"]["otel"]["emitInternalScanSpans"])
        self.assertIn("core-topography", bundle["requirements"]["selectedModuleIds"])
        self.assertIn("safety-quarantine", bundle["requirements"]["selectedModuleIds"])
        self.assertIn("trace-theatre-otel", bundle["requirements"]["excludedModuleIds"])

    def test_05_all_agents_and_output_formats(self) -> None:
        for agent_id, profile in AGENT_PROFILES.items():
            bundle = build_bundle(preset_id="agent-observability", agent_id=agent_id, port=8896)
            self.assertEqual(bundle["agent"], agent_id)
            self.assertIn(profile["label"], bundle["bigPrompt"])
            # 5 selected modules + 1 final verification step = 6 modular prompts
            self.assertEqual(len(bundle["modularPrompts"]), 6)
            self.assertEqual(bundle["modularPrompts"][0]["id"], "core-topography")
            self.assertEqual(bundle["modularPrompts"][-1]["id"], "connect-and-verify")

        with tempfile.TemporaryDirectory() as tmp:
            tmp_dir = Path(tmp)
            bundle = build_bundle(preset_id="creator-broadcast", agent_id="antigravity", port=8910)

            # Format: all -> writes directory with 5 files
            pack_dir = tmp_dir / "pack"
            written_all = write_bundle_output(bundle, output_format="all", out_path=pack_dir)
            names = {p.name for p in written_all}
            self.assertEqual(
                names,
                {
                    "holotopo.manifest.json",
                    "REQUIREMENTS.md",
                    "PROMPT-FULL.md",
                    "PROMPTS-MODULAR.md",
                    "SUMMARY.json",
                },
            )
            # Single-format outputs
            for fmt, filename in (
                ("manifest", "custom.manifest.json"),
                ("requirements", "REQ.md"),
                ("big-prompt", "BIG.md"),
                ("modular", "MOD.md"),
            ):
                out_file = tmp_dir / filename
                written = write_bundle_output(bundle, output_format=fmt, out_path=out_file)
                self.assertEqual(written, [out_file])
                self.assertTrue(out_file.is_file())
                self.assertGreater(len(out_file.read_text(encoding="utf-8")), 50)

    def test_06_cli_formats_json_and_error_handling(self) -> None:
        for fmt in VALID_FORMATS:
            proc = subprocess.run(
                [
                    sys.executable,
                    str(REPO_ROOT / "holotopo.py"),
                    "builder",
                    "--preset",
                    "minimal-monitor",
                    "--agent",
                    "cursor",
                    "--format",
                    fmt,
                ],
                cwd=str(REPO_ROOT),
                capture_output=True,
                text=True,
                check=False,
            )
            self.assertEqual(proc.returncode, 0, f"{fmt}: {proc.stderr}")
            self.assertTrue(len(proc.stdout.strip()) > 20)
            if fmt == "manifest":
                parsed = json.loads(proc.stdout)
                self.assertTrue(parsed["modules"]["core-topography"])
                self.assertTrue(parsed["modules"]["safety-quarantine"])
                self.assertFalse(parsed["modules"]["broadcast-obs"])

        # --json full bundle output
        proc_json = subprocess.run(
            [
                sys.executable,
                str(REPO_ROOT / "holotopo.py"),
                "builder",
                "--modules",
                "core-topography,crew-progress-flow",
                "--progress-url",
                "http://127.0.0.1:9123/progress.json",
                "--agent",
                "hermes",
                "--json",
            ],
            cwd=str(REPO_ROOT),
            capture_output=True,
            text=True,
            check=False,
        )
        self.assertEqual(proc_json.returncode, 0, proc_json.stderr)
        data = json.loads(proc_json.stdout)
        self.assertEqual(data["selectedModules"], ["core-topography", "crew-progress-flow"])
        self.assertTrue(data["manifest"]["progressFeed"]["enabled"])
        self.assertEqual(
            data["manifest"]["progressFeed"]["url"], "http://127.0.0.1:9123/progress.json"
        )

        # Invalid module ID exits non-zero cleanly
        bad = subprocess.run(
            [
                sys.executable,
                str(REPO_ROOT / "holotopo.py"),
                "builder",
                "--modules",
                "nonexistent-module",
            ],
            cwd=str(REPO_ROOT),
            capture_output=True,
            text=True,
            check=False,
        )
        self.assertNotEqual(bad.returncode, 0)
        self.assertIn("Unknown module ID", bad.stderr)

    def test_07_interactive_mode_smoke(self) -> None:
        catalog = load_catalog()
        # Smoke 1: preset selection ("2" -> minimal-monitor)
        preset_answers = iter(["2", "codex", "./my-ws", "8898", "manifest"])
        with mock.patch("builtins.input", side_effect=lambda _prompt="": next(preset_answers)):
            picked = run_interactive_prompts(catalog)
        self.assertEqual(picked["preset_id"], "minimal-monitor")
        self.assertEqual(picked["agent"], "codex")
        self.assertEqual(picked["workspace"], "./my-ws")
        self.assertEqual(picked["port"], 8898)
        self.assertEqual(picked["format"], "manifest")

        # Smoke 2: custom module toggles ("c", then y/n for the 6 optional modules)
        custom_answers = iter(
            ["c", "y", "n", "y", "n", "y", "n", "antigravity", "./sandbox/repos", "8896", "all"]
        )
        with tempfile.TemporaryDirectory() as tmp:
            out_dir = Path(tmp) / "interactive-pack"
            with mock.patch("builtins.input", side_effect=lambda _prompt="": next(custom_answers)):
                rc = builder_main(["--interactive", "--out", str(out_dir)])
            self.assertEqual(rc, 0)
            manifest = json.loads((out_dir / "holotopo.manifest.json").read_text(encoding="utf-8"))
            self.assertTrue(manifest["modules"]["core-topography"])
            self.assertTrue(manifest["modules"]["structural-similarity"])
            self.assertFalse(manifest["modules"]["trace-theatre-otel"])
            self.assertTrue(manifest["modules"]["safety-quarantine"])
            self.assertFalse(manifest["modules"]["crew-progress-flow"])
            self.assertTrue(manifest["modules"]["broadcast-obs"])
            self.assertFalse(manifest["modules"]["self-tap-onboarding"])


if __name__ == "__main__":
    unittest.main()
