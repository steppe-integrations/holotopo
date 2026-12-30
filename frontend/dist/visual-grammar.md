# HoloTopo · Visual Grammar & Agent Customization Dictionary (`visual-grammar.md`)

> **Purpose:** Complete human- and machine-readable specification of every spatial coordinate, 3D shape, color drape, connecting arc, temporal animation, and safety cue in HoloTopo. Point any AI coding agent here so it can cleanly customize visual encodings to a team's exact domain without breaking shaders or safety invariants.

- Interactive 7-Beat HUD Briefing (live in browser): https://steppe-integrations.github.io/holotopo/#/demo?briefing=1
- Agent Entry Index (`llms.txt`): https://steppe-integrations.github.io/holotopo/llms.txt
- Agent Self-Grill Protocol (`agent-grill.md`): https://steppe-integrations.github.io/holotopo/agent-grill.md

---

## 1. The Spatial Metaphor (Why It Lowers Cognitive Lift)

Move from **flat folder lists** -> **topographical relief & satellite view** -> **live holographic HUD**:

1. **Fixed Geography (`X, Z` Coordinates):** Every repository owns a stable physical coordinate calculated deterministically by `backend/similarity.py` (spring-repulsion layout split across the `X = 0` meridian glass wall):
   - **West Ridge (`x < -0.55`):** `GOVERNED CORE` — repositories carrying declared governance markers (`DECISIONS.md`, `CHARTER.md`, `SPEC.md`, `CONTRACT.md`, `AGENTS.md`, `holotopo.manifest.json`, `.holotopo/certified.json`).
   - **East Ridge (`x > +0.55`):** `EXPLORATORY R&D` — spikes, prototypes, and uncharted experiments.
2. **Pre-Attentive Parallel Reading (`< 250 ms`):** Because coordinates stay fixed across refreshes and days, operators recognize *which* repo changed by location + peak elevation + earned color before reading a single character of text.
3. **Progressive Zoom (`Esc` Overview <-> `F` Microscope):** Keep the full estate calm at overview; open detailed text (guardrails, OTLP spans, diffs, verdicts) only in the docked right-hand Microscope Rail when a peak earns attention.

---

## 2. Geometry & Shape Dictionary (Every Shape Has One Job)

| 3D Element | Source Code Owner | What It Encodes | Visual Appearance |
| :--- | :--- | :--- | :--- |
| **Gaussian Terrain Peak** | `backend/collector.py` (`elevation: 0.15..1.95`) -> `frontend/src/engine/terrainShaders.ts` | Cumulative drift, guardrail weariness, physical build-up (`entropyScore`), active faults, and blocked crew items | Smooth contour-lined elevation peak (`fwidth()` anti-aliased isolines) |
| **Stepped Base Plinth** | `frontend/src/engine/holoTerrainEngine.ts` | Repository footprint & selection anchor | Octagonal/rectangular stepped foundation sitting at peak summit |
| **Titanium Crates (Stack 1)** | `holoTerrainEngine.ts` (`PileKind: 'worktrees'`) | Active Git worktrees + excess local branches (`branchCount > 3`) | Stacked metallic silver-slate rectangular crates on plinth |
| **Ochre Slabs (Stack 2)** | `holoTerrainEngine.ts` (`PileKind: 'dirty'`) | Uncommitted dirty/untracked files + artifact hygiene leaks (`.venv/`, `node_modules/`) | Stacked warm ochre horizontal slabs on plinth |
| **Teal Discs (Stack 3)** | `holoTerrainEngine.ts` (`PileKind: 'unpushed'`) | Unpushed local commits + trunk freshness drift | Stacked octagonal cyan-teal discs on plinth |
| **Emerald Pins (Stack 4)** | `holoTerrainEngine.ts` (`PileKind: 'milestones'`) | Recent milestone commits (`isMilestone: true`) | Slender emerald vertical beacon pins on plinth |
| **Standing 3D Crew Pawns** | `holoTerrainEngine.ts` (`progressFeed.byRepo`) | Active / recent / idle AI agents or human crew checked in on that repo (up to 4 pawns + `+N` badge) | Grounded tactical pawns: `#34d399` active, `#38bdf8` recent, `#64748b` idle |
| **Origin & Destination Rings** | `holoTerrainEngine.ts` (`Key 6 Trace Theatre`) | Directional hop anchor during Trace Theatre replay | Warm amber-gold ring on **Origin** peak; concentric cyan-emerald (or Sacred Red on `ERROR`) expanding halo on **Destination** peak |

---

## 3. Color & Drape Dictionary (`terrainShaders.ts` — Keys `1`–`4`)

Switching drapes (`1`–`4`) re-paints the exact same terrain geometry instantaneously without moving the camera:

| Key | Drape ID (`uDrapeMode`) | Color Ramp | Strict Semantic Meaning |
| :--- | :--- | :--- | :--- |
| **`1`** | `drift` (**Weariness**) | Abyssal slate -> cool cyan -> warm ochre -> **Sacred Red (`#e5484d`)** | Guardrail health & fault state. **Hard invariant:** Sacred Red activates **strictly** when `driftScore >= 90` or `sacred >= 0.55` (real guardrail breach, active fault, or OTLP `ERROR` span). Busy repos with dirty files rise tall yet remain non-red if guardrails pass. |
| **`2`** | `entropy` (**Build-Up**) | Deep basalt -> warm brass -> bright alabaster | Physical build-up (`entropyScore: 0..1` from dirty files, extra worktrees, stale branches, unpushed commits). |
| **`3`** | `ontology` (**Ontology / R&D**) | Glacial cyan-teal (West) vs. calm indigo-lavender (East) | Governance split across the `X = 0` meridian glass wall; West peaks brighten proportionally to evidenced `practiceOntologyRules` matches. |
| **`4`** | `similarity` (**Similarity**) | 6 distinct cluster hues (`buildup_hotspot`, `control_plane`, `governed_app`, `orchestration`, `tooling_harness`, `rnd_frontier`) | Pure-stdlib TF-IDF + Jaccard structural kinship clusters (`backend/similarity.py`). |

- **`3 AM` Lock Dimming (`uDim3am`):** Uniformly lowers glare luminance across the terrain while keeping Sacred Red faults readable, paired with backend `HTTP 423 Locked` on every mutating route.

---

## 4. Connected Lines (`5 Links`) & Temporal Motion (`6 Trace` + 14-Day Scrubber)

| Visual Layer | Trigger | Line / Motion Style | What It Means |
| :--- | :--- | :--- | :--- |
| **Lineage Arcs** | Key `5` (`Links`) or selecting a repo | Curved glowing **glacial cyan** 3D ribbon (`ARC_VS/FS`) | Explicit `lineageParents` dependency or derivation (often crossing the West/East meridian). |
| **Structural Similarity Arcs** | Key `5` (`Links`) | Translucent **teal / violet** 3D curves | Pure-stdlib TF-IDF + Jaccard score `>= similarityThreshold` (default `0.14`) showing shared code patterns or dependencies. |
| **Copy-Fork Warning Arcs** | Key `5` (`Links`) | Bright glowing **warm amber** 3D ribbon | High structural overlap `>= copyForkThreshold` (default `0.72`), flagging likely copy-forked repositories (e.g., `replay-forge <-> trace-ingest`). |
| **Trace Theatre Comets** | Key `6` (`Trace`) | Ballistic **gold -> cyan** (or **Sacred Red** on `ERROR`) moving comet arc + dimmed background peaks (`0.34`) | Chronological replay of OTLP spans (`POST /v1/traces`), Git milestones/commits, and crew check-ins at `0.5x–4x` speed (`Space` play/pause, `<-/->` step). |
| **Temporal Evolution Scrubber** | 14-Day Scrubber (Static Replay Mode) | Smooth damped height/color morphing across daily checkpoints (`Day 01..Day 14`) | Exposes temporal rhythm — hills swell during dirty bursts, flare Sacred Red on fault days (marked with red dots on the timeline strip), and settle after remediation. |

---

## 5. Agent Customization Cookbook (Safe Extension Seams)

When a user asks an AI agent to customize HoloTopo's visuals or mappings for their own workspace, modify ONLY the bounded seam below and keep all safety invariants intact:

| User Customization Request | Exact Target File & Symbol | Safety Invariant to Preserve |
| :--- | :--- | :--- |
| Rename West/East ridges or add custom governance markers | Git-ignored `holotopo.local.json` -> `topography.westTerritoryLabel`, `eastTerritoryLabel`, `ontologyMarkers[]` | Never edit tracked `holotopo.manifest.json`. |
| Tune copy-fork or similarity line density | `holotopo.local.json` -> `topography.similarityThreshold` (default `0.14`), `copyForkThreshold` (default `0.72`) | Keep TF-IDF pure Python stdlib (`0` GPU / `0` pip). |
| Change what drives peak elevation or weariness | `backend/collector.py` -> elevation / `entropyScore` / `driftScore` equations | Keep `driftScore >= 90` (Sacred Red) gated strictly to real breaches, active faults, or OTLP `ERROR` spans. |
| Customize drape color palettes or contour spacing | `frontend/src/engine/terrainShaders.ts` -> `TERRAIN_FS` (`uDrapeMode 0..3`, isoline spacing) | Preserve `#e5484d` Sacred Red exclusivity and `uDim3am` dimming. |
| Add a new 3D plinth stack or custom pawn indicator | `frontend/src/engine/holoTerrainEngine.ts` -> plinth stack & crew pawn renderer + `terrainMath.ts` hit-testing | Keep hover reticle strictly 2 physical lines; maintain `2.5D` Canvas fallback parity. |
| Add custom guardrails or practice-to-ontology rules | `holotopo.local.json` -> `guardrails[]` and `practiceOntologyRules[]` (see `ontology.md`) | All repo scans must pass `GIT_OPTIONAL_LOCKS=0` and perform `0` writes. |
| Run clean 16:9 video/OBS captures | URL params `?obs=1&drape=1`, `?obs=1&links=1`, `?obs=1&trace=1&speed=2`, `?briefing=1` | Zero console/network errors; zero third-party scripts in `?obs=1`. |
