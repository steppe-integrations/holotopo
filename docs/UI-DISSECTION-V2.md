# HoloTopo v2.0 — Deep UI Dissection, Consolidation Audit & Architecture Contract

> **Scope:** Complete element-by-element audit of HoloTopo v1.5 across the 3D Cockpit (`#/demo`) and Public Site surfaces (`Landing`, `Builder`, `Field Guide`, `Guide`, `Handbook`, `OTel Spec`, `Ontology Spec`, `SiteNav`, `SiteFooter`), followed by the locked v2.0 **Zero-Word 3-Family Visual Affordance Contract**, **Single-Horizon 48px TopBar**, **3-Tier Soft Unfold Choreography**, **Physical Time-Machine Pulse**, **WebGL2 Engine Interface**, and **`data-testid` Matrix**.
>
> **Design Grounding:** Bounded ownership (`Observe` default, `GIT_OPTIONAL_LOCKS=0`, `3 AM HTTP 423`), orthogonal state machines (`traceTier` ≠ `inspectTier` ≠ `radarOpen` ≠ `pulseOpen`), anti-widget chrome elimination, visual affordance honesty (zero fake-button stat cards), visible-effect proximity, and Sacred Red (`#e5484d`) strict exclusivity.
>
> **Baseline Reference:** Measured live via headless Playwright on built `frontend/dist/` (`vite preview`, `#/demo`, `1440×900`, Graphite Dark theme, Day 14 default, 0 console/page/HTTP/API errors).

---

## 1. Before / After Frame-0 Chrome Budget (`#/demo` at `1440×900`)

### 1.1 Headline Metric Delta (Tier 0 Default Landing State)

| Chrome Metric (Frame 0, `1440×900`, Static Demo Day 14) | v1.5 Baseline (Measured) | v2.0 Tier 0 Target | Delta |
|---|---:|---:|---:|
| **Visible clickable `<button>` elements** | **28** *(30 in Live Local Mode)* | **14** *(13 when `alertCount === 0`)* | **-50%** |
| **Competing chrome strips / floating HUD clusters** | **6** | **2** (`48px` TopBar + bottom Command Dock) | **-67%** |
| **Duplicate triggers on Frame 0** | **4 duplicated jobs (9 buttons + 1 canvas pill)** | **0** duplicate triggers | **-100%** |
| **Inline `(i)` triggers visible simultaneously on Frame 0** | **3** (`TopBar`, `Floating Dock`, `Legend`) | **1** (Command Dock `(i)`) | **-67%** |
| **Boxed read-only "fake-button" stat cards on Frame 0** | **2** (`OTEL 22 · 3 ERR`, `16 peaks · 7W / 9E...`) | **0** (strict Family B flat readouts) | **-100%** |
| **TopBar horizontal overflow at `1440×900`** | `0px` *(only via `@media <=1500px` 9px squeeze + hiding 6 items)* | **`0px`** *(comfortable `11px` mono, ~270px headroom)* | **0px (no squeeze)** |
| **Unobstructed 3D canvas area (`1440×900`)** | `1440×851` *(4 corners + bottom band occluded by 5 overlays)* | **`1440×852` (`94.7%` viewport; all 4 corners clear)** | **4 corners freed** |
| **Ambient 3D trace depth** | 1 single arc + bulky `TRACE ↗` pill occluding neighbor peak | **3–4 multi-hop fading ghost filaments** (pill on hover only) | **Swarm flow legibility** |
| **Sea-floor spatial orientation** | 2 binary labels (`GOVERNED CORE` / `EXPLORATORY R&D`) | **4-zone spectrum** (`PRODUCT OFFERING · PRODUCTION LINE ◀ \| ▶ R&D LAB · CREATIVE SPACE`) | **4-zone clarity** |

---

### 1.2 Exact Itemized v1.5 Frame-0 Inventory (`28` Visible Buttons + `6` Chrome Strips)

Measured directly from the live `1440×900` DOM on `#/demo`:

1. **Strip 1 — `TopBar` (`y: 0..48px`, 18 buttons + 2 telemetry spans = 20 items):**
   - Left (`4` buttons): `Home`, `Builder`, `Guide`, `Field Guide` *(note: `.brand-sub` hidden `<=1580px`, `.posture-pill` hidden `<=1620px`)*.
   - Center (`9` buttons): `1 Weariness`, `2 Build-Up`, `3 Ontology / R&D`, `4 Similarity`, `5 Links`, `6 Trace`, **`Pulse 14d`** *(dup)*, **`Radar 3`** *(dup)*, **`(i)`** *(dup)*.
   - Right (`5` buttons + `2` spans): `HLTH 92%` *(flat span)*, **`OTEL 22 · 3 ERR`** *(boxed span — fake button!)*, `CREW 6 · 83% · 4 BLK` *(boxed button — identical styling to read-only OTEL!)*, `3 AM`, `Graphite`, `0`, `Share`. *(Plus `Snapshot`, `Reset` in Live Local Mode; `Δ`, `DIRTY`, `WT`, `LAPS` hidden `<=1620px`.)*
2. **Strip 2 — `stage-overlay-tl` (`y: 56..75px`, 4 buttons + 1 label + 1 boxed stat):**
   - `HOLOGRAPHIC TOPOGRAPHY`, `ALL`, `BREACHED`, `ONTOLOGY`, `R&D`, `16 peaks · 7W / 9E · 29 dirty · 9 WT` *(boxed span)*.
3. **Strip 3 — `stage-overlay-tr` (`y: 56..75px`, 1 button):**
   - `▶ 60s Briefing`.
4. **Strip 4 — `stage-floating-dock` (`y: 822..850px`, 4 buttons):**
   - `● LIVE TRACE <origin> → <dest> Unpack recap →`, **`« Time & Pulse Day 14`** *(dup)*, **`Radar (16) 3!`** *(dup)*, **`(i) What am I seeing?`** *(dup)*.
5. **Strip 5 — `stage-legend` (`y: 865..885px`, 1 button + 4 static legend chips):**
   - **`(i)`** *(3rd duplicate!)* + `healthy`, `steady / crew`, `drift / copy-fork`, `breach / active fault / OTel ERR`.
6. **Strip 6 — `stage-hint-br` (`y: 865..885px`, 0 buttons, 10-token hotkey text wall):**
   - `Click/Dbl-click · Drag/Wheel · 1–4 drapes · 5 links · 6 trace · 0/Esc`.

#### v1.5 Duplicate Trigger Audit (Explicit)

| Duplicated Function | Trigger 1 (v1.5) | Trigger 2 (v1.5) | Trigger 3 (v1.5) | v2.0 Resolution |
|---|---|---|---|---|
| **Time & Pulse Scrubber** | TopBar `Pulse 14d` (`toggle-pulse-btn`) | Bottom Dock `⏪ Time & Pulse Day 14` (`float-open-pulse-btn`) | — | **Delete TopBar duplicate**; single home in Bottom Command Dock (`⏪ Time Scrub · Day 14`). |
| **Radar Watchlist** | TopBar `Radar 3` (`toggle-rail-btn`) | Bottom Dock `Radar (16) 3!` (`float-open-radar-btn`) | — | **Delete TopBar `Radar 3` toggle**. TopBar keeps conditional Sacred Red **`3 ALERTS`** crisis beacon (only visible when `alertCount > 0`, jumps to breach triage); Command Dock owns persistent `Radar · 3!`. |
| **Trace Recap / Theatre** | TopBar `6 Trace` (`toggle-trace-btn`) | Bottom Dock `LIVE TRACE ... Unpack recap →` (`ambient-trace-unpack-btn`) | 3D Canvas `TRACE ↗` pill/arc | **Stratify by Tier (zero overlap):** Command Dock `Live Trace [Recap]` & clicking 3D arc open **Tier 1 Floating Trace Ribbon** (~85% map open). TopBar `6 Trace` / Key `6` / Ribbon `↗` open **Tier 2 Full Trace Theatre**. |
| **`(i)` Visual Decoder** | TopBar `(i)` (`info-btn-drapes`) | Bottom Dock `(i) What am I seeing?` (`info-btn-elevation`) | Bottom-Left Legend `(i)` (`info-btn-drapes` — exact same topic as TopBar!) | **Delete TopBar `(i)` and Legend `(i)`**. Single Frame-0 `(i)` in Command Dock (context-aware Glance-First card). |

---

### 1.3 Exact Itemized v2.0 Frame-0 Inventory (`14` Visible Buttons, `2` Chrome Regions)

1. **Region 1 — Single-Horizon `48px` TopBar (`10` buttons + `2` Family-B flat readouts):**
   - **Left (`1` button):** `HOLOTOPO` brand mark + `Menu ▾` (`topbar-menu-btn` — consolidates all 7 public site views).
   - **Center (`6` buttons, Family A):** `1 Weariness` · `2 Build-Up` · `3 Factory Zones` · `4 Similarity` `|` `5 Links` · `6 Trace`.
   - **Right (`2` Family-B flat readouts + `3` Family-A buttons):** `HLTH 92%` *(flat + hover tooltip)*, `OTEL 22` *(flat + hover tooltip)*, `3 ALERTS` *(Sacred Red action pill when `alertCount > 0`, opens Radar; flat nominal readout when `0`)*, `3 AM` *(lock toggle)*, `More ▾` *(filters, theme, `0 Reset Camera`, `Share View`, `▶ 60s Briefing`, `Full 3-Pane Cockpit`, plus Live-only `Snapshot` & `Reset Sandbox`)*.
2. **Region 2 — Bottom-Center Command Dock (`4` buttons, Family A):**
   - `● Live Trace · <origin> → <dest> [Recap]` *(opens Tier 1 Floating Trace Ribbon)*
   - `⏪ Time Scrub · Day 14` *(opens Physical Time-Machine Pulse)*
   - `Radar · 3!` *(opens Tier 2 Radar Watchlist)*
   - `(i)` *(opens Glance-First 3-line visual decoder card)*

**Total Frame-0 Buttons:** `1 + 6 + 3 + 4 = 14` (`13` when `alertCount === 0`). All 4 corners of the `1440×852` WebGL2 stage are completely clear.

---

## 2. Complete Element Dissection Table

> **Stage / Mode Legend:** `Glance` (0–5s orientation) · `Recap` ("What happened while I was away?") · `Rewind` ("Where was I? / Time-travel") · `Inspect` (deep repo/span/flow drill-in) · `Act/Customize` (safe mutation, quarantine, verdicts, loadout config).
>
> **Affordance Family Legend:** `Family A Action` (bordered interactive action/lens) · `Family B Telemetry Readout` (flat borderless metric + tooltip) · `Family C Spatial/Sizing Control` (uniform top-right `↗` / `↙` / `×` / `S·M·L`).

### 2.1 Cockpit (`#/demo`) — TopBar & Global Banners

| Element & Current Location | Workflow Stage / Mode | Affordance Family | Expected Interaction & Intended Outcome | Consolidation Decision |
|---|---|---|---|---|
| Brand dot + `HOLOTOPO` (`TopBar.tsx:101-103`) | `Glance` | `Family B Telemetry Readout` | Visual anchor + online/degraded dot (`brand-dot`); tooltip shows runtime mode (`Demo Replay` / `Live Local` / `Offline`) | **Keep** (attach Family-B tooltip with runtime/connection source) |
| `.brand-sub` `· HOLOGRAPHIC TOPOGRAPHY` (`TopBar.tsx:104`) | `Glance` | `Family B Telemetry Readout` | Decorative tagline hidden `<=1580px` | **Delete Duplicate** (dead chrome at `1440px`) |
| `.posture-pill` `OBSERVE / DEMO REPLAY / 3 AM LOCK / OFFLINE` (`TopBar.tsx:105-120`) | `Glance` | `Family B Telemetry Readout` | Currently hidden `<=1620px`! Should surface inside `HOLOTOPO` brand tooltip and in Status Strip when `3 AM` / `OFFLINE` / `READ-ONLY` | **Merge** (fold normal posture into Brand status dot tooltip; reserve loud banner strictly for `3 AM` / `OFFLINE` / `Tier-A` notices) |
| Inline nav buttons `Home`, `Builder`, `Guide`, `Field Guide` (`TopBar.tsx:122-160`) | `Act/Customize` | `Family A Action` | 4 separate buttons occupying `~200px` of TopBar; misses `Handbook`, `OTel`, `Ontology` | **Merge** into single Left **`Menu ▾`** (`topbar-menu-btn`) listing all 7 site views |
| Drape buttons `1 Weariness`, `2 Build-Up`, `3 Ontology / R&D`, `4 Similarity` (`TopBar.tsx:164-179`) | `Glance` | `Family A Action` | Hotkeys `1–4`; instantaneously re-shade 3D terrain without moving camera | **Keep** — rename Key 3 to **`3 Factory Zones`** to match 4-zone sea-floor spectrum |
| Overlay buttons `5 Links`, `6 Trace` (`TopBar.tsx:183-209`) | `Glance` / `Recap` | `Family A Action` | Key `5` toggles TF-IDF/lineage/copy-fork arcs; Key `6` enters/exits Tier 2 Trace Theatre | **Keep** (canonical Spatial Lenses center block) |
| `Pulse 14d` (`TopBar.tsx:213-224`) | `Rewind` | `Family A Action` | Toggles bottom Activity River / Pulse dock — exact duplicate of floating dock button | **Delete Duplicate** (owned by Command Dock `⏪ Time Scrub · Day 14`) |
| `Radar 3` (`TopBar.tsx:226-236`) | `Glance` / `Inspect` | `Family A Action` | Toggles right Radar rail — duplicate of floating dock button | **Delete Duplicate** (replaced in TopBar Right by conditional Sacred Red **`3 ALERTS`** triage pill; persistent toggle stays in Command Dock) |
| TopBar `(i)` InfoPopover (`TopBar.tsx:238-242`) | `Glance` | `Family C Spatial/Sizing Control` | Opens 4-section scrolling info wall for `drapes`/`links`/`trace` — 1 of 3 simultaneous `(i)` triggers | **Delete Duplicate** (Command Dock owns the single Frame-0 `(i)`) |
| `HLTH 92%` (`TopBar.tsx:246-260`) | `Glance` | `Family B Telemetry Readout` | Read-only portfolio guardrail pass % (`ctx ?` offline) | **Keep** as flat Family-B readout + mandatory hover tooltip (also includes `Δ` snapshot delta & `LAPS` in tooltip) |
| `Δ`, `DIRTY`, `WT`, `LAPS` secondary spans (`TopBar.tsx:262-369`) | `Glance` | `Family B Telemetry Readout` | Hidden `<=1620px`, visible `>1620px` causing unpredictable layout jump | **Merge** into `HLTH` hover tooltip (so `1440px` and `1920px` share one stable horizon) |
| `OTEL 22 · 3 ERR` (`TopBar.tsx:297-314`) | `Glance` | `Family B Telemetry Readout` *(currently mis-styled as boxed button!)* | Read-only OTLP span counter (`<span>` boxed with `.instrument-pill`) | **Keep** as flat borderless **Family B** `OTEL 22` + hover tooltip showing `3 ERR · p95 ms · POST /v1/traces` (remove box/border; Sacred Red belongs on `3 ALERTS` action pill) |
| `CREW 6 · 83% · 4 BLK` (`TopBar.tsx:316-352`) | `Inspect` | `Family A Action` *(collides visually with read-only OTEL pill)* | Click opens Activity River `flow` tab | **Demote to Tier 1/2 or Menu** (already lives as `Crew Flow` tab in River Dock and `Crew` subtab in Radar; removes TopBar visual ambiguity) |
| *(New)* Sacred Red `3 ALERTS` action pill (`TopBar.tsx`) | `Glance` / `Inspect` | `Family A Action` (`.is-sacred`) | Visible as clickable Sacred Red pill strictly when `alertCount > 0`; click opens Radar Watchlist focused on breached/faulted repos | **Keep** (replaces v1.5's `Radar 3` + boxed red `OTEL ERR`) |
| `3 AM` lock toggle (`TopBar.tsx:373-387`) | `Act/Customize` | `Family A Action` | Toggles Observe ↔ 3 AM low-glare dimming + `HTTP 423` write lock | **Keep** directly in TopBar Right (high-value fatigue safety switch) |
| `Graphite / Light`, `0` Reset Cam, `Share`, Live `Snapshot`, Live `Reset` (`TopBar.tsx:389-471`) | `Act/Customize` | `Family A Action` | Secondary utilities crowding TopBar Right (4–6 buttons) | **Demote to Tier 1/2 or Menu** -> consolidate cleanly into TopBar Right **`More ▾`** (`topbar-more-btn`) |
| Status Strip banners (`CockpitView.tsx:1007-1091`: `share-url-banner`, `offline-banner`, `demo-lock-banner`, `action-receipt`) | `Glance` / `Act/Customize` | `Family B Telemetry Readout` + `Family C` dismiss `×` | Appears only on Share confirmation, Offline (`?simulateOffline=1`), `3 AM` Lock, Live `Tier-A Read-Only`, or mutation receipt | **Keep** — standardize dismiss button to Family-C `×` (`ui-fam-c ui-fam-c-close`) |

---

### 2.2 Cockpit (`#/demo`) — HoloStage Overlays, 3D Canvas & Tier 1 Soft Unfold

| Element & Current Location | Workflow Stage / Mode | Affordance Family | Expected Interaction & Intended Outcome | Consolidation Decision |
|---|---|---|---|---|
| `stage-overlay-tl` non-trace bar (`HoloStage.tsx:266-288`: `HOLOGRAPHIC TOPOGRAPHY`, `[ALL][BREACHED][ONTOLOGY][R&D]`, boxed `stage-meta`) | `Glance` | Mixed `Family A` + boxed `Family B` | Competing second header strip floating over top-left 3D canvas; duplicates estate counts and clutters corner | **Demote to Tier 1/2 or Menu** — move `Filter: All / Breached / Production / R&D` into TopBar `More ▾` (with active-filter pill shown ONLY when `filterMode !== 'all'`); delete `HOLOGRAPHIC TOPOGRAPHY` + boxed `stage-meta` from Frame 0 |
| `stage-overlay-tl` Trace Theatre filters (`HoloStage.tsx:229-264`: `TRACE THEATRE`, `24h/7d/ALL`, `ALL/OTEL/GIT+MS/ERRORS`, `trace-theatre-meta`) | `Recap` | `Family A Action` + `Family B` | Active ONLY in **Tier 2 Trace Theatre** to narrow chronological hops | **Keep (Tier 2 Only)** — render flat Family-B `trace-theatre-meta` beside Family-A filter buttons |
| `stage-timeshift-banner` (`HoloStage.tsx:291-311`: `⏪ REWOUND · Day XX — <headline> [Return to Day 14 →]`) | `Rewind` | `Family B` + `Family A` CTA | Appears top-center whenever rewound to Days 01–13; 1-click return to live Day 14 | **Keep** — elevate to clean `top: 10px` center anchor now that top-left strip is removed; label CTA `Return to Live Day 14 →` |
| `stage-overlay-tr` `▶ 60s Briefing` (`HoloStage.tsx:313-324`) | `Glance` | `Family A Action` | Launches 7-beat Guided HUD Briefing | **Demote to Tier 1/2 or Menu** -> move into TopBar **`More ▾`** (still auto-triggers via `?briefing=1`, and shows an exit badge top-right ONLY while briefing is active) |
| `drill-breadcrumb` (`HoloStage.tsx:326-349`: `Overview › repo (Tier) [F Close-Up] [Esc]`) | `Inspect` | `Family A` + `Family C` | Floats top-left when a repo is selected | **Merge** into Tier 1 **Floating Peak Glance Card** & Tier 2 **MicroscopeRail** header (eliminates floating overlap) |
| WebGL2 + 2D HUD Canvases (`HoloStage.tsx:351-364`, `holoTerrainEngine.ts`) | `Glance` / `Recap` / `Inspect` | Spatial 3D Stage | Drag orbit, wheel zoom, click peak/pile -> Tier 1 Peak Glance Card, dbl-click -> close-up + Tier 2 Microscope, click ambient arc -> Tier 1 Trace Ribbon | **Keep & Upgrade** — add 4-zone sea-floor markers, 3–4 fading ambient ghost filaments, and `setHoverBeaconRepoId` 3D cyan beacon |
| 3D Canvas ambient `TRACE ↗` floating pill (`holoTerrainEngine.ts:1495-1556`) | `Recap` | 3D Hit Target | Permanent dark pill hovering over active arc (`<origin> → <dest> TRACE ↗`), often colliding with adjacent repo nameplates | **Merge** — hide permanent pill in Tier 0 ambient mode; reveal via crisp 2-line hover reticle when cursor touches any active or ghost filament; keep step pill in Tier 2 Trace Theatre |
| 3D Canvas West/East territory pills (`holoTerrainEngine.ts:2291-2327`) | `Glance` | `Family B Telemetry Readout` | Currently 2 pills (`◀ GOVERNED CORE (7)` / `EXPLORATORY R&D (9) ▶`) | **Keep & Upgrade** to 4-zone sea-floor markers (`PRODUCT OFFERING · PRODUCTION LINE ◀ \| ▶ R&D LAB · CREATIVE SPACE`) |
| `stage-offline-overlay` (`HoloStage.tsx:366-384`) | `Glance` | `Family B` + `Family A` Retry | Honest Degraded Mode overlay (`ctx ?`) with `Retry Telemetry` | **Keep** |
| `stage-floating-dock` (`HoloStage.tsx:387-447`) | `Glance` / `Recap` / `Rewind` | `Family A Action` | Single bottom-center Command Dock: `● Live Trace · <origin> → <dest> [Recap]`, `⏪ Time Scrub · Day 14`, `Radar · 3!`, `(i)` | **Keep & Refine** — simplify copy (`[Recap]`, `⏪ Time Scrub · Day 14`, `Radar · 3!`, compact `(i)`); auto-hides when Tier 1 Trace Ribbon or Tier 2 Pulse/Theatre is open |
| `stage-legend` (`HoloStage.tsx:449-560`: `(i)` + 4–5 dot chips) | `Glance` | `Family B` + dup `(i)` | Bottom-left persistent legend bar duplicating `(i)` and crowding lower margin | **Delete Duplicate** from Frame 0 — color meaning is self-evident in Glance-First `(i)` card + hover reticles; optional compact legend stays inside `(i)` |
| `stage-hint-br` (`HoloStage.tsx:562-566`: hotkey text wall) | `Glance` | `Family B` | Bottom-right 10-token keyboard string (`Click/Dbl-click · Drag/Wheel...`) | **Delete Duplicate** from Frame 0 — hotkeys are already printed on `<kbd>` badges in TopBar (`1–6`) and inside `(i)` / `Guide` |
| `hud-reticle` (`HoloStage.tsx:568-576`) | `Glance` | `Family B Telemetry Readout` | Strict 2-line hover cursor readout on peaks, piles, crew pawns, and trace arcs | **Keep** (strict 2 physical lines) |
| *(New Tier 1)* **Floating Trace Ribbon** (`TraceRibbon.tsx`) | `Recap` | `Family A` transport + `Family B` 1-line why + `Family C` `↗` & `×` | Opens on 3D arc click or Command Dock `Live Trace [Recap]` while keeping ~85% of 3D map open | **Keep (New Tier 1)** — replaces jarring Tier 0 → Tier 2 jump |
| *(New Tier 1)* **Floating Peak Glance Card** (`PeakGlanceCard.tsx`) | `Inspect` | `Family B` metrics + `Family C` `(i)`, `↗`, `×` | Opens on single peak/pile click while keeping ~85% of 3D map open; shows zone, health/wear, 4-stack summary, fault/OTLP summary | **Keep (New Tier 1)** — replaces jarring Tier 0 → Tier 2 rail slam |

---

### 2.3 Cockpit (`#/demo`) — ActivityRiver, PulseWaveform, TimelineScrubber, TraceDeck, TripartiteFlow

| Element & Current Location | Workflow Stage / Mode | Affordance Family | Expected Interaction & Intended Outcome | Consolidation Decision |
|---|---|---|---|---|
| `river-header` 7 tabs (`ActivityRiver.tsx:35-43`: `• Pulse`, `Crew`, `Flow`, `OTel`, `Snaps`, `Ont`, `Laps`) | `Rewind` / `Inspect` | `Family A Action` | 7 dense tabs clipping at narrow widths | **Merge** -> **`Time Pulse`** · **`Crew Flow`** · **`OTel`** · **`More ▾`** (`Snapshots`, `Ontology`, `Laps`, `Workstreams`) |
| `river-pulse-legend` (`ActivityRiver.tsx:419-450`) | `Rewind` | `Family B Telemetry Readout` | Shows scrub readout on hover or 4 micro-swatches + `click wave to morph 3D map ↗` | **Keep** (simplify idle hint to `drag wave to time-travel`; live scrub readout on hover/drag) |
| River right controls (`ActivityRiver.tsx:453-478`: `(i)`, `Compact`, `Std`, `Tall`, `×`) | `Rewind` / `Inspect` | `Family C Spatial/Sizing Control` | Resizes dock (`72px / 164px / 264px`) or closes dock | **Keep & Standardize** to uniform **Family C** glyphs: `(i)`, **`S`**, **`M`**, **`L`**, **`×`** |
| `PulseWaveform` SVG (`PulseWaveform.tsx:365-670`: Emerald churn spline, Cyan dashed OTel spline, Sacred Red fault needles, Milestone diamonds, Forecast hatch) | `Rewind` | Interactive Scrubber (`Family A` drag fader + `Family B` plot) | v1.5 supports hover + single click only | **Keep & Upgrade** — add **click-and-drag Time Fader** (pointer capture across Days 01–14 + tactile handle) and **Hover-to-Peak 3D Cyan Beacon** (`onHoverRepo` -> `setHoverBeaconRepoId`) |
| `TimelineScrubber` (`TimelineScrubber.tsx:33-154`: `‹`, `▶ 14d`, `›`, Days `01..14`, `dateLabel`, `headline`) | `Rewind` | `Family A` transport/days + `Family B` headline | Steps/plays Days 01–14; hovering day highlights waveform band | **Keep** — wire Day button hover to trigger `onHoverRepo` 3D Cyan Beacon for that day's peak/fault repo as well |
| `TraceDeck` (`TraceDeck.tsx:35-208`: Split Origin → Connector → Destination + `Inspect <repo> →`) | `Recap` / `Inspect` | `Family B` cards + `Family A` `Inspect` | Tier 2 split detail below map during Trace Theatre | **Keep (Tier 2)** — add Family-C `↙` (collapse to Tier 1 Trace Ribbon) & `×` in River Header |
| `TripartiteFlow` (`TripartiteFlow.tsx:167-512`: Summary strip, `NEXT SHIFTS`, 3-column SVG Crew→Workstream→Repo) | `Inspect` | `Family B` summary + `Family A` SVG nodes | Hover highlights transitive paths; click repo flies 3D camera | **Keep** under `Crew Flow` tab (with inline segmented switch `Tripartite Flow | Workstreams` or `Workstreams` also in `More ▾`) |
| `WorkstreamsPanel` (`TripartiteFlow.tsx:514-663`: `All/Blocked/Open/Done` filters + progress cards) | `Inspect` | `Family A` filters/repo chips + `Family B` cards | Filters workstream items & flies to repo | **Keep** (reachable via `Crew Flow` sub-toggle and `More ▾`) |
| `renderOtelTab` (`ActivityRiver.tsx:214-354`: OTLP quickwire bar + Copy + Span waterfall rows) | `Inspect` / `Act/Customize` | `Family A` Copy/Span rows + `Family B` metrics | Shows `POST /v1/traces` env var, copy-with-next-step, clickable span waterfall | **Keep** under `OTel` tab |
| `renderSnapshotsSvg`, `ontologyCoverage` grid, `laps` grid (`ActivityRiver.tsx:114-212, 513-615`) | `Inspect` | `Family B` + `Family A` focus chips | Trend chart, practice coverage cards, readiness lap cards | **Demote to Tier 1/2 or Menu** -> clean `More ▾` River dropdown (`Snapshots`, `Ontology`, `Laps`) |

---

### 2.4 Cockpit (`#/demo`) — Right Rail (TracePlaylistRail, Radar, MicroscopeRail), GuidedBriefing & InfoPopover

| Element & Current Location | Workflow Stage / Mode | Affordance Family | Expected Interaction & Intended Outcome | Consolidation Decision |
|---|---|---|---|---|
| `TracePlaylistRail` (`TracePlaylistRail.tsx:50-243`: Header + `Why?` + `← Exit`, Explainer strip, sticky `⏮ ⏸ ⏭ 1×` transport, scrollable hop list) | `Recap` | `Family A` transport/hops + `Family C` header | Tier 2 right rail during Key 6 Trace Theatre | **Keep (Tier 2)** — replace `Why?` + `← Exit` with uniform top-right **Family C**: `(i)`, **`↙`** (demote to Tier 1 Ribbon), **`×`** (`trace-exit-btn`) |
| `MicroscopeRail` Header (`MicroscopeRail.tsx:711-764`: title, `(i)`, `← Radar`, `×`) | `Inspect` | `Family B` header + `Family C` actions | Shows Radar or Plot Microscope header | **Keep & Standardize** — top-right **Family C** group: `(i)`, `← Radar` (in Microscope), **`↙`** (demote Microscope to Tier 1 Peak Glance Card), **`×`** (`close-rail-btn`) |
| Radar Subtabs `Watchlist (16)` / `Crew (6)` + Repo Watchlist cards (`MicroscopeRail.tsx:793-956`) | `Glance` / `Inspect` | `Family A` cards/tabs | Click repo card -> opens Microscope + flies camera; click pilot row -> flies camera | **Keep (Tier 2)** — when opened via TopBar `3 ALERTS`, sort/highlight active alerts at top (already sorted by risk) |
| Plot Microscope cards (`MicroscopeRail.tsx:960-1284`: 4-Pile stats, Fault Drill, Crew, Live OTel Spans, Architectural Assessment, Guardrails + Fixes, Tier-B Quarantine Workbench, Similar Repos, Observed Practices, Append-Only Verdicts) | `Inspect` / `Act/Customize` | `Family B` readouts + `Family A` fixes/quarantine/verdict form | Full deep inspection, isolated Tier-B clone/fix/Tier-C patch export, lease fencing, append-only supersession | **Keep (Tier 2)** — ensure static `.pile-stat` tiles and static `.pilot-row.is-static` use flat Family-B surface distinction (zero hover-lift) |
| `GuidedBriefingOverlay` (`GuidedBriefingOverlay.tsx:100-191`: 7-step floating non-modal card) | `Glance` | `Family A` nav + `Family C` `×` | Interactive 7-beat walkthrough triggered via `More ▾ → ▶ 60s Briefing` or `?briefing=1` | **Keep** — standardize close button to Family-C `×` (`ui-fam-c ui-fam-c-close`); ensure beat 5/6/7 choreography matches Tier 1/2 states cleanly |
| `InfoPopover` `(i)` panel (`InfoPopover.tsx:70-178`) | `Glance` / `Act/Customize` | `Family C` trigger/close + `Family A` foldout/copy | Currently renders `410px×680px` scrollable prose wall (lead + why + 4 bullets + config table + agent prompt + links) immediately on open | **Merge / Refactor to Glance-First** — `max-width: 340px`, **0 scrollbars by default**, 3 crisp lines (`What it encodes`, `Why it matters`, `Try this`) + single collapsed **`▸ Customize & Source Code`** `<details>` foldout |

---

### 2.5 Public Site Surface (`data-surface="site"` & B&W Textbook `tb-*`)

| Element & Current Location | Workflow Stage / Mode | Affordance Family | Expected Interaction & Intended Outcome | Consolidation Decision |
|---|---|---|---|---|
| `SiteNav` (`SiteNav.tsx:22-154`: Brand, 8 inline links `Overview / Live 3D Demo / Field Guide / Textbook / OTel / Ontology / Builder / Guide`, `☀ Light / ☾ Dark`, `GitHub`) | `Glance` | `Family A Action` | Persistent top site navigation across 7 public pages | **Keep & Polish** — maintain all 8 route links cleanly with clear active state and ensure `Field Guide` and `Live 3D Demo` remain prominent; zero style bleed with cockpit |
| `SiteFooter` (`SiteFooter.tsx:13-130`: Brand/attribution, `Explore` col, `Machine-Readable & Repo` col) | `Glance` | `Family A` links + `Family B` attribution | Footer wayfinding and raw `.md` / `llms.txt` index | **Keep & Patch Gap** — add missing `Field Guide (#/field-guide)` and `field-guide.md` links to `SiteFooter` |
| `CopyBlock` (`CopyBlock.tsx:41-143`) | `Act/Customize` | `Family A Action` | Show-before-copy code/prompt block with explicit post-copy next-step feedback | **Keep** (already exemplary under `scenario-ux-surfaces.md §2`) |
| `MediaPreview` (`MediaPreview.tsx:13-139`) | `Glance` | `Family A` Play/Pause/Replay + `Family B` duration pill | Auto-playing/hoverable `.webm` + poster fallback | **Keep** |
| `LandingPage` (`LandingPage.tsx:16-501`: Hero + 3 CTAs, 3-Beat Spatial Cognition, Agent Self-Grill Mode A/B + 3 B&W Standards cards, 3-step Quickstart, 4-Pillar Capabilities, Dataset Disclosure) | `Glance` / `Act/Customize` | Editorial Web (`Family A` CTAs + non-button prose) | Primary public entry; `data-testid="cta-launch-demo"`, `cta-start-briefing`, `cta-open-builder` | **Keep & Align Copy** — update v1.5 references (`Ontology / R&D` -> `Factory Zones`, mention 4-zone sea-floor spectrum & Tier 0/1/2 Soft Unfold) |
| `BuilderPage` (`BuilderPage.tsx:69-584`: Compact header, 4 Persona Mission cards, 7-row Module Rack, Live WebGL2 Preview Stage, sticky 4-tab Output Dock) | `Act/Customize` | `Family A` toggles/tabs + `Family B` `.lb-summary-badge` | Fixed-geometry 1-screen Loadout Bay (`0px` vertical gap to live outputs, `<1500px` total height) | **Keep** (already passes ergonomic floor; ensure `.lb-summary-badge` stays visually flat Family-B vs clickable `.lb-persona-card`) |
| `FieldGuidePage` (`FieldGuidePage.tsx:31-344`: Hero, 4-Layer Progressive Disclosure cards, 8 Topic pills + 8 canonical Grammar cards, Outro) | `Glance` / `Act/Customize` | Editorial Web + `Family A` demo deep-links & copy buttons | Single-source-of-truth meta guide linked from cockpit `(i)` cards | **Keep & Update to v2.0** — update Layer 0–3 cards to document **3-Tier Soft Unfold** (Tier 0 Full-Bleed -> Tier 1 Floating Ribbon/Glance Card -> Tier 2 Full Cockpit), 4-Zone Factory Spectrum, Hover-to-Peak Cyan Beacon, Click-and-Drag Time Fader, and Glance-First `(i)` cards |
| `GuidePage` (`GuidePage.tsx:86-478`: 6 jump links, persistent localStorage Checklist, Multi-Agent Prompts + OTLP curl, Hotkeys Table, `?obs=1` Recipes, Self-Hosting, Rollback) | `Act/Customize` | Editorial Web (`Family A` inputs/copy) | Self-tap onboarding & cutover guide | **Keep & Align Copy** — update Hotkeys table (`3 Factory Zones`, Tier 1 click-to-glance / drag-to-scrub) |
| `HandbookPage` (`HandbookPage.tsx:103-695`: B&W Textbook 4 tabs: `Self-Grill`, `Cold Start & Arch SVG`, `Hotkeys`, `Safety & Rollback`) | `Glance` / `Act/Customize` | Print-grade Monochrome (`tb-*`) | Zero-chroma technical manual + raw `llms.txt` / `handbook.md` | **Keep & Align Copy** — update Drape 3 row (`3 Factory Zones` / 4-zone sea-floor labels) |
| `OtelSpecPage` (`OtelSpecPage.tsx:287-937`: B&W 4 tabs: `Conceptual Dual-Lane SVG`, `Wire Contract & Pin-to-Peak`, `Smoke Tests`, `Live In-Browser OTLP Validator`) | `Inspect` / `Act/Customize` | Print-grade Monochrome (`tb-*`) | Zero-chroma OTLP/HTTP JSON spec + client-side validator + secret-leak check | **Keep** (no changes needed; already exemplary) |
| `OntologySpecPage` (`OntologySpecPage.tsx:120-608`: B&W 4 tabs: `Glossary`, `Collapse → Unfold Stepper`, `Practice & 5 State Machines`, `Custom Rules`) | `Inspect` / `Act/Customize` | Print-grade Monochrome (`tb-*`) | Zero-chroma Applied Ontology teaching deck + Drape 3 deep-link | **Keep** (minor label alignment to `Factory Zones` / West-East meridian) |

---

## 3. Strict 3-Family Zero-Word Visual Affordance Contract (`cockpit.css`)

Every single visible UI element inside `.cockpit-shell` MUST belong to exactly **one** of these three visual families so a first-time or 3 AM operator knows **without reading a single instruction** what is clickable, what is read-only telemetry, and how to expand/collapse/close any surface.

### 3.1 CSS Custom Properties (Tokens)

Add to `.cockpit-shell` (Graphite Dark default), `.cockpit-shell[data-theme='light']`, and `.cockpit-shell[data-mode='3am']` in `frontend/src/styles/cockpit.css`:

```css
/* =========================================================================
   v2.0 THREE-FAMILY ZERO-WORD VISUAL AFFORDANCE TOKENS
   ========================================================================= */
.cockpit-shell,
.cockpit-shell[data-theme='graphite'] {
  /* Family A: Clickable Actions, Lenses & Menus (bordered, elevated, pointer) */
  --fam-a-bg: #111b2b;
  --fam-a-bg-hover: #18273e;
  --fam-a-bg-active: rgba(56, 163, 199, 0.20);
  --fam-a-border: #2a3e5c;
  --fam-a-border-hover: #4bb8dc;
  --fam-a-border-active: #38a3c7;
  --fam-a-ink: #c6d7ec;
  --fam-a-ink-hover: #f2f7ff;
  --fam-a-ink-active: #f2f7ff;
  --fam-a-shadow: 0 1px 2px rgba(0, 0, 0, 0.36), inset 0 1px 0 rgba(255, 255, 255, 0.04);
  --fam-a-shadow-hover: 0 3px 10px rgba(0, 0, 0, 0.44), 0 0 0 1px rgba(56, 163, 199, 0.22);
  --fam-a-radius: 5px;

  /* Family B: Read-Only Telemetry Readouts (flat, borderless, cursor: default + tooltip) */
  --fam-b-ink-label: #6d83a1;
  --fam-b-ink-val: #dbe8f8;
  --fam-b-tip-bg: rgba(7, 13, 24, 0.96);
  --fam-b-tip-border: rgba(56, 163, 199, 0.50);
  --fam-b-tip-ink: #e7effa;
  --fam-b-tip-shadow: 0 10px 26px rgba(0, 0, 0, 0.62);

  /* Family C: Uniform Spatial / Window Controls (top-right anchored: ↗ ↙ × S M L i) */
  --fam-c-bg: rgba(15, 24, 38, 0.72);
  --fam-c-bg-hover: rgba(28, 44, 68, 0.96);
  --fam-c-bg-active: rgba(56, 163, 199, 0.22);
  --fam-c-border: rgba(58, 82, 114, 0.68);
  --fam-c-border-hover: #38a3c7;
  --fam-c-ink: #9cb1cc;
  --fam-c-ink-hover: #f2f7ff;
  --fam-c-radius: 4px;
  --fam-c-size: 22px;
}

.cockpit-shell[data-theme='light'] {
  --fam-a-bg: #ffffff;
  --fam-a-bg-hover: #edf3fa;
  --fam-a-bg-active: rgba(30, 126, 163, 0.14);
  --fam-a-border: #b8c7dc;
  --fam-a-border-hover: #1e7ea3;
  --fam-a-border-active: #1e7ea3;
  --fam-a-ink: #27374d;
  --fam-a-ink-hover: #0e1724;
  --fam-a-ink-active: #0e1724;
  --fam-a-shadow: 0 1px 2px rgba(15, 23, 42, 0.08);
  --fam-a-shadow-hover: 0 3px 8px rgba(15, 23, 42, 0.12);

  --fam-b-ink-label: #647791;
  --fam-b-ink-val: #131c28;
  --fam-b-tip-bg: #0f172a;
  --fam-b-tip-border: #334155;
  --fam-b-tip-ink: #f8fafc;
  --fam-b-tip-shadow: 0 10px 24px rgba(15, 23, 42, 0.24);

  --fam-c-bg: rgba(241, 245, 250, 0.90);
  --fam-c-bg-hover: #e2ebf5;
  --fam-c-bg-active: rgba(30, 126, 163, 0.16);
  --fam-c-border: #c2d0e2;
  --fam-c-border-hover: #1e7ea3;
  --fam-c-ink: #475a73;
  --fam-c-ink-hover: #0e1724;
}

.cockpit-shell[data-mode='3am'] {
  --fam-a-bg: #17130f;
  --fam-a-bg-hover: #241e17;
  --fam-a-bg-active: rgba(181, 141, 82, 0.20);
  --fam-a-border: #3c3226;
  --fam-a-border-hover: #b58d52;
  --fam-a-border-active: #c78f42;
  --fam-a-ink: #b9aa92;
  --fam-a-ink-hover: #efe3cf;
  --fam-a-ink-active: #efe3cf;

  --fam-b-ink-label: #7a6d59;
  --fam-b-ink-val: #d6c9b4;
  --fam-b-tip-bg: rgba(14, 12, 9, 0.97);
  --fam-b-tip-border: rgba(199, 143, 66, 0.50);
  --fam-b-tip-ink: #e5d8c3;

  --fam-c-bg: rgba(26, 22, 17, 0.85);
  --fam-c-bg-hover: rgba(42, 35, 26, 0.96);
  --fam-c-bg-active: rgba(181, 141, 82, 0.22);
  --fam-c-border: rgba(74, 62, 47, 0.78);
  --fam-c-border-hover: #c78f42;
  --fam-c-ink: #9e907a;
  --fam-c-ink-hover: #efe3cf;
}
```

### 3.2 Canonical Class Contract & Behavioral Laws

| Family | Required CSS Classes | Visual Signature | Forbidden Anti-Patterns |
|---|---|---|---|
| **Family A — Clickable Actions, Lenses & Menus** | `.ui-fam-a`, `.ui-fam-a.is-active`, `.ui-fam-a.is-primary`, `.ui-fam-a.is-sacred`, `.ui-fam-a.is-warn`, `.ui-fam-a-menu`, `.ui-fam-a-dropdown`, `.ui-fam-a-menuitem` | `border: 1px solid var(--fam-a-border); background: var(--fam-a-bg); box-shadow: var(--fam-a-shadow); border-radius: var(--fam-a-radius); cursor: pointer;` Hover lifts (`translateY(-1px)` on dock/cards, crisp border+glow in 48px TopBar) with `--fam-a-border-hover`. Active state gets unmistakable tinted fill (`--fam-a-bg-active`) + solid semantic border. Sacred Red `.is-sacred` reserved strictly for active breach/fault/error triggers (`3 ALERTS`, active fault drills). | Never apply `.ui-fam-a` to non-clickable `<span>`/`<div>`. Zero dead buttons (delete instead of disabling forever except explicit Static Replay Quarantine explanation). |
| **Family B — Read-Only Telemetry Readouts** | `.ui-fam-b`, `.ui-fam-b-label`, `.ui-fam-b-val`, `.ui-fam-b-led`, `.ui-fam-b[data-tooltip]` (styled CSS/DOM tooltip via `::after` or portal popover) | `border: none; background: transparent; box-shadow: none; padding: 2px 4px; cursor: default;` Flat typographic label (`9px` uppercase muted) + crisp tabular value (`11px` bold mono). **Mandatory immediate hover tooltip** (`<=80ms` delay, `z-index: 95`) stating **(1) what is measured** and **(2) its canonical source**. | **NEVER** give Family B a box border, pill background, button shadow, `cursor: pointer`, or hover lift! (Eliminates v1.5's fake-button `OTEL 22 · 3 ERR` pill and `stage-meta` box.) |
| **Family C — Uniform Spatial, Sizing & Expand/Collapse Controls** | `.ui-fam-c-group`, `.ui-fam-c`, `.ui-fam-c-expand` (`↗`), `.ui-fam-c-collapse` (`↙`), `.ui-fam-c-close` (`×`), `.ui-fam-c-detent` (`S`/`M`/`L`), `.ui-fam-c-info` (`i`) | Always anchored **top-right** inside every floating card, ribbon, dock header, rail header, briefing card, and info popover (`margin-left: auto; display: inline-flex; gap: 3px;`). Uniform `min-width: 22px; height: 22px; padding: 0 6px; border: 1px solid var(--fam-c-border); border-radius: var(--fam-c-radius); background: var(--fam-c-bg); font-family: var(--font-mono); font-size: 10.5px; cursor: pointer;`. Identical hover (`--fam-c-border-hover`, `--fam-c-bg-hover`) everywhere. | Never mix `.ctrl-btn`, `.detent-btn`, `.hud-briefing-close`, and `.info-pop-close` with different shapes/colors for windowing controls. Every Tier 1 card MUST offer `↗` + `×`; every Tier 2 pane MUST offer `↙` + `×`. |

---

## 4. Exact v2.0 Layout, Choreography & Engine Contract

### 4.1 Single-Horizon `48px` TopBar (`TopBar.tsx`)

Strict `0px` horizontal overflow across `1280×720`, `1440×900`, and `1920×1080` with **zero** emergency font shrinking below `10.5px` and **zero** silent element hiding at `1440px`.

```text
┌──────────────────────────────────────────────────────────────────────────────────────────────────────────────────┐
│ ● HOLOTOPO  [Menu ▾]  │  [1 Weariness] [2 Build-Up] [3 Factory Zones] [4 Similarity] | [5 Links] [6 Trace]  │  HLTH 92%  OTEL 22  [3 ALERTS]  [3 AM]  [More ▾] │
└──────────────────────────────────────────────────────────────────────────────────────────────────────────────────┘
  LEFT (~175px)            CENTER (~560px · Family A Spatial Lenses)                                             RIGHT (~390px · Family B + Family A)
```

- **Left Zone:**
  - `.brand-block.ui-fam-b` (`data-tooltip="HoloTopo · Static 14-Day Replay (0 backend calls)"` or live posture): `.brand-dot` + `HOLOTOPO`.
  - **`Menu ▾`** (`button.ui-fam-a.ui-fam-a-menu`, `data-testid="topbar-menu-btn"`): opens dropdown (`data-testid="topbar-menu-dropdown"`, dismisses on outside click or `Escape`):
    - `Home` (`nav-home-btn`) · `Field Guide` (`nav-field-guide-btn`) · `À La Carte Builder` (`nav-builder-btn`) · `Setup Guide` (`nav-guide-btn`) · `B&W Textbook` (`nav-handbook-btn`) · `OTel Spec` (`nav-otel-btn`) · `Ontology Spec` (`nav-ontology-btn`).
- **Center Zone (`nav.acetate-bar`):**
  - Family-A Drapes: `1 Weariness` (`drape-btn-1`), `2 Build-Up` (`drape-btn-2`), **`3 Factory Zones`** (`drape-btn-3`), `4 Similarity` (`drape-btn-4`).
  - Divider `|`
  - Family-A Overlays: `5 Links` (`toggle-links-btn`), `6 Trace` (`toggle-trace-btn`).
- **Right Zone:**
  - **Family-B Flat Telemetry (borderless + immediate hover tooltip):**
    - `HLTH 92%` (`data-testid="health-pct"`, tooltip: `"Estate guardrail health (passing/total guardrails · Δ delta · Laps) · Source: Git & Guardrail Collector"`; shows `ctx ?` when offline).
    - `OTEL 22` (`data-testid="otel-pill"`, tooltip: `"Ingested OpenTelemetry spans in SQLite WAL ring buffer (3 ERROR · p95 latency) · Source: POST /v1/traces"`; shows `ctx ?` when offline; hidden if `modules['trace-theatre-otel'] === false`).
  - **Family-A Action Controls:**
    - **Alerts Pill (`data-testid="topbar-alerts-btn"`):**
      - When `alertCount > 0`: Family-A `.ui-fam-a.is-sacred` clickable pill showing **`{alertCount} ALERTS`** — click opens Tier 2 Radar Watchlist (sorted with faults/breaches on top).
      - When `alertCount === 0`: Family-B flat text `0 ALERTS` (emerald/muted, non-button, tooltip `"All guardrails passing, 0 active faults, 0 OTel errors"` — Sacred Red never fires on zero alerts!).
    - **`3 AM` (`data-testid="mode-toggle"`):** Family-A `.is-warn` when active (`3 AM · ON`).
    - **`More ▾` (`data-testid="topbar-more-btn"`):** opens dropdown (`data-testid="topbar-more-menu"`):
      - **Section: Topography Filter** (`filter-all` `All`, `filter-breached` `Breached`, `filter-ontology` `Production`, `filter-rnd` `R&D`). *(When `filterMode !== 'all'`, render a subtle active indicator dot on `More ▾` AND a small removable filter pill `Filter: <name> ×` at top-left so operator never forgets a filter is active!)*
      - **Section: View & Display:** `Theme: Graphite / Light` (`theme-toggle`), `0 Reset Camera` (`cam-reset-btn`), `Share View` (`share-view-btn`).
      - **Section: Guided & Layout:** `▶ 60s Briefing` (`start-briefing-btn`), `Full 3-Pane Cockpit` (`open-full-cockpit-btn` — toggles both Radar + Pulse open in one click).
      - **Section: Live Local Actions (`!isStaticDemo` only):** `Take Snapshot` (`take-snapshot-btn`), `Reset Sandbox` (`reset-sandbox-btn`, preserving 2-step confirmation).

---

### 4.2 3-Tier Soft Unfold State Machine & Layout Choreography

State remains cleanly orthogonal in `CockpitView.tsx`:

```ts
type TraceTier = 'ambient' | 'ribbon' | 'theatre';
type InspectTier = 'none' | 'glance' | 'microscope';
```

| Tier | Visible Surfaces | Open Map Area | Entry Triggers | Exit / Promotion Triggers |
|---|---|---|---|---|
| **Tier 0 (Full-Bleed Landscape)** | `48px` TopBar + `1440×852` 3D topography + 4-zone sea-floor markers + 3–4 multi-hop ambient ghost filaments + single bottom-center **Command Dock** (`● Live Trace · <origin> → <dest> [Recap]`, `⏪ Time Scrub · Day 14`, `Radar · 3!`, `(i)`) | **~95%** (`1440×852`, zero side/bottom grid splits) | Default `#/demo` mount; `×` on Tier 1/2 surfaces; `Esc` from Tier 1 | Click 3D arc or Command Dock `Live Trace [Recap]` → **Tier 1 Trace Ribbon**; Single-click 3D peak/pile → **Tier 1 Peak Glance Card**; Click `⏪ Time Scrub` → **Pulse Dock**; Click `Radar · 3!` or `3 ALERTS` → **Tier 2 Radar**; Key `6` / TopBar `6 Trace` → **Tier 2 Trace Theatre** |
| **Tier 1 (Soft Unfold — Floating Glass)** | **1A · Floating Trace Ribbon** (`trace-ribbon`, bottom-center `max-width: 780px`, `~64px` high): hop progress scrubber, `⏮ ⏸ ⏭`, speed chip, `curr/total`, **1-line plain-English why-it-hopped**, `(i)`, Family-C `↗` & `×`.<br>**1B · Floating Peak Glance Card** (`peak-glance-card`, floating right `width: 328px; top: 14px; right: 14px`): repo title, Factory Zone badge, Health/Wear bar, 4-stack physical counts (`Br/WT`, `Dirty`, `Unpushed`, `Milestones`), Fault/OTLP/Crew 1-line summary, `(i)`, Family-C `↗` & `×`. | **~85%** (zero `<canvas>` resize, zero grid reflow!) | **1A:** Click any 3D ambient/ghost arc or Command Dock `Live Trace [Recap]`.<br>**1B:** Single-click any 3D peak or plinth pile (glides camera smoothly). | **Promote → Tier 2:** Click Family-C **`↗`** (`trace-ribbon-expand` / `peak-glance-expand`), press Key `6`, or double-click peak.<br>**Close → Tier 0:** Click Family-C **`×`** or press `Esc`. |
| **Tier 2 (Full Analytical Workbench)** | Docked CSS Grid (`cockpit-grid.has-rail` 340px right rail + `instrument-column.has-pulse` bottom dock):<br>• **Trace Theatre:** `TracePlaylistRail` (right) + split Origin→Destination `TraceDeck` (bottom) + top-left `24h/7d/ALL` & `ALL/OTEL/GIT+MS/ERRORS` filters.<br>• **Radar / Microscope:** `MicroscopeRail` (right: Watchlist/Crew Radar OR full Plot Microscope with Guardrails, OTLP waterfall, Assessment, Tier-B Quarantine, Fault Drill, Verdicts).<br>• **Physical Time-Machine Pulse:** `ActivityRiver` (bottom: simplified `Time Pulse · Crew Flow · OTel · More ▾` header + drag-fader `PulseWaveform` + 14-day `TimelineScrubber`). | **~58–74%** (deliberately requested analytical panes) | Tier 1 **`↗`**; Key `6`; TopBar `6 Trace` or `3 ALERTS`; Command Dock `Radar · 3!` or `⏪ Time Scrub`; `?panels=all`; `?trace=1`; `More ▾ → Full 3-Pane Cockpit` | **Demote → Tier 1:** Family-C **`↙`** on `TracePlaylistRail` / `TraceDeck` (→ Trace Ribbon) or `MicroscopeRail` (→ Peak Glance Card).<br>**Close → Tier 0:** Family-C **`×`** on each pane or `Esc`. |

> **Mutual Exclusion & Calm Ergonomics Rule:**
> - Opening Tier 1 **Floating Trace Ribbon** dismisses Tier 1 **Peak Glance Card** (and vice versa) so two floating Tier 1 overlays never collide.
> - Command Dock auto-hides whenever Tier 1 **Trace Ribbon** or Tier 2 **Pulse/TraceDeck** occupies the bottom zone (preventing double bottom bars!).
> - `?obs=1` broadcast mode hides TopBar, Command Dock, Tier 1 floating cards, and Tier 2 rails identically to v1.5 (preserving clean 16:9 captures).

---

### 4.3 Glance-First `(i)` Cards (`InfoPopover.tsx` & `visualGrammarRegistry.ts`)

- **Dimensions:** `width: min(340px, calc(100vw - 24px))`; **zero vertical scrollbar** in default collapsed state!
- **Top-Right Family C:** Close button uses `.ui-fam-c.ui-fam-c-close` (`×`).
- **Default Collapsed Content (3 crisp lines, max ~2 physical lines each):**
  1. **What it encodes** — `topic.glanceWhat` (plain-English visual mapping)
  2. **Why it matters** — `topic.glanceWhy` (decision/signal unlocked)
  3. **Try this** — `topic.glanceTry` (one concrete action right now)
- **Single Collapsed Foldout (`<details className="info-pop-foldout" data-testid={`info-foldout-${topicId}`}>`):**
  - `<summary>` **`▸ Customize & Source Code`**
  - Expanded body contains: Base Configuration defaults, Copy Agent Prompt button (with next-step confirmation), GitHub source links (`backend/otel.py`, etc.), and `Full Field Guide →` deep-link button.
- **Data Contract Extension (`visualGrammarRegistry.ts`):** Add `glanceWhat: string`, `glanceWhy: string`, `glanceTry: string` to `GrammarTopic` across all 8 topics (`trace`, `elevation`, `geography`, `drapes`, `plinths`, `links`, `pulse`, `safety`).

---

### 4.4 Physical Time-Machine Pulse (`PulseWaveform.tsx`, `TimelineScrubber.tsx`, `ActivityRiver.tsx`)

1. **Click-and-Drag Time Fader (Days 01–14):**
   - On `.pulse-plot-area`: `onPointerDown` calls `e.currentTarget.setPointerCapture(e.pointerId)`, enters scrubbing state (`scrubbing = true`), and immediately invokes `onSelectDay(pt.dayIndex)` (in demo mode) or `onFocusRepo(pt.topRepoId)` (in live mode).
   - While `scrubbing === true`, `onPointerMove` continuously maps `clientX` to `dayIndex` and calls `onSelectDay(dayIndex)` whenever `dayIndex` changes — smoothly morphing all 16 3D peaks in real time as the user drags left/right!
   - Visible playhead fader handle (`[data-testid="pulse-fader-handle"]`, `cursor: ew-resize`, subtle cyan thumb perched on the active day hairline) signals draggability visually with zero words.
   - `onPointerUp` / `onPointerCancel` releases pointer capture cleanly.
2. **Hover-to-Peak 3D Cyan Beacon:**
   - Moving the pointer over any bin in `PulseWaveform` OR any Day `01..14` button in `TimelineScrubber` resolves that interval's focal repo (`day.focusRepoId` from `DemoTimelineDay` when present in static-demo mode, else active fault/breach peak or bucket `topRepoId` in live mode) and fires `onHoverRepo?.(repoId)`.
   - Leaving the waveform/scrubber fires `onHoverRepo?.(null)`.
   - `CockpitView` forwards `onHoverRepo` straight into `stageHandleRef.current?.setHoverBeaconRepoId(repoId)` (imperative zero-re-render path into the WebGL2/2D HUD loop at 60fps!).
3. **Top-Center Rewind Anchor Pill (`HoloStage.tsx`):**
   - Whenever `isStaticDemo && activeDemoDay && !isLatestDemoDay && !traceActive`:
   - Renders `[data-testid="timeshift-anchor"]` centered at `top: 10px`:
     `⏪ REWOUND · Day XX — <headline>` + Family-A primary button **`Return to Live Day 14 →`** (`[data-testid="return-latest-day-btn"]`).
4. **Simplified River Header (`ActivityRiver.tsx`):**
   - Left tabs: **`Time Pulse`** (`river-tab-river`), **`Crew Flow`** (`river-tab-flow`), **`OTel`** (`river-tab-otel`), **`More ▾`** (`river-tab-more` -> dropdown menu with `Snapshots` [`river-tab-snapshots`], `Ontology` [`river-tab-ontology`], `Laps` [`river-tab-laps`], and `Workstreams` [`river-tab-workstreams`]).
   - Right Family-C window group (`.ui-fam-c-group`): `(i)`, **`S`** (`detent-compact`), **`M`** (`detent-std`), **`L`** (`detent-tall`), **`×`** (`close-pulse-dock-btn`). In Tier 2 Trace Theatre, also include Family-C **`↙`** (`trace-deck-collapse-btn`) to collapse back to Tier 1 Floating Trace Ribbon.

---

### 4.5 WebGL2 Engine & 4-Zone Factory Spectrum Contract (`webgl-engine`)

#### A. Canonical 4-Zone Factory Classifier (`frontend/src/engine/terrainMath.ts` or `terrainShaders.ts`)

Export a single pure helper used identically by `HoloTerrainEngine`, `PeakGlanceCard`, `MicroscopeRail`, and `TopBar`:

```ts
// Compatible with backend/demo-data RepoTelemetry.factoryZone & DemoTimelineDay.focusRepoId (#2)
export type FactoryZoneId =
  | 'product_offering'
  | 'production_line'
  | 'rnd_lab'
  | 'creative_space';

export interface FactoryZoneMeta {
  id: FactoryZoneId;
  label: string;       // 'Product Offering' | 'Production Line' | 'R&D Lab' | 'Creative Space'
  shortLabel: string;  // 'PRODUCT' | 'PROD LINE' | 'R&D LAB' | 'CREATIVE'
  side: 'west' | 'east';
  accentHex: string;
}

const FACTORY_ZONE_META: Record<FactoryZoneId, FactoryZoneMeta> = {
  product_offering: { id: 'product_offering', label: 'Product Offering', shortLabel: 'PRODUCT', side: 'west', accentHex: '#34a87e' },
  production_line: { id: 'production_line', label: 'Production Line', shortLabel: 'PROD LINE', side: 'west', accentHex: '#38a3c7' },
  rnd_lab: { id: 'rnd_lab', label: 'R&D Lab', shortLabel: 'R&D LAB', side: 'east', accentHex: '#8168b8' },
  creative_space: { id: 'creative_space', label: 'Creative Space', shortLabel: 'CREATIVE', side: 'east', accentHex: '#a78bfa' },
};

export function getFactoryZone(
  repo: Pick<RepoTelemetry, 'x' | 'governanceSide'> & { factoryZone?: FactoryZoneId; factoryZoneLabel?: string }
): FactoryZoneMeta {
  if (repo.factoryZone && repo.factoryZone in FACTORY_ZONE_META) {
    return FACTORY_ZONE_META[repo.factoryZone];
  }
  if (repo.governanceSide === 'ontology') {
    return repo.x <= -3.0 ? FACTORY_ZONE_META.product_offering : FACTORY_ZONE_META.production_line;
  }
  return repo.x <= 3.0 ? FACTORY_ZONE_META.rnd_lab : FACTORY_ZONE_META.creative_space;
}
```

#### B. Sea-Floor 4-Zone Markers & Shader Sub-Dividers

- In `terrainShaders.ts` (`TERRAIN_FS`):
  - Keep primary glowing glass meridian at `X = 0.0`.
  - Add subtle secondary floor zone lines at `X = -3.0` and `X = +3.0` (~35% opacity of the main meridian) separating `Product Offering | Production Line` (West) and `R&D Lab | Creative Space` (East).
  - In `paletteOntology` (Drape 3 — `3 Factory Zones`), gently shift West hue from emerald-teal (`X < -3.0` Product Offering) to glacial cyan (`-3.0..0` Production Line), and East hue from twilight indigo (`0..+3.0` R&D Lab) to deeper amethyst-violet (`X > +3.0` Creative Space).
  - Wire `uPeakVis[i].w` (already declared in `TERRAIN_VS` as `activeEnergy`!) into a dedicated `vBeacon` varying so `TERRAIN_FS` applies a smooth pulsing cyan terrain rim (`vec3(0.22, 0.78, 0.96)`) whenever a peak's hover beacon is active!
- In `holoTerrainEngine.ts` (`renderHud2D` sea-floor markers):
  - Replace the 2 legacy labels (`◀ GOVERNED CORE (7)` / `EXPLORATORY R&D (9) ▶`) with crisp, grounded sea-floor horizon markers flanking the `X = 0` meridian along `z = 3.25`:
    - West band (`x = -2.25`): `PRODUCT OFFERING · PRODUCTION LINE ◀`
    - East band (`x = +2.25`): `▶ R&D LAB · CREATIVE SPACE`
  - Keep total vertical height `<= 18px` and position cleanly above the bottom Command Dock (`y <= H - 72px`) so zero overlap ever occurs at `1440×900` or `1280×720`.

#### C. Multi-Hop Ambient Fading Ghost Filaments (`holoTerrainEngine.ts`)

- In `renderTraceTheatreOverlay` when `!tt.active && tt.ambientActive`:
  - Collect up to **4 chronological cross-repo hops** ending at `idx`: `[idx, prevCross1, prevCross2, prevCross3]`.
  - Render trailing ghost filaments (`k = 3, 2, 1` back-to-front) with decaying opacity (`0.14`, `0.26`, `0.42`), slender stroke (`1.0px`, `1.25px`, `1.55px`), and clickable `trace-arc` hit targets (`traceHopIndex = hopIdx`).
  - Render active leading hop (`k = 0`) with full luminous ballistic comet + landing halo + arrival ripple.
  - **Declutter Rule:** Do NOT draw the floating text pill (`<origin> → <dest> TRACE ↗`) persistently in Tier 0 ambient mode — show hop details in the 2-line hover reticle when hovering any active or ghost arc, and in the bottom Command Dock (`● Live Trace · <origin> → <dest> [Recap]`). Keep the floating step pill ONLY in Tier 2 Trace Theatre (`tt.active === true`).

#### D. Exact `HoloTerrainEngine` & `HoloStageHandle` Method Signatures

```ts
// frontend/src/engine/holoTerrainEngine.ts
export interface TerrainSceneData {
  repos: RepoTelemetry[];
  lineageLinks: LineageLink[];
  similarityLinks: SimilarityLink[];
  topography: TopographySummary;
  drapeMode: DrapeMode;
  filterMode: TopographyFilter;
  showLinks: boolean;
  traceTheatre: TraceTheatreInput;
  selectedRepoId: string | null;
  hoverBeaconRepoId?: string | null; // Optional declarative sync (imperative method preferred for 60fps scrub)
  mode3am: boolean;
  theme: ThemeMode;
}

export class HoloTerrainEngine {
  public update(data: TerrainSceneData): void;
  public setHoverBeaconRepoId(repoId: string | null): void;
  public flyToRepo(repoId: string, closeUp?: boolean): void;
  public toggleCloseUp(repoId: string | null): void;
  public resetCamera(): void;
  public isWebGL2Active(): boolean;
  public getRenderedFrameCount(): number;
  public destroy(): void;
}

// frontend/src/components/cockpit/HoloStage.tsx
export interface HoloStageHandle {
  flyToRepo: (repoId: string, closeUp?: boolean) => void;
  toggleCloseUp: (repoId: string | null) => void;
  resetCamera: () => void;
  setHoverBeaconRepoId: (repoId: string | null) => void;
}
```

- **Hover Beacon Visual Spec (`renderHoverBeaconOverlay` inside `renderHud2D`):**
  - Smoothly damp `beaconEnergy` (`0 -> 1` in ~120ms, `1 -> 0` in ~180ms) on `PeakAnimState` so sweeping across the Pulse waveform feels fluid, not flickery.
  - Draw a vertical cyan beam from `(p.x, surfY + 0.12, p.z)` to `(p.x, surfY + 1.65, p.z)` with linear gradient (`rgba(103, 232, 249, 0.72)` base → `rgba(56, 189, 248, 0.0)` top), an expanding elliptical cyan base halo (`rx = 34, ry = 17`), and feed `beaconEnergy` into `uPeakVis[i].w` for synchronized GPU terrain illumination.

---

## 5. Exact `data-testid` Contract Matrix (For `cockpit-ux` & `qa-verifier`)

### 5.1 Preserved `data-testid` Attributes (Keep Exact Names)

| `data-testid` | v2.0 Home & Behavior |
|---|---|
| `cockpit-shell`, `obs-broadcast-shell` | Root cockpit wrapper (`CockpitView.tsx`) |
| `top-strip` | Single-Horizon `48px` TopBar (`TopBar.tsx`) |
| `drape-btn-1`, `drape-btn-2`, `drape-btn-3`, `drape-btn-4` | TopBar Center lenses (`drape-btn-3` text now `3 Factory Zones`) |
| `toggle-links-btn`, `toggle-trace-btn` | TopBar Center overlays (`5 Links`, `6 Trace`) |
| `health-pct`, `otel-pill` | TopBar Right Family-B flat readouts (with `data-tooltip`) |
| `mode-toggle` | TopBar Right `3 AM` lock toggle |
| `holo-stage`, `holo-canvas`, `holo-hud-canvas`, `hud-reticle` | 3D Stage & canvases (`HoloStage.tsx`) |
| `timeshift-anchor`, `return-latest-day-btn` | Top-center Rewind Anchor pill (Days 01–13) |
| `floating-stage-dock`, `ambient-trace-unpack-btn`, `float-open-pulse-btn`, `float-open-radar-btn` | Tier 0 Bottom-Center Command Dock |
| `activity-river`, `pulse-waveform`, `river-timeline-svg`, `pulse-fault-spike`, `timeline-scrubber`, `timeline-prev-btn`, `timeline-play-btn`, `timeline-next-btn`, `timeline-day-1`..`14`, `timeline-date-label`, `timeline-headline` | Physical Time-Machine Pulse dock |
| `river-tab-river`, `river-tab-flow`, `river-tab-otel`, `river-tab-snapshots`, `river-tab-ontology`, `river-tab-laps`, `river-tab-workstreams` | River tabs (`snapshots`/`ontology`/`laps`/`workstreams` inside `river-tab-more` menu) |
| `detent-compact`, `detent-std`, `detent-tall`, `close-pulse-dock-btn` | River Family-C right controls (visual labels `S`, `M`, `L`, `×`) |
| `microscope-rail`, `back-to-radar-btn`, `close-rail-btn`, `repo-card-<id>`, `quarantine-workbench`, `verdict-form`, `lock-3am-notice` | Tier 2 Right Rail (`MicroscopeRail.tsx`) |
| `trace-deck`, `trace-playlist`, `trace-transport`, `trace-explainer-strip`, `trace-prev-btn`, `trace-play-pause-btn`, `trace-next-btn`, `trace-speed-btn`, `trace-counter`, `trace-hop-row`, `trace-inspect-btn`, `trace-exit-btn`, `trace-win-24h/7d/all`, `trace-src-all/otel/git_ms/errors` | Tier 2 Trace Theatre |
| `guided-briefing-overlay`, `briefing-step-title`, `briefing-dot-1`..`7`, `briefing-prev-btn`, `briefing-next-btn`, `briefing-finish-btn`, `briefing-close-btn` | 7-beat Guided Briefing |
| `info-btn-<topicId>`, `info-panel-<topicId>`, `info-copy-<topicId>` | Glance-First `(i)` triggers & panels |
| `share-url-banner`, `offline-banner`, `demo-lock-banner`, `action-receipt` | Conditional Status Strip banners |

### 5.2 Relocated `data-testid` Attributes (Inside TopBar Dropdowns — Update E2E Click Paths!)

| `data-testid` | v1.5 Location | v2.0 Location (Open Parent Dropdown First) |
|---|---|---|
| `nav-home-btn`, `nav-builder-btn`, `nav-guide-btn`, `nav-field-guide-btn` | TopBar Left inline | Inside **`topbar-menu-btn`** (`Menu ▾`) → `topbar-menu-dropdown` |
| `filter-all`, `filter-breached`, `filter-ontology`, `filter-rnd` | Floating `stage-overlay-tl` | Inside **`topbar-more-btn`** (`More ▾`) → `topbar-more-menu` |
| `theme-toggle`, `cam-reset-btn`, `share-view-btn`, `start-briefing-btn`, `take-snapshot-btn`, `reset-sandbox-btn` | TopBar Right / `stage-overlay-tr` | Inside **`topbar-more-btn`** (`More ▾`) → `topbar-more-menu` |

### 5.3 New v2.0 `data-testid` Attributes

| `data-testid` | Component & Role |
|---|---|
| `topbar-menu-btn`, `topbar-menu-dropdown` | Consolidated Left `Menu ▾` trigger & 7-link dropdown (`nav-handbook-btn`, `nav-otel-btn`, `nav-ontology-btn` added alongside the 4 existing nav ids) |
| `topbar-alerts-btn` | TopBar Right conditional Sacred Red `3 ALERTS` action pill (or `topbar-alerts-nominal` when `0`) |
| `topbar-more-btn`, `topbar-more-menu`, `open-full-cockpit-btn` | TopBar Right `More ▾` trigger, dropdown menu, and `Full 3-Pane Cockpit` item |
| `active-filter-chip` | Removable chip shown top-left ONLY when `filterMode !== 'all'` |
| `trace-ribbon`, `trace-ribbon-prev`, `trace-ribbon-play-pause`, `trace-ribbon-next`, `trace-ribbon-why`, `trace-ribbon-expand`, `trace-ribbon-close` | Tier 1 **Floating Trace Ribbon** (soft unfold) |
| `peak-glance-card`, `peak-glance-zone`, `peak-glance-expand`, `peak-glance-close` | Tier 1 **Floating Peak Glance Card** (soft unfold) |
| `trace-collapse-btn`, `rail-collapse-btn` | Tier 2 Family-C `↙` buttons demoting back to Tier 1 Ribbon / Peak Glance Card |
| `river-tab-more`, `river-more-menu` | Simplified River Header `More ▾` trigger & dropdown (`Snapshots`, `Ontology`, `Laps`, `Workstreams`) |
| `pulse-fader-handle` | Draggable vertical time-fader handle inside `PulseWaveform` |
| `info-foldout-<topicId>` | Collapsed `<details>` (`▸ Customize & Source Code`) inside Glance-First `InfoPopover` |

### 5.4 Removed / Deleted Duplicate `data-testid` Attributes

- `toggle-pulse-btn` *(deleted from TopBar — use `float-open-pulse-btn` in Command Dock)*
- `toggle-rail-btn` *(deleted from TopBar — use `float-open-radar-btn` in Command Dock or `topbar-alerts-btn` in TopBar)*
- `progress-feed-pill` *(deleted from TopBar — Crew Flow lives in `river-tab-flow` & Radar `Crew` tab)*
- `stage-meta`, `stage-legend`, `drill-breadcrumb` *(deleted from Frame 0 canvas chrome)*

---

## 6. Wave 2 & Wave 3 Execution Handoff Checklists

- **`webgl-engine` owns:** `frontend/src/engine/terrainMath.ts` (`getFactoryZone`), `frontend/src/engine/terrainShaders.ts` (4-zone Drape 3 tones, `x = ±3.0` subtle zone dividers, `vBeacon` glow via `uPeakVis[i].w`), `frontend/src/engine/holoTerrainEngine.ts` (4-zone sea-floor horizon markers, 3–4 multi-hop ambient fading ghost filaments without persistent ambient pill occlusion, `setHoverBeaconRepoId(repoId | null)` 3D cyan column + halo).
- **`cockpit-ux` owns:** `cockpit.css` (3-Family CSS tokens + `.ui-fam-a/b/c` classes), `TopBar.tsx` (Single-Horizon 48px bar + `Menu ▾` + `More ▾` + flat Family-B tooltips + conditional Sacred Red `3 ALERTS`), `CockpitView.tsx` (orthogonal Tier 0/1/2 state + hover-beacon forwarding), `HoloStage.tsx` (decluttered Frame 0, top-center Rewind Anchor, `HoloStageHandle.setHoverBeaconRepoId`), new `TraceRibbon.tsx` & `PeakGlanceCard.tsx` (Tier 1 soft unfold), `InfoPopover.tsx` (Glance-First `340px` 3-line card + collapsed `<details>`), `PulseWaveform.tsx` & `TimelineScrubber.tsx` (click-and-drag time fader + `onHoverRepo`), `ActivityRiver.tsx` (simplified `Time Pulse · Crew Flow · OTel · More ▾` + Family-C `S/M/L/×`), `TracePlaylistRail.tsx` & `MicroscopeRail.tsx` & `GuidedBriefingOverlay.tsx` (uniform Family-C `↗/↙/×`).
- **`site-docs` owns:** `visualGrammarRegistry.ts` (add concise `glanceWhat`, `glanceWhy`, `glanceTry` + update `Factory Zones` / Tier 0–2 copy), `FieldGuidePage.tsx`, `LandingPage.tsx`, `GuidePage.tsx`, `HandbookPage.tsx`, `SiteFooter.tsx` (add missing Field Guide links), and mirrored `frontend/public/*.md` specs (`field-guide.md`, `visual-grammar.md`, `handbook.md`).
- **`qa-verifier` owns:** Update `tests/e2e/cockpit-and-static-demo.test.mjs` and `tests/e2e/builder-and-guide.test.mjs` for v2.0 Tier 0 → Tier 1 → Tier 2 choreography, `More ▾` menu paths, `<= 15` Frame-0 button budget, `0px` TopBar overflow at `1440×900`, Family-B borderless check (`OTEL`), Glance-First `(i)` zero-scrollbar check, click-and-drag Pulse fader + Rewind Anchor check, full `npm run verify`, and `python3 scripts/audit_zero_leak.py` gate.
