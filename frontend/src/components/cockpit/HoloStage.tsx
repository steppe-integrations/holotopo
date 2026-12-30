import { useEffect, useRef, useState } from 'react';
import { HoloTerrainEngine } from '../../engine/holoTerrainEngine';
import type { ReticleState } from '../../engine/holoTerrainEngine';
import type { PileKind } from '../../engine/terrainMath';
import type {
  AppView,
  DemoTimelineDay,
  DrapeMode,
  HudState,
  InspectTier,
  RepoTelemetry,
  ThemeMode,
  TopographyFilter,
  TraceTier,
} from '../../types';
import { formatSpeed } from '../../utils/traceTheatre';
import type {
  TracePlaybackSpeed,
  TraceSourceFilter,
  TraceTheatreHop,
  TraceTimeWindow,
} from '../../utils/traceTheatre';
import { InfoPopover } from './InfoPopover';
import { PeakGlanceCard } from './PeakGlanceCard';
import { TraceRibbon } from './TraceRibbon';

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
  traceTier: TraceTier;
  inspectTier: InspectTier;
  ambientTraceActive?: boolean;
  traceHops: TraceTheatreHop[];
  traceStepIndex: number;
  tracePaused: boolean;
  traceSpeed: TracePlaybackSpeed;
  traceSourceFilter: TraceSourceFilter;
  traceTimeWindow: TraceTimeWindow;
  selectedRepo: RepoTelemetry | null;
  focusedPile?: PileKind | null;
  mode3am: boolean;
  theme: ThemeMode;
  textScale?: number;
  obsMode?: boolean;
  showRail?: boolean;
  showPulse?: boolean;
  isStaticDemo?: boolean;
  activeDemoDay?: DemoTimelineDay | null;
  isLatestDemoDay?: boolean;
  stageHandleRef: React.MutableRefObject<HoloStageHandle | null>;
  onSetFilter: (filter: TopographyFilter) => void;
  onSetTraceSourceFilter: (src: TraceSourceFilter) => void;
  onSetTraceTimeWindow: (win: TraceTimeWindow) => void;
  onTraceStepAdvance: (nextIndex: number) => void;
  onTracePrev: () => void;
  onTraceNext: () => void;
  onTraceTogglePause: () => void;
  onTraceCycleSpeed: () => void;
  onTraceJumpToHop: (index: number) => void;
  onClickTraceArc?: (hopIndex: number) => void;
  onExpandTraceRibbon: () => void;
  onCloseTraceRibbon: () => void;
  onSelectRepo: (repoId: string, pileKind?: PileKind) => void;
  onDoubleClickRepo: (repoId: string) => void;
  onExpandPeakGlance: () => void;
  onClosePeakGlance: () => void;
  onRetryTelemetry: () => void;
  onTogglePulse?: () => void;
  onToggleRail?: () => void;
  onJumpLatestDay?: () => void;
  onNavigate?: (view: AppView, query?: string) => void;
}

const FILTER_LABELS: Record<TopographyFilter, string> = {
  all: 'All',
  breached: 'Breached',
  ontology: 'Production',
  rnd: 'R&D',
};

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
  traceTier,
  inspectTier,
  ambientTraceActive = false,
  traceHops,
  traceStepIndex,
  tracePaused,
  traceSpeed,
  traceSourceFilter,
  traceTimeWindow,
  selectedRepo,
  focusedPile = null,
  mode3am,
  theme,
  textScale = 1.0,
  obsMode = false,
  showRail = false,
  showPulse = false,
  isStaticDemo = false,
  activeDemoDay = null,
  isLatestDemoDay = true,
  stageHandleRef,
  onSetFilter,
  onSetTraceSourceFilter,
  onSetTraceTimeWindow,
  onTraceStepAdvance,
  onTracePrev,
  onTraceNext,
  onTraceTogglePause,
  onTraceCycleSpeed,
  onTraceJumpToHop,
  onClickTraceArc,
  onExpandTraceRibbon,
  onCloseTraceRibbon,
  onSelectRepo,
  onDoubleClickRepo,
  onExpandPeakGlance,
  onClosePeakGlance,
  onRetryTelemetry,
  onTogglePulse,
  onToggleRail,
  onJumpLatestDay,
  onNavigate,
}: HoloStageProps) {
  const glRef = useRef<HTMLCanvasElement | null>(null);
  const hudRef = useRef<HTMLCanvasElement | null>(null);
  const engineRef = useRef<HoloTerrainEngine | null>(null);

  const [reticle, setReticle] = useState<ReticleState>({
    visible: false,
    x: 0,
    y: 0,
    l1: '',
    l2: '',
  });

  const onSelectRef = useRef(onSelectRepo);
  onSelectRef.current = onSelectRepo;
  const onDoubleClickRef = useRef(onDoubleClickRepo);
  onDoubleClickRef.current = onDoubleClickRepo;
  const onAdvanceRef = useRef(onTraceStepAdvance);
  onAdvanceRef.current = onTraceStepAdvance;
  const onClickArcRef = useRef(onClickTraceArc);
  onClickArcRef.current = onClickTraceArc;

  const traceVisualActive = traceTier !== 'ambient';
  const traceTheatreOpen = traceTier === 'theatre';
  const traceRibbonOpen = !obsMode && online && traceTier === 'ribbon' && traceHops.length > 0;
  const peakGlanceOpen =
    !obsMode &&
    online &&
    inspectTier === 'glance' &&
    selectedRepo !== null &&
    traceTier === 'ambient';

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

    return () => {
      stageHandleRef.current = null;
      engine.destroy();
      engineRef.current = null;
    };
  }, [stageHandleRef]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    engineRef.current?.setTextScale(textScale);
  }, [textScale]);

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
        active: traceVisualActive,
        ambientActive: ambientTraceActive,
        hops: traceHops,
        stepIndex: traceStepIndex,
        paused: tracePaused,
        speed: traceSpeed,
      },
      selectedRepoId:
        inspectTier !== 'none' && selectedRepo ? selectedRepo.id : null,
      textScale,
      mode3am,
      theme,
    });
  }, [
    state,
    drapeMode,
    filterMode,
    showLinks,
    traceVisualActive,
    ambientTraceActive,
    traceHops,
    traceStepIndex,
    tracePaused,
    traceSpeed,
    inspectTier,
    selectedRepo,
    textScale,
    mode3am,
    theme,
  ]);

  const safeIdx =
    traceHops.length > 0 ? Math.max(0, Math.min(traceHops.length - 1, traceStepIndex)) : 0;
  const activeHop = traceHops[safeIdx] ?? null;
  const alertCount = state
    ? state.repos.filter(
        (r) => r.hasCriticalBreach || r.activeFaults.length > 0 || r.otel.errorCount > 0
      ).length
    : 0;

  return (
    <div
      className="holo-stage"
      data-testid="holo-stage"
      onContextMenu={(e) => e.preventDefault()}
    >
      {/* Tier 2 Trace Theatre Filters (ONLY rendered in Tier 2 Trace Theatre) */}
      {traceTheatreOpen && (
        <div className="stage-overlay-tl">
          <span className="stage-label trace-stage-label">TRACE THEATRE</span>

          <div className="filter-group" role="group" aria-label="Trace time window">
            {TRACE_WINDOWS.map((w) => (
              <button
                key={w.id}
                type="button"
                data-testid={`trace-win-${w.id}`}
                className={`ui-fam-a filter-pill ${traceTimeWindow === w.id ? 'active is-active' : ''}`}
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
            className="ui-fam-b tip-left trace-theatre-meta"
            data-testid="trace-theatre-meta"
            data-tooltip="Active chronological hop position, playback speed, and target repository · Source: OTLP + Git Collector"
          >
            <span className="ui-fam-b-val">
              {online && traceHops.length > 0 && activeHop
                ? `HOP ${safeIdx + 1}/${traceHops.length} · ${formatSpeed(traceSpeed)} ${
                    tracePaused ? 'PAUSED' : 'PLAYING'
                  } · ${activeHop.repoId}`
                : '0 HOPS MATCHED'}
            </span>
          </span>
        </div>
      )}

      {/* Removable active filter chip (ONLY shown when filterMode !== 'all') */}
      {online && !obsMode && !traceTheatreOpen && filterMode !== 'all' && (
        <div className="active-filter-chip" data-testid="active-filter-chip">
          <span className="mono">Filter: {FILTER_LABELS[filterMode]}</span>
          <button
            type="button"
            className="ui-fam-c ui-fam-c-close"
            onClick={() => onSetFilter('all')}
            title="Clear topography filter"
            aria-label="Clear topography filter"
          >
            ×
          </button>
        </div>
      )}

      {/* Top-Center Rewind Anchor Pill (Days 01-13, zero TopBar overlap) */}
      {online && !obsMode && isStaticDemo && activeDemoDay && !isLatestDemoDay && !traceVisualActive && (
        <div
          className="stage-timeshift-banner"
          data-testid="timeshift-anchor"
          role="status"
        >
          <span className="timeshift-tag mono">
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

      {/* Tier 1 Soft Unfold: Floating Peak Glance Card (top-right, ~85% map open) */}
      {peakGlanceOpen && selectedRepo && (
        <PeakGlanceCard
          repo={selectedRepo}
          focusedPile={focusedPile}
          onExpandToMicroscope={onExpandPeakGlance}
          onClose={onClosePeakGlance}
          onToggleCloseUp={() => stageHandleRef.current?.toggleCloseUp(selectedRepo.id)}
          onNavigate={onNavigate}
        />
      )}

      {/* Tier 1 Soft Unfold: Floating Trace Ribbon (bottom-center, ~85% map open) */}
      {traceRibbonOpen && (
        <TraceRibbon
          hops={traceHops}
          stepIndex={safeIdx}
          paused={tracePaused}
          speed={traceSpeed}
          onPrev={onTracePrev}
          onNext={onTraceNext}
          onTogglePause={onTraceTogglePause}
          onCycleSpeed={onTraceCycleSpeed}
          onJumpToHop={onTraceJumpToHop}
          onExpandToTheatre={onExpandTraceRibbon}
          onClose={onCloseTraceRibbon}
          onNavigate={onNavigate}
        />
      )}

      {/* Tier 0 Command Dock (auto-hides whenever Tier 1 Trace Ribbon OR Tier 2 Pulse/TraceDeck is open) */}
      {online && !obsMode && state && !showPulse && traceTier === 'ambient' && (
        <div className="stage-floating-dock" data-testid="floating-stage-dock">
          {ambientTraceActive && activeHop && onClickTraceArc && (
            <button
              type="button"
              className={`ui-fam-a float-pill float-pill-trace ${
                activeHop.severity === 'error' ? 'is-sacred is-error' : ''
              }`}
              data-testid="ambient-trace-unpack-btn"
              onClick={() => onClickTraceArc(safeIdx)}
              title="Open Tier 1 Floating Trace Ribbon to scrub chronological hops without leaving the 3D map"
            >
              <span className="float-live-dot" aria-hidden="true" />
              <span className="mono float-pill-kicker">Live Trace</span>
              <span className="mono float-pill-sep" aria-hidden="true">
                ·
              </span>
              <span className="mono float-pill-route">
                {activeHop.isCrossRepo && activeHop.prevRepoId
                  ? `${activeHop.prevRepoId} → ${activeHop.repoId}`
                  : activeHop.repoId}
              </span>
              <span className="float-pill-cta">Recap</span>
            </button>
          )}

          {onTogglePulse && (
            <button
              type="button"
              className="ui-fam-a float-pill"
              data-testid="float-open-pulse-btn"
              onClick={onTogglePulse}
              title="Open Physical Time-Machine Pulse — hover spikes to light 3D peaks, drag across Days 01–14"
            >
              <span className="float-pill-label-row">
                <RewindIcon />
                <span>Time Scrub</span>
              </span>
              {activeDemoDay && (
                <>
                  <span className="mono float-pill-sep" aria-hidden="true">
                    ·
                  </span>
                  <span className="mono float-pill-sub">{activeDemoDay.dateLabel}</span>
                </>
              )}
            </button>
          )}

          {onToggleRail && !showRail && (
            <button
              type="button"
              className="ui-fam-a float-pill"
              data-testid="float-open-radar-btn"
              onClick={onToggleRail}
              title="Open Tier 2 Radar Watchlist & Factory Crew rail"
            >
              <span>Radar</span>
              <span className="mono float-pill-sep" aria-hidden="true">
                ·
              </span>
              {alertCount > 0 ? (
                <span className="float-alert-badge">{alertCount}!</span>
              ) : (
                <span className="mono float-pill-sub">{state.repos.length}</span>
              )}
            </button>
          )}

          <InfoPopover
            topicId="elevation"
            align="up-right"
            compact={true}
            inDock={true}
            onOpenFieldGuide={onNavigate}
          />
        </div>
      )}

      {reticle.visible && (
        <div
          className="hud-reticle"
          data-testid="hud-reticle"
          style={{ left: `${reticle.x}px`, top: `${reticle.y}px` }}
        >
          <div className="reticle-l1">{reticle.l1}</div>
          <div className="reticle-l2">{reticle.l2}</div>
        </div>
      )}
    </div>
  );
}
