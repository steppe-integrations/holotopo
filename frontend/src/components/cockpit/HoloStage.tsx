import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { HoloTerrainEngine } from '../../engine/holoTerrainEngine';
import type { ReticleState } from '../../engine/holoTerrainEngine';
import type { PileKind } from '../../engine/terrainMath';
import type {
  DemoTimelineDay,
  DrapeMode,
  HudState,
  RepoTelemetry,
  ThemeMode,
  TopographyFilter,
} from '../../types';
import { formatSpeed } from '../../utils/traceTheatre';
import type {
  TracePlaybackSpeed,
  TraceSourceFilter,
  TraceTheatreHop,
  TraceTimeWindow,
} from '../../utils/traceTheatre';

export interface HoloStageHandle {
  flyToRepo: (repoId: string, closeUp?: boolean) => void;
  toggleCloseUp: (repoId: string | null) => void;
  resetCamera: () => void;
  setHoverBeaconRepoId: (repoId: string | null) => void;
}

interface HoloStageProps {
  state: HudState | null;
  online: boolean;
  offlineReason: string | null;
  drapeMode: DrapeMode;
  filterMode: TopographyFilter;
  showLinks: boolean;
  traceActive: boolean;
  ambientTraceActive?: boolean;
  traceHops: TraceTheatreHop[];
  traceStepIndex: number;
  tracePaused: boolean;
  traceSpeed: TracePlaybackSpeed;
  traceSourceFilter: TraceSourceFilter;
  traceTimeWindow: TraceTimeWindow;
  selectedRepo: RepoTelemetry | null;
  inspectingRepo: boolean;
  mode3am: boolean;
  theme: ThemeMode;
  textScale?: number;
  obsMode?: boolean;
  showRail?: boolean;
  riverCollapsed?: boolean;
  isStaticDemo?: boolean;
  activeDemoDay?: DemoTimelineDay | null;
  isLatestDemoDay?: boolean;
  stageHandleRef: React.MutableRefObject<HoloStageHandle | null>;
  onSetFilter: (filter: TopographyFilter) => void;
  onSetTraceSourceFilter: (src: TraceSourceFilter) => void;
  onSetTraceTimeWindow: (win: TraceTimeWindow) => void;
  onTraceStepAdvance: (nextIndex: number) => void;
  onClickTraceArc?: (hopIndex: number) => void;
  onSelectRepo: (repoId: string, pileKind?: PileKind) => void;
  onDoubleClickRepo: (repoId: string) => void;
  onRetryTelemetry: () => void;
  onOpenRail?: () => void;
  onJumpLatestDay?: () => void;
}

const STAGE_FILTERS: Array<{ id: TopographyFilter; label: string; title: string }> = [
  { id: 'all', label: 'ALL', title: 'Show all workspace peaks across all 4 zones' },
  {
    id: 'breached',
    label: 'ALERTS',
    title: 'Focus repositories with active faults, breaches, or OTLP errors',
  },
  { id: 'ontology', label: 'PROD', title: 'Focus West governed Production & Product zones' },
  { id: 'rnd', label: 'R&D', title: 'Focus East R&D Lab & Creative Space zones' },
];

const TRACE_WINDOWS: Array<{ id: TraceTimeWindow; label: string }> = [
  { id: '24h', label: '24h' },
  { id: '7d', label: '7d' },
  { id: 'all', label: 'ALL' },
];

const TRACE_SOURCES: Array<{ id: TraceSourceFilter; label: string }> = [
  { id: 'all', label: 'ALL' },
  { id: 'otel', label: 'OTEL' },
  { id: 'git_ms', label: 'GIT + MS' },
  { id: 'errors', label: 'ERRORS' },
];

function RewindIcon() {
  return (
    <svg
      className="rewind-icon-svg"
      viewBox="0 0 12 12"
      width="12"
      height="12"
      fill="currentColor"
      aria-hidden="true"
    >
      <path d="M6.2 2.2 1.4 6l4.8 3.8V2.2Zm4.6 0L6 6l4.8 3.8V2.2Z" />
    </svg>
  );
}

export function HoloStage({
  state,
  online,
  offlineReason,
  drapeMode,
  filterMode,
  showLinks,
  traceActive,
  ambientTraceActive = false,
  traceHops,
  traceStepIndex,
  tracePaused,
  traceSpeed,
  traceSourceFilter,
  traceTimeWindow,
  selectedRepo,
  inspectingRepo,
  mode3am,
  theme,
  textScale = 1.0,
  obsMode = false,
  showRail = true,
  riverCollapsed = false,
  isStaticDemo = false,
  activeDemoDay = null,
  isLatestDemoDay = true,
  stageHandleRef,
  onSetFilter,
  onSetTraceSourceFilter,
  onSetTraceTimeWindow,
  onTraceStepAdvance,
  onClickTraceArc,
  onSelectRepo,
  onDoubleClickRepo,
  onRetryTelemetry,
  onOpenRail,
  onJumpLatestDay,
}: HoloStageProps) {
  const stageRef = useRef<HTMLDivElement | null>(null);
  const glRef = useRef<HTMLCanvasElement | null>(null);
  const hudRef = useRef<HTMLCanvasElement | null>(null);
  const reticleRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<HoloTerrainEngine | null>(null);

  const [reticle, setReticle] = useState<ReticleState>({
    visible: false,
    x: 0,
    y: 0,
    l1: '',
    l2: '',
  });
  const [reticlePos, setReticlePos] = useState<{ left: number; top: number }>({
    left: 12,
    top: 12,
  });

  const onSelectRef = useRef(onSelectRepo);
  onSelectRef.current = onSelectRepo;
  const onDoubleClickRef = useRef(onDoubleClickRepo);
  onDoubleClickRef.current = onDoubleClickRepo;
  const onAdvanceRef = useRef(onTraceStepAdvance);
  onAdvanceRef.current = onTraceStepAdvance;
  const onClickArcRef = useRef(onClickTraceArc);
  onClickArcRef.current = onClickTraceArc;

  const syncUiObstacles = useCallback(() => {
    const stageEl = stageRef.current;
    const hudEl = hudRef.current;
    const engine = engineRef.current;
    if (!stageEl || !hudEl || !engine) return;

    const hudRect = hudEl.getBoundingClientRect();
    if (hudRect.width <= 0 || hudRect.height <= 0) return;

    const nodes = stageEl.querySelectorAll<HTMLElement>(
      '.stage-overlay-tl, .stage-timeshift-banner, .stage-trace-strip, .stage-rail-reopen-btn'
    );
    const rects: Array<{ x: number; y: number; w: number; h: number }> = [];
    const pad = 4;
    nodes.forEach((el) => {
      const r = el.getBoundingClientRect();
      if (r.width <= 0 || r.height <= 0) return;
      rects.push({
        x: Math.max(0, r.left - hudRect.left - pad),
        y: Math.max(0, r.top - hudRect.top - pad),
        w: r.width + pad * 2,
        h: r.height + pad * 2,
      });
    });
    engine.setUiObstacles(rects);
  }, []);

  useEffect(() => {
    const glCanvas = glRef.current;
    const hudCanvas = hudRef.current;
    if (!glCanvas || !hudCanvas) return;

    const engine = new HoloTerrainEngine(glCanvas, hudCanvas, {
      onSelectRepo: (repoId, pileKind) => onSelectRef.current(repoId, pileKind),
      onDoubleClickRepo: (repoId) => onDoubleClickRef.current(repoId),
      onHoverReticle: (r) => setReticle(r),
      onTraceStepAdvance: (nextIdx) => onAdvanceRef.current(nextIdx),
      onClickTraceArc: (hopIdx) => onClickArcRef.current?.(hopIdx),
    });
    engineRef.current = engine;
    engine.setTextScale(textScale);
    stageHandleRef.current = {
      flyToRepo: (repoId, closeUp) => engine.flyToRepo(repoId, closeUp),
      toggleCloseUp: (repoId) => engine.toggleCloseUp(repoId),
      resetCamera: () => engine.resetCamera(),
      setHoverBeaconRepoId: (repoId) => engine.setHoverBeaconRepoId(repoId),
    };
    window.requestAnimationFrame(() => syncUiObstacles());

    return () => {
      stageHandleRef.current = null;
      engine.destroy();
      engineRef.current = null;
    };
  }, [stageHandleRef, syncUiObstacles]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    engineRef.current?.setTextScale(textScale);
    window.requestAnimationFrame(() => syncUiObstacles());
  }, [textScale, syncUiObstacles]);

  // Keep 3D nameplate collision solver synced with live DOM stage overlays
  useLayoutEffect(() => {
    syncUiObstacles();
    const stageEl = stageRef.current;
    if (!stageEl || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(() => syncUiObstacles());
    ro.observe(stageEl);
    stageEl
      .querySelectorAll<HTMLElement>(
        '.stage-overlay-tl, .stage-timeshift-banner, .stage-trace-strip, .stage-rail-reopen-btn'
      )
      .forEach((el) => ro.observe(el));
    return () => ro.disconnect();
  }, [
    syncUiObstacles,
    online,
    obsMode,
    showRail,
    riverCollapsed,
    traceActive,
    inspectingRepo,
    selectedRepo?.id,
    filterMode,
    isLatestDemoDay,
    textScale,
  ]);

  useEffect(() => {
    if (!engineRef.current || !state) return;
    engineRef.current.update({
      repos: state.repos,
      lineageLinks: state.lineageLinks,
      similarityLinks: state.similarityLinks,
      topography: state.topography,
      drapeMode,
      filterMode,
      showLinks,
      traceTheatre: {
        active: traceActive,
        ambientActive: ambientTraceActive,
        hops: traceHops,
        stepIndex: traceStepIndex,
        paused: tracePaused,
        speed: traceSpeed,
      },
      selectedRepoId: inspectingRepo && selectedRepo ? selectedRepo.id : null,
      textScale,
      mode3am,
      theme,
    });
  }, [
    state,
    drapeMode,
    filterMode,
    showLinks,
    traceActive,
    ambientTraceActive,
    traceHops,
    traceStepIndex,
    tracePaused,
    traceSpeed,
    inspectingRepo,
    selectedRepo,
    textScale,
    mode3am,
    theme,
  ]);

  // Edge-safe, zero-truncation hover reticle placement using real DOM dimensions
  useLayoutEffect(() => {
    if (!reticle.visible || !stageRef.current || !reticleRef.current) return;
    const stageW = stageRef.current.clientWidth;
    const stageH = stageRef.current.clientHeight;
    const rw = reticleRef.current.offsetWidth;
    const rh = reticleRef.current.offsetHeight;
    const margin = 12;

    let left = reticle.x + 16;
    if (left + rw > stageW - margin) {
      left = reticle.x - rw - 16;
    }
    left = Math.max(margin, Math.min(Math.max(margin, stageW - rw - margin), left));

    let top = reticle.y - rh - 14;
    if (top < margin) {
      top = reticle.y + 18;
    }
    top = Math.max(margin, Math.min(Math.max(margin, stageH - rh - margin), top));

    setReticlePos({ left: Math.round(left), top: Math.round(top) });
  }, [reticle, textScale]);

  const safeIdx =
    traceHops.length > 0 ? Math.max(0, Math.min(traceHops.length - 1, traceStepIndex)) : 0;
  const activeHop = traceHops[safeIdx] ?? null;

  const totalPeaks = state?.repos.length ?? 0;
  const alertCount = state
    ? state.repos.filter(
        (r) => r.hasCriticalBreach || r.activeFaults.length > 0 || r.otel.errorCount > 0
      ).length
    : 0;
  const visiblePeaks = state
    ? state.repos.filter((r) => {
        if (filterMode === 'breached') {
          return r.hasCriticalBreach || r.activeFaults.length > 0 || r.otel.errorCount > 0;
        }
        if (filterMode === 'ontology') return r.governanceSide === 'ontology';
        if (filterMode === 'rnd') return r.governanceSide !== 'ontology';
        return true;
      }).length
    : 0;

  return (
    <div
      ref={stageRef}
      className="holo-stage"
      data-testid="holo-stage"
      onContextMenu={(e) => e.preventDefault()}
    >
      {/* Inline Top-Left Stage Bar: Trace Theatre Filters OR Topography Inline Filter Bar */}
      {!obsMode && traceActive ? (
        <div className="stage-overlay-tl stage-trace-strip" data-testid="stage-trace-bar">
          <span className="stage-label trace-stage-label">TRACE THEATRE</span>

          <div className="filter-group" role="group" aria-label="Trace time window">
            {TRACE_WINDOWS.map((w) => (
              <button
                key={w.id}
                type="button"
                data-testid={`trace-win-${w.id}`}
                className={`ui-fam-a filter-pill ${
                  traceTimeWindow === w.id ? 'active is-active' : ''
                }`}
                onClick={() => onSetTraceTimeWindow(w.id)}
              >
                {w.label}
              </button>
            ))}
          </div>

          <div className="filter-group" role="group" aria-label="Trace source filter">
            {TRACE_SOURCES.map((s) => (
              <button
                key={s.id}
                type="button"
                data-testid={`trace-src-${s.id}`}
                className={`ui-fam-a filter-pill ${
                  traceSourceFilter === s.id ? 'active is-active' : ''
                }`}
                onClick={() => onSetTraceSourceFilter(s.id)}
              >
                {s.label}
              </button>
            ))}
          </div>

          <span
            className="stage-meta mono"
            data-testid="trace-theatre-meta"
          >
            {online && traceHops.length > 0 && activeHop
              ? `HOP ${safeIdx + 1}/${traceHops.length} · ${formatSpeed(traceSpeed)} ${
                  tracePaused ? 'PAUSED' : 'PLAYING'
                } · ${activeHop.repoId}`
              : '0 HOPS MATCHED'}
          </span>
        </div>
      ) : !obsMode ? (
        <div className="stage-overlay-tl" data-testid="stage-filter-bar">
          <span className="stage-label">TOPOGRAPHY</span>

          <div className="filter-group" role="group" aria-label="Topography filter">
            {STAGE_FILTERS.map((f) => (
              <button
                key={f.id}
                type="button"
                data-testid={`filter-${f.id}`}
                data-filter={f.id}
                aria-pressed={filterMode === f.id}
                className={`filter-pill ${filterMode === f.id ? 'active' : ''}`}
                onClick={() => onSetFilter(f.id)}
                title={f.title}
              >
                {f.label}
              </button>
            ))}
          </div>

          <span className="stage-meta mono" data-testid="stage-summary-meta">
            {online && state
              ? `${
                  filterMode === 'all' ? `${totalPeaks}` : `${visiblePeaks}/${totalPeaks}`
                } peaks · ${alertCount} ${alertCount === 1 ? 'alert' : 'alerts'}`
              : 'ctx ?'}
          </span>
        </div>
      ) : null}

      {/* Sleek Quiet Top-Right Tab to Re-Open Right Radar Rail When Collapsed */}
      {online && !obsMode && !showRail && onOpenRail && (
        <button
          type="button"
          className="ui-fam-a stage-rail-reopen-btn"
          data-testid="stage-open-radar-btn"
          onClick={onOpenRail}
          title="Expand Flow & Anomaly Radar panel"
        >
          <span aria-hidden="true">«</span>
          <span>Radar</span>
          {alertCount > 0 && <span className="stage-reopen-badge mono">{alertCount}</span>}
        </button>
      )}

      {/* Clean Rewind Anchor Pill (Days 01–13, clear below inline filter bar) */}
      {online &&
        !obsMode &&
        isStaticDemo &&
        activeDemoDay &&
        !isLatestDemoDay &&
        !traceActive && (
          <div
            className="stage-timeshift-banner"
            data-testid="timeshift-anchor"
            role="status"
          >
            <span className="timeshift-tag">
              <RewindIcon />
              <span>REWOUND</span>
            </span>
            <span className="timeshift-text">
              <strong>{activeDemoDay.dateLabel}</strong> — {activeDemoDay.headline}
            </span>
            {onJumpLatestDay && (
              <button
                type="button"
                className="ui-fam-a is-primary"
                data-testid="return-latest-day-btn"
                onClick={onJumpLatestDay}
              >
                Return to Live Day 14 →
              </button>
            )}
          </div>
        )}

      <canvas
        ref={glRef}
        id="holoGlCanvas"
        data-testid="holo-canvas"
        className="holo-canvas"
      />
      <canvas
        ref={hudRef}
        id="holoHudCanvas"
        data-testid="holo-hud-canvas"
        className="holo-hud-canvas"
      />

      {!online && (
        <div className="stage-offline-overlay">
          <div className="degraded-box">
            <div className="row-between">
              <strong>Honest Degraded Mode — Topography Telemetry Unavailable</strong>
              <span className="pill pill-warn">ctx ?</span>
            </div>
            <p className="muted small" style={{ margin: 0 }}>
              {offlineReason ??
                'Collector unreachable. HoloTopo never fabricates ONLINE state or coerces unknown health scores to 0%.'}
            </p>
            <div>
              <button type="button" className="ui-fam-a" onClick={onRetryTelemetry}>
                Retry Telemetry
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Unobtrusive single-line micro-hint on >= 1280px (leaves 3D sea floor completely clear) */}
      {!obsMode && (
        <div className="stage-hint-br" aria-hidden="true">
          Click peak · Dbl-click close-up · Drag orbit · Right-drag pan · 0 reset
        </div>
      )}

      {reticle.visible && (
        <div
          ref={reticleRef}
          className="hud-reticle"
          data-testid="hud-reticle"
          style={{ left: `${reticlePos.left}px`, top: `${reticlePos.top}px` }}
        >
          <div className="reticle-l1">{reticle.l1}</div>
          <div className="reticle-l2 mono">{reticle.l2}</div>
        </div>
      )}
    </div>
  );
}
