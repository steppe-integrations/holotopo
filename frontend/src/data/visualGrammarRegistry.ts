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
  glanceWhat: string;
  glanceWhy: string;
  glanceTry: string;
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
    humanStrength:
      'Motion perception — your eye tracks movement across space effortlessly without reading log timestamps.',
    glanceWhat:
      'Moving light shows collaboration and local interaction crossing between repos in time order (red when an alert tripped).',
    glanceWhy:
      'Lets you follow live handoffs and local service calls across your workspace without digging through log timestamps.',
    glanceTry:
      'Click any moving arc (or press 6) to open the synchronized Trace Playlist on the right and the Origin -> Destination Trace Deck below.',
    whatYouSee:
      'A glowing gold-to-cyan (or Sacred Red on error) ballistic comet arches from an Origin peak to a Destination peak while 2–3 prior hops linger as fading ghost filaments across the factory floor.',
    whyItMatters:
      'Each hop is a real chronological event — an OpenTelemetry span (POST /v1/traces) linked by W3C traceparent or a timestamped Git commit, milestone, or crew handoff. When traffic crosses between repos like acme-telemetry-bus and acme-qa-gate, the comet physically jumps the valley so you spot cascades at a glance.',
    howToTraceOrUse: [
      'Origin (warm amber ring) -> Destination (cyan halo, or Sacred Red on ERROR/fault) shows direction in time.',
      'Click any glowing filament (or press 6) to enter Trace Theatre with the docked right Trace Playlist, bottom Origin -> Destination Trace Deck, and 24h / 7d / ALL + OTEL / ERRORS filters.',
      'Use Space to pause/resume, Left/Right arrows to step hop-by-hop (0.5x–4x speed), and Inspect to jump straight to spans, guardrails, and Git branches.',
      'Press Esc (or Exit Trace) to restore the 3-tab Radar rail and bottom 4-lens Activity River.',
    ],
    baseConfig: [
      { key: 'otel.enabled', defaultVal: 'true', note: 'Native OTLP/HTTP JSON receiver at POST /v1/traces' },
      { key: 'TRACE_BASE_HOP_SEC', defaultVal: '2.1s (0.5x–4x)', note: 'Base flight duration per chronological hop' },
      { key: 'ambientTrace', defaultVal: '3–4 ghost filaments', note: 'Soft multi-hop trails over the map; click any arc or press 6 for Trace Theatre' },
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
        label: 'holoTerrainEngine.ts (comet & ghost filaments)',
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
    humanStrength:
      '3D silhouette & horizon scanning — tall peaks pop out of a calm terrain in under 250ms.',
    glanceWhat:
      'Height encodes volume — quiet repos stay low and flat while active work, uncommitted files, and extra branches rise into taller hills.',
    glanceWhy:
      'Lets you spot where volume is concentrating (like acme-build-line, acme-qa-gate, or rnd-drift-probe) in a single glance.',
    glanceTry:
      'Click any hill (or Watchlist card) to open Peak Microscope on the right and highlight its curve below; press 2 (Volume) to focus purely on volume.',
    whatYouSee:
      'Every repository sits atop a smooth Gaussian landform ringed by anti-aliased topographic contour lines. Calm, clean repos stay low plateaus; pressured repos swell into broad ridges.',
    whyItMatters:
      'Height encodes cumulative operational weight: uncommitted dirty files, branch/worktree sprawl, guardrail weariness, active faults, and blocked crew work. When you clean up a repo like rnd-drift-probe or resolve a fault on acme-qa-gate, its mountain physically settles back down.',
    howToTraceOrUse: [
      'Tall peak + warm amber shoulders = high physical build-up (dirty files, branches, worktrees), even if guardrails still pass.',
      'Tall peak + Sacred Red summit cap = active guardrail breach, lease fault, or OTLP ERROR span.',
      'Click any peak to drill into Peak Microscope on the right rail (and spotlight its dashed curve in the Activity River); double-click or press F for close-up; press 2 (Volume) to isolate pure Git entropy height.',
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
    title: 'Fixed Coordinates & 4-Zone Factory Spectrum',
    humanStrength:
      'Spatial landmark memory — once a repo owns a fixed spot on the map, you never have to re-read its name.',
    glanceWhat:
      'Four fixed zones run left to right: Product & Production on the left; R&D Lab & Creative Space on the right.',
    glanceWhy:
      'Every repo keeps the exact same spot on the map, so you recognize what moved before reading a single label.',
    glanceTry:
      'Press 3 (Zones) to color each zone, or use the top-left ALL / ALERTS / PROD / R&D filter pills to dim other areas without moving any hills.',
    whatYouSee:
      'A glowing glass meridian at X = 0 divides the Acme Software Factory into West Production (Product Offering outer ridge + Production Line inner spine) and East Exploration (R&D Lab inner frontier + Creative Space outer ridge), with subtle floor lines at X = ±3.0.',
    whyItMatters:
      'Flat tables reshuffle every time you sort them, forcing your brain to re-read every row. HoloTopo assigns deterministic (x, z) coordinates from governance markers and structural similarity so your spatial memory locks onto each zone.',
    howToTraceOrUse: [
      'West Outer (Product Offering): Customer-facing repos like acme-storefront, acme-billing-api, and acme-public-sdk.',
      'West Inner (Production Line): Core governed spine (acme-orchestrator, acme-build-line, acme-telemetry-bus, acme-qa-gate).',
      'East Inner (R&D Lab) & East Outer (Creative Space): Experimental harnesses (rnd-drift-probe, rnd-telemetry-v2) and visual prototypes (studio-shader-toy, studio-ui-sketch).',
      'Use the inline top-left TOPOGRAPHY filter pills (ALL / ALERTS / PROD / R&D) to dim non-matching terrain while keeping every coordinate frozen.',
    ],
    baseConfig: [
      { key: 'westTerritoryLabel', defaultVal: 'PRODUCTION & PRODUCT', note: 'Product Offering (x <= -3) + Production Line (-3 < x < 0)' },
      { key: 'eastTerritoryLabel', defaultVal: 'R&D LAB & CREATIVE', note: 'R&D Lab (0 < x <= 3) + Creative Space (x > 3)' },
      { key: 'ontologyMarkers[]', defaultVal: '6 marker files', note: 'SPEC/CHARTER/DECISIONS/AGENTS markers promote repos West' },
    ],
    repoLinks: [
      {
        label: 'backend/similarity.py (deterministic layout)',
        path: 'backend/similarity.py',
        url: `${REPO_BLOB_BASE}/backend/similarity.py`,
      },
      {
        label: 'holotopo.manifest.json (4-zone config)',
        path: 'holotopo.manifest.json',
        url: `${REPO_BLOB_BASE}/holotopo.manifest.json`,
      },
    ],
    customizePrompt:
      'Read visual-grammar.md and holotopo.manifest.json. Write a git-ignored holotopo.local.json that maps our 4 factory zones and uses CODEOWNERS + SERVICE.yaml as our West production markers.',
  },

  drapes: {
    id: 'drapes',
    order: 4,
    eyebrow: '04 · EARNED COLOR',
    title: '4 Spatial Lenses & Sacred Red Discipline',
    humanStrength:
      'Pre-attentive color contrast — one glance separates normal churn from genuine emergencies.',
    glanceWhat:
      'Keys 1–4 repaint the same map instantly: 1 Health, 2 Volume, 3 Zones, 4 Similar.',
    glanceWhy:
      'Red only fires when an alert is tripped — high volume stays warm amber so real alerts stand out immediately.',
    glanceTry:
      'Tap keys 1, 2, 3, and 4 in order to compare health, volume, zones, and similar code without moving the camera.',
    whatYouSee:
      'Keys 1–4 repaint the exact same 3D topography instantaneously without moving the camera: 1 Health, 2 Volume, 3 Zones, and 4 Similar.',
    whyItMatters:
      'Most dashboards cry wolf with red badges everywhere. In HoloTopo, Sacred Red (#e5484d) is strictly earned: it ONLY fires on real guardrail breaches, active lease faults, or OTLP ERROR spans. High churn stays warm amber until a rule actually breaks.',
    howToTraceOrUse: [
      'Key 1 (Health): Default health & alert view — emerald/indigo valleys, warm ochre buildup, Sacred Red strictly on breaches/faults.',
      'Key 2 (Volume): Basalt -> brass -> alabaster gold showing uncommitted files, extra branches, and worktrees.',
      'Key 3 (Zones): Differentiates Product Offering (emerald-teal), Production Line (cyan), R&D Lab (indigo), and Creative Space (amethyst).',
      'Key 4 (Similar): Paints structural TF-IDF kinship clusters across the terrain.',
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
      'Read visual-grammar.md and frontend/src/engine/terrainShaders.ts. Customize Drape 4 (Similar Code) cluster colors to match our 4 product domains while preserving Sacred Red (#e5484d) exclusivity and 3 AM dimming.',
  },

  plinths: {
    id: 'plinths',
    order: 5,
    eyebrow: '05 · PHYSICAL METRICS',
    title: 'Plinths, 4 Physical Stacks & Crew Pawns',
    humanStrength:
      'Physical volume & grouping — stacked blocks feel heavier than a tiny number in a table cell.',
    glanceWhat:
      'Four mini stacks sit on each hill — branches, dirty files, unpushed commits, and milestones — beside active crew pawns.',
    glanceWhy:
      'Shows local Git buildup (like branch sprawl on acme-build-line or a leaked .venv on rnd-drift-probe) before you click.',
    glanceTry:
      'Click any stack or hill to open Peak Microscope in the right-hand rail; double-click (or press F) to zoom in close.',
    whatYouSee:
      'Atop every peak sits a translucent stepped glass plinth inside an outer parcel border (solid on West Production, dashed on East R&D/Creative) holding 4 miniature 3D stacks plus standing Factory Crew pawns (Forge-Bot, Sentinel, Scout, Vesper, Kestrel, Lyra).',
    whyItMatters:
      'You can read a repository’s local Git hygiene before clicking it: see branch/worktree crates piling up on acme-build-line, dirty slabs stacking on rnd-drift-probe, or active crew standing on the shoulder.',
    howToTraceOrUse: [
      'Titanium crates (back-left): Local worktrees & branches (top crate turns Sacred Red if branches exceed cap > 3).',
      'Ochre slabs (front-left): Uncommitted dirty files & artifact leaks (turns Sacred Red on tracked .venv / artifact breach).',
      'Teal discs (back-right): Unpushed commits & trunk staleness.',
      'Emerald spire (front-right) + Standing pawns (right shoulder): Commit milestones & active/recent crew.',
      'Click any peak or stack to drill the right rail straight into Peak Microscope (and spotlight its curve in the Activity River); double-click or press F for close-up framing.',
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
        label: 'terrainMath.ts (zone classifier & hit-tests)',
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
    humanStrength:
      'Spatial webbing & proximity — curved bridges instantly reveal hidden forks and cross-repo coupling.',
    glanceWhat:
      'Key 5 draws curved bridges between related repos: cyan for lineage, teal for shared code, and amber for near-copies.',
    glanceWhy:
      'Catches overlapping forks automatically (like rnd-telemetry-v2 sharing 78% of its code with acme-telemetry-bus).',
    glanceTry:
      'Press 4 (Similar) and 5 (Links) together to see which repositories share code across the workspace.',
    whatYouSee:
      'Pressing 5 (Links) — or selecting a repo — spans glowing 3D curved ribbons between related peaks across the landscape.',
    whyItMatters:
      'Multi-repo estates quietly accumulate copy-pasted utilities and shadow forks. HoloTopo computes TF-IDF cosine + structural Jaccard similarity in pure Python stdlib (0 GPU, 0 pip) so duplicate repos glow with amber copy-fork arcs automatically.',
    howToTraceOrUse: [
      'Glacial cyan ribbons: Declared parent/child lineage links.',
      'Teal / violet ribbons: Structural code similarity >= 0.14.',
      'Bright warm amber ribbons: High-overlap copy-fork warnings >= 0.72 (e.g., rnd-telemetry-v2 <-> acme-telemetry-bus at 78%).',
      'Combine Key 4 (Similar Code) + Key 5 (Links) to audit duplicate code across your whole workspace.',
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
    title: 'Multi-Lens Activity River & 14-Day Time Fader',
    humanStrength:
      'Pattern & rhythm recognition — spikes, bursts, and calm valleys read in one glance along a waveform.',
    glanceWhat:
      'Four stackable time curves sit along the bottom — Pulse, Crew, Prod / R&D, and Health — with milestone diamonds and red alert spikes.',
    glanceWhy:
      'Compare signals on one timeline and hover any spike to beam a cyan locator straight onto its hill (Day 06 -> rnd-drift-probe).',
    glanceTry:
      'Click lenses to overlay (double-click to solo), drag across 14 days to rewind, or resize with S / M / L / ½.',
    whatYouSee:
      'An always-open multi-line spline graph along the bottom supporting 4 toggleable lenses (Pulse, Crew, Prod / R&D, Health) with anti-spaghetti single-fill rendering, milestone diamonds, Sacred Red fault spikes, a selected-repo white dashed Spotlight curve, and a right-hand forecast gutter.',
    whyItMatters:
      'A single snapshot hides whether a repo is recovering or spiraling. Hovering any interval beams a live 3D cyan locator onto the owning peak, and dragging across the waveform smoothly morphs all 16 mountains across Days 01–14.',
    howToTraceOrUse: [
      'Click Pulse, Crew, Prod / R&D, or Health in the Activity River header to stack overlays cleanly; double-click any lens button to solo it.',
      'Hover anywhere along the waveform (or Days 01–14) to illuminate that day’s focal mountain with a 3D cyan beacon before clicking.',
      'Click-and-drag horizontally across the waveform to smoothly time-travel Days 01–14; use the top-center Rewind Anchor to jump back to Day 14.',
      'Resize the dock with S / M / L / ½ detents or its top drag splitter, or click — to fold it into a slim 38px strip; switch right-rail Radar tabs (Watchlist · Crew · OTel) for detailed lists.',
    ],
    baseConfig: [
      { key: 'curve interpolation', defaultVal: 'Fritsch-Carlson cubic', note: 'Monotone spline — zero false overshoot below baseline' },
      { key: 'hover-to-peak beacon', defaultVal: 'setHoverBeaconRepoId', note: '60fps cyan beam + GPU terrain rim on focal repo' },
      { key: 'dock detents', defaultVal: 'S | M | L | ½ + 38px collapse', note: 'Always-open bottom River with drag splitter and 4 stackable lenses' },
    ],
    repoLinks: [
      {
        label: 'PulseWaveform.tsx (drag fader & beacon)',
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
    humanStrength:
      'Calm trust under fatigue — you can inspect, click, and explore freely at 3 AM knowing nothing mutates by accident.',
    glanceWhat:
      'HoloTopo runs read-only by default; 3 AM Lock dims screen glare and locks out every write action.',
    glanceWhy:
      'You can inspect and click freely knowing nothing edits your source repos — optional fixes run only in an isolated copy.',
    glanceTry:
      'Click 3 AM in the top bar for calm late-night viewing, or inspect isolated diff exports inside Peak Microscope on the right rail.',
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
