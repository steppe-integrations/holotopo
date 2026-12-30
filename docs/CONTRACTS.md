# HoloTopo Integration Contracts (v1.0)

This contract locks the shared boundaries between Backend/CLI, 14-Day Replay Dataset, 3D Cockpit, and Public Site/Builder so all tracks integrate cleanly without drift.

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
- Views: `'landing' | 'demo' | 'builder' | 'guide'`.
- URL parsing supports:
  - `?obs=1` -> immediately renders `'demo'` (3D Cockpit in chrome-stripped OBS overlay mode).
  - Hash routes: `#/` -> default, `#/demo` or `#/cockpit` -> `'demo'`, `#/builder` -> `'builder'`, `#/guide` -> `'guide'`, `#/landing` -> `'landing'`.
  - Pathname routes (when served by `backend/server.py`): `/demo`, `/cockpit`, `/builder`, `/guide`, `/landing`.
  - Query param override: `?view=landing|demo|builder|guide`.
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
Exported by `cockpit-3d` and mounted by `site-builder-docs` inside `App.tsx`:
```ts
export type AppView = 'landing' | 'demo' | 'builder' | 'guide';

export interface CockpitViewProps {
  runtimeMode: 'live' | 'static-demo';
  onNavigate: (view: AppView) => void;
}
```
- `CockpitView` renders the full-height `100vh` 3D Cockpit workbench (with TopBar navigation pills back to `Landing`, `Builder`, `Guide` unless `?obs=1` is active!).
- In `'static-demo'` mode, `CockpitView` loads `./demo-data/timeline.json` + day JSONs, renders the **Multi-Day Historical Time Scrubber** bar cleanly inside the cockpit layout, supports honest simulated `3 AM` lock banner (clearly stating static replay mode with no backend writes), and makes **zero** `/api/*` HTTP calls.
- In `'live'` mode, `CockpitView` talks to `/api/*`, supports real `3 AM` HTTP 423 lock, snapshots, verdicts, fault drills, and 3-tier quarantine.

## 6. Canonical 16-Repo Fictional Estate (`Northwind Mesh`)
- **West (`GOVERNED CORE` — 7):** `atlas-kernel`, `ledger-api`, `mesh-router`, `schema-guard`, `trace-ingest`, `policy-engine`, `edge-gateway`
- **East (`EXPLORATORY R&D` — 9):** `shader-bench`, `synth-planner`, `drift-probe`, `vector-lab`, `pulse-sim`, `terrain-exp`, `graph-sketch`, `replay-forge`, `signal-weave`
- **Crew (6):** `Astra`, `Kestrel`, `Rowan`, `Bram`, `Talia`, `Nori`
