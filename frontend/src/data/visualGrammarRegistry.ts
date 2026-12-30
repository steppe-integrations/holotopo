// Canonical registry powering BOTH every inline (i) cockpit decoder popover
// AND the meta Field Guide overview (#/field-guide). Single source of truth.

export type GrammarTopicId =
  | 'trace'
  | 'elevation'
  | 'geography'
  | 'drapes'
  | 'plinths'
  | 'links'
  | 'pulse'
  | 'safety';

export interface GrammarTopic {
  id: GrammarTopicId;
  order: number;
  eyebrow: string;
  title: string;
  humanStrength: string;
  whatYouSee: string;
  whyItMatters: string;
  howToTraceOrUse: string[];
  baseConfig: Array<{ key: string; defaultVal: string; note: string }>;
  repoLinks: Array<{ label: string; path: string; url: string }>;
  customizePrompt: string;
}

const REPO_BLOB_BASE = 'https://github.com/steppe-integrations/holotopo/blob/main';

export const VISUAL_GRAMMAR_TOPICS: Record<GrammarTopicId, GrammarTopic> = {
  trace: {
    id: 'trace',
    order: 1,
    eyebrow: '01 · MOTION & CHRONOLOGY',
    title: 'Flowing Trace Comets & Chronological Hops',
    humanStrength: 'Motion perception — your eye tracks movement across space effortlessly without reading log timestamps.',
    whatYouSee:
      'A glowing gold-to-cyan (or Sacred Red on error) ballistic comet arches from an Origin peak to a Destination peak, leaving a guide arc and landing halo.',
    whyItMatters:
      'Each hop is a real chronological event — an OpenTelemetry span (POST /v1/traces) linked by W3C traceparent or a timestamped Git commit/milestone. When an agent or RPC crosses repositories, the comet physically jumps the valley so you see handoffs and error cascades at a glance.',
    howToTraceOrUse: [
      'Origin (warm amber ring) -> Destination (cyan halo, or Sacred Red on ERROR/fault) shows direction in time.',
      'Click any glowing arc in mid-air (or press 6) to unpack the full chronological playlist and split Origin -> Destination deck.',
      'Use Space to pause/resume, Left/Right arrows to step hop-by-hop, and 24h / 7d / ALL + OTEL / ERRORS filters to narrow the timeframe.',
      'Click "Inspect repo" in the Trace Deck to trace a hop straight back to its OTLP spans, guardrails, and Git branches.',
    ],
    baseConfig: [
      { key: 'otel.enabled', defaultVal: 'true', note: 'Native OTLP/HTTP JSON receiver at POST /v1/traces' },
      { key: 'TRACE_BASE_HOP_SEC', defaultVal: '2.1s (0.5x–4x)', note: 'Base flight duration per chronological hop' },
      { key: 'ambientTrace', defaultVal: 'on by default', note: 'Flows softly over the full map; click arc to unpack chronology' },
    ],
    repoLinks: [
      {
        label: 'backend/otel.py (OTLP ingest)',
        path: 'backend/otel.py',
        url: `${REPO_BLOB_BASE}/backend/otel.py`,
      },
      {
        label: 'traceTheatre.ts (hop sequencing)',
        path: 'frontend/src/utils/traceTheatre.ts',
        url: `${REPO_BLOB_BASE}/frontend/src/utils/traceTheatre.ts`,
      },
      {
        label: 'holoTerrainEngine.ts (comet & arc shader)',
        path: 'frontend/src/engine/holoTerrainEngine.ts',
        url: `${REPO_BLOB_BASE}/frontend/src/engine/holoTerrainEngine.ts`,
      },
    ],
    customizePrompt:
      'Read visual-grammar.md and frontend/src/utils/traceTheatre.ts. Customize HoloTopo Trace Theatre so it prioritizes our custom OTLP service.name mapping and highlights latency > 500ms hops in warm amber while keeping Sacred Red strictly on ERROR spans.',
  },

  elevation: {
    id: 'elevation',
    order: 2,
    eyebrow: '02 · RELIEF & CONTOURS',
    title: 'Peak Elevation & Topographic Contours',
    humanStrength: '3D silhouette & horizon scanning — tall peaks pop out of a calm terrain in under 250ms.',
    whatYouSee:
      'Every repository sits atop a smooth Gaussian landform ringed by anti-aliased topographic contour lines. Calm, clean repos stay low plateaus; pressured repos swell into broad ridges.',
    whyItMatters:
      'Height encodes cumulative operational weight: uncommitted dirty files, branch/worktree sprawl, guardrail weariness, active faults, and blocked crew work. When you clean up a repo or resolve a fault, its mountain physically settles back down.',
    howToTraceOrUse: [
      'Tall peak + warm amber shoulders = high physical build-up (dirty files, branches, worktrees), even if guardrails still pass.',
      'Tall peak + Sacred Red summit cap = active guardrail breach, lease fault, or OTLP ERROR span.',
      'Switch to Key 2 (Build-Up) to isolate pure Git entropy height/color independent of faults.',
    ],
    baseConfig: [
      { key: 'elevation range', defaultVal: '0.30 .. 1.53', note: 'Soft-knee sculpted height (clean plateau -> peak massif)' },
      { key: 'Gaussian sigma', defaultVal: '0.66 .. 0.88', note: 'Broad elevation-coupled shoulders so adjacent repos connect' },
      { key: 'contourFreq', defaultVal: '12.0 isolines', note: 'fwidth() anti-aliased minor + major contour lines' },
    ],
    repoLinks: [
      {
        label: 'backend/collector.py (elevation math)',
        path: 'backend/collector.py',
        url: `${REPO_BLOB_BASE}/backend/collector.py`,
      },
      {
        label: 'terrainShaders.ts (contours & lighting)',
        path: 'frontend/src/engine/terrainShaders.ts',
        url: `${REPO_BLOB_BASE}/frontend/src/engine/terrainShaders.ts`,
      },
    ],
    customizePrompt:
      'Read visual-grammar.md and backend/collector.py. Customize the elevation formula in HoloTopo so open PR age and CI failure count contribute to peak height, while preserving the 0.22..1.95 range and Sacred Red gating.',
  },

  geography: {
    id: 'geography',
    order: 3,
    eyebrow: '03 · SPATIAL MEMORY',
    title: 'Fixed Coordinates & West / East Meridian',
    humanStrength: 'Spatial landmark memory — once a repo owns a fixed spot on the map, you never have to re-read its name.',
    whatYouSee:
      'A glowing glass meridian line at X = 0 splits the terrain into West (Governed Core, cool emerald-cyan) and East (Exploratory R&D, twilight indigo-violet).',
    whyItMatters:
      'Flat tables reshuffle every time you sort them, forcing your brain to re-read every row. HoloTopo assigns deterministic (x, z) coordinates from structural similarity and governance markers so your peripheral vision recognizes which repo moved.',
    howToTraceOrUse: [
      'West Ridge (X < 0) holds repos declaring governance markers (SPEC.md, CHARTER.md, DECISIONS.md, AGENTS.md, or holotopo.manifest.json).',
      'East Ridge (X > 0) holds prototypes, spikes, and exploratory R&D workspaces.',
      'Use the ALL / BREACHED / ONTOLOGY / R&D filter pills to dim non-matching terrain without ever moving a single coordinate.',
    ],
    baseConfig: [
      { key: 'topography.westTerritoryLabel', defaultVal: 'GOVERNED CORE', note: 'Customizable West ridge label in holotopo.local.json' },
      { key: 'topography.eastTerritoryLabel', defaultVal: 'EXPLORATORY R&D', note: 'Customizable East ridge label in holotopo.local.json' },
      { key: 'ontologyMarkers[]', defaultVal: '6 marker files', note: 'Presence promotes a repo across the meridian to West' },
    ],
    repoLinks: [
      {
        label: 'backend/similarity.py (deterministic layout)',
        path: 'backend/similarity.py',
        url: `${REPO_BLOB_BASE}/backend/similarity.py`,
      },
      {
        label: 'holotopo.manifest.json (territory config)',
        path: 'holotopo.manifest.json',
        url: `${REPO_BLOB_BASE}/holotopo.manifest.json`,
      },
    ],
    customizePrompt:
      'Read visual-grammar.md and holotopo.manifest.json. Write a git-ignored holotopo.local.json that renames West/East territories to PRODUCTION SERVICES and SANDBOX LABS and uses CODEOWNERS + SERVICE.yaml as our West ontology markers.',
  },

  drapes: {
    id: 'drapes',
    order: 4,
    eyebrow: '04 · EARNED COLOR',
    title: '4 Scientific Drapes & Sacred Red Discipline',
    humanStrength: 'Pre-attentive color contrast — one glance separates normal churn from genuine emergencies.',
    whatYouSee:
      'Keys 1–4 repaint the exact same 3D topography instantaneously without moving the camera: 1 Weariness, 2 Build-Up, 3 Ontology / R&D, and 4 Similarity Clusters.',
    whyItMatters:
      'Most dashboards cry wolf with red badges everywhere. In HoloTopo, Sacred Red (#e5484d) is strictly earned: it ONLY fires on real guardrail breaches, active lease faults, or OTLP ERROR spans. High churn stays warm amber until a rule actually breaks.',
    howToTraceOrUse: [
      'Key 1 (Weariness): Default health & fault view — emerald/indigo valleys, warm ochre buildup, Sacred Red strictly on breaches/faults.',
      'Key 2 (Build-Up): Basalt -> brass -> alabaster gold showing uncommitted files, extra branches, and worktrees.',
      'Key 3 (Ontology / R&D): West Core brightens with evidenced engineering practices vs. East R&D.',
      'Key 4 (Similarity): Paints all 6 structural TF-IDF kinship clusters across the terrain.',
    ],
    baseConfig: [
      { key: 'Sacred Red (#e5484d)', defaultVal: 'breach | fault | OTLP ERR', note: 'Never triggered by dirty files alone' },
      { key: 'uDrapeMode', defaultVal: '0..3 (Keys 1–4)', note: 'Zero-latency GPU shader switch; coordinates stay frozen' },
      { key: '3 AM dimming (uDim3am)', defaultVal: '0.76 luminance', note: 'Low-glare warm posture paired with HTTP 423 write lock' },
    ],
    repoLinks: [
      {
        label: 'terrainShaders.ts (all 4 GLSL palettes)',
        path: 'frontend/src/engine/terrainShaders.ts',
        url: `${REPO_BLOB_BASE}/frontend/src/engine/terrainShaders.ts`,
      },
      {
        label: 'visual-grammar.md (full color spec)',
        path: 'frontend/public/visual-grammar.md',
        url: `${REPO_BLOB_BASE}/frontend/public/visual-grammar.md`,
      },
    ],
    customizePrompt:
      'Read visual-grammar.md and frontend/src/engine/terrainShaders.ts. Customize Drape 4 (Similarity) cluster colors to match our 4 product domains while preserving Sacred Red (#e5484d) exclusivity and 3 AM dimming.',
  },

  plinths: {
    id: 'plinths',
    order: 5,
    eyebrow: '05 · PHYSICAL METRICS',
    title: 'Plinths, 4 Physical Stacks & Crew Pawns',
    humanStrength: 'Physical volume & grouping — stacked blocks feel heavier than a tiny number in a table cell.',
    whatYouSee:
      'Atop every peak sits a translucent stepped glass plinth inside an outer parcel border (solid on West Core, dashed on East R&D) holding 4 miniature 3D stacks plus standing Crew Pawns.',
    whyItMatters:
      'You can read a repository’s local Git hygiene before clicking it: see branch/worktree crates piling up, dirty slabs stacking, or active AI agents standing on the shoulder.',
    howToTraceOrUse: [
      'Titanium crates (back-left): Local worktrees & branches (top crate turns Sacred Red if branches exceed cap > 3).',
      'Ochre slabs (front-left): Uncommitted dirty files & artifact leaks (turns Sacred Red on tracked .venv / artifact breach).',
      'Teal discs (back-right): Unpushed commits & trunk staleness.',
      'Emerald spire (front-right) + Standing pawns (right shoulder): Commit milestones & active/recent AI or human crew.',
      'Click ANY individual stack or pawn to open the Microscope straight to that metric.',
    ],
    baseConfig: [
      { key: 'branchCap', defaultVal: '<= 3 branches', note: 'Exceeding cap turns top worktree crate Sacred Red' },
      { key: 'hygieneForbidden', defaultVal: '.venv, node_modules, __pycache__', note: 'Tracked build artifacts trigger Sacred Red breach' },
      { key: 'crew pawns', defaultVal: 'up to 4 + "+N" badge', note: 'Emerald = active, Cyan = recent, Slate = idle' },
    ],
    repoLinks: [
      {
        label: 'holoTerrainEngine.ts (plinths & 4 stacks)',
        path: 'frontend/src/engine/holoTerrainEngine.ts',
        url: `${REPO_BLOB_BASE}/frontend/src/engine/holoTerrainEngine.ts`,
      },
      {
        label: 'terrainMath.ts (3D projection & hit-tests)',
        path: 'frontend/src/engine/terrainMath.ts',
        url: `${REPO_BLOB_BASE}/frontend/src/engine/terrainMath.ts`,
      },
    ],
    customizePrompt:
      'Read visual-grammar.md and frontend/src/engine/holoTerrainEngine.ts. Add a custom hover reticle metric for open security advisories on each plinth while keeping the reticle strictly 2 lines.',
  },

  links: {
    id: 'links',
    order: 6,
    eyebrow: '06 · STRUCTURAL KINSHIP',
    title: '3D Connecting Arcs & Pure-Stdlib Similarity (Key 5)',
    humanStrength: 'Spatial webbing & proximity — curved bridges instantly reveal hidden forks and cross-repo coupling.',
    whatYouSee:
      'Pressing 5 (Links) — or selecting a repo — spans glowing 3D curved ribbons between related peaks across the landscape.',
    whyItMatters:
      'Multi-repo estates quietly accumulate copy-pasted utilities and shadow forks. HoloTopo computes TF-IDF cosine + structural Jaccard similarity in pure Python stdlib (0 GPU, 0 pip) so duplicate repos glow with amber copy-fork arcs automatically.',
    howToTraceOrUse: [
      'Glacial cyan ribbons: Declared parent/child lineage links.',
      'Teal / violet ribbons: Structural code similarity >= 0.14.',
      'Bright warm amber ribbons: High-overlap copy-fork warnings >= 0.72 (e.g., replay-forge <-> trace-ingest).',
      'Combine Key 4 (Similarity drape) + Key 5 (Links) to audit duplicate code across your whole workspace.',
    ],
    baseConfig: [
      { key: 'topography.similarityThreshold', defaultVal: '0.14', note: 'Minimum blended TF-IDF/Jaccard score for teal arcs' },
      { key: 'topography.copyForkThreshold', defaultVal: '0.72', note: 'Threshold that escalates an arc to bright amber copy-fork' },
      { key: 'similarity blend', defaultVal: '80% TF-IDF / 20% Jaccard', note: 'Runs 100% locally in pure Python 3 stdlib' },
    ],
    repoLinks: [
      {
        label: 'backend/similarity.py (TF-IDF + Jaccard)',
        path: 'backend/similarity.py',
        url: `${REPO_BLOB_BASE}/backend/similarity.py`,
      },
      {
        label: 'holoTerrainEngine.ts (3D arc ribbons)',
        path: 'frontend/src/engine/holoTerrainEngine.ts',
        url: `${REPO_BLOB_BASE}/frontend/src/engine/holoTerrainEngine.ts`,
      },
    ],
    customizePrompt:
      'Read visual-grammar.md and backend/similarity.py. Tune similarityThreshold to 0.22 and copyForkThreshold to 0.68 in holotopo.local.json and exclude generated protobuf directories from tokenization.',
  },

  pulse: {
    id: 'pulse',
    order: 7,
    eyebrow: '07 · TEMPORAL RHYTHM',
    title: 'Activity Pulse Waveform & 14-Day Scrubber',
    humanStrength: 'Pattern & rhythm recognition — spikes, bursts, and calm valleys read in one glance along a waveform.',
    whatYouSee:
      'A smooth emerald spline traces estate churn/commits, a dashed cyan line tracks OTLP spans, emerald diamonds mark milestones, tall Sacred Red needles mark breach/fault intervals, and a hatched gutter previews the near horizon.',
    whyItMatters:
      'A single snapshot hides whether a repo is recovering or spiraling. Scrubbing the Pulse curve or clicking any day 01–14 morphs the 3D peaks smoothly through time so you see bursts rise, faults flare, and fixes settle.',
    howToTraceOrUse: [
      'Hover anywhere along the Pulse curve to scrub exact metrics without leaving the 3D view.',
      'Click any point on the curve (or Day 01–14 below it) to jump the 3D landscape to that moment; hit ▶ 14d to watch the estate breathe.',
      'Switch tabs inside the Activity River dock to inspect Crew Tripartite Flow, Workstreams, OTel Waterfall, Snapshots, Ontology Coverage, or Readiness Laps.',
    ],
    baseConfig: [
      { key: 'curve interpolation', defaultVal: 'Fritsch-Carlson cubic', note: 'Monotone spline — zero false overshoot below baseline' },
      { key: 'history / horizon split', defaultVal: '86% past / 14% horizon', note: 'Hatched right gutter flags active breach carry-over' },
      { key: 'dock detents', defaultVal: 'Compact | Std | Tall', note: 'Collapsed by default until you open Pulse or click a trace arc' },
    ],
    repoLinks: [
      {
        label: 'PulseWaveform.tsx (monotone spline)',
        path: 'frontend/src/components/cockpit/PulseWaveform.tsx',
        url: `${REPO_BLOB_BASE}/frontend/src/components/cockpit/PulseWaveform.tsx`,
      },
      {
        label: 'ActivityRiver.tsx (multi-lens dock)',
        path: 'frontend/src/components/cockpit/ActivityRiver.tsx',
        url: `${REPO_BLOB_BASE}/frontend/src/components/cockpit/ActivityRiver.tsx`,
      },
    ],
    customizePrompt:
      'Read visual-grammar.md and frontend/src/components/cockpit/PulseWaveform.tsx. Add a third optional toggleable line for CI deployment events using our webhook JSON feed while keeping single-fill visual clarity.',
  },

  safety: {
    id: 'safety',
    order: 8,
    eyebrow: '08 · BOUNDED SAFETY',
    title: 'Observe-by-Default, 3 AM Lock & 3-Tier Quarantine',
    humanStrength: 'Calm trust under fatigue — you can inspect, click, and explore freely at 3 AM knowing nothing mutates by accident.',
    whatYouSee:
      'Observe posture by default (0 writes on scans/clicks), a 1-click 3 AM Lock toggle that dims screen glare and rejects all mutations with HTTP 423 Locked, and Tier-A/B/C Quarantine in the Plot Microscope.',
    whyItMatters:
      'Observability tools should never silently alter your Git repos. External workspaces mount read-only (Tier A, HTTP 403 on direct writes); optional fixes run only inside isolated --no-hardlinks Quarantine clones (Tier B) and export clean git diffs (Tier C).',
    howToTraceOrUse: [
      'Click 3 AM in the top bar for low-glare read-only triage (HTTP 423 enforced by backend; previewed honestly in static demo mode).',
      'In live local mode, external repos stay untouched while Quarantine clones into sandbox/quarantine/<repo> and exports a reviewable patch.',
      'Disconnected collectors show explicit OFFLINE + ctx ? placeholders — never fabricated ONLINE badges or coerced zeros.',
    ],
    baseConfig: [
      { key: 'default posture', defaultVal: 'Observe (read-only)', note: 'All git probes run with GIT_OPTIONAL_LOCKS=0' },
      { key: '3 AM Lock', defaultVal: 'HTTP 423 Locked', note: 'Blocks every mutating endpoint while OTLP ingest stays active' },
      { key: 'Tier A / B / C', defaultVal: '403 -> isolated clone -> diff', note: 'Zero direct edits to external source repos' },
    ],
    repoLinks: [
      {
        label: 'backend/quarantine.py (Tier B/C isolation)',
        path: 'backend/quarantine.py',
        url: `${REPO_BLOB_BASE}/backend/quarantine.py`,
      },
      {
        label: 'backend/server.py (HTTP 423 & path jail)',
        path: 'backend/server.py',
        url: `${REPO_BLOB_BASE}/backend/server.py`,
      },
    ],
    customizePrompt:
      'Read visual-grammar.md and backend/quarantine.py. Add a custom safe quarantine remediation recipe that adds our standard .editorconfig and SECURITY.md inside the isolated Tier-B clone and exports a Tier-C git diff.',
  },
};

export const VISUAL_GRAMMAR_LIST: GrammarTopic[] = Object.values(VISUAL_GRAMMAR_TOPICS).sort(
  (a, b) => a.order - b.order
);
