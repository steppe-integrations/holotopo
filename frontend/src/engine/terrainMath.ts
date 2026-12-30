// Pure 4x4 matrix math, perspective projection, smooth damped camera rig,
// 4-zone factory spatial classifier, 3D projected plinth & physical pile primitives,
// and screen-space hit-testing.

import type { FactoryZoneId, RepoTelemetry } from '../types';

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

// Widescreen IMAX framing tuned so all 16 4-zone plinths (x in [-4.25, +4.25], z in [-2.15, +2.30])
// and their projected nameplates fit symmetrically inside 1440x900 and 1280x720 with minimal top sky
// deadspace and generous clearance above the sea-floor markers & bottom Command Dock.
export const DEFAULT_CAMERA: CameraTarget = {
  tx: 0.12,
  ty: -0.14,
  tz: 0.3,
  yaw: 0.0,
  pitch: 0.63,
  dist: 10.75,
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

export interface BoxColors {
  top: string;
  sideA: string;
  sideB: string;
  stroke?: string;
  strokeTop?: string;
  lineWidth?: number;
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
    stroke?: string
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
      ctx.lineWidth = colors.lineWidth ?? 0.85;
      ctx.stroke();
    }
  };

  if (camEye[0] >= cx) {
    drawFace(b10, b11, t11, t10, colors.sideA, colors.stroke);
  } else {
    drawFace(b00, b01, t01, t00, colors.sideA, colors.stroke);
  }
  if (camEye[2] >= cz) {
    drawFace(b01, b11, t11, t01, colors.sideB, colors.stroke);
  } else {
    drawFace(b00, b10, t10, t00, colors.sideB, colors.stroke);
  }
  drawFace(t00, t10, t11, t01, colors.top, colors.strokeTop ?? colors.stroke);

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
    ctx.lineWidth = colors.lineWidth ?? 0.75;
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
