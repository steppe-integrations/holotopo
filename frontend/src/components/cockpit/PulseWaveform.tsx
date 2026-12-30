import { useMemo, useRef, useState } from 'react';
import type { DemoTimelineManifest, HudState, RiverDetent } from '../../types';

export interface PulseScrubReadout {
  label: string;
  detail: string;
  isFault: boolean;
}

interface PulseWaveformProps {
  state: HudState;
  demoManifest: DemoTimelineManifest | null;
  demoDayIndex: number;
  hoveredDayIndex?: number | null;
  detent: RiverDetent;
  selectedRepoId: string | null;
  onSelectDay?: (dayIndex: number) => void;
  onHoverDay?: (dayIndex: number | null) => void;
  onHoverRepo?: (repoId: string | null) => void;
  onFocusRepo: (repoId: string) => void;
  onScrubChange?: (readout: PulseScrubReadout | null) => void;
}

interface PulsePoint {
  idx: number;
  x: number;
  primary: number; // dirty churn / commits
  secondary: number; // OTel spans / trace rhythm
  faults: number;
  milestone: boolean;
  milestoneTitle: string;
  dayIndex: number | null;
  topRepoId: string | null;
  label: string;
  detail: string;
}

const SVG_W = 1000;
const SVG_H = 100;
const PAST_X = 860; // 86% history, 14% horizon/forecast gutter
const PLOT_TOP = 10;
const PLOT_BOTTOM = 94;
const PLOT_SPAN = PLOT_BOTTOM - PLOT_TOP;

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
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
): { lineD: string; areaD: string; ys: number[] } | null {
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

export function PulseWaveform({
  state,
  demoManifest,
  demoDayIndex,
  hoveredDayIndex = null,
  detent,
  selectedRepoId,
  onSelectDay,
  onHoverDay,
  onHoverRepo,
  onFocusRepo,
  onScrubChange,
}: PulseWaveformProps) {
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);
  const [isDragging, setIsDragging] = useState<boolean>(false);
  const draggingRef = useRef<boolean>(false);
  const lastDraggedDayRef = useRef<number | null>(null);

  const model = useMemo(() => {
    const points: PulsePoint[] = [];
    const isDemoTimeline = Boolean(demoManifest && demoManifest.days.length > 0);

    if (isDemoTimeline && demoManifest) {
      const days = demoManifest.days;
      const totalDays = days.length;
      const subPerDay = 4;
      const totalBins = totalDays * subPerDay;

      const envelopes = [0.22, 1.0, 0.52, 0.14];
      const otelEnv = [0.68, 0.96, 0.82, 0.62];

      for (let dIdx = 0; dIdx < totalDays; dIdx++) {
        const day = days[dIdx];
        const prevHops = dIdx > 0 ? days[dIdx - 1].traceHopCount : Math.max(0, day.traceHopCount - 4);
        const hopDelta = Math.max(1, day.traceHopCount - prevHops);
        const primaryMag = day.dirtyFiles + hopDelta * 2.2;
        const secondaryMag = day.otelSpans + hopDelta * 0.6;
        const totalFaults = day.breachCount + day.activeFaultCount;
        const milestone = isMilestoneDay(day.headline);
        const dayFocalRepo =
          day.focusRepoId ?? state.portfolio.highestRiskRepoId ?? state.repos[0]?.id ?? null;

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

          const currentDirty = state.topography.totalDirtyFiles;
          const dirtyDiff = day.dirtyFiles - currentDirty;
          const deltaText =
            day.dayIndex === demoDayIndex
              ? 'live 3D frame'
              : `${dirtyDiff > 0 ? `+${dirtyDiff}` : dirtyDiff}D vs active · drag to morph`;

          points.push({
            idx: binIdx,
            x,
            primary: primaryMag * envelopes[s],
            secondary: secondaryMag * otelEnv[s],
            faults: faultVal,
            milestone: isPeakSlot && milestone,
            milestoneTitle: `${day.dateLabel} · ${day.headline}`,
            dayIndex: day.dayIndex,
            topRepoId: dayFocalRepo,
            label: `${day.dateLabel}${dayFocalRepo ? ` · ${dayFocalRepo}` : ''}`,
            detail: `${day.headline} · ${day.dirtyFiles}D${
              totalFaults > 0
                ? ` · ${day.breachCount} br${
                    day.activeFaultCount > 0 ? `/${day.activeFaultCount} flt` : ''
                  }`
                : ` · ${day.healthPct}%`
            } (${deltaText})`,
          });
        }
      }

      const maxPrimary = Math.max(1, ...points.map((p) => p.primary));
      const maxSecondary = Math.max(1, ...points.map((p) => p.secondary));
      const maxFaults = Math.max(0, ...points.map((p) => p.faults));
      const activeDayX = ((clamp(demoDayIndex, 0, totalDays - 1) + 0.38) / totalDays) * PAST_X;
      const lastDay = days[days.length - 1];
      const forecastWarn = (lastDay?.breachCount ?? 0) > 0 || (lastDay?.activeFaultCount ?? 0) > 0;
      const peakDirty = Math.max(0, ...days.map((d) => d.dirtyFiles));
      const peakSpans = Math.max(0, ...days.map((d) => d.otelSpans));
      const totalFaultDays = days.filter((d) => d.breachCount > 0 || d.activeFaultCount > 0).length;

      return {
        mode: 'demo' as const,
        points,
        maxPrimary,
        maxSecondary,
        maxFaults,
        activeDayX,
        forecastWarn,
        scaleCaption: `peak ${peakDirty}D · ${peakSpans} spans · ${totalFaultDays} alert d`,
        axisTicks: [
          { xPct: 0, label: 'Day 01' },
          { xPct: 21.5, label: 'Day 04' },
          { xPct: 43, label: 'Day 08' },
          { xPct: 64.5, label: 'Day 11' },
          { xPct: 86, label: 'DAY 14' },
          { xPct: 93, label: '+1d' },
          { xPct: 99, label: '+2d' },
        ],
      };
    }

    // Live Local Mode -> bin real traceHops + recent OTel spans across 48 chronological buckets
    const BINS = 48;
    const hops = state.traceHops ?? [];
    const spans = state.otel?.recentSpans ?? [];

    const parsedTimes: number[] = [];
    for (const h of hops) {
      const t = Date.parse(h.timestamp);
      if (Number.isFinite(t)) parsedTimes.push(t);
    }
    for (const s of spans) {
      const t = Date.parse(s.startedAt);
      if (Number.isFinite(t)) parsedTimes.push(t);
    }

    const nowMs = parsedTimes.length > 0 ? Math.max(...parsedTimes) : Date.now();
    const minMs = parsedTimes.length > 0 ? Math.min(...parsedTimes) : nowMs - 6 * 3600 * 1000;
    const spanMs = Math.max(30 * 60 * 1000, nowMs - minMs);
    const winStartMs = nowMs - spanMs;
    const binMs = spanMs / BINS;

    const buckets = Array.from({ length: BINS }, (_, idx) => ({
      commits: 0,
      otel: 0,
      faults: 0,
      milestone: false,
      milestoneTitle: '',
      repoCounts: new Map<string, number>(),
      sampleLabel: '',
      startMs: winStartMs + idx * binMs,
    }));

    for (const h of hops) {
      const ts = Date.parse(h.timestamp);
      const bIdx = Number.isFinite(ts)
        ? clamp(Math.floor(((ts - winStartMs) / spanMs) * BINS), 0, BINS - 1)
        : BINS - 1;
      const b = buckets[bIdx];
      b.commits += 1;
      if (h.isMilestone) {
        b.milestone = true;
        b.milestoneTitle = `${h.repoId}: ${h.label}`;
      }
      if (h.severity === 'critical' || h.kind === 'fault') {
        b.faults += 1;
      }
      b.repoCounts.set(h.repoId, (b.repoCounts.get(h.repoId) ?? 0) + 1);
      if (!b.sampleLabel) b.sampleLabel = `${h.repoId} · ${h.label}`;
    }

    for (const s of spans) {
      const ts = Date.parse(s.startedAt);
      const bIdx = Number.isFinite(ts)
        ? clamp(Math.floor(((ts - winStartMs) / spanMs) * BINS), 0, BINS - 1)
        : BINS - 1;
      const b = buckets[bIdx];
      b.otel += 1;
      if (s.statusCode === 'ERROR') {
        b.faults += 1;
      }
      const rid = s.repoId ?? s.serviceName;
      if (rid) b.repoCounts.set(rid, (b.repoCounts.get(rid) ?? 0) + 1);
      if (!b.sampleLabel) b.sampleLabel = `${rid} · ${s.operation}`;
    }

    const liveFaultRepos = state.repos.filter(
      (r) => r.activeFaults.length > 0 || r.hasCriticalBreach || r.otel.errorCount > 0
    );
    if (liveFaultRepos.length > 0) {
      const nowB = buckets[BINS - 1];
      nowB.faults = Math.max(nowB.faults, liveFaultRepos.length);
      if (!nowB.sampleLabel) nowB.sampleLabel = `${liveFaultRepos[0].id} · active fault/breach`;
      nowB.repoCounts.set(
        liveFaultRepos[0].id,
        (nowB.repoCounts.get(liveFaultRepos[0].id) ?? 0) + 2
      );
    }

    for (let i = 0; i < BINS; i++) {
      const b = buckets[i];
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
        topRepo ??
        liveFaultRepos[0]?.id ??
        selectedRepoId ??
        state.repos[0]?.id ??
        null;

      points.push({
        idx: i,
        x: ((i + 0.5) / BINS) * PAST_X,
        primary: b.commits,
        secondary: b.otel,
        faults: b.faults,
        milestone: b.milestone,
        milestoneTitle: b.milestoneTitle,
        dayIndex: null,
        topRepoId: resolvedRepo,
        label: agoLabel,
        detail:
          b.commits + b.otel + b.faults > 0
            ? `${b.commits} commits · ${b.otel} spans${b.faults > 0 ? ` · ${b.faults}!` : ''}${
                b.sampleLabel ? ` — ${b.sampleLabel}` : ''
              }`
            : 'Quiet interval · 0 commits · 0 spans',
      });
    }

    const maxPrimary = Math.max(1, ...points.map((p) => p.primary));
    const maxSecondary = Math.max(1, ...points.map((p) => p.secondary));
    const maxFaults = Math.max(0, ...points.map((p) => p.faults));
    const totalHours = Math.max(1, Math.round(spanMs / 3600000));

    return {
      mode: 'live' as const,
      points,
      maxPrimary,
      maxSecondary,
      maxFaults,
      activeDayX: null as number | null,
      forecastWarn: liveFaultRepos.length > 0,
      scaleCaption: `peak ${maxPrimary}c · ${maxSecondary} otel${maxFaults > 0 ? ` · ${maxFaults}!` : ''}`,
      axisTicks: [
        { xPct: 0, label: `-${totalHours}h` },
        { xPct: 28.6, label: `-${Math.round((totalHours * 2) / 3)}h` },
        { xPct: 57.3, label: `-${Math.round(totalHours / 3)}h` },
        { xPct: 86, label: 'NOW' },
        { xPct: 93, label: '+15m' },
        { xPct: 99, label: '+30m' },
      ],
    };
  }, [state, demoManifest, demoDayIndex, selectedRepoId]);

  const xs = useMemo(() => model.points.map((p) => p.x), [model.points]);
  const primarySpline = useMemo(
    () =>
      buildMonotoneSpline(
        xs,
        model.points.map((p) => p.primary),
        model.maxPrimary
      ),
    [xs, model.points, model.maxPrimary]
  );
  const secondarySpline = useMemo(
    () =>
      buildMonotoneSpline(
        xs,
        model.points.map((p) => p.secondary),
        model.maxSecondary
      ),
    [xs, model.points, model.maxSecondary]
  );

  const hoveredPoint = useMemo(() => {
    if (hoverIdx !== null) return model.points[hoverIdx] ?? null;
    if (model.mode === 'demo' && hoveredDayIndex !== null) {
      return model.points[hoveredDayIndex * 4 + 1] ?? null;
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

  const resolvePointAtClientX = (clientX: number, rect: DOMRect): PulsePoint | null => {
    if (rect.width <= 0 || model.points.length === 0) return null;
    const fracX = clamp((clientX - rect.left) / rect.width, 0, 0.86);
    const ratio = fracX / 0.86;
    const idx = clamp(Math.floor(ratio * model.points.length), 0, model.points.length - 1);
    return model.points[idx] ?? null;
  };

  const applyHoverPoint = (pt: PulsePoint | null) => {
    if (!pt) return;
    setHoverIdx(pt.idx);
    if (model.mode === 'demo' && pt.dayIndex !== null) {
      onHoverDay?.(pt.dayIndex);
    }
    onHoverRepo?.(pt.topRepoId ?? null);
    onScrubChange?.({
      label: pt.label,
      detail: pt.detail,
      isFault: pt.faults > 0,
    });
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    if ((e.target as HTMLElement | null)?.closest('.pulse-diamond')) return;

    const rect = e.currentTarget.getBoundingClientRect();
    const pt = resolvePointAtClientX(e.clientX, rect);
    if (!pt) return;

    e.currentTarget.setPointerCapture(e.pointerId);
    draggingRef.current = true;
    setIsDragging(true);
    applyHoverPoint(pt);

    if (model.mode === 'demo' && pt.dayIndex !== null && onSelectDay) {
      lastDraggedDayRef.current = pt.dayIndex;
      onSelectDay(pt.dayIndex);
    } else if (pt.topRepoId) {
      onFocusRepo(pt.topRepoId);
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const pt = resolvePointAtClientX(e.clientX, rect);
    if (!pt) return;
    applyHoverPoint(pt);

    if (draggingRef.current && model.mode === 'demo' && pt.dayIndex !== null && onSelectDay) {
      if (lastDraggedDayRef.current !== pt.dayIndex) {
        lastDraggedDayRef.current = pt.dayIndex;
        onSelectDay(pt.dayIndex);
      }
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
    setHoverIdx(null);
    onHoverDay?.(null);
    onHoverRepo?.(null);
    onScrubChange?.(null);
  };

  const faderLeftPct =
    model.activeDayX !== null ? (model.activeDayX / SVG_W) * 100 : (PAST_X / SVG_W) * 100;

  return (
    <div
      className={`pulse-waveform-wrap ${detent === 'compact' ? 'is-compact' : ''}`}
      data-testid="pulse-waveform"
    >
      <div
        className={`pulse-plot-area ${isDragging ? 'is-dragging' : ''}`}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={finishDrag}
        onPointerCancel={finishDrag}
        onPointerLeave={handlePointerLeave}
        role="slider"
        aria-label="Physical Time-Machine Pulse waveform — hover to light 3D peak beacon, click and drag to time-travel"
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
            <linearGradient id="pulseEmeraldFill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#34a87e" stopOpacity="0.28" />
              <stop offset="100%" stopColor="#34a87e" stopOpacity="0.02" />
            </linearGradient>
            <linearGradient id="pulseCyanFill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#38a3c7" stopOpacity="0.14" />
              <stop offset="100%" stopColor="#38a3c7" stopOpacity="0.0" />
            </linearGradient>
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

          {/* Horizontal reference gridlines */}
          {[28, 52, 74].map((gy) => (
            <line
              key={gy}
              x1="0"
              y1={gy}
              x2={PAST_X}
              y2={gy}
              stroke="rgba(35, 51, 75, 0.42)"
              strokeWidth="1"
              vectorEffect="non-scaling-stroke"
            />
          ))}

          {/* Shaded diagonal-hatched future horizon gutter (86..100%) */}
          <rect
            x={PAST_X}
            y="0"
            width={SVG_W - PAST_X}
            height={PLOT_BOTTOM}
            fill="url(#pulseForecastHatch)"
          />
          <rect
            x={PAST_X}
            y={model.forecastWarn ? '28' : '42'}
            width={SVG_W - PAST_X - 18}
            height={model.forecastWarn ? '26' : '22'}
            rx="2"
            fill={model.forecastWarn ? 'rgba(217, 155, 56, 0.14)' : 'rgba(56, 163, 199, 0.12)'}
            stroke={model.forecastWarn ? 'rgba(217, 155, 56, 0.58)' : 'rgba(56, 163, 199, 0.46)'}
            strokeWidth="1.1"
            strokeDasharray="3 2"
            vectorEffect="non-scaling-stroke"
          />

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

          {/* Secondary Cyan OTel/Span spline (dashed/subtle) */}
          {secondarySpline && (
            <>
              <path d={secondarySpline.areaD} fill="url(#pulseCyanFill)" stroke="none" />
              <path
                d={secondarySpline.lineD}
                fill="none"
                stroke="#38a3c7"
                strokeOpacity="0.82"
                strokeWidth="1.45"
                strokeDasharray="4 2.5"
                strokeLinejoin="round"
                strokeLinecap="round"
                vectorEffect="non-scaling-stroke"
              />
            </>
          )}

          {/* Primary Glowing Emerald Activity/Churn spline */}
          {primarySpline && (
            <>
              <path d={primarySpline.areaD} fill="url(#pulseEmeraldFill)" stroke="none" />
              <path
                d={primarySpline.lineD}
                fill="none"
                stroke="#34d399"
                strokeWidth="2.1"
                strokeLinejoin="round"
                strokeLinecap="round"
                vectorEffect="non-scaling-stroke"
              />
            </>
          )}

          {/* Sacred Red (#e5484d) vertical fault/breach needles — STRICTLY on real faults/breaches */}
          {model.points.map((pt) => {
            if (pt.faults <= 0) return null;
            const denom = Math.max(1, model.maxFaults);
            const frac = Math.max(0.72, clamp(pt.faults / denom, 0, 1));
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

          {/* Synchronized Hover Day Band linking Day buttons <-> Waveform <-> 3D Terrain */}
          {hoveredBandRect && (
            <rect
              x={hoveredBandRect.x}
              y="0"
              width={hoveredBandRect.width}
              height={PLOT_BOTTOM}
              fill="rgba(56, 189, 248, 0.10)"
              stroke="rgba(103, 211, 234, 0.35)"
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
              strokeOpacity="0.92"
              strokeWidth="1.6"
              vectorEffect="non-scaling-stroke"
            />
          )}

          {/* NOW vertical divider at 86% */}
          <line
            x1={PAST_X}
            y1="0"
            x2={PAST_X}
            y2={PLOT_BOTTOM}
            stroke="rgba(103, 211, 234, 0.55)"
            strokeWidth="1.2"
            vectorEffect="non-scaling-stroke"
          />

          {/* Interactive Hover Crosshair */}
          {hoveredPoint && (
            <line
              x1={hoveredPoint.x}
              y1="0"
              x2={hoveredPoint.x}
              y2={PLOT_BOTTOM}
              stroke="rgba(231, 239, 250, 0.72)"
              strokeWidth="1.1"
              strokeDasharray="2 2"
              vectorEffect="non-scaling-stroke"
            />
          )}
        </svg>

        {/* Tactile draggable cyan Time Fader Handle perched on the active day hairline */}
        <div
          className={`pulse-fader-handle ${isDragging ? 'is-dragging' : ''}`}
          data-testid="pulse-fader-handle"
          style={{ left: `${faderLeftPct.toFixed(2)}%` }}
          title="Drag left or right to scrub 3D terrain across Days 01–14"
          aria-hidden="true"
        >
          <span className="pulse-fader-grip" />
        </div>

        {/* Emerald Milestone Diamonds positioned cleanly in percentage coordinates */}
        {detent !== 'compact' &&
          primarySpline &&
          model.points.map((pt, i) => {
            if (!pt.milestone) return null;
            const leftPct = (pt.x / SVG_W) * 100;
            const topPct = clamp(primarySpline.ys[i] ?? 48, 12, 84);
            return (
              <button
                key={`ms-${pt.idx}`}
                type="button"
                className="pulse-diamond"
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

        {/* Top-left scale micro-badge */}
        <span className="pulse-scale-badge mono">{model.scaleCaption}</span>

        {/* Live hover scrub floating tooltip (only when parent header does not already render onScrubChange) */}
        {hoveredPoint && !onScrubChange && (
          <div
            className={`pulse-scrub-tip mono ${hoveredPoint.faults > 0 ? 'is-fault' : ''}`}
            style={{
              left: `${clamp((hoveredPoint.x / SVG_W) * 100, 14, 74).toFixed(1)}%`,
            }}
          >
            <strong>{hoveredPoint.label}</strong>
            <span>{hoveredPoint.detail}</span>
          </div>
        )}
      </div>

      {/* Live mode compact X-axis time ticks */}
      {model.mode === 'live' && detent !== 'compact' && (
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
      )}
    </div>
  );
}
