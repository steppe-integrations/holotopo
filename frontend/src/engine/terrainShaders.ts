// HoloTopo — Zero-Dependency WebGL2 (#version 300 es) Shaders for 3D Holographic Topography
// Architectural diorama with anti-aliased fwidth() contour isolines, sea-floor coordinate grid,
// West (Governed Core) | East (Exploratory R&D) meridian glass wall, 4 scientific drapes,
// 3D curved arc ribbons (5 Links), and luminous chronological trace packets (6 Trace).
// Sacred Red (#e5484d) is gated strictly to real guardrail breaches, active faults, or OTel errors.

export const MAX_PEAKS = 36;
export const GRID_X = 84;
export const GRID_Z = 60;
export const WORLD_HALF_X = 6.4;
export const WORLD_HALF_Z = 4.4;

export interface ClusterPaletteEntry {
  label: string;
  short: string;
  hex: string;
  accent: string;
  rgb: [number, number, number];
}

export const RESOURCE_CLUSTERS: Record<string, ClusterPaletteEntry> = {
  buildup_hotspot: {
    label: 'Buildup Hotspot',
    short: 'BUILDUP',
    hex: '#d4943a',
    accent: '#e4b165',
    rgb: [0.83, 0.58, 0.23],
  },
  control_plane: {
    label: 'Control Plane',
    short: 'CONTROL',
    hex: '#4f7cc4',
    accent: '#7a9fd8',
    rgb: [0.31, 0.49, 0.77],
  },
  governed_app: {
    label: 'Governed App',
    short: 'GOV APP',
    hex: '#4ea8a1',
    accent: '#78c2bc',
    rgb: [0.31, 0.66, 0.63],
  },
  orchestration: {
    label: 'Orchestration',
    short: 'ORCH',
    hex: '#38a3c7',
    accent: '#67bdd9',
    rgb: [0.22, 0.64, 0.78],
  },
  tooling_harness: {
    label: 'Tooling Harness',
    short: 'HARNESS',
    hex: '#34a87e',
    accent: '#5dc49c',
    rgb: [0.2, 0.66, 0.49],
  },
  rnd_frontier: {
    label: 'R&D Frontier',
    short: 'R&D',
    hex: '#8168b8',
    accent: '#a490cf',
    rgb: [0.51, 0.41, 0.72],
  },
};

export function getClusterPalette(clusterKey?: string | null, isOntology = true): ClusterPaletteEntry {
  const key = String(clusterKey || '').toLowerCase();
  if (key in RESOURCE_CLUSTERS) {
    return RESOURCE_CLUSTERS[key];
  }
  return isOntology ? RESOURCE_CLUSTERS.control_plane : RESOURCE_CLUSTERS.rnd_frontier;
}

export const TERRAIN_VS = `#version 300 es
precision highp float;

const int MAX_PEAKS = 36;

in vec2 aGridXZ;

uniform mat4 uViewProj;
uniform int uPeakCount;
uniform vec4 uPeakPosElev[MAX_PEAKS]; // (x, z, peakH, sigma)
uniform vec4 uPeakData[MAX_PEAKS];    // (drift01, entropy01, ontology01, practice01)
uniform vec4 uPeakVis[MAX_PEAKS];     // (filterAlpha, selected01, sacredBreach01, activeEnergy)
uniform vec4 uPeakCluster[MAX_PEAKS]; // (r, g, b, buildup01)

out vec3 vWorldPos;
out vec3 vNormal;
out float vHeight;
out float vDrift;
out float vEntropy;
out float vOntology;
out float vPractice;
out float vFilterVis;
out float vSelected;
out float vSacred;
out vec3 vClusterCol;
out float vPeakCover;

void main() {
  vec2 xz = aGridXZ;
  float h = 0.0;
  float dHdx = 0.0;
  float dHdz = 0.0;

  float sumW = 0.0001;
  float wDrift = 0.0;
  float wEntropy = 0.0;
  float wOntology = 0.0;
  float wPractice = 0.0;
  float wFilter = 0.0;
  vec3 wCluster = vec3(0.0);
  float maxSelected = 0.0;
  float maxSacred = 0.0;
  float peakCover = 0.0;

  for (int i = 0; i < MAX_PEAKS; i++) {
    if (i >= uPeakCount) break;
    vec4 p = uPeakPosElev[i];
    vec2 delta = xz - p.xy;
    float d2 = dot(delta, delta);
    float s2 = p.w * p.w;
    if (d2 > s2 * 14.0) continue;

    vec4 d = uPeakData[i];
    vec4 v = uPeakVis[i];
    vec4 c = uPeakCluster[i];

    float g = exp(-d2 / (2.0 * s2));
    float contrib = p.z * g;
    h += contrib;
    dHdx += contrib * (-delta.x / s2);
    dHdz += contrib * (-delta.y / s2);

    float g05 = sqrt(g);
    float g025 = sqrt(g05);
    float g0125 = sqrt(g025);
    float g01875 = g0125 * sqrt(g0125);
    float gw = g05 * g01875;
    float weight = gw * (0.24 + p.z * 0.95);

    sumW += weight;
    wDrift += weight * d.x;
    wEntropy += weight * d.y;
    wOntology += weight * d.z;
    wPractice += weight * d.w;
    wFilter += weight * v.x;
    wCluster += weight * c.rgb;

    float localSpot = g * g01875;
    maxSelected = max(maxSelected, v.y * localSpot);
    maxSacred = max(maxSacred, v.z * localSpot);
    peakCover = max(peakCover, g);
  }

  vec3 nrm = normalize(vec3(-dHdx, 1.0, -dHdz));
  vec3 worldPos = vec3(xz.x, h, xz.y);

  // Smooth territory transition across X = 0 meridian while honoring actual node governance under peaks
  float sideOntology = 1.0 - smoothstep(-0.32, 0.32, xz.x);
  float nodeOntology = wOntology / sumW;

  vWorldPos = worldPos;
  vNormal = nrm;
  vHeight = h;
  vDrift = (wDrift / sumW) * smoothstep(0.02, 0.28, peakCover);
  vEntropy = (wEntropy / sumW) * smoothstep(0.02, 0.28, peakCover);
  vOntology = mix(sideOntology, nodeOntology, smoothstep(0.05, 0.42, peakCover));
  vPractice = (wPractice / sumW) * smoothstep(0.04, 0.35, peakCover);
  vFilterVis = mix(0.75, wFilter / sumW, smoothstep(0.04, 0.32, peakCover));
  vSelected = maxSelected;
  vSacred = maxSacred;
  vClusterCol = wCluster / sumW;
  vPeakCover = smoothstep(0.02, 0.34, peakCover);

  gl_Position = uViewProj * vec4(worldPos, 1.0);
}
`;

export const TERRAIN_FS = `#version 300 es
precision highp float;

in vec3 vWorldPos;
in vec3 vNormal;
in float vHeight;
in float vDrift;
in float vEntropy;
in float vOntology;
in float vPractice;
in float vFilterVis;
in float vSelected;
in float vSacred;
in vec3 vClusterCol;
in float vPeakCover;

uniform vec3 uCameraPos;
uniform float uTime;
uniform int uDrapeMode; // 0=weariness/health, 1=build-up, 2=ontology/R&D, 3=similarity
uniform float uDim3am;
uniform float uLightTheme;

out vec4 fragColor;

vec3 paletteWeariness(float hNorm, float drift, float onto, float sacred) {
  vec3 sea = vec3(0.027, 0.063, 0.106);       // abyssal slate
  vec3 ocean = vec3(0.059, 0.231, 0.329);     // steel-blue
  vec3 slateCyan = vec3(0.169, 0.478, 0.580); // slate-cyan
  vec3 ochre = vec3(0.761, 0.553, 0.239);     // warm drafting ochre (0.50..0.88)
  vec3 sacredRed = vec3(0.898, 0.282, 0.302); // #e5484d STRICTLY on breach/fault/error

  vec3 base = mix(sea, ocean, smoothstep(0.02, 0.38, hNorm));
  base = mix(base, slateCyan, smoothstep(0.28, 0.78, hNorm) * (1.0 - drift * 0.55));
  base = mix(base, vec3(0.15, 0.14, 0.26), (1.0 - onto) * smoothstep(0.03, 0.34, hNorm) * (1.0 - drift * 0.6) * 0.38);
  base = mix(base, ochre, smoothstep(0.48, 0.86, drift) * smoothstep(0.06, 0.42, hNorm));
  float sacredGate = max(smoothstep(0.90, 0.98, drift), smoothstep(0.55, 0.80, sacred));
  base = mix(base, sacredRed, sacredGate * smoothstep(0.06, 0.36, hNorm));
  return base;
}

vec3 paletteBuildUp(float hNorm, float ent) {
  vec3 basalt = vec3(0.035, 0.055, 0.075);
  vec3 sageSlate = vec3(0.115, 0.225, 0.215);
  vec3 brass = vec3(0.788, 0.541, 0.180);
  vec3 alabaster = vec3(0.929, 0.820, 0.541);

  vec3 base = mix(basalt, sageSlate, smoothstep(0.02, 0.48, hNorm));
  float eSignal = clamp(ent * 0.88 + hNorm * ent * 0.38, 0.0, 1.0);
  base = mix(base, brass, smoothstep(0.15, 0.62, eSignal));
  base = mix(base, alabaster, smoothstep(0.65, 0.98, eSignal) * smoothstep(0.26, 0.84, hNorm));
  return base;
}

vec3 paletteOntology(float hNorm, float onto, float practice) {
  // West: Governed Core cool glacial cyan-teal
  vec3 westSea = vec3(0.028, 0.068, 0.102);
  vec3 westMid = vec3(0.165, 0.485, 0.610);
  vec3 westHi = vec3(0.245, 0.655, 0.560);
  vec3 westCol = mix(westSea, westMid, smoothstep(0.03, 0.48, hNorm));
  westCol = mix(westCol, westHi, smoothstep(0.25, 0.82, hNorm * 0.66 + practice * 0.50));
  westCol += vec3(0.05, 0.19, 0.19) * practice * smoothstep(0.08, 0.55, hNorm);

  // East: Exploratory R&D calm desaturated indigo-lavender
  vec3 eastSea = vec3(0.045, 0.044, 0.095);
  vec3 eastMid = vec3(0.350, 0.305, 0.565);
  vec3 eastHi = vec3(0.545, 0.480, 0.745);
  vec3 eastCol = mix(eastSea, eastMid, smoothstep(0.03, 0.50, hNorm));
  eastCol = mix(eastCol, eastHi, smoothstep(0.36, 0.88, hNorm));

  return mix(eastCol, westCol, onto);
}

vec3 paletteSimilarity(float hNorm, vec3 clusterCol, float cover) {
  vec3 sea = vec3(0.020, 0.039, 0.068);
  vec3 wash = mix(sea, clusterCol * 0.45, cover * 0.88);
  vec3 mid = mix(wash, clusterCol * 0.85, smoothstep(0.04, 0.48, hNorm));
  vec3 hi = mix(mid, min(clusterCol * 1.15 + vec3(0.08), vec3(0.96)), smoothstep(0.48, 0.92, hNorm));
  return hi;
}

void main() {
  float hNorm = clamp(vHeight / 2.15, 0.0, 1.0);
  vec3 N = normalize(vNormal);
  vec3 V = normalize(uCameraPos - vWorldPos);
  vec3 L = normalize(vec3(-0.35, 0.86, 0.42));

  vec3 surfaceCol;
  if (uDrapeMode == 0) {
    surfaceCol = paletteWeariness(hNorm, vDrift, vOntology, vSacred);
  } else if (uDrapeMode == 1) {
    surfaceCol = paletteBuildUp(hNorm, vEntropy);
  } else if (uDrapeMode == 2) {
    surfaceCol = paletteOntology(hNorm, vOntology, vPractice);
  } else {
    surfaceCol = paletteSimilarity(hNorm, vClusterCol, vPeakCover);
  }

  float diff = clamp(dot(N, L) * 0.55 + 0.45, 0.24, 1.0);
  float fresnel = pow(1.0 - clamp(dot(N, V), 0.0, 1.0), 2.5);
  vec3 col = surfaceCol * diff;

  // Anti-aliased fwidth() minor & major topographic contour isolines
  float contourFreq = 11.0;
  float hScaled = vHeight * contourFreq;
  float hFrac = abs(fract(hScaled - 0.5) - 0.5);
  float hDeriv = max(fwidth(hScaled), 0.0006);
  float minorContour = 1.0 - smoothstep(0.0, hDeriv * 1.45, hFrac);

  float hMajScaled = vHeight * (contourFreq * 0.25);
  float hMajFrac = abs(fract(hMajScaled - 0.5) - 0.5);
  float hMajDeriv = max(fwidth(hMajScaled), 0.0006);
  float majorContour = 1.0 - smoothstep(0.0, hMajDeriv * 1.85, hMajFrac);

  float hillMask = smoothstep(0.035, 0.14, vHeight);
  float contourMask = clamp(minorContour * 0.52 + majorContour * 0.92, 0.0, 1.0) * hillMask;

  vec3 contourTint;
  if (uDrapeMode == 0) {
    contourTint = mix(vec3(0.32, 0.78, 0.90), vec3(0.88, 0.72, 0.42), smoothstep(0.48, 0.86, vDrift));
    contourTint = mix(contourTint, vec3(0.898, 0.282, 0.302), smoothstep(0.55, 0.80, vSacred));
  } else if (uDrapeMode == 1) {
    contourTint = mix(vec3(0.32, 0.62, 0.58), vec3(0.92, 0.78, 0.46), smoothstep(0.20, 0.72, vEntropy));
  } else if (uDrapeMode == 2) {
    contourTint = mix(vec3(0.62, 0.54, 0.82), vec3(0.34, 0.76, 0.84), vOntology);
  } else {
    contourTint = mix(vec3(0.28, 0.52, 0.74), min(vClusterCol * 1.15 + vec3(0.08), vec3(0.96)), vPeakCover);
  }

  float contourPower = (uDrapeMode == 3) ? 0.68 : 0.76;
  col += contourTint * contourMask * contourPower * (0.45 + 0.55 * vFilterVis);
  col += contourTint * fresnel * (0.22 + 0.24 * hNorm) * 0.66;

  // Anti-aliased coordinate sea-floor grid
  vec2 gridUV = vWorldPos.xz * 1.5;
  vec2 gFrac = abs(fract(gridUV - 0.5) - 0.5);
  vec2 gDeriv = max(fwidth(gridUV), vec2(0.0006));
  vec2 gLine = 1.0 - smoothstep(vec2(0.0), gDeriv * 1.35, gFrac);
  float fineGrid = max(gLine.x, gLine.y);

  vec2 majUV = vWorldPos.xz * 0.5;
  vec2 mFrac = abs(fract(majUV - 0.5) - 0.5);
  vec2 mDeriv = max(fwidth(majUV), vec2(0.0006));
  vec2 mLine = 1.0 - smoothstep(vec2(0.0), mDeriv * 1.6, mFrac);
  float majorGrid = max(mLine.x, mLine.y);

  float floorFade = mix(1.0, 0.18, smoothstep(0.12, 0.95, vHeight));
  vec3 gridCol = mix(vec3(0.24, 0.21, 0.39), vec3(0.11, 0.34, 0.46), vOntology);
  col += gridCol * (fineGrid * 0.20 + majorGrid * 0.32) * floorFade;

  // Calm floor meridian boundary at X = 0.0 (West Governed Core | East Exploratory R&D)
  float xDeriv = max(fwidth(vWorldPos.x), 0.002);
  float meridianCore = 1.0 - smoothstep(0.0, xDeriv * 2.1, abs(vWorldPos.x));
  float meridianGlow = exp(-abs(vWorldPos.x) * 7.5);
  vec3 meridianCol = mix(vec3(0.51, 0.44, 0.72), vec3(0.22, 0.64, 0.78), step(vWorldPos.x, 0.0));
  col += meridianCol * (meridianCore * 0.76 + meridianGlow * 0.12);

  // Selected peak steady cyan highlight
  if (vSelected > 0.01) {
    col += vec3(0.24, 0.82, 0.94) * vSelected * (0.28 + contourMask * 0.50);
  }

  // Localized Sacred Red signal strictly on critical breaches / active faults / OTel errors
  if (vSacred > 0.01) {
    float calmBreath = 0.82 + 0.18 * sin(uTime * 1.6);
    col += vec3(0.898, 0.282, 0.302) * vSacred * 0.32 * calmBreath;
  }

  col *= mix(0.28, 1.0, clamp(vFilterVis, 0.0, 1.0));
  col *= mix(1.0, 0.76, uDim3am);

  // Seamless elliptical horizon depth fog into obsidian space (#05080f)
  vec2 normEdge = vWorldPos.xz / vec2(6.35, 4.35);
  float edgeDist = length(normEdge);
  float horizonFog = smoothstep(0.76, 1.04, edgeDist);
  vec3 fogBg = mix(vec3(0.0196, 0.0314, 0.0588), vec3(0.095, 0.125, 0.175), uLightTheme * 0.55);
  col = mix(col, fogBg, horizonFog);

  fragColor = vec4(col, 1.0);
}
`;

export const MERIDIAN_VS = `#version 300 es
precision highp float;

in vec3 aPos;
in vec2 aUv;

uniform mat4 uViewProj;

out vec2 vUv;

void main() {
  vUv = aUv;
  gl_Position = uViewProj * vec4(aPos, 1.0);
}
`;

export const MERIDIAN_FS = `#version 300 es
precision highp float;

in vec2 vUv;

uniform float uDim3am;

out vec4 fragColor;

void main() {
  float edgeZ = smoothstep(0.0, 0.12, vUv.x) * (1.0 - smoothstep(0.88, 1.0, vUv.x));
  float vertFade = pow(1.0 - vUv.y, 1.85);
  float alpha = edgeZ * vertFade * mix(0.14, 0.08, uDim3am);
  vec3 col = mix(vec3(0.22, 0.64, 0.78), vec3(0.51, 0.44, 0.72), 0.5 + 0.20 * sin(vUv.x * 6.2831));
  fragColor = vec4(col, alpha);
}
`;

export const ARC_VS = `#version 300 es
precision highp float;

in vec3 aPos;
in float aEdgeT;
in float aSide;
in vec4 aColor;

uniform mat4 uViewProj;

out float vEdgeT;
out float vSide;
out vec4 vColor;

void main() {
  vEdgeT = aEdgeT;
  vSide = aSide;
  vColor = aColor;
  gl_Position = uViewProj * vec4(aPos, 1.0);
}
`;

export const ARC_FS = `#version 300 es
precision highp float;

in float vEdgeT;
in float vSide;
in vec4 vColor;

uniform float uDim3am;

out vec4 fragColor;

void main() {
  float core = exp(-abs(vSide) * 2.9);
  float endFade = smoothstep(0.0, 0.08, vEdgeT) * (1.0 - smoothstep(0.92, 1.0, vEdgeT));
  float alpha = core * endFade * vColor.a * 0.68 * mix(1.0, 0.72, uDim3am);
  if (alpha < 0.008) discard;
  fragColor = vec4(vColor.rgb * alpha, alpha);
}
`;

export const PACKET_VS = `#version 300 es
precision highp float;

in vec3 aPos;
in vec4 aColor;
in float aSize;

uniform mat4 uViewProj;
uniform float uDpr;

out vec4 vColor;

void main() {
  vColor = aColor;
  vec4 clip = uViewProj * vec4(aPos, 1.0);
  gl_Position = clip;
  float persp = clamp(9.5 / max(clip.w, 1.0), 0.5, 2.0);
  gl_PointSize = clamp(aSize * uDpr * persp, 4.0, 34.0);
}
`;

export const PACKET_FS = `#version 300 es
precision highp float;

in vec4 vColor;
out vec4 fragColor;

void main() {
  vec2 d = gl_PointCoord - vec2(0.5);
  float r = length(d) * 2.0;
  if (r > 1.0) discard;
  float glow = pow(1.0 - r, 2.1);
  float core = 1.0 - smoothstep(0.0, 0.45, r);
  vec3 col = mix(vColor.rgb, vec3(1.0), core * 0.78);
  float alpha = glow * vColor.a;
  fragColor = vec4(col * alpha, alpha);
}
`;

export function compileShader(
  gl: WebGL2RenderingContext,
  type: number,
  source: string
): WebGLShader | null {
  const sh = gl.createShader(type);
  if (!sh) return null;
  gl.shaderSource(sh, source);
  gl.compileShader(sh);
  if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
    gl.deleteShader(sh);
    return null;
  }
  return sh;
}

export function createProgram(
  gl: WebGL2RenderingContext,
  vsSrc: string,
  fsSrc: string
): WebGLProgram | null {
  const vs = compileShader(gl, gl.VERTEX_SHADER, vsSrc);
  const fs = compileShader(gl, gl.FRAGMENT_SHADER, fsSrc);
  if (!vs || !fs) {
    if (vs) gl.deleteShader(vs);
    if (fs) gl.deleteShader(fs);
    return null;
  }
  const prog = gl.createProgram();
  if (!prog) {
    gl.deleteShader(vs);
    gl.deleteShader(fs);
    return null;
  }
  gl.attachShader(prog, vs);
  gl.attachShader(prog, fs);
  gl.linkProgram(prog);
  gl.deleteShader(vs);
  gl.deleteShader(fs);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
    gl.deleteProgram(prog);
    return null;
  }
  return prog;
}
