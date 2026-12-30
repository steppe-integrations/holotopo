# HoloTopo Architecture

HoloTopo is a dual-mode application that operates identically as:

1. **Live Local Cockpit** — served by a zero-pip Python 3.10+ HTTP server scanning real local Git repositories, ingesting native OTLP/HTTP JSON traces, and enforcing Tier-A / `3 AM` / Tier-B quarantine boundaries.
2. **Static Browser Showcase & Configurator** — served from `frontend/dist/` on GitHub Pages or `vite preview` with zero `/api/*` network requests, replaying an anonymized 14-day topology dataset alongside the interactive À La Carte Feature Builder and Onboarding Guide.

---

## 1. High-Level Data Flow

```mermaid
flowchart LR
  subgraph Local["Local Workspace (Read-Only Tier-A)"]
    Repos["Git Repositories (GIT_OPTIONAL_LOCKS=0)"]
    OTel["OpenTelemetry SDKs / curl"]
    Feed["Optional progressFeed JSON URL"]
  end

  subgraph Backend["Zero-Pip Python 3.10+ Server (127.0.0.1:8896)"]
    Collector["collector.py + similarity.py + assessment.py"]
    OTLP["otel.py (POST /v1/traces)"]
    Progress["progress_feed.py (TTL cache)"]
    Store["store.py (SQLite WAL + intents)"]
    Quarantine["quarantine.py + actions.py (Tier-B/C + 3 AM 423)"]
    Server["server.py (API + frontend/dist + meta injection)"]
  end

  subgraph Browser["React + Vanilla WebGL2 Frontend"]
    Router["App.tsx (data-surface: site | cockpit)"]
    Site["Landing / Field Guide / Textbook / Builder / Guide (site.css + textbook.css)"]
    Cockpit["CockpitView + HoloStage WebGL2 (cockpit.css · 3-Family Affordances)"]
    Demo["demoLoader.ts (./demo-data/days/day-01..14.json)"]
  end

  Repos --> Collector
  OTel --> OTLP
  Feed --> Progress
  Collector --> Server
  OTLP --> Store
  Progress --> Server
  Store --> Server
  Quarantine --> Server
  Server -->|"meta holotopo-runtime=live"| Router
  Demo -->|"meta holotopo-runtime=static"| Cockpit
  Router --> Site
  Router --> Cockpit
```

---

## 2. Runtime Mode Detection & Routing

Full rules are locked in [`docs/CONTRACTS.md`](CONTRACTS.md):

- `frontend/index.html` ships with `<meta name="holotopo-runtime" content="static" />`.
- When `backend/server.py` serves `index.html`, it injects `<meta name="holotopo-runtime" content="live" />`.
- `frontend/src/api.ts` resolves `'live' | 'static-demo'` deterministically without probing `/api/*` on static hosts (guaranteeing zero `404` console noise on GitHub Pages and `vite preview`).
- `frontend/src/App.tsx` sets `<html data-surface="cockpit">` when rendering `CockpitView` and `<html data-surface="site">` on public editorial and monochrome textbook pages (`Landing`, `Field Guide`, `Handbook`, `OTel`, `Ontology`, `Builder`, `Guide`), preventing any CSS collision between `site.css` / `textbook.css` and `cockpit.css`.

---

## 3. Backend Modules (`backend/`)

All modules use Python 3.10+ standard library only:

| File | Responsibility |
|---|---|
| `manifest.py` | Loads tracked `holotopo.manifest.json` or git-ignored `holotopo.local.json`, normalizes `modules` flags, env overrides (`HOLOTOPO_API_PORT`, `HOLOTOPO_WORKSPACE_ROOT`, `HOLOTOPO_MANIFEST`, `HOLOTOPO_PROGRESS_URL`). |
| `collector.py` | Scans workspace repositories using `GIT_OPTIONAL_LOCKS=0`, computes branches, dirty/untracked counts, worktrees, commit timelines, 4-zone West/East coordinates (`product_offering`, `production_line`, `rnd_lab`, `creative_space`), and guardrail statuses. |
| `similarity.py` | Pure-Python TF-IDF cosine + Jaccard structural similarity across file trees and manifests; flags copy-forks above `copyForkThreshold` (default `0.72`). |
| `assessment.py` | Evaluates `practiceOntologyRules`, computes repo weariness/build-up/ontology scores, and checks Lap criteria. |
| `otel.py` | Native OTLP/HTTP JSON decoder (`resourceSpans[].scopeSpans[].spans[]`), repo attribution (`repo.id`, `resource_key`, `service.name`), and bounded SQLite WAL persistence. |
| `progress_feed.py` | Opt-in read-only JSON crew status adapter with TTL cache, duplicate-identity case-collision detection, orphan-blocker detection, and Tripartite Flow graph assembly. |
| `store.py` | SQLite WAL state store (`sandbox/state/`) managing mode (`observe` / `3am`), OTLP span ring buffer, snapshots, faults, pre-write intent ledger, and append-only verdicts (`supersedes_id`). |
| `quarantine.py` & `actions.py` | Enforces Tier-A read-only (`HTTP 403` on external workspaces), `3 AM` mutation lock (`HTTP 423`), Tier-B isolated quarantine clones (`sandbox/quarantine/<repo>`), and Tier-C `git diff` export. |
| `server.py` | Threaded `http.server` serving API routes, `/v1/traces`, `frontend/dist/` SPA routes with live `<meta>` injection, and `/guide-offline`. |
| `setup.py` & `launch.py` | Interactive / `--yes` setup wizard writing `holotopo.local.json` and single-command launcher. |
| `seed_sandbox.py` | Deterministically seeds the fictional 16-repo **Acme Software Factory** sandbox (`./sandbox/repos/`) across 4 spatial zones (`Product Offering`, `Production Line`, `R&D Lab`, `Creative Space`). |

---

## 4. Core HTTP API Surface

| Method & Path | Purpose | Safety Gate |
|---|---|---|
| `GET /api/health` | Liveness check, runtime version, mode, and enabled `modules` map | Read-only |
| `GET /api/state` | Full `HudState` payload (repos, drapes, links, faults, otel summary, progressFeed, laps, modules) | Read-only |
| `GET /api/snapshots` | List recorded topography snapshots | Read-only |
| `GET /api/laps` | Current Lap 1–3 progression status | Read-only |
| `GET /api/otel/traces` | Recent OTLP spans and cross-repo hop chains | Read-only |
| `POST /v1/traces` | Native OpenTelemetry OTLP/HTTP JSON span ingestion (also `/api/otel/traces`) | Allowed in `observe` & `3am` |
| `GET /api/progress` | Cached read-only `progressFeed` snapshot (`?refresh=1` to bypass TTL) | Read-only |
| `GET /api/quarantine/diff` | Inspect Tier-C clean `git diff` + apply recipe (also `POST /api/quarantine/diff`) | Read-only (allowed in `3am`) |
| `POST /api/mode` | Switch between `observe` and `3am` safety lock | Allowed (toggles `3 AM` lock) |
| `POST /api/snapshots` | Capture point-in-time topography snapshot | Blocked in `3am` (`HTTP 423`) |
| `POST /api/verdicts` | Append verdict (or supersede via `supersedes_id`) | Blocked in `3am` (`HTTP 423`) |
| `POST /api/actions/fault` | Inject / resolve sandbox fault drills (`worker_stopped=true`) | Blocked in `3am` (`423`) & Tier-A external (`403`) |
| `POST /api/actions/selfcap-fix` | Sandbox guardrail remediation actions | Blocked in `3am` (`423`) & Tier-A external (`403`) |
| `POST /api/sandbox/reset` | Reset deterministic sandbox estate | Blocked in `3am` (`423`) & Tier-A external (`403`) |
| `POST /api/quarantine/clone`, `/fix`, `/discard` | Tier-B isolated clone, patch test, and clean discard | Blocked in `3am` (`423`) |
| `GET /guide-offline` | Serves standalone `docs/GUIDE.html` | Read-only |

---

## 5. Frontend Architecture (`frontend/src/`)

Full v2.0 UI affordance and choreography specifications are locked in [`docs/UI-DISSECTION-V2.md`](UI-DISSECTION-V2.md):

- **3D Engine (`engine/`):** Vanilla WebGL2 (`#version 300 es`) elevation grid with 4-zone sea-floor horizon markers (`PRODUCT OFFERING · PRODUCTION LINE ◀ | ▶ R&D LAB · CREATIVE SPACE`) and subtle `X = ±3.0` zone sub-dividers, smooth per-day height interpolation, 3D artifact stacks, curved similarity/lineage arcs, Crew Pawns, multi-hop ambient fading ghost filaments, live hover-to-peak 3D cyan beacon (`setHoverBeaconRepoId`), damped orbit/focus camera, and automatic 2.5D Canvas fallback.
- **Cockpit Workbench (`components/cockpit/`):** Fixed `100vh` operator layout governed by the **3-Family Zero-Word Visual Affordance Grammar** (Family A bordered actions/lenses, Family B flat borderless telemetry with hover tooltips, Family C uniform top-right `↗`/`↙`/`×`/`S·M·L`/`(i)` controls) and **3-Tier Soft Unfold** (`TopBar`, `HoloStage`, Tier 1 `TraceRibbon` & `PeakGlanceCard`, Tier 2 `MicroscopeRail`, `TracePlaylistRail`, `TraceDeck`, Physical Time-Machine `ActivityRiver`/`PulseWaveform`/`TimelineScrubber`, `TripartiteFlow`, and Glance-First `InfoPopover`). Supports `?obs=1` chrome-stripped 16:9 broadcast overlay and `?simulateOffline=1` honest degraded UI testing.
- **Public Hub, B&W Textbook & Builder (`pages/`, `components/site/`):** Light-first editorial surface + zero-chroma print-grade monochrome specs (`Landing`, `Field Guide`, `Handbook`, `OTel`, `Ontology`, `Builder`, `Guide`) with dark-mode toggle, show-before-copy blocks, real micro-video feature previews, and `promptGenerator.ts` consuming `shared/modules_catalog.json` in exact parity with `cli/holotopo_builder.py`.
