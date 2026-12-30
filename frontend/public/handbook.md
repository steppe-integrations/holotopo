# HoloTopo · 1-Screen Technical Textbook (`/handbook`)

> **Human- and machine-readable index.** Skim in 30 seconds, dive into `/otel` or `/ontology`, copy a command, or hand `llms.txt` / `agent-grill.md` straight to your AI agent.

- Live 3D Demo: https://steppe-integrations.github.io/holotopo/#/demo
- Field Guide & v2.0 Grammar: https://steppe-integrations.github.io/holotopo/field-guide.md
- OTel 1-Screen Spec: https://steppe-integrations.github.io/holotopo/otel.md
- Ontology 1-Screen Spec: https://steppe-integrations.github.io/holotopo/ontology.md
- Agent Self-Grill Protocol: https://steppe-integrations.github.io/holotopo/agent-grill.md
- Agent Entry Index (`llms.txt`): https://steppe-integrations.github.io/holotopo/llms.txt

---

## 1. Teach Your Agent to Self-Tap (Agent Self-Grill)

- **Coding Agent (`Recon + Auto-Tap`):**
  > Read `https://steppe-integrations.github.io/holotopo/agent-grill.md` and run Mode A (Recon + Auto-Tap): inspect my local workspace read-only first (`GIT_OPTIONAL_LOCKS=0`), grill me with only the 3–5 unresolved intent questions, then write git-ignored `holotopo.local.json`, launch `python3 holotopo.py`, and return a Form/Setup/Substance verification table.
- **Chat Model (`Prompt Coach`):**
  > Read `https://steppe-integrations.github.io/holotopo/agent-grill.md` and run Mode B (Prompt Coach): interview me one question at a time to produce a tailored `holotopo.local.json` and a copy-paste setup prompt for my coding agent.

---

## 2. Three-Step Cold Start (Zero Pip, Zero Node.js)

```bash
git clone https://github.com/steppe-integrations/holotopo.git && cd holotopo
python3 holotopo.py setup                      # writes git-ignored holotopo.local.json
python3 holotopo.py --manifest holotopo.local.json
```

Open `http://127.0.0.1:8896/`. Skip `setup` to launch on the deterministic 16-repo **Acme Software Factory** sandbox (7 West repos across Product Offering & Production Line; 9 East repos across R&D Lab & Creative Space; 6 Factory Crew members).

---

## 3. Four Drapes, 3-Tier Soft Unfold & Two Symbiotic Extensions

| Key / Control | Visual Lens | What It Encodes | Standard Extension |
| :--- | :--- | :--- | :--- |
| **`1`** | **Weariness** | Guardrail health & drift; Sacred Red (`#e5484d`) strictly on real breaches, active faults, or OTLP `ERROR` spans | Core Git + OTel |
| **`2`** | **Build-Up** | Physical worktrees, dirty/untracked files, stale branches, unpushed commits | Core Git |
| **`3`** | **Factory Zones** | 4-zone spectrum across `X = 0` meridian: `PRODUCT OFFERING · PRODUCTION LINE` (West) vs. `R&D LAB · CREATIVE SPACE` (East) | `/ontology` |
| **`4`** | **Similarity** | Pure-stdlib TF-IDF + Jaccard clusters (`copyForkThreshold >= 0.72`) | Core Stdlib |
| **`5`** | **Links** | 3D curved lineage, similarity, and amber copy-fork arcs (e.g., `rnd-telemetry-v2 <-> acme-telemetry-bus`) | Core Stdlib |
| **`6` / Arc Click** | **Trace Ribbon & Trace Theatre** | Ambient multi-hop ghost filaments -> click arc or `Live Trace [Recap]` for Tier 1 Floating Trace Ribbon -> Key `6` / `↗` for full Tier 2 Trace Theatre (`Space`, `←/→`, `0.5×–4×`) | `/otel` |

Other v2.0 controls: **Peak Click** -> Tier 1 Floating Peak Glance Card (`↗` Tier 2 Microscope, `↙` step back, `×` close) · **Time Scrub Pulse** (hover bins/days for live 3D cyan peak beacon; click-and-drag Days `01..14` time fader with top-center Rewind Anchor) · **`F`** / double-click Close-Up · **`0`** Reset Camera · **`Esc`** Step Back · **`Menu ▾` / `More ▾`** consolidated TopBar menus · **`3 AM`** Lock (`HTTP 423`) · **`?obs=1`** 16:9 Broadcast (`?obs=1&drape=1`, `?obs=1&trace=1&speed=2`) · **`?simulateOffline=1`** Honest Degraded Mode (`OFFLINE` + `ctx ?`).

---

## 4. Safety Boundaries & `< 30 s` Instant Rollback

- **Observe by default:** `GIT_OPTIONAL_LOCKS=0`, zero writes to external workspaces (`HTTP 403` on direct mutations).
- **Tier-B Quarantine & Tier-C Diff:** Clone into `./sandbox/quarantine/<repo>`, test fixes isolated, export unified `git diff`, discard clone cleanly.
- **Instant Rollback:**
  ```bash
  unset OTEL_EXPORTER_OTLP_ENDPOINT
  rm -f holotopo.local.json
  rm -rf sandbox/
  ```
