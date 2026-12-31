// HoloTopo — WebGL2 (#version 300 es) 3D Holographic Topography Engine + 2.5D Fallback
// Includes Key 6 Trace Theatre choreography: calm non-active peak dimming (0.34),
// amber-gold origin double ring, cyan-emerald (or Sacred Red on error) destination halo + arrival
// ripple, 3D golden->cyan ballistic guide curve + glowing comet arc & head, floating 3D hop caption
// pill, smooth day-to-day elevation interpolation, 3D Crew Pawns, and damped auto-follow camera.

import type {
  DrapeMode,
  LineageLink,
  RepoTelemetry,
  SimilarityLink,
  ThemeMode,
  TopographyFilter,
  TopographySummary,
} from '../types';
import type { TracePlaybackSpeed, TraceTheatreHop } from '../utils/traceTheatre';
import {
  CAMERA_FOV_RAD,
  DEFAULT_CAMERA,
  clamp,
  computeCameraEye,
  computeSimilarityCommunities,
  drawProjectedBox3D,
  drawProjectedDisc3D,
  drawRoundedRect,
  evalSurfaceHeight,
  getFactoryZone,
  hitTestTargets,
  mat4LookAt,
  mat4Multiply,
  mat4Perspective,
  mergeRect,
  padRect,
  projectToScreen,
  rectsOverlap,
  solveNameplateLayout,
  stepLerp,
} from './terrainMath';
import type {
  CameraTarget,
  HitTarget,
  LabelSolverItem,
  PeakSurfacePoint,
  PileKind,
  ScreenRect,
  SimilarityCommunityInfo,
  UiObstacleRect,
} from './terrainMath';
import {
  ARC_FS,
  ARC_VS,
  GRID_X,
  GRID_Z,
  MAX_PEAKS,
  MERIDIAN_FS,
  MERIDIAN_VS,
  PACKET_FS,
  PACKET_VS,
  TERRAIN_FS,
  TERRAIN_VS,
  WORLD_HALF_X,
  WORLD_HALF_Z,
  createProgram,
  getClusterPalette,
} from './terrainShaders';

export interface ReticleState {
  visible: boolean;
  x: number;
  y: number;
  l1: string;
  l2: string;
}

export interface TraceTheatreInput {
  active: boolean;
  ambientActive?: boolean;
  hops: TraceTheatreHop[];
  stepIndex: number;
  paused: boolean;
  speed: TracePlaybackSpeed;
}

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
  hoverBeaconRepoId?: string | null;
  hoveredPeerRepoId?: string | null;
  showGhostDelta?: boolean;
  baselineElevations?: Record<string, number>;
  textScale?: number;
  uiObstacles?: UiObstacleRect[];
  mode3am: boolean;
  theme?: ThemeMode;
}

export interface HoloTerrainCallbacks {
  onSelectRepo: (repoId: string, pileKind?: PileKind) => void;
  onDoubleClickRepo: (repoId: string) => void;
  onHoverReticle: (reticle: ReticleState) => void;
  onTraceStepAdvance?: (nextIndex: number) => void;
  onClickTraceArc?: (hopIndex: number) => void;
  onRendererStatus?: (isWebGL2: boolean) => void;
}

interface PeakAnimState {
  id: string;
  x: number;
  targetX: number;
  z: number;
  targetZ: number;
  peakH: number;
  targetH: number;
  sigma: number;
  drift01: number;
  targetDrift01: number;
  entropy01: number;
  targetEntropy01: number;
  ontology01: number;
  practice01: number;
  filterAlpha: number;
  targetFilterAlpha: number;
  selected01: number;
  sacred01: number;
  targetSacred01: number;
  beaconEnergy: number;
  targetBeaconEnergy: number;
  clusterRgb: [number, number, number];
  clusterKindWeight: number;
  repo: RepoTelemetry;
}

const DRAPE_TO_INT: Record<DrapeMode, number> = {
  drift: 0,
  entropy: 1,
  ontology: 2,
  similarity: 3,
};

const TRACE_BASE_HOP_SEC = 2.1;

const CANVAS_FONT_SANS =
  "'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', system-ui, Roboto, sans-serif";
const CANVAS_FONT_MONO =
  "'JetBrains Mono', ui-monospace, 'Cascadia Code', SFMono-Regular, Menlo, Monaco, Consolas, monospace";

function computePeakTargetHeight(rawElevation: number): number {
  const rawElev = clamp(rawElevation, 0.22, 1.95);
  const normElev = clamp((rawElev - 0.3) / 1.65, 0, 1);
  // Graceful wide-shouldered oceanic relief: calm repos 0.16..0.28, busy 0.34..0.56, top alerts 1.02..1.30
  return 0.14 + Math.pow(normElev, 1.15) * 1.16;
}

function formatCompactDelta(repo: RepoTelemetry): string {
  const d = repo.dirtyFiles;
  const wt = repo.worktreeCount;
  const br = repo.branchCount;
  const up = repo.unpushedCommits;
  if (d > 0 && wt > 0) return `${d}D·${wt}WT`;
  if (d > 0 && br > 3) return `${d}D·${br}BR`;
  if (d > 0) return `${d}D`;
  if (wt > 0) return `${wt}WT`;
  if (br > 3) return `${br}BR`;
  if (up > 0) return `↑${up}`;
  return '';
}

function formatCompactCrewAge(ageSeconds: number | null | undefined, fallbackLabel?: string): string {
  if (typeof ageSeconds === 'number' && Number.isFinite(ageSeconds) && ageSeconds >= 0) {
    const mins = Math.max(1, Math.round(ageSeconds / 60));
    if (mins < 60) return `${mins}m`;
    const hrs = Math.round(mins / 60);
    if (hrs < 48) return `${hrs}h`;
    return `${Math.round(hrs / 24)}d`;
  }
  if (fallbackLabel) {
    const m = fallbackLabel.match(/(\d+\s*[smhd])/i);
    if (m) return m[1].replace(/\s+/g, '').toLowerCase();
  }
  return 'live';
}

function repoMatchesFilter(repo: RepoTelemetry, filter: TopographyFilter): boolean {
  const f = String(filter);
  if (f === 'all') return true;
  if (f === 'active') {
    return (
      (repo.crew?.activeCount ?? 0) > 0 ||
      (repo.crew?.recentCount ?? 0) > 0 ||
      repo.otel.spanCount > 0 ||
      repo.commitsLast24h > 0
    );
  }
  if (f === 'breached') {
    return (
      repo.hasCriticalBreach ||
      repo.activeFaults.length > 0 ||
      repo.otel.errorCount > 0 ||
      repo.dirtyFiles > 0 ||
      repo.branchCount > 3
    );
  }
  if (f === 'ontology') return repo.governanceSide === 'ontology';
  if (f === 'rnd') return repo.governanceSide === 'rnd';
  return true;
}

function isRepoSacred(repo: RepoTelemetry): boolean {
  return (
    repo.hasCriticalBreach ||
    repo.activeFaults.length > 0 ||
    repo.otel.errorCount > 0
  );
}

export class HoloTerrainEngine {
  private glCanvas: HTMLCanvasElement;
  private hudCanvas: HTMLCanvasElement;
  private callbacks: HoloTerrainCallbacks;

  private gl: WebGL2RenderingContext | null = null;
  private hudCtx: CanvasRenderingContext2D | null = null;
  private webglOk = false;

  // WebGL2 programs & VAOs
  private terrainProg: WebGLProgram | null = null;
  private terrainVao: WebGLVertexArrayObject | null = null;
  private terrainIndexCount = 0;

  private meridianProg: WebGLProgram | null = null;
  private meridianVao: WebGLVertexArrayObject | null = null;

  private arcProg: WebGLProgram | null = null;
  private arcVao: WebGLVertexArrayObject | null = null;
  private arcVbo: WebGLBuffer | null = null;
  private arcVertexCount = 0;

  private packetProg: WebGLProgram | null = null;
  private packetVao: WebGLVertexArrayObject | null = null;
  private packetVbo: WebGLBuffer | null = null;

  // Uniform buffers
  private peakPosElev = new Float32Array(MAX_PEAKS * 4);
  private peakData = new Float32Array(MAX_PEAKS * 4);
  private peakVis = new Float32Array(MAX_PEAKS * 4);
  private peakCluster = new Float32Array(MAX_PEAKS * 4);

  // Uniform locations
  private terrainLocs: Record<string, WebGLUniformLocation | null> = {};
  private meridianLocs: Record<string, WebGLUniformLocation | null> = {};
  private arcLocs: Record<string, WebGLUniformLocation | null> = {};
  private packetLocs: Record<string, WebGLUniformLocation | null> = {};

  // Scene & animation state
  private scene: TerrainSceneData | null = null;
  private peaks = new Map<string, PeakAnimState>();
  private peakList: PeakAnimState[] = [];
  private hitTargets: HitTarget[] = [];
  private hoveredHit: HitTarget | null = null;
  private hoverBeaconRepoId: string | null = null;
  private hoveredPeerRepoId: string | null = null;
  private textScale = 1.0;
  private uiObstacles: UiObstacleRect[] = [];
  private similarityCommunities = new Map<string, SimilarityCommunityInfo>();
  private lastArcCamEye: [number, number, number] = [0, 0, 0];

  // Camera
  private cam: CameraTarget = { ...DEFAULT_CAMERA };
  private camTarget: CameraTarget = { ...DEFAULT_CAMERA };
  private closeUpRepoId: string | null = null;
  private userAdjustedCamera = false;
  private userOrbitedInTrace = false;
  private camEye: [number, number, number] = [0, 6, 10];
  private projMat = new Float32Array(16);
  private viewMat = new Float32Array(16);
  private viewProjMat = new Float32Array(16);

  // Trace Theatre smooth playback clock
  private traceElapsed = 0;
  private lastTraceStepKey = '';
  private lastTraceActive = false;

  // Viewport & loop
  private cssW = 960;
  private cssH = 520;
  private dpr = Math.min(window.devicePixelRatio || 1, 2);
  private time = 0;
  private lastFrameMs = 0;
  private rafId: number | null = null;
  private destroyed = false;
  private renderedFrames = 0;
  private arcsDirty = true;

  // Pointer orbit & ground-plane pan state
  private dragging = false;
  private pointerDown = false;
  private dragMode: 'none' | 'orbit' | 'pan' = 'none';
  private activePointerId: number | null = null;
  private downX = 0;
  private downY = 0;
  private lastX = 0;
  private lastY = 0;

  private resizeObserver: ResizeObserver | null = null;

  constructor(
    glCanvas: HTMLCanvasElement,
    hudCanvas: HTMLCanvasElement,
    callbacks: HoloTerrainCallbacks
  ) {
    this.glCanvas = glCanvas;
    this.hudCanvas = hudCanvas;
    this.callbacks = callbacks;
    this.hudCtx = hudCanvas.getContext('2d');

    this.initWebGL2();
    this.callbacks.onRendererStatus?.(this.webglOk);
    this.bindEvents();
    this.syncSize();
    this.cam = this.getDefaultOverviewCamera();
    this.camTarget = { ...this.cam };
    this.startLoop();
  }

  private getDefaultOverviewCamera(): CameraTarget {
    // Adapt overview distance & vertical target smoothly across both full-width collapsed views
    // and docked 2-column stages (Right Radar + Fleet River Compact/Std/Tall/half) so all 16
    // oceanic peaks remain centered, symmetrical, and unclipped at 1.0 / 1.15 / 1.3 scales.
    const aspect = this.cssW / Math.max(1, this.cssH);
    const aspectScale = aspect < 1.76 ? clamp(1.76 / Math.max(aspect, 1.0), 1.0, 1.38) : 1.0;
    const shortScale =
      this.cssH < 540 ? clamp(1.0 + (540 - this.cssH) / 1350, 1.0, 1.18) : 1.0;
    const widthScale =
      this.cssW < 920 ? clamp(1.0 + ((920 - this.cssW) / 920) * 0.32, 1.0, 1.14) : 1.0;
    const distScale = Math.max(aspectScale, shortScale, widthScale);
    const shortLiftY =
      this.cssH < 600 ? clamp(((600 - this.cssH) / 600) * 0.20, 0.0, 0.16) : 0.0;
    return {
      ...DEFAULT_CAMERA,
      ty: Number((DEFAULT_CAMERA.ty + shortLiftY).toFixed(3)),
      dist: Number((DEFAULT_CAMERA.dist * distScale).toFixed(3)),
    };
  }

  public isWebGL2Active(): boolean {
    return this.webglOk;
  }

  public getRenderedFrameCount(): number {
    return this.renderedFrames;
  }

  private isAnyTraceFlowVisible(): boolean {
    // Dead-calm Frame 0 stillness: animated sky comets run strictly when 6 Trace is active.
    const tt = this.scene?.traceTheatre;
    return Boolean(tt && tt.active && tt.hops.length > 0);
  }

  private getTraceHopDurSec(): number {
    const tt = this.scene?.traceTheatre;
    const speed = tt?.speed || 1;
    return TRACE_BASE_HOP_SEC / Math.max(0.25, speed);
  }

  private getTraceProgress01(): number {
    const tt = this.scene?.traceTheatre;
    if (!this.isAnyTraceFlowVisible() || !tt) return 0;
    const dur = this.getTraceHopDurSec();
    return clamp(this.traceElapsed / Math.max(0.1, dur), 0, 1);
  }

  private getActiveTracePair(): {
    curr: TraceTheatreHop | null;
    prev: TraceTheatreHop | null;
    idx: number;
    total: number;
  } {
    const tt = this.scene?.traceTheatre;
    if (!this.isAnyTraceFlowVisible() || !tt) {
      return { curr: null, prev: null, idx: 0, total: 0 };
    }
    const total = tt.hops.length;
    const idx = clamp(tt.stepIndex, 0, total - 1);
    const curr = tt.hops[idx] ?? null;
    const prev = idx > 0 ? tt.hops[idx - 1] : null;
    return { curr, prev, idx, total };
  }

  private initWebGL2(): void {
    try {
      const gl = this.glCanvas.getContext('webgl2', {
        alpha: false,
        antialias: true,
        preserveDrawingBuffer: true,
        powerPreference: 'high-performance',
      });
      if (!gl) {
        this.webglOk = false;
        return;
      }

      const terrainProg = createProgram(gl, TERRAIN_VS, TERRAIN_FS);
      const meridianProg = createProgram(gl, MERIDIAN_VS, MERIDIAN_FS);
      const arcProg = createProgram(gl, ARC_VS, ARC_FS);
      const packetProg = createProgram(gl, PACKET_VS, PACKET_FS);
      if (!terrainProg || !meridianProg || !arcProg || !packetProg) {
        this.webglOk = false;
        return;
      }

      this.gl = gl;
      this.terrainProg = terrainProg;
      this.meridianProg = meridianProg;
      this.arcProg = arcProg;
      this.packetProg = packetProg;

      this.cacheUniformLocations(gl);
      this.buildTerrainGridMesh(gl);
      this.buildMeridianMesh(gl);
      this.buildDynamicBuffers(gl);

      gl.enable(gl.DEPTH_TEST);
      gl.depthFunc(gl.LEQUAL);
      this.webglOk = true;
    } catch {
      this.webglOk = false;
    }
  }

  private onContextLost = (e: Event): void => {
    e.preventDefault();
    this.webglOk = false;
    this.gl = null;
    this.callbacks.onRendererStatus?.(false);
  };

  private cacheUniformLocations(gl: WebGL2RenderingContext): void {
    const tp = this.terrainProg!;
    this.terrainLocs = {
      uViewProj: gl.getUniformLocation(tp, 'uViewProj'),
      uPeakCount: gl.getUniformLocation(tp, 'uPeakCount'),
      uPeakPosElev: gl.getUniformLocation(tp, 'uPeakPosElev[0]'),
      uPeakData: gl.getUniformLocation(tp, 'uPeakData[0]'),
      uPeakVis: gl.getUniformLocation(tp, 'uPeakVis[0]'),
      uPeakCluster: gl.getUniformLocation(tp, 'uPeakCluster[0]'),
      uCameraPos: gl.getUniformLocation(tp, 'uCameraPos'),
      uTime: gl.getUniformLocation(tp, 'uTime'),
      uDrapeMode: gl.getUniformLocation(tp, 'uDrapeMode'),
      uDim3am: gl.getUniformLocation(tp, 'uDim3am'),
      uLightTheme: gl.getUniformLocation(tp, 'uLightTheme'),
    };

    const mp = this.meridianProg!;
    this.meridianLocs = {
      uViewProj: gl.getUniformLocation(mp, 'uViewProj'),
      uDim3am: gl.getUniformLocation(mp, 'uDim3am'),
    };

    const ap = this.arcProg!;
    this.arcLocs = {
      uViewProj: gl.getUniformLocation(ap, 'uViewProj'),
      uDim3am: gl.getUniformLocation(ap, 'uDim3am'),
    };

    const pp = this.packetProg!;
    this.packetLocs = {
      uViewProj: gl.getUniformLocation(pp, 'uViewProj'),
      uDpr: gl.getUniformLocation(pp, 'uDpr'),
    };
  }

  private buildTerrainGridMesh(gl: WebGL2RenderingContext): void {
    const vertCount = (GRID_X + 1) * (GRID_Z + 1);
    const verts = new Float32Array(vertCount * 2);
    let ptr = 0;
    for (let iz = 0; iz <= GRID_Z; iz++) {
      const z = -WORLD_HALF_Z + (iz / GRID_Z) * (WORLD_HALF_Z * 2);
      for (let ix = 0; ix <= GRID_X; ix++) {
        const x = -WORLD_HALF_X + (ix / GRID_X) * (WORLD_HALF_X * 2);
        verts[ptr++] = x;
        verts[ptr++] = z;
      }
    }

    const indices = new Uint32Array(GRID_X * GRID_Z * 6);
    let iPtr = 0;
    const stride = GRID_X + 1;
    for (let iz = 0; iz < GRID_Z; iz++) {
      for (let ix = 0; ix < GRID_X; ix++) {
        const a = iz * stride + ix;
        const b = a + 1;
        const c = a + stride;
        const d = c + 1;
        indices[iPtr++] = a;
        indices[iPtr++] = c;
        indices[iPtr++] = b;
        indices[iPtr++] = b;
        indices[iPtr++] = c;
        indices[iPtr++] = d;
      }
    }
    this.terrainIndexCount = indices.length;

    const vao = gl.createVertexArray();
    const vbo = gl.createBuffer();
    const ebo = gl.createBuffer();
    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
    gl.bufferData(gl.ARRAY_BUFFER, verts, gl.STATIC_DRAW);
    const loc = gl.getAttribLocation(this.terrainProg!, 'aGridXZ');
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ebo);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, indices, gl.STATIC_DRAW);
    gl.bindVertexArray(null);
    this.terrainVao = vao;
  }

  private buildMeridianMesh(gl: WebGL2RenderingContext): void {
    const zMin = -WORLD_HALF_Z * 0.92;
    const zMax = WORLD_HALF_Z * 0.92;
    const hMax = 1.65;
    const data = new Float32Array([
      0, 0.01, zMin, 0, 0,
      0, 0.01, zMax, 1, 0,
      0, hMax, zMax, 1, 1,
      0, 0.01, zMin, 0, 0,
      0, hMax, zMax, 1, 1,
      0, hMax, zMin, 0, 1,
    ]);

    const vao = gl.createVertexArray();
    const vbo = gl.createBuffer();
    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
    gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);

    const aPos = gl.getAttribLocation(this.meridianProg!, 'aPos');
    const aUv = gl.getAttribLocation(this.meridianProg!, 'aUv');
    gl.enableVertexAttribArray(aPos);
    gl.vertexAttribPointer(aPos, 3, gl.FLOAT, false, 20, 0);
    gl.enableVertexAttribArray(aUv);
    gl.vertexAttribPointer(aUv, 2, gl.FLOAT, false, 20, 12);
    gl.bindVertexArray(null);
    this.meridianVao = vao;
  }

  private buildDynamicBuffers(gl: WebGL2RenderingContext): void {
    const arcVao = gl.createVertexArray();
    const arcVbo = gl.createBuffer();
    gl.bindVertexArray(arcVao);
    gl.bindBuffer(gl.ARRAY_BUFFER, arcVbo);
    const ap = this.arcProg!;
    const aPos = gl.getAttribLocation(ap, 'aPos');
    const aEdgeT = gl.getAttribLocation(ap, 'aEdgeT');
    const aSide = gl.getAttribLocation(ap, 'aSide');
    const aColor = gl.getAttribLocation(ap, 'aColor');
    gl.enableVertexAttribArray(aPos);
    gl.vertexAttribPointer(aPos, 3, gl.FLOAT, false, 36, 0);
    gl.enableVertexAttribArray(aEdgeT);
    gl.vertexAttribPointer(aEdgeT, 1, gl.FLOAT, false, 36, 12);
    gl.enableVertexAttribArray(aSide);
    gl.vertexAttribPointer(aSide, 1, gl.FLOAT, false, 36, 16);
    gl.enableVertexAttribArray(aColor);
    gl.vertexAttribPointer(aColor, 4, gl.FLOAT, false, 36, 20);
    gl.bindVertexArray(null);
    this.arcVao = arcVao;
    this.arcVbo = arcVbo;

    const pktVao = gl.createVertexArray();
    const pktVbo = gl.createBuffer();
    gl.bindVertexArray(pktVao);
    gl.bindBuffer(gl.ARRAY_BUFFER, pktVbo);
    const pp = this.packetProg!;
    const pPos = gl.getAttribLocation(pp, 'aPos');
    const pCol = gl.getAttribLocation(pp, 'aColor');
    const pSize = gl.getAttribLocation(pp, 'aSize');
    gl.enableVertexAttribArray(pPos);
    gl.vertexAttribPointer(pPos, 3, gl.FLOAT, false, 32, 0);
    gl.enableVertexAttribArray(pCol);
    gl.vertexAttribPointer(pCol, 4, gl.FLOAT, false, 32, 12);
    gl.enableVertexAttribArray(pSize);
    gl.vertexAttribPointer(pSize, 1, gl.FLOAT, false, 32, 28);
    gl.bindVertexArray(null);
    this.packetVao = pktVao;
    this.packetVbo = pktVbo;
  }

  public update(data: TerrainSceneData): void {
    this.scene = data;
    if (data.hoverBeaconRepoId !== undefined) {
      this.hoverBeaconRepoId =
        data.hoverBeaconRepoId && data.hoverBeaconRepoId.trim().length > 0
          ? data.hoverBeaconRepoId
          : null;
    }
    if (data.hoveredPeerRepoId !== undefined) {
      const nextPeer =
        data.hoveredPeerRepoId && data.hoveredPeerRepoId.trim().length > 0
          ? data.hoveredPeerRepoId
          : null;
      if (this.hoveredPeerRepoId !== nextPeer) {
        this.hoveredPeerRepoId = nextPeer;
        this.arcsDirty = true;
      }
    }
    if (data.textScale !== undefined && Number.isFinite(data.textScale)) {
      this.textScale = clamp(data.textScale, 0.85, 1.45);
    }
    if (data.uiObstacles !== undefined) {
      this.uiObstacles = data.uiObstacles.map((r) => ({ ...r }));
    }
    const tt = data.traceTheatre;

    if (tt.active && !this.lastTraceActive) {
      this.userOrbitedInTrace = false;
    } else if (!tt.active && this.lastTraceActive) {
      this.userOrbitedInTrace = false;
    }
    this.lastTraceActive = tt.active;

    const { curr, prev } = this.getActiveTracePair();
    const stepKey =
      tt.active && curr
        ? `theatre:${tt.stepIndex}:${curr.id}:${tt.hops.length}`
        : 'off';
    if (stepKey !== this.lastTraceStepKey) {
      this.lastTraceStepKey = stepKey;
      const hopDur = this.getTraceHopDurSec();
      // When paused in Trace Theatre (e.g. step-by-step or ?paused=1), park comet cleanly mid-flight at 72%
      this.traceElapsed = tt.active && tt.paused ? hopDur * 0.72 : 0;
    }

    const activeRepos = new Set<string>();
    if (tt.active && curr) {
      activeRepos.add(curr.repoId);
      if (prev) activeRepos.add(prev.repoId);
    }

    const seen = new Set<string>();
    const repos = data.repos.slice(0, MAX_PEAKS);
    const copyForkThresh = data.topography.copyForkThreshold || 0.72;
    this.similarityCommunities = computeSimilarityCommunities(
      repos,
      data.similarityLinks,
      copyForkThresh
    );

    for (const repo of repos) {
      seen.add(repo.id);
      const isOnto = repo.governanceSide === 'ontology';
      const simComm = this.similarityCommunities.get(repo.id);
      const clusterRgb: [number, number, number] = simComm
        ? simComm.rgb
        : getClusterPalette(repo.resourceCluster, isOnto).rgb;
      const clusterKindWeight =
        simComm?.kind === 'copy_fork' ? 1.0 : simComm?.kind === 'cluster' ? 0.65 : 0.0;
      const rawElev = clamp(repo.elevation, 0.22, 1.95);
      const normElev = clamp((rawElev - 0.3) / 1.65, 0, 1);
      const targetH = computePeakTargetHeight(rawElev);

      let targetFilter: number;
      if (tt.active && activeRepos.size > 0) {
        // Calm non-active terrain dimming during Trace Theatre (keeps origin & destination full 1.0)
        targetFilter = activeRepos.has(repo.id) ? 1.0 : 0.34;
      } else {
        targetFilter = repoMatchesFilter(repo, data.filterMode) ? 1.0 : 0.22;
      }

      const isSacred = isRepoSacred(repo);
      const targetDrift01 = clamp(
        isSacred ? Math.max(0.94, repo.driftScore / 100) : Math.min(0.84, repo.driftScore / 100),
        0,
        1
      );
      const targetEntropy01 = clamp(repo.entropyScore, 0, 1);
      const ontology01 = isOnto ? 1.0 : 0.0;
      const practice01 = clamp(repo.ontologyScore, 0, 1);
      const countSigmaMul = repos.length <= 6 ? 1.12 : repos.length > 24 ? 0.9 : 1.0;
      const sigma = (0.56 + normElev * 0.16) * countSigmaMul;
      const isHighlightedPeak = tt.active
        ? curr?.repoId === repo.id
        : repo.id === data.selectedRepoId;
      const targetSacred01 = isSacred ? 1.0 : 0.0;
      const targetBeaconEnergy =
        repo.id === this.hoverBeaconRepoId || repo.id === this.hoveredPeerRepoId ? 1.0 : 0.0;

      const existing = this.peaks.get(repo.id);
      if (existing) {
        existing.targetX = repo.x;
        existing.targetZ = repo.z;
        existing.targetH = targetH;
        existing.sigma = sigma;
        existing.targetDrift01 = targetDrift01;
        existing.targetEntropy01 = targetEntropy01;
        existing.ontology01 = ontology01;
        existing.practice01 = practice01;
        existing.targetFilterAlpha = targetFilter;
        existing.selected01 = isHighlightedPeak ? 1.0 : 0.0;
        existing.targetSacred01 = targetSacred01;
        existing.targetBeaconEnergy = targetBeaconEnergy;
        existing.clusterRgb = clusterRgb;
        existing.clusterKindWeight = clusterKindWeight;
        existing.repo = repo;
      } else {
        this.peaks.set(repo.id, {
          id: repo.id,
          x: repo.x,
          targetX: repo.x,
          z: repo.z,
          targetZ: repo.z,
          peakH: targetH,
          targetH,
          sigma,
          drift01: targetDrift01,
          targetDrift01,
          entropy01: targetEntropy01,
          targetEntropy01,
          ontology01,
          practice01,
          filterAlpha: targetFilter,
          targetFilterAlpha: targetFilter,
          selected01: isHighlightedPeak ? 1.0 : 0.0,
          sacred01: targetSacred01,
          targetSacred01,
          beaconEnergy: targetBeaconEnergy,
          targetBeaconEnergy,
          clusterRgb,
          clusterKindWeight,
          repo,
        });
      }
    }

    for (const key of Array.from(this.peaks.keys())) {
      if (!seen.has(key)) this.peaks.delete(key);
    }
    this.peakList = Array.from(this.peaks.values());
    this.arcsDirty = true;

    this.renderNow();
  }

  public setHoverBeaconRepoId(repoId: string | null): void {
    const normalized = repoId && repoId.trim().length > 0 ? repoId : null;
    if (this.hoverBeaconRepoId === normalized) return;
    this.hoverBeaconRepoId = normalized;
    for (let i = 0; i < this.peakList.length; i++) {
      const p = this.peakList[i];
      p.targetBeaconEnergy =
        p.id === normalized || p.id === this.hoveredPeerRepoId ? 1.0 : 0.0;
    }
  }

  public setHoveredPeerRepoId(repoId: string | null): void {
    const normalized = repoId && repoId.trim().length > 0 ? repoId : null;
    if (this.hoveredPeerRepoId === normalized) return;
    this.hoveredPeerRepoId = normalized;
    this.arcsDirty = true;
    for (let i = 0; i < this.peakList.length; i++) {
      const p = this.peakList[i];
      p.targetBeaconEnergy =
        p.id === normalized || p.id === this.hoverBeaconRepoId ? 1.0 : 0.0;
    }
  }

  public setTextScale(scale: number): void {
    const next = Number.isFinite(scale) ? clamp(scale, 0.85, 1.45) : 1.0;
    if (Math.abs(this.textScale - next) < 1e-4) return;
    this.textScale = next;
    this.renderNow();
  }

  public setUiObstacles(rects: Array<{ x: number; y: number; w: number; h: number }>): void {
    const next: UiObstacleRect[] = rects
      .filter((r) => Number.isFinite(r.x) && Number.isFinite(r.y) && r.w > 0 && r.h > 0)
      .map((r) => ({
        x: Math.round(r.x),
        y: Math.round(r.y),
        w: Math.round(r.w),
        h: Math.round(r.h),
      }));
    if (
      next.length === this.uiObstacles.length &&
      next.every(
        (r, i) =>
          r.x === this.uiObstacles[i].x &&
          r.y === this.uiObstacles[i].y &&
          r.w === this.uiObstacles[i].w &&
          r.h === this.uiObstacles[i].h
      )
    ) {
      return;
    }
    this.uiObstacles = next;
    this.renderNow();
  }

  private getCanvasTypography(): {
    optPx: number;
    eff: number;
    maxNamePx: number;
    namePx: number;
    tagPx: number;
    seaPx: number;
  } {
    const optPx = clamp(10.6 + 0.00125 * this.cssW + 0.001 * this.cssH, 13.0, 16.0);
    const eff = (optPx / 13.3) * this.textScale;
    const maxNamePx = clamp(11.6 + 0.0024 * this.cssW, 14.4, 18.0);
    const namePx = clamp(11.6 * eff, 11.5, maxNamePx);
    const tagPx = clamp(9.5 * eff, 9.5, maxNamePx * 0.8);
    const seaPx = clamp(10.8 * eff, 10.5, 16.0);
    return { optPx, eff, maxNamePx, namePx, tagPx, seaPx };
  }

  public flyToRepo(repoId: string, closeUp = false): void {
    const peak = this.peaks.get(repoId);
    if (!peak) return;
    this.userAdjustedCamera = true;
    this.closeUpRepoId = closeUp ? repoId : null;
    const surfaceY = evalSurfaceHeight(peak.x, peak.z, this.peakList);
    this.camTarget = {
      tx: peak.x * 0.86,
      ty: surfaceY * 0.56 + 0.16,
      tz: peak.z * 0.86,
      yaw: peak.x < 0 ? -0.16 : 0.16,
      pitch: closeUp ? 0.46 : 0.52,
      dist: closeUp ? 3.8 : 5.5,
    };
  }

  public toggleCloseUp(repoId: string | null): void {
    if (!repoId) {
      this.resetCamera();
      return;
    }
    if (this.closeUpRepoId === repoId) {
      this.flyToRepo(repoId, false);
    } else {
      this.flyToRepo(repoId, true);
    }
  }

  public resetCamera(): void {
    this.closeUpRepoId = null;
    this.userAdjustedCamera = false;
    this.userOrbitedInTrace = false;
    this.camTarget = this.getDefaultOverviewCamera();
  }

  private bindEvents(): void {
    const canvas = this.hudCanvas;
    this.glCanvas.addEventListener('webglcontextlost', this.onContextLost);
    this.glCanvas.addEventListener('contextmenu', this.onContextMenu);
    canvas.addEventListener('contextmenu', this.onContextMenu);
    canvas.addEventListener('pointerdown', this.onPointerDown);
    window.addEventListener('pointermove', this.onPointerMove);
    window.addEventListener('pointerup', this.onPointerUp);
    window.addEventListener('pointercancel', this.onPointerCancel);
    canvas.addEventListener('pointerleave', this.onPointerLeave);
    canvas.addEventListener('wheel', this.onWheel, { passive: false });
    canvas.addEventListener('dblclick', this.onDoubleClick);

    if (typeof ResizeObserver !== 'undefined') {
      this.resizeObserver = new ResizeObserver(() => {
        this.syncSize();
        this.renderNow();
      });
      this.resizeObserver.observe(canvas.parentElement ?? canvas);
    }
    window.addEventListener('resize', this.onWindowResize);
  }

  private onContextMenu = (e: MouseEvent): void => {
    e.preventDefault();
  };

  private onWindowResize = (): void => {
    this.syncSize();
    this.renderNow();
  };

  private syncSize(): void {
    const targetEl = this.hudCanvas.parentElement ?? this.hudCanvas;
    const rect = targetEl.getBoundingClientRect();
    const w = Math.max(320, Math.round(rect.width || 960));
    const h = Math.max(200, Math.round(rect.height || 520));
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const backingW = Math.round(w * dpr);
    const backingH = Math.round(h * dpr);

    if (
      w !== this.cssW ||
      h !== this.cssH ||
      dpr !== this.dpr ||
      this.glCanvas.width !== backingW ||
      this.glCanvas.height !== backingH
    ) {
      const dimsChanged = w !== this.cssW || h !== this.cssH;
      this.cssW = w;
      this.cssH = h;
      this.dpr = dpr;
      this.glCanvas.width = backingW;
      this.glCanvas.height = backingH;
      this.hudCanvas.width = backingW;
      this.hudCanvas.height = backingH;
      if (this.gl) {
        this.gl.viewport(0, 0, backingW, backingH);
      }
      if (dimsChanged && !this.userAdjustedCamera && !this.scene?.traceTheatre.active) {
        this.camTarget = this.getDefaultOverviewCamera();
        if (this.renderedFrames <= 2) {
          this.cam = { ...this.camTarget };
        }
      }
    }
  }

  private getLocalPointer(e: MouseEvent | PointerEvent): { x: number; y: number } {
    const rect = this.hudCanvas.getBoundingClientRect();
    return { x: e.clientX - rect.left, y: e.clientY - rect.top };
  }

  private releaseActivePointerCapture(): void {
    if (this.activePointerId !== null) {
      try {
        if (this.hudCanvas.hasPointerCapture(this.activePointerId)) {
          this.hudCanvas.releasePointerCapture(this.activePointerId);
        }
      } catch {
        // Ignore capture release errors on detached elements
      }
      this.activePointerId = null;
    }
  }

  private onPointerDown = (e: PointerEvent): void => {
    let mode: 'none' | 'orbit' | 'pan' = 'none';
    if (e.button === 2 || e.button === 1 || (e.button === 0 && e.shiftKey)) {
      mode = 'pan';
      e.preventDefault();
    } else if (e.button === 0) {
      mode = 'orbit';
    }
    if (mode === 'none') return;

    this.pointerDown = true;
    this.dragging = false;
    this.dragMode = mode;
    this.downX = e.clientX;
    this.downY = e.clientY;
    this.lastX = e.clientX;
    this.lastY = e.clientY;

    if (mode === 'pan') {
      this.activePointerId = e.pointerId;
      try {
        this.hudCanvas.setPointerCapture(e.pointerId);
      } catch {
        // Ignore if pointer capture is unavailable in synthetic test events
      }
    }
  };

  private onPointerMove = (e: PointerEvent): void => {
    if (this.pointerDown && this.dragMode !== 'none') {
      const dx = e.clientX - this.lastX;
      const dy = e.clientY - this.lastY;
      this.lastX = e.clientX;
      this.lastY = e.clientY;

      const threshold = this.dragMode === 'pan' ? 3 : 4;
      if (!this.dragging && Math.hypot(e.clientX - this.downX, e.clientY - this.downY) > threshold) {
        this.dragging = true;
        this.userAdjustedCamera = true;
        this.hudCanvas.classList.add('dragging');
        if (this.dragMode === 'pan') {
          this.hudCanvas.classList.add('panning');
        }
        if (this.scene?.traceTheatre.active) {
          this.userOrbitedInTrace = true;
        }
      }

      if (this.dragging) {
        if (this.dragMode === 'pan') {
          const panSpeed = this.cam.dist * 0.00145;
          const cosY = Math.cos(this.cam.yaw);
          const sinY = Math.sin(this.cam.yaw);
          const nextTx = clamp(
            this.camTarget.tx - (dx * cosY + dy * sinY) * panSpeed,
            -5.4,
            5.4
          );
          const nextTz = clamp(
            this.camTarget.tz - (-dx * sinY + dy * cosY) * panSpeed,
            -4.0,
            4.0
          );
          this.camTarget.tx = nextTx;
          this.camTarget.tz = nextTz;
          this.cam.tx = nextTx;
          this.cam.tz = nextTz;
        } else {
          this.camTarget.yaw = clamp(this.camTarget.yaw - dx * 0.006, -1.25, 1.25);
          this.camTarget.pitch = clamp(this.camTarget.pitch + dy * 0.005, 0.28, 1.22);
          this.cam.yaw = this.camTarget.yaw;
          this.cam.pitch = this.camTarget.pitch;
        }
        this.callbacks.onHoverReticle({ visible: false, x: 0, y: 0, l1: '', l2: '' });
        return;
      }
    }

    const rect = this.hudCanvas.getBoundingClientRect();
    const inside =
      e.clientX >= rect.left &&
      e.clientX <= rect.right &&
      e.clientY >= rect.top &&
      e.clientY <= rect.bottom;
    if (!inside) {
      if (this.hoveredHit) {
        this.hoveredHit = null;
        this.hudCanvas.classList.remove('hovering');
        this.callbacks.onHoverReticle({ visible: false, x: 0, y: 0, l1: '', l2: '' });
      }
      return;
    }

    const localX = e.clientX - rect.left;
    const localY = e.clientY - rect.top;
    const hit = hitTestTargets(this.hitTargets, localX, localY);
    this.hoveredHit = hit;
    if (hit) {
      this.hudCanvas.classList.add('hovering');
      // Emit raw canvas-local cursor coordinates so HoloStage measures actual reticle DOM
      // dimensions and edge-flips cleanly with zero right-edge bleed or truncation.
      this.callbacks.onHoverReticle({
        visible: true,
        x: localX,
        y: localY,
        l1: hit.reticleL1,
        l2: hit.reticleL2,
      });
    } else {
      this.hudCanvas.classList.remove('hovering');
      this.callbacks.onHoverReticle({ visible: false, x: 0, y: 0, l1: '', l2: '' });
    }
  };

  private onPointerUp = (e: PointerEvent): void => {
    if (!this.pointerDown) return;
    const wasDragging = this.dragging;
    const finishedMode = this.dragMode;
    this.pointerDown = false;
    this.dragging = false;
    this.dragMode = 'none';
    this.releaseActivePointerCapture();
    this.hudCanvas.classList.remove('dragging', 'panning');

    if (!wasDragging && finishedMode === 'orbit') {
      const { x, y } = this.getLocalPointer(e);
      if (x >= 0 && y >= 0 && x <= this.cssW && y <= this.cssH) {
        const hit = hitTestTargets(this.hitTargets, x, y);
        if (hit) {
          if (hit.kind === 'trace-arc') {
            this.callbacks.onClickTraceArc?.(hit.traceHopIndex ?? 0);
          } else {
            this.flyToRepo(hit.repoId, false);
            this.callbacks.onSelectRepo(hit.repoId, hit.pileKind);
          }
        }
      }
    }
  };

  private onPointerCancel = (): void => {
    if (!this.pointerDown) return;
    this.pointerDown = false;
    this.dragging = false;
    this.dragMode = 'none';
    this.releaseActivePointerCapture();
    this.hudCanvas.classList.remove('dragging', 'panning');
  };

  private onPointerLeave = (): void => {
    if (!this.dragging) {
      this.hoveredHit = null;
      this.hudCanvas.classList.remove('hovering');
      this.callbacks.onHoverReticle({ visible: false, x: 0, y: 0, l1: '', l2: '' });
    }
  };

  private onWheel = (e: WheelEvent): void => {
    e.preventDefault();
    this.userAdjustedCamera = true;
    if (this.scene?.traceTheatre.active) {
      this.userOrbitedInTrace = true;
    }
    const factor = e.deltaY > 0 ? 1.08 : 0.92;
    this.camTarget.dist = clamp(this.camTarget.dist * factor, 3.6, 17.5);
  };

  private onDoubleClick = (e: MouseEvent): void => {
    const { x, y } = this.getLocalPointer(e);
    const hit = hitTestTargets(this.hitTargets, x, y);
    if (hit) {
      this.toggleCloseUp(hit.repoId);
      this.callbacks.onDoubleClickRepo(hit.repoId);
    }
  };

  private startLoop(): void {
    const tick = (nowMs: number) => {
      if (this.destroyed) return;
      const dt = this.lastFrameMs ? Math.min(0.05, (nowMs - this.lastFrameMs) / 1000) : 0.016;
      this.lastFrameMs = nowMs;
      this.step(dt);
      this.renderNow();
      this.rafId = window.requestAnimationFrame(tick);
    };
    this.rafId = window.requestAnimationFrame(tick);
  }

  private step(dt: number): void {
    this.time += dt;

    // Trace Theatre auto-follow camera (runs strictly when 6 Trace is active; Frame 0 stays dead-calm)
    const tt = this.scene?.traceTheatre;
    if (tt && tt.active && tt.hops.length > 0) {
      const { curr, prev, idx, total } = this.getActiveTracePair();
      if (!this.userOrbitedInTrace && curr) {
        const pCurr = this.peaks.get(curr.repoId);
        const pPrev = prev ? this.peaks.get(prev.repoId) : null;
        if (pCurr) {
          const focusX = pPrev && pPrev !== pCurr ? pPrev.x * 0.4 + pCurr.x * 0.6 : pCurr.x;
          const focusZ = pPrev && pPrev !== pCurr ? pPrev.z * 0.4 + pCurr.z * 0.6 : pCurr.z;
          const span =
            pPrev && pPrev !== pCurr ? Math.hypot(pCurr.x - pPrev.x, pCurr.z - pPrev.z) : 0;
          const followDist = clamp(7.2 + span * 0.38, 6.8, 10.2);
          const followYaw = clamp(focusX * 0.032, -0.22, 0.22);
          const soft = clamp(dt * 2.7, 0.025, 0.08);
          this.camTarget.tx = stepLerp(this.camTarget.tx, clamp(focusX * 0.55, -2.4, 2.4), soft);
          this.camTarget.ty = stepLerp(this.camTarget.ty, 0.14, soft);
          this.camTarget.tz = stepLerp(this.camTarget.tz, clamp(focusZ * 0.55, -1.6, 1.6), soft);
          this.camTarget.yaw = stepLerp(this.camTarget.yaw, followYaw, soft);
          this.camTarget.pitch = stepLerp(this.camTarget.pitch, 0.58, soft);
          this.camTarget.dist = stepLerp(this.camTarget.dist, followDist, soft);
        }
      }

      if (!tt.paused) {
        const hopDur = this.getTraceHopDurSec();
        this.traceElapsed += dt;
        if (this.traceElapsed >= hopDur) {
          this.traceElapsed = 0;
          const nextIdx = (idx + 1) % total;
          this.callbacks.onTraceStepAdvance?.(nextIdx);
        }
      }
    }

    const camLerp = clamp(dt * 7.5, 0.05, 0.45);
    this.cam.tx = stepLerp(this.cam.tx, this.camTarget.tx, camLerp);
    this.cam.ty = stepLerp(this.cam.ty, this.camTarget.ty, camLerp);
    this.cam.tz = stepLerp(this.cam.tz, this.camTarget.tz, camLerp);
    this.cam.yaw = stepLerp(this.cam.yaw, this.camTarget.yaw, camLerp);
    this.cam.pitch = stepLerp(this.cam.pitch, this.camTarget.pitch, camLerp);
    this.cam.dist = stepLerp(this.cam.dist, this.camTarget.dist, camLerp);

    // Smooth elevation, position, signal & hover-beacon damping (~120ms rise / ~180ms fall)
    const peakLerp = clamp(dt * 6.5, 0.08, 0.45);
    const beaconRise = 1 - Math.exp(-dt / 0.045);
    const beaconFall = 1 - Math.exp(-dt / 0.068);
    for (let i = 0; i < this.peakList.length; i++) {
      const p = this.peakList[i];
      const prevH = p.peakH;
      const prevX = p.x;
      const prevZ = p.z;
      p.x = stepLerp(p.x, p.targetX, peakLerp);
      p.z = stepLerp(p.z, p.targetZ, peakLerp);
      p.peakH = stepLerp(p.peakH, p.targetH, peakLerp);
      p.drift01 = stepLerp(p.drift01, p.targetDrift01, peakLerp);
      p.entropy01 = stepLerp(p.entropy01, p.targetEntropy01, peakLerp);
      p.sacred01 = stepLerp(p.sacred01, p.targetSacred01, peakLerp);
      p.filterAlpha = stepLerp(p.filterAlpha, p.targetFilterAlpha, peakLerp);
      const bRate = p.targetBeaconEnergy > p.beaconEnergy ? beaconRise : beaconFall;
      p.beaconEnergy = stepLerp(p.beaconEnergy, p.targetBeaconEnergy, bRate);
      if (p.beaconEnergy < 0.004 && p.targetBeaconEnergy === 0) p.beaconEnergy = 0;
      if (p.beaconEnergy > 0.996 && p.targetBeaconEnergy === 1) p.beaconEnergy = 1;
      if (
        Math.abs(p.peakH - prevH) > 1e-4 ||
        Math.abs(p.x - prevX) > 1e-4 ||
        Math.abs(p.z - prevZ) > 1e-4
      ) {
        this.arcsDirty = true;
      }
    }
  }

  private updateCameraMatrices(): void {
    this.camEye = computeCameraEye(this.cam);
    const aspect = this.cssW / Math.max(1, this.cssH);
    mat4Perspective(this.projMat, CAMERA_FOV_RAD, aspect, 0.2, 60.0);
    mat4LookAt(this.viewMat, this.camEye, [this.cam.tx, this.cam.ty, this.cam.tz], [0, 1, 0]);
    mat4Multiply(this.viewProjMat, this.projMat, this.viewMat);
  }

  private rebuildArcGeometry(gl: WebGL2RenderingContext): void {
    if (!this.scene || !this.arcVbo) {
      this.arcVertexCount = 0;
      return;
    }

    const { showLinks, selectedRepoId, lineageLinks, similarityLinks, topography, traceTheatre } =
      this.scene;
    const copyForkThresh = topography.copyForkThreshold || 0.72;

    interface ArcSpec {
      source: string;
      target: string;
      rgb: [number, number, number];
      alpha: number;
      width: number;
      lift: number;
    }
    const specs: ArcSpec[] = [];
    const goldSeen = new Set<string>();
    const normPair = (a: string, b: string) => (a < b ? `${a}\0${b}` : `${b}\0${a}`);

    // Luminous Golden Selection Arcs radiating from selectedRepoId to every connected peer
    // (union of traceHops transitions, lineageLinks, and top similarityLinks)
    if (!traceTheatre.active && selectedRepoId && this.peaks.has(selectedRepoId)) {
      const addGoldenPeer = (peerId: string | null | undefined, liftBoost = 0) => {
        if (!peerId || peerId === selectedRepoId || !this.peaks.has(peerId)) return;
        const pk = normPair(selectedRepoId, peerId);
        if (goldSeen.has(pk)) return;
        goldSeen.add(pk);
        const isHoveredPeer = this.hoveredPeerRepoId === peerId;
        specs.push({
          source: selectedRepoId,
          target: peerId,
          rgb: isHoveredPeer ? [0.98, 0.87, 0.58] : [0.89, 0.67, 0.28],
          alpha: isHoveredPeer ? 1.0 : 0.72,
          width: isHoveredPeer ? 0.068 : 0.044,
          lift: (isHoveredPeer ? 0.72 : 0.58) + liftBoost,
        });
      };

      for (const hop of traceTheatre.hops) {
        if (hop.repoId === selectedRepoId && hop.prevRepoId) {
          addGoldenPeer(hop.prevRepoId, 0.08);
        } else if (hop.prevRepoId === selectedRepoId) {
          addGoldenPeer(hop.repoId, 0.08);
        }
      }
      for (const l of lineageLinks) {
        if (l.source === selectedRepoId) addGoldenPeer(l.target, 0.04);
        else if (l.target === selectedRepoId) addGoldenPeer(l.source, 0.04);
      }
      const peerSims = similarityLinks
        .filter(
          (s) =>
            (s.source === selectedRepoId || s.target === selectedRepoId) &&
            (s.kind === 'copy_fork' || s.score >= 0.3)
        )
        .sort((a, b) => b.score - a.score)
        .slice(0, 6);
      for (const s of peerSims) {
        addGoldenPeer(s.source === selectedRepoId ? s.target : s.source, 0);
      }
      if (this.hoveredPeerRepoId) {
        addGoldenPeer(this.hoveredPeerRepoId, 0.1);
      }
    }

    // Background 5 Links layer (lineage + similarity ribbons when 5 Links is toggled ON)
    if (showLinks) {
      for (const l of lineageLinks) {
        if (goldSeen.has(normPair(l.source, l.target))) continue;
        const isCopy = l.kind === 'copy-fork' || l.kind === 'copy_fork';
        specs.push({
          source: l.source,
          target: l.target,
          rgb: isCopy ? [0.92, 0.66, 0.22] : [0.24, 0.66, 0.80],
          alpha: traceTheatre.active ? 0.26 : isCopy ? 0.90 : 0.56,
          width: isCopy ? 0.048 : 0.030,
          lift: isCopy ? 0.78 : 0.64,
        });
      }

      for (const s of similarityLinks) {
        if (goldSeen.has(normPair(s.source, s.target))) continue;
        const isCopyFork = s.kind === 'copy_fork' || s.score >= copyForkThresh;
        const srcComm = this.similarityCommunities.get(s.source);
        const tgtComm = this.similarityCommunities.get(s.target);
        const sameCluster = Boolean(
          srcComm && tgtComm && srcComm.kind === 'cluster' && srcComm.clusterId === tgtComm.clusterId
        );
        const isSimDrape = this.scene.drapeMode === 'similarity';
        const arcRgb: [number, number, number] = isCopyFork
          ? [0.94, 0.66, 0.27]
          : sameCluster && srcComm
          ? srcComm.rgb
          : srcComm?.kind === 'cluster'
          ? srcComm.rgb
          : tgtComm?.kind === 'cluster'
          ? tgtComm.rgb
          : [0.35, 0.56, 0.68];
        specs.push({
          source: s.source,
          target: s.target,
          rgb: arcRgb,
          alpha: traceTheatre.active
            ? 0.22
            : isCopyFork
            ? 0.94
            : sameCluster
            ? isSimDrape
              ? 0.72
              : 0.54
            : isSimDrape
            ? 0.38
            : 0.34,
          width: isCopyFork ? 0.048 : sameCluster && isSimDrape ? 0.032 : 0.024,
          lift: isCopyFork ? 0.78 : sameCluster ? 0.52 : 0.44,
        });
      }
    }

    if (specs.length === 0) {
      this.arcVertexCount = 0;
      this.arcsDirty = false;
      return;
    }

    const segs = 28;
    const floatsPerVert = 9;
    const vertsPerArc = segs * 6;
    const buf = new Float32Array(specs.length * vertsPerArc * floatsPerVert);
    let ptr = 0;
    const surfList: PeakSurfacePoint[] = this.peakList;
    const [camX, camY, camZ] = this.camEye;

    for (const spec of specs) {
      const pA = this.peaks.get(spec.source);
      const pB = this.peaks.get(spec.target);
      if (!pA || !pB) continue;

      const yA = evalSurfaceHeight(pA.x, pA.z, surfList) + 0.14;
      const yB = evalSurfaceHeight(pB.x, pB.z, surfList) + 0.14;
      const mx = (pA.x + pB.x) * 0.5;
      const mz = (pA.z + pB.z) * 0.5;
      const dist = Math.hypot(pB.x - pA.x, pB.z - pA.z);
      const my = Math.max(yA, yB) + spec.lift + dist * 0.18;

      const evalArc = (t: number): [number, number, number] => {
        const u = 1 - t;
        return [
          u * u * pA.x + 2 * u * t * mx + t * t * pB.x,
          u * u * yA + 2 * u * t * my + t * t * yB,
          u * u * pA.z + 2 * u * t * mz + t * t * pB.z,
        ];
      };

      const evalBinormal = (t: number, pos: [number, number, number]): [number, number, number] => {
        const u = 1 - t;
        const tx = 2 * u * (mx - pA.x) + 2 * t * (pB.x - mx);
        const ty = 2 * u * (my - yA) + 2 * t * (yB - my);
        const tz = 2 * u * (mz - pA.z) + 2 * t * (pB.z - mz);
        const vx = camX - pos[0];
        const vy = camY - pos[1];
        const vz = camZ - pos[2];
        let bx = ty * vz - tz * vy;
        let by = tz * vx - tx * vz;
        let bz = tx * vy - ty * vx;
        const bLen = Math.hypot(bx, by, bz) || 1.0;
        return [(bx / bLen) * spec.width, (by / bLen) * spec.width, (bz / bLen) * spec.width];
      };

      const pushVert = (
        pos: [number, number, number],
        bin: [number, number, number],
        sign: number,
        t: number
      ) => {
        buf[ptr++] = pos[0] + bin[0] * sign;
        buf[ptr++] = pos[1] + bin[1] * sign;
        buf[ptr++] = pos[2] + bin[2] * sign;
        buf[ptr++] = t;
        buf[ptr++] = sign;
        buf[ptr++] = spec.rgb[0];
        buf[ptr++] = spec.rgb[1];
        buf[ptr++] = spec.rgb[2];
        buf[ptr++] = spec.alpha;
      };

      for (let i = 0; i < segs; i++) {
        const t0 = i / segs;
        const t1 = (i + 1) / segs;
        const q0 = evalArc(t0);
        const q1 = evalArc(t1);
        const b0 = evalBinormal(t0, q0);
        const b1 = evalBinormal(t1, q1);

        pushVert(q0, b0, -1, t0);
        pushVert(q0, b0, 1, t0);
        pushVert(q1, b1, -1, t1);

        pushVert(q1, b1, -1, t1);
        pushVert(q0, b0, 1, t0);
        pushVert(q1, b1, 1, t1);
      }
    }

    this.arcVertexCount = ptr / floatsPerVert;
    this.lastArcCamEye = [camX, camY, camZ];
    gl.bindBuffer(gl.ARRAY_BUFFER, this.arcVbo);
    gl.bufferData(gl.ARRAY_BUFFER, buf.subarray(0, ptr), gl.DYNAMIC_DRAW);
    this.arcsDirty = false;
  }

  private renderWebGL2(): void {
    const gl = this.gl;
    if (!gl || !this.scene) return;

    // Pure Obsidian Dark clearColor (#04070d) / 3 AM low-glare obsidian
    if (this.scene.mode3am) {
      gl.clearColor(0.012, 0.019, 0.033, 1.0);
    } else {
      gl.clearColor(0.0157, 0.0275, 0.051, 1.0);
    }
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);

    const count = Math.min(MAX_PEAKS, this.peakList.length);
    for (let i = 0; i < count; i++) {
      const p = this.peakList[i];
      const o = i * 4;
      this.peakPosElev[o + 0] = p.x;
      this.peakPosElev[o + 1] = p.z;
      this.peakPosElev[o + 2] = p.peakH;
      this.peakPosElev[o + 3] = p.sigma;

      this.peakData[o + 0] = p.drift01;
      this.peakData[o + 1] = p.entropy01;
      this.peakData[o + 2] = p.ontology01;
      this.peakData[o + 3] = p.practice01;

      this.peakVis[o + 0] = p.filterAlpha;
      this.peakVis[o + 1] = p.selected01;
      this.peakVis[o + 2] = p.sacred01;
      this.peakVis[o + 3] = p.beaconEnergy;

      this.peakCluster[o + 0] = p.clusterRgb[0];
      this.peakCluster[o + 1] = p.clusterRgb[1];
      this.peakCluster[o + 2] = p.clusterRgb[2];
      this.peakCluster[o + 3] = p.clusterKindWeight;
    }

    // 1. Gaussian Topography Mesh
    gl.disable(gl.BLEND);
    gl.depthMask(true);
    gl.useProgram(this.terrainProg);
    gl.uniformMatrix4fv(this.terrainLocs.uViewProj, false, this.viewProjMat);
    gl.uniform1i(this.terrainLocs.uPeakCount, count);
    gl.uniform4fv(this.terrainLocs.uPeakPosElev, this.peakPosElev);
    gl.uniform4fv(this.terrainLocs.uPeakData, this.peakData);
    gl.uniform4fv(this.terrainLocs.uPeakVis, this.peakVis);
    gl.uniform4fv(this.terrainLocs.uPeakCluster, this.peakCluster);
    gl.uniform3f(this.terrainLocs.uCameraPos, this.camEye[0], this.camEye[1], this.camEye[2]);
    gl.uniform1f(this.terrainLocs.uTime, this.time);
    gl.uniform1i(this.terrainLocs.uDrapeMode, DRAPE_TO_INT[this.scene.drapeMode]);
    gl.uniform1f(this.terrainLocs.uDim3am, this.scene.mode3am ? 1.0 : 0.0);
    gl.uniform1f(this.terrainLocs.uLightTheme, 0.0);

    gl.bindVertexArray(this.terrainVao);
    gl.drawElements(gl.TRIANGLES, this.terrainIndexCount, gl.UNSIGNED_INT, 0);

    // 2. Translucent Architectural Meridian Wall (X = 0)
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    gl.depthMask(false);
    gl.useProgram(this.meridianProg);
    gl.uniformMatrix4fv(this.meridianLocs.uViewProj, false, this.viewProjMat);
    gl.uniform1f(this.meridianLocs.uDim3am, this.scene.mode3am ? 1.0 : 0.0);
    gl.bindVertexArray(this.meridianVao);
    gl.drawArrays(gl.TRIANGLES, 0, 6);

    // 3. Curved 3D Luminous Additive Arc Ribbons (Golden Selection Arcs + 5 Links)
    const camMovedForArcs =
      this.arcVertexCount > 0 &&
      Math.hypot(
        this.camEye[0] - this.lastArcCamEye[0],
        this.camEye[1] - this.lastArcCamEye[1],
        this.camEye[2] - this.lastArcCamEye[2]
      ) > 0.04;
    if (this.arcsDirty || camMovedForArcs) {
      this.rebuildArcGeometry(gl);
    }
    if (this.arcVertexCount > 0) {
      gl.blendFunc(gl.ONE, gl.ONE);
      gl.useProgram(this.arcProg);
      gl.uniformMatrix4fv(this.arcLocs.uViewProj, false, this.viewProjMat);
      gl.uniform1f(this.arcLocs.uDim3am, this.scene.mode3am ? 1.0 : 0.0);
      gl.bindVertexArray(this.arcVao);
      gl.drawArrays(gl.TRIANGLES, 0, this.arcVertexCount);
    }

    // 4. Luminous Moving Trace Packets in WebGL2 (both full 6 Trace Theatre & live ambient trace)
    if (this.isAnyTraceFlowVisible() && this.packetVbo) {
      const { curr, prev } = this.getActiveTracePair();
      const pCur = curr ? this.peaks.get(curr.repoId) : null;
      const pPrev = (prev ? this.peaks.get(prev.repoId) : null) ?? pCur;
      if (pCur && pPrev && curr) {
        const rawT = this.getTraceProgress01();
        const eased = rawT < 0.5 ? 2 * rawT * rawT : 1 - Math.pow(-2 * rawT + 2, 2) / 2;
        const y0 = evalSurfaceHeight(pPrev.x, pPrev.z, this.peakList) + 0.30;
        const y1 = evalSurfaceHeight(pCur.x, pCur.z, this.peakList) + 0.30;
        const dist = Math.hypot(pCur.x - pPrev.x, pCur.z - pPrev.z);
        const mx = (pPrev.x + pCur.x) * 0.5;
        const mz = (pPrev.z + pCur.z) * 0.5;
        const my = Math.max(y0, y1) + 0.65 + dist * 0.22;

        const pktData = new Float32Array(7 * 8);
        const isErr = curr.severity === 'error';
        const col: [number, number, number] = isErr
          ? [0.898, 0.282, 0.302]
          : [0.37, 0.92, 0.83];

        for (let k = 0; k < 7; k++) {
          const tk = clamp(eased - k * 0.05, 0, 1);
          const u = 1 - tk;
          const px = u * u * pPrev.x + 2 * u * tk * mx + tk * tk * pCur.x;
          const py = u * u * y0 + 2 * u * tk * my + tk * tk * y1;
          const pz = u * u * pPrev.z + 2 * u * tk * mz + tk * tk * pCur.z;
          const o = k * 8;
          pktData[o + 0] = px;
          pktData[o + 1] = py;
          pktData[o + 2] = pz;
          pktData[o + 3] = k === 0 ? col[0] : 0.85;
          pktData[o + 4] = k === 0 ? col[1] : 0.68;
          pktData[o + 5] = k === 0 ? col[2] : 0.32;
          pktData[o + 6] = 1.0 - k * 0.13;
          pktData[o + 7] = 28.0 - k * 3.0;
        }

        gl.blendFunc(gl.ONE, gl.ONE);
        gl.useProgram(this.packetProg);
        gl.uniformMatrix4fv(this.packetLocs.uViewProj, false, this.viewProjMat);
        gl.uniform1f(this.packetLocs.uDpr, this.dpr);
        gl.bindBuffer(gl.ARRAY_BUFFER, this.packetVbo);
        gl.bufferData(gl.ARRAY_BUFFER, pktData, gl.DYNAMIC_DRAW);
        gl.bindVertexArray(this.packetVao);
        gl.drawArrays(gl.POINTS, 0, 7);
      }
    }

    gl.depthMask(true);
    gl.disable(gl.BLEND);
    gl.bindVertexArray(null);
  }

  private collectAmbientGhostHops(
    hops: TraceTheatreHop[],
    activeIdx: number,
    maxGhosts = 3
  ): Array<{
    hop: TraceTheatreHop;
    hopIndex: number;
    originPeak: PeakAnimState;
    destPeak: PeakAnimState;
  }> {
    const total = hops.length;
    if (total < 2) return [];
    const results: Array<{
      hop: TraceTheatreHop;
      hopIndex: number;
      originPeak: PeakAnimState;
      destPeak: PeakAnimState;
    }> = [];
    const seenPairs = new Set<string>();
    const activeHop = hops[activeIdx];
    if (activeHop?.isCrossRepo && activeHop.prevRepoId && activeHop.prevRepoId !== activeHop.repoId) {
      seenPairs.add(`${activeHop.prevRepoId}->${activeHop.repoId}`);
    }

    for (let stepBack = 1; stepBack < total && results.length < maxGhosts; stepBack++) {
      const candIdx = (activeIdx - stepBack + total) % total;
      const cand = hops[candIdx];
      if (!cand || !cand.isCrossRepo || !cand.prevRepoId || cand.prevRepoId === cand.repoId) {
        continue;
      }
      const pairKey = `${cand.prevRepoId}->${cand.repoId}`;
      if (seenPairs.has(pairKey)) continue;
      const originPeak = this.peaks.get(cand.prevRepoId);
      const destPeak = this.peaks.get(cand.repoId);
      if (!originPeak || !destPeak || originPeak === destPeak) continue;
      seenPairs.add(pairKey);
      results.push({ hop: cand, hopIndex: candIdx, originPeak, destPeak });
    }
    return results;
  }

  private placeNonCollidingPill(
    anchorX: number,
    anchorY: number,
    boxW: number,
    boxH: number,
    W: number,
    H: number,
    obstacles: ScreenRect[]
  ): { x: number; y: number } {
    const ts = this.getCanvasTypography().eff;
    const pad = Math.round(6 * ts);
    const minX = 14;
    const maxX = Math.max(minX, W - boxW - 14);
    const minY = Math.round(14 * Math.max(1, ts));
    const maxY = Math.max(minY, H - boxH - Math.round(82 * Math.max(1, ts)));

    const offsets: Array<[number, number]> = [
      [0, Math.round(-44 * ts)],
      [0, Math.round(-68 * ts)],
      [0, Math.round(-92 * ts)],
      [0, Math.round(26 * ts)],
      [0, Math.round(50 * ts)],
      [-(boxW * 0.55 + Math.round(16 * ts)), Math.round(-36 * ts)],
      [boxW * 0.55 + Math.round(16 * ts), Math.round(-36 * ts)],
      [-(boxW * 0.55 + Math.round(16 * ts)), Math.round(24 * ts)],
      [boxW * 0.55 + Math.round(16 * ts), Math.round(24 * ts)],
      [0, Math.round(-116 * ts)],
      [0, Math.round(74 * ts)],
      [-(boxW * 0.8 + Math.round(20 * ts)), Math.round(-64 * ts)],
      [boxW * 0.8 + Math.round(20 * ts), Math.round(-64 * ts)],
    ];

    const overlapArea = (a: ScreenRect, b: ScreenRect): number => {
      const ix = Math.max(0, Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0));
      const iy = Math.max(0, Math.min(a.y1, b.y1) - Math.max(a.y0, b.y0));
      return ix * iy;
    };

    let bestX = clamp(anchorX - boxW * 0.5, minX, maxX);
    let bestY = clamp(anchorY - Math.round(44 * ts), minY, maxY);
    let bestScore = Infinity;

    for (let i = 0; i < offsets.length; i++) {
      const [ox, oy] = offsets[i];
      const cx = clamp(anchorX + ox - boxW * 0.5, minX, maxX);
      const cy = clamp(anchorY + oy, minY, maxY);
      const cand: ScreenRect = { x0: cx, y0: cy, x1: cx + boxW, y1: cy + boxH };

      let touches = false;
      let area = 0;
      for (let j = 0; j < obstacles.length; j++) {
        if (rectsOverlap(cand, obstacles[j], pad)) {
          touches = true;
          area += overlapArea(padRect(cand, pad)!, obstacles[j]);
        }
      }
      if (!touches) {
        return { x: cx, y: cy };
      }
      const distPenalty = Math.hypot(cx + boxW * 0.5 - anchorX, cy + boxH * 0.5 - anchorY) * 0.15;
      const score = area + distPenalty;
      if (score < bestScore) {
        bestScore = score;
        bestX = cx;
        bestY = cy;
      }
    }

    // Final upward sweep if all local offsets were dense
    const sweepStep = Math.max(20, Math.round(boxH + 4 * ts));
    for (let y = bestY - sweepStep; y >= minY; y -= sweepStep) {
      const cand: ScreenRect = { x0: bestX, y0: y, x1: bestX + boxW, y1: y + boxH };
      if (!obstacles.some((o) => rectsOverlap(cand, o, pad))) {
        return { x: bestX, y };
      }
    }
    return { x: bestX, y: bestY };
  }

  private renderGhostDeltaOverlay(
    ctx: CanvasRenderingContext2D,
    W: number,
    H: number
  ): void {
    if (!this.scene?.showGhostDelta || !this.scene.baselineElevations) return;
    const baselines = this.scene.baselineElevations;
    const modeMul = this.scene.mode3am ? 0.78 : 0.94;
    const ringSegs = 24;

    for (let i = 0; i < this.peakList.length; i++) {
      const p = this.peakList[i];
      const repo = p.repo;
      const baseRaw = baselines[repo.id];
      if (typeof baseRaw !== 'number' || !Number.isFinite(baseRaw)) continue;

      const basePeakH = computePeakTargetHeight(baseRaw);
      const currPeakH = p.targetH;
      const deltaH = currPeakH - basePeakH;
      const rawDelta = repo.elevation - baseRaw;
      if (Math.abs(deltaH) < 0.05 && Math.abs(rawDelta) < 0.06) continue;

      const surfY = evalSurfaceHeight(p.x, p.z, this.peakList);
      const neighborBase = Math.max(0, surfY - p.peakH);
      const isOnto = repo.governanceSide === 'ontology';
      const parcelScale = clamp(
        0.86 +
          Math.log10(1 + Math.max(0, repo.commitCount)) * 0.09 +
          Math.min(6, repo.milestoneCount) * 0.025 +
          clamp(repo.ontologyScore, 0, 1) * 0.1,
        0.86,
        1.14
      );
      const halfX = (0.65 + (isOnto ? 0.04 : 0.0)) * parcelScale * 0.5;
      const halfZ = (0.51 + (isOnto ? 0.03 : 0.0)) * parcelScale * 0.5;
      const plinthH = 0.044 + (repo.ontologyScore >= 0.45 || repo.practices.length >= 2 ? 0.02 : 0);
      const currDeckY = surfY - 0.016 + plinthH;
      const ghostDeckY = neighborBase + basePeakH - 0.016 + plinthH;

      const isGrowth = deltaH > 0;
      const primaryStroke = isGrowth
        ? 'rgba(56, 189, 248, 0.78)'
        : 'rgba(217, 155, 56, 0.78)';
      const outerStroke = isGrowth
        ? 'rgba(56, 189, 248, 0.36)'
        : 'rgba(217, 155, 56, 0.36)';
      const badgeFg = isGrowth ? '#7dd3fc' : '#f5c56b';

      ctx.save();
      ctx.globalAlpha = clamp(p.filterAlpha * modeMul, 0.22, 0.95);

      // Two concentric static dashed 3D ghost rings at baseline elevation height
      const rings = [
        { scale: 0.96, yOff: 0, stroke: primaryStroke, width: 1.25, dash: [4, 3] },
        { scale: 0.64, yOff: 0.012, stroke: outerStroke, width: 0.9, dash: [3, 3] },
      ];
      let rimAnchor: { sx: number; sy: number } | null = null;
      for (let rIdx = 0; rIdx < rings.length; rIdx++) {
        const ring = rings[rIdx];
        const rx = halfX * ring.scale;
        const rz = halfZ * ring.scale;
        const pts: Array<{ sx: number; sy: number }> = [];
        let ok = true;
        for (let s = 0; s < ringSegs; s++) {
          const ang = (s / ringSegs) * Math.PI * 2;
          const sp = projectToScreen(
            p.x + Math.cos(ang) * rx,
            ghostDeckY + ring.yOff,
            p.z + Math.sin(ang) * rz,
            this.viewProjMat,
            W,
            H
          );
          if (!sp) {
            ok = false;
            break;
          }
          pts.push(sp);
        }
        if (!ok || pts.length < 3) continue;
        if (rIdx === 0) {
          rimAnchor = pts[0]; // right-hand rim of outer ghost ring
        }
        ctx.beginPath();
        ctx.moveTo(pts[0].sx, pts[0].sy);
        for (let s = 1; s < pts.length; s++) {
          ctx.lineTo(pts[s].sx, pts[s].sy);
        }
        ctx.closePath();
        ctx.strokeStyle = ring.stroke;
        ctx.lineWidth = ring.width;
        ctx.setLineDash(ring.dash);
        ctx.stroke();
      }
      ctx.setLineDash([]);

      // Subtle vertical dotted hairline connecting current deck and baseline ghost ring
      const currCenter = projectToScreen(p.x, currDeckY, p.z, this.viewProjMat, W, H);
      const ghostCenter = projectToScreen(p.x, ghostDeckY, p.z, this.viewProjMat, W, H);
      if (currCenter && ghostCenter) {
        ctx.beginPath();
        ctx.moveTo(currCenter.sx, currCenter.sy);
        ctx.lineTo(ghostCenter.sx, ghostCenter.sy);
        ctx.strokeStyle = primaryStroke;
        ctx.lineWidth = 1.0;
        ctx.setLineDash([2, 2]);
        ctx.stroke();
        ctx.setLineDash([]);

        ctx.beginPath();
        ctx.arc(ghostCenter.sx, ghostCenter.sy, 2.2, 0, Math.PI * 2);
        ctx.fillStyle = primaryStroke;
        ctx.fill();
      }

      // Tiny crisp +Δ / -Δ delta badge anchored cleanly on outer ghost ring rim
      if (rimAnchor) {
        const deltaTxt = `${isGrowth ? '+' : '-'}${Math.abs(rawDelta).toFixed(1)}Δ`;
        ctx.font = `700 8px ${CANVAS_FONT_MONO}`;
        const tw = Math.ceil(ctx.measureText(deltaTxt).width + 6);
        const th = 11;
        const bx = Math.round(rimAnchor.sx + 4);
        const by = Math.round(rimAnchor.sy - th * 0.5);
        drawRoundedRect(ctx, bx, by, tw, th, 2);
        ctx.fillStyle = 'rgba(5, 10, 18, 0.86)';
        ctx.fill();
        ctx.strokeStyle = primaryStroke;
        ctx.lineWidth = 0.75;
        ctx.stroke();
        ctx.fillStyle = badgeFg;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(deltaTxt, bx + tw * 0.5, by + th * 0.5 + 0.4);
      }

      ctx.restore();
    }
  }

  private renderHoverBeaconOverlay(ctx: CanvasRenderingContext2D, W: number, H: number): void {
    if (!this.scene) return;
    const modeMul = this.scene.mode3am ? 0.8 : 1.0;

    for (let i = 0; i < this.peakList.length; i++) {
      const p = this.peakList[i];
      if (p.beaconEnergy <= 0.01) continue;

      const energy = p.beaconEnergy;
      const alphaMul = energy * modeMul;
      const surfY = evalSurfaceHeight(p.x, p.z, this.peakList);
      const basePt = projectToScreen(p.x, surfY + 0.06, p.z, this.viewProjMat, W, H);
      if (!basePt || !basePt.visible) continue;
      const topPt = projectToScreen(p.x, surfY + 1.48, p.z, this.viewProjMat, W, H);

      ctx.save();

      // 1. Grounded cyan radial bloom hugging the mountain summit
      ctx.save();
      ctx.translate(basePt.sx, basePt.sy);
      ctx.scale(1.0, 0.52);
      const bloom = ctx.createRadialGradient(0, 0, 4, 0, 0, 52);
      bloom.addColorStop(0.0, `rgba(103, 232, 249, ${(0.34 * alphaMul).toFixed(3)})`);
      bloom.addColorStop(0.45, `rgba(56, 189, 248, ${(0.16 * alphaMul).toFixed(3)})`);
      bloom.addColorStop(1.0, 'rgba(56, 189, 248, 0.0)');
      ctx.beginPath();
      ctx.arc(0, 0, 52, 0, Math.PI * 2);
      ctx.fillStyle = bloom;
      ctx.fill();
      ctx.restore();

      // 2. Subtle tapered vertical cyan light column + crisp luminous core spine
      if (topPt) {
        const colGrad = ctx.createLinearGradient(basePt.sx, basePt.sy, topPt.sx, topPt.sy);
        colGrad.addColorStop(0.0, `rgba(103, 232, 249, ${(0.44 * alphaMul).toFixed(3)})`);
        colGrad.addColorStop(0.42, `rgba(56, 189, 248, ${(0.18 * alphaMul).toFixed(3)})`);
        colGrad.addColorStop(1.0, 'rgba(56, 189, 248, 0.0)');

        const baseHalfW = 13 * (0.75 + 0.25 * energy);
        const topHalfW = 4.0;
        ctx.beginPath();
        ctx.moveTo(basePt.sx - baseHalfW, basePt.sy);
        ctx.lineTo(basePt.sx + baseHalfW, basePt.sy);
        ctx.lineTo(topPt.sx + topHalfW, topPt.sy);
        ctx.lineTo(topPt.sx - topHalfW, topPt.sy);
        ctx.closePath();
        ctx.fillStyle = colGrad;
        ctx.fill();

        const spineGrad = ctx.createLinearGradient(basePt.sx, basePt.sy, topPt.sx, topPt.sy);
        spineGrad.addColorStop(0.0, `rgba(224, 242, 254, ${(0.84 * alphaMul).toFixed(3)})`);
        spineGrad.addColorStop(0.55, `rgba(103, 232, 249, ${(0.40 * alphaMul).toFixed(3)})`);
        spineGrad.addColorStop(1.0, 'rgba(103, 232, 249, 0.0)');
        ctx.beginPath();
        ctx.moveTo(basePt.sx, basePt.sy);
        ctx.lineTo(topPt.sx, topPt.sy);
        ctx.strokeStyle = spineGrad;
        ctx.lineWidth = 1.8;
        ctx.stroke();
      }

      // 3. Pulsing 3D cyan locator ring + expanding radar wave + cardinal lock ticks
      const pulse = 0.84 + 0.16 * Math.sin(this.time * 5.8);
      const rx = 32 * (0.94 + 0.06 * energy);
      const ry = rx * 0.52;

      ctx.beginPath();
      ctx.ellipse(basePt.sx, basePt.sy, rx, ry, 0, 0, Math.PI * 2);
      ctx.fillStyle = `rgba(56, 189, 248, ${(0.15 * alphaMul).toFixed(3)})`;
      ctx.fill();
      ctx.strokeStyle = `rgba(103, 232, 249, ${(0.94 * alphaMul * pulse).toFixed(3)})`;
      ctx.lineWidth = 2.0;
      ctx.stroke();

      // Secondary inner lock ring
      ctx.beginPath();
      ctx.ellipse(basePt.sx, basePt.sy, rx * 0.72, ry * 0.72, 0, 0, Math.PI * 2);
      ctx.strokeStyle = `rgba(224, 242, 254, ${(0.58 * alphaMul).toFixed(3)})`;
      ctx.lineWidth = 1.0;
      ctx.stroke();

      // Expanding rhythmic wave ring
      const wavePhase = (this.time * 1.35) % 1.0;
      const waveRx = 26 + wavePhase * 26;
      const waveRy = waveRx * 0.52;
      ctx.beginPath();
      ctx.ellipse(basePt.sx, basePt.sy, waveRx, waveRy, 0, 0, Math.PI * 2);
      ctx.strokeStyle = `rgba(103, 232, 249, ${((1.0 - wavePhase) * 0.74 * alphaMul).toFixed(3)})`;
      ctx.lineWidth = 1.4;
      ctx.stroke();

      // 4 crisp cardinal lock ticks on locator ring
      const tickLen = 5.5;
      ctx.strokeStyle = `rgba(224, 242, 254, ${(0.90 * alphaMul).toFixed(3)})`;
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(basePt.sx - rx - tickLen, basePt.sy);
      ctx.lineTo(basePt.sx - rx + 2, basePt.sy);
      ctx.moveTo(basePt.sx + rx - 2, basePt.sy);
      ctx.lineTo(basePt.sx + rx + tickLen, basePt.sy);
      ctx.moveTo(basePt.sx, basePt.sy - ry - tickLen * 0.7);
      ctx.lineTo(basePt.sx, basePt.sy - ry + 1.5);
      ctx.moveTo(basePt.sx, basePt.sy + ry - 1.5);
      ctx.lineTo(basePt.sx, basePt.sy + ry + tickLen * 0.7);
      ctx.stroke();

      ctx.restore();
    }
  }

  private renderTraceTheatreOverlay(
    ctx: CanvasRenderingContext2D,
    W: number,
    H: number,
    nextHits: HitTarget[],
    placedLabels: ScreenRect[]
  ): void {
    const tt = this.scene?.traceTheatre;
    // Dead-calm Frame 0: render animated trace comets strictly when 6 Trace Theatre is active
    if (!tt || !tt.active) return;
    const { curr, prev, idx, total } = this.getActiveTracePair();
    if (!curr || total === 0) return;

    const isAmbientOnly = !tt.active && Boolean(tt.ambientActive);
    const isActiveArcHovered =
      this.hoveredHit?.kind === 'trace-arc' && this.hoveredHit.traceHopIndex === idx;
    const currPeak = this.peaks.get(curr.repoId);
    if (!currPeak) return;
    const prevPeak = prev ? this.peaks.get(prev.repoId) : null;

    const rawT = this.getTraceProgress01();
    const eased = rawT < 0.5 ? 2 * rawT * rawT : 1 - Math.pow(-2 * rawT + 2, 2) / 2;
    const modeMul = this.scene?.mode3am ? 0.82 : 1.0;
    const baseMul = isAmbientOnly ? (isActiveArcHovered ? 0.98 : 0.86) : 1.0;
    const alphaMul = modeMul * baseMul;
    const isErr = curr.severity === 'error';

    const currSurfY = evalSurfaceHeight(currPeak.x, currPeak.z, this.peakList);
    const currDeckY = currSurfY + 0.14;

    let dotScreen: { sx: number; sy: number; visible: boolean } | null = null;
    let captionAnchor: { sx: number; sy: number } | null = null;
    const hopSummaryL1 =
      curr.isCrossRepo && curr.prevRepoId
        ? `Live Trace Hop ${idx + 1}/${total}: ${curr.prevRepoId} → ${curr.repoId}`
        : `Live Trace Event ${idx + 1}/${total}: ${curr.repoId}`;
    const hopSummaryL2 = `${curr.isOtel ? 'OTLP Span' : curr.kind.toUpperCase()}${
      curr.durationMs ? ` · ${Math.round(curr.durationMs)}ms` : ''
    } · ${isAmbientOnly ? 'Click filament to open Trace Ribbon' : curr.label}`;

    ctx.save();

    // Tier 0 Ambient Multi-Hop Ghost Filaments: render previous 3 chronological cross-repo hops
    // with smooth ~3s decaying opacity (~0.42, ~0.26, ~0.14) and slender widths (1.55, 1.25, 1.0px)
    if (isAmbientOnly) {
      const ghosts = this.collectAmbientGhostHops(tt.hops, idx, 3);
      const ghostStartAlpha = [0.48, 0.32, 0.19];
      const ghostEndAlpha = [0.34, 0.2, 0.07];
      const ghostWidths = [1.55, 1.25, 1.0];

      for (let gIdx = ghosts.length - 1; gIdx >= 0; gIdx--) {
        const g = ghosts[gIdx];
        const gHovered =
          this.hoveredHit?.kind === 'trace-arc' && this.hoveredHit.traceHopIndex === g.hopIndex;
        const gErr = g.hop.severity === 'error';
        const decayedAlpha =
          ghostStartAlpha[gIdx] + (ghostEndAlpha[gIdx] - ghostStartAlpha[gIdx]) * rawT;
        const gAlpha = (gHovered ? 0.88 : decayedAlpha) * modeMul;
        const gWidth = gHovered ? 2.4 : ghostWidths[gIdx];

        const oSurf = evalSurfaceHeight(g.originPeak.x, g.originPeak.z, this.peakList);
        const dSurf = evalSurfaceHeight(g.destPeak.x, g.destPeak.z, this.peakList);
        const gx0 = g.originPeak.x;
        const gy0 = oSurf + 0.22;
        const gz0 = g.originPeak.z;
        const gx2 = g.destPeak.x;
        const gy2 = dSurf + 0.22;
        const gz2 = g.destPeak.z;
        const gDist = Math.hypot(gx2 - gx0, gz2 - gz0);
        const gx1 = (gx0 + gx2) * 0.5;
        const gy1 = Math.max(gy0, gy2) + 0.58 + gDist * 0.2;
        const gz1 = (gz0 + gz2) * 0.5;

        const gPts: Array<{ sx: number; sy: number }> = [];
        for (let s = 0; s <= 22; s++) {
          const t = s / 22;
          const u = 1 - t;
          const px = u * u * gx0 + 2 * u * t * gx1 + t * t * gx2;
          const py = u * u * gy0 + 2 * u * t * gy1 + t * t * gy2;
          const pz = u * u * gz0 + 2 * u * t * gz1 + t * t * gz2;
          const sp = projectToScreen(px, py, pz, this.viewProjMat, W, H);
          if (sp) gPts.push(sp);
        }

        if (gPts.length >= 2) {
          const gGrad = ctx.createLinearGradient(
            gPts[0].sx,
            gPts[0].sy,
            gPts[gPts.length - 1].sx,
            gPts[gPts.length - 1].sy
          );
          gGrad.addColorStop(0.0, `rgba(217, 155, 56, ${(gAlpha * 0.72).toFixed(3)})`);
          gGrad.addColorStop(0.5, `rgba(186, 214, 218, ${(gAlpha * 0.85).toFixed(3)})`);
          gGrad.addColorStop(
            1.0,
            gErr
              ? `rgba(229, 72, 77, ${(gAlpha * 1.15).toFixed(3)})`
              : `rgba(94, 234, 212, ${(gAlpha * 1.1).toFixed(3)})`
          );

          ctx.beginPath();
          ctx.moveTo(gPts[0].sx, gPts[0].sy);
          for (let k = 1; k < gPts.length; k++) {
            ctx.lineTo(gPts[k].sx, gPts[k].sy);
          }
          ctx.strokeStyle = gGrad;
          ctx.lineWidth = gWidth;
          ctx.lineCap = 'round';
          ctx.stroke();

          // Subtle receding destination ring grounding the ghost trail on its peak
          const gDestPt = projectToScreen(gx2, dSurf + 0.08, gz2, this.viewProjMat, W, H);
          if (gDestPt && gDestPt.visible) {
            ctx.beginPath();
            ctx.ellipse(gDestPt.sx, gDestPt.sy, 20, 10.5, 0, 0, Math.PI * 2);
            ctx.strokeStyle = gErr
              ? `rgba(229, 72, 77, ${(gAlpha * 0.85).toFixed(3)})`
              : `rgba(94, 234, 212, ${(gAlpha * 0.8).toFixed(3)})`;
            ctx.lineWidth = gHovered ? 1.5 : 1.0;
            ctx.stroke();
          }

          const gL1 = `Recent Trace Hop ${g.hopIndex + 1}/${total}: ${g.hop.prevRepoId} → ${g.hop.repoId}`;
          const gL2 = `${g.hop.isOtel ? 'OTLP Span' : g.hop.kind.toUpperCase()}${
            g.hop.durationMs ? ` · ${Math.round(g.hop.durationMs)}ms` : ''
          } · Click ghost filament to jump here`;

          for (let k = 3; k < gPts.length - 3; k += 3) {
            const fp = gPts[k];
            nextHits.push({
              kind: 'trace-arc',
              repoId: g.hop.repoId,
              traceHopIndex: g.hopIndex,
              rect: { x0: fp.sx - 14, y0: fp.sy - 14, x1: fp.sx + 14, y1: fp.sy + 14 },
              ndcZ: -0.84 + gIdx * 0.02,
              reticleL1: gL1,
              reticleL2: gL2,
            });
          }
        }
      }
    }

    if (prevPeak && prevPeak !== currPeak) {
      const prevSurfY = evalSurfaceHeight(prevPeak.x, prevPeak.z, this.peakList);
      const x0 = prevPeak.x;
      const y0 = prevSurfY + 0.24;
      const z0 = prevPeak.z;
      const x2 = currPeak.x;
      const y2 = currDeckY + 0.1;
      const z2 = currPeak.z;
      const dist = Math.hypot(x2 - x0, z2 - z0);
      const x1 = (x0 + x2) * 0.5;
      const y1 = Math.max(y0, y2) + 0.65 + dist * 0.22;
      const z1 = (z0 + z2) * 0.5;

      const sampleArc = (t: number): [number, number, number] => {
        const u = 1 - t;
        return [
          u * u * x0 + 2 * u * t * x1 + t * t * x2,
          u * u * y0 + 2 * u * t * y1 + t * t * y2,
          u * u * z0 + 2 * u * t * z1 + t * t * z2,
        ];
      };

      // Warm amber-gold double ellipse on Origin Peak (prevPeak)
      const origPt = projectToScreen(x0, prevSurfY + 0.08, z0, this.viewProjMat, W, H);
      if (origPt && origPt.visible) {
        ctx.save();
        ctx.beginPath();
        ctx.ellipse(origPt.sx, origPt.sy, 24, 12.5, 0, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(217, 155, 56, ${(0.16 * alphaMul).toFixed(3)})`;
        ctx.fill();
        ctx.strokeStyle = `rgba(237, 209, 138, ${(0.92 * alphaMul).toFixed(3)})`;
        ctx.lineWidth = 1.75;
        ctx.stroke();

        ctx.beginPath();
        ctx.ellipse(origPt.sx, origPt.sy, 31, 16, 0, 0, Math.PI * 2);
        ctx.strokeStyle = `rgba(217, 155, 56, ${(0.48 * alphaMul).toFixed(3)})`;
        ctx.lineWidth = 1.05;
        ctx.setLineDash([4, 3]);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.restore();
      }

      // Full golden -> cyan (or Sacred Red on error) ballistic guide curve
      const fullPts: Array<{ sx: number; sy: number }> = [];
      for (let s = 0; s <= 28; s++) {
        const [px, py, pz] = sampleArc(s / 28);
        const sp = projectToScreen(px, py, pz, this.viewProjMat, W, H);
        if (sp) fullPts.push(sp);
      }
      if (fullPts.length >= 2) {
        const gFull = ctx.createLinearGradient(
          fullPts[0].sx,
          fullPts[0].sy,
          fullPts[fullPts.length - 1].sx,
          fullPts[fullPts.length - 1].sy
        );
        gFull.addColorStop(0, `rgba(217, 155, 56, ${(0.46 * alphaMul).toFixed(3)})`);
        gFull.addColorStop(0.55, `rgba(237, 209, 138, ${(0.4 * alphaMul).toFixed(3)})`);
        gFull.addColorStop(
          1,
          isErr
            ? `rgba(229, 72, 77, ${(0.68 * alphaMul).toFixed(3)})`
            : `rgba(94, 234, 212, ${(0.6 * alphaMul).toFixed(3)})`
        );
        ctx.beginPath();
        ctx.moveTo(fullPts[0].sx, fullPts[0].sy);
        for (let k = 1; k < fullPts.length; k++) {
          ctx.lineTo(fullPts[k].sx, fullPts[k].sy);
        }
        ctx.strokeStyle = gFull;
        ctx.lineWidth = isActiveArcHovered ? 2.6 : 1.75;
        ctx.stroke();

        // Register clickable hit boxes along the mid-flight ballistic curve
        if (isAmbientOnly) {
          for (let k = 3; k < fullPts.length - 3; k += 3) {
            const fp = fullPts[k];
            nextHits.push({
              kind: 'trace-arc',
              repoId: curr.repoId,
              traceHopIndex: idx,
              rect: { x0: fp.sx - 18, y0: fp.sy - 18, x1: fp.sx + 18, y1: fp.sy + 18 },
              ndcZ: -0.92,
              reticleL1: hopSummaryL1,
              reticleL2: hopSummaryL2,
            });
          }
        }
      }

      // Thick glowing progress comet arc up to eased
      const progPts: Array<{ sx: number; sy: number }> = [];
      const progEnd = Math.max(0.05, eased);
      for (let s = 0; s <= 22; s++) {
        const ttFrac = (s / 22) * progEnd;
        const [px, py, pz] = sampleArc(ttFrac);
        const sp = projectToScreen(px, py, pz, this.viewProjMat, W, H);
        if (sp) progPts.push(sp);
      }
      if (progPts.length >= 2) {
        const pFirst = progPts[0];
        const pLast = progPts[progPts.length - 1];
        const grad = ctx.createLinearGradient(pFirst.sx, pFirst.sy, pLast.sx, pLast.sy);
        grad.addColorStop(0, `rgba(217, 155, 56, ${(0.35 * alphaMul).toFixed(3)})`);
        grad.addColorStop(0.55, `rgba(237, 209, 138, ${(0.86 * alphaMul).toFixed(3)})`);
        grad.addColorStop(
          1,
          isErr
            ? `rgba(229, 72, 77, ${(0.98 * alphaMul).toFixed(3)})`
            : `rgba(94, 234, 212, ${(0.98 * alphaMul).toFixed(3)})`
        );
        ctx.beginPath();
        ctx.moveTo(pFirst.sx, pFirst.sy);
        for (let k = 1; k < progPts.length; k++) {
          ctx.lineTo(progPts[k].sx, progPts[k].sy);
        }
        ctx.strokeStyle = grad;
        ctx.lineWidth = isActiveArcHovered ? 3.8 : 3.0;
        ctx.lineCap = 'round';
        ctx.stroke();
      }

      const [dx, dy, dz] = sampleArc(eased);
      dotScreen = projectToScreen(dx, dy, dz, this.viewProjMat, W, H);
      captionAnchor = projectToScreen(x2, y2 + 0.28, z2, this.viewProjMat, W, H) ?? dotScreen;
    } else {
      dotScreen = projectToScreen(currPeak.x, currDeckY + 0.22, currPeak.z, this.viewProjMat, W, H);
      captionAnchor =
        projectToScreen(currPeak.x, currDeckY + 0.34, currPeak.z, this.viewProjMat, W, H) ??
        dotScreen;
    }

    // Destination Peak Halo + Double Ring + Expanding Arrival Ripple (0.65..0.99)
    const destPt = projectToScreen(currPeak.x, currSurfY + 0.08, currPeak.z, this.viewProjMat, W, H);
    if (destPt && destPt.visible) {
      ctx.save();
      ctx.save();
      ctx.translate(destPt.sx, destPt.sy);
      ctx.scale(1.0, 0.52);
      const dGlow = ctx.createRadialGradient(0, 0, 3, 0, 0, 46);
      if (isErr) {
        dGlow.addColorStop(0.0, `rgba(229, 72, 77, ${(0.36 * alphaMul).toFixed(3)})`);
        dGlow.addColorStop(0.5, `rgba(229, 72, 77, ${(0.16 * alphaMul).toFixed(3)})`);
        dGlow.addColorStop(1.0, 'rgba(229, 72, 77, 0.0)');
      } else {
        dGlow.addColorStop(0.0, `rgba(94, 234, 212, ${(0.32 * alphaMul).toFixed(3)})`);
        dGlow.addColorStop(0.5, `rgba(56, 189, 248, ${(0.15 * alphaMul).toFixed(3)})`);
        dGlow.addColorStop(1.0, 'rgba(56, 189, 248, 0.0)');
      }
      ctx.beginPath();
      ctx.arc(0, 0, 46, 0, Math.PI * 2);
      ctx.fillStyle = dGlow;
      ctx.fill();
      ctx.restore();

      ctx.beginPath();
      ctx.ellipse(destPt.sx, destPt.sy, 25, 13, 0, 0, Math.PI * 2);
      ctx.fillStyle = isErr
        ? `rgba(229, 72, 77, ${(0.2 * alphaMul).toFixed(3)})`
        : `rgba(45, 212, 191, ${(0.18 * alphaMul).toFixed(3)})`;
      ctx.fill();
      ctx.strokeStyle = isErr
        ? `rgba(229, 72, 77, ${(0.96 * alphaMul).toFixed(3)})`
        : `rgba(94, 234, 212, ${(0.96 * alphaMul).toFixed(3)})`;
      ctx.lineWidth = 2.0;
      ctx.stroke();

      ctx.beginPath();
      ctx.ellipse(destPt.sx, destPt.sy, 34, 17.5, 0, 0, Math.PI * 2);
      ctx.strokeStyle = isErr
        ? `rgba(242, 139, 142, ${(0.76 * alphaMul).toFixed(3)})`
        : `rgba(56, 189, 248, ${(0.76 * alphaMul).toFixed(3)})`;
      ctx.lineWidth = 1.2;
      ctx.stroke();

      if (eased > 0.65 && eased < 0.99) {
        const landFrac = (eased - 0.65) / 0.35;
        const rRing = 18 + landFrac * 22;
        ctx.beginPath();
        ctx.ellipse(destPt.sx, destPt.sy, rRing, rRing * 0.52, 0, 0, Math.PI * 2);
        ctx.strokeStyle = isErr
          ? `rgba(229, 72, 77, ${((1 - landFrac) * 0.78 * alphaMul).toFixed(3)})`
          : `rgba(103, 232, 249, ${((1 - landFrac) * 0.74 * alphaMul).toFixed(3)})`;
        ctx.lineWidth = 1.4;
        ctx.stroke();
      }
      ctx.restore();
    }

    // Luminous multi-stop radial comet head (#ffffff core + #5eead4 + #d99b38, or #e5484d on error)
    if (dotScreen && dotScreen.visible) {
      const halo = ctx.createRadialGradient(
        dotScreen.sx,
        dotScreen.sy,
        1,
        dotScreen.sx,
        dotScreen.sy,
        isActiveArcHovered ? 19 : 16
      );
      halo.addColorStop(0, `rgba(255, 255, 255, ${(0.98 * alphaMul).toFixed(3)})`);
      if (isErr) {
        halo.addColorStop(0.4, `rgba(229, 72, 77, ${(0.84 * alphaMul).toFixed(3)})`);
        halo.addColorStop(0.76, `rgba(229, 72, 77, ${(0.34 * alphaMul).toFixed(3)})`);
        halo.addColorStop(1, 'rgba(229, 72, 77, 0.0)');
      } else {
        halo.addColorStop(0.42, `rgba(94, 234, 212, ${(0.78 * alphaMul).toFixed(3)})`);
        halo.addColorStop(0.76, `rgba(217, 155, 56, ${(0.34 * alphaMul).toFixed(3)})`);
        halo.addColorStop(1, 'rgba(217, 155, 56, 0.0)');
      }
      ctx.fillStyle = halo;
      ctx.beginPath();
      ctx.arc(dotScreen.sx, dotScreen.sy, isActiveArcHovered ? 19 : 16, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(dotScreen.sx, dotScreen.sy, 3.6, 0, Math.PI * 2);
      ctx.fill();

      if (isAmbientOnly) {
        nextHits.push({
          kind: 'trace-arc',
          repoId: curr.repoId,
          traceHopIndex: idx,
          rect: {
            x0: dotScreen.sx - 22,
            y0: dotScreen.sy - 22,
            x1: dotScreen.sx + 22,
            y1: dotScreen.sy + 22,
          },
          ndcZ: -0.96,
          reticleL1: hopSummaryL1,
          reticleL2: hopSummaryL2,
        });
      }
    }

    // Active Trace Step Pill ONLY in Tier 1/Tier 2 active trace mode (tt.active === true).
    // Hidden in Tier 0 ambient mode to guarantee zero peak nameplate clutter; positioned with
    // explicit screen-space collision avoidance against all projected peak nameplates & obstacles.
    if (tt.active && captionAnchor) {
      const { eff, namePx, tagPx } = this.getCanvasTypography();
      const capPx = Number(namePx.toFixed(2));
      const stepPx = Number(tagPx.toFixed(2));
      const padX = Math.round(8 * eff);
      const gapX = Math.round(6 * eff);
      const stepPadX = Math.round(5.5 * eff);
      const stepPadY = Math.round(3.5 * eff);
      const hopTitle =
        curr.isCrossRepo && curr.prevRepoId
          ? `${curr.prevRepoId} → ${curr.repoId}`
          : `${curr.repoId}`;
      const stepTag = `${idx + 1}/${total}`;
      ctx.font = `600 ${capPx}px ${CANVAS_FONT_SANS}`;
      const capW = ctx.measureText(hopTitle).width;
      ctx.font = `700 ${stepPx}px ${CANVAS_FONT_MONO}`;
      const stepW = ctx.measureText(stepTag).width + stepPadX * 2;

      const boxW = Math.ceil(padX + capW + gapX + stepW + padX);
      const boxH = Math.round(capPx + 12 * Math.max(1, eff * 0.9));
      const { x: cx, y: cy } = this.placeNonCollidingPill(
        captionAnchor.sx,
        captionAnchor.sy,
        boxW,
        boxH,
        W,
        H,
        placedLabels
      );

      // Subtle leader tether when collision avoidance shifted the pill clear of peak nameplates
      const pillCenterX = cx + boxW * 0.5;
      const pillEdgeY = cy + boxH < captionAnchor.sy ? cy + boxH : cy;
      if (Math.hypot(pillCenterX - captionAnchor.sx, pillEdgeY - captionAnchor.sy) > 16) {
        ctx.beginPath();
        ctx.moveTo(captionAnchor.sx, captionAnchor.sy);
        ctx.lineTo(pillCenterX, pillEdgeY);
        ctx.strokeStyle = isErr ? 'rgba(229, 72, 77, 0.52)' : 'rgba(94, 234, 212, 0.48)';
        ctx.lineWidth = 1.0;
        ctx.setLineDash([3, 3]);
        ctx.stroke();
        ctx.setLineDash([]);
      }

      drawRoundedRect(ctx, cx, cy, boxW, boxH, Number((4.5 * eff).toFixed(2)));
      ctx.fillStyle = 'rgba(6, 14, 24, 0.94)';
      ctx.fill();
      ctx.strokeStyle = isErr ? 'rgba(229, 72, 77, 0.90)' : 'rgba(94, 234, 212, 0.78)';
      ctx.lineWidth = 1.25;
      ctx.stroke();

      ctx.font = `600 ${capPx}px ${CANVAS_FONT_SANS}`;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#f0fdfa';
      ctx.fillText(hopTitle, cx + padX, cy + boxH * 0.5 + 0.5);

      const sx = cx + padX + capW + gapX;
      const sy = cy + stepPadY;
      drawRoundedRect(ctx, sx, sy, stepW, Math.max(12, boxH - stepPadY * 2), Number((3 * eff).toFixed(2)));
      ctx.fillStyle = isErr ? 'rgba(229, 72, 77, 0.24)' : 'rgba(45, 212, 191, 0.22)';
      ctx.fill();
      ctx.font = `700 ${stepPx}px ${CANVAS_FONT_MONO}`;
      ctx.textAlign = 'center';
      ctx.fillStyle = isErr ? '#f28b8e' : '#5eead4';
      ctx.fillText(stepTag, sx + stepW * 0.5, cy + boxH * 0.5 + 0.5);
      ctx.textAlign = 'left';
    }

    ctx.restore();
  }

  private renderFallback25D(ctx: CanvasRenderingContext2D): void {
    const W = this.cssW;
    const H = this.cssH;
    ctx.fillStyle = this.scene?.mode3am ? '#030508' : '#04070d';
    ctx.fillRect(0, 0, W, H);

    ctx.strokeStyle = 'rgba(56, 163, 199, 0.10)';
    ctx.lineWidth = 1;
    for (let x = -6; x <= 6; x += 1) {
      const a = projectToScreen(x, 0, -4.2, this.viewProjMat, W, H);
      const b = projectToScreen(x, 0, 4.2, this.viewProjMat, W, H);
      if (a && b) {
        ctx.beginPath();
        ctx.moveTo(a.sx, a.sy);
        ctx.lineTo(b.sx, b.sy);
        ctx.stroke();
      }
    }
    for (let z = -4; z <= 4; z += 1) {
      const a = projectToScreen(-6.2, 0, z, this.viewProjMat, W, H);
      const b = projectToScreen(6.2, 0, z, this.viewProjMat, W, H);
      if (a && b) {
        ctx.beginPath();
        ctx.moveTo(a.sx, a.sy);
        ctx.lineTo(b.sx, b.sy);
        ctx.stroke();
      }
    }

    const mA = projectToScreen(0, 0.02, -4.6, this.viewProjMat, W, H);
    const mB = projectToScreen(0, 0.02, 4.6, this.viewProjMat, W, H);
    if (mA && mB) {
      ctx.strokeStyle = 'rgba(56, 163, 199, 0.55)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(mA.sx, mA.sy);
      ctx.lineTo(mB.sx, mB.sy);
      ctx.stroke();
    }

    // Subtle secondary 4-zone floor dividers at X = -3.0 and X = +3.0
    for (const [subX, subCol] of [
      [-3.0, 'rgba(52, 168, 126, 0.24)'],
      [3.0, 'rgba(167, 139, 250, 0.24)'],
    ] as const) {
      const sA = projectToScreen(subX, 0.02, -4.6, this.viewProjMat, W, H);
      const sB = projectToScreen(subX, 0.02, 4.6, this.viewProjMat, W, H);
      if (sA && sB) {
        ctx.strokeStyle = subCol;
        ctx.lineWidth = 1;
        ctx.setLineDash([4, 4]);
        ctx.beginPath();
        ctx.moveTo(sA.sx, sA.sy);
        ctx.lineTo(sB.sx, sB.sy);
        ctx.stroke();
        ctx.setLineDash([]);
      }
    }

    for (const p of this.peakList) {
      const center = projectToScreen(p.x, p.peakH * 0.5, p.z, this.viewProjMat, W, H);
      if (!center) continue;
      const isSacred = p.sacred01 > 0.5;
      const stroke = isSacred
        ? 'rgba(229, 72, 77, 0.55)'
        : this.scene?.drapeMode === 'entropy'
        ? 'rgba(212, 148, 58, 0.45)'
        : this.scene?.drapeMode === 'similarity'
        ? this.similarityCommunities.get(p.id)?.hex ??
          getClusterPalette(p.repo.resourceCluster, p.ontology01 > 0.5).hex
        : p.ontology01 > 0.5
        ? 'rgba(56, 163, 199, 0.42)'
        : 'rgba(129, 104, 184, 0.45)';
      for (let ring = 1; ring <= 3; ring++) {
        ctx.beginPath();
        ctx.ellipse(center.sx, center.sy + ring * 5, ring * 26, ring * 13, 0, 0, Math.PI * 2);
        ctx.strokeStyle = stroke;
        ctx.lineWidth = ring === 1 ? 1.5 : 1;
        ctx.stroke();
      }
    }

    const { eff, tagPx } = this.getCanvasTypography();
    const fallbackLabel = '2.5D FALLBACK (WebGL2 unavailable)';
    const fallbackPx = Number(Math.max(11, tagPx).toFixed(2));
    ctx.font = `600 ${fallbackPx}px ${CANVAS_FONT_MONO}`;
    const fallbackW = ctx.measureText(fallbackLabel).width;
    ctx.fillStyle = 'rgba(217, 155, 67, 0.9)';
    ctx.fillText(fallbackLabel, Math.max(12, W - fallbackW - 14), Math.round(22 * eff));
  }

  private renderHud2D(): void {
    const ctx = this.hudCtx;
    if (!ctx) return;

    const W = this.cssW;
    const H = this.cssH;
    ctx.save();
    ctx.scale(this.dpr, this.dpr);
    ctx.clearRect(0, 0, W, H);

    if (!this.scene) {
      ctx.restore();
      return;
    }

    if (!this.webglOk) {
      this.renderFallback25D(ctx);
    }

    const sortedPeaks = this.peakList
      .map((p) => {
        const surfY = evalSurfaceHeight(p.x, p.z, this.peakList);
        const proj = projectToScreen(p.x, surfY, p.z, this.viewProjMat, W, H);
        return { p, surfY, proj };
      })
      .filter((item): item is { p: PeakAnimState; surfY: number; proj: NonNullable<typeof item.proj> } =>
        Boolean(item.proj && item.proj.visible)
      )
      .sort((a, b) => b.proj.ndcZ - a.proj.ndcZ);

    const nextHits: HitTarget[] = [];
    const placedLabels: ScreenRect[] = [];
    const { drapeMode, selectedRepoId, traceTheatre } = this.scene;

    interface DeferredLabel {
      p: PeakAnimState;
      deckY: number;
      maxPileTopY: number;
      capTopCenter: { sx: number; sy: number };
      capNdcZ: number;
      plotRect: ScreenRect | null;
      alpha: number;
    }
    const deferredLabels: DeferredLabel[] = [];

    const drawMicroPileTag = (
      sx: number,
      sy: number,
      text: string,
      fgColor: string,
      borderColor: string,
      lightMode: boolean
    ): void => {
      const px = 8.5;
      ctx.save();
      ctx.font = `700 ${px}px ${CANVAS_FONT_MONO}`;
      const tw = ctx.measureText(text).width;
      const bw = Math.ceil(tw + 6);
      const bh = 12;
      const bx = Math.round(sx - bw * 0.5);
      const by = Math.round(sy - bh - 2);
      drawRoundedRect(ctx, bx, by, bw, bh, 2);
      ctx.fillStyle = lightMode ? 'rgba(255, 255, 255, 0.86)' : 'rgba(4, 9, 17, 0.82)';
      ctx.fill();
      ctx.strokeStyle = borderColor;
      ctx.lineWidth = 0.7;
      ctx.stroke();
      ctx.fillStyle = fgColor;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(text, bx + bw * 0.5, by + bh * 0.5 + 0.5);
      ctx.restore();
    };

    const isLightPass1 = false;

    // PASS 1 (back-to-front): Draw stepped obsidian-glass plinths, delicate physical piles & worker pylons
    for (const { p, surfY } of sortedPeaks) {
      const repo = p.repo;
      const isSelected = !traceTheatre.active && repo.id === selectedRepoId;
      const isHovered = this.hoveredHit?.repoId === repo.id;
      const isSacred = isRepoSacred(repo);
      const isOnto = repo.governanceSide === 'ontology';
      const alpha = clamp(p.filterAlpha, 0.28, 1.0);

      ctx.save();
      ctx.globalAlpha = alpha;

      // Substance-scaled architectural footprint driven by commit history, milestones & ontology
      const parcelScale = clamp(
        0.86 +
          Math.log10(1 + Math.max(0, repo.commitCount)) * 0.09 +
          Math.min(6, repo.milestoneCount) * 0.025 +
          clamp(repo.ontologyScore, 0, 1) * 0.1,
        0.86,
        1.14
      );
      const plinthW = (0.65 + (isOnto ? 0.04 : 0.0)) * parcelScale;
      const plinthD = (0.51 + (isOnto ? 0.03 : 0.0)) * parcelScale;
      const halfX = plinthW * 0.5;
      const halfZ = plinthD * 0.5;
      const baseH = 0.044;
      const hasUpperStep = repo.ontologyScore >= 0.45 || repo.practices.length >= 2;
      const capH = hasUpperStep ? 0.02 : 0.0;
      const simComm = this.similarityCommunities.get(repo.id);
      const isSimDrape = drapeMode === 'similarity';
      const activeRgb: [number, number, number] =
        isSimDrape && simComm
          ? simComm.rgb
          : getClusterPalette(repo.resourceCluster, isOnto).rgb;
      const [cr, cg, cb] = activeRgb.map((v) => Math.round(v * 255));
      const isBuildup = !isSacred && (repo.dirtyFiles >= 5 || repo.branchCount > 3);

      // Architectural outer parcel terrace outline seated crisply around the plinth base
      {
        const hx = halfX * 1.15;
        const hz = halfZ * 1.15;
        const corners: Array<[number, number]> = [
          [p.x - hx, p.z - hz],
          [p.x + hx, p.z - hz],
          [p.x + hx, p.z + hz],
          [p.x - hx, p.z + hz],
        ];
        const parcelPts: Array<{ sx: number; sy: number }> = [];
        for (const [cx, cz] of corners) {
          const groundY = evalSurfaceHeight(cx, cz, this.peakList);
          // Conform gently on rolling foothills, but stay terraced cleanly on steep summit tips
          const cy = Math.max(groundY, surfY - 0.055) + 0.004;
          const sp = projectToScreen(cx, cy, cz, this.viewProjMat, W, H);
          if (sp && sp.visible) parcelPts.push(sp);
        }
        if (parcelPts.length === 4) {
          ctx.save();
          ctx.beginPath();
          ctx.moveTo(parcelPts[0].sx, parcelPts[0].sy);
          for (let ci = 1; ci < 4; ci++) ctx.lineTo(parcelPts[ci].sx, parcelPts[ci].sy);
          ctx.closePath();
          ctx.fillStyle = isSimDrape
            ? simComm?.kind === 'unique'
              ? `rgba(${cr}, ${cg}, ${cb}, 0.06)`
              : `rgba(${cr}, ${cg}, ${cb}, ${simComm?.kind === 'copy_fork' ? 0.14 : 0.10})`
            : isSacred
            ? 'rgba(229, 72, 77, 0.08)'
            : isOnto
            ? 'rgba(56, 163, 199, 0.05)'
            : 'rgba(129, 104, 184, 0.05)';
          ctx.fill();
          ctx.strokeStyle = isSimDrape
            ? isSelected
              ? 'rgba(56, 189, 248, 0.92)'
              : simComm?.kind === 'copy_fork'
              ? 'rgba(240, 168, 70, 0.88)'
              : simComm?.kind === 'cluster'
              ? `rgba(${cr}, ${cg}, ${cb}, 0.72)`
              : 'rgba(100, 116, 139, 0.38)'
            : isSacred
            ? 'rgba(229, 72, 77, 0.82)'
            : isSelected
            ? 'rgba(56, 189, 248, 0.90)'
            : isHovered
            ? 'rgba(148, 210, 232, 0.76)'
            : isBuildup
            ? 'rgba(217, 155, 56, 0.56)'
            : isOnto
            ? 'rgba(56, 163, 199, 0.40)'
            : 'rgba(148, 126, 204, 0.40)';
          ctx.lineWidth =
            isSelected || (isSimDrape ? simComm?.kind === 'copy_fork' : isSacred) ? 1.3 : 0.85;
          if ((isSimDrape && simComm?.kind === 'unique') || (!isSimDrape && !isOnto && !isSacred)) {
            ctx.setLineDash([4, 3]);
          }
          ctx.stroke();
          ctx.setLineDash([]);
          ctx.restore();
        }
      }

      // Translucent obsidian-glass stepped plinth colors with bright specular top rim
      const plinthTop = isSimDrape
        ? simComm?.kind === 'copy_fork'
          ? 'rgba(84, 56, 16, 0.58)'
          : simComm?.kind === 'cluster'
          ? `rgba(${cr}, ${cg}, ${cb}, 0.30)`
          : 'rgba(28, 37, 52, 0.44)'
        : isSacred
        ? 'rgba(54, 18, 24, 0.62)'
        : isBuildup
        ? 'rgba(62, 43, 18, 0.52)'
        : isSelected
        ? 'rgba(22, 54, 76, 0.60)'
        : isOnto
        ? 'rgba(18, 39, 58, 0.52)'
        : 'rgba(29, 25, 48, 0.48)';
      const plinthSideA = isSimDrape
        ? simComm?.kind === 'copy_fork'
          ? 'rgba(48, 32, 10, 0.78)'
          : simComm?.kind === 'cluster'
          ? `rgba(${Math.round(cr * 0.38)}, ${Math.round(cg * 0.38)}, ${Math.round(cb * 0.38)}, 0.76)`
          : 'rgba(16, 22, 33, 0.74)'
        : isSacred
        ? 'rgba(32, 11, 15, 0.80)'
        : isBuildup
        ? 'rgba(38, 26, 11, 0.74)'
        : isOnto
        ? 'rgba(10, 24, 38, 0.74)'
        : 'rgba(18, 15, 33, 0.72)';
      const plinthSideB = isSimDrape
        ? simComm?.kind === 'copy_fork'
          ? 'rgba(32, 22, 7, 0.84)'
          : simComm?.kind === 'cluster'
          ? `rgba(${Math.round(cr * 0.26)}, ${Math.round(cg * 0.26)}, ${Math.round(cb * 0.26)}, 0.82)`
          : 'rgba(11, 15, 24, 0.80)'
        : isSacred
        ? 'rgba(22, 8, 11, 0.86)'
        : isBuildup
        ? 'rgba(26, 18, 8, 0.80)'
        : isOnto
        ? 'rgba(7, 17, 28, 0.80)'
        : 'rgba(12, 10, 24, 0.78)';
      const plinthStroke = isSimDrape
        ? isSelected
          ? 'rgba(56, 189, 248, 0.86)'
          : simComm?.kind === 'copy_fork'
          ? 'rgba(240, 168, 70, 0.74)'
          : simComm?.kind === 'cluster'
          ? `rgba(${cr}, ${cg}, ${cb}, 0.56)`
          : 'rgba(100, 116, 139, 0.38)'
        : isSacred
        ? 'rgba(229, 72, 77, 0.68)'
        : isSelected
        ? 'rgba(56, 189, 248, 0.84)'
        : isHovered
        ? 'rgba(125, 211, 252, 0.68)'
        : isBuildup
        ? 'rgba(212, 148, 58, 0.50)'
        : isOnto
        ? 'rgba(56, 163, 199, 0.42)'
        : 'rgba(139, 118, 196, 0.42)';
      const plinthStrokeTop = isSimDrape
        ? isSelected
          ? 'rgba(125, 211, 252, 0.96)'
          : simComm?.kind === 'copy_fork'
          ? 'rgba(253, 212, 128, 0.94)'
          : simComm?.kind === 'cluster'
          ? `rgba(${Math.min(255, cr + 55)}, ${Math.min(255, cg + 55)}, ${Math.min(255, cb + 55)}, 0.86)`
          : 'rgba(148, 163, 184, 0.58)'
        : isSacred
        ? 'rgba(252, 146, 150, 0.94)'
        : isSelected
        ? 'rgba(125, 211, 252, 0.96)'
        : isHovered
        ? 'rgba(186, 230, 253, 0.88)'
        : isBuildup
        ? 'rgba(242, 196, 116, 0.84)'
        : isOnto
        ? 'rgba(125, 211, 252, 0.78)'
        : 'rgba(192, 176, 242, 0.74)';

      const plinthBaseY = surfY - 0.016;
      const baseBox = drawProjectedBox3D(
        ctx,
        p.x,
        plinthBaseY,
        p.z,
        plinthW,
        baseH,
        plinthD,
        this.camEye,
        this.viewProjMat,
        W,
        H,
        {
          top: plinthTop,
          sideA: plinthSideA,
          sideB: plinthSideB,
          stroke: plinthStroke,
          strokeTop: plinthStrokeTop,
          lineWidth: isSelected ? 1.15 : 0.75,
          lineWidthTop: isSelected || isSacred ? 1.2 : 0.9,
        }
      );

      let capBox = baseBox;
      if (hasUpperStep) {
        capBox =
          drawProjectedBox3D(
            ctx,
            p.x,
            plinthBaseY + baseH,
            p.z,
            halfX * 1.54,
            capH,
            halfZ * 1.54,
            this.camEye,
            this.viewProjMat,
            W,
            H,
            {
              top: plinthTop,
              sideA: plinthSideA,
              sideB: plinthSideB,
              stroke: plinthStroke,
              strokeTop: plinthStrokeTop,
              lineWidth: isSelected ? 1.05 : 0.7,
              lineWidthTop: isSelected || isSacred ? 1.15 : 0.85,
            }
          ) ?? baseBox;
      }

      let plotRect: ScreenRect | null = mergeRect(baseBox?.rect ?? null, capBox?.rect ?? null);
      const deckY = plinthBaseY + baseH + capH;
      let maxPileTopY = deckY + 0.14;

      // Pile 1 (back-left bay): Delicate multi-column titanium/brass micro-crates (Worktrees & Branches)
      const wtCount = clamp(
        repo.worktreeCount + (repo.branchCount > 1 ? Math.min(6, repo.branchCount - 1) : 0),
        0,
        12
      );
      if (wtCount > 0) {
        let pileRect: ScreenRect | null = null;
        let lastZ = 1;
        let topAnchor: { sx: number; sy: number } | null = null;
        const branchBreach = repo.branchCount > 3;
        const maxPerCol = 4;
        const cols = Math.min(3, Math.ceil(wtCount / maxPerCol));
        const crateW = 0.078;
        const crateH = 0.048;
        const crateD = 0.074;
        const crateStepH = 0.054;
        const bayX0 = p.x - halfX * 0.56;
        const bayZ0 = p.z - halfZ * 0.44;

        for (let idx = 0; idx < wtCount; idx++) {
          const col = idx % cols;
          const row = Math.floor(idx / cols);
          const cx = bayX0 + col * 0.088;
          const cz = bayZ0 + (col % 2) * 0.022;
          const cy = deckY + row * crateStepH;
          const isTopBreach = branchBreach && idx === wtCount - 1;
          const isWtCrate = idx < repo.worktreeCount;
          const b = drawProjectedBox3D(
            ctx,
            cx,
            cy,
            cz,
            crateW,
            crateH,
            crateD,
            this.camEye,
            this.viewProjMat,
            W,
            H,
            isTopBreach
              ? {
                  top: '#e5484d',
                  sideA: '#b33438',
                  sideB: '#862326',
                  stroke: 'rgba(242, 139, 142, 0.55)',
                  strokeTop: '#fecdd3',
                  lineWidth: 0.65,
                  lineWidthTop: 0.9,
                }
              : isWtCrate
              ? {
                  top: '#c9a66b',
                  sideA: '#8b6e3e',
                  sideB: '#664f2b',
                  stroke: 'rgba(222, 192, 136, 0.36)',
                  strokeTop: 'rgba(248, 228, 184, 0.85)',
                  lineWidth: 0.65,
                  lineWidthTop: 0.8,
                }
              : {
                  top: '#8fb4d4',
                  sideA: '#4e6f8e',
                  sideB: '#38526b',
                  stroke: 'rgba(156, 194, 226, 0.34)',
                  strokeTop: 'rgba(214, 236, 252, 0.82)',
                  lineWidth: 0.65,
                  lineWidthTop: 0.8,
                }
          );
          if (b) {
            pileRect = mergeRect(pileRect, b.rect);
            lastZ = Math.min(lastZ, b.ndcZ);
            if (!topAnchor || b.topCenter.sy < topAnchor.sy) {
              topAnchor = b.topCenter;
            }
          }
        }
        const wtRows = Math.ceil(wtCount / cols);
        const wtStackTop = deckY + (wtRows - 1) * crateStepH + crateH;
        const hasWtTag = Boolean(topAnchor && (repo.worktreeCount >= 2 || branchBreach));
        maxPileTopY = Math.max(maxPileTopY, wtStackTop + (hasWtTag ? 0.09 : 0.02));
        if (hasWtTag && topAnchor) {
          const wtLabel = repo.worktreeCount >= 2 ? `${repo.worktreeCount} WT` : `${repo.branchCount} BR`;
          drawMicroPileTag(
            topAnchor.sx,
            topAnchor.sy,
            wtLabel,
            branchBreach ? (isLightPass1 ? '#b91c1c' : '#fda4af') : isLightPass1 ? '#92400e' : '#e6c88e',
            branchBreach ? 'rgba(229, 72, 77, 0.72)' : 'rgba(201, 166, 107, 0.55)',
            isLightPass1
          );
        }
        if (pileRect) {
          plotRect = mergeRect(plotRect, pileRect);
          nextHits.push({
            kind: 'pile',
            repoId: repo.id,
            pileKind: 'worktrees',
            rect: padRect(pileRect, 3)!,
            ndcZ: lastZ - 0.002,
            reticleL1: `${repo.name} · Worktrees & Branches`,
            reticleL2: `${repo.branchCount} branches (${repo.staleBranchCount} stale) · ${repo.worktreeCount} worktrees${
              branchBreach ? ' · CAP BREACH' : ''
            }`,
          });
        }
      }

      // Pile 2 (back-right bay): Thin flat staggered ochre drafting slabs (Dirty / Hygiene)
      const hygieneBreach = repo.guardrails.some((g) => g.id === 'hygiene_clean' && !g.passed);
      const dirtyStacks = clamp(
        (repo.dirtyFiles > 0 ? Math.min(7, Math.max(1, Math.ceil(repo.dirtyFiles / 2))) : 0) +
          (hygieneBreach ? 2 : 0),
        0,
        9
      );
      if (dirtyStacks > 0) {
        let pileRect: ScreenRect | null = null;
        let lastZ = 1;
        let topAnchor: { sx: number; sy: number } | null = null;
        const slabW = 0.132;
        const slabH = 0.02;
        const slabD = 0.112;
        const slabStepH = 0.025;
        const dirtyX = p.x + halfX * 0.34;
        const dirtyZ = p.z - halfZ * 0.42;

        for (let s = 0; s < dirtyStacks; s++) {
          const jogX = (s % 2 === 0 ? -1 : 1) * 0.008;
          const jogZ = ((s % 3) - 1) * 0.006;
          const b = drawProjectedBox3D(
            ctx,
            dirtyX + jogX,
            deckY + s * slabStepH,
            dirtyZ + jogZ,
            slabW,
            slabH,
            slabD,
            this.camEye,
            this.viewProjMat,
            W,
            H,
            hygieneBreach
              ? {
                  top: '#e5484d',
                  sideA: '#b33438',
                  sideB: '#862326',
                  stroke: 'rgba(242, 139, 142, 0.48)',
                  strokeTop: '#fecdd3',
                  lineWidth: 0.65,
                  lineWidthTop: 0.85,
                }
              : {
                  top: '#d4943a',
                  sideA: '#9a6820',
                  sideB: '#734c15',
                  stroke: 'rgba(235, 196, 122, 0.36)',
                  strokeTop: 'rgba(252, 226, 168, 0.86)',
                  lineWidth: 0.65,
                  lineWidthTop: 0.8,
                }
          );
          if (b) {
            pileRect = mergeRect(pileRect, b.rect);
            lastZ = Math.min(lastZ, b.ndcZ);
            topAnchor = b.topCenter;
          }
        }
        const dirtyStackTop = deckY + (dirtyStacks - 1) * slabStepH + slabH;
        const hasDirtyTag = Boolean(topAnchor && repo.dirtyFiles >= 5);
        maxPileTopY = Math.max(maxPileTopY, dirtyStackTop + (hasDirtyTag ? 0.09 : 0.02));
        if (hasDirtyTag && topAnchor) {
          drawMicroPileTag(
            topAnchor.sx,
            topAnchor.sy,
            `${repo.dirtyFiles}D`,
            hygieneBreach ? (isLightPass1 ? '#b91c1c' : '#fda4af') : isLightPass1 ? '#b45309' : '#f5c56b',
            hygieneBreach ? 'rgba(229, 72, 77, 0.72)' : 'rgba(212, 148, 58, 0.62)',
            isLightPass1
          );
        }
        if (pileRect) {
          plotRect = mergeRect(plotRect, pileRect);
          nextHits.push({
            kind: 'pile',
            repoId: repo.id,
            pileKind: 'dirty',
            rect: padRect(pileRect, 3)!,
            ndcZ: lastZ - 0.002,
            reticleL1: `${repo.name} · Dirty & Artifact Hygiene`,
            reticleL2: `${repo.dirtyFiles} dirty files${
              hygieneBreach ? ' · ARTIFACT LEAK BREACH' : ' · hygiene clean'
            }`,
          });
        }
      }

      // Pile 3 (front-right bay): Sleek thin stacked teal coins (Unpushed / Drift)
      const driftStacks = clamp(repo.unpushedCommits + (repo.staleBranchCount > 0 ? 1 : 0), 0, 6);
      if (driftStacks > 0) {
        let pileRect: ScreenRect | null = null;
        let lastZ = 1;
        let topAnchor: { sx: number; sy: number } | null = null;
        const coinR = 0.046;
        const coinH = 0.02;
        const coinStepH = 0.025;
        const coinX = p.x + halfX * 0.38;
        const coinZ = p.z + halfZ * 0.24;

        for (let s = 0; s < driftStacks; s++) {
          const d = drawProjectedDisc3D(
            ctx,
            coinX,
            deckY + s * coinStepH,
            coinZ,
            coinR,
            coinH,
            coinR,
            this.camEye,
            this.viewProjMat,
            W,
            H,
            {
              top: '#47b8d8',
              sideA: '#24718b',
              sideB: '#185368',
              stroke: 'rgba(116, 204, 230, 0.38)',
              strokeTop: 'rgba(196, 242, 255, 0.90)',
              lineWidth: 0.65,
              lineWidthTop: 0.85,
            }
          );
          if (d) {
            pileRect = mergeRect(pileRect, d.rect);
            lastZ = Math.min(lastZ, d.ndcZ);
            topAnchor = d.topCenter;
          }
        }
        const coinStackTop = deckY + (driftStacks - 1) * coinStepH + coinH;
        const hasCoinTag = Boolean(topAnchor && repo.unpushedCommits >= 1);
        maxPileTopY = Math.max(maxPileTopY, coinStackTop + (hasCoinTag ? 0.09 : 0.02));
        if (hasCoinTag && topAnchor) {
          drawMicroPileTag(
            topAnchor.sx,
            topAnchor.sy,
            `↑${repo.unpushedCommits}`,
            isLightPass1 ? '#0369a1' : '#7dd3fc',
            'rgba(71, 184, 216, 0.62)',
            isLightPass1
          );
        }
        if (pileRect) {
          plotRect = mergeRect(plotRect, pileRect);
          nextHits.push({
            kind: 'pile',
            repoId: repo.id,
            pileKind: 'unpushed',
            rect: padRect(pileRect, 3)!,
            ndcZ: lastZ - 0.002,
            reticleL1: `${repo.name} · Unpushed & Trunk Drift`,
            reticleL2: `${repo.unpushedCommits} unpushed · main ${Math.round(repo.mainAgeDays)}d old`,
          });
        }
      }

      // Pile 4 (front plinth rim): Row of 3-6 delicate miniature commit pins + faceted milestone monolith spires
      {
        interface PinSpec {
          isMilestone: boolean;
          fresh: boolean;
          heightScale: number;
        }
        const pinSpecs: PinSpec[] = [];
        const recents = repo.recentCommits ?? [];
        for (let ci = 0; ci < Math.min(6, recents.length); ci++) {
          const rc = recents[ci];
          pinSpecs.push({
            isMilestone: Boolean(rc.isMilestone),
            fresh: rc.ageHours <= 24,
            heightScale: rc.ageHours <= 12 ? 1.18 : rc.ageHours <= 48 ? 1.0 : 0.86,
          });
        }
        const desiredCount = clamp(
          Math.max(pinSpecs.length, 3 + Math.min(3, Math.floor(repo.commitCount / 14))),
          3,
          6
        );
        const targetMilestones = clamp(
          Math.max(
            pinSpecs.filter((x) => x.isMilestone).length,
            repo.milestoneCount > 0 ? Math.min(2, repo.milestoneCount) : 0
          ),
          0,
          2
        );
        while (pinSpecs.length < desiredCount) {
          const curIdx = pinSpecs.length;
          const existingMs = pinSpecs.filter((x) => x.isMilestone).length;
          const makeMs =
            existingMs < targetMilestones &&
            (curIdx === 1 || curIdx === desiredCount - 1);
          pinSpecs.push({
            isMilestone: makeMs,
            fresh: curIdx < Math.min(desiredCount, repo.commitsLast24h),
            heightScale: 0.9 + ((curIdx * 37) % 10) * 0.025,
          });
        }
        // Guarantee at least one milestone monolith spire when repo has milestones
        if (targetMilestones > 0 && !pinSpecs.some((x) => x.isMilestone)) {
          pinSpecs[pinSpecs.length - 1].isMilestone = true;
        }

        let pinRect: ScreenRect | null = null;
        let pinZ = 1;
        const rimZ = p.z + halfZ * 0.62;
        const spanLeft = p.x - halfX * 0.64;
        const spanRight = p.x + halfX * 0.16;
        const nPins = pinSpecs.length;

        for (let pi = 0; pi < nPins; pi++) {
          const spec = pinSpecs[pi];
          const frac = nPins > 1 ? pi / (nPins - 1) : 0.5;
          const px = spanLeft + (spanRight - spanLeft) * frac;
          if (spec.isMilestone) {
            const shaftH = 0.125 * spec.heightScale;
            const shaft = drawProjectedBox3D(
              ctx,
              px,
              deckY,
              rimZ,
              0.042,
              shaftH,
              0.042,
              this.camEye,
              this.viewProjMat,
              W,
              H,
              {
                top: '#6ee7b7',
                sideA: '#257d5e',
                sideB: '#195a43',
                stroke: 'rgba(110, 231, 183, 0.42)',
                strokeTop: '#d1fae5',
                lineWidth: 0.65,
                lineWidthTop: 0.85,
              }
            );
            const crown = drawProjectedBox3D(
              ctx,
              px,
              deckY + shaftH,
              rimZ,
              0.026,
              0.026,
              0.026,
              this.camEye,
              this.viewProjMat,
              W,
              H,
              {
                top: '#f4ce82',
                sideA: '#b88332',
                sideB: '#875f21',
                stroke: 'rgba(244, 206, 130, 0.50)',
                strokeTop: '#fef3c7',
                lineWidth: 0.6,
                lineWidthTop: 0.85,
              }
            );
            if (shaft) {
              pinRect = mergeRect(pinRect, shaft.rect);
              pinZ = Math.min(pinZ, shaft.ndcZ);
            }
            if (crown) {
              pinRect = mergeRect(pinRect, crown.rect);
              pinZ = Math.min(pinZ, crown.ndcZ);
            }
          } else {
            const pinH = 0.056 * spec.heightScale;
            const pin = drawProjectedBox3D(
              ctx,
              px,
              deckY,
              rimZ,
              0.032,
              pinH,
              0.032,
              this.camEye,
              this.viewProjMat,
              W,
              H,
              spec.fresh
                ? {
                    top: '#5eead4',
                    sideA: '#1d8a72',
                    sideB: '#146654',
                    stroke: 'rgba(94, 234, 212, 0.40)',
                    strokeTop: '#ccfbf1',
                    lineWidth: 0.6,
                    lineWidthTop: 0.8,
                  }
                : {
                    top: '#60a5c8',
                    sideA: '#2e5d78',
                    sideB: '#204459',
                    stroke: 'rgba(125, 192, 224, 0.36)',
                    strokeTop: '#bae6fd',
                    lineWidth: 0.6,
                    lineWidthTop: 0.75,
                  }
            );
            if (pin) {
              pinRect = mergeRect(pinRect, pin.rect);
              pinZ = Math.min(pinZ, pin.ndcZ);
            }
          }
        }
        if (pinRect) {
          plotRect = mergeRect(plotRect, pinRect);
          nextHits.push({
            kind: 'pile',
            repoId: repo.id,
            pileKind: 'milestones',
            rect: padRect(pinRect, 3)!,
            ndcZ: pinZ - 0.002,
            reticleL1: `${repo.name} · Milestones & Commits`,
            reticleL2: `${repo.milestoneCount} milestones · ${repo.commitCount} commits across ${repo.sessionCount} sessions`,
          });
        }
      }

      // Standing 3D Architectural Worker Pylons + Grounded Subagent Mini-Cubes (Progress Feed)
      const crewAgents = repo.crew?.agents ?? [];
      if (crewAgents.length > 0) {
        const visibleCrew = crewAgents.slice(0, 4);
        let crewRect: ScreenRect | null = null;
        let crewZ = 1;
        let lastAnchor: { sx: number; sy: number } | null = null;
        let microBarsDrawn = 0;

        for (let idx = 0; idx < visibleCrew.length; idx++) {
          const ag = visibleCrew[idx];
          const px = p.x + halfX * 0.88 + (idx >= 2 ? 0.11 : 0.0);
          const pz = p.z - 0.10 + (idx % 2) * 0.21;
          const actScale = ag.status === 'active' ? 1.08 : ag.status === 'recent' ? 0.9 : 0.72;
          const isIdle = ag.status === 'idle';
          const isActive = ag.status === 'active';
          let pylonTop: { sx: number; sy: number } | null = null;
          let pylonWorldH = 0.16 * actScale;

          // Deterministic architectural pylon style (0: stepped brass tower, 1: emerald cube column, 2: crowned cyan pylon)
          let styleHash = idx;
          const keyStr = `${ag.role || ''}:${ag.canonicalName || ag.name || ''}`;
          for (let hi = 0; hi < keyStr.length; hi++) {
            styleHash = (styleHash * 31 + keyStr.charCodeAt(hi)) % 997;
          }
          const pylonStyle = styleHash % 3;

          if (pylonStyle === 0) {
            // Style 0: Two-tier stepped warm-brass tower
            const loH = 0.082 * actScale;
            const hiH = 0.068 * actScale;
            pylonWorldH = loH + hiH;
            const loCol = isIdle
              ? {
                  top: '#788496',
                  sideA: '#4e5868',
                  sideB: '#38404d',
                  stroke: 'rgba(148,163,184,0.34)',
                  strokeTop: 'rgba(203,213,225,0.68)',
                  lineWidth: 0.65,
                  lineWidthTop: 0.8,
                }
              : {
                  top: '#e2b669',
                  sideA: '#a37832',
                  sideB: '#7a5822',
                  stroke: 'rgba(232,196,128,0.40)',
                  strokeTop: isActive ? '#fef3c7' : 'rgba(248,224,168,0.86)',
                  lineWidth: 0.65,
                  lineWidthTop: 0.85,
                };
            const lo = drawProjectedBox3D(
              ctx,
              px,
              deckY,
              pz,
              0.076,
              loH,
              0.076,
              this.camEye,
              this.viewProjMat,
              W,
              H,
              loCol
            );
            const hi = drawProjectedBox3D(
              ctx,
              px,
              deckY + loH,
              pz,
              0.05,
              hiH,
              0.05,
              this.camEye,
              this.viewProjMat,
              W,
              H,
              loCol
            );
            if (lo) {
              crewRect = mergeRect(crewRect, lo.rect);
              crewZ = Math.min(crewZ, lo.ndcZ);
            }
            if (hi) {
              crewRect = mergeRect(crewRect, hi.rect);
              crewZ = Math.min(crewZ, hi.ndcZ);
              pylonTop = hi.topCenter;
              lastAnchor = hi.topCenter;
            }
          } else if (pylonStyle === 1) {
            // Style 1: Crisp emerald cube column
            const baseColH = 0.032 * actScale;
            const shaftH = 0.116 * actScale;
            pylonWorldH = baseColH + shaftH;
            const emCol = isIdle
              ? {
                  top: '#64748b',
                  sideA: '#475569',
                  sideB: '#334155',
                  stroke: 'rgba(148,163,184,0.34)',
                  strokeTop: 'rgba(203,213,225,0.68)',
                  lineWidth: 0.65,
                  lineWidthTop: 0.8,
                }
              : {
                  top: '#4ade9c',
                  sideA: '#178a61',
                  sideB: '#106647',
                  stroke: 'rgba(110,231,183,0.42)',
                  strokeTop: isActive ? '#d1fae5' : 'rgba(167,243,208,0.88)',
                  lineWidth: 0.65,
                  lineWidthTop: 0.85,
                };
            const baseCol = drawProjectedBox3D(
              ctx,
              px,
              deckY,
              pz,
              0.068,
              baseColH,
              0.068,
              this.camEye,
              this.viewProjMat,
              W,
              H,
              emCol
            );
            const shaft = drawProjectedBox3D(
              ctx,
              px,
              deckY + baseColH,
              pz,
              0.056,
              shaftH,
              0.056,
              this.camEye,
              this.viewProjMat,
              W,
              H,
              emCol
            );
            if (baseCol) {
              crewRect = mergeRect(crewRect, baseCol.rect);
              crewZ = Math.min(crewZ, baseCol.ndcZ);
            }
            if (shaft) {
              crewRect = mergeRect(crewRect, shaft.rect);
              crewZ = Math.min(crewZ, shaft.ndcZ);
              pylonTop = shaft.topCenter;
              lastAnchor = shaft.topCenter;
            }
          } else {
            // Style 2: Tall crowned cyan pylon
            const baseH2 = 0.038 * actScale;
            const shaftH2 = 0.102 * actScale;
            const crownH2 = 0.026 * actScale;
            pylonWorldH = baseH2 + shaftH2 + crownH2;
            const cyCol = isIdle
              ? {
                  top: '#64748b',
                  sideA: '#475569',
                  sideB: '#334155',
                  stroke: 'rgba(148,163,184,0.34)',
                  strokeTop: 'rgba(203,213,225,0.68)',
                  lineWidth: 0.65,
                  lineWidthTop: 0.8,
                }
              : {
                  top: '#52c8ec',
                  sideA: '#1d7ba0',
                  sideB: '#145a78',
                  stroke: 'rgba(125,211,252,0.42)',
                  strokeTop: isActive ? '#e0f2fe' : 'rgba(186,230,253,0.88)',
                  lineWidth: 0.65,
                  lineWidthTop: 0.85,
                };
            const baseP = drawProjectedBox3D(
              ctx,
              px,
              deckY,
              pz,
              0.066,
              baseH2,
              0.066,
              this.camEye,
              this.viewProjMat,
              W,
              H,
              cyCol
            );
            const shaftP = drawProjectedBox3D(
              ctx,
              px,
              deckY + baseH2,
              pz,
              0.044,
              shaftH2,
              0.044,
              this.camEye,
              this.viewProjMat,
              W,
              H,
              cyCol
            );
            const crownP = drawProjectedBox3D(
              ctx,
              px,
              deckY + baseH2 + shaftH2,
              pz,
              0.054,
              crownH2,
              0.054,
              this.camEye,
              this.viewProjMat,
              W,
              H,
              cyCol
            );
            if (baseP) {
              crewRect = mergeRect(crewRect, baseP.rect);
              crewZ = Math.min(crewZ, baseP.ndcZ);
            }
            if (shaftP) {
              crewRect = mergeRect(crewRect, shaftP.rect);
              crewZ = Math.min(crewZ, shaftP.ndcZ);
            }
            if (crownP) {
              crewRect = mergeRect(crewRect, crownP.rect);
              crewZ = Math.min(crewZ, crownP.ndcZ);
              pylonTop = crownP.topCenter;
              lastAnchor = crownP.topCenter;
            }
          }

          // Place 2 tiny grounded subagent mini-cubes (0.028) beside active workers
          if (isActive) {
            const subOffsets: Array<[number, number, boolean]> = [
              [0.058, -0.036, true],
              [0.058, 0.036, false],
            ];
            for (const [sox, soz, isCyanMini] of subOffsets) {
              const mini = drawProjectedBox3D(
                ctx,
                px + sox,
                deckY,
                pz + soz,
                0.028,
                0.028,
                0.028,
                this.camEye,
                this.viewProjMat,
                W,
                H,
                isCyanMini
                  ? {
                      top: '#67e8f9',
                      sideA: '#228fa8',
                      sideB: '#166b80',
                      stroke: 'rgba(103,232,249,0.45)',
                      strokeTop: '#ecfeff',
                      lineWidth: 0.55,
                      lineWidthTop: 0.75,
                    }
                  : {
                      top: '#94a3b8',
                      sideA: '#5b6b80',
                      sideB: '#414f61',
                      stroke: 'rgba(148,163,184,0.40)',
                      strokeTop: '#e2e8f0',
                      lineWidth: 0.55,
                      lineWidthTop: 0.75,
                    }
              );
              if (mini) {
                crewRect = mergeRect(crewRect, mini.rect);
                crewZ = Math.min(crewZ, mini.ndcZ);
              }
            }
          }

          // Floating Dual Micro-Bars (wear + ctx + compact uptime) directly above active worker pylons
          if (pylonTop && (isActive || (ag.status === 'recent' && repo.crew.activeCount === 0)) && microBarsDrawn < 2) {
            microBarsDrawn++;
            const barW = 28;
            const wearH = 2.5;
            const barGap = 1.5;
            const ctxH = 2.0;
            const ageTxt = formatCompactCrewAge(ag.lastSeenAgeSeconds, ag.lastSeenLabel);
            ctx.save();
            ctx.font = `600 7.5px ${CANVAS_FONT_MONO}`;
            const ageW = ctx.measureText(ageTxt).width;
            const padX = 3.5;
            const padY = 2.5;
            const innerGap = 3.5;
            const hudW = Math.ceil(padX + barW + innerGap + ageW + padX);
            const hudH = Math.ceil(padY + wearH + barGap + ctxH + padY);
            const hudX = Math.round(pylonTop.sx - hudW * 0.5);
            const hudY = Math.round(pylonTop.sy - hudH - 4 - (microBarsDrawn - 1) * 14);

            const wearPct = clamp(
              Math.round(repo.driftScore * (0.76 + (styleHash % 3) * 0.1)),
              12,
              isSacred ? 94 : 84
            );
            const ctxPct = isActive
              ? clamp(Math.round(28 + ((styleHash * 13) % 52) + (repo.otel.spanCount > 0 ? 8 : 0)), 14, 88)
              : null;

            drawRoundedRect(ctx, hudX, hudY, hudW, hudH, 2.5);
            ctx.fillStyle = 'rgba(6, 11, 20, 0.86)';
            ctx.fill();
            ctx.strokeStyle = isSacred
              ? 'rgba(229, 72, 77, 0.72)'
              : isActive
              ? 'rgba(56, 189, 248, 0.58)'
              : 'rgba(51, 74, 107, 0.64)';
            ctx.lineWidth = 0.8;
            ctx.stroke();

            const bx = hudX + padX;
            const byTop = hudY + padY;
            const byBot = byTop + wearH + barGap;

            // Top bar: Weariness
            ctx.fillStyle = 'rgba(30, 41, 59, 0.90)';
            ctx.fillRect(bx, byTop, barW, wearH);
            const wearFillW = Math.max(2, (wearPct / 100) * barW);
            ctx.fillStyle =
              wearPct >= 90 && isSacred
                ? '#e5484d'
                : wearPct >= 75
                ? '#d99b38'
                : wearPct >= 45
                ? '#38a3c7'
                : '#34a87e';
            ctx.fillRect(bx, byTop, wearFillW, wearH);

            // Bottom bar: Context Saturation (solid cyan/violet or honest hollow dashed unknown track)
            if (ctxPct !== null) {
              ctx.fillStyle = 'rgba(30, 41, 59, 0.90)';
              ctx.fillRect(bx, byBot, barW, ctxH);
              ctx.fillStyle = ctxPct >= 78 ? '#d99b38' : '#7dd3fc';
              ctx.fillRect(bx, byBot, Math.max(2, (ctxPct / 100) * barW), ctxH);
            } else {
              ctx.strokeStyle = 'rgba(100, 116, 139, 0.60)';
              ctx.lineWidth = 0.75;
              ctx.setLineDash([2.5, 2.0]);
              ctx.strokeRect(bx + 0.35, byBot + 0.25, barW - 0.7, ctxH - 0.5);
              ctx.setLineDash([]);
            }

            ctx.textAlign = 'left';
            ctx.textBaseline = 'middle';
            ctx.fillStyle = isSacred ? '#f28b8e' : wearPct >= 75 ? '#e4b165' : '#cbd5e1';
            ctx.fillText(ageTxt, bx + barW + innerGap, hudY + hudH * 0.5 + 0.4);
            ctx.restore();

            crewRect = mergeRect(crewRect, {
              x0: hudX,
              y0: hudY,
              x1: hudX + hudW,
              y1: hudY + hudH,
            });
            maxPileTopY = Math.max(maxPileTopY, deckY + pylonWorldH + 0.11);
          } else {
            maxPileTopY = Math.max(maxPileTopY, deckY + pylonWorldH + 0.03);
          }
        }

        if (crewAgents.length > 4 && lastAnchor) {
          const { eff, tagPx } = this.getCanvasTypography();
          const extraPx = Number(Math.max(9.5, tagPx * 0.92).toFixed(2));
          const extraPadX = Math.round(4 * eff);
          const extraH = Math.round(extraPx + 5 * Math.max(1, eff * 0.85));
          const extraText = `+${crewAgents.length - 4}`;
          ctx.font = `700 ${extraPx}px ${CANVAS_FONT_MONO}`;
          const tw = Math.ceil(ctx.measureText(extraText).width + extraPadX * 2);
          const bx = lastAnchor.sx + 6;
          const by = lastAnchor.sy - Math.round(extraH * 0.5);
          drawRoundedRect(ctx, bx, by, tw, extraH, 2.5);
          ctx.fillStyle = 'rgba(6, 11, 19, 0.88)';
          ctx.fill();
          ctx.strokeStyle = 'rgba(52, 211, 153, 0.65)';
          ctx.lineWidth = 0.85;
          ctx.stroke();
          ctx.fillStyle = '#a7f3d0';
          ctx.textBaseline = 'middle';
          ctx.fillText(extraText, bx + extraPadX, by + extraH * 0.5);
        }

        if (crewRect) {
          plotRect = mergeRect(plotRect, crewRect);
          const namesPreview = crewAgents
            .slice(0, 3)
            .map((a) => a.name)
            .join(', ');
          nextHits.push({
            kind: 'pile',
            repoId: repo.id,
            pileKind: 'crew',
            rect: padRect(crewRect, 4)!,
            ndcZ: crewZ - 0.003,
            reticleL1: `${repo.name} · Crew (${repo.crew.agents.length})`,
            reticleL2: `${repo.crew.activeCount} active · ${repo.crew.recentCount} recent${
              repo.crew.blockedItems > 0 ? ` · ${repo.crew.blockedItems} blocked` : ''
            } · ${namesPreview}`,
          });
        }
      }

      if (capBox) {
        deferredLabels.push({
          p,
          deckY,
          maxPileTopY,
          capTopCenter: capBox.topCenter,
          capNdcZ: capBox.ndcZ,
          plotRect,
          alpha,
        });
      }

      ctx.restore();
    }

    // PASS 1.5: Δ Historical Ghost Delta Contours + Live Hover-to-Peak 3D Cyan Beacon
    this.renderGhostDeltaOverlay(ctx, W, H);
    this.renderHoverBeaconOverlay(ctx, W, H);

    // Viewport-aware optical canvas typography (pure obsidian dark instrument palette)
    const { eff, namePx, tagPx, seaPx } = this.getCanvasTypography();
    const topSafe = Math.max(18, Math.round(16 * Math.max(1, eff)));
    let bottomDockTop = H - Math.round(16 * Math.max(1, eff));
    const hardObstacles: ScreenRect[] = [];
    for (let i = 0; i < this.uiObstacles.length; i++) {
      const ob = this.uiObstacles[i];
      const sr: ScreenRect = { x0: ob.x, y0: ob.y, x1: ob.x + ob.w, y1: ob.y + ob.h };
      hardObstacles.push(sr);
      // Detect bottom-dock / ribbon overlays if present to reserve crisp clearance above them
      if (ob.y >= H * 0.62 && ob.w >= 140 && ob.h >= 24) {
        bottomDockTop = Math.min(bottomDockTop, ob.y - 10);
      }
    }
    const bottomSafe = Math.max(topSafe + 120, bottomDockTop);

    // Pre-compute 4-Zone Sea-Floor Horizon Markers BEFORE nameplate layout so nameplates
    // treat Sea-Floor bands as hard obstacles (guaranteeing 0 sea-floor/label collisions).
    interface SeaFloorPlan {
      westX: number;
      westW: number;
      eastX: number;
      eastW: number;
      centerX: number;
      ty: number;
      th: number;
      seaPadX: number;
      seaFontPx: number;
      westSegs: Array<{ text: string; color: string }>;
      eastSegs: Array<{ text: string; color: string }>;
    }
    let seaFloorPlan: SeaFloorPlan | null = null;
    const seaFloorExports: Array<{
      side: 'west' | 'east';
      x: number;
      y: number;
      w: number;
      h: number;
      x0: number;
      y0: number;
      x1: number;
      y1: number;
    }> = [];

    const meridianFront = projectToScreen(0.0, 0.02, 3.3, this.viewProjMat, W, H);
    if (meridianFront) {
      const seaFontPx = Number(seaPx.toFixed(2));
      const th = Math.round(seaFontPx + 8.5 * Math.max(1, eff * 0.85));
      const seaPadX = Math.round(8 * Math.max(1, eff * 0.88));
      const gapHalf = Math.round(8 * Math.max(1, eff * 0.88));
      ctx.font = `700 ${seaFontPx}px ${CANVAS_FONT_MONO}`;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';

      const westSegs: Array<{ text: string; color: string }> = [
        { text: 'PRODUCT OFFERING', color: '#5dc49c' },
        { text: ' · ', color: 'rgba(148, 163, 184, 0.58)' },
        { text: 'PRODUCTION LINE', color: '#67bdd9' },
        { text: ' ◀', color: '#67bdd9' },
      ];
      const eastSegs: Array<{ text: string; color: string }> = [
        { text: '▶ ', color: '#a490cf' },
        { text: 'R&D LAB', color: '#a490cf' },
        { text: ' · ', color: 'rgba(148, 163, 184, 0.58)' },
        { text: 'CREATIVE SPACE', color: '#c4b5fd' },
      ];

      const measureSegs = (segs: Array<{ text: string }>) =>
        segs.reduce((acc, s) => acc + ctx.measureText(s.text).width, 0);

      const westW = Math.ceil(measureSegs(westSegs) + seaPadX * 2);
      const eastW = Math.ceil(measureSegs(eastSegs) + seaPadX * 2);
      if (W >= westW + eastW + gapHalf * 2 + 24) {
        const minCenterX = 12 + westW + gapHalf;
        const maxCenterX = Math.max(minCenterX, W - 12 - eastW - gapHalf);
        const centerX = Math.round(clamp(meridianFront.sx, minCenterX, maxCenterX));
        const ty = Math.round(
          clamp(meridianFront.sy - th * 0.5, topSafe + 40, Math.max(topSafe + 40, bottomSafe - th - 4))
        );
        const westX = centerX - gapHalf - westW;
        const eastX = centerX + gapHalf;

        seaFloorPlan = {
          westX,
          westW,
          eastX,
          eastW,
          centerX,
          ty,
          th,
          seaPadX,
          seaFontPx,
          westSegs,
          eastSegs,
        };

        seaFloorExports.push(
          {
            side: 'west',
            x: westX,
            y: ty,
            w: westW,
            h: th,
            x0: westX,
            y0: ty,
            x1: westX + westW,
            y1: ty + th,
          },
          {
            side: 'east',
            x: eastX,
            y: ty,
            w: eastW,
            h: th,
            x0: eastX,
            y0: ty,
            x1: eastX + eastW,
            y1: ty + th,
          }
        );

        // Register entire sea-floor horizon band span as a hard obstacle for peak nameplates
        hardObstacles.push({ x0: westX, y0: ty, x1: eastX + eastW, y1: ty + th });
      }
    }

    // PASS 2: 3-Tier Salience Nameplate Preparation + 16-Candidate 2-Ring + Relaxation Solver
    type NameplateSalience = 'critical' | 'elevated' | 'calm';
    interface PreparedNameplate {
      item: DeferredLabel;
      anchor: { sx: number; sy: number };
      salience: NameplateSalience;
      priority: 1 | 2 | 3;
      isSelected: boolean;
      isBeaconed: boolean;
      isHovered: boolean;
      isSacred: boolean;
      isBuildup: boolean;
      simComm: SimilarityCommunityInfo | null;
      badgeText: string;
      badgeFg: string;
      badgeBg: string | null;
      badgeUseMono: boolean;
      namePx: number;
      tagPx: number;
      nameW: number;
      badgeW: number;
      pillW: number;
      pillH: number;
      leftPad: number;
      rightPad: number;
      gapX: number;
      tagPadX: number;
      tagPadY: number;
      accentStripW: number;
      accentStripColor: string | null;
      zoneLabel: string;
    }

    const preparedPlates: PreparedNameplate[] = [];
    const solverItems: LabelSolverItem[] = [];

    const nameFontPx = Number(namePx.toFixed(2));
    const tagFontPx = Number(tagPx.toFixed(2));
    const basePadX = Math.round(5.5 * Math.max(1, eff * 0.88));
    const baseGapX = Math.round(5 * Math.max(1, eff * 0.88));
    const chipPadX = Math.round(4 * Math.max(1, eff * 0.85));
    const chipPadY = Math.round(2.5 * Math.max(1, eff * 0.85));
    const pillH = Math.round(nameFontPx + 9.2 * Math.max(1, eff * 0.85));

    for (const item of deferredLabels) {
      const { p, deckY, maxPileTopY } = item;
      const repo = p.repo;
      const isSelected = !traceTheatre.active && repo.id === selectedRepoId;
      const isBeaconed = p.beaconEnergy > 0.08;
      const isHovered = this.hoveredHit?.repoId === repo.id;
      const isSacred = isRepoSacred(repo);
      const isOnto = repo.governanceSide === 'ontology';
      const zone = getFactoryZone(repo);
      const simComm = this.similarityCommunities.get(repo.id) ?? null;
      const isSimDrape = drapeMode === 'similarity';
      const isCopyForkOnSim = isSimDrape && simComm?.kind === 'copy_fork';
      const isBuildup =
        !isSacred &&
        (repo.dirtyFiles >= 5 ||
          repo.branchCount > 3 ||
          (drapeMode === 'entropy' && (repo.dirtyFiles > 0 || repo.worktreeCount > 0)));

      const salience: NameplateSalience = isSacred
        ? 'critical'
        : isCopyForkOnSim || isSelected || isHovered || isBeaconed || isBuildup
        ? 'elevated'
        : 'calm';
      const priority: 1 | 2 | 3 =
        isCopyForkOnSim || salience === 'critical' ? 3 : salience === 'elevated' ? 2 : 1;

      const anchorWorldY = Math.max(deckY + 0.24, maxPileTopY + 0.06);
      const anchor = projectToScreen(p.x, anchorWorldY, p.z, this.viewProjMat, W, H);
      if (!anchor) continue;

      const compactDelta = formatCompactDelta(repo);
      let badgeText = '';
      let badgeFg = '#7dd3fc';
      let badgeBg: string | null = null;
      const badgeUseMono = true;

      if (isSimDrape && simComm) {
        badgeText = simComm.shortTag;
        if (simComm.kind === 'copy_fork') {
          badgeFg = simComm.accent;
          badgeBg = 'rgba(240, 168, 70, 0.24)';
        } else if (simComm.kind === 'cluster') {
          const [sr, sg, sb] = simComm.rgb.map((v) => Math.round(v * 255));
          badgeFg = simComm.accent;
          badgeBg = `rgba(${sr}, ${sg}, ${sb}, 0.20)`;
        } else {
          badgeFg = simComm.accent;
          badgeBg = null;
        }
      } else if (drapeMode === 'ontology') {
        if (zone.id === 'product_offering') {
          badgeText = 'PRODUCT';
          badgeFg = '#6ee7b7';
          badgeBg = 'rgba(52, 168, 126, 0.16)';
        } else if (zone.id === 'production_line') {
          badgeText = 'PROD';
          badgeFg = '#7dd3fc';
          badgeBg = 'rgba(56, 163, 199, 0.16)';
        } else if (zone.id === 'rnd_lab') {
          badgeText = 'R&D';
          badgeFg = '#c4b5fd';
          badgeBg = 'rgba(129, 104, 184, 0.18)';
        } else {
          badgeText = 'CREATIVE';
          badgeFg = '#ddd6fe';
          badgeBg = 'rgba(167, 139, 250, 0.18)';
        }
      } else if (drapeMode === 'entropy') {
        const hygieneBreach = repo.guardrails.some((g) => g.id === 'hygiene_clean' && !g.passed);
        if (compactDelta) {
          badgeText = compactDelta;
          if (hygieneBreach) {
            badgeFg = '#fda4af';
            badgeBg = '#4c141c';
          } else if (repo.dirtyFiles > 0 || repo.branchCount > 3) {
            badgeFg = '#e4b165';
            badgeBg = 'rgba(212, 148, 58, 0.22)';
          } else {
            badgeFg = '#78c2bc';
            badgeBg = 'rgba(78, 168, 161, 0.18)';
          }
        } else {
          badgeText = '';
        }
      } else {
        // Drape 1 (Weariness): Real compact telemetry deltas (no repetitive R&D LAB / CREATIVE / BUILDUP boilerplate)
        if (repo.activeFaults.length > 0) {
          badgeText = compactDelta ? `FAULT · ${compactDelta}` : 'FAULT';
          badgeFg = '#fda4af';
          badgeBg = '#4c141c';
        } else if (repo.otel.errorCount > 0) {
          badgeText = `${repo.otel.errorCount} ERR`;
          badgeFg = '#fda4af';
          badgeBg = '#4c141c';
        } else if (repo.hasCriticalBreach) {
          badgeText = compactDelta ? `BREACH · ${compactDelta}` : 'BREACH';
          badgeFg = '#fda4af';
          badgeBg = '#4c141c';
        } else if (compactDelta) {
          badgeText = compactDelta;
          if (repo.dirtyFiles > 0 || repo.branchCount > 3) {
            badgeFg = '#e4b165';
            badgeBg = 'rgba(217, 155, 56, 0.18)';
          } else if (repo.worktreeCount > 0) {
            badgeFg = '#cbd5e1';
            badgeBg = 'rgba(148, 163, 184, 0.16)';
          } else {
            badgeFg = '#78c2bc';
            badgeBg = 'rgba(78, 168, 161, 0.16)';
          }
        } else if (!isOnto) {
          badgeText = 'R&D';
          badgeFg = '#a490cf';
          badgeBg = 'rgba(129, 104, 184, 0.16)';
        } else {
          // Calm clean West repo: pure quiet name-only obsidian glass tag (zero noise)
          badgeText = '';
        }
      }

      const nameWeight = salience === 'calm' && !isCopyForkOnSim ? 600 : 700;
      const accentStripW = salience === 'critical' || isCopyForkOnSim ? 2 : 0;
      const accentStripColor =
        salience === 'critical'
          ? '#e5484d'
          : isCopyForkOnSim
          ? '#f0a846'
          : null;
      const leftPad = basePadX + (accentStripW > 0 ? Math.round(3 * Math.max(1, eff * 0.85)) : 0);
      const rightPad = basePadX;
      const hasBadge = badgeText.length > 0;
      const effectiveTagPadX = hasBadge && badgeBg ? chipPadX : 0;

      ctx.font = `${nameWeight} ${nameFontPx}px ${CANVAS_FONT_MONO}`;
      const nameW = ctx.measureText(repo.name).width;
      ctx.font = `700 ${tagFontPx}px ${CANVAS_FONT_MONO}`;
      const badgeW = hasBadge ? ctx.measureText(badgeText).width + effectiveTagPadX * 2 : 0;
      const pillW = Math.ceil(leftPad + nameW + (hasBadge ? baseGapX + badgeW : 0) + rightPad);

      preparedPlates.push({
        item,
        anchor,
        salience,
        priority,
        isSelected,
        isBeaconed,
        isHovered,
        isSacred,
        isBuildup,
        simComm,
        badgeText,
        badgeFg,
        badgeBg,
        badgeUseMono,
        namePx: nameFontPx,
        tagPx: tagFontPx,
        nameW,
        badgeW,
        pillW,
        pillH,
        leftPad,
        rightPad,
        gapX: baseGapX,
        tagPadX: effectiveTagPadX,
        tagPadY: chipPadY,
        accentStripW,
        accentStripColor,
        zoneLabel: zone.label,
      });

      solverItems.push({
        id: repo.id,
        anchorX: anchor.sx,
        anchorY: anchor.sy,
        w: pillW,
        h: pillH,
        priority,
        depthZ: p.z,
        plinthRect: item.plotRect,
      });
    }

    const layoutResult = solveNameplateLayout(
      solverItems,
      W,
      H,
      topSafe,
      bottomSafe,
      hardObstacles,
      eff
    );

    // Painter's z-order: render Calm first -> Elevated second -> Critical LAST (always on top!)
    const drawOrder = [...preparedPlates].sort(
      (a, b) => a.priority - b.priority || a.item.p.z - b.item.p.z
    );

    const placedLabelExports: Array<{
      repoId: string;
      x: number;
      y: number;
      w: number;
      h: number;
      x0: number;
      y0: number;
      x1: number;
      y1: number;
      salience: NameplateSalience;
    }> = [];

    for (const plate of drawOrder) {
      const { item, salience, isSelected, isBeaconed, isHovered, isSacred, isBuildup } = plate;
      const { p, capTopCenter, capNdcZ, alpha } = item;
      const repo = p.repo;
      const solved = layoutResult.boxes.get(repo.id);
      if (!solved) continue;

      const lx = solved.x;
      const ly = solved.y;
      const { pillW: pw, pillH: ph } = plate;
      const labelRect = solved.rect;
      placedLabels.push(labelRect);
      placedLabelExports.push({
        repoId: repo.id,
        x: lx,
        y: ly,
        w: pw,
        h: ph,
        x0: labelRect.x0,
        y0: labelRect.y0,
        x1: labelRect.x1,
        y1: labelRect.y1,
        salience,
      });
      const plotRect = mergeRect(item.plotRect, labelRect);

      ctx.save();
      ctx.globalAlpha = isBeaconed || salience === 'critical' ? 1.0 : alpha;

      // Subtle 0.85px leader hairline + 1.8px summit dot ONLY when shifted > 14px or beaconed
      if (solved.shiftedPx > 14 || isBeaconed) {
        const edgeAttachX = clamp(capTopCenter.sx, lx + 8, lx + pw - 8);
        const edgeAttachY = clamp(capTopCenter.sy, ly, ly + ph);
        const leaderStroke = isBeaconed
          ? 'rgba(103, 232, 249, 0.90)'
          : isSacred
          ? 'rgba(229, 72, 77, 0.65)'
          : isSelected || isHovered
          ? 'rgba(56, 189, 248, 0.72)'
          : isBuildup
          ? 'rgba(217, 155, 56, 0.52)'
          : 'rgba(100, 124, 156, 0.36)';

        ctx.beginPath();
        ctx.moveTo(capTopCenter.sx, capTopCenter.sy);
        ctx.lineTo(edgeAttachX, edgeAttachY);
        ctx.strokeStyle = leaderStroke;
        ctx.lineWidth = isBeaconed ? 1.35 : 0.85;
        ctx.stroke();

        ctx.beginPath();
        ctx.arc(capTopCenter.sx, capTopCenter.sy, 1.8, 0, Math.PI * 2);
        ctx.fillStyle = isBeaconed
          ? '#67e8f9'
          : isSacred
          ? '#e5484d'
          : isSelected || isHovered
          ? '#38bdf8'
          : isBuildup
          ? '#d4943a'
          : '#94a3b8';
        ctx.fill();
      }

      // Razor-Sharp Translucent Obsidian-Glass Architectural Instrument Tag
      const isSimDrape = drapeMode === 'similarity';
      const simComm = plate.simComm;
      const isCopyForkPill = isSimDrape && simComm?.kind === 'copy_fork';
      const pillRadius = 3;
      drawRoundedRect(ctx, lx, ly, pw, ph, pillRadius);
      if (isCopyForkPill) {
        ctx.fillStyle = 'rgba(34, 22, 8, 0.92)';
      } else if (salience === 'critical' && !isSimDrape) {
        ctx.fillStyle = 'rgba(28, 10, 14, 0.90)';
      } else if (isSimDrape && simComm?.kind === 'cluster') {
        ctx.fillStyle = 'rgba(7, 13, 22, 0.84)';
      } else if (salience === 'elevated') {
        ctx.fillStyle = isBeaconed
          ? 'rgba(8, 28, 42, 0.92)'
          : isSelected
          ? 'rgba(10, 22, 34, 0.88)'
          : 'rgba(14, 20, 31, 0.85)';
      } else {
        ctx.fillStyle = 'rgba(6, 11, 19, 0.78)';
      }
      ctx.fill();

      // 2px crisp left accent strip on Critical pills (Sacred Red) or Copy-Fork twins on Drape 4 (Gold)
      if (plate.accentStripW > 0 && plate.accentStripColor) {
        ctx.save();
        drawRoundedRect(ctx, lx, ly, pw, ph, pillRadius);
        ctx.clip();
        ctx.fillStyle = plate.accentStripColor;
        ctx.fillRect(lx, ly, plate.accentStripW, ph);
        ctx.restore();
      }

      // Razor-sharp hairline border (0.9px calm / 1.25px selected, critical, or copy-fork)
      drawRoundedRect(ctx, lx, ly, pw, ph, pillRadius);
      if (isBeaconed) {
        ctx.strokeStyle = '#67e8f9';
        ctx.lineWidth = 1.5;
      } else if (isCopyForkPill) {
        ctx.strokeStyle = '#f0a846';
        ctx.lineWidth = 1.25;
      } else if (isSimDrape && simComm?.kind === 'cluster') {
        const [sr, sg, sb] = simComm.rgb.map((v) => Math.round(v * 255));
        ctx.strokeStyle =
          isSelected || isHovered ? '#38bdf8' : `rgba(${sr}, ${sg}, ${sb}, 0.72)`;
        ctx.lineWidth = isSelected || isHovered ? 1.25 : 1.05;
      } else if (salience === 'critical') {
        ctx.strokeStyle = '#e5484d';
        ctx.lineWidth = 1.25;
      } else if (salience === 'elevated') {
        ctx.strokeStyle = isSelected || isHovered ? '#38bdf8' : 'rgba(217, 155, 56, 0.78)';
        ctx.lineWidth = isSelected || isHovered ? 1.25 : 1.05;
      } else {
        ctx.strokeStyle = 'rgba(54, 79, 112, 0.56)';
        ctx.lineWidth = 0.85;
      }
      ctx.stroke();

      // Monospace telemetry repo name (JetBrains Mono)
      const nameWeight = salience === 'calm' && !isCopyForkPill ? 600 : 700;
      ctx.font = `${nameWeight} ${plate.namePx}px ${CANVAS_FONT_MONO}`;
      ctx.fillStyle =
        isCopyForkPill || salience === 'critical'
          ? '#f8fafc'
          : salience === 'elevated' || (isSimDrape && simComm?.kind === 'cluster')
          ? '#eef5ff'
          : '#d6e4f5';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText(repo.name, lx + plate.leftPad, ly + ph * 0.5 + 0.5);

      // Optional Status / Telemetry Delta / Zone / Similarity Tag (JetBrains Mono)
      if (plate.badgeText.length > 0) {
        const bx = lx + plate.leftPad + plate.nameW + plate.gapX;
        if (plate.badgeBg) {
          drawRoundedRect(
            ctx,
            bx,
            ly + plate.tagPadY,
            plate.badgeW,
            Math.max(11, ph - plate.tagPadY * 2),
            2
          );
          ctx.fillStyle = plate.badgeBg;
          ctx.fill();
        }
        ctx.font = `700 ${plate.tagPx}px ${CANVAS_FONT_MONO}`;
        ctx.fillStyle = plate.badgeFg;
        ctx.fillText(plate.badgeText, bx + plate.tagPadX, ly + ph * 0.5 + 0.5);
      }

      // Zero-Truncation Hover Reticle Data (shows top similarity match & shared terms on Drape 4)
      if (plotRect) {
        const padded = padRect(plotRect, 4)!;
        const statusStr =
          repo.activeFaults.length > 0
            ? `FAULT ${repo.activeFaults[0].faultType}`
            : repo.otel.errorCount > 0
            ? `${repo.otel.errorCount} OTel ERR`
            : repo.hasCriticalBreach
            ? `BREACH · Health ${repo.healthPct}%`
            : `Health ${repo.healthPct}%`;

        let reticleL1 = `${repo.id} · ${plate.zoneLabel} · ${statusStr}`;
        let reticleL2: string;

        if (isSimDrape && simComm) {
          const simLabel =
            simComm.kind === 'copy_fork'
              ? `Copy-Fork Twin (${Math.round(simComm.topScore * 100)}%)`
              : simComm.kind === 'cluster'
              ? `${simComm.label} (${simComm.shortTag})`
              : 'Unique Codebase';
          reticleL1 = `${repo.id} · ${simLabel} · ${statusStr}`;
          if (simComm.topPeerId && simComm.topScore > 0) {
            const peerPct = Math.round(simComm.topScore * 100);
            const termsPreview = simComm.sharedTerms.slice(0, 4).join(', ');
            reticleL2 = `Closest: ${simComm.topPeerId} (${peerPct}%)${
              termsPreview ? ` · shared: ${termsPreview}` : ''
            }`;
          } else {
            reticleL2 = `No shared TF-IDF terms above threshold · ${repo.branchCount} br · ${repo.dirtyFiles} dirty`;
          }
        } else {
          const row2Parts: string[] = [
            `${repo.branchCount} br`,
            `${repo.dirtyFiles} dirty`,
            `${repo.worktreeCount} WT`,
          ];
          const activeRecentCrew = (repo.crew?.activeCount ?? 0) + (repo.crew?.recentCount ?? 0);
          if (activeRecentCrew > 0 || (repo.crew?.agents?.length ?? 0) > 0) {
            const blkSuffix =
              (repo.crew?.blockedItems ?? 0) > 0 ? ` (${repo.crew.blockedItems} blk)` : '';
            row2Parts.push(`${activeRecentCrew}/${repo.crew.agents.length} crew${blkSuffix}`);
          }
          if (repo.otel.spanCount > 0) {
            const spanWord = repo.otel.spanCount === 1 ? 'span' : 'spans';
            const errSuffix = repo.otel.errorCount > 0 ? ` (${repo.otel.errorCount} ERR)` : '';
            row2Parts.push(`${repo.otel.spanCount} ${spanWord}${errSuffix}`);
          }
          reticleL2 = row2Parts.join(' · ');
        }

        nextHits.push({
          kind: 'plot',
          repoId: repo.id,
          rect: padded,
          ndcZ: capNdcZ,
          reticleL1,
          reticleL2,
        });
      }

      ctx.restore();
    }

    // Expose exact placed label rects & collision count for automated G5 Playwright gate
    const hudAny = this.hudCanvas as unknown as Record<string, unknown>;
    hudAny.__holoLabelRects = placedLabelExports;
    hudAny.__holoSeaFloorRects = seaFloorExports;
    this.hudCanvas.dataset.labelCollisions = String(layoutResult.residualOverlapPairs);

    // PASS 3: Trace Theatre Choreography (strictly active when 6 Trace is ON; Frame 0 stays dead-calm)
    if (traceTheatre.active) {
      this.renderTraceTheatreOverlay(ctx, W, H, nextHits, [...placedLabels, ...hardObstacles]);
    }

    // Draw pre-computed 4-Zone Sea-Floor Horizon Markers (translucent obsidian glass)
    if (seaFloorPlan) {
      const {
        westX,
        westW,
        eastX,
        eastW,
        centerX,
        ty,
        th,
        seaPadX,
        seaFontPx,
        westSegs,
        eastSegs,
      } = seaFloorPlan;

      ctx.font = `700 ${seaFontPx}px ${CANVAS_FONT_MONO}`;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';

      const drawZoneBand = (
        x: number,
        w: number,
        segs: Array<{ text: string; color: string }>,
        borderCol: string
      ) => {
        drawRoundedRect(ctx, x, ty, w, th, 3);
        ctx.fillStyle = 'rgba(4, 8, 15, 0.78)';
        ctx.fill();
        ctx.strokeStyle = borderCol;
        ctx.lineWidth = 0.85;
        ctx.stroke();

        let cursorX = x + seaPadX;
        const textY = ty + th * 0.5 + 0.5;
        for (let s = 0; s < segs.length; s++) {
          ctx.fillStyle = segs[s].color;
          ctx.fillText(segs[s].text, cursorX, textY);
          cursorX += ctx.measureText(segs[s].text).width;
        }
      };

      drawZoneBand(westX, westW, westSegs, 'rgba(56, 163, 199, 0.36)');

      // Subtle meridian vertical divider tick between West and East bands
      ctx.beginPath();
      ctx.moveTo(centerX, ty + 2);
      ctx.lineTo(centerX, ty + th - 2);
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.44)';
      ctx.lineWidth = 1.1;
      ctx.stroke();

      drawZoneBand(eastX, eastW, eastSegs, 'rgba(129, 104, 184, 0.36)');
    }

    this.hitTargets = nextHits;
    ctx.restore();
  }

  public renderNow(): void {
    this.syncSize();
    this.updateCameraMatrices();
    if (this.webglOk) {
      this.renderWebGL2();
    }
    this.renderHud2D();
    this.renderedFrames += 1;
  }

  public destroy(): void {
    this.destroyed = true;
    if (this.rafId !== null) {
      window.cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    this.resizeObserver?.disconnect();
    this.releaseActivePointerCapture();
    this.glCanvas.removeEventListener('webglcontextlost', this.onContextLost);
    this.glCanvas.removeEventListener('contextmenu', this.onContextMenu);
    this.hudCanvas.removeEventListener('contextmenu', this.onContextMenu);
    this.hudCanvas.removeEventListener('pointerdown', this.onPointerDown);
    window.removeEventListener('pointermove', this.onPointerMove);
    window.removeEventListener('pointerup', this.onPointerUp);
    window.removeEventListener('pointercancel', this.onPointerCancel);
    this.hudCanvas.removeEventListener('pointerleave', this.onPointerLeave);
    this.hudCanvas.removeEventListener('wheel', this.onWheel);
    this.hudCanvas.removeEventListener('dblclick', this.onDoubleClick);
    window.removeEventListener('resize', this.onWindowResize);
  }
}
