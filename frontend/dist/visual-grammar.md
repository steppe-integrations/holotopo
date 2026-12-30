# HoloTopo · Visual Grammar & Agent Customization Dictionary (`visual-grammar.md`)

> **Purpose:** Complete human- and machine-readable specification of every spatial coordinate, 4-zone marker, 3D shape, color drape, connecting arc, 3-family zero-word affordance, 3-tier soft unfold, temporal animation, and safety cue in HoloTopo v2.0. Point any AI coding agent here so it can cleanly customize visual encodings to a team's exact domain without breaking shaders or safety invariants.

- Interactive 7-Beat HUD Briefing (live in browser): https://steppe-integrations.github.io/holotopo/#/demo?briefing=1
- Field Guide Overview (`field-guide.md`): https://steppe-integrations.github.io/holotopo/field-guide.md
- Agent Entry Index (`llms.txt`): https://steppe-integrations.github.io/holotopo/llms.txt
- Agent Self-Grill Protocol (`agent-grill.md`): https://steppe-integrations.github.io/holotopo/agent-grill.md

---

## 1. The Spatial Metaphor & 4-Zone Factory Spectrum

Move from **flat folder lists** -> **topographical relief & satellite view** -> **live holographic war-table**:

1. **Fixed 4-Zone Geography (`X, Z` Coordinates):** Every repository owns a stable physical coordinate calculated deterministically by `backend/similarity.py` / `backend/collector.py` across the glowing `X = 0` glass meridian and subtle secondary floor dividers at `X = -3.0` and `X = +3.0`:
   - **West Outer Ridge (`x <= -3.0`, `product_offering`):** `PRODUCT OFFERING` — customer-facing surfaces & public SDKs (e.g., `acme-storefront`, `acme-billing-api`, `acme-public-sdk`).
   - **West Inner Spine (`-3.0 < x < 0`, `production_line`):** `PRODUCTION LINE` — production build, QA, orchestration, and telemetry pipelines carrying governance markers (`DECISIONS.md`, `CHARTER.md`, `SPEC.md`, `CONTRACT.md`, `AGENTS.md`, `holotopo.manifest.json`, `.holotopo/certified.json`) (e.g., `acme-orchestrator`, `acme-build-line`, `acme-qa-gate`, `acme-telemetry-bus`).
   - **East Inner Frontier (`0 < x <= +3.0`, `rnd_lab`):** `R&D LAB` — agent benchmarks, streaming prototypes, evals, and chaos simulators (e.g., `rnd-drift-probe`, `rnd-telemetry-v2`, `rnd-prompt-forge`, `rnd-model-bench`, `rnd-chaos-sim`).
   - **East Outer Ridge (`x > +3.0`, `creative_space`):** `CREATIVE SPACE` — shaders, motion sketches, launch decks, and audio studies (e.g., `studio-shader-toy`, `studio-ui-sketch`, `studio-story-decks`, `studio-audio-synth`).
   - Sea-floor horizon markers flanking the meridian read: `PRODUCT OFFERING · PRODUCTION LINE ◀ | ▶ R&D LAB · CREATIVE SPACE`.
2. **Pre-Attentive Parallel Reading (`< 250 ms`):** Because coordinates stay fixed across refreshes and days, operators recognize *which* repo moved by zone + peak elevation + earned color before reading a single character of text.
3. **3-Tier Soft Unfold (Zero-Word Affordances):**
   - **Tier 0 (~95% open canvas):** Single-horizon `48px` TopBar (`Menu ▾`, `1–6` lenses, flat Family-B `HLTH`/`OTEL`, conditional Sacred Red `3 ALERTS`, `3 AM`, `More ▾`), 3–4 multi-hop ambient fading ghost filaments, and bottom-center Command Dock.
   - **Tier 1 (~85% open canvas, floating glass, zero canvas resize):** Clicking an arc or `Live Trace [Recap]` unfolds the **Floating Trace Ribbon**; single-clicking a peak or plinth stack unfolds the **Floating Peak Glance Card**.
   - **Tier 2 (Full Analytical Cockpit):** Family-C `↗` (or Key `6`, `3 ALERTS`, `Radar · 3!`, `« Time Scrub`) opens docked `TracePlaylistRail` + `TraceDeck`, `MicroscopeRail`, or the `ActivityRiver` Pulse dock; Family-C `↙` steps back to Tier 1 and `×` returns cleanly to Tier 0.
4. **3-Family Visual Affordance Law (`cockpit.css`):**
   - **Family A (`.ui-fam-a`):** Bordered, subtly elevated clickable actions & lenses (`cursor: pointer`, hover border/lift, active semantic fill; `.is-sacred` strictly for real alerts).
   - **Family B (`.ui-fam-b`):** Flat, borderless read-only telemetry readouts (`cursor: default`, zero boxes/shadows) with mandatory immediate hover tooltips naming what is measured and its canonical data source.
   - **Family C (`.ui-fam-c-group`, `.ui-fam-c`):** Uniform `22px` top-right anchored windowing controls (`↗` expand, `↙` collapse, `×` close, `S/M/L` height detents, `(i)` Glance-First decoder).

---

## 2. Geometry & Shape Dictionary (Every Shape Has One Job)

| 3D Element | Source Code Owner | What It Encodes | Visual Appearance |
| :--- | :--- | :--- | :--- |
| **Gaussian Terrain Peak** | `backend/collector.py` (`elevation: 0.15..1.95`) -> `frontend/src/engine/terrainShaders.ts` | Cumulative drift, guardrail weariness, physical build-up (`entropyScore`), active faults, and blocked crew items | Smooth contour-lined elevation peak (`fwidth()` anti-aliased isolines) |
| **Hover-to-Peak Cyan Beacon** | `holoTerrainEngine.ts` (`setHoverBeaconRepoId`) + `terrainShaders.ts` (`uPeakVis[i].w` -> `vBeacon`) | Live spatial link from Pulse waveform bin or Day `01..14` hover directly to the owning mountain | Pulsing cyan 3D locator ring, vertical light column, and GPU terrain rim highlight |
| **Stepped Base Plinth** | `frontend/src/engine/holoTerrainEngine.ts` | Repository footprint & selection anchor | Octagonal/rectangular stepped foundation sitting at peak summit |
| **Titanium Crates (Stack 1)** | `holoTerrainEngine.ts` (`PileKind: 'worktrees'`) | Active Git worktrees + excess local branches (`branchCount > 3`, e.g., `acme-build-line`) | Stacked metallic silver-slate rectangular crates on plinth |
| **Ochre Slabs (Stack 2)** | `holoTerrainEngine.ts` (`PileKind: 'dirty'`) | Uncommitted dirty/untracked files + artifact hygiene leaks (`.venv/`, `node_modules/`, e.g., `rnd-drift-probe`) | Stacked warm ochre horizontal slabs on plinth |
| **Teal Discs (Stack 3)** | `holoTerrainEngine.ts` (`PileKind: 'unpushed'`) | Unpushed local commits + trunk freshness drift | Stacked octagonal cyan-teal discs on plinth |
| **Emerald Pins (Stack 4)** | `holoTerrainEngine.ts` (`PileKind: 'milestones'`) | Recent milestone commits (`isMilestone: true`) | Slender emerald vertical beacon pins on plinth |
| **Standing 3D Crew Pawns** | `holoTerrainEngine.ts` (`progressFeed.byRepo`) | Active / recent / idle AI agents or human crew (`Forge-Bot`, `Sentinel`, `Scout`, `Vesper`, `Kestrel`, `Lyra`, up to 4 pawns + `+N` badge) | Grounded tactical pawns: `#34d399` active, `#38bdf8` recent, `#64748b` idle |
| **Origin & Destination Rings** | `holoTerrainEngine.ts` (`Trace Ribbon` / `Key 6 Trace Theatre`) | Directional hop anchor during trace replay | Warm amber-gold ring on **Origin** peak; concentric cyan-emerald (or Sacred Red on `ERROR`) expanding halo on **Destination** peak |

---

## 3. Color & Drape Dictionary (`terrainShaders.ts` — Keys `1`–`4`)

Switching drapes (`1`–`4`) re-paints the exact same terrain geometry instantaneously without moving the camera:

| Key | Drape ID (`uDrapeMode`) | Color Ramp | Strict Semantic Meaning |
| :--- | :--- | :--- | :--- |
| **`1`** | `drift` (**Weariness**) | Abyssal slate -> cool cyan -> warm ochre -> **Sacred Red (`#e5484d`)** | Guardrail health & fault state. **Hard invariant:** Sacred Red activates **strictly** when `driftScore >= 90` or `sacred >= 0.55` (real guardrail breach, active fault, or OTLP `ERROR` span). Busy repos with dirty files rise tall yet remain non-red if guardrails pass. |
| **`2`** | `entropy` (**Build-Up**) | Deep basalt -> warm brass -> bright alabaster | Physical build-up (`entropyScore: 0..1` from dirty files, extra worktrees, stale branches, unpushed commits). |
| **`3`** | `ontology` (**Factory Zones**) | Emerald-teal (`Product Offering`) & glacial cyan (`Production Line`) West vs. twilight indigo (`R&D Lab`) & amethyst (`Creative Space`) East | 4-zone spatial spectrum across the `X = 0` meridian and `X = ±3.0` sub-dividers; governed West peaks brighten proportionally to evidenced `practiceOntologyRules` matches. |
| **`4`** | `similarity` (**Similarity**) | 6 distinct cluster hues (`buildup_hotspot`, `control_plane`, `governed_app`, `orchestration`, `tooling_harness`, `rnd_frontier`) | Pure-stdlib TF-IDF + Jaccard structural kinship clusters (`backend/similarity.py`). |

- **`3 AM` Lock Dimming (`uDim3am`):** Uniformly lowers glare luminance across the terrain while keeping Sacred Red faults readable, paired with backend `HTTP 423 Locked` on every mutating route.

---

## 4. Connected Lines (`5 Links`) & Temporal Motion (`6 Trace` + Time-Machine Pulse)

| Visual Layer | Trigger | Line / Motion Style | What It Means |
| :--- | :--- | :--- | :--- |
| **Lineage Arcs** | Key `5` (`Links`) or selecting a repo | Curved glowing **glacial cyan** 3D ribbon (`ARC_VS/FS`) | Explicit `lineageParents` dependency or derivation (often crossing the West/East meridian). |
| **Structural Similarity Arcs** | Key `5` (`Links`) | Translucent **teal / violet** 3D curves | Pure-stdlib TF-IDF + Jaccard score `>= similarityThreshold` (default `0.14`) showing shared code patterns or dependencies. |
| **Copy-Fork Warning Arcs** | Key `5` (`Links`) | Bright glowing **warm amber** 3D ribbon | High structural overlap `>= copyForkThreshold` (default `0.72`), flagging likely copy-forked repositories (e.g., `rnd-telemetry-v2 <-> acme-telemetry-bus` at `78%`). |
| **Multi-Hop Ambient Ghost Filaments** | Tier 0 default (auto-playing) | Active leading comet + **2–3 fading ghost filaments** (decaying opacity `0.42 / 0.26 / 0.14`, clickable, zero permanent text-pill clutter) | Shows continuous multi-hop swarm traffic across zones; hover any arc for a 2-line reticle, click to unfold the Tier 1 **Floating Trace Ribbon**. |
| **Trace Theatre Comets** | Key `6` (`Trace`) or Ribbon `↗` | Ballistic **gold -> cyan** (or **Sacred Red** on `ERROR`) moving comet arc + dimmed background peaks (`0.34`) + collision-avoiding step pill | Full chronological replay of OTLP spans (`POST /v1/traces`), Git milestones/commits, and crew check-ins at `0.5x–4x` speed (`Space` play/pause, `<-/->` step). |
| **Physical Time-Machine Pulse** | `« Time Scrub · Day 14` | Smooth damped height/color morphing across Days `01..14`, hover-to-peak 3D cyan beacon, click-and-drag time fader handle, and top-center Rewind Anchor | Exposes temporal rhythm — hover Day 06 (`rnd-drift-probe`), Day 09 (`acme-telemetry-bus`), or Day 14 (`acme-qa-gate`) to light the owning mountain before dragging through time. |

---

## 5. Glance-First `(i)` Cards & Agent Customization Cookbook

Every inline `(i)` button opens a zero-scrollbar `340px` **Glance-First** card (`What it encodes`, `Why it matters`, `Try this`) with a single collapsed `▸ Customize & Source Code` foldout. When a user asks an AI agent to customize HoloTopo's visuals or mappings for their own workspace, modify ONLY the bounded seam below and keep all safety invariants intact:

| User Customization Request | Exact Target File & Symbol | Safety Invariant to Preserve |
| :--- | :--- | :--- |
| Rename West/East territories or add custom governance markers | Git-ignored `holotopo.local.json` -> `topography.westTerritoryLabel` (`PRODUCTION & PRODUCT`), `eastTerritoryLabel` (`R&D LAB & CREATIVE`), `ontologyMarkers[]` | Never edit tracked `holotopo.manifest.json`. |
| Tune copy-fork or similarity line density | `holotopo.local.json` -> `topography.similarityThreshold` (default `0.14`), `copyForkThreshold` (default `0.72`) | Keep TF-IDF pure Python stdlib (`0` GPU / `0` pip). |
| Change what drives peak elevation or weariness | `backend/collector.py` -> elevation / `entropyScore` / `driftScore` equations & 4-zone mapping | Keep `driftScore >= 90` (Sacred Red) gated strictly to real breaches, active faults, or OTLP `ERROR` spans. |
| Customize drape color palettes, zone dividers, or beacon glow | `frontend/src/engine/terrainShaders.ts` -> `TERRAIN_FS` (`uDrapeMode 0..3`, `X = ±3.0` dividers, `vBeacon`) | Preserve `#e5484d` Sacred Red exclusivity and `uDim3am` dimming. |
| Add a new 3D plinth stack or custom pawn indicator | `frontend/src/engine/holoTerrainEngine.ts` -> plinth stack & crew pawn renderer + `terrainMath.ts` (`getFactoryZone`, hit-testing) | Keep hover reticle strictly 2 physical lines; maintain `2.5D` Canvas fallback parity. |
| Add custom guardrails or practice-to-ontology rules | `holotopo.local.json` -> `guardrails[]` and `practiceOntologyRules[]` (see `ontology.md`) | All repo scans must pass `GIT_OPTIONAL_LOCKS=0` and perform `0` writes. |
| Run clean 16:9 video/OBS captures | URL params `?obs=1&drape=1`, `?obs=1&links=1`, `?obs=1&trace=1&speed=2`, `?briefing=1` | Zero console/network errors; zero third-party scripts in `?obs=1`. |
