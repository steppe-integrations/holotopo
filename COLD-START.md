# HoloTopo — Cold-Start Orientation

Read this file first when joining the repository as a contributor or coding agent.

## 1. Core Invariants

1. **Zero-pip Python 3.10+ backend:** `backend/` and `cli/` use Python standard library only. Never add `pip` dependencies.
2. **Non-blocking Git probes:** Every `git` subprocess call MUST pass `GIT_OPTIONAL_LOCKS=0`.
3. **Observe by default & 3-tier safety:**
   - External workspaces enforce Tier-A Read-Only (`HTTP 403` on direct mutations).
   - `3 AM` mode enforces `HTTP 423 Locked` on every mutating backend endpoint.
   - Isolated edits belong in Tier-B Quarantine (`./sandbox/quarantine/<repo>`) with Tier-C diff export.
4. **Sacred Red discipline:** `#e5484d` is reserved strictly for active faults, guardrail breaches, and error spans — never decorative accents.
5. **Dual-surface CSS isolation & v2.0 3-Family Affordance Grammar:**
   - Public pages (`Landing`, `Field Guide`, `Handbook`, `OTel`, `Ontology`, `Builder`, `Guide`) run under `<html data-surface="site">` (`frontend/src/styles/site.css` + `textbook.css`).
   - The 3D Cockpit runs under `<html data-surface="cockpit">` (`frontend/src/styles/cockpit.css`) enforcing the 3-Family zero-word affordance contract (Family A bordered actions/lenses, Family B flat borderless telemetry + tooltips, Family C uniform top-right `↗`/`↙`/`×`/`S·M·L`/`(i)`) and 3-Tier Soft Unfold (see `docs/UI-DISSECTION-V2.md`).
6. **Zero 404 static hosting:** `frontend/index.html` ships with `<meta name="holotopo-runtime" content="static" />`. `backend/server.py` rewrites it to `content="live"` when serving dynamically. Static hosts (GitHub Pages, `vite preview`) load `./demo-data/` directly with zero `/api/*` requests.

## 2. Repository Map

| Path | Ownership / Role |
|---|---|
| `holotopo.py` | Top-level CLI entrypoint (`launch`, `setup`, `builder`, `seed`, `--version`) |
| `holotopo.manifest.json` | Tracked default manifest (never overwrite locally; use git-ignored `holotopo.local.json`) |
| `shared/modules_catalog.json` | Single source of truth for the 7 à la carte modules and 4 presets (shared by CLI + Web Builder) |
| `backend/` | Zero-pip HTTP server, Git collector, TF-IDF similarity, OTLP receiver, `progressFeed` adapter, quarantine, SQLite WAL store |
| `cli/holotopo_builder.py` | Headless CLI À La Carte Feature Configurator |
| `frontend/src/components/cockpit/` | v2.0 WebGL2 3D Cockpit: Single-Horizon TopBar, 3-Tier Soft Unfold (`TraceRibbon`, `PeakGlanceCard`, `MicroscopeRail`, `TraceDeck`), Physical Time-Machine Pulse & Glance-First `(i)` cards |
| `frontend/src/pages/` & `components/site/` | Public Landing Hub, Field Guide, B&W Textbook (`/handbook`, `/otel`, `/ontology`), À La Carte Builder, Interactive Guide |
| `frontend/public/demo-data/` | Anonymized 14-day **Acme Software Factory** 4-zone statistical topology replay (`timeline.json` + `days/day-01.json`..`day-14.json`) |
| `docs/` | `UI-DISSECTION-V2.md`, `CONTRACTS.md`, `ARCHITECTURE.md`, `EXTENDING.md`, `AGENT-ONBOARDING.md`, `SELF-HOSTING.md`, offline `GUIDE.html` |
| `tests/e2e/` | Playwright end-to-end tests covering live backend, static preview, builder, and offline guide |
| `scripts/audit_zero_leak.py` | Hygiene & zero-leak publish gate scanner |

## 3. Common Commands

```bash
# Run against seeded 16-repo sandbox (no Node.js required)
python3 holotopo.py

# Create git-ignored holotopo.local.json for your own repos
python3 holotopo.py setup

# Run Python unit tests (backend + CLI)
npm run test:backend
npm run test:cli

# Frontend development & build (requires Node.js 20+)
npm --prefix frontend install
npm run build
npm run preview

# Full verification gate (Python tests + frontend build + Playwright E2E + zero-leak audit)
npm run verify
```

## 4. Key Reference Docs

- [`docs/UI-DISSECTION-V2.md`](docs/UI-DISSECTION-V2.md) — v2.0 3-Family affordances, 3-Tier Soft Unfold, WebGL2 engine API & `data-testid` matrix
- [`docs/CONTRACTS.md`](docs/CONTRACTS.md) — Locked integration contracts & Acme Software Factory estate
- [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) — Component architecture and API routes
- [`docs/EXTENDING.md`](docs/EXTENDING.md) — OTLP and `progressFeed` JSON contracts
- [`DECISIONS.md`](DECISIONS.md) — Architectural rationale (ADRs)
