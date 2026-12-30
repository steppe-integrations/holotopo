# HoloTopo — Field Guide, Design Philosophy & Base Configurations (`field-guide.md`)

> **Human web view:** https://steppe-integrations.github.io/holotopo/#/field-guide
> **Live 3D Cockpit (Tier 0 full-bleed war-table):** https://steppe-integrations.github.io/holotopo/#/demo
> **GitHub Repo:** https://github.com/steppe-integrations/holotopo

---

## 1. Design Theory — Use What Humans Are Strong At

Developers managing multi-repository estates and AI agent swarms are assaulted by flat walls of text and logs. Human vision is vastly faster at **fixed spatial landmarks**, **silhouette elevation**, **pre-attentive color contrast**, and **directed motion** (all read in `< 250 ms`) than scanning sorted tables.

HoloTopo v2.0 was built to lower context-switch fatigue by mapping complex repository and OpenTelemetry telemetry onto a calm 3D landscape you can read at a glance — and structuring every visual rule as an open, bounded customization seam so any user or coding agent can tailor it cleanly.

---

## 2. v2.0 3-Tier Soft Unfold & 3-Family Zero-Word Affordance Grammar

HoloTopo v2.0 eliminates competing chrome strips and duplicate buttons (`14` visible Frame-0 controls across 2 clean regions: the Single-Horizon `48px` TopBar and the bottom-center Command Dock). Every surface follows the **3-Family Zero-Word Affordance Grammar**:

- **Family A (Interactive Actions & Lenses):** Bordered, elevated controls (`1 Weariness`, `2 Build-Up`, `3 Factory Zones`, `4 Similarity`, `5 Links`, `6 Trace`, `Menu ▾`, `More ▾`, conditional Sacred Red `3 ALERTS`, `3 AM`, and Command Dock triggers).
- **Family B (Read-Only Telemetry Readouts):** Strictly flat, borderless indicators (`HLTH 92%`, `OTEL 22`, `cursor: default`) with immediate hover tooltips naming what is measured and its canonical data source. Zero fake-button boxes.
- **Family C (Uniform Spatial / Window Controls):** Identical `22px` top-right controls across every card, ribbon, dock, rail, briefing, and popover: `↗` (expand to next tier), `↙` (step down to lighter tier), `×` (close), `S / M / L` (Pulse dock detents), and `(i)` (Glance-First visual decoder).

### Progressive Unfold Tiers

1. **Tier 0 — Full-Bleed Living War-Table (~95% Open Map):**
   - `48px` Single-Horizon TopBar + `1440×852` 3D topography + 4-Zone sea-floor spectrum (`PRODUCT OFFERING · PRODUCTION LINE ◀ | ▶ R&D LAB · CREATIVE SPACE`) + **3–4 multi-hop ambient fading ghost filaments** + single bottom-center Command Dock (`● Live Trace · <origin> → <dest> [Recap]`, `« Time Scrub · Day 14`, `Radar · 3!`, `(i)`).
2. **Tier 1 — Soft Unfold Floating Glass (~85% Open Map, Zero Canvas Resize):**
   - **Floating Trace Ribbon:** Opens on clicking any ambient 3D arc or `Live Trace [Recap]` (compact hop scrubber, `⏮ ⏸ ⏭`, 1-line plain-English why-it-hopped, `(i)`, Family-C `↗` & `×`).
   - **Floating Peak Glance Card:** Opens on single-clicking any 3D peak or plinth stack (Factory Zone badge, health/wear bar, 4-stack physical counts, fault/OTLP/crew 1-line summary, `(i)`, Family-C `↗` & `×`).
3. **Tier 2 — Full Analytical Cockpit (Family-C `↗`, Key `6`, `3 ALERTS`, `Radar · 3!`, `« Time Scrub`, or `?panels=all`):**
   - **Trace Theatre:** `TracePlaylistRail` + split Origin → Destination `TraceDeck` + timeframe/source filters (`24h / 7d / ALL`, `ALL / OTEL / GIT+MS / ERRORS`).
   - **Radar & Plot Microscope:** `MicroscopeRail` with estate Watchlist/Crew tabs, guardrails, OTLP waterfall, Tier-A/B/C Quarantine workbench, fault drills, and append-only verdicts.
   - **Physical Time-Machine Pulse:** Simplified `Time Pulse · Crew Flow · OTel · More ▾` dock (`Snapshots`, `Ontology`, `Laps`, `Workstreams`) featuring a **hover-to-peak 3D cyan beacon** on waveform bins & Days `01..14`, a **click-and-drag Time Fader**, and a top-center Rewind Anchor (`« REWOUND · Day XX [Return to Live Day 14 →]`).
4. **Glance-First `(i)` Cards:**
   - Compact `340px` popover with zero default vertical scrollbar: 3 crisp lines (**What it encodes**, **Why it matters**, **Try this**) plus one collapsed `▸ Customize & Source Code` foldout holding base config keys, GitHub source links, and copy-paste AI agent prompts.

---

## 3. Canonical 4-Zone Acme Software Factory Estate (16 Repos · 6 Crew)

- **West — Product Offering (`product_offering`, outer west ridge, 3):** `acme-storefront`, `acme-billing-api`, `acme-public-sdk`
- **West — Production Line (`production_line`, inner west spine, 4):** `acme-orchestrator`, `acme-build-line` (Day 14 5-branch cap `BREACH`), `acme-qa-gate` (Day 14 active `policy_drift` `FAULT`), `acme-telemetry-bus` (Day 09 `stale_lease` resolved Day 10; clean core spine Day 14)
- **East — R&D Lab (`rnd_lab`, inner east frontier, 5):** `rnd-drift-probe` (Day 06 hygiene breach; Day 14 `.venv` leak + `stale_lease` `FAULT`), `rnd-telemetry-v2` (78% amber copy-fork of `acme-telemetry-bus` across meridian), `rnd-prompt-forge`, `rnd-model-bench`, `rnd-chaos-sim`
- **East — Creative Space (`creative_space`, outer east ridge, 4):** `studio-shader-toy`, `studio-ui-sketch`, `studio-story-decks`, `studio-audio-synth`
- **Factory Crew (6):** `Forge-Bot` (Line Builder), `Sentinel` (QA Gatekeeper), `Scout` (R&D Researcher), `Vesper` (Product UI), `Kestrel` (SDK Contracts), `Lyra` (Creative Studio)

---

## 4. Base Configurations & GitHub Source Map

| # | Visual Element | Human Strength | Base Configuration Defaults | Source in Repo |
| :--- | :--- | :--- | :--- | :--- |
| **01** | **Flowing Trace Comets & Ghost Filaments (`6 Trace`)** | Motion tracking | `otel.enabled: true` (`POST /v1/traces`), `TRACE_BASE_HOP_SEC: 2.1s`, 3–4 multi-hop ambient fading ghost filaments -> Tier 1 Trace Ribbon -> Tier 2 Trace Theatre | `backend/otel.py`, `frontend/src/utils/traceTheatre.ts`, `frontend/src/engine/holoTerrainEngine.ts` |
| **02** | **Peak Elevation & Contours** | 3D silhouette & relief | Sculpted height `0.30..1.53`, elevation-coupled Gaussian `sigma: 0.66..0.88`, `contourFreq: 12.0` (`fwidth()` anti-aliased) | `backend/collector.py`, `frontend/src/engine/terrainShaders.ts` |
| **03** | **4-Zone Fixed Geography & Meridian** | Spatial landmark memory | `PRODUCT OFFERING · PRODUCTION LINE` (`X < 0`, sub-divider `X = -3.0`) vs `R&D LAB · CREATIVE SPACE` (`X > 0`, sub-divider `X = +3.0`), governance marker files | `backend/similarity.py`, `frontend/src/engine/terrainMath.ts`, `holotopo.manifest.json` |
| **04** | **4 Drapes & Sacred Red (`1`–`4`)** | Pre-attentive contrast | `1 Weariness`, `2 Build-Up`, `3 Factory Zones`, `4 Similarity`; Sacred Red (`#e5484d`) strictly gated to real breach, active fault, or OTLP `ERROR` | `frontend/src/engine/terrainShaders.ts`, `frontend/public/visual-grammar.md` |
| **05** | **Plinths, 4 Physical Stacks & Crew Pawns** | Physical volume & grouping | Branch cap `<= 3` (titanium crates), hygiene forbidden `.venv`/`node_modules`/`__pycache__` (ochre slabs), unpushed teal discs, milestone emerald spire, up to 4 standing crew pawns | `frontend/src/engine/holoTerrainEngine.ts`, `frontend/src/engine/terrainMath.ts` |
| **06** | **3D Connecting Arcs (`5 Links`)** | Spatial webbing | Pure-stdlib `80% TF-IDF / 20% Jaccard`, `similarityThreshold: 0.14` (teal), `copyForkThreshold: 0.72` (amber, e.g., `rnd-telemetry-v2 <-> acme-telemetry-bus`) | `backend/similarity.py`, `frontend/src/engine/holoTerrainEngine.ts` |
| **07** | **Physical Time-Machine Pulse & 14-Day Fader** | Temporal pattern & rhythm | Fritsch-Carlson monotone cubic spline, `86%` history / `14%` hatched horizon, hover-to-peak 3D cyan beacon (`setHoverBeaconRepoId`), click-and-drag Days 01–14 time fader | `frontend/src/components/cockpit/PulseWaveform.tsx`, `frontend/src/components/cockpit/ActivityRiver.tsx` |
| **08** | **Observe, 3 AM Lock & 3-Tier Quarantine** | Calm trust under fatigue | Observe-by-default (`GIT_OPTIONAL_LOCKS=0`), `3 AM` lock enforces `HTTP 423`, Tier-A external read-only (`HTTP 403`) -> Tier-B `--no-hardlinks` clone -> Tier-C `git diff` export | `backend/quarantine.py`, `backend/server.py` |

---

## 5. Customizing Without Polluting Upstream

Store all workspace overrides in git-ignored `holotopo.local.json` (never edit tracked `holotopo.manifest.json`):

```bash
python3 holotopo.py setup --yes --workspace /path/to/your/repos --out holotopo.local.json
python3 holotopo.py --manifest holotopo.local.json
```

Point any coding agent at `field-guide.md`, `visual-grammar.md`, and `agent-grill.md` to adapt territories, elevation weights, palettes, or OTLP mappings safely while preserving Observe-by-default and Sacred Red invariants.
