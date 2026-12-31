// Pure 4x4 matrix math, perspective projection, smooth damped camera rig,
// 4-zone factory spatial classifier, 3D projected plinth & physical pile primitives,
// and screen-space hit-testing.

import type { FactoryZoneId, RepoTelemetry, SimilarityLink } from '../types';

export type { FactoryZoneId };

export interface FactoryZoneMeta {
  id: FactoryZoneId;
  label: string;
  shortLabel: string;
  side: 'west' | 'east';
  accentHex: string;
}

export const FACTORY_ZONE_META: Record<FactoryZoneId, FactoryZoneMeta> = {
  product_offering: {
    id: 'product_offering',
    label: 'Product Offering',
    shortLabel: 'PRODUCT',
    side: 'west',
    accentHex: '#34a87e',
  },
  production_line: {
    id: 'production_line',
    label: 'Production Line',
    shortLabel: 'PROD LINE',
    side: 'west',
    accentHex: '#38a3c7',
  },
  rnd_lab: {
    id: 'rnd_lab',
    label: 'R&D Lab',
    shortLabel: 'R&D LAB',
    side: 'east',
    accentHex: '#8168b8',
  },
  creative_space: {
    id: 'creative_space',
    label: 'Creative Space',
    shortLabel: 'CREATIVE',
    side: 'east',
    accentHex: '#a78bfa',
  },
};

export function getFactoryZone(
  repo: Pick<RepoTelemetry, 'x' | 'governanceSide'> & {
    factoryZone?: FactoryZoneId;
    factoryZoneLabel?: string;
  }
): FactoryZoneMeta {
  if (repo.factoryZone && repo.factoryZone in FACTORY_ZONE_META) {
    return FACTORY_ZONE_META[repo.factoryZone];
  }
  if (repo.governanceSide === 'ontology') {
    return repo.x <= -3.0 ? FACTORY_ZONE_META.product_offering : FACTORY_ZONE_META.production_line;
  }
  return repo.x <= 3.0 ? FACTORY_ZONE_META.rnd_lab : FACTORY_ZONE_META.creative_space;
}

export type SimilarityCommunityKind = 'copy_fork' | 'cluster' | 'unique';

export interface SimilarityCommunityInfo {
  clusterId: string;
  kind: SimilarityCommunityKind;
  label: string;
  shortTag: string;
  topScore: number;
  topPeerId: string | null;
  sharedTerms: string[];
  hex: string;
  accent: string;
  lightInk: string;
  rgb: [number, number, number];
}

interface CommunityColorEntry {
  hex: string;
  accent: string;
  lightInk: string;
  rgb: [number, number, number];
}

// High-contrast orthogonal non-red palette (strictly avoiding Sacred Red #e5484d)
const SIMILARITY_CLUSTER_PALETTE: CommunityColorEntry[] = [
  { hex: '#2dd4bf', accent: '#5eead4', lightInk: '#0f766e', rgb: [0.18, 0.83, 0.75] }, // 1. Emerald Teal
  { hex: '#8b5cf6', accent: '#c4b5fd', lightInk: '#6d28d9', rgb: [0.55, 0.36, 0.96] }, // 2. Royal Violet
  { hex: '#38bdf8', accent: '#7dd3fc', lightInk: '#0369a1', rgb: [0.22, 0.74, 0.97] }, // 3. Glacial Sky Cyan
  { hex: '#d946ef', accent: '#f0abfc', lightInk: '#a21caf', rgb: [0.85, 0.27, 0.94] }, // 4. Orchid Magenta
  { hex: '#84cc16', accent: '#bef264', lightInk: '#4d7c0f', rgb: [0.52, 0.80, 0.09] }, // 5. Spring Lime-Mint
  { hex: '#60a5fa', accent: '#93c5fd', lightInk: '#1d4ed8', rgb: [0.38, 0.65, 0.98] }, // 6. Cornflower Blue
];

const COPY_FORK_COLOR: CommunityColorEntry = {
  hex: '#f0a846',
  accent: '#fbbf24',
  lightInk: '#b45309',
  rgb: [0.94, 0.66, 0.27],
};

const UNIQUE_SLATE_COLOR: CommunityColorEntry = {
  hex: '#475569',
  accent: '#94a3b8',
  lightInk: '#64748b',
  rgb: [0.22, 0.29, 0.4],
};

/**
 * Graph-driven code-similarity community detection (100% generalized for any repo set):
 * 1. Lock connected components linked by edges >= copyForkThreshold into Warm Amber Gold.
 * 2. Run greedy capped Union-Find on remaining unlocked repos (edges >= 0.28, fallback >= 0.14
 *    only for still-unattached nodes joining a < 4 community) to form distinct code families.
 * 3. Deterministically assign high-contrast non-red orthogonal hues sorted by peak internal score.
 * 4. Standalone repos without a qualifying community edge recede into Quiet Neutral Slate.
 */
export function computeSimilarityCommunities(
  repos: RepoTelemetry[],
  similarityLinks: SimilarityLink[],
  copyForkThreshold = 0.72
): Map<string, SimilarityCommunityInfo> {
  const result = new Map<string, SimilarityCommunityInfo>();
  const validIds = new Set<string>();
  for (let i = 0; i < repos.length; i++) {
    validIds.add(repos[i].id);
  }

  interface NormEdge {
    a: string;
    b: string;
    score: number;
    sharedTerms: string[];
  }
  const edgeMap = new Map<string, NormEdge>();
  const addEdge = (src: string, tgt: string, score: number, terms?: string[]) => {
    if (!src || !tgt || src === tgt) return;
    if (!validIds.has(src) || !validIds.has(tgt)) return;
    if (!Number.isFinite(score) || score <= 0) return;
    const [a, b] = src < tgt ? [src, tgt] : [tgt, src];
    const key = `${a}\0${b}`;
    const existing = edgeMap.get(key);
    const cleanTerms = Array.isArray(terms) ? terms.filter(Boolean) : [];
    if (!existing) {
      edgeMap.set(key, { a, b, score, sharedTerms: cleanTerms });
    } else {
      if (score > existing.score) {
        existing.score = score;
      }
      if (cleanTerms.length > 0 && existing.sharedTerms.length === 0) {
        existing.sharedTerms = cleanTerms;
      }
    }
  };

  for (let i = 0; i < similarityLinks.length; i++) {
    const l = similarityLinks[i];
    addEdge(l.source, l.target, l.score, l.sharedTerms);
  }
  for (let i = 0; i < repos.length; i++) {
    const r = repos[i];
    const sims = r.similarRepos ?? [];
    for (let j = 0; j < sims.length; j++) {
      addEdge(r.id, sims[j].repoId, sims[j].score, sims[j].sharedTerms);
    }
  }

  const edges = Array.from(edgeMap.values()).sort(
    (x, y) => y.score - x.score || x.a.localeCompare(y.a) || x.b.localeCompare(y.b)
  );

  // Per-repo strongest overall neighbor (for hover reticle & fallback scoring)
  const topNeighbor = new Map<string, { peerId: string; score: number; sharedTerms: string[] }>();
  const recordNeighbor = (id: string, peerId: string, score: number, sharedTerms: string[]) => {
    const cur = topNeighbor.get(id);
    if (!cur || score > cur.score || (score === cur.score && peerId < cur.peerId)) {
      topNeighbor.set(id, { peerId, score, sharedTerms });
    }
  };
  for (let i = 0; i < edges.length; i++) {
    const e = edges[i];
    recordNeighbor(e.a, e.b, e.score, e.sharedTerms);
    recordNeighbor(e.b, e.a, e.score, e.sharedTerms);
  }

  const makeUnionFind = (ids: Iterable<string>) => {
    const parent = new Map<string, string>();
    const size = new Map<string, number>();
    for (const id of ids) {
      parent.set(id, id);
      size.set(id, 1);
    }
    const find = (x: string): string => {
      let r = x;
      while (parent.get(r) !== r) {
        r = parent.get(r)!;
      }
      let cur = x;
      while (cur !== r) {
        const nxt = parent.get(cur)!;
        parent.set(cur, r);
        cur = nxt;
      }
      return r;
    };
    const union = (x: string, y: string): void => {
      let rx = find(x);
      let ry = find(y);
      if (rx === ry) return;
      if ((size.get(rx) ?? 1) < (size.get(ry) ?? 1)) {
        const tmp = rx;
        rx = ry;
        ry = tmp;
      }
      parent.set(ry, rx);
      size.set(rx, (size.get(rx) ?? 1) + (size.get(ry) ?? 1));
    };
    return { find, union, size };
  };

  // Step 1: Lock Copy-Fork Twins (score >= copyForkThreshold)
  const forkUf = makeUnionFind(validIds);
  for (let i = 0; i < edges.length; i++) {
    const e = edges[i];
    if (e.score >= copyForkThreshold) {
      forkUf.union(e.a, e.b);
    }
  }
  const forkGroups = new Map<string, string[]>();
  for (const id of validIds) {
    const root = forkUf.find(id);
    const list = forkGroups.get(root);
    if (list) list.push(id);
    else forkGroups.set(root, [id]);
  }
  const lockedForkIds = new Set<string>();
  const forkGroupList: Array<{ members: string[]; maxScore: number; minId: string }> = [];
  for (const members of forkGroups.values()) {
    if (members.length < 2) continue;
    members.sort();
    const mSet = new Set(members);
    let maxScore = copyForkThreshold;
    for (let i = 0; i < edges.length; i++) {
      const e = edges[i];
      if (mSet.has(e.a) && mSet.has(e.b) && e.score > maxScore) {
        maxScore = e.score;
      }
    }
    for (const m of members) lockedForkIds.add(m);
    forkGroupList.push({ members, maxScore, minId: members[0] });
  }
  forkGroupList.sort((a, b) => b.maxScore - a.maxScore || a.minId.localeCompare(b.minId));

  for (let gIdx = 0; gIdx < forkGroupList.length; gIdx++) {
    const grp = forkGroupList[gIdx];
    const mSet = new Set(grp.members);
    for (const id of grp.members) {
      let bestScore = grp.maxScore;
      let bestPeer: string | null = null;
      let bestTerms: string[] = [];
      for (let i = 0; i < edges.length; i++) {
        const e = edges[i];
        const peer = e.a === id ? e.b : e.b === id ? e.a : null;
        if (!peer || !mSet.has(peer)) continue;
        if (bestPeer === null || e.score > bestScore) {
          bestScore = e.score;
          bestPeer = peer;
          bestTerms = e.sharedTerms;
        }
      }
      const pct = Math.round(bestScore * 100);
      result.set(id, {
        clusterId: `sim-fork-${gIdx + 1}`,
        kind: 'copy_fork',
        label: 'Copy-Fork Twin',
        shortTag: `FORK ${pct}%`,
        topScore: bestScore,
        topPeerId: bestPeer ?? topNeighbor.get(id)?.peerId ?? null,
        sharedTerms: bestTerms.length > 0 ? bestTerms : topNeighbor.get(id)?.sharedTerms ?? [],
        hex: COPY_FORK_COLOR.hex,
        accent: COPY_FORK_COLOR.accent,
        lightInk: COPY_FORK_COLOR.lightInk,
        rgb: COPY_FORK_COLOR.rgb,
      });
    }
  }

  // Step 2: Greedy capped Union-Find on remaining unlocked repos
  const unlockedIds = Array.from(validIds)
    .filter((id) => !lockedForkIds.has(id))
    .sort();
  const maxCommunitySize = Math.max(4, Math.ceil(repos.length * 0.3));
  const simUf = makeUnionFind(unlockedIds);

  // Pass A: Strong/moderate similarity edges >= 0.28
  for (let i = 0; i < edges.length; i++) {
    const e = edges[i];
    if (e.score < 0.28) break;
    if (lockedForkIds.has(e.a) || lockedForkIds.has(e.b)) continue;
    const ra = simUf.find(e.a);
    const rb = simUf.find(e.b);
    if (ra === rb) continue;
    const combined = (simUf.size.get(ra) ?? 1) + (simUf.size.get(rb) ?? 1);
    if (combined <= maxCommunitySize) {
      simUf.union(ra, rb);
    }
  }

  // Pass B: Soft fallback >= 0.14 ONLY for still-unattached nodes joining a small (< 4) cluster
  for (let i = 0; i < edges.length; i++) {
    const e = edges[i];
    if (e.score >= 0.28) continue;
    if (e.score < 0.14) break;
    if (lockedForkIds.has(e.a) || lockedForkIds.has(e.b)) continue;
    const ra = simUf.find(e.a);
    const rb = simUf.find(e.b);
    if (ra === rb) continue;
    const sa = simUf.size.get(ra) ?? 1;
    const sb = simUf.size.get(rb) ?? 1;
    const oneUnattached = (sa === 1 && sb < 4) || (sb === 1 && sa < 4);
    if (oneUnattached && sa + sb <= maxCommunitySize) {
      simUf.union(ra, rb);
    }
  }

  const unlockedGroups = new Map<string, string[]>();
  for (const id of unlockedIds) {
    const root = simUf.find(id);
    const list = unlockedGroups.get(root);
    if (list) list.push(id);
    else unlockedGroups.set(root, [id]);
  }

  interface PendingCluster {
    members: string[];
    maxInternalScore: number;
    minId: string;
  }
  const clusters: PendingCluster[] = [];
  const uniqueIds: string[] = [];

  for (const members of unlockedGroups.values()) {
    members.sort();
    if (members.length < 2) {
      uniqueIds.push(members[0]);
      continue;
    }
    const mSet = new Set(members);
    let maxInternal = 0;
    for (let i = 0; i < edges.length; i++) {
      const e = edges[i];
      if (mSet.has(e.a) && mSet.has(e.b) && e.score > maxInternal) {
        maxInternal = e.score;
      }
    }
    clusters.push({ members, maxInternalScore: maxInternal, minId: members[0] });
  }

  // Step 3: Deterministic palette assignment (sorted by highest internal score, then min repoId)
  clusters.sort(
    (a, b) => b.maxInternalScore - a.maxInternalScore || a.minId.localeCompare(b.minId)
  );

  for (let cIdx = 0; cIdx < clusters.length; cIdx++) {
    const cl = clusters[cIdx];
    const pal = SIMILARITY_CLUSTER_PALETTE[cIdx % SIMILARITY_CLUSTER_PALETTE.length];
    const mSet = new Set(cl.members);
    for (const id of cl.members) {
      let bestScore = 0;
      let bestPeer: string | null = null;
      let bestTerms: string[] = [];
      for (let i = 0; i < edges.length; i++) {
        const e = edges[i];
        const peer = e.a === id ? e.b : e.b === id ? e.a : null;
        if (!peer || !mSet.has(peer)) continue;
        if (bestPeer === null || e.score > bestScore) {
          bestScore = e.score;
          bestPeer = peer;
          bestTerms = e.sharedTerms;
        }
      }
      const fallback = topNeighbor.get(id);
      const finalScore = bestScore > 0 ? bestScore : fallback?.score ?? cl.maxInternalScore;
      const pct = Math.round(finalScore * 100);
      result.set(id, {
        clusterId: `sim-cluster-${cIdx + 1}`,
        kind: 'cluster',
        label: `Cluster ${cIdx + 1}`,
        shortTag: `${pct}% SIM`,
        topScore: finalScore,
        topPeerId: bestPeer ?? fallback?.peerId ?? null,
        sharedTerms: bestTerms.length > 0 ? bestTerms : fallback?.sharedTerms ?? [],
        hex: pal.hex,
        accent: pal.accent,
        lightInk: pal.lightInk,
        rgb: pal.rgb,
      });
    }
  }

  // Step 4: Unique / standalone repos recede into Quiet Neutral Slate
  for (let i = 0; i < uniqueIds.length; i++) {
    const id = uniqueIds[i];
    const nb = topNeighbor.get(id);
    result.set(id, {
      clusterId: `sim-unique-${id}`,
      kind: 'unique',
      label: 'Unique',
      shortTag: 'UNIQUE',
      topScore: nb?.score ?? 0,
      topPeerId: nb?.peerId ?? null,
      sharedTerms: nb?.sharedTerms ?? [],
      hex: UNIQUE_SLATE_COLOR.hex,
      accent: UNIQUE_SLATE_COLOR.accent,
      lightInk: UNIQUE_SLATE_COLOR.lightInk,
      rgb: UNIQUE_SLATE_COLOR.rgb,
    });
  }

  return result;
}

export interface ProjectedPoint {
  sx: number;
  sy: number;
  ndcZ: number;
  w: number;
  visible: boolean;
}

export interface ScreenRect {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

export interface UiObstacleRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface LabelSolverItem {
  id: string;
  anchorX: number;
  anchorY: number;
  w: number;
  h: number;
  priority: 1 | 2 | 3;
  depthZ: number;
  plinthRect?: ScreenRect | null;
}

export interface SolvedLabelBox {
  id: string;
  x: number;
  y: number;
  w: number;
  h: number;
  rect: ScreenRect;
  priority: 1 | 2 | 3;
  shiftedPx: number;
}

export interface NameplateLayoutResult {
  boxes: Map<string, SolvedLabelBox>;
  residualOverlapPairs: number;
}

export type PileKind = 'worktrees' | 'dirty' | 'unpushed' | 'milestones' | 'crew';

export interface HitTarget {
  kind: 'plot' | 'pile' | 'trace-arc';
  repoId: string;
  pileKind?: PileKind;
  traceHopIndex?: number;
  rect: ScreenRect;
  ndcZ: number;
  reticleL1: string;
  reticleL2: string;
}

export interface CameraTarget {
  tx: number;
  ty: number;
  tz: number;
  yaw: number;
  pitch: number;
  dist: number;
}

// Architectural 3/4 widescreen framing tuned for serene oceanic bathymetric relief across
// both docked 2-column stages (Fleet River + Right Radar open) and full-width collapsed views.
export const DEFAULT_CAMERA: CameraTarget = {
  tx: 0.14,
  ty: 0.08,
  tz: 0.2,
  yaw: 0.055,
  pitch: 0.59,
  dist: 10.25,
};

export const CAMERA_FOV_RAD = (37 * Math.PI) / 180;

const OCT_COS = new Float32Array(8);
const OCT_SIN = new Float32Array(8);
for (let i = 0; i < 8; i++) {
  const ang = (i / 8) * Math.PI * 2 + Math.PI / 8;
  OCT_COS[i] = Math.cos(ang);
  OCT_SIN[i] = Math.sin(ang);
}

export function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

export function stepLerp(curr: number, target: number, t: number): number {
  const diff = target - curr;
  if (Math.abs(diff) <= 1e-4) return target;
  const next = curr + diff * t;
  return Math.abs(target - next) <= 1e-4 ? target : next;
}

export function mat4Perspective(
  out: Float32Array,
  fovY: number,
  aspect: number,
  near: number,
  far: number
): Float32Array {
  const f = 1.0 / Math.tan(fovY * 0.5);
  const nf = 1.0 / (near - far);
  out.fill(0);
  out[0] = f / Math.max(aspect, 0.001);
  out[5] = f;
  out[10] = (far + near) * nf;
  out[11] = -1.0;
  out[14] = 2.0 * far * near * nf;
  return out;
}

export function mat4LookAt(
  out: Float32Array,
  eye: [number, number, number],
  target: [number, number, number],
  up: [number, number, number]
): Float32Array {
  let zx = eye[0] - target[0];
  let zy = eye[1] - target[1];
  let zz = eye[2] - target[2];
  let len = Math.hypot(zx, zy, zz) || 1.0;
  zx /= len;
  zy /= len;
  zz /= len;

  let xx = up[1] * zz - up[2] * zy;
  let xy = up[2] * zx - up[0] * zz;
  let xz = up[0] * zy - up[1] * zx;
  len = Math.hypot(xx, xy, xz) || 1.0;
  xx /= len;
  xy /= len;
  xz /= len;

  const yx = zy * xz - zz * xy;
  const yy = zz * xx - zx * xz;
  const yz = zx * xy - zy * xx;

  out[0] = xx;
  out[1] = yx;
  out[2] = zx;
  out[3] = 0;
  out[4] = xy;
  out[5] = yy;
  out[6] = zy;
  out[7] = 0;
  out[8] = xz;
  out[9] = yz;
  out[10] = zz;
  out[11] = 0;
  out[12] = -(xx * eye[0] + xy * eye[1] + xz * eye[2]);
  out[13] = -(yx * eye[0] + yy * eye[1] + yz * eye[2]);
  out[14] = -(zx * eye[0] + zy * eye[1] + zz * eye[2]);
  out[15] = 1;
  return out;
}

export function mat4Multiply(
  out: Float32Array,
  a: Float32Array,
  b: Float32Array
): Float32Array {
  for (let c = 0; c < 4; c++) {
    const b0 = b[c * 4 + 0];
    const b1 = b[c * 4 + 1];
    const b2 = b[c * 4 + 2];
    const b3 = b[c * 4 + 3];
    out[c * 4 + 0] = a[0] * b0 + a[4] * b1 + a[8] * b2 + a[12] * b3;
    out[c * 4 + 1] = a[1] * b0 + a[5] * b1 + a[9] * b2 + a[13] * b3;
    out[c * 4 + 2] = a[2] * b0 + a[6] * b1 + a[10] * b2 + a[14] * b3;
    out[c * 4 + 3] = a[3] * b0 + a[7] * b1 + a[11] * b2 + a[15] * b3;
  }
  return out;
}

export function projectToScreen(
  x: number,
  y: number,
  z: number,
  vp: Float32Array,
  cssW: number,
  cssH: number
): ProjectedPoint | null {
  const cx = vp[0] * x + vp[4] * y + vp[8] * z + vp[12];
  const cy = vp[1] * x + vp[5] * y + vp[9] * z + vp[13];
  const cz = vp[2] * x + vp[6] * y + vp[10] * z + vp[14];
  const cw = vp[3] * x + vp[7] * y + vp[11] * z + vp[15];
  if (cw <= 0.001) return null;
  const invW = 1.0 / cw;
  const ndcX = cx * invW;
  const ndcY = cy * invW;
  const ndcZ = cz * invW;
  return {
    sx: (ndcX * 0.5 + 0.5) * cssW,
    sy: (0.5 - ndcY * 0.5) * cssH,
    ndcZ,
    w: cw,
    visible:
      ndcX >= -1.2 && ndcX <= 1.2 && ndcY >= -1.2 && ndcY <= 1.2 && ndcZ >= -1.0 && ndcZ <= 1.05,
  };
}

export interface PeakSurfacePoint {
  x: number;
  z: number;
  peakH: number;
  sigma: number;
}

export function evalSurfaceHeight(x: number, z: number, peaks: PeakSurfacePoint[]): number {
  let h = 0.0;
  for (let i = 0; i < peaks.length; i++) {
    const p = peaks[i];
    const dx = x - p.x;
    const dz = z - p.z;
    const d2 = dx * dx + dz * dz;
    const s2 = p.sigma * p.sigma;
    if (d2 > s2 * 14.0) continue;
    h += p.peakH * Math.exp(-d2 / (2.0 * s2));
  }
  return h;
}

export function computeCameraEye(cam: CameraTarget): [number, number, number] {
  const cosP = Math.cos(cam.pitch);
  const sinP = Math.sin(cam.pitch);
  const sinY = Math.sin(cam.yaw);
  const cosY = Math.cos(cam.yaw);
  return [
    cam.tx + cam.dist * cosP * sinY,
    cam.ty + cam.dist * sinP,
    cam.tz + cam.dist * cosP * cosY,
  ];
}

export function mergeRect(a: ScreenRect | null, b: ScreenRect | null): ScreenRect | null {
  if (!a) return b ? { ...b } : null;
  if (!b) return { ...a };
  return {
    x0: Math.min(a.x0, b.x0),
    y0: Math.min(a.y0, b.y0),
    x1: Math.max(a.x1, b.x1),
    y1: Math.max(a.y1, b.y1),
  };
}

export function padRect(r: ScreenRect | null, pad: number): ScreenRect | null {
  if (!r) return null;
  return { x0: r.x0 - pad, y0: r.y0 - pad, x1: r.x1 + pad, y1: r.y1 + pad };
}

export function rectContains(r: ScreenRect, x: number, y: number): boolean {
  return x >= r.x0 && x <= r.x1 && y >= r.y0 && y <= r.y1;
}

export function rectsOverlap(a: ScreenRect, b: ScreenRect, pad = 0): boolean {
  return a.x0 < b.x1 + pad && a.x1 > b.x0 - pad && a.y0 < b.y1 + pad && a.y1 > b.y0 - pad;
}

export function rectOverlapArea(a: ScreenRect, b: ScreenRect, pad = 0): number {
  const ix = Math.max(0, Math.min(a.x1 + pad, b.x1) - Math.max(a.x0 - pad, b.x0));
  const iy = Math.max(0, Math.min(a.y1 + pad, b.y1) - Math.max(a.y0 - pad, b.y0));
  return ix * iy;
}

export function solveNameplateLayout(
  items: LabelSolverItem[],
  W: number,
  H: number,
  topSafe: number,
  bottomSafe: number,
  hardObstacles: ScreenRect[],
  effScale: number
): NameplateLayoutResult {
  const edgePad = 8;
  const labelPad = 3;
  const obsPad = 6;
  const eff = Math.max(0.85, effScale);
  const clampedBottom = Math.max(topSafe + 40, Math.min(bottomSafe, H - edgePad));

  // Placement priority: Critical (3) -> Elevated (2) -> Calm (1), front-to-back (depthZ desc)
  const ordered = [...items].sort(
    (a, b) => b.priority - a.priority || b.depthZ - a.depthZ || a.id.localeCompare(b.id)
  );

  interface WorkingBox {
    item: LabelSolverItem;
    x: number;
    y: number;
    w: number;
    h: number;
    rect: ScreenRect;
  }

  const placed: WorkingBox[] = [];
  const gapY = Math.round(5 * Math.max(1, eff * 0.85));
  const sideGap = Math.round(7 * Math.max(1, eff * 0.85));

  const clampBox = (x: number, y: number, w: number, h: number): { x: number; y: number } => {
    const maxX = Math.max(edgePad, W - edgePad - w);
    const maxY = Math.max(topSafe, clampedBottom - h);
    return {
      x: clamp(x, edgePad, maxX),
      y: clamp(y, topSafe, maxY),
    };
  };

  // Phase 1: 16-candidate close-in architectural shoulder + 2-ring greedy placement
  for (let i = 0; i < ordered.length; i++) {
    const it = ordered[i];
    const ax = it.anchorX;
    const ay = it.anchorY;
    const w = it.w;
    const h = it.h;
    const ring2Y = h + Math.round(7 * Math.max(1, eff * 0.85));
    const farX = Math.round(w * 0.52 + 12);
    const idealCx = ax;
    const idealCy = ay - h * 0.5 - gapY;

    const candidates: Array<[number, number]> = [
      [ax - w * 0.5, ay - h - gapY], // 1. tight center-above
      [ax - w * 0.78, ay - h - gapY], // 2. tight slight-left-above
      [ax - w * 0.22, ay - h - gapY], // 3. tight slight-right-above
      [ax - w - sideGap, ay - h * 0.78], // 4. tight left-shoulder
      [ax + sideGap, ay - h * 0.78], // 5. tight right-shoulder
      [ax - w * 0.5, ay - h - gapY - ring2Y], // 6. high-above
      [ax - w - sideGap, ay - h - gapY], // 7. left-above
      [ax + sideGap, ay - h - gapY], // 8. right-above
      [ax - w - sideGap, ay - h - gapY - ring2Y], // 9. high-left-above
      [ax + sideGap, ay - h - gapY - ring2Y], // 10. high-right-above
      [ax - w - farX, ay - h * 0.82], // 11. far-left-above
      [ax + farX, ay - h * 0.82], // 12. far-right-above
      [ax - w - sideGap, ay + Math.round(10 * eff)], // 13. low-left
      [ax + sideGap, ay + Math.round(10 * eff)], // 14. low-right
      [ax - w * 0.5, ay + Math.round(22 * eff)], // 15. center-below
      [ax - w * 0.5, ay - h - gapY - Math.round(ring2Y * 1.95)], // 16. high-center-above
    ];

    const maxX = Math.max(edgePad, W - edgePad - w);
    const maxY = Math.max(topSafe, clampedBottom - h);

    let bestX = clamp(candidates[0][0], edgePad, maxX);
    let bestY = clamp(candidates[0][1], topSafe, maxY);
    let bestCost = Infinity;

    for (let c = 0; c < candidates.length; c++) {
      const [rawX, rawY] = candidates[c];
      const outLeft = Math.max(0, edgePad - rawX);
      const outRight = Math.max(0, rawX - maxX);
      const outTop = Math.max(0, topSafe - rawY);
      const outBottom = Math.max(0, rawY - maxY);
      const edgeOut = outLeft + outRight + outTop + outBottom;

      const cx = clamp(rawX, edgePad, maxX);
      const cy = clamp(rawY, topSafe, maxY);
      const cand: ScreenRect = { x0: cx, y0: cy, x1: cx + w, y1: cy + h };

      let labelOverlap = 0;
      for (let j = 0; j < placed.length; j++) {
        labelOverlap += rectOverlapArea(cand, placed[j].rect, labelPad);
      }

      let obstacleOverlap = 0;
      for (let j = 0; j < hardObstacles.length; j++) {
        obstacleOverlap += rectOverlapArea(cand, hardObstacles[j], obsPad);
      }

      let ownPlinthOverlap = 0;
      let otherPlinthOverlap = 0;
      for (let j = 0; j < ordered.length; j++) {
        const pr = ordered[j].plinthRect;
        if (!pr) continue;
        if (j === i) {
          ownPlinthOverlap += rectOverlapArea(cand, pr, 2);
        } else {
          otherPlinthOverlap += rectOverlapArea(cand, pr, 0);
        }
      }

      const dist = Math.hypot(cx + w * 0.5 - idealCx, cy + h * 0.5 - idealCy);
      const cost =
        labelOverlap * 1200 +
        obstacleOverlap * 1800 +
        edgeOut * 1500 +
        ownPlinthOverlap * 280 +
        otherPlinthOverlap * 70 +
        dist * 0.5;

      if (cost < bestCost) {
        bestCost = cost;
        bestX = cx;
        bestY = cy;
      }
    }

    placed.push({
      item: it,
      x: bestX,
      y: bestY,
      w,
      h,
      rect: { x0: bestX, y0: bestY, x1: bestX + w, y1: bestY + h },
    });
  }

  const syncBox = (b: WorkingBox) => {
    const c = clampBox(b.x, b.y, b.w, b.h);
    b.x = c.x;
    b.y = c.y;
    b.rect = { x0: c.x, y0: c.y, x1: c.x + b.w, y1: c.y + b.h };
  };

  const pushClearOfObstacles = (b: WorkingBox) => {
    for (let k = 0; k < hardObstacles.length; k++) {
      const obs = hardObstacles[k];
      if (!rectsOverlap(b.rect, obs, obsPad)) continue;

      const moves: Array<{ x: number; y: number; cost: number }> = [];
      const candUpY = obs.y0 - obsPad - b.h;
      if (candUpY >= topSafe) {
        moves.push({ x: b.x, y: candUpY, cost: Math.abs(b.y - candUpY) });
      }
      const candLeftX = obs.x0 - obsPad - b.w;
      if (candLeftX >= edgePad) {
        moves.push({ x: candLeftX, y: b.y, cost: Math.abs(b.x - candLeftX) });
      }
      const candRightX = obs.x1 + obsPad;
      if (candRightX + b.w <= W - edgePad) {
        moves.push({ x: candRightX, y: b.y, cost: Math.abs(candRightX - b.x) });
      }
      const candDownY = obs.y1 + obsPad;
      if (candDownY + b.h <= clampedBottom) {
        moves.push({ x: b.x, y: candDownY, cost: Math.abs(candDownY - b.y) + 12 });
      }

      if (moves.length > 0) {
        moves.sort((a, m) => a.cost - m.cost);
        b.x = moves[0].x;
        b.y = moves[0].y;
        syncBox(b);
      }
    }
  };

  // Phase 2: Bounded pairwise separation relaxation (4 primary passes + up to 4 convergence passes)
  for (let pass = 0; pass < 8; pass++) {
    let anyOverlap = false;
    for (let i = 0; i < placed.length; i++) {
      for (let j = i + 1; j < placed.length; j++) {
        const a = placed[i];
        const b = placed[j];
        const ox = Math.min(a.rect.x1 + labelPad - b.rect.x0, b.rect.x1 + labelPad - a.rect.x0);
        const oy = Math.min(a.rect.y1 + labelPad - b.rect.y0, b.rect.y1 + labelPad - a.rect.y0);
        if (ox <= 0 || oy <= 0) continue;
        anyOverlap = true;

        const wA = a.item.priority === 3 ? 0.22 : a.item.priority === 2 ? 0.52 : 0.88;
        const wB = b.item.priority === 3 ? 0.22 : b.item.priority === 2 ? 0.52 : 0.88;
        const sumW = wA + wB;
        const fA = wA / sumW;
        const fB = wB / sumW;

        const acx = a.x + a.w * 0.5;
        const bcx = b.x + b.w * 0.5;
        const acy = a.y + a.h * 0.5;
        const bcy = b.y + b.h * 0.5;

        const canPushX =
          (acx <= bcx ? a.x > edgePad + 4 || b.x + b.w < W - edgePad - 4 : b.x > edgePad + 4 || a.x + a.w < W - edgePad - 4);
        const canPushY =
          (acy <= bcy ? a.y > topSafe + 4 || b.y + b.h < clampedBottom - 4 : b.y > topSafe + 4 || a.y + a.h < clampedBottom - 4);

        const pushHorizontal = (ox < oy * 1.1 && canPushX) || !canPushY;
        if (pushHorizontal) {
          const push = ox + 0.8;
          const dir = acx <= bcx ? -1 : 1;
          a.x += dir * push * fA;
          b.x -= dir * push * fB;
        } else {
          const push = oy + 0.8;
          const dir = acy <= bcy ? -1 : 1;
          a.y += dir * push * fA;
          b.y -= dir * push * fB;
        }
        syncBox(a);
        syncBox(b);
      }
    }
    for (let i = 0; i < placed.length; i++) {
      pushClearOfObstacles(placed[i]);
    }
    if (!anyOverlap && pass >= 3) break;
  }

  // Phase 3a: Deterministically relocate any label still overlapping a hard UI obstacle
  // (such as the top-left inline filter bar .stage-overlay-tl or sea-floor horizon markers)
  if (hardObstacles.length > 0) {
    for (let idx = 0; idx < placed.length; idx++) {
      const mover = placed[idx];
      const hitsObs = hardObstacles.some((o) => rectsOverlap(mover.rect, o, obsPad));
      if (!hitsObs) continue;

      const maxX = Math.max(edgePad, W - edgePad - mover.w);
      const maxY = Math.max(topSafe, clampedBottom - mover.h);
      const stepX = Math.max(18, Math.round(mover.w * 0.22));
      const stepY = Math.max(16, Math.round(mover.h * 0.85));
      let foundX = mover.x;
      let foundY = mover.y;
      let bestDist = Infinity;

      for (let ring = 1; ring <= 12; ring++) {
        for (let dy = -ring; dy <= ring; dy++) {
          for (let dx = -ring; dx <= ring; dx++) {
            if (Math.abs(dx) !== ring && Math.abs(dy) !== ring) continue;
            const cx = clamp(mover.item.anchorX - mover.w * 0.5 + dx * stepX, edgePad, maxX);
            const cy = clamp(mover.item.anchorY - mover.h - gapY + dy * stepY, topSafe, maxY);
            const cand: ScreenRect = { x0: cx, y0: cy, x1: cx + mover.w, y1: cy + mover.h };

            let blocked = false;
            for (let k = 0; k < hardObstacles.length; k++) {
              if (rectsOverlap(cand, hardObstacles[k], obsPad)) {
                blocked = true;
                break;
              }
            }
            if (blocked) continue;
            for (let k = 0; k < placed.length; k++) {
              if (k === idx) continue;
              if (rectsOverlap(cand, placed[k].rect, labelPad)) {
                blocked = true;
                break;
              }
            }
            if (blocked) continue;

            const d = Math.hypot(
              cx + mover.w * 0.5 - mover.item.anchorX,
              cy + mover.h * 0.5 - mover.item.anchorY
            );
            if (d < bestDist) {
              bestDist = d;
              foundX = cx;
              foundY = cy;
            }
          }
        }
        if (bestDist < Infinity) break;
      }

      if (bestDist < Infinity) {
        mover.x = foundX;
        mover.y = foundY;
        syncBox(mover);
      }
    }
  }

  // Phase 3b: Deterministic zero-collision fallback slot search for any cramped-viewport residual pair
  for (let sweep = 0; sweep < 3; sweep++) {
    let fixedAny = false;
    for (let i = 0; i < placed.length; i++) {
      for (let j = i + 1; j < placed.length; j++) {
        const a = placed[i];
        const b = placed[j];
        if (!rectsOverlap(a.rect, b.rect, 0.5)) continue;
        // Relocate the lower-priority (later) box into the nearest clean open slot
        const moverIdx = a.item.priority < b.item.priority ? i : j;
        const mover = placed[moverIdx];
        const maxX = Math.max(edgePad, W - edgePad - mover.w);
        const maxY = Math.max(topSafe, clampedBottom - mover.h);
        const stepX = Math.max(18, Math.round(mover.w * 0.25));
        const stepY = Math.max(16, Math.round(mover.h * 0.85));

        let foundX = mover.x;
        let foundY = mover.y;
        let bestDist = Infinity;

        for (let ring = 1; ring <= 10; ring++) {
          for (let dy = -ring; dy <= ring; dy++) {
            for (let dx = -ring; dx <= ring; dx++) {
              if (Math.abs(dx) !== ring && Math.abs(dy) !== ring) continue;
              const cx = clamp(mover.item.anchorX - mover.w * 0.5 + dx * stepX, edgePad, maxX);
              const cy = clamp(mover.item.anchorY - mover.h - gapY + dy * stepY, topSafe, maxY);
              const cand: ScreenRect = { x0: cx, y0: cy, x1: cx + mover.w, y1: cy + mover.h };

              let blocked = false;
              for (let k = 0; k < placed.length; k++) {
                if (k === moverIdx) continue;
                if (rectsOverlap(cand, placed[k].rect, labelPad)) {
                  blocked = true;
                  break;
                }
              }
              if (blocked) continue;
              for (let k = 0; k < hardObstacles.length; k++) {
                if (rectsOverlap(cand, hardObstacles[k], obsPad)) {
                  blocked = true;
                  break;
                }
              }
              if (blocked) continue;

              const d = Math.hypot(cx + mover.w * 0.5 - mover.item.anchorX, cy + mover.h * 0.5 - mover.item.anchorY);
              if (d < bestDist) {
                bestDist = d;
                foundX = cx;
                foundY = cy;
              }
            }
          }
          if (bestDist < Infinity) break;
        }

        if (bestDist < Infinity) {
          mover.x = foundX;
          mover.y = foundY;
          syncBox(mover);
          fixedAny = true;
        }
      }
    }
    if (!fixedAny) break;
  }

  let residualOverlapPairs = 0;
  for (let i = 0; i < placed.length; i++) {
    for (let j = i + 1; j < placed.length; j++) {
      if (rectOverlapArea(placed[i].rect, placed[j].rect, 0) > 0) {
        residualOverlapPairs += 1;
      }
    }
  }

  const boxes = new Map<string, SolvedLabelBox>();
  for (let i = 0; i < placed.length; i++) {
    const b = placed[i];
    const idealX = b.item.anchorX - b.w * 0.5;
    const idealY = b.item.anchorY - b.h - gapY;
    const shiftedPx = Math.hypot(b.x - idealX, b.y - idealY);
    boxes.set(b.item.id, {
      id: b.item.id,
      x: Math.round(b.x),
      y: Math.round(b.y),
      w: b.w,
      h: b.h,
      rect: {
        x0: Math.round(b.x),
        y0: Math.round(b.y),
        x1: Math.round(b.x) + b.w,
        y1: Math.round(b.y) + b.h,
      },
      priority: b.item.priority,
      shiftedPx,
    });
  }

  return { boxes, residualOverlapPairs };
}

export interface BoxColors {
  top: string;
  sideA: string;
  sideB: string;
  stroke?: string;
  strokeTop?: string;
  lineWidth?: number;
  lineWidthTop?: number;
}

export interface ProjectedPrimitiveResult {
  topCenter: { sx: number; sy: number };
  rect: ScreenRect;
  ndcZ: number;
}

export function drawProjectedBox3D(
  ctx: CanvasRenderingContext2D,
  cx: number,
  baseY: number,
  cz: number,
  wx: number,
  wy: number,
  wz: number,
  camEye: [number, number, number],
  vp: Float32Array,
  W: number,
  H: number,
  colors: BoxColors
): ProjectedPrimitiveResult | null {
  const hx = wx * 0.5;
  const hz = wz * 0.5;
  const y0 = baseY;
  const y1 = baseY + wy;

  const b00 = projectToScreen(cx - hx, y0, cz - hz, vp, W, H);
  const b10 = projectToScreen(cx + hx, y0, cz - hz, vp, W, H);
  const b11 = projectToScreen(cx + hx, y0, cz + hz, vp, W, H);
  const b01 = projectToScreen(cx - hx, y0, cz + hz, vp, W, H);
  const t00 = projectToScreen(cx - hx, y1, cz - hz, vp, W, H);
  const t10 = projectToScreen(cx + hx, y1, cz - hz, vp, W, H);
  const t11 = projectToScreen(cx + hx, y1, cz + hz, vp, W, H);
  const t01 = projectToScreen(cx - hx, y1, cz + hz, vp, W, H);
  if (!b00 || !b10 || !b11 || !b01 || !t00 || !t10 || !t11 || !t01) return null;

  const drawFace = (
    p0: ProjectedPoint,
    p1: ProjectedPoint,
    p2: ProjectedPoint,
    p3: ProjectedPoint,
    fill: string,
    stroke?: string,
    strokeWidth?: number
  ) => {
    ctx.beginPath();
    ctx.moveTo(p0.sx, p0.sy);
    ctx.lineTo(p1.sx, p1.sy);
    ctx.lineTo(p2.sx, p2.sy);
    ctx.lineTo(p3.sx, p3.sy);
    ctx.closePath();
    ctx.fillStyle = fill;
    ctx.fill();
    if (stroke) {
      ctx.strokeStyle = stroke;
      ctx.lineWidth = strokeWidth ?? colors.lineWidth ?? 0.75;
      ctx.stroke();
    }
  };

  if (camEye[0] >= cx) {
    drawFace(b10, b11, t11, t10, colors.sideA, colors.stroke, colors.lineWidth ?? 0.75);
  } else {
    drawFace(b00, b01, t01, t00, colors.sideA, colors.stroke, colors.lineWidth ?? 0.75);
  }
  if (camEye[2] >= cz) {
    drawFace(b01, b11, t11, t01, colors.sideB, colors.stroke, colors.lineWidth ?? 0.75);
  } else {
    drawFace(b00, b10, t10, t00, colors.sideB, colors.stroke, colors.lineWidth ?? 0.75);
  }
  drawFace(
    t00,
    t10,
    t11,
    t01,
    colors.top,
    colors.strokeTop ?? colors.stroke,
    colors.lineWidthTop ?? colors.lineWidth ?? 0.85
  );

  const pts = [b00, b10, b11, b01, t00, t10, t11, t01];
  let x0 = Infinity;
  let y0s = Infinity;
  let x1 = -Infinity;
  let y1s = -Infinity;
  let zSum = 0;
  for (let i = 0; i < 8; i++) {
    const pt = pts[i];
    if (pt.sx < x0) x0 = pt.sx;
    if (pt.sy < y0s) y0s = pt.sy;
    if (pt.sx > x1) x1 = pt.sx;
    if (pt.sy > y1s) y1s = pt.sy;
    zSum += pt.ndcZ;
  }

  return {
    topCenter: {
      sx: (t00.sx + t10.sx + t11.sx + t01.sx) * 0.25,
      sy: (t00.sy + t10.sy + t11.sy + t01.sy) * 0.25,
    },
    rect: { x0, y0: y0s, x1, y1: y1s },
    ndcZ: zSum / 8,
  };
}

export function drawProjectedDisc3D(
  ctx: CanvasRenderingContext2D,
  cx: number,
  baseY: number,
  cz: number,
  rx: number,
  hy: number,
  rz: number,
  camEye: [number, number, number],
  vp: Float32Array,
  W: number,
  H: number,
  colors: BoxColors
): ProjectedPrimitiveResult | null {
  const y0 = baseY;
  const y1 = baseY + hy;
  const bPts: ProjectedPoint[] = new Array(8);
  const tPts: ProjectedPoint[] = new Array(8);
  let x0 = Infinity;
  let y0s = Infinity;
  let x1 = -Infinity;
  let y1s = -Infinity;
  let zSum = 0;

  for (let i = 0; i < 8; i++) {
    const px = cx + OCT_COS[i] * rx;
    const pz = cz + OCT_SIN[i] * rz;
    const bp = projectToScreen(px, y0, pz, vp, W, H);
    const tp = projectToScreen(px, y1, pz, vp, W, H);
    if (!bp || !tp) return null;
    bPts[i] = bp;
    tPts[i] = tp;
    x0 = Math.min(x0, bp.sx, tp.sx);
    y0s = Math.min(y0s, bp.sy, tp.sy);
    x1 = Math.max(x1, bp.sx, tp.sx);
    y1s = Math.max(y1s, bp.sy, tp.sy);
    zSum += bp.ndcZ + tp.ndcZ;
  }

  const vx = camEye[0] - cx;
  const vz = camEye[2] - cz;
  for (let i = 0; i < 8; i++) {
    const j = (i + 1) % 8;
    const nx = (OCT_COS[i] + OCT_COS[j]) * 0.5;
    const nz = (OCT_SIN[i] + OCT_SIN[j]) * 0.5;
    if (nx * vx + nz * vz < -0.08) continue;
    ctx.beginPath();
    ctx.moveTo(bPts[i].sx, bPts[i].sy);
    ctx.lineTo(bPts[j].sx, bPts[j].sy);
    ctx.lineTo(tPts[j].sx, tPts[j].sy);
    ctx.lineTo(tPts[i].sx, tPts[i].sy);
    ctx.closePath();
    ctx.fillStyle = nx - nz > 0 ? colors.sideA : colors.sideB;
    ctx.fill();
    if (colors.stroke) {
      ctx.strokeStyle = colors.stroke;
      ctx.lineWidth = colors.lineWidth ?? 0.7;
      ctx.stroke();
    }
  }

  ctx.beginPath();
  ctx.moveTo(tPts[0].sx, tPts[0].sy);
  for (let i = 1; i < 8; i++) {
    ctx.lineTo(tPts[i].sx, tPts[i].sy);
  }
  ctx.closePath();
  ctx.fillStyle = colors.top;
  ctx.fill();
  if (colors.strokeTop || colors.stroke) {
    ctx.strokeStyle = colors.strokeTop ?? colors.stroke ?? '';
    ctx.lineWidth = colors.lineWidthTop ?? colors.lineWidth ?? 0.8;
    ctx.stroke();
  }

  let topSx = 0;
  let topSy = 0;
  for (let i = 0; i < 8; i++) {
    topSx += tPts[i].sx;
    topSy += tPts[i].sy;
  }
  return {
    topCenter: { sx: topSx / 8, sy: topSy / 8 },
    rect: { x0, y0: y0s, x1, y1: y1s },
    ndcZ: zSum / 16,
  };
}

export function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
): void {
  const rr = Math.min(r, w * 0.5, h * 0.5);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.lineTo(x + w - rr, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + rr);
  ctx.lineTo(x + w, y + h - rr);
  ctx.quadraticCurveTo(x + w, y + h, x + w - rr, y + h);
  ctx.lineTo(x + rr, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - rr);
  ctx.lineTo(x, y + rr);
  ctx.quadraticCurveTo(x, y, x + rr, y);
  ctx.closePath();
}

export function hitTestTargets(targets: HitTarget[], x: number, y: number): HitTarget | null {
  // Prefer clicking individual 3D physical piles before plot bounding boxes, closest depth first
  let bestPile: HitTarget | null = null;
  let bestPlot: HitTarget | null = null;

  for (let i = 0; i < targets.length; i++) {
    const t = targets[i];
    if (!rectContains(t.rect, x, y)) continue;
    if (t.kind === 'pile') {
      if (!bestPile || t.ndcZ < bestPile.ndcZ) bestPile = t;
    } else {
      if (!bestPlot || t.ndcZ < bestPlot.ndcZ) bestPlot = t;
    }
  }
  return bestPile ?? bestPlot;
}
