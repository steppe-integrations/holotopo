// HoloTopo — Zero-Dependency WebGL2 (#version 300 es) Shaders for 3D Holographic Topography
// Architectural diorama with anti-aliased fwidth() contour isolines, sea-floor coordinate grid,
// 4-zone West (Product Offering | Production Line) | East (R&D Lab | Creative Space) dividers,
// 4 scientific drapes, 3D curved arc ribbons (5 Links), luminous trace packets (6 Trace),
// and GPU-synchronized hover-to-peak cyan beacon illumination via uPeakVis[i].w.
// Sacred Red (#e5484d) is gated strictly to real guardrail breaches, active faults, or OTel errors.

export const MAX_PEAKS = 36;
export const GRID_X = 116;
export const GRID_Z = 84;
export const WORLD_HALF_X = 6.9;
export const WORLD_HALF_Z = 5.1;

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
uniform vec4 uPeakVis[MAX_PEAKS];     // (filterAlpha, selected01, sacredBreach01, beaconEnergy)
uniform vec4 uPeakCluster[MAX_PEAKS]; // (r, g, b, simKindWeight: 0=unique, 0.65=cluster, 1.0=copy_fork)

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
out float vBeacon;
out vec3 vClusterCol;
out float vClusterKind;
out float vPeakCover;

void main() {
  vec2 xz = aGridXZ;
  float h = 0.0;
  float dHdx = 0.0;
  float dHdz = 0.0;

  float sumW = 0.0001;
  float sumClusterW = 0.0001;
  float wDrift = 0.0;
  float wEntropy = 0.0;
  float wOntology = 0.0;
  float wPractice = 0.0;
  float wFilter = 0.0;
  vec3 wCluster = vec3(0.0);
  float wClusterKind = 0.0;
  float maxSelected = 0.0;
  float maxSacred = 0.0;
  float maxBeacon = 0.0;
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
    // Sharpen similarity community weights so neighboring clusters hold distinct saturated hues
    float cw = weight * weight;

    sumW += weight;
    sumClusterW += cw;
    wDrift += weight * d.x;
    wEntropy += weight * d.y;
    wOntology += weight * d.z;
    wPractice += weight * d.w;
    wFilter += weight * v.x;
    wCluster += cw * c.rgb;
    wClusterKind += cw * c.w;

    float localSpot = g * g01875;
    float beaconSpot = g05 * g025;
    maxSelected = max(maxSelected, v.y * localSpot);
    maxSacred = max(maxSacred, v.z * localSpot);
    maxBeacon = max(maxBeacon, v.w * beaconSpot);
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
  vOntology = mix(sideOntology, nodeOntology, smoothstep(0.04, 0.36, peakCover));
  vPractice = (wPractice / sumW) * smoothstep(0.03, 0.30, peakCover);
  vFilterVis = mix(0.76, wFilter / sumW, smoothstep(0.03, 0.28, peakCover));
  vSelected = maxSelected;
  vSacred = maxSacred;
  vBeacon = maxBeacon;
  vClusterCol = wCluster / sumClusterW;
  vClusterKind = wClusterKind / sumClusterW;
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
in float vBeacon;
in vec3 vClusterCol;
in float vClusterKind;
in float vPeakCover;

uniform vec3 uCameraPos;
uniform float uTime;
uniform int uDrapeMode; // 0=weariness/health, 1=build-up, 2=factory zones, 3=similarity
uniform float uDim3am;
uniform float uLightTheme;

out vec4 fragColor;

vec3 paletteWeariness(float hNorm, float drift, float onto, float sacred, float cover) {
  // Serene bathymetric oceanic hologram relief (pure obsidian dark):
  // abyssal sea (#07101b), steel ocean (#0f3b54), slate-cyan (#2b7a94),
  // subtle muted twilight-indigo East (0.15, 0.14, 0.26), tasteful drafting ochre (#c28d3d)
  // on weary upper slopes (0.52..0.88), and Sacred Red (#e5484d) strictly restrained to
  // the summit cap of truly faulted/breached peaks.
  vec3 sea = vec3(0.027, 0.063, 0.106);       // #07101b
  vec3 steel = vec3(0.059, 0.231, 0.329);     // #0f3b54
  vec3 slateCyan = vec3(0.169, 0.478, 0.580); // #2b7a94
  vec3 eastIndigo = vec3(0.150, 0.140, 0.260);

  vec3 base = mix(sea, steel, smoothstep(0.02, 0.38, hNorm) * 0.80 + cover * 0.14);
  base = mix(base, slateCyan, smoothstep(0.30, 0.82, hNorm) * (1.0 - drift * 0.38));
  base = mix(base, eastIndigo, (1.0 - onto) * smoothstep(0.04, 0.54, hNorm) * 0.48);

  // Tasteful drafting ochre (#c28d3d) on weary slopes (0.52..0.88), keeping lower ocean serene
  vec3 ochre = vec3(0.761, 0.553, 0.239);
  vec3 warmBrass = vec3(0.845, 0.655, 0.345);
  float warmMask = smoothstep(0.52, 0.88, drift) * smoothstep(0.24, 0.68, hNorm);
  base = mix(base, ochre, warmMask * 0.72);
  base = mix(base, warmBrass, smoothstep(0.70, 0.92, drift) * smoothstep(0.54, 0.90, hNorm) * 0.32);

  // Sacred Red (#e5484d) strictly restrained to the upper summit cap of faulted/breached peaks
  vec3 sacredRed = vec3(0.845, 0.235, 0.265);
  float sacredGate = max(smoothstep(0.92, 0.98, drift), smoothstep(0.58, 0.86, sacred));
  base = mix(base, sacredRed, sacredGate * smoothstep(0.62, 0.92, hNorm) * 0.66);
  return base;
}

vec3 paletteBuildUp(float hNorm, float ent, float cover) {
  vec3 basalt = vec3(0.020, 0.036, 0.058);
  vec3 sageSlate = vec3(0.095, 0.220, 0.225);
  vec3 brass = vec3(0.780, 0.545, 0.210);
  vec3 alabaster = vec3(0.920, 0.810, 0.540);

  vec3 base = mix(basalt, sageSlate, smoothstep(0.02, 0.44, hNorm) * 0.78 + cover * 0.16);
  float eSignal = clamp(ent * 0.88 + hNorm * ent * 0.40, 0.0, 1.0);
  base = mix(base, brass, smoothstep(0.16, 0.62, eSignal));
  base = mix(base, alabaster, smoothstep(0.64, 0.96, eSignal) * smoothstep(0.28, 0.84, hNorm));
  return base;
}

vec3 paletteOntology(float hNorm, float onto, float practice, float cover, float worldX) {
  // 3 Zones / R&D: Glacial cyan West (subtle emerald-teal Product Offering vs cyan Prod Line)
  // vs muted twilight-indigo East (R&D Lab vs subtle amethyst Creative Space) on obsidian sea.
  float productBand = 1.0 - smoothstep(-3.45, -2.55, worldX);
  float creativeBand = smoothstep(2.55, 3.45, worldX);

  vec3 prodLineSea = vec3(0.017, 0.044, 0.076);
  vec3 prodLineMid = vec3(0.145, 0.480, 0.640);
  vec3 prodLineHi  = vec3(0.290, 0.705, 0.825);

  vec3 productSea  = vec3(0.015, 0.050, 0.056);
  vec3 productMid  = vec3(0.130, 0.525, 0.440);
  vec3 productHi   = vec3(0.265, 0.745, 0.595);

  vec3 westSea = mix(prodLineSea, productSea, productBand);
  vec3 westMid = mix(prodLineMid, productMid, productBand);
  vec3 westHi  = mix(prodLineHi,  productHi,  productBand);
  vec3 westCol = mix(westSea, westMid, smoothstep(0.02, 0.46, hNorm) * 0.80 + cover * 0.16);
  westCol = mix(westCol, westHi, smoothstep(0.26, 0.82, hNorm * 0.66 + practice * 0.44));
  westCol += mix(vec3(0.03, 0.14, 0.18), vec3(0.04, 0.17, 0.13), productBand) * practice * smoothstep(0.08, 0.55, hNorm);

  vec3 rndSea      = vec3(0.024, 0.026, 0.068);
  vec3 rndMid      = vec3(0.300, 0.255, 0.545);
  vec3 rndHi       = vec3(0.490, 0.425, 0.740);

  vec3 creativeSea = vec3(0.034, 0.024, 0.078);
  vec3 creativeMid = vec3(0.445, 0.320, 0.690);
  vec3 creativeHi  = vec3(0.655, 0.530, 0.895);

  vec3 eastSea = mix(rndSea, creativeSea, creativeBand);
  vec3 eastMid = mix(rndMid, creativeMid, creativeBand);
  vec3 eastHi  = mix(rndHi,  creativeHi,  creativeBand);
  vec3 eastCol = mix(eastSea, eastMid, smoothstep(0.02, 0.48, hNorm) * 0.80 + cover * 0.16);
  eastCol = mix(eastCol, eastHi, smoothstep(0.32, 0.86, hNorm));

  return mix(eastCol, westCol, onto);
}

vec3 paletteSimilarity(float hNorm, vec3 clusterCol, float cover, float kindWeight) {
  vec3 sea = vec3(0.016, 0.029, 0.053);
  float isVibrant = smoothstep(0.12, 0.55, kindWeight);
  float isFork = smoothstep(0.75, 0.98, kindWeight);

  // Quiet standalone repos recede in cool low-saturation slate; communities & copy-forks pop crisply
  vec3 quietWash = mix(sea, clusterCol * 0.34, cover * 0.70);
  vec3 quietMid = mix(quietWash, clusterCol * 0.56, smoothstep(0.04, 0.54, hNorm));
  vec3 quietHi = mix(quietMid, clusterCol * 0.74, smoothstep(0.54, 0.92, hNorm));

  vec3 vividWash = mix(sea, clusterCol * 0.48, cover * 0.88);
  vec3 vividMid = mix(vividWash, clusterCol * 0.90, smoothstep(0.03, 0.46, hNorm));
  vec3 vividHi = mix(vividMid, min(clusterCol * 1.15 + vec3(0.06), vec3(0.96)), smoothstep(0.46, 0.88, hNorm));
  vividHi = mix(vividHi, min(vividHi * 1.10 + vec3(0.07, 0.04, 0.01), vec3(0.98)), isFork * (0.35 + 0.50 * hNorm));

  return mix(quietHi, vividHi, isVibrant);
}

void main() {
  float hNorm = clamp(vHeight / 1.55, 0.0, 1.0);
  vec3 N = normalize(vNormal);
  vec3 V = normalize(uCameraPos - vWorldPos);
  vec3 L = normalize(vec3(-0.35, 0.86, 0.42));

  vec3 surfaceCol;
  if (uDrapeMode == 0) {
    surfaceCol = paletteWeariness(hNorm, vDrift, vOntology, vSacred, vPeakCover);
  } else if (uDrapeMode == 1) {
    surfaceCol = paletteBuildUp(hNorm, vEntropy, vPeakCover);
  } else if (uDrapeMode == 2) {
    surfaceCol = paletteOntology(hNorm, vOntology, vPractice, vPeakCover, vWorldPos.x);
  } else {
    surfaceCol = paletteSimilarity(hNorm, vClusterCol, vPeakCover, vClusterKind);
  }

  float diff = clamp(dot(N, L) * 0.58 + 0.42, 0.24, 1.0);
  float fresnel = pow(1.0 - clamp(dot(N, V), 0.0, 1.0), 2.7);
  vec3 col = surfaceCol * diff;

  // Delicate bathymetric anti-aliased fwidth() minor & major contour isolines
  float contourFreq = 12.5;
  float hScaled = vHeight * contourFreq;
  float hFrac = abs(fract(hScaled - 0.5) - 0.5);
  float hDeriv = max(fwidth(hScaled), 0.00055);
  float minorContour = 1.0 - smoothstep(0.0, hDeriv * 1.38, hFrac);

  float hMajScaled = vHeight * (contourFreq * 0.25);
  float hMajFrac = abs(fract(hMajScaled - 0.5) - 0.5);
  float hMajDeriv = max(fwidth(hMajScaled), 0.00055);
  float majorContour = 1.0 - smoothstep(0.0, hMajDeriv * 1.75, hMajFrac);

  float hillMask = smoothstep(0.020, 0.092, vHeight);
  float contourMask = clamp(minorContour * 0.50 + majorContour * 0.88, 0.0, 1.0) * hillMask;

  vec3 contourTint;
  if (uDrapeMode == 0) {
    vec3 coolContour = mix(vec3(0.48, 0.44, 0.74), vec3(0.24, 0.74, 0.86), vOntology);
    contourTint = mix(coolContour, vec3(0.84, 0.66, 0.34), smoothstep(0.52, 0.88, vDrift) * smoothstep(0.20, 0.65, hNorm));
    contourTint = mix(contourTint, vec3(0.92, 0.32, 0.34), smoothstep(0.55, 0.84, vSacred) * smoothstep(0.55, 0.88, hNorm));
  } else if (uDrapeMode == 1) {
    contourTint = mix(vec3(0.30, 0.62, 0.58), vec3(0.92, 0.78, 0.46), smoothstep(0.18, 0.70, vEntropy));
  } else if (uDrapeMode == 2) {
    float productBand = 1.0 - smoothstep(-3.45, -2.55, vWorldPos.x);
    float creativeBand = smoothstep(2.55, 3.45, vWorldPos.x);
    vec3 westContour = mix(vec3(0.32, 0.76, 0.88), vec3(0.30, 0.82, 0.66), productBand);
    vec3 eastContour = mix(vec3(0.56, 0.48, 0.82), vec3(0.72, 0.58, 0.92), creativeBand);
    contourTint = mix(eastContour, westContour, vOntology);
  } else {
    float isVibrant = smoothstep(0.12, 0.55, vClusterKind);
    vec3 quietLine = vec3(0.38, 0.46, 0.60);
    vec3 vividLine = min(vClusterCol * 1.20 + vec3(0.08), vec3(0.96));
    contourTint = mix(vec3(0.22, 0.34, 0.50), mix(quietLine, vividLine, isVibrant), vPeakCover);
  }

  float contourPower = (uDrapeMode == 3) ? 0.62 : 0.64;
  col += contourTint * contourMask * contourPower * (0.48 + 0.52 * vFilterVis);
  col += contourTint * fresnel * (0.14 + 0.18 * hNorm) * 0.50;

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

  float floorFade = mix(1.0, 0.18, smoothstep(0.10, 0.88, vHeight));
  vec3 gridCol = mix(vec3(0.20, 0.18, 0.36), vec3(0.10, 0.32, 0.44), vOntology);
  col += gridCol * (fineGrid * 0.18 + majorGrid * 0.32) * floorFade;

  // Primary floor meridian boundary at X = 0.0 (West Production/Product | East R&D/Creative)
  float xDeriv = max(fwidth(vWorldPos.x), 0.002);
  float meridianCore = 1.0 - smoothstep(0.0, xDeriv * 2.1, abs(vWorldPos.x));
  float meridianGlow = exp(-abs(vWorldPos.x) * 7.5);
  vec3 meridianCol = mix(vec3(0.54, 0.46, 0.78), vec3(0.24, 0.68, 0.82), step(vWorldPos.x, 0.0));
  col += meridianCol * (meridianCore * 0.74 + meridianGlow * 0.12);

  // Subtle secondary 4-zone sea-floor dividers at X = -3.0 (Product | Prod Line) and X = +3.0 (R&D | Creative)
  float westSubDist = abs(vWorldPos.x + 3.0);
  float westSubCore = 1.0 - smoothstep(0.0, xDeriv * 1.85, westSubDist);
  float westSubGlow = exp(-westSubDist * 9.0);
  float eastSubDist = abs(vWorldPos.x - 3.0);
  float eastSubCore = 1.0 - smoothstep(0.0, xDeriv * 1.85, eastSubDist);
  float eastSubGlow = exp(-eastSubDist * 9.0);
  float subZoneFade = mix(1.0, 0.34, smoothstep(0.14, 0.85, vHeight));
  float subZoneBoost = (uDrapeMode == 2) ? 1.18 : 0.88;
  vec3 westSubCol = vec3(0.21, 0.65, 0.64);
  vec3 eastSubCol = vec3(0.58, 0.48, 0.88);
  col += westSubCol * (westSubCore * 0.24 + westSubGlow * 0.04) * subZoneFade * subZoneBoost;
  col += eastSubCol * (eastSubCore * 0.24 + eastSubGlow * 0.04) * subZoneFade * subZoneBoost;

  // Selected peak steady cyan highlight
  if (vSelected > 0.01) {
    col += vec3(0.24, 0.82, 0.94) * vSelected * (0.28 + contourMask * 0.52);
  }

  // Live Hover-to-Peak 3D Cyan Beacon rim glow (driven via uPeakVis[i].w -> vBeacon)
  if (vBeacon > 0.005) {
    float beaconPulse = 0.80 + 0.20 * sin(uTime * 5.8);
    float rimTerm = 0.32 + contourMask * 0.72 + fresnel * 0.64;
    vec3 beaconCyan = vec3(0.24, 0.80, 0.96);
    col += beaconCyan * vBeacon * rimTerm * 0.62 * beaconPulse;
  }

  // Restrained Sacred Red summit crown strictly on truly faulted/breached upper apex
  if (vSacred > 0.01) {
    float calmBreath = 0.88 + 0.12 * sin(uTime * 1.5);
    float sacredStrength = (uDrapeMode == 3) ? 0.08 : 0.12;
    col += vec3(0.860, 0.235, 0.260) * vSacred * smoothstep(0.56, 0.92, hNorm) * sacredStrength * calmBreath;
  }

  col *= mix(0.28, 1.0, clamp(vFilterVis, 0.0, 1.0));
  col *= mix(1.0, 0.76, uDim3am);

  // Seamless elliptical horizon depth fog matching exact obsidian clearColor (#04070d)
  vec2 normEdge = vWorldPos.xz / vec2(6.9, 5.1);
  float edgeDist = length(normEdge);
  float horizonFog = smoothstep(0.78, 0.995, edgeDist);
  vec3 fogBg = mix(vec3(0.0157, 0.0275, 0.0510), vec3(0.0120, 0.0190, 0.0330), uDim3am);
  col = mix(col, fogBg, horizonFog + uLightTheme * 0.0);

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
  float halo = exp(-abs(vSide) * 2.1) * 0.42;
  float spine = exp(-abs(vSide) * 5.6) * 0.76;
  float endFade = smoothstep(0.0, 0.09, vEdgeT) * (1.0 - smoothstep(0.91, 1.0, vEdgeT));
  float alpha = (halo + spine) * endFade * vColor.a * mix(1.0, 0.72, uDim3am);
  if (alpha < 0.008) discard;
  vec3 glowCol = mix(vColor.rgb, vec3(1.0, 0.97, 0.88), spine * 0.34);
  fragColor = vec4(glowCol * alpha, alpha);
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
