# HoloTopo Verification Receipts (v1.0.0)

Unfiltered end-to-end verification ledger for HoloTopo, separated by **Form**, **Setup**, and **Substance** checks. Every count below is unfiltered (`0` skipped, `0` suppressed).

## Summary Matrix

| Category | Suite / Gate | Command | Result (Pass / Total) | Notes |
|---|---|---|---|---|
| **Form** | TypeScript + Vite Production Bundle | `npm run build` | **PASS** (`0` TS errors, `53` modules) | `frontend/dist/` rebuilt after live media capture (`index.html`, JS/CSS, 14-day dataset, media, OG card) |
| **Form** | Zero-Leak & Media Metadata Audit | `python3 scripts/audit_zero_leak.py` (+ local denylist gate) | **PASS** (`0` leaks / `0` findings) | Scans all tracked text files, built `frontend/dist/`, `frontend/public/demo-data/`, all `.webm`/`.gif`/`.png` media metadata, and sibling workspace names |
| **Setup** | Backend & CLI Environment Bootstrap | `npm run test:backend` + `npm run test:cli` | **23 / 23 PASS** (`16/16` backend, `7/7` CLI) | Zero external pip packages (Python 3 stdlib only); `GIT_OPTIONAL_LOCKS=0` enforced across git probes |
| **Setup** | Live Playwright Media Capture Pipeline | `node scripts/capture_media.mjs` | **19 / 19 assets PASS** | Dynamic Chromium + ffmpeg discovery (zero hardcoded user paths); all 7 feature `.webm` loops `< 350 KB`, hero `.gif` `3.63 MB <= 4.00 MB`, `-map_metadata -1` + PNG text chunk stripping |
| **Substance** | Backend Safety, OTLP & Quarantine E2E | `tests/e2e/backend-and-safety.test.mjs` | **8 / 8 PASS** | Live `python3 holotopo.py` on ephemeral port, `<meta name="holotopo-runtime" content="live" />`, OTLP `POST /v1/traces`, `3 AM` HTTP `423`, `/guide-offline`, Tier-A HTTP `403`, Tier-B clone + Tier-C diff export + discard |
| **Substance** | Dual-Mode 3D Cockpit & Time Scrubber E2E | `tests/e2e/cockpit-and-static-demo.test.mjs` | **6 / 6 PASS** | Both Static Preview (`vite preview`, zero `/api/*` calls) and Live Local Mode (`python3 holotopo.py`); WebGL2 non-blank canvas, hotkeys `1`–`6`/`F`/`0`/`Esc`, 14-day Time Scrubber step + play delta, `3 AM` static banner, `?obs=1` 16:9 overlay, `?simulateOffline=1` (`OFFLINE` + `ctx ?`) |
| **Substance** | Public Site, À La Carte Builder & Offline Guide E2E | `tests/e2e/builder-and-guide.test.mjs` | **4 / 4 PASS** | Landing (`/`), Builder (`#/builder` 7 modules, presets, checkboxes, manifest JSON, One Big vs Step-by-Step toggle, CLI, Copy feedback, live posters/videos), Guide (`#/guide` localStorage persistence), and standalone `docs/GUIDE.html` over `file://` (`0` external requests) |

**Combined Automated Test Total:** **41 / 41 PASS** (`16/16` backend unittest + `7/7` CLI builder unittest + `18/18` Playwright E2E; `0` failed, `0` skipped).

---

## 1. Form Checks (Build Hygiene, Bundle Parity & Zero-Leak Gate)

- **TypeScript + Vite Production Build (`npm run build`):**
  - `tsc --noEmit`: `0` errors
  - `vite build`: `53` modules transformed into `frontend/dist/` (`index.html`, CSS/JS bundle, `./demo-data/` 14-day replay snapshots, `./media/` videos + posters, and `./social-preview-1200x630.png`)
- **Zero-Leak Publish Gate (`scripts/audit_zero_leak.py`):**
  - Result: **PASS (`0` leaks)** across all repository text files, compiled `frontend/dist/`, `frontend/public/demo-data/`, all `37` `.webm`/`.gif`/`.png` media assets, sibling workspace directory checks, and external private denylist check.
  - Media metadata verification: all `.webm` streams encoded with `-map_metadata -1 -fflags +bitexact`; all `.png` files stripped of `tEXt`/`zTXt`/`iTXt`/`tIME`/`eXIf` chunks; animated hero `.gif` assembled with global median-cut palette + inter-frame transparency delta encoding (`0` comment tags).

---

## 2. Setup Checks (Zero-Pip Runtime, CLI Configurator & Media Capture)

### Backend Unit & Integration Suite (`npm run test:backend`) — `16 / 16 PASS`
1. `test_01_deterministic_16_repo_northwind_mesh_seeding_and_trace_ingest_unittest` — PASS
2. `test_02_collector_spatial_topography_guardrails_ontology_and_modules` — PASS
3. `test_03_tfidf_similarity_and_replay_forge_copy_fork` — PASS
4. `test_04_live_snapshot_and_delta_calculation` — PASS
5. `test_05_lap_1_hygiene_and_branch_cap` — PASS
6. `test_06_lap_2_fault_inject_refuse_and_fenced_resolve` — PASS
7. `test_07_lap_3_immutable_verdict_and_supersession` — PASS
8. `test_08_all_selfcap_fixes_reach_100_pct_health` — PASS
9. `test_09_3am_lock_http_423_negative_control_including_quarantine` — PASS
10. `test_10_path_traversal_jail_negative_control` — PASS
11. `test_11_external_workspace_tier_a_403_and_tier_b_c_quarantine_e2e` — PASS
12. `test_12_otlp_http_traces_ingest_parent_child_errors_and_sources` — PASS
13. `test_13_progress_feed_disabled_live_mock_and_honest_offline` — PASS
14. `test_14_static_serving_live_meta_injection_spa_routes_and_guide_offline` — PASS
15. `test_15_setup_wizard_launch_prepare_and_holotopo_cli` — PASS
16. `test_16_env_var_overrides_and_sandbox_reset` — PASS

### À La Carte Builder CLI Suite (`npm run test:cli`) — `7 / 7 PASS`
1. `test_01_list_modules_text_and_json` — PASS
2. `test_02_all_presets_and_manifest_validity` — PASS
3. `test_03_custom_subset_always_includes_core_topography` — PASS
4. `test_04_disabling_otel_sets_otel_enabled_false` — PASS
5. `test_05_all_agents_and_output_formats` — PASS
6. `test_06_cli_formats_json_and_error_handling` — PASS
7. `test_07_interactive_mode_smoke` — PASS

### Live Captured Media Budget Receipts (`scripts/capture_media.mjs`)

All assets below were captured from the live built `frontend/dist/` running over the scrubbed 14-day Northwind Mesh replay dataset in headless Chromium (WebGL2), with zero synthetic mockups:

| Asset | Format / Resolution | Size | Budget |
|---|---|---|---|
| `frontend/public/media/feat-01-core-topography.webm` (+ `.png`) | VP9 `800x450` (`4.8s`) | `176.0 KB` (`368.1 KB` poster) | `< 350 KB` PASS |
| `frontend/public/media/feat-02-similarity-links.webm` (+ `.png`) | VP9 `800x450` (`4.5s`) | `268.0 KB` (`444.1 KB` poster) | `< 350 KB` PASS |
| `frontend/public/media/feat-03-trace-theatre.webm` (+ `.png`) | VP9 `800x450` (`4.8s`) | `227.3 KB` (`401.9 KB` poster) | `< 350 KB` PASS |
| `frontend/public/media/feat-04-safety-quarantine.webm` (+ `.png`) | VP9 `800x450` (`4.5s`) | `104.1 KB` (`438.7 KB` poster) | `< 350 KB` PASS |
| `frontend/public/media/feat-05-crew-flow.webm` (+ `.png`) | VP9 `800x450` (`4.5s`) | `136.1 KB` (`365.1 KB` poster) | `< 350 KB` PASS |
| `frontend/public/media/feat-06-broadcast-obs.webm` (+ `.png`) | VP9 `800x450` (`4.8s`) | `208.4 KB` (`437.0 KB` poster) | `< 350 KB` PASS |
| `frontend/public/media/feat-07-self-tap-guide.webm` (+ `.png`) | VP9 `800x450` (`4.8s`) | `123.3 KB` (`121.6 KB` poster) | `< 350 KB` PASS |
| `frontend/public/media/holotopo-hero.webm` (+ `.png`) | VP9 `960x540` (`10.8s`) | `743.9 KB` (`410.1 KB` poster) | Web hero PASS |
| `docs/media/holotopo-hero.gif` (+ `.png`) | Optimized global-palette GIF `800x450` @ `10fps` | `3.63 MB` (`410.1 KB` poster) | `<= 4.00 MB` PASS |
| `docs/media/social-preview-1200x630.png` & `frontend/public/social-preview-1200x630.png` | Lossless PNG `1200x630` (live WebGL2 backdrop) | `428.2 KB` | OG card PASS |

---

## 3. Substance Checks (Real Browser + Live Server Behavioral E2E — `18 / 18 PASS`)

### `tests/e2e/backend-and-safety.test.mjs` — `8 / 8 PASS`
- `GET /api/health` returns `200` with all 7 module flags (`core-topography: true`)
- `GET /api/state` returns 16 canonical Northwind Mesh repos with clean schema (zero legacy bridge properties)
- `GET /` dynamically injects `<meta name="holotopo-runtime" content="live" />` (replacing `static`)
- `POST /v1/traces` ingests native OTLP/HTTP JSON cross-repo spans and exposes them via `/api/otel/traces` and `/api/state`
- `3 AM` lock enforces `HTTP 423 Locked` on mutating endpoints (`POST /api/snapshots`, `POST /api/verdicts`) and unlocks cleanly on return to `observe`
- `GET /guide-offline` serves self-contained offline HTML guide with zero external script tags
- Tier-A external workspace rejects direct mutation (`POST /api/actions/selfcap-fix`) with `HTTP 403` and leaves external repo `HEAD` and working tree untouched
- Tier-B Quarantine clone + isolated fix (`POST /api/quarantine/fix`) + Tier-C unified diff export (`GET /api/quarantine/diff`) + clean discard (`POST /api/quarantine/discard`) leaves source external repo 100% untouched

### `tests/e2e/cockpit-and-static-demo.test.mjs` — `6 / 6 PASS`
- Static Preview Mode (`#/demo` via `vite preview`, zero backend): `0` `/api/*` requests, `0` console/page/HTTP errors, WebGL2 non-blank pixel verification, hotkeys `1`–`4` (with real canvas pixel delta), `5`, `6` (Trace Theatre), `F`, `0`, `Esc`
- Static Preview 14-day Time Scrubber: defaults to Day 14, stepping across days updates headline + WebGL2 terrain pixels, Play auto-advances and Pause halts cleanly
- Static Preview `3 AM` lock: displays honest read-only replay / `HTTP 423` preview banner with `0` backend calls
- Static Preview `?obs=1&trace=1&speed=2` (`1280x720`): hides topbar & scrubber chrome, fills 16:9 stage with live WebGL2 frames, `0` overflow, `0` `/api/*` calls
- Static Preview `?simulateOffline=1`: displays explicit `OFFLINE` banner and `ctx ?` degraded placeholder (zero proxy substitution) with `0` errors
- Live Local Mode (`python3 holotopo.py`): verifies injected `<meta name="holotopo-runtime" content="live" />`, `/api/state` hydration, non-blank WebGL2 stage, hotkeys `1`–`6`/`F`/`0`/`Esc`, and live `3 AM` toggle

### `tests/e2e/builder-and-guide.test.mjs` — `4 / 4 PASS`
- Landing (`/`): hero showcase video & poster (`naturalWidth > 0`), primary CTAs, `< 60 s` quickstart, Copy next-step feedback, `0` errors, `0` `/api/*` calls
- Builder (`#/builder`): all 7 module cards + micro-video previews & posters (`naturalWidth > 0`), required `core-topography` checkbox, presets & checkbox toggling dynamically update Requirements, valid `holotopo.manifest.json`, One Big Prompt <-> Step-by-Step Prompts toggle, CLI command, and Copy next-step feedback
- Guide (`#/guide`): renders hotkeys & `?obs=1` broadcast recipes, checklist persists across reload in `localStorage`, Copy feedback works, `0` errors
- Standalone `docs/GUIDE.html` over `file://`: loads with `0` external HTTP/HTTPS requests, `0` console/page errors, interactive checklist and Copy buttons work offline


---

## 4. Live Publish & GitHub Pages Verification (`9 / 9 PASS`)

- **Repository:** `https://github.com/steppe-integrations/holotopo` (`PUBLIC`, Discussions enabled, 8 topics, homepage set)
- **GitHub Actions (Release Commit `246d4ee`):**
  - `CI` (Run `52728435899`): **PASS** (`python-tests` + `frontend-build`)
  - `Deploy GitHub Pages` (Run `52728435903`): **PASS** (`build` 12s, `deploy` 9s)
- **HTTP Probe (`curl -fsSI`):**
  - `https://steppe-integrations.github.io/holotopo/` -> `HTTP/2 200` (`text/html`)
  - `https://steppe-integrations.github.io/holotopo/social-preview-1200x630.png` -> `HTTP/2 200` (`image/png`, `438,527` bytes)
- **Live Headless Playwright End-to-End Verification (`https://steppe-integrations.github.io/holotopo/`):** **9 / 9 PASS**
  1. Live Landing load & hero media (`imgs=1`, `brokenImgs=0`, `holotopo-hero.webm` `readyState=4`, `error=null`) — **PASS**
  2. Live 3D Demo WebGL2 render (`nonDarkRatio=0.300`, `uniqueColorBuckets=308`, `redAccents=215`) — **PASS**
  3. Drapes `1`–`4` + `5 Links` + `6 Trace Theatre` live transitions — **PASS**
  4. 14-Day Timeline Scrubber live transitions (`Day 14 -> Day 06 -> Day 01`) — **PASS**
  5. À La Carte Builder all 7 module posters & videos loaded (`imgs=7`, `broken=0`, `videos=7`) — **PASS**
  6. Builder presets, checkbox toggle, One Big <-> Step-by-Step prompt mode switch & Copy post-copy feedback — **PASS**
  7. Interactive Guide loaded (`7` persisted checklist items) — **PASS**
  8. Live Pages `?obs=1&trace=1&speed=2` overlay (`obsShellVisible=true`, `topbarVisible=false`) — **PASS**
  9. Network & Console Hygiene across full live session (`consoleErrors=0`, `pageErrors=0`, `failedRequests=0`, `badResponses=0`) — **PASS**


---

## 5. HoloTopo v1.1 — Print-Grade B&W Textbook, Symbiotic `/otel` & `/ontology`, and Agent Self-Grill (`42 / 42` Automated + Live Pages)

- **Machine-Readable Plain-Text Endpoints (Zero JS Required):** `llms.txt`, `agent-grill.md` (Mode A `Recon + Auto-Tap` + Mode B `Prompt Coach`), `otel.md`, `ontology.md` (W3C PROV-O · DDD · OTel GenAI SemConv), `handbook.md`
- **Print-Grade Zero-Chroma Web Views:** `#/handbook`, `#/otel` (native dual-lane SVG + deep link to Key 6 Trace Theatre), `#/ontology` (1-page reference glossary + 4-step Collapse → Unfold stepper + deep link to Drape 3), and Landing Self-Grill Hub
- **Automated Verification (`0` failed, `0` skipped):**
  - `npm run build`: **PASS** (`0` TS errors, `57` modules)
  - `npm run test:backend`: **16 / 16 PASS**
  - `npm run test:cli`: **7 / 7 PASS**
  - `npm run test:e2e`: **19 / 19 PASS** (including new B&W `/handbook`, `/otel`, `/ontology`, stepper, deep-links, and raw `llms.txt` / `.md` E2E test)
  - `scripts/audit_zero_leak.py`: **PASS (`0` leaks)** across `135` text files, `37` media files, git history, `229` sibling workspace dirs, and external private denylist


---

## 6. HoloTopo v1.4 — Full-Bleed Topography Framing, Bottom Pulse Line Graph & Visual Radar Default (`42 / 42` Automated + Media Refresh)

- **3D Topography & Stage Ergonomics (`1107x695` canvas at `1440x900`, `+28%` viewport area, `0px` topbar overflow):**
  - Tighter, lower dramatic camera framing (`dist: 9.45`, `pitch: 0.56`, `FOV: 40°`), higher-resolution mesh (`112×78`), broad elevation-coupled Gaussian shoulders (`sigma` `0.66–0.88`), soft-knee ridge sculpting, directional valley color wash, outer parcel perimeter frames, and translucent stepped glass plinths.
- **Bottom Pulse Waveform Line Graph (`PulseWaveform.tsx` + fused 26px 14-day scrubber):**
  - Fritsch-Carlson monotone cubic Hermite spline (`Churn`/`Commits` emerald + `OTel` dashed cyan), clickable emerald milestone diamonds, tall Sacred Red (`#e5484d`) vertical fault/breach needles, diagonal-hatched future horizon gutter, and live hover-to-scrub readout.
- **De-cluttered Chrome & Visual Radar Default:**
  - Right rail (`332px`) defaults to visual `FLOW & ANOMALY RADAR` with horizontal `WEAR` gradient meters and `Watchlist`/`Crew` sub-tabs; idle status strip eliminated and `▶ 60s Briefing` anchored cleanly in the top-right stage corner.
- **Unfiltered Verification (`0` failed, `0` skipped):**
  - `npm run build` (`tsc --noEmit && vite build`): **PASS** (`0` TS errors, `60` modules)
  - `npm run test:backend`: **16 / 16 PASS**
  - `npm run test:cli`: **7 / 7 PASS**
  - `npm run test:e2e`: **19 / 19 PASS** (including Pulse waveform, Sacred Red fault spikes, `>=980x620` canvas sizing, and default Radar assertions)
  - `scripts/capture_media.mjs`: **PASS** — refreshed `docs/media/holotopo-hero.gif`, `docs/media/social-preview-1200x630.png`, and all 7 `frontend/public/media/feat-*.webm`/`.png` clips with v1.4 visuals
  - `scripts/audit_zero_leak.py`: **PASS (`0` leaks)** across `144` text files, `37` media files (`ffmpeg`), git history, `229` sibling workspace dirs, and external private denylist


---

## 7. HoloTopo v1.5 — Full-Bleed Progressive Disclosure, Clickable Live Trace Comets, Informed Time Scrubbing & Field Guide (`42 / 42` Automated + Zero Leaks)

- **Progressive Disclosure Default (`1440x851` full-bleed map, `0px` topbar overflow):**
  - Default entry hides side rail and bottom dock so the full-bleed 3D topography and live flowing ambient trace comets command the viewport, anchored by a prominent `48px` TopBar (`Pulse 14d`, `Radar`, `(i)` decoders) and floating bottom progressive-disclosure action dock (`LIVE TRACE -> Unpack recap`, `Time & Pulse`, `Radar`, `What am I seeing?`).
- **Clickable 3D Trace Comets + Contextual Chronology Explainer:**
  - Hovering or clicking any glowing mid-air ballistic comet/arc (or the floating Live Trace pill) unfolds the chronological Trace Playlist Rail + inline **"Why it hopped"** explainer strip + Origin -> Destination Trace Deck + `(i)` InfoPopover with base configs, copyable AI customization prompts, and direct GitHub source links.
- **Informed Agency on Bottom Time-Scrub Pulse:**
  - Hovering any wave point or day button (`01..14`) highlights a synchronized vertical preview band on the Pulse curve and previews the exact dirty/breach delta (`click to morph 3D map`); clicking rewinds the 3D terrain and displays a top-center `REWOUND` anchor pill with a 1-click `Return to Day 14 ->` button.
- **Meta User Guide Overview (`#/field-guide` + `field-guide.md`):**
  - Synthesized from canonical `visualGrammarRegistry.ts` (single source of truth shared by all cockpit `(i)` popovers), framing the human-perception design philosophy, two core operator jobs (*Quick Recap* vs. *"Where was I again?"*), all 8 base configuration blocks, direct GitHub source links, and copyable agent customization prompts.
- **Unfiltered Verification (`0` failed, `0` skipped):**
  - `npm run build` (`tsc --noEmit && vite build`): **PASS** (`0` TS errors, `63` modules)
  - `npm run test:backend`: **16 / 16 PASS**
  - `npm run test:cli`: **7 / 7 PASS**
  - `npm run test:e2e`: **19 / 19 PASS** (including full-bleed `>=1360x780` default, live trace unpack, `(i)` InfoPopover GitHub links & non-cascading Escape, Time-Shift Anchor, `#/field-guide`, and raw `field-guide.md`)
  - `scripts/audit_zero_leak.py`: **PASS (`0` leaks)** across `149` text files, `37` media files (`ffmpeg`), git history, `229` sibling workspace dirs, and external private denylist


---

## 8. HoloTopo v2.0 — Deep UI Dissection, 3-Family Zero-Word Affordances, 3-Tier Soft Unfold, Physical Time-Machine Pulse & Acme Software Factory (`44 / 44` Automated + Media Refresh + Zero Leaks)

- **UI Dissection & Chrome Reduction (`docs/UI-DISSECTION-V2.md`):**
  - Frame-0 clickable `<button>` count on `#/demo` (`1440×900`, Day 14): **28 → 14 (`-50%`)**; competing chrome strips: **6 → 2** (`48px` TopBar + bottom-center Command Dock); duplicate triggers: **4 duplicated jobs (9 buttons) → 0**; boxed fake-button telemetry readouts: **2 → 0**; TopBar horizontal overflow: **`0px`** at `1440×900` and `1280×720`.
- **3-Family Zero-Word Visual Affordance Grammar:**
  - **Family A** (`.ui-fam-a`): bordered, subtly elevated interactive controls/lenses (`1 Weariness`, `2 Build-Up`, `3 Factory Zones`, `4 Similarity` | `5 Links`, `6 Trace`, `Menu ▾`, `More ▾`, `3 AM`, Sacred Red `3 ALERTS`).
  - **Family B** (`.ui-fam-b`): strictly borderless, flat typographic telemetry (`HLTH 92%`, `OTEL 22`) with immediate hover tooltips stating what is measured and its canonical data source.
  - **Family C** (`.ui-fam-c`): uniform `22px` top-right anchored spatial controls (`↗` expand, `↙` collapse, `×` close, `S / M / L` detents, `(i)`).
- **True 3-Tier Soft Unfold, Physical Time-Machine Pulse & Glance-First `(i)`:**
  - Tier 0 full-bleed IMAX war-table (`1440×852`) with 4-zone sea-floor markers (`PRODUCT OFFERING · PRODUCTION LINE ◀ | ▶ R&D LAB · CREATIVE SPACE`) and 3–4 multi-hop fading ambient ghost filaments -> Tier 1 Floating Trace Ribbon & Floating Peak Glance Card (~85% open map, zero canvas resize) -> Tier 2 full `TracePlaylistRail`/`TraceDeck`/`MicroscopeRail` via Family-C `↗`/`↙`/`×`.
  - Hovering any Pulse waveform spike or day illuminates a live 3D cyan beacon directly on the owning factory peak (`Day 06 → rnd-drift-probe`, `Day 09 → acme-telemetry-bus`, `Day 14 → acme-qa-gate`); pointer-down + horizontal drag scrubs Days 01–14 continuously with a top-center `REWOUND` anchor pill and simplified River header (`Time Pulse · Crew Flow · OTel · More ▾`).
  - Glance-First `(i)` popover renders `340px` wide with zero default scrollbar (3 crisp lines + collapsed `▸ Customize & Source Code` foldout).
- **Acme Software Factory 4-Zone Estate (16 Repos + 6 Crew):**
  - West Product Offering (`acme-storefront`, `acme-billing-api`, `acme-public-sdk`), West Production Line (`acme-orchestrator`, `acme-build-line`, `acme-qa-gate`, `acme-telemetry-bus`), East R&D Lab (`rnd-drift-probe`, `rnd-telemetry-v2` 78% copy-fork of `acme-telemetry-bus`, `rnd-prompt-forge`, `rnd-model-bench`, `rnd-chaos-sim`), East Creative Space (`studio-shader-toy`, `studio-ui-sketch`, `studio-story-decks`, `studio-audio-synth`); Crew: `Forge-Bot`, `Sentinel`, `Scout`, `Vesper`, `Kestrel`, `Lyra`.
- **Unfiltered Verification (`0` failed, `0` skipped):**
  - `npm run build` (`tsc --noEmit && vite build`): **PASS** (`0` TS errors, rebuilt post-media capture)
  - `npm run test:backend`: **16 / 16 PASS**
  - `npm run test:cli`: **7 / 7 PASS**
  - `npm run test:e2e`: **21 / 21 PASS** (covering Tier 0/1/2 soft unfold, `<=14` Frame-0 buttons, `0px` TopBar overflow, Family-B borderless checks, Glance-First `(i)` zero-scrollbar + foldout, mouse-drag Pulse rewind, simplified River header, `3 AM` `HTTP 423`, Tier-A `403`, Tier-B/C Quarantine, OTLP ingest, Builder, Guide, B&W Textbook, and Field Guide)
  - `scripts/capture_media.mjs`: **PASS** (all 7 feature `.webm` clips `< 350 KiB`, hero `.gif` `3.60 MiB <= 4.00 MiB`, OG social preview `1200×630` refreshed)
  - `scripts/audit_zero_leak.py` (+ local workspace & external private denylist gate): **PASS (`0` leaks)** across all tracked text files, `frontend/dist/`, `37` media files (`ffmpeg`), git history, `229` sibling workspace dirs, and external private denylist


---

## 9. HoloTopo v2.1 — Plain-English Front Door, 4-Door Navigation & 3D Video Story Clips (`44 / 44` Automated + Zero Leaks)

- **Newcomer Clarity & Navigation Pruning (`SiteNav.tsx`, `SiteFooter.tsx`, `TopBar.tsx`, `App.tsx`):**
  - Collapsed 8 top-level public nav items into **3 plain doors + 1 `Reference ▾` dropdown** (`Overview`, `Try It`, `Set It Up`, `Reference ▾` containing `Technical Manual`, `Setup Checklist & OBS`, `OpenTelemetry Spec`, `Ontology Spec`, and raw plain-text specs); retired `Field Guide` from primary navigation (`#/field-guide` gracefully routes to `Overview`).
  - Simplified Cockpit `Menu ▾` to mirror the same hierarchy (`Overview`, `Set It Up (Builder)`, and `Reference` specs).
- **3D Video Storytelling (`LandingPage.tsx`, `scripts/capture_media.mjs`):**
  - Rebuilt `Overview` around the plain-English **Tell → Tell again → Show → Tell what you showed → Show again → Tell again what they saw** structure anchored on 4 visual cues (`Height = Work piling up`, `Red = Actually broken`, `Moving light = Work jumping repos`, `Timeline = Rewind any day`).
  - Captured 3 focused 16:9 3D micro-videos (`860×484` VP9 `.webm` `< 300 KiB` each + metadata-stripped `.png` posters) directly from the live WebGL2 cockpit: `story-01-spot-trouble` (`244.1 KiB`), `story-02-follow-motion` (`280.7 KiB`), and `story-03-rewind-time` (`277.9 KiB`).
  - Added compact `Safe by default & 10-second rollback` bar directly under `Set It Up` (`BuilderPage.tsx`), simplified the live cockpit tour to 4 plain-English steps (`GuidedBriefingOverlay.tsx`), and rewrote all 24 inline `(i)` glance lines (`WHAT IT SHOWS / WHY IT HELPS / TRY THIS`) with zero internal taxonomy jargon.
- **Unfiltered Verification (`0` failed, `0` skipped):**
  - `npm run build` (`tsc --noEmit && vite build`): **PASS** (`0` errors; `story-01/02/03.{webm,png}` synced into `frontend/dist/media/`)
  - `npm run test:backend`: **16 / 16 PASS**
  - `npm run test:cli`: **7 / 7 PASS**
  - `npm run test:e2e`: **21 / 21 PASS** (covering 4-door nav + `Reference ▾`, 4 plain cues + 3 story clips, `#/field-guide` redirect, 4-step tour, 6-item `Menu ▾`, plain-English zero-scroll `(i)`, and `builder-safety-card`)
  - `scripts/audit_zero_leak.py` (+ local workspace & external private denylist gate): **PASS (`0` leaks)** across `152` text files, `49` media files (`ffmpeg`), git history, `229` sibling workspace dirs, and external private denylist


---

## 10. HoloTopo v2.2 — Cold-Visitor Polish: Unobstructed Video Bars, Plain-English Builder, Aligned TopBar & Calm Full-Bleed Hero (`44 / 44` Automated + Zero Leaks)

- **Cold-Visitor Review Fixes:**
  1. Moved `MediaPreview` clip label and `Pause / Replay` buttons into a slim `.media-controls-bar` cleanly below every 16:9 video frame so Clip 2's Trace Ribbon, Clip 3's 14-day timeline scrubber, and all Builder previews stay 100% unobstructed.
  2. Translated `Set It Up` (`#/builder` + `shared/modules_catalog.json`) personas, module titles/taglines, and prompt tabs (`Guided Setup (Recommended)`, `All-at-Once`, `Step-by-Step`) into plain English while keeping technical specs inside expandable details and preserving 7/7 CLI parity.
  3. Aligned Cockpit TopBar labels (`1 Health`, `2 Volume`, `3 Factory Zones`, `4 Similar Code` | `5 Links`, `6 Trace`, `3 AM Lock` / `3 AM Locked` with right-aligned hover tooltip) directly to Overview's 4 visual cues (`0px` overflow at `1440×900` and `1280×720`).
  4. Regenerated calm full-bleed Hero video (`holotopo-hero.webm` `460.4 KiB`, `docs/media/holotopo-hero.gif` `2.19 MiB <= 4.00 MiB`, `holotopo-hero-poster.png`) opening directly on the clean full-bleed 3D landscape.
  5. Removed the duplicate inline `.site-ref-strip` directly above the Footer's `REFERENCE` column.
- **Unfiltered Verification (`0` failed, `0` skipped):**
  - `npm run build`: **PASS** (`0` TS errors, rebuilt post-hero refresh)
  - `npm run test:backend`: **16 / 16 PASS** · `npm run test:cli`: **7 / 7 PASS** · `npm run test:e2e`: **21 / 21 PASS**
  - `scripts/audit_zero_leak.py` (+ local workspace & external private denylist gate): **PASS (`0` leaks)** across `152` text files, `49` media files (`ffmpeg`), git history, `229` sibling dirs, and external private denylist


---

## 11. HoloTopo v2.3 — Right-Click Camera Pan, Synchronized `A- / A+` Text Scaling & Apache License 2.0 (`44 / 44` Automated + Zero Leaks)

- **Right-Click Camera Pan (`holoTerrainEngine.ts`, `HoloStage.tsx`):**
  - Suppressed native browser `contextmenu` on both `hudCanvas`, `glCanvas`, and `.holo-stage`; wired right-click, middle-click, and `Shift + Left-click` dragging to smooth ground-plane camera panning (`tx`/`tz` clamped safely) without accidental peak selection on release.
- **Persistent `A- / A+` Text Scale (`CockpitView.tsx`, `TopBar.tsx`, `cockpit.css`, `holoTerrainEngine.ts`):**
  - Added compact `A- / A+` segmented control right next to `Menu ▾` (`90%`, `100%`, `115%`, `130%`, `150%`, persisted in `localStorage` under `'holotopo-text-scale-v1'`) scaling BOTH all DOM HUD chrome (`--ui-scale`) AND all 2D canvas 3D repo nameplates, sea-floor markers, and step pills (`engine.setTextScale(scale)`) with `0px` TopBar overflow across all 5 steps at `1440×900`.
- **Apache License 2.0 Migration (`LICENSE`, `NOTICE`, `package.json`, `frontend/package.json`, `README.md`, `SiteFooter.tsx`, `llms.txt`, `docs/GUIDE.html`, `social-preview-1200x630.png`):**
  - Replaced `LICENSE` with verbatim Apache License, Version 2.0 (`Copyright 2026 Steppe Integrations (Derek Ciula)`), added `NOTICE` (allowlisted in `scripts/audit_zero_leak.py`), updated all license metadata/links, and regenerated the Apache 2.0 OpenGraph card.
- **Unfiltered Verification (`0` failed, `0` skipped):**
  - `npm run build`: **PASS** (`0` TS errors, rebuilt post-OG card refresh)
  - `npm run test:backend`: **16 / 16 PASS** · `npm run test:cli`: **7 / 7 PASS** · `npm run test:e2e`: **21 / 21 PASS** (including live right-click pan + `contextmenu` suppression, `A+` `100% -> 130%` reload persistence + reset, and Apache 2.0 Footer check)
  - `scripts/audit_zero_leak.py` (+ local workspace & external private denylist gate): **PASS (`0` leaks)** across `153` text files, `49` media files (`ffmpeg`), git history, `229` sibling dirs, and external private denylist


---

## 12. HoloTopo v2.4 — Design Council Cockpit Ergonomics Rebuild: Two-Voice Typography, Continuous Viewport Optical Floor, `[Aa ▾]` Display Popover, Zero-Truncation Reticles & 3D Label Collision Solver (`45 / 45` Automated + Zero Leaks)

- **Design Council Autopsy & Converged Ergonomics Architecture:**
  - **Strict Two-Voice Typography (`cockpit.css`, `holoTerrainEngine.ts`):** Geometric Sans (`Inter` / system sans) across all UI controls, dropdowns, Command Dock verbs, Hover Reticle, cards, prose, and 3D map nameplates/tags; tabular Mono reserved strictly for `<kbd>`, KPI numbers, routes, SHAs, and code/OTLP snippets. Eliminated all 33 inline `style={{ fontSize }}` holdouts, replaced fixed `.info-glyph` (`13×13px`) with crisp vector SVG (`>=16–18px`), enforced unitless `line-height`, and switched inactive `[data-tooltip]::after` to `display: none`.
  - **Continuous Viewport-Aware Optical Floor + 4 Honest User Tiers:** `--opt-px: clamp(13px, calc(10.6px + 0.125vw + 0.10vh), 16px)` (`13.0px` @ `1280` → `13.3px` @ `1440` → `14.1px` @ `1920` → **`15.2px`** @ `2560` out-of-the-box) × `S 90% / M 100% / L 115% / XL 130%` with zero `1.18` TopBar cap (`1920`/`2560` scale uncapped to `18.3px` / `19.8px`).
  - **Meridian-Centered `56–64px` TopBar & `[Aa ▾]` Display Popover (`TopBar.tsx`):** `grid-template-columns: 1fr auto 1fr` gated to `>=1840px` (`>=2100px` @ `XL`), recessed Lens Rail (`1 Health · 2 Volume · 3 Zones · 4 Similar | 5 Links · 6 Trace`), intact `3 AM Lock` down to `1280×720 @ XL`, and clip-proof `[Aa ▾]` popover (stays open during live preview clicks; houses `S/M/L/XL`, single-border `[ − | % | + ]`, `Auto-fit` indicator, and `Graphite / Light` theme).
  - **Zero-Truncation Edge-Measured Hover Reticle & `InfoPopover` (`HoloStage.tsx`, `InfoPopover.tsx`):** Moved Zone to Row 1, removed `text-overflow: ellipsis` from `.hud-reticle`, measured live `offsetWidth`/`offsetHeight` to auto-flip near edges (`0px` off-stage/off-viewport bleed across all 16 repos).
  - **3-Tier 3D Nameplate Salience & 16-Candidate 2-Ring + Relaxation Solver (`terrainMath.ts`, `holoTerrainEngine.ts`):** Crimson alert salience + top z-order for `FAULT`/`BREACH`, subdued slate for calm repos, live DOM obstacle sync (`setUiObstacles`), 1px leader hairlines, and `0` colliding nameplate pairs across all 120 pairs × 16 viewport×scale states.
- **Unfiltered Verification (`0` failed, `0` skipped):**
  - `npm run build`: **PASS** (`0` errors, rebuilt post-media refresh)
  - `npm run test:backend`: **16 / 16 PASS** · `npm run test:cli`: **7 / 7 PASS** · `npm run test:e2e`: **22 / 22 PASS** (including full automated **G1–G5** matrix across `1280×720`, `1440×900`, `1920×1080`, `2560×1440` × `S/M/L/XL` + `1280×720 @ XL ?panels=all` rail squeeze)
  - `scripts/capture_media.mjs --only hero,story-01,story-02,story-03`: **PASS** (`holotopo-hero.gif` `2.32 MiB <= 4.00 MiB`; all 3 story `.webm` clips `< 360 KiB`)
  - `scripts/audit_zero_leak.py` (+ local workspace & external private denylist gate): **PASS (`0` leaks)** across `153` text files, `49` media files (`ffmpeg`), git history, `229` sibling dirs, and external private denylist


---

## 13. HoloTopo v2.5 — Half-Screen (`½`) Bottom Panel Detent & Tactile Drag-Resize Splitter (`45 / 45` Automated + Zero Leaks)

- **Half-Screen Detent & Draggable Splitter (`types.ts`, `CockpitView.tsx`, `ActivityRiver.tsx`, `cockpit.css`):**
  - Added 4th uniform Family-C height detent **`½`** (`detent-half`, `clamp(340px, 50vh, calc(100vh - 280px))`) right beside `S · M · L`, bringing the bottom panel to 50% viewport height (`450px` @ `1440×900`, `720px` @ `2560×1440`) so `Crew Flow`, `OTel`, `Ontology`, `Laps`, and `Workstreams` display fully while keeping all 16 3D peaks alive above.
  - Added a tactile top-edge splitter (`river-resize-handle`, `cursor: ns-resize`, centered hover grabber) supporting continuous vertical drag (`90px`..`min(72vh, vh - 280)`) and double-click `M ↔ ½` toggle, plus roomier `.river-ontology-grid` spacing.
- **Unfiltered Verification (`0` failed, `0` skipped):**
  - `npm run build`: **PASS** (`498ms`, `0` errors)
  - `npm run test:backend`: **16 / 16 PASS** · `npm run test:cli`: **7 / 7 PASS** · `npm run test:e2e`: **22 / 22 PASS** (incl. `detent-half`, drag-resize, double-click toggle, and full 16-cell `G1–G5` matrix)
  - `scripts/audit_zero_leak.py` (+ local workspace & external private denylist gate): **PASS (`0` leaks)** across `153` text files, `49` media files (`ffmpeg`), git history, `229` sibling dirs, and external private denylist


---

## 14. HoloTopo v2.6 — Graph-Driven Code-Similarity Clustering, Copy-Fork Highlighting & Crisp Drape 4 Separation (`45 / 45` Automated + Zero Leaks)

- **Root Cause & Engine Upgrade (`terrainMath.ts`, `terrainShaders.ts`, `holoTerrainEngine.ts`):**
  - Replaced `repo.resourceCluster` (`buildup_hotspot`, which painted 11/16 peaks uniform orange on `4 Similar`) with generalized graph-driven community detection (`computeSimilarityCommunities(repos, similarityLinks, copyForkThreshold = 0.72)`) computed directly from live `similarityLinks` + `repo.similarRepos` with zero hardcoded repo names.
  - **Day-14 Partition (6 Distinct Visual Bands):**
    - **Copy-Fork Twins (Warm Amber Gold `#f0a846`):** `acme-telemetry-bus` (`FORK 78%`) ↔ `rnd-telemetry-v2` (`FORK 78%`) bridged across the meridian with twin golden plinth highlights and luminous gold arc.
    - **Cluster 1 (Emerald Teal `#2dd4bf`):** `acme-storefront` (`54% SIM`), `acme-billing-api` (`54% SIM`), `acme-public-sdk` (`46% SIM`).
    - **Cluster 2 (Royal Violet `#8b5cf6`):** `studio-shader-toy` (`52% SIM`), `studio-ui-sketch` (`52% SIM`), `studio-story-decks` (`37% SIM`), `studio-audio-synth` (`29% SIM`).
    - **Cluster 3 (Glacial Sky Cyan `#38bdf8`):** `acme-orchestrator` (`49% SIM`), `acme-build-line` (`49% SIM`), `acme-qa-gate` (`42% SIM`), `rnd-drift-probe` (`42% SIM`).
    - **Cluster 4 (Orchid Magenta `#d946ef`):** `rnd-prompt-forge` (`45% SIM`), `rnd-model-bench` (`45% SIM`).
    - **Standalone (Quiet Neutral Slate `#475569`):** `rnd-chaos-sim` (`UNIQUE`).
  - Sharpened `TERRAIN_VS` cluster weighting (`cw = weight * weight`) so adjacent peaks retain crisp community boundaries; upgraded `paletteSimilarity` + Drape-4 contours (`vClusterKind`), tinted plinths/arcs/Drape-4 nameplates, and surfaced closest peer + shared TF-IDF terms in the Drape-4 hover reticle (`0` collisions across all 4 viewports × 4 scale tiers).
- **Refreshed Preview Media:**
  - `scripts/capture_media.mjs --only feat-02`: **PASS** (`feat-02-similarity-links.webm` `343.8 KiB <= 350 KiB`, `feat-02-similarity-links.png` synced into `frontend/dist/media/`).
- **Unfiltered Verification (`0` failed, `0` skipped):**
  - `npm run build`: **PASS** (`518ms`, `0` errors)
  - `npm run test:backend`: **16 / 16 PASS** · `npm run test:cli`: **7 / 7 PASS** · `npm run test:e2e`: **22 / 22 PASS**
  - `scripts/audit_zero_leak.py` (+ local workspace & external private denylist gate): **PASS (`0` leaks)** across `153` text files, `49` media files (`ffmpeg`), git history, `229` sibling dirs, and external private denylist


---

## 15. HoloTopo v2.7 — Architectural Diorama Crispness, Obsidian Relief, Intricate 3D Miniatures & Avionics Bezel (`45 / 45` Automated + Zero Leaks)

- **Obsidian Relief, Sculpted Peaks & 3/4 Diorama Camera (`terrainShaders.ts`, `terrainMath.ts`, `holoTerrainEngine.ts`):**
  - Restored deep obsidian void `#04070d` (`[0.0157, 0.0275, 0.051]`) clearColor & seamless elliptical horizon fog, restrained dark-room `paletteWeariness` (`#07101b` sea, `#0f3b54` steel ocean, `#2b7a94` slate-cyan, subtle East twilight-indigo, `#c28d3d` ochre, `#e5484d` Sacred Red strictly gated to breached/fault summits), crisp anti-aliased `fwidth()` contours (`contourFreq = 11.5`), clearly legible sea-floor coordinate grid, and subtle architectural 3/4 camera (`yaw: 0.06`, `pitch: 0.61`, `dist: 10.65`).
  - Restored true calm-vs-summit sculptural elevation contrast (`peakH = 0.18 + normElev^1.06 * 1.90`, tighter `sigma = 0.465 + normElev^0.85 * 0.145`) so calm repos rest as crisp concentric island rings on the obsidian grid while breached/faulted summits surge cleanly above (`1 : 10` height contrast), while keeping v2.6 graph-driven `4 Similar` community clustering 100% intact.
- **Intricate 3D Architectural Miniatures & Translucent Glass Tags (`terrainMath.ts`, `holoTerrainEngine.ts`):**
  - Added `strokeTop` / `lineWidthTop` specular top-edge highlights across `drawProjectedBox3D` and `drawProjectedDisc3D`.
  - Upgraded to substance-scaled stepped obsidian-glass plinths (`parcelScale 0.86..1.14`), delicate multi-column titanium/brass micro-crates (`Pile 1`), thin staggered ochre drafting slabs (`Pile 2`), sleek stacked teal coins (`Pile 3`), front-rim rows of 3–6 miniature commit pins + faceted gold-crowned emerald/brass milestone monolith spires (`Pile 4`), and faceted architectural worker pylons + grounded subagent mini-cubes.
  - Restored razor-sharp `3px` translucent obsidian-glass monospace instrument tags (`rgba(6,11,19,0.80)` calm, `0.9px` hairline, `>= 11.5px` optical floor scaling cleanly with `[Aa ▾]`, `0` collisions across all 40 viewport×scale×drape states).
- **Obsidian Avionics Glass Bezel (`cockpit.css`):**
  - Aligned Graphite Dark tokens to `#04070d`/`#080d15`/`#172233`, streamlined `.topbar` to a crisp `48px` frameless avionics lens strip with per-lens translucent active glows and `3–4px` translucent obsidian-glass floating/docked surfaces (`PeakGlanceCard`, `TraceRibbon`, Command Dock, Watchlist, Pulse River, `InfoPopover`) while preserving all Family A/B/C affordances, `[Aa ▾]`, `½` drawer detent, and Light/3 AM parity.
- **Refreshed Preview Media (`capture_media.mjs --only hero,story-01,story-02,story-03,feat-01,feat-02`):**
  - `docs/media/holotopo-hero.gif` (`2.53 MiB <= 4.00 MiB`), `holotopo-hero.webm` (`477.4 KiB`), `story-01..03.webm` (`247.5–267.7 KiB`), `feat-01..02.webm` (`313.2–314.7 KiB`), rebuilt & synced into `frontend/dist/media/`.
- **Unfiltered Verification (`0` failed, `0` skipped):**
  - `npm run build`: **PASS** (`0` errors, rebuilt post-media sync)
  - `npm run test:backend`: **16 / 16 PASS** · `npm run test:cli`: **7 / 7 PASS** · `npm run test:e2e`: **22 / 22 PASS** (including full 16-cell `G1–G5` matrix & `1280×720 @ XL ?panels=all`)
  - `scripts/audit_zero_leak.py` (+ local workspace & external private denylist gate): **PASS (`0` leaks)** across `153` text files, `49` media files (`ffmpeg`), git history, `229` sibling dirs, and external private denylist


---

## 16. HoloTopo v3.0 — Cohesive Docked 2-Column Cockpit, Always-Open 4-Lens Multi-Toggle Activity River Line Graphs, Clean 3-Part TopBar & Zero Top-Edge Clipping (`45 / 45` Automated + Zero Leaks)

- **Always-Open 4-Lens Multi-Toggle Activity River (`PulseWaveform.tsx`, `ActivityRiver.tsx`):**
  - Restored the docked multi-line Activity River open by default on `#/demo` and live local mode, replacing the hidden floating-dock trigger and nested `More ▾` tab menu with 4 stackable Fritsch-Carlson Monotone Cubic Hermite signal lenses (**`Pulse`** · **`Crew`** · **`Zones`** · **`Health`** — click to overlay simultaneously with single-fill anti-spaghetti hierarchy, double-click to solo).
  - Preserved live hover vertical crosshair + glowing crest dot + live 3D cyan peak beacon, click-and-drag 14-day time scrubbing, clickable emerald ◆ milestone diamonds, Sacred Red T-capped fault needles, lens-aware `+1d/+2d` forecast gutter, dashed white `Spotlight: <repo>` overlay curve on repo selection, `S · M · L · ½` detents + drag splitter, `38px` slim collapse toggle, integrated 14-day scrubber strip, and seamless `TraceDeck` handoff when `6 Trace` is active.
- **Clean 3-Part TopBar, Inline Stage Filters & Docked 3-Tab Radar (`TopBar.tsx`, `HoloStage.tsx`, `MicroscopeRail.tsx`, `CockpitView.tsx`, `cockpit.css`):**
  - Eliminated scattered dropdowns (`Menu ▾`, `Aa ▾`, `More ▾`, bottom `More ▾`) and redundant floating overlays (floating bottom Command Dock, floating `PeakGlanceCard`, floating `TraceRibbon`).
  - Established a single clear TopBar rhythm: Left (`● HOLOTOPO` + `Site ▾` + `DEMO · 14D` / `OBSERVE`), Center (`1 Health · 2 Volume · 3 Zones · 4 Similar | 5 Links · 6 Trace`), Right (`HLTH · DIRTY · OTEL · 3 ALERTS` + direct `3 AM` + direct `0` Reset Camera + single unified `View ▾` display menu for Text Size, Theme, Panels & Utilities).
  - Restored direct inline top-left stage filter bar (`TOPOGRAPHY [ALL / ALERTS / PROD / R&D]` + live peak/alert summary) right over the 3D map, and docked the symmetric 3-tab Radar (`Watchlist · Crew · OTel`, 1-click collapsible via `»`) that drills seamlessly into `Plot Microscope` (`← Radar`) and flips to `Signal Trace` Playlist on Key `6`.
- **Zero Top-Edge Peak Clipping & Obstacle Avoidance (`terrainMath.ts`, `holoTerrainEngine.ts`):**
  - Adapted `getDefaultOverviewCamera()` across both docked 2-column and full-width aspects/heights (`1280×720`..`2560×1440` × `S/M/L/XL`, incl. `½` River height), tracked exact summit pile headroom (`maxPileTopY`), and added deterministic Phase 3a obstacle escape against `.stage-overlay-tl` (`128/128` matrix PASS: `0` label collisions, `0` `.stage-overlay-tl` overlaps, `0` edge clips, `minLabelY >= 25px` even on `1440×426` half-river).
- **Refreshed Preview Media & Copy Sync (`GuidePage.tsx`, `HandbookPage.tsx`, `FieldGuidePage.tsx`, `visualGrammarRegistry.ts`, `capture_media.mjs`):**
  - `docs/media/holotopo-hero.gif` (`1.89 MiB <= 4.00 MiB`), `holotopo-hero.webm` (`487.0 KiB`), `story-01..03.webm` (`223.1–288.8 KiB`), `feat-01/02/03/05.webm` (`200.6–320.2 KiB`), rebuilt & synced into `frontend/dist/media/`.
- **Unfiltered Verification (`0` failed, `0` skipped):**
  - `npm run build`: **PASS** (`524ms`, `0` errors, rebuilt post-media sync)
  - `npm run test:backend`: **16 / 16 PASS** · `npm run test:cli`: **7 / 7 PASS** · `npm run test:e2e`: **22 / 22 PASS** (including full docked 16-cell `G1–G5` matrix)
  - `scripts/audit_zero_leak.py` (+ local workspace & external private denylist gate): **PASS (`0` leaks)** across `153` text files, `49` media files (`ffmpeg`), git history, `229` sibling dirs, and external private denylist


---

## 17. HoloTopo v3.1 — Pure Obsidian Hairline Cockpit, Serene Bathymetric Oceanic Relief, Golden Selection Arcs, `Δ` Ghost Deltas, Integrated Fleet River Axis & Symmetric `Crew / Build-Up / Flow` ⇄ `Live / Code / Runs` Rail (`45 / 45` Automated + Zero Leaks)

- **Serene Oceanic 3D Relief, Dead-Calm Frame 0, Golden Selection Arcs & `Δ` Ghost Contours (`terrainShaders.ts`, `terrainMath.ts`, `holoTerrainEngine.ts`):**
  - Tuned terrain geometry to graceful wide-shouldered bathymetric oceanic ridges (`targetH = 0.14 + normElev^1.15 * 1.16`, `sigma = 0.56..0.72`, `contourFreq = 12.5`) on pure obsidian (`#04070d`), replacing spiky neon cones with serene `#07101b` → `#0f3b54` → `#2b7a94` ocean contours, subtle warm ochre slopes, and restrained Sacred Red summit crowns.
  - Restored dead-calm architectural stillness on Frame 0 (zero looping sky comets at rest); clicking any peak radiates luminous golden 3D WebGL2 parabolic arcs (`#d99b38` / `#edd18a`) to its interacting peers (brightening live on rail hover).
  - Wired real `Δ` historical ghost delta contours (`showGhostDelta` + `baselineElevations`, dashed cyan/amber 3D rings + `+Δ`/`-Δ` markers), compact real telemetry nameplate tags (`FAULT · 11D·2WT`, `4D`, `1WT`, `↑4`), floating dual worker micro-bars (`wear` + honest `ctx` + uptime) above active standing worker pylons, and mid-trace 2-line precision hover reticles (`72/72` matrix PASS, `0` collisions).
- **Pure Obsidian `44px` Hairline TopBar, Flush Stage Periphery & Symmetric Underline-Tab Rail (`TopBar.tsx`, `HoloStage.tsx`, `MicroscopeRail.tsx`, `TracePlaylistRail.tsx`, `CockpitView.tsx`, `cockpit.css`):**
  - Dedicated the cockpit exclusively to pure obsidian dark (`#05080d`/`#090e16`/`#172233` hairlines, `JetBrains Mono` voice, `11–13px` optical floor scaling cleanly via `100% · 115% · 130%`), removing all `(i)` icon popovers across every cockpit mode and retiring dropdown navbar boxes.
  - Streamlined TopBar (`44px`): clickable `● HOLOTOPO · HOLOGRAPHIC FLOW` brand + `DEMO · 14D` / `OBSERVE · 0 BLOCKED`, center `1 Weariness · 2 Build-Up · 3 Zones / R&D · 4 Similarity | 5 Links · 6 Trace`, right flat tabular telemetry (`DRIFT` crimson-ink link, `HLTH`, `DIRTY`, `OTEL`, `WT`), direct `3 AM` + `0` Reset Camera + single far-right utility icon (`100% · 115% · 130%`, `Share View URL`, `Quick Guide`).
  - Restored flush top-left `HOLOGRAPHIC TOPOGRAPHY [ALL / ACTIVE / DRIFT-DIRTY / Δ]`, Drill Breadcrumb (`← Overview · ← prev › active › section · Close-Up (F)`), dynamic bottom-left color legend, bottom-right hotkey line, and symmetric underline-tab Right Rail (`Crew · Build-Up · Flow` ⇄ `Live · Code · Runs` with clickable `→ peer-repo` hop pills & `repoBackStack`).
- **Dot-Toggle Fleet River, Integrated `D01..D14` X-Axis & `22px` Source Health Strip (`PulseWaveform.tsx`, `ActivityRiver.tsx`):**
  - Replaced boxed river tabs and the separate stacked scrubber bar with hairline dot-toggle lenses (`● Pulse · ● Crew · ● Zones / R&D · ● OTel` — click to overlay with single-fill discipline, double-click to solo), inline `▶ 14d` play toggle, plain-text `Compact · Std · Tall · ½` height detents, clickable `D01..D14` X-axis ticks directly integrated into the River plot, dashed white `Spotlight: <repo>` curve, and a `22px` bottom `source-health-strip`.
- **Overview Copy Sync & Refreshed Media (`LandingPage.tsx`, `GuidePage.tsx`, `HandbookPage.tsx`, `FieldGuidePage.tsx`, `capture_media.mjs`):**
  - `docs/media/holotopo-hero.gif` (`1.96 MiB <= 4.00 MiB`), `holotopo-hero.webm` (`510.1 KiB`), `story-01..03.webm` (`213.0–259.6 KiB`), `feat-01/02/03/05.webm` (`192.7–273.2 KiB`), rebuilt & synced into `frontend/dist/media/`.
- **Unfiltered Verification (`0` failed, `0` skipped):**
  - `npm run build`: **PASS** (`0` errors, rebuilt post-media sync)
  - `npm run test:backend`: **16 / 16 PASS** · `npm run test:cli`: **7 / 7 PASS** · `npm run test:e2e`: **22 / 22 PASS** (including full 12-cell multi-viewport ergonomics gate)
  - `scripts/audit_zero_leak.py` (+ local workspace & external private denylist gate): **PASS (`0` leaks)** across `153` text files, `49` media files (`ffmpeg`), git history, `229` sibling dirs, and external private denylist


---

## 18. HoloTopo v3.2 — Obsidian Color Fold-Out Field Manual (`#/` Overview, `#/builder` Visual Loadout, `#/guide` Illustrated Reference & 7 Bespoke Macro Plates, `45 / 45` Automated + Zero Leaks)

- **Obsidian-First Tactical Field Manual Design System (`App.tsx`, `SiteNav.tsx`, `SiteFooter.tsx`, `site.css`):**
  - Switched public site default theme to pure Obsidian Dark (`#05080d` / `#090e16` / `#172233` hairlines, `holotopo-site-theme-v2`, preserving opt-in Light toggle in `SiteNav`) so every 3D plate melts seamlessly into the page and matches the v3.1 cockpit.
- **Bespoke Zero-Repetition Macro Plates & Refreshed Media (`scripts/capture_media.mjs`, `shared/modules_catalog.json`):**
  - Added `plates` capture target generating 7 unique metadata-stripped high-res PNG plates: `plate-macro-plinth.png` (2× retina macro of `acme-build-line` showing all 5 miniatures + floating worker micro-bar), `plate-lens-weariness.png`, `plate-lens-buildup-delta.png`, `plate-lens-zones.png`, `plate-lens-similarity.png`, `plate-golden-arcs.png`, and `plate-fleet-river.png`.
  - Refreshed `feat-04-safety-quarantine.{webm,png}` (`117.0 KB`), `feat-06-broadcast-obs.{webm,png}` (`334.3 KB`), and `feat-07-self-tap-guide.{webm,png}` (`180.6 KB`), synced into `frontend/dist/media/`.
- **Show-Don't-Tell Color Fold-Out Overview, Visual Loadout & Illustrated Guide (`LandingPage.tsx`, `BuilderPage.tsx`, `GuidePage.tsx`):**
  - **`#/` Overview:** Cut prose ~65% (`1,047 → 400` tokens), removed all 3 repeated story videos, 4 text-only cue cards, bullet walls, and raw 30-line prompt box; replaced with a `1200px` Hero Stage (`▶ Live 3D Reel` ↔ interactive `◎ Anatomy (01–06)` SVG pins), `Plate 01` Macro Plinth Blueprint with pixel-calibrated CAD-elbow SVG leader lines for all 5 miniatures, `Plate 02` clickable 2×2 4-Lens Visual Quad, `Plate 03` 2-Up Golden Arcs & Multi-Lens Fleet River plates, and a slim 3-command + 1-click Agent Prompt launch strip.
  - **`#/builder` Visual Loadout:** Zero truncated descriptions/summaries, 7/7 distinct module preview plates, 1-Click Deploy bar (`Copy Guided Agent Prompt`, `Copy CLI Command`, `Download Manifest JSON`), and collapsible `Inspect / Customize Prompt & Config` drawer.
  - **`#/guide` Illustrated Reference:** Rendered every raw backtick in prose into clean inline `<code>` badges (`0` remaining), condensed prose, and embedded 3 bespoke Obsidian plates (`plate-fleet-river.png`, `feat-06-broadcast-obs.png`, `feat-04-safety-quarantine.png`).
- **Unfiltered Verification (`0` failed, `0` skipped):**
  - `npm run build`: **PASS** (`530ms`, `0` errors, rebuilt post-media sync)
  - `npm run test:backend`: **16 / 16 PASS** · `npm run test:cli`: **7 / 7 PASS** · `npm run test:e2e`: **22 / 22 PASS**
  - `scripts/audit_zero_leak.py` (+ local workspace & external private denylist gate): **PASS (`0` leaks)** across `153` text files, `63` media files (`ffmpeg`), git history, `229` sibling dirs, and external private denylist


---

## 19. HoloTopo v3.3 — Auto-Detect `holotopo.local.json`, Full-Document Monochrome `Print / PDF`, `390px` Mobile Zero-Overflow, Linkable `?tab=` Docs & Static `guide-offline.html` (`46 / 46` Automated + Zero Leaks)

- **Manifest Auto-Detection & Startup Disclosure (`backend/manifest.py`, `backend/launch.py`, `backend/tests/test_backend.py`):**
  - Updated `load_manifest()` precedence so bare `python3 holotopo.py` automatically prefers git-ignored `holotopo.local.json` when present (setting `auto_detected_local=True` and printing `Manifest  : holotopo.local.json (auto-detected)` in the startup banner), while explicit `--manifest` and `HOLOTOPO_MANIFEST` strictly override it and missing local config falls back to `holotopo.manifest.json`.
  - Added `test_load_manifest_prefers_local_when_present` (`17 / 17` backend unit tests green).
- **Full-Document `Print / PDF` & `390px` Mobile Zero-Overflow (`HandbookPage.tsx`, `OtelSpecPage.tsx`, `OntologySpecPage.tsx`, `site.css`):**
  - Wired `printingAll` state across all 3 tabbed specs via `Print / PDF` click, `beforeprint`/`afterprint`, and `matchMedia('print')` so printing outputs all 4 sections cleanly on monochrome `#ffffff`/`#000000` paper with `.site-nav` and `.site-footer` suppressed in `@media print`.
  - Fixed `390×844` horizontal overflow on `#/handbook` (`549 → 390px`) and `#/otel` (`404 → 390px`) by wrapping `.tb-segmented` and long `.tb-tag` chips cleanly at `<= 640px` (`0px` overflow across all 6 routes & 12 tabs).
- **Human-First Manual Ordering, Linkable `?tab=` URLs, Heading IDs & Direct Offline Guide (`HandbookPage.tsx`, `OtelSpecPage.tsx`, `OntologySpecPage.tsx`, `LandingPage.tsx`, `GuidePage.tsx`, `frontend/public/guide-offline.html`, `frontend/vite.config.ts`, `scripts/audit_zero_leak.py`):**
  - Promoted `1. Cold Start & Architecture` to `#/handbook` Tab 1 (with `2. Agent Self-Grill` beside it), wired bidirectional `?tab=` hash sync across all 3 specs, and added unique semantic `id` anchors on every `h1`/`h2`/`h3` across all 4 documentation pages.
  - Updated Landing hero link (`Watch live trace replay →`), Quick Launch prerequisite clarity (`Python 3.10+ stdlib · Git · Zero pip · Read-only · Auto-loads holotopo.local.json`), and `#/guide` checklist step 3 (`--manifest holotopo.local.json`).
  - Published `docs/GUIDE.html` directly as `./guide-offline.html` (allowlisted in `scripts/audit_zero_leak.py` and isolated from Vite's `^/guide-offline$` dev proxy via `preview.proxy: {}`).
- **Unfiltered Verification (`0` failed, `0` skipped):**
  - `npm run build`: **PASS** (`0` errors, `frontend/dist/guide-offline.html` synced)
  - `npm run test:backend`: **17 / 17 PASS** · `npm run test:cli`: **7 / 7 PASS** · `npm run test:e2e`: **22 / 22 PASS** (including full 4-panel Print/PDF, `390×844` 7-state zero-overflow sweep, `?tab=` deep-link reload, heading IDs, and `/guide-offline.html` 200 OK)
  - `scripts/audit_zero_leak.py` (+ local workspace & external private denylist gate): **PASS (`0` leaks)** across `155` text files, `63` media files (`ffmpeg`), git history, `229` sibling dirs, and external private denylist
