import { useEffect, useRef, useState } from 'react';
import { HoloTerrainEngine } from '../../engine/holoTerrainEngine';
import type { ReticleState } from '../../engine/holoTerrainEngine';
import type { PileKind } from '../../engine/terrainMath';
import type {
  AppView,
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
import { InfoPopover } from './InfoPopover';

export interface HoloStageHandle {
  flyToRepo: (repoId: string, closeUp?: boolean) => void;
  toggleCloseUp: (repoId: string | null) => void;
  resetCamera: () => void;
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
  mode3am: boolean;
  theme: ThemeMode;
  showRail?: boolean;
  showPulse?: boolean;
  isStaticDemo?: boolean;
  activeDemoDay?: DemoTimelineDay | null;
  isLatestDemoDay?: boolean;
  briefingActive?: boolean;
  briefingStep?: number;
  stageHandleRef: React.MutableRefObject<HoloStageHandle | null>;
  onSetFilter: (filter: TopographyFilter) => void;
  onSetTraceSourceFilter: (src: TraceSourceFilter) => void;
  onSetTraceTimeWindow: (win: TraceTimeWindow) => void;
  onTraceStepAdvance: (nextIndex: number) => void;
  onClickTraceArc?: (hopIndex: number) => void;
  onSelectRepo: (repoId: string, pileKind?: PileKind) => void;
  onReturnOverview: () => void;
  onRetryTelemetry: () => void;
  onToggleBriefing?: () => void;
  onTogglePulse?: () => void;
  onToggleRail?: () => void;
  onJumpLatestDay?: () => void;
  onNavigate?: (view: AppView, query?: string) => void;
}

const FILTERS: Array<{ id: TopographyFilter; label: string }> = [
  { id: 'all', label: 'ALL' },
  { id: 'breached', label: 'BREACHED' },
  { id: 'ontology', label: 'ONTOLOGY' },
  { id: 'rnd', label: 'R&D' },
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
  mode3am,
  theme,
  showRail = false,
  showPulse = false,
  isStaticDemo = false,
  activeDemoDay = null,
  isLatestDemoDay = true,
  briefingActive = false,
  briefingStep = 0,
  stageHandleRef,
  onSetFilter,
  onSetTraceSourceFilter,
  onSetTraceTimeWindow,
  onTraceStepAdvance,
  onClickTraceArc,
  onSelectRepo,
  onReturnOverview,
  onRetryTelemetry,
  onToggleBriefing,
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
  const [webglActive, setWebglActive] = useState<boolean>(true);

  const onSelectRef = useRef(onSelectRepo);
  onSelectRef.current = onSelectRepo;
  const onAdvanceRef = useRef(onTraceStepAdvance);
  onAdvanceRef.current = onTraceStepAdvance;
  const onClickArcRef = useRef(onClickTraceArc);
  onClickArcRef.current = onClickTraceArc;

  useEffect(() => {
    const glCanvas = glRef.current;
    const hudCanvas = hudRef.current;
    if (!glCanvas || !hudCanvas) return;

    const engine = new HoloTerrainEngine(glCanvas, hudCanvas, {
      onSelectRepo: (repoId, pileKind) => onSelectRef.current(repoId, pileKind),
      onDoubleClickRepo: (repoId) => onSelectRef.current(repoId),
      onHoverReticle: (r) => setReticle(r),
      onTraceStepAdvance: (nextIdx) => onAdvanceRef.current(nextIdx),
      onClickTraceArc: (hopIdx) => onClickArcRef.current?.(hopIdx),
      onRendererStatus: (isGl2) => setWebglActive(isGl2),
    });
    engineRef.current = engine;
    stageHandleRef.current = {
      flyToRepo: (repoId, closeUp) => engine.flyToRepo(repoId, closeUp),
      toggleCloseUp: (repoId) => engine.toggleCloseUp(repoId),
      resetCamera: () => engine.resetCamera(),
    };

    return () => {
      stageHandleRef.current = null;
      engine.destroy();
      engineRef.current = null;
    };
  }, [stageHandleRef]);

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
      selectedRepoId: selectedRepo?.id ?? null,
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
    selectedRepo,
    mode3am,
    theme,
  ]);

  const safeIdx =
    traceHops.length > 0 ? Math.max(0, Math.min(traceHops.length - 1, traceStepIndex)) : 0;
  const activeHop = traceHops[safeIdx] ?? null;

  return (
    <div className="holo-stage" data-testid="holo-stage">
      <div className="stage-overlay-tl">
        {traceActive ? (
          <>
            <span className="stage-label trace-stage-label">TRACE THEATRE</span>

            <div className="filter-group" role="group" aria-label="Trace time window">
              {TRACE_WINDOWS.map((w) => (
                <button
                  key={w.id}
                  type="button"
                  data-testid={`trace-win-${w.id}`}
                  className={`filter-pill ${traceTimeWindow === w.id ? 'active' : ''}`}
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
                  className={`filter-pill ${traceSourceFilter === s.id ? 'active' : ''}`}
                  onClick={() => onSetTraceSourceFilter(s.id)}
                >
                  {s.label}
                </button>
              ))}
            </div>

            <span className="stage-meta" data-testid="trace-theatre-meta">
              {online && traceHops.length > 0 && activeHop
                ? `TRACE THEATRE · HOP ${safeIdx + 1}/${traceHops.length} · ${formatSpeed(
                    traceSpeed
                  )} ${tracePaused ? 'PAUSED' : 'PLAYING'} · ${activeHop.repoId}`
                : 'TRACE THEATRE · 0 HOPS MATCHED'}
            </span>
          </>
        ) : (
          <>
            <span className="stage-label">HOLOGRAPHIC TOPOGRAPHY</span>
            <div className="filter-group" role="group" aria-label="Topography filter">
              {FILTERS.map((f) => (
                <button
                  key={f.id}
                  type="button"
                  data-testid={`filter-${f.id}`}
                  className={`filter-pill ${filterMode === f.id ? 'active' : ''}`}
                  onClick={() => onSetFilter(f.id)}
                >
                  {f.label}
                </button>
              ))}
            </div>
            <span className="stage-meta" data-testid="stage-meta">
              {online && state
                ? `${state.repos.length} peaks · ${state.topography.westCount}W / ${state.topography.eastCount}E · ${state.topography.totalDirtyFiles} dirty · ${state.topography.totalWorktrees} WT${
                    webglActive ? '' : ' · 2.5D FALLBACK'
                  }`
                : 'OFFLINE · ctx ?'}
            </span>
          </>
        )}
      </div>

      {online && isStaticDemo && activeDemoDay && !isLatestDemoDay && !traceActive && (
        <div
          className="stage-timeshift-banner"
          data-testid="timeshift-anchor"
          role="status"
        >
          <span className="timeshift-tag mono">⏪ REWOUND</span>
          <span className="timeshift-text">
            <strong>{activeDemoDay.dateLabel}</strong> ({activeDemoDay.isoDate}) —{' '}
            {activeDemoDay.headline}
          </span>
          {onJumpLatestDay && (
            <button
              type="button"
              className="ctrl-btn is-primary"
              data-testid="return-latest-day-btn"
              onClick={onJumpLatestDay}
            >
              Return to Day 14 →
            </button>
          )}
        </div>
      )}

      {online && onToggleBriefing && (
        <div className="stage-overlay-tr">
          <button
            type="button"
            className={`stage-briefing-pill ${briefingActive ? 'is-active' : ''}`}
            data-testid="start-briefing-btn"
            onClick={onToggleBriefing}
            title="Run interactive 7-step HUD walkthrough explaining terrain shapes, colors, links, temporal replay & Trace Theatre"
          >
            {briefingActive ? `Briefing ${briefingStep + 1}/7 · Exit` : '▶ 60s Briefing'}
          </button>
        </div>
      )}

      {online && !traceActive && selectedRepo && (
        <div className="drill-breadcrumb" data-testid="drill-breadcrumb">
          <button type="button" className="crumb-btn" onClick={onReturnOverview}>
            Overview
          </button>
          <span>›</span>
          <strong style={{ color: '#e7effa' }}>{selectedRepo.name}</strong>
          <span>({selectedRepo.tierLabel})</span>
          <button
            type="button"
            className="crumb-btn"
            onClick={() => stageHandleRef.current?.toggleCloseUp(selectedRepo.id)}
            title="Hotkey F · Toggle Close-Up vantage"
          >
            [F Close-Up]
          </button>
          <button
            type="button"
            className="crumb-btn"
            onClick={onReturnOverview}
            title="Hotkey Esc · Return to Overview"
          >
            [Esc]
          </button>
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
              <button type="button" className="ctrl-btn" onClick={onRetryTelemetry}>
                Retry Telemetry
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Floating Progressive-Disclosure Action Dock when bottom Pulse dock is collapsed */}
      {online && state && !showPulse && !traceActive && (
        <div className="stage-floating-dock" data-testid="floating-stage-dock">
          {ambientTraceActive && activeHop && onClickTraceArc && (
            <button
              type="button"
              className={`float-pill float-pill-trace ${
                activeHop.severity === 'error' ? 'is-error' : ''
              }`}
              data-testid="ambient-trace-unpack-btn"
              onClick={() => onClickTraceArc(safeIdx)}
              title="Click to unpack the chronological trace path, timeframe & Origin -> Destination deck"
            >
              <span className="float-live-dot" aria-hidden="true" />
              <span className="mono float-pill-kicker">LIVE TRACE</span>
              <span className="mono float-pill-route">
                {activeHop.isCrossRepo && activeHop.prevRepoId
                  ? `${activeHop.prevRepoId} → ${activeHop.repoId}`
                  : activeHop.repoId}
              </span>
              <span className="float-pill-cta">Unpack recap →</span>
            </button>
          )}

          {onTogglePulse && (
            <button
              type="button"
              className="float-pill"
              data-testid="float-open-pulse-btn"
              onClick={onTogglePulse}
              title="Open Time-Scrub Pulse Waveform — rewind 3D terrain to answer 'Where was I?'"
            >
              <span>⏪ Time &amp; Pulse</span>
              {activeDemoDay && <span className="mono float-pill-sub">{activeDemoDay.dateLabel}</span>}
            </button>
          )}

          {onToggleRail && !showRail && (
            <button
              type="button"
              className="float-pill"
              data-testid="float-open-radar-btn"
              onClick={onToggleRail}
              title="Open Flow & Anomaly Radar watchlist"
            >
              <span>Radar ({state.repos.length})</span>
              {(() => {
                const cnt = state.repos.filter(
                  (r) => r.hasCriticalBreach || r.activeFaults.length > 0 || r.otel.errorCount > 0
                ).length;
                return cnt > 0 ? <span className="float-alert-badge">{cnt}!</span> : null;
              })()}
            </button>
          )}

          <InfoPopover
            topicId="elevation"
            buttonLabel="What am I seeing?"
            align="up-right"
            compact={false}
            onOpenFieldGuide={onNavigate}
          />
        </div>
      )}

      <div className="stage-legend" data-testid="stage-legend">
        <InfoPopover
          topicId={
            traceActive
              ? 'trace'
              : drapeMode === 'entropy'
              ? 'plinths'
              : drapeMode === 'ontology'
              ? 'geography'
              : drapeMode === 'similarity'
              ? 'links'
              : 'drapes'
          }
          align="up-left"
          onOpenFieldGuide={onNavigate}
        />
        {traceActive ? (
          <>
            <span className="leg">
              <i className="dot dot-amber" />
              origin peak
            </span>
            <span className="leg">
              <i className="dot dot-cyan" />
              destination halo &amp; comet
            </span>
            {traceHops.some((h) => h.severity === 'error') && (
              <span className="leg">
                <i className="dot dot-sacred" />
                error / fault hop
              </span>
            )}
          </>
        ) : drapeMode === 'drift' ? (
          <>
            <span className="leg">
              <i className="dot dot-emerald" />
              healthy
            </span>
            <span className="leg">
              <i className="dot dot-cyan" />
              steady / crew
            </span>
            <span className="leg">
              <i className="dot dot-amber" />
              drift / copy-fork
            </span>
            <span className="leg">
              <i className="dot dot-sacred" />
              breach / active fault / OTel ERR
            </span>
          </>
        ) : drapeMode === 'entropy' ? (
          <>
            <span className="leg">
              <i className="dot dot-emerald" />
              clean plot
            </span>
            <span className="leg">
              <i className="dot dot-amber" />
              worktree crates &amp; dirty slabs
            </span>
            <span className="leg">
              <i className="dot dot-cyan" />
              unpushed discs
            </span>
          </>
        ) : drapeMode === 'ontology' ? (
          <>
            <span className="leg">
              <i className="dot dot-cyan" />
              west governed core
            </span>
            <span className="leg">
              <i className="dot dot-emerald" />
              evidenced practices
            </span>
            <span className="leg">
              <i className="dot dot-violet" />
              east exploratory R&amp;D
            </span>
          </>
        ) : (
          <>
            <span className="leg">
              <i className="dot dot-amber" />
              buildup / copy-fork
            </span>
            <span className="leg">
              <i className="dot dot-sapphire" />
              control plane
            </span>
            <span className="leg">
              <i className="dot dot-teal" />
              governed app
            </span>
            <span className="leg">
              <i className="dot dot-emerald" />
              harness
            </span>
            <span className="leg">
              <i className="dot dot-violet" />
              R&amp;D frontier
            </span>
          </>
        )}
      </div>

      <div className="stage-hint-br" aria-hidden="true">
        {traceActive
          ? 'Space Play/Pause · ←/→ Step · Drag/Wheel free cam · 6/Esc exit'
          : 'Click/Dbl-click · Drag/Wheel · 1–4 drapes · 5 links · 6 trace · 0/Esc'}
      </div>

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
