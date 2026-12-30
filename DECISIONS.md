# Architecture Decision Records (ADRs)

This log documents the key engineering decisions behind HoloTopo's runtime, safety posture, rendering engine, and modular distribution.

---

## ADR-001: Zero-Pip Python 3 Standard Library Backend

- **Status:** Accepted
- **Context:** Multi-repo developers and AI agents frequently run across locked-down laptops, air-gapped networks, and heterogeneous Python virtualenvs. Requiring `pip install` or compiling native extensions creates onboarding friction and dependency drift.
- **Decision:** Implement the entire backend HTTP server, Git collector, TF-IDF similarity scorer, OTLP/HTTP JSON receiver, progress feed adapter, quarantine manager, setup wizard, and CLI configurator strictly on Python 3.10+ standard library (`http.server`, `sqlite3`, `subprocess`, `urllib.request`, `json`, `argparse`).
- **Consequences:** Local launch takes seconds with zero virtualenv setup. Protobuf OTLP/gRPC is intentionally out of scope in core; OTLP/HTTP JSON (`POST /v1/traces`) is natively supported.

## ADR-002: Vanilla WebGL2 Terrain with Automatic 2.5D Fallback

- **Status:** Accepted
- **Context:** Heavy 3D scene-graph frameworks inflate bundle size and obscure shader/camera tuning. Meanwhile, remote VMs or restricted browsers occasionally lack WebGL2 acceleration.
- **Decision:** Render the holographic terrain, artifact stacks, 3D similarity arcs, Crew Pawns, and Trace Theatre comet trails with custom WebGL2 (`#version 300 es`) shaders and zero runtime 3D libraries, paired with an automatic 2.5D Canvas fallback when WebGL2 initialization is unavailable.
- **Consequences:** Small bundle size, crisp 60 fps rendering, deterministic camera focus, and graceful degradation everywhere.

## ADR-003: Observe-by-Default, 3-Tier Quarantine & Backend `3 AM` Lock

- **Status:** Accepted
- **Context:** Inspecting live repositories late at night or delegating triage to autonomous agents carries high accidental-mutation risk if safety is only a UI toggle.
- **Decision:**
  - Every Git probe runs read-only with `GIT_OPTIONAL_LOCKS=0`.
  - **Tier-A Read-Only:** External workspaces outside `./sandbox/repos` reject direct mutation endpoints with `HTTP 403`.
  - **`3 AM` Lock:** Backend-enforced mode returning `HTTP 423 Locked` on every mutating route while keeping read APIs and OTLP ingest operational.
  - **Tier-B Quarantine & Tier-C Diff Export:** Risky fixes clone into isolated `./sandbox/quarantine/<repo>` and export clean `git diff` + apply recipes rather than mutating source repositories directly.
  - **Non-Destructive Verdicts:** Verdict revisions append a new record citing `supersedes_id` instead of overwriting history.
- **Consequences:** Operators and agents can explore live multi-repo estates safely with `< 30 s` rollback.

## ADR-004: `<meta name="holotopo-runtime">` Static vs. Live Detection

- **Status:** Accepted
- **Context:** Probing `/api/health` on static hosts (GitHub Pages, `vite preview`, CDNs) generates ugly `404` console errors and breaks zero-error browser verification.
- **Decision:** Ship `frontend/index.html` with `<meta name="holotopo-runtime" content="static" />`. When `backend/server.py` serves `index.html` dynamically, it rewrites the tag to `content="live"`. The frontend checks query overrides (`?mode=demo`, `?mode=live`), `file:`, the meta tag, and Vite DEV loopback before deciding runtime mode.
- **Consequences:** Static hosts run 100% client-side with zero `/api/*` network requests, while local Python launches switch immediately to live telemetry.

## ADR-005: Native OTLP/HTTP JSON Ingest & Trace Theatre

- **Status:** Accepted
- **Context:** Teams using OpenTelemetry across microservices and AI agents should not need a custom proprietary SDK just to watch traces flow across repositories.
- **Decision:** Expose standard OTLP/HTTP JSON ingestion at `POST /v1/traces`, persist spans in a bounded SQLite WAL ring buffer, map spans to workspace repositories via `repo.id` / `resource_key` / `service.name`, and replay chronological cross-repo hops in Key `6` Trace Theatre.
- **Consequences:** Any standard OTel SDK or `curl` smoke test streams directly into the 3D terrain.

## ADR-006: Generic Read-Only `progressFeed` JSON Adapter

- **Status:** Accepted
- **Context:** Multi-agent orchestrators and engineering teams track workstreams in different tools. Hardcoding one vendor or private API creates coupling and breaks open-source portability.
- **Decision:** Support an opt-in, disabled-by-default HTTP JSON adapter (`progressFeed.url`) with a documented generic schema (`agents`, `sections`, `jobs`) plus declarative `threadRepoMap` mapping. When unreachable, degrade honestly (`connected: false`, `status: "offline"`).
- **Consequences:** Zero vendor lock-in and truthful offline indicators.

## ADR-007: Pure-Stdlib TF-IDF + Jaccard Structural Similarity

- **Status:** Accepted
- **Context:** Detecting duplicate scaffolds and copy-forked repositories typically pulls in embedding models or GPU dependencies.
- **Decision:** Compute file-tree, manifest, and identifier structural fingerprints using pure-Python TF-IDF cosine + Jaccard similarity, surfacing configurable link (`0.14`) and copy-fork (`0.72`) thresholds as 3D arcs (`5 Links`).
- **Consequences:** Deterministic, inspectable kinship scores with 0 MiB GPU usage.

## ADR-008: Anonymized Statistical 14-Day Replay Dataset (Acme Software Factory)

- **Status:** Accepted (Updated v2.0)
- **Context:** Visitors need an immediately compelling, realistic 3D demo on GitHub Pages without exposing any private repository names, commit messages, authors, or source files.
- **Decision:** Project aggregate numeric activity rhythms onto the fictional 16-repository **Acme Software Factory** estate spanning 4 spatial zones (`Product Offering`, `Production Line`, `R&D Lab`, `Creative Space`) and 6 Factory Crew members (`Forge-Bot`, `Sentinel`, `Scout`, `Vesper`, `Kestrel`, `Lyra`) across 14 snapshots (`frontend/public/demo-data/days/day-01.json`..`day-14.json`), gated by `scripts/audit_zero_leak.py`.
- **Consequences:** Visitors scrub real burst-and-recovery topography across all 4 factory zones over 14 days with zero private data leakage.

## ADR-009: Single Shared À La Carte Module Catalog (Web + CLI Parity)

- **Status:** Accepted
- **Context:** Maintaining separate feature lists in documentation, a web configurator, and a CLI tool guarantees drift.
- **Decision:** Define all 7 modules, 4 presets, prerequisites, manifest patches, media paths, and step prompts once in `shared/modules_catalog.json`, consumed directly by both `cli/holotopo_builder.py` and `frontend/src/pages/BuilderPage.tsx`.
- **Consequences:** Exact parity between browser and headless terminal rollout packs.

## ADR-010: v2.0 3-Family Zero-Word Affordances & 3-Tier Soft Unfold

- **Status:** Accepted
- **Context:** Dense cockpit toolbars with duplicate triggers (`Pulse`, `Radar`, `Trace`, `(i)`), boxed read-only stat cards, and immediate full-grid side rails force operators to parse chrome before reading the 3D terrain.
- **Decision:** Lock the v2.0 Cockpit grammar in [`docs/UI-DISSECTION-V2.md`](docs/UI-DISSECTION-V2.md):
  - **Single-Horizon `48px` TopBar** with consolidated `Menu ▾` and `More ▾` dropdowns (`<= 14` Frame-0 buttons, `0px` horizontal overflow at `1440×900`, `0` duplicate triggers).
  - **Strict 3-Family Visual Affordances:** Family A bordered interactive actions/lenses (`1 Weariness`, `2 Build-Up`, `3 Factory Zones`, `4 Similarity`, `5 Links`, `6 Trace`, conditional Sacred Red `3 ALERTS`), Family B borderless read-only telemetry readouts (`HLTH`, `OTEL`) with immediate hover tooltips naming metric and source, and Family C uniform top-right `↗`/`↙`/`×`/`S·M·L`/`(i)` controls.
  - **3-Tier Soft Unfold:** Tier 0 full-bleed 3D war-table (~95% open map) with 3–4 multi-hop ambient ghost filaments -> Tier 1 floating glass (`Floating Trace Ribbon` / `Floating Peak Glance Card`, ~85% open map, zero canvas resize) -> Tier 2 full analytical panes (`Trace Theatre`, `MicroscopeRail`, Physical Time-Machine `Pulse` with hover-to-peak 3D cyan beacon and click-and-drag time fader).
  - **Glance-First `(i)` Cards:** Compact `340px` zero-scrollbar popover (3 lines + single collapsed `▸ Customize & Source Code` foldout).
- **Consequences:** First-time visitors and 3 AM operators distinguish clickable controls from read-only telemetry instantaneously and step smoothly between glance, recap, rewind, and deep inspection.
