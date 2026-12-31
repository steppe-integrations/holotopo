import { useEffect, useMemo, useRef, useState } from 'react';
import { getFactoryZone } from '../../engine/terrainMath';
import type { DemoTimelineManifest, HudState, RepoTelemetry, RiverDetent } from '../../types';

export type RiverLens = 'pulse' | 'crew' | 'zones' | 'otel';

export const RIVER_LENSES: readonly RiverLens[] = ['pulse', 'crew', 'zones', 'otel'] as const;

export type ReadoutTone =
  | 'em'
  | 'cy'
  | 'am'
  | 'tl'
  | 'vi'
  | 'co'
  | 'sap'
  | 'sky'
  | 'muted'
  | 'ink';

export interface RiverReadoutSegment {
  tone: ReadoutTone;
  text: string;
}

export interface PulseScrubReadout {
  label: string;
  detail: string;
  isFault: boolean;
  timeLabel?: string;
  segments?: RiverReadoutSegment[];
  topRepoId?: string | null;
  milestoneText?: string | null;
  isForecast?: boolean;
  hintText?: string;
}

export interface PulseWaveformProps {
  state: HudState;
  activeLenses?: RiverLens[];
  demoManifest: DemoTimelineManifest | null;
  demoDayIndex: number;
  hoveredDayIndex?: number | null;
  detent: RiverDetent;
  selectedRepoId: string | null;
  onSelectDay?: (dayIndex: number) => void;
  onPrevDay?: () => void;
  onNextDay?: () => void;
  onHoverDay?: (dayIndex: number | null) => void;
  onHoverRepo?: (repoId: string | null) => void;
  onFocusRepo: (repoId: string) => void;
  onScrubChange?: (readout: PulseScrubReadout | null) => void;
}

interface RiverBin {
  idx: number;
  x: number;
  // Pulse lens
  pulsePrimary: number; // commits / activity
  pulseSecondary: number; // OTel / flow
  faults: number;
  milestone: boolean;
  milestoneTitle: string;
  // Crew lens (4 role/zone curves)
  crewProd: number;
  crewRnd: number;
  crewProduct: number;
  crewCreative: number;
  // Zones lens (West vs East)
  zonesWest: number;
  zonesEast: number;
  // OTel lens (OK spans, latency/buildup pressure, ERROR spans)
  otelOk: number;
  otelSlow: number;
  otelErr: number;
  // Selected-repo spotlight curve
  selectedScore: number;
  // Metadata for scrubbing & 3D peak beacon sync
  dayIndex: number | null;
  topRepoId: string | null;
  timeLabel: string;
  label: string;
  detail: string;
  healthPctVal: number;
  dirtyVal: number;
}

interface SplinePathResult {
  lineD: string;
  areaD: string;
  ys: number[];
}

interface CurveSpec {
  key: string;
  lens: RiverLens;
  isLead: boolean;
  paths: SplinePathResult;
  color: string;
  strokeWidth: number;
  soloFill: number;
  dash?: string;
  zOrder: number;
}

interface ForecastBarSpec {
  key: string;
  y: number;
  height: number;
  width: number;
  color: string;
  fill: string;
  isWarn: boolean;
  extendsBeyond: boolean;
}

const VALID_LENS_SET = new Set<RiverLens>(RIVER_LENSES);
const SVG_W = 1000;
const SVG_H = 100;
const PAST_PCT = 86;
const PAST_X = 860; // 86% history, 14% forecast gutter
const PLOT_TOP = 10;
const PLOT_BOTTOM = 94;
const PLOT_SPAN = PLOT_BOTTOM - PLOT_TOP;

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

function normalizeActiveLenses(raw?: RiverLens[]): RiverLens[] {
  if (!Array.isArray(raw) || raw.length === 0) return ['pulse'];
  const out: RiverLens[] = [];
  const seen = new Set<RiverLens>();
  for (const item of raw) {
    if (VALID_LENS_SET.has(item) && !seen.has(item)) {
      seen.add(item);
      out.push(item);
    }
  }
  return out.length > 0 ? out : ['pulse'];
}

function valToY(val: number, scaleMax: number): number {
  if (scaleMax <= 0 || val <= 0) return PLOT_BOTTOM;
  const frac = clamp(val / scaleMax, 0, 1);
  return PLOT_BOTTOM - frac * PLOT_SPAN;
}

/**
 * Fritsch-Carlson Monotone Cubic Hermite Spline — smooth breathing peaks with
 * zero overshoot below baseline or artificial ringing above true telemetry peaks.
 */
function buildMonotoneSpline(
  xs: number[],
  values: number[],
  scaleMax: number
): SplinePathResult | null {
  const n = values.length;
  if (n < 2 || scaleMax <= 0) return null;

  const ys = values.map((v) => valToY(v, scaleMax));
  const d = new Array<number>(n - 1);
  for (let i = 0; i < n - 1; i++) {
    const dx = xs[i + 1] - xs[i];
    d[i] = dx > 0 ? (ys[i + 1] - ys[i]) / dx : 0;
  }

  const m = new Array<number>(n);
  m[0] = d[0];
  m[n - 1] = d[n - 2];
  for (let i = 1; i < n - 1; i++) {
    if (d[i - 1] * d[i] <= 0) {
      m[i] = 0;
    } else {
      m[i] = (d[i - 1] + d[i]) * 0.5;
    }
  }

  for (let i = 0; i < n - 1; i++) {
    if (d[i] === 0) {
      m[i] = 0;
      m[i + 1] = 0;
    } else {
      const a = m[i] / d[i];
      const b = m[i + 1] / d[i];
      const h = Math.hypot(a, b);
      if (h > 3) {
        const tau = 3 / h;
        m[i] = tau * a * d[i];
        m[i + 1] = tau * b * d[i];
      }
    }
  }

  const segs: string[] = [];
  const x0 = xs[0].toFixed(1);
  const y0 = ys[0].toFixed(1);
  segs.push(`L${x0},${y0}`);
  for (let i = 0; i < n - 1; i++) {
    const dx = xs[i + 1] - xs[i];
    const cp1x = (xs[i] + dx / 3).toFixed(1);
    const cp1y = clamp(ys[i] + (m[i] * dx) / 3, PLOT_TOP, PLOT_BOTTOM).toFixed(1);
    const cp2x = (xs[i + 1] - dx / 3).toFixed(1);
    const cp2y = clamp(ys[i + 1] - (m[i + 1] * dx) / 3, PLOT_TOP, PLOT_BOTTOM).toFixed(1);
    const nx = xs[i + 1].toFixed(1);
    const ny = ys[i + 1].toFixed(1);
    segs.push(`C${cp1x},${cp1y} ${cp2x},${cp2y} ${nx},${ny}`);
  }
  const yLast = ys[n - 1].toFixed(1);
  segs.push(`L${PAST_X},${yLast}`);

  const body = segs.join(' ');
  return {
    lineD: `M0,${y0} ${body}`,
    areaD: `M0,${PLOT_BOTTOM} L0,${y0} ${body} L${PAST_X},${PLOT_BOTTOM} Z`,
    ys,
  };
}

function isMilestoneDay(headline: string): boolean {
  return /snapshot|baseline|resolved|lap\s*\d|checkpoint|verdict/i.test(headline);
}

function fmtShort(val: number): string {
  if (val >= 10 || Math.abs(val - Math.round(val)) < 0.05) {
    return String(Math.round(val));
  }
  return val.toFixed(1);
}

export function PulseWaveform({
  state,
  activeLenses: rawActiveLenses,
  demoManifest,
  demoDayIndex,
  hoveredDayIndex = null,
  detent,
  selectedRepoId,
  onSelectDay,
  onPrevDay,
  onNextDay,
  onHoverDay,
  onHoverRepo,
  onFocusRepo,
  onScrubChange,
}: PulseWaveformProps) {
  const activeLenses = useMemo(() => normalizeActiveLenses(rawActiveLenses), [rawActiveLenses]);
  const activeSet = useMemo(() => new Set<RiverLens>(activeLenses), [activeLenses]);
  const isMulti = activeLenses.length > 1;
  const primaryLens = activeLenses[activeLenses.length - 1];

  const [hoverIdx, setHoverIdx] = useState<number | null>(null);
  const [inForecast, setInForecast] = useState<boolean>(false);
  const [isDragging, setIsDragging] = useState<boolean>(false);

  const plotRef = useRef<HTMLDivElement | null>(null);
  const plotRectRef = useRef<DOMRect | null>(null);
  const crosshairRef = useRef<HTMLDivElement | null>(null);
  const crestDotRef = useRef<HTMLSpanElement | null>(null);
  const draggingRef = useRef<boolean>(false);
  const lastDraggedDayRef = useRef<number | null>(null);
  const lastEmittedBinRef = useRef<number>(-1);
  const lastEmittedForecastRef = useRef<number>(-1);

  // Cache plot rect outside pointermove for zero-reflow crosshair scrubbing
  useEffect(() => {
    const el = plotRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(() => {
      plotRectRef.current = el.getBoundingClientRect();
    });
    ro.observe(el);
    plotRectRef.current = el.getBoundingClientRect();
    return () => ro.disconnect();
  }, []);

  const model = useMemo(() => {
    const bins: RiverBin[] = [];
    const repoById = new Map<string, RepoTelemetry>();
    for (const r of state.repos) {
      repoById.set(r.id, r);
      repoById.set(r.id.toLowerCase(), r);
    }

    const getRepo = (id: string | null | undefined): RepoTelemetry | null => {
      if (!id) return null;
      return repoById.get(id) ?? repoById.get(id.toLowerCase()) ?? null;
    };

    const selectedRepo = getRepo(selectedRepoId);
    const isDemoTimeline = Boolean(demoManifest && demoManifest.days.length > 0);

    // Zone crew baseline weights grounded in live repo + progressFeed allocations
    let baseProd = 0;
    let baseRnd = 0;
    let baseProduct = 0;
    let baseCreative = 0;

    for (const r of state.repos) {
      const z = getFactoryZone(r).id;
      const crewLoad =
        (r.crew?.activeCount ?? 0) * 1.4 +
        (r.crew?.recentCount ?? 0) * 0.9 +
        (r.crew?.agents.length ?? 0) * 0.5 +
        r.worktreeCount * 0.45 +
        (r.activeFaults.length > 0 ? 0.6 : 0);
      if (z === 'production_line') baseProd += crewLoad;
      else if (z === 'rnd_lab') baseRnd += crewLoad;
      else if (z === 'product_offering') baseProduct += crewLoad;
      else baseCreative += crewLoad;
    }
    if (state.progressFeed?.agents) {
      for (const ag of state.progressFeed.agents) {
        const rep = getRepo(ag.repoId);
        const z = rep ? getFactoryZone(rep).id : 'production_line';
        const w = ag.status === 'active' ? 1.2 : ag.status === 'recent' ? 0.75 : 0.35;
        if (z === 'production_line') baseProd += w;
        else if (z === 'rnd_lab') baseRnd += w;
        else if (z === 'product_offering') baseProduct += w;
        else baseCreative += w;
      }
    }
    baseProd = Math.max(2.0, baseProd);
    baseRnd = Math.max(1.6, baseRnd);
    baseProduct = Math.max(1.4, baseProduct);
    baseCreative = Math.max(1.2, baseCreative);

    if (isDemoTimeline && demoManifest) {
      const days = demoManifest.days;
      const totalDays = days.length;
      const subPerDay = 4;
      const totalBins = totalDays * subPerDay;

      const pulseEnv = [0.22, 1.0, 0.54, 0.16];
      const otelFlowEnv = [0.54, 0.98, 0.80, 0.46];
      const prodEnv = [0.48, 1.0, 0.70, 0.38];
      const rndEnv = [0.36, 0.74, 1.0, 0.52];
      const sdkEnv = [0.76, 0.94, 0.50, 0.34];
      const creativeEnv = [0.34, 0.60, 0.92, 0.74];
      const westEnv = [0.38, 1.0, 0.64, 0.32];
      const eastEnv = [0.30, 0.76, 1.0, 0.46];
      const otelOkEnv = [0.64, 1.0, 0.78, 0.52];
      const otelSlowEnv = [0.36, 0.88, 1.0, 0.44];
      const selEnv = [0.32, 1.0, 0.62, 0.24];

      const selZoneId = selectedRepo ? getFactoryZone(selectedRepo).id : null;
      const selBaseWeight = selectedRepo
        ? Math.max(
            0.45,
            (selectedRepo.dirtyFiles * 0.5 +
              selectedRepo.otel.spanCount * 0.55 +
              selectedRepo.branchCount * 0.35 +
              selectedRepo.worktreeCount * 0.6) /
              4.5
          )
        : 0;

      for (let dIdx = 0; dIdx < totalDays; dIdx++) {
        const day = days[dIdx];
        const prevHops = dIdx > 0 ? days[dIdx - 1].traceHopCount : Math.max(0, day.traceHopCount - 3);
        const hopDelta = Math.max(1, day.traceHopCount - prevHops);
        const totalFaults = day.breachCount + day.activeFaultCount;
        const milestone = isMilestoneDay(day.headline);
        const dayFocalRepo =
          day.focusRepoId ?? state.portfolio.highestRiskRepoId ?? state.repos[0]?.id ?? null;

        const focusRepo = getRepo(dayFocalRepo);
        const focusZone = focusRepo ? getFactoryZone(focusRepo) : null;
        const narrative = `${day.headline} ${day.eventNote}`.toLowerCase();

        const mentionsProd = /production|build|telemetry|qa|orchestrator|lease/.test(narrative);
        const mentionsProduct = /product|storefront|sdk|billing|checkpoint|baseline/.test(narrative);
        const mentionsRnd = /r&d|drift|probe|chaos|model|prompt|copy-fork|verdict/.test(narrative);
        const mentionsCreative = /creative|studio|shader|synth|ui-sketch|story|worktree/.test(
          narrative
        );

        const primaryMag = day.dirtyFiles + hopDelta * 2.4;
        const secondaryMag = day.otelSpans * 0.55 + hopDelta * 2.2 + (totalFaults > 0 ? 4.2 : 0);

        const dayEnergy = 0.55 + clamp((day.dirtyFiles + hopDelta * 3.2) / 48, 0, 1.45);
        const prodFactor =
          (focusZone?.id === 'production_line' ? 1.85 : 0.72) +
          (mentionsProd ? 0.5 : 0) +
          (day.breachCount > 0 ? 0.35 : 0);
        const rndFactor =
          (focusZone?.id === 'rnd_lab' ? 1.9 : 0.68) +
          (mentionsRnd ? 0.55 : 0) +
          (day.activeFaultCount > 0 ? 0.45 : 0);
        const sdkFactor =
          (focusZone?.id === 'product_offering' ? 1.85 : 0.64) +
          (mentionsProduct ? 0.5 : 0) +
          (milestone ? 0.32 : 0);
        const creativeFactor =
          (focusZone?.id === 'creative_space' ? 1.95 : 0.58) +
          (mentionsCreative ? 0.62 : 0) +
          (day.dirtyFiles > 28 ? 0.36 : 0);

        const westShare = clamp(
          0.5 +
            (focusZone?.side === 'west' ? 0.24 : focusZone?.side === 'east' ? -0.2 : 0) +
            (mentionsProd || mentionsProduct ? 0.1 : 0) -
            (mentionsRnd || mentionsCreative ? 0.1 : 0),
          0.22,
          0.8
        );
        const eastShare = 1 - westShare;
        const zoneVol = day.dirtyFiles * 0.75 + hopDelta * 3.4 + day.otelSpans * 0.32;

        // OTel lens series: OK spans, slow/latency buildup pressure, ERROR spans
        const otelOkMag = Math.max(2, day.otelSpans - totalFaults * 1.2 + hopDelta * 1.3);
        const otelSlowMag = day.dirtyFiles * 0.36 + Math.max(0, 100 - day.healthPct) * 1.1 + hopDelta;

        // Selected-repo spotlight magnitude
        let selDayMag = 0;
        if (selectedRepo) {
          const isFocus = dayFocalRepo?.toLowerCase() === selectedRepo.id.toLowerCase();
          const isNamed = narrative.includes(selectedRepo.id.toLowerCase());
          const sameZone = selZoneId !== null && focusZone?.id === selZoneId;
          selDayMag =
            selBaseWeight *
            (isFocus ? 3.2 : isNamed ? 2.15 : sameZone ? 1.25 : 0.44) *
            (0.65 + day.dirtyFiles / 54);
        }

        const currentDirty = state.topography.totalDirtyFiles;
        const dirtyDiff = day.dirtyFiles - currentDirty;
        const deltaText =
          day.dayIndex === demoDayIndex
            ? 'active 3D frame'
            : `${dirtyDiff > 0 ? `+${dirtyDiff}` : dirtyDiff}D vs active`;

        for (let s = 0; s < subPerDay; s++) {
          const binIdx = dIdx * subPerDay + s;
          const x = ((binIdx + 0.5) / totalBins) * PAST_X;
          const isPeakSlot = s === 1;
          const isSecondSpike = s === 2 && totalFaults >= 3;
          const faultVal = isPeakSlot
            ? totalFaults
            : isSecondSpike
            ? Math.max(1, day.activeFaultCount)
            : 0;

          bins.push({
            idx: binIdx,
            x,
            pulsePrimary: primaryMag * pulseEnv[s],
            pulseSecondary: secondaryMag * otelFlowEnv[s],
            faults: faultVal,
            milestone: isPeakSlot && milestone,
            milestoneTitle: `${day.dateLabel} · ${day.headline}`,
            crewProd: baseProd * prodFactor * dayEnergy * prodEnv[s],
            crewRnd: baseRnd * rndFactor * dayEnergy * rndEnv[s],
            crewProduct: baseProduct * sdkFactor * dayEnergy * sdkEnv[s],
            crewCreative:
              baseCreative *
              creativeFactor *
              (0.55 + clamp(day.dirtyFiles / 44, 0, 1.25)) *
              creativeEnv[s],
            zonesWest: zoneVol * westShare * westEnv[s],
            zonesEast: zoneVol * eastShare * eastEnv[s],
            otelOk: otelOkMag * otelOkEnv[s],
            otelSlow: otelSlowMag * otelSlowEnv[s],
            otelErr: faultVal > 0 ? faultVal : s === 0 && totalFaults >= 3 ? 0.5 : 0,
            selectedScore: selDayMag * selEnv[s],
            dayIndex: day.dayIndex,
            topRepoId: dayFocalRepo,
            timeLabel: `D${String(day.dayNumber).padStart(2, '0')}`,
            label: `${day.dateLabel}${dayFocalRepo ? ` · ${dayFocalRepo}` : ''}`,
            detail: `${day.headline} · ${day.dirtyFiles}D · ${day.otelSpans} otel${
              totalFaults > 0 ? ` · ${totalFaults} alert` : ''
            } (${deltaText})`,
            healthPctVal: day.healthPct,
            dirtyVal: day.dirtyFiles,
          });
        }
      }

      const activeDayX = ((clamp(demoDayIndex, 0, totalDays - 1) + 0.5) / totalDays) * PAST_X;
      const lastDay = days[days.length - 1];
      const forecastWarn = (lastDay?.breachCount ?? 0) > 0 || (lastDay?.activeFaultCount ?? 0) > 0;
      const lastBin = bins[bins.length - 1];

      return {
        mode: 'demo' as const,
        bins,
        activeDayX,
        forecastWarn,
        forecastFocalRepo: lastDay?.focusRepoId ?? state.portfolio.highestRiskRepoId ?? null,
        forecastPressure: {
          prod: lastBin?.crewProd ?? 1,
          rnd: lastBin?.crewRnd ?? 1,
          product: lastBin?.crewProduct ?? 1,
          creative: lastBin?.crewCreative ?? 1,
          west: lastBin?.zonesWest ?? 1,
          east: lastBin?.zonesEast ?? 1,
          otelSpans: lastDay?.otelSpans ?? 0,
          dirty: lastDay?.dirtyFiles ?? 0,
          faults: (lastDay?.breachCount ?? 0) + (lastDay?.activeFaultCount ?? 0),
          healthPct: lastDay?.healthPct ?? 92,
        },
        axisTicks: [
          { xPct: 0, label: 'D01' },
          { xPct: PAST_PCT, label: 'D14' },
          { xPct: 93, label: '+1d' },
          { xPct: 99, label: '+2d' },
        ],
      };
    }

    // Live Local Mode -> bin real traceHops, OTel spans & crew check-ins across 48 bins
    const BINS = 48;
    const hops = state.traceHops ?? [];
    const spans = state.otel?.recentSpans ?? [];
    const checkins = state.progressFeed?.checkinHops ?? [];
    const slowThresholdMs = Math.max(100, (state.otel?.p95DurationMs ?? 180) * 0.65);

    const parsedTimes: number[] = [];
    for (const h of hops) {
      const t = Date.parse(h.timestamp);
      if (Number.isFinite(t)) parsedTimes.push(t);
    }
    for (const s of spans) {
      const t = Date.parse(s.startedAt);
      if (Number.isFinite(t)) parsedTimes.push(t);
    }
    for (const c of checkins) {
      const t = Date.parse(c.timestamp);
      if (Number.isFinite(t)) parsedTimes.push(t);
    }

    const nowMs = parsedTimes.length > 0 ? Math.max(...parsedTimes) : Date.now();
    const minMs = parsedTimes.length > 0 ? Math.min(...parsedTimes) : nowMs - 6 * 3600 * 1000;
    const spanMs = Math.max(30 * 60 * 1000, nowMs - minMs);
    const winStartMs = nowMs - spanMs;
    const binMs = spanMs / BINS;

    const rawBuckets = Array.from({ length: BINS }, (_, idx) => ({
      commits: 0,
      otel: 0,
      otelOk: 0,
      otelSlow: 0,
      otelErr: 0,
      faults: 0,
      milestone: false,
      milestoneTitle: '',
      crewProd: 0,
      crewRnd: 0,
      crewProduct: 0,
      crewCreative: 0,
      zonesWest: 0,
      zonesEast: 0,
      selectedScore: 0,
      repoCounts: new Map<string, number>(),
      sampleLabel: '',
      startMs: winStartMs + idx * binMs,
    }));

    const bumpRepoActivity = (
      b: (typeof rawBuckets)[number],
      repoId: string | null | undefined,
      weight = 1
    ) => {
      const rep = getRepo(repoId);
      const rid = rep?.id ?? repoId ?? null;
      if (rid) {
        b.repoCounts.set(rid, (b.repoCounts.get(rid) ?? 0) + weight);
        if (selectedRepo && rid.toLowerCase() === selectedRepo.id.toLowerCase()) {
          b.selectedScore += weight;
        }
      }
      const z = rep ? getFactoryZone(rep) : null;
      if (z) {
        if (z.side === 'west') b.zonesWest += weight;
        else b.zonesEast += weight;
        if (z.id === 'production_line') b.crewProd += weight;
        else if (z.id === 'rnd_lab') b.crewRnd += weight;
        else if (z.id === 'product_offering') b.crewProduct += weight;
        else b.crewCreative += weight;
      } else {
        b.zonesWest += weight * 0.5;
        b.zonesEast += weight * 0.5;
      }
    };

    for (const h of hops) {
      const ts = Date.parse(h.timestamp);
      const bIdx = Number.isFinite(ts)
        ? clamp(Math.floor(((ts - winStartMs) / spanMs) * BINS), 0, BINS - 1)
        : BINS - 1;
      const b = rawBuckets[bIdx];
      b.commits += 1;
      if (h.isMilestone) {
        b.milestone = true;
        b.milestoneTitle = `${h.repoId}: ${h.label}`;
      }
      if (h.severity === 'critical' || h.kind === 'fault') {
        b.faults += 1;
      }
      bumpRepoActivity(b, h.repoId, 1);
      if (!b.sampleLabel) b.sampleLabel = `${h.repoId} · ${h.label}`;
    }

    for (const s of spans) {
      const ts = Date.parse(s.startedAt);
      const bIdx = Number.isFinite(ts)
        ? clamp(Math.floor(((ts - winStartMs) / spanMs) * BINS), 0, BINS - 1)
        : BINS - 1;
      const b = rawBuckets[bIdx];
      b.otel += 1;
      if (s.statusCode === 'ERROR') {
        b.otelErr += 1;
        b.faults += 1;
      } else if (s.durationMs >= slowThresholdMs) {
        b.otelSlow += 1;
        b.otelOk += 0.5;
      } else {
        b.otelOk += 1;
      }
      const rid = s.repoId ?? s.serviceName;
      bumpRepoActivity(b, rid, 0.85);
      if (!b.sampleLabel && rid) b.sampleLabel = `${rid} · ${s.operation}`;
    }

    for (const c of checkins) {
      const ts = Date.parse(c.timestamp);
      const bIdx = Number.isFinite(ts)
        ? clamp(Math.floor(((ts - winStartMs) / spanMs) * BINS), 0, BINS - 1)
        : BINS - 1;
      const b = rawBuckets[bIdx];
      bumpRepoActivity(b, c.repoId, c.agentStatus === 'active' ? 1.5 : 1.0);
      if (!b.sampleLabel) b.sampleLabel = `${c.agentName} @ ${c.repoId}`;
    }

    const liveFaultRepos = state.repos.filter(
      (r) => r.activeFaults.length > 0 || r.hasCriticalBreach || r.otel.errorCount > 0
    );
    const nowB = rawBuckets[BINS - 1];
    if (liveFaultRepos.length > 0) {
      nowB.faults = Math.max(nowB.faults, liveFaultRepos.length);
      nowB.otelErr = Math.max(nowB.otelErr, state.otel?.errorSpans ?? 0);
      if (!nowB.sampleLabel) nowB.sampleLabel = `${liveFaultRepos[0].id} · active fault/breach`;
      bumpRepoActivity(nowB, liveFaultRepos[0].id, 1.5);
    }
    for (let k = Math.max(0, BINS - 4); k < BINS; k++) {
      const fade = (k - (BINS - 5)) / 4;
      rawBuckets[k].crewProd += baseProd * 0.28 * fade;
      rawBuckets[k].crewRnd += baseRnd * 0.28 * fade;
      rawBuckets[k].crewProduct += baseProduct * 0.28 * fade;
      rawBuckets[k].crewCreative += baseCreative * 0.28 * fade;
    }

    const baseHealth = state.portfolio.overallHealthPct ?? 100;

    for (let i = 0; i < BINS; i++) {
      const b = rawBuckets[i];
      let topRepo: string | null = null;
      let topCount = -1;
      for (const [rid, cnt] of b.repoCounts.entries()) {
        if (cnt > topCount) {
          topCount = cnt;
          topRepo = rid;
        }
      }
      const hoursAgo = Math.max(0, (nowMs - b.startMs) / 3600000);
      const agoLabel =
        hoursAgo < 0.08
          ? 'NOW'
          : hoursAgo < 1
          ? `-${Math.round(hoursAgo * 60)}m`
          : `-${hoursAgo.toFixed(1)}h`;

      const resolvedRepo =
        topRepo ?? liveFaultRepos[0]?.id ?? selectedRepoId ?? state.repos[0]?.id ?? null;

      bins.push({
        idx: i,
        x: ((i + 0.5) / BINS) * PAST_X,
        pulsePrimary: b.commits,
        pulseSecondary: b.otel,
        faults: b.faults,
        milestone: b.milestone,
        milestoneTitle: b.milestoneTitle,
        crewProd: b.crewProd,
        crewRnd: b.crewRnd,
        crewProduct: b.crewProduct,
        crewCreative: b.crewCreative,
        zonesWest: b.zonesWest,
        zonesEast: b.zonesEast,
        otelOk: b.otelOk,
        otelSlow: b.otelSlow,
        otelErr: b.otelErr,
        selectedScore: b.selectedScore,
        dayIndex: null,
        topRepoId: resolvedRepo,
        timeLabel: agoLabel,
        label: agoLabel,
        detail:
          b.commits + b.otel + b.faults > 0
            ? `${b.commits}c · ${b.otel} otel${b.faults > 0 ? ` · ${b.faults}!` : ''}${
                b.sampleLabel ? ` — ${b.sampleLabel}` : ''
              }`
            : 'Quiet slice · 0 commits · 0 spans',
        healthPctVal: baseHealth,
        dirtyVal: state.topography.totalDirtyFiles,
      });
    }

    const totalHours = Math.max(1, Math.round(spanMs / 3600000));
    const lastBin = bins[bins.length - 1];

    return {
      mode: 'live' as const,
      bins,
      activeDayX: null as number | null,
      forecastWarn: liveFaultRepos.length > 0,
      forecastFocalRepo: liveFaultRepos[0]?.id ?? state.portfolio.highestRiskRepoId ?? null,
      forecastPressure: {
        prod: lastBin?.crewProd ?? baseProd,
        rnd: lastBin?.crewRnd ?? baseRnd,
        product: lastBin?.crewProduct ?? baseProduct,
        creative: lastBin?.crewCreative ?? baseCreative,
        west: lastBin?.zonesWest ?? state.topography.westCount,
        east: lastBin?.zonesEast ?? state.topography.eastCount,
        otelSpans: state.otel?.totalSpans ?? 0,
        dirty: state.topography.totalDirtyFiles,
        faults: liveFaultRepos.length,
        healthPct: baseHealth,
      },
      axisTicks: [
        { xPct: 0, label: `-${totalHours}h` },
        { xPct: 28.6, label: `-${Math.round((totalHours * 2) / 3)}h` },
        { xPct: 57.3, label: `-${Math.round(totalHours / 3)}h` },
        { xPct: PAST_PCT, label: 'NOW' },
        { xPct: 93, label: '+15m' },
        { xPct: 99, label: '+30m' },
      ],
    };
  }, [state, demoManifest, demoDayIndex, selectedRepoId]);

  // Build splines, single-fill anti-spaghetti hierarchy, cursor crests, spotlight, forecast & scale badge
  const visuals = useMemo(() => {
    const bins = model.bins;
    const xs = bins.map((b) => b.x);

    const maxPulsePrimary = Math.max(1, ...bins.map((b) => b.pulsePrimary));
    const maxPulseSecondary = Math.max(1, ...bins.map((b) => b.pulseSecondary));
    const maxFaults = Math.max(0, ...bins.map((b) => b.faults));
    const maxCrew = Math.max(
      1,
      ...bins.map((b) => Math.max(b.crewProd, b.crewRnd, b.crewProduct, b.crewCreative))
    );
    const maxZones = Math.max(1, ...bins.map((b) => Math.max(b.zonesWest, b.zonesEast)));
    const maxOtelOk = Math.max(1, ...bins.map((b) => b.otelOk));
    const maxOtelSlow = Math.max(1, ...bins.map((b) => b.otelSlow));
    const maxOtelErr = Math.max(0, ...bins.map((b) => b.otelErr));
    const maxSelected = Math.max(0, ...bins.map((b) => b.selectedScore));

    const curves: CurveSpec[] = [];
    let primaryYsForDiamonds: number[] | null = null;
    let zonesWestYs: number[] | null = null;

    // 1. Zones / R&D lens (West vs East)
    if (activeSet.has('zones')) {
      const westP = buildMonotoneSpline(
        xs,
        bins.map((b) => b.zonesWest),
        maxZones
      );
      const eastP = buildMonotoneSpline(
        xs,
        bins.map((b) => b.zonesEast),
        maxZones
      );
      if (westP) {
        zonesWestYs = westP.ys;
        curves.push({
          key: 'zones.west',
          lens: 'zones',
          isLead: true,
          paths: westP,
          color: isMulti ? '#4f7cc4' : '#38a3c7',
          strokeWidth: isMulti ? 1.8 : 2.0,
          soloFill: 0.15,
          dash: isMulti ? '6 2.5' : undefined,
          zOrder: 12,
        });
      }
      if (eastP) {
        curves.push({
          key: 'zones.east',
          lens: 'zones',
          isLead: false,
          paths: eastP,
          color: '#a490cf',
          strokeWidth: isMulti ? 1.9 : 2.0,
          soloFill: 0.15,
          zOrder: 14,
        });
      }
    }

    // 2. OTel lens (OK Spans + Slow/Latency Pressure + ERROR Spans)
    if (activeSet.has('otel')) {
      const okP = buildMonotoneSpline(
        xs,
        bins.map((b) => b.otelOk),
        maxOtelOk
      );
      const slowP = buildMonotoneSpline(
        xs,
        bins.map((b) => b.otelSlow),
        maxOtelSlow
      );
      const errP =
        maxOtelErr > 0
          ? buildMonotoneSpline(
              xs,
              bins.map((b) => b.otelErr),
              Math.max(1, maxOtelErr)
            )
          : null;

      if (okP) {
        curves.push({
          key: 'otel.ok',
          lens: 'otel',
          isLead: true,
          paths: okP,
          color: '#38a3c7',
          strokeWidth: isMulti ? 1.85 : 2.0,
          soloFill: 0.15,
          dash: isMulti ? '2 2.5' : undefined,
          zOrder: 18,
        });
      }
      if (slowP) {
        curves.push({
          key: 'otel.slow',
          lens: 'otel',
          isLead: false,
          paths: slowP,
          color: '#d99b38',
          strokeWidth: 1.85,
          soloFill: 0.14,
          dash: '4 2',
          zOrder: 20,
        });
      }
      if (errP) {
        curves.push({
          key: 'otel.err',
          lens: 'otel',
          isLead: false,
          paths: errP,
          color: '#e5484d',
          strokeWidth: isMulti ? 1.95 : 2.1,
          soloFill: 0.14,
          zOrder: 22,
        });
      }
    }

    // 3. Crew lens (Production Line, R&D Lab, Product/SDK, Creative/Leases)
    if (activeSet.has('crew')) {
      const creativeP = buildMonotoneSpline(
        xs,
        bins.map((b) => b.crewCreative),
        maxCrew
      );
      const productP = buildMonotoneSpline(
        xs,
        bins.map((b) => b.crewProduct),
        maxCrew
      );
      const rndP = buildMonotoneSpline(
        xs,
        bins.map((b) => b.crewRnd),
        maxCrew
      );
      const prodP = buildMonotoneSpline(
        xs,
        bins.map((b) => b.crewProd),
        maxCrew
      );

      if (creativeP) {
        curves.push({
          key: 'crew.creative',
          lens: 'crew',
          isLead: false,
          paths: creativeP,
          color: '#67d3ea',
          strokeWidth: 1.8,
          soloFill: 0,
          dash: '4 3',
          zOrder: 24,
        });
      }
      if (productP) {
        curves.push({
          key: 'crew.product',
          lens: 'crew',
          isLead: false,
          paths: productP,
          color: '#4ea8a1',
          strokeWidth: isMulti ? 1.8 : 1.9,
          soloFill: 0.14,
          zOrder: 26,
        });
      }
      if (rndP) {
        curves.push({
          key: 'crew.rnd',
          lens: 'crew',
          isLead: false,
          paths: rndP,
          color: '#d99b38',
          strokeWidth: isMulti ? 1.85 : 2.0,
          soloFill: 0.14,
          zOrder: 28,
        });
      }
      if (prodP) {
        curves.push({
          key: 'crew.prod',
          lens: 'crew',
          isLead: true,
          paths: prodP,
          color: '#38a3c7',
          strokeWidth: isMulti ? 1.85 : 2.0,
          soloFill: 0.15,
          zOrder: 30,
        });
      }
    }

    // 4. Pulse lens (Commits/Activity emerald + OTel/Flow cyan)
    if (activeSet.has('pulse')) {
      const skipRedundantOtelFlow = activeSet.has('otel');
      const otelP = !skipRedundantOtelFlow
        ? buildMonotoneSpline(
            xs,
            bins.map((b) => b.pulseSecondary),
            maxPulseSecondary
          )
        : null;
      const commitP = buildMonotoneSpline(
        xs,
        bins.map((b) => b.pulsePrimary),
        maxPulsePrimary
      );
      if (otelP) {
        curves.push({
          key: 'pulse.otel',
          lens: 'pulse',
          isLead: false,
          paths: otelP,
          color: '#38a3c7',
          strokeWidth: 1.8,
          soloFill: 0.14,
          dash: activeSet.has('crew') ? '4 2.5' : undefined,
          zOrder: 35,
        });
      }
      if (commitP) {
        primaryYsForDiamonds = commitP.ys;
        curves.push({
          key: 'pulse.commits',
          lens: 'pulse',
          isLead: true,
          paths: commitP,
          color: '#34a87e',
          strokeWidth: 2.0,
          soloFill: 0.16,
          zOrder: 40,
        });
      }
    }

    curves.sort((a, b) => a.zOrder - b.zOrder);

    // Anti-Spaghetti Single-Fill Discipline:
    // - Multi-lens overlay: STRICTLY ONE 0.10 area fill behind primary lead curve
    // - Solo lens: gentle 0.14–0.16 area fills
    const fillMap = new Map<string, number>();
    if (isMulti) {
      let leadCurve: CurveSpec | null = null;
      if (activeSet.has('pulse')) {
        leadCurve =
          curves.find((c) => c.key === 'pulse.commits') ??
          curves.find((c) => c.key === 'pulse.otel') ??
          null;
      }
      if (!leadCurve) {
        leadCurve =
          curves.find((c) => c.lens === primaryLens && c.isLead && c.soloFill > 0) ??
          curves.find((c) => c.lens === primaryLens && c.soloFill > 0) ??
          curves.find((c) => c.isLead && c.soloFill > 0) ??
          curves.find((c) => c.soloFill > 0) ??
          null;
      }
      if (leadCurve) {
        fillMap.set(leadCurve.key, 0.1);
      }
    } else {
      for (const c of curves) {
        if (c.soloFill > 0) {
          fillMap.set(c.key, c.soloFill);
        }
      }
    }

    // Selected-Repo Spotlight white dashed curve
    const spotlightSpline =
      selectedRepoId && maxSelected > 0
        ? buildMonotoneSpline(
            xs,
            bins.map((b) => b.selectedScore),
            maxSelected
          )
        : null;

    // Crest Y per bin for glowing hover scrub dot
    const cursorTopByBin = new Array<number>(bins.length).fill(PLOT_BOTTOM);
    for (let i = 0; i < bins.length; i++) {
      let minY = PLOT_BOTTOM;
      for (const c of curves) {
        const y = c.paths.ys[i];
        if (y !== undefined && y < minY) minY = y;
      }
      if (spotlightSpline && spotlightSpline.ys[i] < minY) {
        minY = spotlightSpline.ys[i];
      }
      cursorTopByBin[i] = minY;
    }

    // Deduped Sacred Red fault needles on pulse / otel
    const showFaultNeedles = (activeSet.has('pulse') || activeSet.has('otel')) && maxFaults > 0;
    const showDiamonds =
      detent !== 'compact' && (activeSet.has('pulse') || activeSet.has('zones'));
    const diamondYs = primaryYsForDiamonds ?? zonesWestYs;

    // Forecast gutter bars (86%..100%)
    const fp = model.forecastPressure;
    const fcMaxW = SVG_W - PAST_X - 16;
    const forecastBars: ForecastBarSpec[] = [];

    if (activeSet.has('crew')) {
      const crewMax = Math.max(1, fp.prod, fp.rnd, fp.product, fp.creative);
      const specs = [
        {
          key: 'fc-prod',
          val: fp.prod,
          y: 16,
          h: 14,
          color: '#38a3c7',
          fill: 'rgba(56, 163, 199, 0.18)',
          warn: false,
        },
        {
          key: 'fc-rnd',
          val: fp.rnd,
          y: 35,
          h: 14,
          color: '#d99b38',
          fill: 'rgba(217, 155, 56, 0.18)',
          warn: fp.faults > 0,
        },
        {
          key: 'fc-sdk',
          val: fp.product,
          y: 54,
          h: 14,
          color: '#4ea8a1',
          fill: 'rgba(78, 168, 161, 0.18)',
          warn: false,
        },
        {
          key: 'fc-creative',
          val: fp.creative,
          y: 73,
          h: 13,
          color: '#67d3ea',
          fill: 'rgba(103, 211, 234, 0.16)',
          warn: false,
        },
      ];
      for (const s of specs) {
        const ratio = clamp(s.val / crewMax, 0.25, 1.0);
        forecastBars.push({
          key: s.key,
          y: s.y,
          height: s.h,
          width: Math.max(24, ratio * fcMaxW),
          color: s.color,
          fill: s.fill,
          isWarn: s.warn,
          extendsBeyond: ratio > 0.85,
        });
      }
    } else if (activeSet.has('zones')) {
      const zMax = Math.max(1, fp.west, fp.east);
      const westCol = isMulti ? '#4f7cc4' : '#38a3c7';
      const westFill = isMulti ? 'rgba(79, 124, 196, 0.18)' : 'rgba(56, 163, 199, 0.18)';
      const wRatio = clamp(fp.west / zMax, 0.3, 1.0);
      const eRatio = clamp(fp.east / zMax, 0.3, 1.0);
      forecastBars.push(
        {
          key: 'fc-west',
          y: 26,
          height: 22,
          width: Math.max(28, wRatio * fcMaxW),
          color: westCol,
          fill: westFill,
          isWarn: false,
          extendsBeyond: wRatio > 0.85,
        },
        {
          key: 'fc-east',
          y: 56,
          height: 22,
          width: Math.max(28, eRatio * fcMaxW),
          color: '#a490cf',
          fill: 'rgba(164, 144, 207, 0.20)',
          isWarn: false,
          extendsBeyond: eRatio > 0.85,
        }
      );
    } else if (activeSet.has('otel')) {
      if (fp.faults > 0) {
        forecastBars.push(
          {
            key: 'fc-otel-err',
            y: 22,
            height: 22,
            width: fcMaxW * 0.9,
            color: '#e5484d',
            fill: 'rgba(229, 72, 77, 0.18)',
            isWarn: true,
            extendsBeyond: true,
          },
          {
            key: 'fc-otel-ok',
            y: 52,
            height: 22,
            width: fcMaxW * clamp(fp.otelSpans / 24, 0.45, 0.92),
            color: '#38a3c7',
            fill: 'rgba(56, 163, 199, 0.16)',
            isWarn: false,
            extendsBeyond: false,
          }
        );
      } else {
        forecastBars.push({
          key: 'fc-otel-steady',
          y: 34,
          height: 26,
          width: fcMaxW * 0.78,
          color: '#38a3c7',
          fill: 'rgba(56, 163, 199, 0.16)',
          isWarn: false,
          extendsBeyond: false,
        });
      }
    } else if (model.forecastWarn) {
      forecastBars.push(
        {
          key: 'fc-pulse-warn',
          y: 22,
          height: 22,
          width: fcMaxW * 0.92,
          color: '#d99b38',
          fill: 'rgba(217, 155, 56, 0.20)',
          isWarn: true,
          extendsBeyond: true,
        },
        {
          key: 'fc-pulse-flow',
          y: 52,
          height: 22,
          width: fcMaxW * 0.76,
          color: '#38a3c7',
          fill: 'rgba(56, 163, 199, 0.16)',
          isWarn: false,
          extendsBeyond: false,
        }
      );
    } else {
      forecastBars.push({
        key: 'fc-pulse-steady',
        y: 34,
        height: 26,
        width: fcMaxW * 0.78,
        color: '#38a3c7',
        fill: 'rgba(56, 163, 199, 0.15)',
        isWarn: false,
        extendsBeyond: false,
      });
    }

    // Compact Y-scale peak badge
    const scaleParts: string[] = [];
    if (activeSet.has('pulse')) {
      const peakP = Math.round(maxPulsePrimary);
      const peakO = Math.round(maxPulseSecondary);
      scaleParts.push(
        model.mode === 'demo'
          ? `${peakP} act · ${peakO} otel${maxFaults > 0 ? ` · ${maxFaults}!` : ''}`
          : `${peakP}c · ${peakO} otel${maxFaults > 0 ? ` · ${maxFaults}!` : ''}`
      );
    }
    if (activeSet.has('crew')) {
      scaleParts.push(`crew ${fmtShort(maxCrew)} max`);
    }
    if (activeSet.has('zones')) {
      const peakW = Math.round(Math.max(...bins.map((b) => b.zonesWest)));
      const peakE = Math.round(Math.max(...bins.map((b) => b.zonesEast)));
      scaleParts.push(`${peakW}W/${peakE}E`);
    }
    if (activeSet.has('otel')) {
      scaleParts.push(
        `otel ${Math.round(maxOtelOk)} ok${maxOtelErr > 0 ? ` · ${Math.round(maxOtelErr)} err` : ''}`
      );
    }

    return {
      curves,
      fillMap,
      spotlightSpline,
      cursorTopByBin,
      maxFaults,
      showFaultNeedles,
      showDiamonds,
      diamondYs,
      forecastBars,
      scaleCaption: `peak ${scaleParts.join(' · ')}`,
    };
  }, [model, activeSet, isMulti, primaryLens, selectedRepoId, detent]);

  const buildBinReadout = (bin: RiverBin): PulseScrubReadout => {
    const segments: RiverReadoutSegment[] = [];

    if (activeSet.has('pulse')) {
      segments.push({
        tone: 'em',
        text: model.mode === 'demo' ? `${bin.dirtyVal}D` : `${Math.round(bin.pulsePrimary)}c`,
      });
      if (!activeSet.has('otel')) {
        segments.push({ tone: 'cy', text: `${Math.round(bin.pulseSecondary)} otel` });
      }
      if (bin.faults > 0 && !activeSet.has('otel')) {
        segments.push({ tone: 'co', text: `${bin.faults}!` });
      }
    }

    if (activeSet.has('crew')) {
      segments.push({ tone: 'cy', text: `${fmtShort(bin.crewProd)} prod` });
      segments.push({ tone: 'am', text: `${fmtShort(bin.crewRnd)} r&d` });
      segments.push({ tone: 'tl', text: `${fmtShort(bin.crewProduct)} sdk` });
      if (!isMulti) {
        segments.push({ tone: 'sky', text: `${fmtShort(bin.crewCreative)} cr` });
      }
    }

    if (activeSet.has('zones')) {
      segments.push({
        tone: isMulti ? 'sap' : 'cy',
        text: `${Math.round(bin.zonesWest)}W`,
      });
      segments.push({ tone: 'vi', text: `${Math.round(bin.zonesEast)}E` });
    }

    if (activeSet.has('otel')) {
      segments.push({ tone: 'cy', text: `${Math.round(bin.otelOk)} ok` });
      segments.push({ tone: 'am', text: `${Math.round(bin.otelSlow)} slow` });
      if (bin.otelErr > 0) {
        segments.push({ tone: 'co', text: `${Math.round(bin.otelErr)} err` });
      }
    }

    return {
      label: bin.label,
      detail: bin.detail,
      isFault: bin.faults > 0,
      timeLabel: bin.timeLabel,
      segments,
      topRepoId: bin.topRepoId,
      milestoneText: bin.milestone ? bin.milestoneTitle : null,
      isForecast: false,
      hintText:
        model.mode === 'demo'
          ? 'drag to scrub'
          : bin.topRepoId
          ? `click → ${bin.topRepoId}`
          : undefined,
    };
  };

  const buildForecastReadout = (fcFrac: number): PulseScrubReadout => {
    const fp = model.forecastPressure;
    const aheadLabel =
      model.mode === 'demo'
        ? fcFrac < 0.5
          ? '+1d FORECAST'
          : '+2d FORECAST'
        : `+${Math.max(5, Math.round(fcFrac * 30))}m FORECAST`;

    const segments: RiverReadoutSegment[] = [];
    if (fp.faults > 0) {
      segments.push({ tone: 'co', text: `${fp.faults} active alert` });
    }
    if (fp.dirty > 0) {
      segments.push({ tone: 'am', text: `${fp.dirty}D pressure` });
    }
    segments.push({ tone: 'cy', text: `${fp.otelSpans} otel` });

    return {
      label: aheadLabel,
      detail: `${fp.faults > 0 ? `${fp.faults} alert · ` : ''}${fp.dirty}D · ${fp.otelSpans} otel`,
      isFault: fp.faults > 0,
      timeLabel: aheadLabel,
      segments,
      topRepoId: model.forecastFocalRepo,
      isForecast: true,
      hintText: model.forecastFocalRepo ? `click → ${model.forecastFocalRepo}` : undefined,
    };
  };

  // Refresh live readout if lenses change while hovering a bin
  useEffect(() => {
    if (!onScrubChange) return;
    if (inForecast) {
      onScrubChange(buildForecastReadout(0.5));
    } else if (hoverIdx !== null && model.bins[hoverIdx]) {
      onScrubChange(buildBinReadout(model.bins[hoverIdx]));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeLenses, model]);

  const hoveredPoint = useMemo(() => {
    if (hoverIdx !== null) return model.bins[hoverIdx] ?? null;
    if (model.mode === 'demo' && hoveredDayIndex !== null) {
      return model.bins[hoveredDayIndex * 4 + 1] ?? null;
    }
    return null;
  }, [hoverIdx, hoveredDayIndex, model]);

  const hoveredBandRect = useMemo(() => {
    if (model.mode !== 'demo' || !demoManifest) return null;
    const targetDay =
      hoveredPoint?.dayIndex !== null && hoveredPoint?.dayIndex !== undefined
        ? hoveredPoint.dayIndex
        : hoveredDayIndex;
    if (targetDay === null || targetDay === undefined) return null;
    const total = Math.max(1, demoManifest.days.length);
    const w = PAST_X / total;
    return { x: targetDay * w, width: w };
  }, [model.mode, demoManifest, hoveredPoint, hoveredDayIndex]);

  const getCachedRect = (el: HTMLDivElement): DOMRect => {
    if (plotRectRef.current && plotRectRef.current.width > 0) {
      return plotRectRef.current;
    }
    const rect = el.getBoundingClientRect();
    plotRectRef.current = rect;
    return rect;
  };

  const updateCrosshairDom = (relX: number, topPct: number, visible: boolean) => {
    const ch = crosshairRef.current;
    const dot = crestDotRef.current;
    if (!ch) return;
    if (!visible) {
      ch.style.display = 'none';
      return;
    }
    ch.style.display = 'block';
    ch.style.left = `${(clamp(relX, 0, 1) * 100).toFixed(2)}%`;
    if (dot) {
      dot.style.top = `${clamp(topPct, 8, 94).toFixed(1)}%`;
    }
  };

  const resolveRelX = (clientX: number, rect: DOMRect): number => {
    if (rect.width <= 0) return 0;
    return clamp((clientX - rect.left) / rect.width, 0, 1);
  };

  const resolveBinForRelX = (relX: number): RiverBin | null => {
    if (model.bins.length === 0) return null;
    const pastFrac = PAST_PCT / 100;
    const ratio = clamp(relX / pastFrac, 0, 0.999999);
    const idx = clamp(Math.floor(ratio * model.bins.length), 0, model.bins.length - 1);
    return model.bins[idx] ?? null;
  };

  const handlePointerEnter = (e: React.PointerEvent<HTMLDivElement>) => {
    plotRectRef.current = e.currentTarget.getBoundingClientRect();
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const rect = getCachedRect(e.currentTarget);
    if (rect.width <= 0 || model.bins.length === 0) return;

    const relX = resolveRelX(e.clientX, rect);
    const pastFrac = PAST_PCT / 100;

    if (relX <= pastFrac || draggingRef.current) {
      const clampedRel = Math.min(relX, pastFrac);
      const bin = resolveBinForRelX(clampedRel);
      if (!bin) return;

      const crestY = visuals.cursorTopByBin[bin.idx] ?? 50;
      updateCrosshairDom(clampedRel, crestY, true);

      if (lastEmittedBinRef.current !== bin.idx || lastEmittedForecastRef.current !== -1) {
        lastEmittedBinRef.current = bin.idx;
        lastEmittedForecastRef.current = -1;
        setInForecast(false);
        setHoverIdx(bin.idx);
        if (model.mode === 'demo' && bin.dayIndex !== null) {
          onHoverDay?.(bin.dayIndex);
        }
        onHoverRepo?.(bin.topRepoId ?? null);
        onScrubChange?.(buildBinReadout(bin));
      }

      if (draggingRef.current && model.mode === 'demo' && bin.dayIndex !== null && onSelectDay) {
        if (lastDraggedDayRef.current !== bin.dayIndex) {
          lastDraggedDayRef.current = bin.dayIndex;
          onSelectDay(bin.dayIndex);
        }
      }
    } else {
      const fcFrac = clamp((relX - pastFrac) / (1 - pastFrac), 0, 1);
      const fcBucket = Math.min(3, Math.floor(fcFrac * 4));
      updateCrosshairDom(relX, 46, true);

      if (lastEmittedForecastRef.current !== fcBucket) {
        lastEmittedForecastRef.current = fcBucket;
        lastEmittedBinRef.current = -1;
        setInForecast(true);
        setHoverIdx(null);
        onHoverDay?.(null);
        onHoverRepo?.(model.forecastFocalRepo ?? null);
        onScrubChange?.(buildForecastReadout(fcFrac));
      }
    }
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    if ((e.target as HTMLElement | null)?.closest('.pulse-diamond')) return;

    const rect = e.currentTarget.getBoundingClientRect();
    plotRectRef.current = rect;
    const relX = resolveRelX(e.clientX, rect);
    const pastFrac = PAST_PCT / 100;

    if (relX > pastFrac) {
      if (model.forecastFocalRepo) {
        onFocusRepo(model.forecastFocalRepo);
      }
      return;
    }

    const bin = resolveBinForRelX(relX);
    if (!bin) return;

    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Ignore synthetic pointer events
    }
    draggingRef.current = true;
    setIsDragging(true);

    const crestY = visuals.cursorTopByBin[bin.idx] ?? 50;
    updateCrosshairDom(relX, crestY, true);
    lastEmittedBinRef.current = bin.idx;
    lastEmittedForecastRef.current = -1;
    setInForecast(false);
    setHoverIdx(bin.idx);
    onHoverRepo?.(bin.topRepoId ?? null);
    onScrubChange?.(buildBinReadout(bin));

    if (model.mode === 'demo' && bin.dayIndex !== null && onSelectDay) {
      lastDraggedDayRef.current = bin.dayIndex;
      onHoverDay?.(bin.dayIndex);
      onSelectDay(bin.dayIndex);
    } else if (bin.topRepoId) {
      onFocusRepo(bin.topRepoId);
    }
  };

  const finishDrag = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!draggingRef.current) return;
    draggingRef.current = false;
    lastDraggedDayRef.current = null;
    setIsDragging(false);
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
  };

  const handlePointerLeave = () => {
    if (draggingRef.current) return;
    lastEmittedBinRef.current = -1;
    lastEmittedForecastRef.current = -1;
    updateCrosshairDom(0, 50, false);
    setHoverIdx(null);
    setInForecast(false);
    onHoverDay?.(null);
    onHoverRepo?.(null);
    onScrubChange?.(null);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (model.mode !== 'demo' || !demoManifest) return;
    const total = demoManifest.days.length;
    if (total === 0) return;
    if (e.key === 'ArrowLeft') {
      e.preventDefault();
      if (onPrevDay) onPrevDay();
      else onSelectDay?.(Math.max(0, demoDayIndex - 1));
    } else if (e.key === 'ArrowRight') {
      e.preventDefault();
      if (onNextDay) onNextDay();
      else onSelectDay?.(Math.min(total - 1, demoDayIndex + 1));
    }
  };

  const faderLeftPct =
    model.activeDayX !== null ? (model.activeDayX / SVG_W) * 100 : (PAST_X / SVG_W) * 100;

  return (
    <div
      className={`pulse-waveform-wrap ${detent === 'compact' ? 'is-compact' : ''} ${
        isMulti ? 'is-multi-lens' : ''
      }`}
      data-testid="pulse-waveform"
      data-active-lenses={activeLenses.join(',')}
    >
      <div
        ref={plotRef}
        className={`pulse-plot-area ${isDragging ? 'is-dragging' : ''}`}
        onPointerEnter={handlePointerEnter}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={finishDrag}
        onPointerCancel={finishDrag}
        onPointerLeave={handlePointerLeave}
        onKeyDown={handleKeyDown}
        role="slider"
        aria-label="Multi-lens Fleet River waveform — hover to scrub and illuminate 3D peak beacon, click and drag to scrub history"
        aria-valuemin={1}
        aria-valuemax={demoManifest?.days.length ?? 14}
        aria-valuenow={demoDayIndex + 1}
        tabIndex={0}
      >
        <svg
          data-testid="river-timeline-svg"
          className="pulse-svg"
          viewBox={`0 0 ${SVG_W} ${SVG_H}`}
          preserveAspectRatio="none"
        >
          <defs>
            <pattern
              id="pulseForecastHatch"
              width="7"
              height="7"
              patternTransform="rotate(45 0 0)"
              patternUnits="userSpaceOnUse"
            >
              <line
                x1="0"
                y1="0"
                x2="0"
                y2="7"
                stroke="rgba(100, 126, 158, 0.20)"
                strokeWidth="1.4"
              />
            </pattern>
          </defs>

          {/* Horizontal and vertical observatory reference hairlines */}
          {[28, 52, 74].map((gy) => (
            <line
              key={`hg-${gy}`}
              x1="0"
              y1={gy}
              x2={PAST_X}
              y2={gy}
              stroke="rgba(35, 51, 75, 0.34)"
              strokeWidth="1"
              vectorEffect="non-scaling-stroke"
            />
          ))}
          {[215, 430, 645].map((gx) => (
            <line
              key={`vg-${gx}`}
              x1={gx}
              y1="0"
              x2={gx}
              y2={PLOT_BOTTOM}
              stroke="rgba(35, 51, 75, 0.34)"
              strokeWidth="1"
              vectorEffect="non-scaling-stroke"
            />
          ))}

          {/* Shaded diagonal-hatched future forecast gutter (86%..100%) */}
          <rect
            x={PAST_X}
            y="0"
            width={SVG_W - PAST_X}
            height={PLOT_BOTTOM}
            fill="url(#pulseForecastHatch)"
          />
          <line
            x1="930"
            y1="0"
            x2="930"
            y2={PLOT_BOTTOM}
            stroke="rgba(56, 163, 199, 0.20)"
            strokeWidth="1"
            vectorEffect="non-scaling-stroke"
          />

          {/* Active-lens dashed forecast projection bars */}
          {visuals.forecastBars.map((bar) => (
            <rect
              key={bar.key}
              x={PAST_X}
              y={bar.y}
              width={bar.width.toFixed(1)}
              height={bar.height}
              rx="2"
              fill={bar.fill}
              stroke={bar.color}
              strokeWidth="1.25"
              strokeDasharray="3 2"
              vectorEffect="non-scaling-stroke"
            />
          ))}

          {/* Baseline floor */}
          <line
            x1="0"
            y1={PLOT_BOTTOM}
            x2={SVG_W}
            y2={PLOT_BOTTOM}
            stroke="rgba(45, 66, 96, 0.72)"
            strokeWidth="1"
            vectorEffect="non-scaling-stroke"
          />

          {/* Anti-spaghetti area fills (strictly 1 soft 0.10 fill when multi-overlaid) */}
          {visuals.curves.map((c) => {
            const opacity = visuals.fillMap.get(c.key);
            if (!opacity) return null;
            return (
              <path
                key={`fill-${c.key}`}
                d={c.paths.areaD}
                fill={c.color}
                fillOpacity={opacity}
                stroke="none"
              />
            );
          })}

          {/* Crisp non-scaling-stroke monotone spline curves in z-order */}
          {visuals.curves.map((c) => (
            <path
              key={`line-${c.key}`}
              data-river-series={c.key}
              d={c.paths.lineD}
              fill="none"
              stroke={c.color}
              strokeWidth={c.strokeWidth}
              strokeDasharray={c.dash}
              strokeLinejoin="round"
              strokeLinecap="round"
              vectorEffect="non-scaling-stroke"
            />
          ))}

          {/* Sacred Red fault/breach needles with top T-caps (deduped across lenses) */}
          {visuals.showFaultNeedles &&
            model.bins.map((pt) => {
              if (pt.faults <= 0) return null;
              const denom = Math.max(1, visuals.maxFaults);
              const frac = Math.max(0.55, clamp(pt.faults / denom, 0, 1));
              const yTop = PLOT_BOTTOM - frac * PLOT_SPAN;
              return (
                <g key={`fault-${pt.idx}`} data-testid="pulse-fault-spike">
                  <line
                    x1={pt.x}
                    y1={PLOT_BOTTOM}
                    x2={pt.x}
                    y2={yTop}
                    stroke="#e5484d"
                    strokeWidth="2.1"
                    vectorEffect="non-scaling-stroke"
                  />
                  <line
                    x1={pt.x - 4}
                    y1={yTop}
                    x2={pt.x + 4}
                    y2={yTop}
                    stroke="#e5484d"
                    strokeWidth="2"
                    vectorEffect="non-scaling-stroke"
                  />
                </g>
              );
            })}

          {/* Selected-Repo Spotlight white dashed curve */}
          {visuals.spotlightSpline && (
            <path
              data-testid="pulse-spotlight-curve"
              d={visuals.spotlightSpline.lineD}
              fill="none"
              stroke="#e7effa"
              strokeWidth="1.6"
              strokeDasharray="3 2"
              strokeLinejoin="round"
              strokeLinecap="round"
              vectorEffect="non-scaling-stroke"
            />
          )}

          {/* Synchronized Hover Day Band linking Day ticks <-> Waveform <-> 3D Peak Beacon */}
          {hoveredBandRect && (
            <rect
              x={hoveredBandRect.x}
              y="0"
              width={hoveredBandRect.width}
              height={PLOT_BOTTOM}
              fill="rgba(56, 189, 248, 0.09)"
              stroke="rgba(103, 211, 234, 0.34)"
              strokeWidth="1"
              vectorEffect="non-scaling-stroke"
            />
          )}

          {/* Active Day Playhead hairline */}
          {model.activeDayX !== null && (
            <line
              x1={model.activeDayX}
              y1="2"
              x2={model.activeDayX}
              y2={PLOT_BOTTOM}
              stroke="#67d3ea"
              strokeOpacity="0.88"
              strokeWidth="1.45"
              vectorEffect="non-scaling-stroke"
            />
          )}

          {/* NOW / D14 vertical divider at 86% */}
          <line
            x1={PAST_X}
            y1="0"
            x2={PAST_X}
            y2={PLOT_BOTTOM}
            stroke="rgba(56, 163, 199, 0.78)"
            strokeWidth="1.4"
            vectorEffect="non-scaling-stroke"
          />
        </svg>

        {/* Zero-reflow vertical hover crosshair + glowing crest dot */}
        <div
          ref={crosshairRef}
          className="pulse-scrub-cursor"
          style={{ display: 'none' }}
          aria-hidden="true"
        >
          <span ref={crestDotRef} className="pulse-scrub-dot" />
        </div>

        {/* Forecast overflow arrow caps inside 86%..100% gutter */}
        {detent !== 'compact' &&
          visuals.forecastBars.map((bar) =>
            bar.extendsBeyond ? (
              <span
                key={`cap-${bar.key}`}
                className={`pulse-fc-cap mono ${bar.isWarn ? 'is-warn' : ''}`}
                style={{ top: `${(bar.y + bar.height * 0.5).toFixed(1)}%` }}
                aria-hidden="true"
              >
                →
              </span>
            ) : null
          )}

        {/* Sleek playhead handle marker aligned to active day */}
        <div
          className={`pulse-fader-handle ${isDragging ? 'is-dragging' : ''}`}
          data-testid="pulse-fader-handle"
          style={{ left: `${faderLeftPct.toFixed(2)}%` }}
          title="Drag left or right to scrub 3D terrain across Days 01–14"
          aria-hidden="true"
        >
          <span className="pulse-fader-grip" />
        </div>

        {/* Clickable Emerald Milestone Diamonds */}
        {visuals.showDiamonds &&
          visuals.diamondYs &&
          model.bins.map((pt, i) => {
            if (!pt.milestone) return null;
            const leftPct = (pt.x / SVG_W) * 100;
            const topPct = clamp(visuals.diamondYs?.[i] ?? 48, 12, 84);
            const isSel =
              selectedRepoId !== null &&
              pt.topRepoId !== null &&
              pt.topRepoId.toLowerCase() === selectedRepoId.toLowerCase();
            return (
              <button
                key={`ms-${pt.idx}`}
                type="button"
                className={`pulse-diamond ${isSel ? 'is-selected' : ''}`}
                style={{ left: `${leftPct.toFixed(2)}%`, top: `${topPct.toFixed(1)}%` }}
                title={`[MILESTONE] ${pt.milestoneTitle}`}
                aria-label={`Milestone: ${pt.milestoneTitle}`}
                onMouseEnter={() => onHoverRepo?.(pt.topRepoId ?? null)}
                onClick={(e) => {
                  e.stopPropagation();
                  if (model.mode === 'demo' && pt.dayIndex !== null && onSelectDay) {
                    onSelectDay(pt.dayIndex);
                  } else if (pt.topRepoId) {
                    onFocusRepo(pt.topRepoId);
                  }
                }}
              />
            );
          })}

        {/* Top-left Y-scale peak micro-badge */}
        <span className="pulse-scale-badge mono">{visuals.scaleCaption}</span>

        {/* Selected-Repo Spotlight pill */}
        {selectedRepoId && (
          <span
            className="pulse-spotlight-pill mono"
            data-testid="pulse-spotlight-pill"
            title={`White dashed spotlight curve highlights ${selectedRepoId} activity`}
          >
            Spotlight: {selectedRepoId}
            {!visuals.spotlightSpline ? ' · quiet' : ''}
          </span>
        )}
      </div>

      {/* Integrated Clickable D01..D14 X-Axis (demo mode) OR Time Ticks (live mode) */}
      {detent !== 'compact' &&
        (model.mode === 'demo' && demoManifest ? (
          <div
            className="pulse-axis-row is-demo-axis mono"
            role="group"
            aria-label="14-day historical timeline axis"
            onMouseLeave={() => {
              if (draggingRef.current) return;
              onHoverDay?.(null);
              onHoverRepo?.(null);
              onScrubChange?.(null);
            }}
          >
            <div className="pulse-day-grid">
              {demoManifest.days.map((day) => {
                const isActive = day.dayIndex === demoDayIndex;
                const isHovered = day.dayIndex === hoveredDayIndex;
                const hasFault = day.breachCount > 0 || day.activeFaultCount > 0;
                const dayCode = `D${String(day.dayNumber).padStart(2, '0')}`;
                const peakBin = model.bins[day.dayIndex * 4 + 1] ?? null;

                return (
                  <button
                    key={day.dayIndex}
                    type="button"
                    data-testid={`day-btn-${day.dayNumber}`}
                    data-day-index={day.dayIndex}
                    data-has-breach={hasFault ? 'true' : 'false'}
                    aria-pressed={isActive}
                    className={`pulse-day-tick ${isActive ? 'is-active' : ''} ${
                      isHovered ? 'is-hovered' : ''
                    } ${hasFault ? 'has-breach' : ''}`}
                    title={`${day.dateLabel} (${day.isoDate}) — ${day.headline} · ${day.healthPct}% hlth · ${day.dirtyFiles} dirty${
                      hasFault ? ` · ${day.breachCount} breach, ${day.activeFaultCount} fault` : ''
                    }`}
                    onClick={() => onSelectDay?.(day.dayIndex)}
                    onMouseEnter={() => {
                      onHoverDay?.(day.dayIndex);
                      onHoverRepo?.(day.focusRepoId ?? null);
                      if (peakBin) {
                        onScrubChange?.(buildBinReadout(peakBin));
                      }
                    }}
                    onFocus={() => {
                      onHoverDay?.(day.dayIndex);
                      onHoverRepo?.(day.focusRepoId ?? null);
                      if (peakBin) {
                        onScrubChange?.(buildBinReadout(peakBin));
                      }
                    }}
                    onBlur={() => {
                      onHoverDay?.(null);
                      onHoverRepo?.(null);
                      onScrubChange?.(null);
                    }}
                  >
                    <span className="pulse-day-label">{dayCode}</span>
                    {hasFault && (
                      <span
                        className="pulse-day-fault-dot"
                        data-testid="day-fault-dot"
                        aria-hidden="true"
                      />
                    )}
                  </button>
                );
              })}
            </div>
            <div className="pulse-fc-axis" aria-hidden="true">
              <span className="pulse-fc-tick">+1d</span>
              <span className="pulse-fc-tick is-end">+2d</span>
            </div>
          </div>
        ) : (
          <div className="pulse-axis-row mono" aria-hidden="true">
            {model.axisTicks.map((tick) => (
              <span
                key={tick.label}
                className={`pulse-axis-tick ${tick.label === 'NOW' ? 'is-now' : ''}`}
                style={{ left: `${tick.xPct}%` }}
              >
                {tick.label}
              </span>
            ))}
          </div>
        ))}
    </div>
  );
}
