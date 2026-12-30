# HoloTopo — Field Guide, Design Philosophy & Base Configurations (`field-guide.md`)

> **Human web view:** https://steppe-integrations.github.io/holotopo/#/field-guide
> **Live 3D Cockpit (full-bleed map + live trace):** https://steppe-integrations.github.io/holotopo/#/demo
> **GitHub Repo:** https://github.com/steppe-integrations/holotopo

---

## 1. Design Theory — Use What Humans Are Strong At

Developers managing multi-repository estates and AI agent swarms are assaulted by flat walls of text and logs. Human vision is vastly faster at **fixed spatial landmarks**, **silhouette elevation**, **pre-attentive color contrast**, and **directed motion** (all read in `< 250 ms`) than scanning sorted tables.

HoloTopo was built to lower context-switch fatigue by mapping complex repository and OpenTelemetry telemetry onto a calm 3D landscape you can read at a glance — and structuring every visual rule as an open, bounded customization seam so any user or coding agent can tailor it cleanly.

---

## 2. Screen Real Estate & Progressive Disclosure (Two Core Operator Jobs)

By default, HoloTopo hides side rails and docks so the **full-bleed 3D Map + Live Flowing Trace Comets** fill the screen:

1. **Job 1 — Quick Recap ("What did the swarm do while I was away?")**
   - Watch glowing gold -> cyan (or Sacred Red on error) trace comets hop peak-to-peak across the landscape.
   - Click any glowing arc in mid-air (or press `6`) to unfold the chronological hop playlist, timeframe filters (`24h` / `7d` / `ALL`), Origin -> Destination Trace Deck, and inline `(i)` links straight to the source code.
2. **Job 2 — Mid-Flow Re-Entry ("Where was I again?")**
   - Open **Time & Pulse** along the bottom (Fritsch-Carlson cubic spline for churn/commits, dashed cyan OTel spans, emerald milestone diamonds, Sacred Red vertical fault needles, hatched future horizon).
   - Hover any point on the curve or day `01..14` to preview the exact delta against the current view; click to physically morph the 3D terrain back to that moment (anchored by a 1-click `Return to Live` banner on top).
3. **Job 3 — Deep Inspection & Safe Action**
   - Click any 3D peak, plinth stack, or **Radar** to open the Estate Watchlist (`WEAR` progress bars) or Plot Microscope (guardrails, OTLP spans, Tier-A/B/C Quarantine).
   - Pass `?panels=all` if you prefer all three panes open immediately.

---

## 3. Base Configurations & GitHub Source Map

| # | Visual Element | Human Strength | Base Configuration Defaults | Source in Repo |
| :--- | :--- | :--- | :--- | :--- |
| **01** | **Flowing Trace Comets (`6 Trace`)** | Motion tracking | `otel.enabled: true` (`POST /v1/traces`), `TRACE_BASE_HOP_SEC: 2.1s`, live ambient flow enabled by default | `backend/otel.py`, `frontend/src/utils/traceTheatre.ts`, `frontend/src/engine/holoTerrainEngine.ts` |
| **02** | **Peak Elevation & Contours** | 3D silhouette & relief | Sculpted height `0.30..1.53`, elevation-coupled Gaussian `sigma: 0.66..0.88`, `contourFreq: 12.0` (`fwidth()` anti-aliased) | `backend/collector.py`, `frontend/src/engine/terrainShaders.ts` |
| **03** | **Fixed Geography & Meridian** | Spatial landmark memory | West `GOVERNED CORE` (`X < 0`) vs East `EXPLORATORY R&D` (`X > 0`), 6 governance marker files | `backend/similarity.py`, `holotopo.manifest.json` |
| **04** | **4 Drapes & Sacred Red (`1`–`4`)** | Pre-attentive contrast | `1 Weariness`, `2 Build-Up`, `3 Ontology / R&D`, `4 Similarity`; Sacred Red (`#e5484d`) strictly gated to real breach, active fault, or OTLP `ERROR` | `frontend/src/engine/terrainShaders.ts`, `frontend/public/visual-grammar.md` |
| **05** | **Plinths, 4 Physical Stacks & Crew Pawns** | Physical volume & grouping | Branch cap `<= 3` (titanium crates), hygiene forbidden `.venv`/`node_modules`/`__pycache__` (ochre slabs), unpushed teal discs, milestone emerald spire, up to 4 standing crew pawns | `frontend/src/engine/holoTerrainEngine.ts`, `frontend/src/engine/terrainMath.ts` |
| **06** | **3D Connecting Arcs (`5 Links`)** | Spatial webbing | Pure-stdlib `80% TF-IDF / 20% Jaccard`, `similarityThreshold: 0.14` (teal), `copyForkThreshold: 0.72` (amber) | `backend/similarity.py`, `frontend/src/engine/holoTerrainEngine.ts` |
| **07** | **Activity Pulse & 14-Day Scrubber** | Temporal pattern & rhythm | Fritsch-Carlson monotone cubic spline, `86%` history / `14%` hatched horizon, synchronized hover preview + click-to-morph 3D map | `frontend/src/components/cockpit/PulseWaveform.tsx`, `frontend/src/components/cockpit/ActivityRiver.tsx` |
| **08** | **Observe, 3 AM Lock & 3-Tier Quarantine** | Calm trust under fatigue | Observe-by-default (`GIT_OPTIONAL_LOCKS=0`), `3 AM` lock enforces `HTTP 423`, Tier-A external read-only (`HTTP 403`) -> Tier-B `--no-hardlinks` clone -> Tier-C `git diff` export | `backend/quarantine.py`, `backend/server.py` |

---

## 4. Customizing Without Polluting Upstream

Store all workspace overrides in git-ignored `holotopo.local.json` (never edit tracked `holotopo.manifest.json`):

```bash
python3 holotopo.py setup --yes --workspace /path/to/your/repos --out holotopo.local.json
python3 holotopo.py --manifest holotopo.local.json
```

Point any coding agent at `field-guide.md`, `visual-grammar.md`, and `agent-grill.md` to adapt territories, elevation weights, palettes, or OTLP mappings safely while preserving Observe-by-default and Sacred Red invariants.
