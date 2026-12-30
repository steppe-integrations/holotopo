# Multi-Agent Onboarding Playbooks

HoloTopo is built to work alongside modern coding agents — both as a visual cockpit for inspecting agent output across repositories and as a self-tapping setup you can delegate to your agent in under 60 seconds.

For interactive module-specific prompts and v2.0 visual grammar references, use:
- **Web Builder:** [`https://steppe-integrations.github.io/holotopo/#/builder`](https://steppe-integrations.github.io/holotopo/#/builder)
- **Field Guide & v2.0 Grammar:** [`https://steppe-integrations.github.io/holotopo/#/field-guide`](https://steppe-integrations.github.io/holotopo/#/field-guide) · [`docs/UI-DISSECTION-V2.md`](UI-DISSECTION-V2.md)
- **Headless CLI:** `python3 holotopo.py builder --preset <preset> --agent <agent> --format all --out ./holotopo-pack`

---

## Shared Safety Rules for Every Agent

Include these three boundaries whenever delegating HoloTopo setup or customization to an agent:

1. **Never edit tracked `holotopo.manifest.json` for local workspace paths** — write all local settings to git-ignored `holotopo.local.json`.
2. **Keep external repositories in Tier-A Read-Only Observe mode** (`GIT_OPTIONAL_LOCKS=0`); test modifications only inside Tier-B Quarantine (`./sandbox/quarantine/`).
3. **Report unfiltered verification receipts** (`test:backend`, `test:cli`, `GET /api/health`, and `git status`).

---

## 1. Claude Code

```text
Read COLD-START.md and docs/CONTRACTS.md first.
1. Run `python3 holotopo.py setup --yes --workspace <PATH_TO_MY_REPOS> --out holotopo.local.json` without editing tracked holotopo.manifest.json.
2. Start `python3 holotopo.py --manifest ./holotopo.local.json` and confirm GET http://127.0.0.1:8896/api/health returns 200 OK.
3. Run `python3 -m unittest discover -s backend/tests -p "test_*.py" -v` and `python3 -m unittest discover -s cli -p "test_*.py" -v`.
4. Verify external workspaces reject direct mutation calls (HTTP 403) and 3 AM mode enforces HTTP 423.
5. Report exact unfiltered pass/total counts and confirm `git status` is clean.
```

Generate a module-scoped pack directly from CLI:

```bash
python3 holotopo.py builder --preset agent-observability --agent claude-code --format all --out ./holotopo-pack
```

---

## 2. Codex

```text
Inspect COLD-START.md and docs/CONTRACTS.md.
1. Create git-ignored `holotopo.local.json` via `python3 holotopo.py setup --yes --workspace <PATH_TO_MY_REPOS> --out holotopo.local.json`.
2. Launch `python3 holotopo.py --manifest ./holotopo.local.json` and verify `/api/health` and `/api/state` return HTTP 200.
3. Send one synthetic OTLP/HTTP JSON span to `POST http://127.0.0.1:8896/v1/traces` (see docs/EXTENDING.md) and confirm `GET /api/otel/traces` records it.
4. Run backend and CLI unit tests and report exact pass/total counts plus `git status`.
```

CLI pack command:

```bash
python3 holotopo.py builder --preset full-stack --agent codex --format all --out ./holotopo-pack
```

---

## 3. Cursor

```text
Open COLD-START.md and docs/EXTENDING.md in this workspace.
1. Generate git-ignored `holotopo.local.json` pointed at `<PATH_TO_MY_REPOS>` in Tier-A Read-Only Observe mode.
2. Start `python3 holotopo.py --manifest ./holotopo.local.json` in the integrated terminal and verify `http://127.0.0.1:8896/api/health`.
3. Verify hotkeys 1–4 (`1 Weariness`, `2 Build-Up`, `3 Factory Zones`, `4 Similarity`), 5 (Links), and 6 (Trace Theatre), and confirm `git status` shows zero tracked changes.
```

CLI pack command:

```bash
python3 holotopo.py builder --preset minimal-monitor --agent cursor --format modular --out ./holotopo-pack
```

---

## 4. Hermes

```text
Execute deterministically without modifying tracked manifests:
1. `python3 holotopo.py setup --yes --workspace <PATH_TO_MY_REPOS> --out holotopo.local.json`
2. `python3 holotopo.py builder --preset agent-observability --agent hermes --format all --out ./holotopo-pack`
3. Start `python3 holotopo.py --manifest ./holotopo.local.json` and validate HTTP status codes on `/api/health`, `/api/state`, `POST /v1/traces`, and `POST /api/mode` (`3am` -> `HTTP 423` on mutations).
4. Surface any degraded or offline feeds explicitly without coercing unknown values to 0.
```

---

## 5. Antigravity

```text
Read COLD-START.md and docs/CONTRACTS.md first.
1. Run `python3 holotopo.py setup --yes --workspace <PATH_TO_MY_REPOS> --out holotopo.local.json`.
2. Start `python3 holotopo.py --manifest ./holotopo.local.json`, verify HTTP 200 on `/api/health`, and confirm `<meta name="holotopo-runtime" content="live" />` is injected on `/`.
3. Run `npm run test:backend && npm run test:cli && npm run audit` and summarize results cleanly by Form, Setup, and Substance with exact pass/total counts.
```

---

## Choosing One Big Prompt vs. Step-by-Step Modular Prompts

- **One Big Full-Send Prompt:** Best when your agent has shell access and you want HoloTopo wired up and verified in a single uninterrupted run.
- **Step-by-Step Modular Prompts:** Best when adopting HoloTopo incrementally (for example, validating Base 3D Topography today, wiring OTLP Trace Theatre tomorrow, and adding `progressFeed` Crew Flow next week).

Both modes are generated with identical content from the Web Feature Builder (`#/builder`) and `python3 holotopo.py builder --format big-prompt | modular | all`.
