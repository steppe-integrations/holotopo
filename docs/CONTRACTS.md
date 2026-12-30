# HoloTopo Integration Contracts (v2.0)

This contract locks the shared boundaries between Backend/CLI, 14-Day Replay Dataset, 3D Cockpit, and Public Site/Builder so all tracks integrate cleanly without drift. For the complete v2.0 UI affordance grammar, 3-Tier Soft Unfold choreography, WebGL2 engine API, and `data-testid` contract matrix, see [`docs/UI-DISSECTION-V2.md`](UI-DISSECTION-V2.md).

## 1. Runtime Detection (Zero 404 Guarantee on Static Hosts)
- `frontend/index.html` ships with `<meta name="holotopo-runtime" content="static" />`.
- `backend/server.py` replaces that tag with `<meta name="holotopo-runtime" content="live" />` when serving `index.html` dynamically.
- Frontend runtime resolver (`frontend/src/api.ts`):
  1. `?mode=demo` or `?replay=1` -> `'static-demo'`
  2. `?mode=live` -> `'live'`
  3. `window.location.protocol === 'file:'` -> `'static-demo'`
  4. `<meta name="holotopo-runtime" content="live" />` -> `'live'`
  5. Vite dev (`import.meta.env.DEV`) on loopback -> `'live'`
  6. Otherwise (GitHub Pages, `vite preview`, static CDN) -> `'static-demo'` (**zero `/api/*` network calls**).

## 2. Routing Contract (Hash + Path + Query Compatible)
- Views: `'landing' | 'demo' | 'field-guide' | 'handbook' | 'otel' | 'ontology' | 'builder' | 'guide'`.
- URL parsing supports:
  - `?obs=1` -> immediately renders `'demo'` (3D Cockpit in chrome-stripped OBS overlay mode).
  - Hash routes: `#/` -> default, `#/demo` or `#/cockpit` -> `'demo'`, `#/field-guide` -> `'field-guide'`, `#/handbook` -> `'handbook'`, `#/otel` -> `'otel'`, `#/ontology` -> `'ontology'`, `#/builder` -> `'builder'`, `#/guide` -> `'guide'`, `#/landing` -> `'landing'`.
  - Pathname routes (when served by `backend/server.py`): `/demo`, `/cockpit`, `/field-guide`, `/handbook`, `/otel`, `/ontology`, `/builder`, `/guide`, `/landing`.
  - Query param override: `?view=landing|demo|field-guide|handbook|otel|ontology|builder|guide`.
- Default root `/` view:
  - In `'static-demo'` mode -> `'landing'` (Public Landing & Self-Tap Hub).
  - In `'live'` mode -> `'demo'` (Live 3D Cockpit directly over local workspace).

## 3. Clean `HudState` Schema (Zero Legacy Coupling)
- Clean public schema fields only (zero external private bridge or seat-coordinator fields):
  - `modules?: Record<string, boolean>` (from `holotopo.manifest.json`, defaults all true).
  - `OtelSpanSource = 'otlp_direct' | 'internal_scan'`.
  - `RiverTab = 'river' | 'flow' | 'workstreams' | 'snapshots' | 'ontology' | 'laps' | 'otel'`.
  - `TraceSourceFilter = 'all' | 'otel' | 'git_ms' | 'errors'`.

## 4. 14-Day Replay Dataset Contract (`frontend/public/demo-data/`)
- `./demo-data/timeline.json`:
  ```ts
  export interface DemoTimelineDay {
    dayIndex: number;       // 0..13
    dayNumber: number;      // 1..14
    dateLabel: string;      // "Day 01".."Day 14"
    isoDate: string;        // "2026-12-16".."2026-12-29"
    headline: string;
    eventNote: string;
    focusRepoId?: string;   // Primary owning peak illuminated by Pulse hover-to-peak 3D cyan beacon
    stateFile: string;      // "days/day-01.json".."days/day-14.json"
    healthPct: number;
    dirtyFiles: number;
    breachCount: number;
    activeFaultCount: number;
    otelSpans: number;
    traceHopCount: number;
  }

  export interface DemoTimelineManifest {
    schemaVersion: string;
    datasetKind: 'anonymized-statistical-topology-replay';
    disclaimer: string;
    estateName: string;
    spanDays: number;
    generatedAt: string;
    summary: {
      repoCount: number;
      westCount: number;
      eastCount: number;
      totalTraceHops: number;
      crewCount: number;
      faultEvents: number;
    };
    days: DemoTimelineDay[];
  }
  ```
- `./demo-data/days/day-01.json` .. `day-14.json`: complete `HudState` JSON payloads (normalized identically by `normalizeHudState`).
- Default loaded day on initial static demo entry: **Day 14** (`dayIndex: 13`), with seamless scrubbing across Days 1–14.

## 5. `CockpitView` Component Contract (`frontend/src/components/cockpit/CockpitView.tsx`)
Mounted inside `App.tsx`:
```ts
export type AppView =
  | 'landing'
  | 'demo'
  | 'field-guide'
  | 'handbook'
  | 'otel'
  | 'ontology'
  | 'builder'
  | 'guide';

export interface CockpitViewProps {
  runtimeMode: 'live' | 'static-demo';
  onNavigate: (view: AppView, query?: string) => void;
}
```
- `CockpitView` renders the full-height `100vh` v2.0 3D Cockpit workbench: Single-Horizon `48px` TopBar (with consolidated `Menu ▾` back to all 7 site views and `More ▾` utilities unless `?obs=1` is active), 3-Tier Soft Unfold (Tier 0 full-bleed war-table + Command Dock -> Tier 1 Floating Trace Ribbon / Floating Peak Glance Card -> Tier 2 Full Analytical Cockpit), and Physical Time-Machine Pulse. See [`docs/UI-DISSECTION-V2.md`](UI-DISSECTION-V2.md) for the locked `data-testid` and `HoloTerrainEngine` contract.
- In `'static-demo'` mode, `CockpitView` loads `./demo-data/timeline.json` + day JSONs, supports click-and-drag 14-day time scrubbing with hover-to-peak cyan beacon and top-center Rewind Anchor, supports honest simulated `3 AM` lock banner (clearly stating static replay mode with no backend writes), and makes **zero** `/api/*` HTTP calls.
- In `'live'` mode, `CockpitView` talks to `/api/*`, supports real `3 AM` HTTP 423 lock, snapshots, verdicts, fault drills, and 3-tier quarantine.

## 6. Canonical 16-Repo Fictional Estate (`Acme Software Factory`)
4 spatial zones flanking the `X = 0` meridian (`PRODUCT OFFERING · PRODUCTION LINE ◀ | ▶ R&D LAB · CREATIVE SPACE`, with subtle zone sub-dividers at `X = ±3.0`):
- **West — Product Offering (`product_offering`, outer ridge — 3):** `acme-storefront`, `acme-billing-api`, `acme-public-sdk`
- **West — Production Line (`production_line`, inner spine — 4):** `acme-orchestrator`, `acme-build-line` (Day 14 5-branch cap `BREACH`), `acme-qa-gate` (Day 14 active `policy_drift` `FAULT`), `acme-telemetry-bus` (Day 09 `stale_lease` resolved Day 10; clean spine Day 14)
- **East — R&D Lab (`rnd_lab`, inner frontier — 5):** `rnd-drift-probe` (Day 06 hygiene breach; Day 14 `.venv` leak + `stale_lease` `FAULT`), `rnd-telemetry-v2` (78% amber copy-fork of `acme-telemetry-bus` across meridian), `rnd-prompt-forge`, `rnd-model-bench`, `rnd-chaos-sim`
- **East — Creative Space (`creative_space`, outer ridge — 4):** `studio-shader-toy`, `studio-ui-sketch`, `studio-story-decks`, `studio-audio-synth`
- **Factory Crew (6):** `Forge-Bot` (Line Builder), `Sentinel` (QA Gatekeeper), `Scout` (R&D Researcher), `Vesper` (Product UI), `Kestrel` (SDK Contracts), `Lyra` (Creative Studio)
