import type { AppMode, AppView, DrapeMode, HudState, RuntimeMode, ThemeMode } from '../../types';
import { InfoPopover } from './InfoPopover';

interface TopBarProps {
  state: HudState | null;
  online: boolean;
  runtimeMode: RuntimeMode;
  effectiveMode: AppMode;
  theme: ThemeMode;
  drapeMode: DrapeMode;
  showLinks: boolean;
  showTrace: boolean;
  showRail: boolean;
  showPulse: boolean;
  readOnlyExternal: boolean;
  mutationsLocked: boolean;
  busyAction: string | null;
  confirmReset: boolean;
  shareCopied: boolean;
  onNavigate: (view: AppView, query?: string) => void;
  onSetDrape: (drape: DrapeMode) => void;
  onToggleLinks: () => void;
  onToggleTrace: () => void;
  onToggleRail: () => void;
  onTogglePulse: () => void;
  onOpenFlowTab: () => void;
  onToggleMode: () => void;
  onToggleTheme: () => void;
  onResetCamera: () => void;
  onShareView: () => void;
  onTakeSnapshot: () => void;
  onResetSandbox: () => void;
  onCancelReset: () => void;
}

const DRAPES: Array<{ key: number; id: DrapeMode; label: string; title: string }> = [
  {
    key: 1,
    id: 'drift',
    label: 'Weariness',
    title: 'Hotkey 1 · Health & weariness topography (Sacred Red strictly on breaches/faults)',
  },
  {
    key: 2,
    id: 'entropy',
    label: 'Build-Up',
    title: 'Hotkey 2 · Physical build-up: worktrees, dirty files & unpushed drift',
  },
  {
    key: 3,
    id: 'ontology',
    label: 'Ontology / R&D',
    title: 'Hotkey 3 · West Governed Core vs. East Exploratory R&D',
  },
  {
    key: 4,
    id: 'similarity',
    label: 'Similarity',
    title: 'Hotkey 4 · Pure-stdlib TF-IDF structural similarity clusters',
  },
];

function formatDelta(delta: number | null): string {
  if (delta === null) return 'ctx ?';
  if (delta > 0) return `+${delta}%`;
  return `${delta}%`;
}

export function TopBar({
  state,
  online,
  runtimeMode,
  effectiveMode,
  theme,
  drapeMode,
  showLinks,
  showTrace,
  showRail,
  showPulse,
  readOnlyExternal,
  mutationsLocked,
  busyAction,
  confirmReset,
  shareCopied,
  onNavigate,
  onSetDrape,
  onToggleLinks,
  onToggleTrace,
  onToggleRail,
  onTogglePulse,
  onOpenFlowTab,
  onToggleMode,
  onToggleTheme,
  onResetCamera,
  onShareView,
  onTakeSnapshot,
  onResetSandbox,
  onCancelReset,
}: TopBarProps) {
  const is3am = effectiveMode === '3am';
  const isStaticDemo = runtimeMode === 'static-demo';
  const otel = state?.otel ?? null;
  const pf = state?.progressFeed ?? null;
  const modules = state?.modules;
  const similarityEnabled = modules?.['structural-similarity'] !== false;
  const traceEnabled = modules?.['trace-theatre-otel'] !== false;
  const crewEnabled = modules?.['crew-progress-flow'] !== false;
  const showProgressPill = Boolean(crewEnabled && pf && pf.status !== 'disabled');
  const alertCount = state
    ? state.repos.filter(
        (r) => r.hasCriticalBreach || r.activeFaults.length > 0 || r.otel.errorCount > 0
      ).length
    : 0;

  return (
    <header className="topbar" data-testid="top-strip">
      <div className="brand-block">
        <span className={`brand-dot ${online ? '' : 'degraded'}`} aria-hidden="true" />
        <span className="brand-title">HOLOTOPO</span>
        <span className="brand-sub">· HOLOGRAPHIC TOPOGRAPHY</span>
        <span
          className={`posture-pill ${!online || is3am || readOnlyExternal ? 'is-warn' : ''} ${
            online && isStaticDemo && !is3am ? 'is-demo' : ''
          }`}
          data-testid="posture-pill"
        >
          {!online
            ? 'OFFLINE'
            : is3am
            ? '3 AM LOCK'
            : isStaticDemo
            ? 'DEMO REPLAY'
            : readOnlyExternal
            ? 'READ-ONLY'
            : 'OBSERVE'}
        </span>

        <nav className="site-nav-group" aria-label="HoloTopo navigation">
          <button
            type="button"
            className="site-nav-btn"
            data-testid="nav-home-btn"
            onClick={() => onNavigate('landing')}
            title="Return to HoloTopo Landing Hub"
          >
            Home
          </button>
          <button
            type="button"
            className="site-nav-btn"
            data-testid="nav-builder-btn"
            onClick={() => onNavigate('builder')}
            title="Open À La Carte Feature Builder"
          >
            Builder
          </button>
          <button
            type="button"
            className="site-nav-btn"
            data-testid="nav-guide-btn"
            onClick={() => onNavigate('guide')}
            title="Open Interactive Self-Tap Guide"
          >
            Guide
          </button>
          <button
            type="button"
            className="site-nav-btn is-accent"
            data-testid="nav-field-guide-btn"
            onClick={() => onNavigate('field-guide')}
            title="Open Field Guide — Visual Grammar, Design Theory & Base Configs"
          >
            Field Guide
          </button>
        </nav>
      </div>

      <nav className="acetate-bar" aria-label="Holographic drapes and overlays">
        {DRAPES.map((d) => (
          <button
            key={d.id}
            type="button"
            data-testid={`drape-btn-${d.key}`}
            data-drape={d.id}
            aria-pressed={drapeMode === d.id}
            className={`drape-btn ${drapeMode === d.id ? 'active' : ''}`}
            onClick={() => onSetDrape(d.id)}
            title={d.title}
          >
            <kbd>{d.key}</kbd>
            <span>{d.label}</span>
          </button>
        ))}

        <span className="bar-divider" aria-hidden="true" />

        {similarityEnabled && (
          <button
            type="button"
            data-testid="toggle-links-btn"
            data-overlay="links"
            aria-pressed={showLinks}
            className={`overlay-btn ${showLinks ? 'active' : ''}`}
            onClick={onToggleLinks}
            title="Hotkey 5 · Toggle 3D curved lineage, TF-IDF similarity & copy-fork arcs"
          >
            <kbd>5</kbd>
            <span>Links</span>
          </button>
        )}

        {traceEnabled && (
          <button
            type="button"
            data-testid="toggle-trace-btn"
            data-overlay="trace"
            aria-pressed={showTrace}
            className={`overlay-btn ${showTrace ? 'active' : ''}`}
            onClick={onToggleTrace}
            title="Hotkey 6 · Recap chronological OTLP spans & Git hops"
          >
            <kbd>6</kbd>
            <span>Trace</span>
          </button>
        )}

        <span className="bar-divider" aria-hidden="true" />

        <button
          type="button"
          data-testid="toggle-pulse-btn"
          aria-pressed={showPulse}
          className={`dock-toggle-btn ${showPulse ? 'active' : ''}`}
          onClick={onTogglePulse}
          title="Open Time-Scrub Pulse Waveform — rewind 3D terrain & answer 'Where was I?'"
        >
          <span>Pulse</span>
          {isStaticDemo && <span className="dock-toggle-tag">14d</span>}
        </button>

        <button
          type="button"
          data-testid="toggle-rail-btn"
          aria-pressed={showRail}
          className={`dock-toggle-btn ${showRail ? 'active' : ''}`}
          onClick={onToggleRail}
          title="Open Flow & Anomaly Radar / Plot Microscope rail"
        >
          <span>Radar</span>
          {alertCount > 0 && <span className="dock-toggle-alert">{alertCount}</span>}
        </button>

        <InfoPopover
          topicId={showTrace ? 'trace' : showLinks ? 'links' : 'drapes'}
          align="left"
          onOpenFieldGuide={onNavigate}
        />
      </nav>

      <div className="topbar-right">
        <div className="telemetry-readout">
          <span className="t-item" data-testid="health-pct">
            <span className="t-lbl">HLTH</span>
            <span
              className={`t-val ${
                !online || state?.portfolio.overallHealthPct == null ? 'is-amber' : ''
              }`}
            >
              {online && state?.portfolio.overallHealthPct != null
                ? `${state.portfolio.overallHealthPct}%`
                : 'ctx ?'}
            </span>
          </span>

          <span className="t-item t-secondary" data-testid="snapshot-delta">
            <span className="t-lbl">Δ</span>
            <span
              className={`t-val ${
                !online || state?.portfolio.snapshotDeltaPct == null
                  ? 'is-amber'
                  : state.portfolio.snapshotDeltaPct > 0
                  ? 'is-ok'
                  : ''
              }`}
            >
              {online ? formatDelta(state?.portfolio.snapshotDeltaPct ?? null) : 'ctx ?'}
            </span>
          </span>

          <span
            className="t-item t-secondary"
            data-testid="dirty-count"
            title="Total uncommitted dirty files across estate"
          >
            <span className="t-lbl">DIRTY</span>
            <span className="t-val is-amber">
              {online && state ? state.topography.totalDirtyFiles : 'ctx ?'}
            </span>
          </span>

          <span
            className="t-item t-secondary"
            data-testid="wt-count"
            title="Active git worktrees across estate"
          >
            <span className="t-lbl">WT</span>
            <span className="t-val is-cyan">
              {online && state ? state.topography.totalWorktrees : 'ctx ?'}
            </span>
          </span>

          {traceEnabled && (
            <span
              className={`instrument-pill ${
                online && otel && otel.errorSpans > 0 ? 'is-sacred' : ''
              }`}
              data-testid="otel-pill"
              title="Native OTLP/HTTP JSON receiver (POST /v1/traces)"
            >
              <span className="t-lbl">OTEL</span>{' '}
              {online && otel ? (
                <>
                  <span className="t-val">{otel.totalSpans}</span>
                  {otel.errorSpans > 0 && (
                    <span className="t-val is-sacred"> · {otel.errorSpans} ERR</span>
                  )}
                </>
              ) : (
                <span className="t-val is-amber">ctx ?</span>
              )}
            </span>
          )}

          {showProgressPill && pf &&
            (pf.connected ? (
              <button
                type="button"
                className={`instrument-pill instrument-pill-btn ${
                  (pf.blocked ?? 0) > 0 ? 'is-amber-pill' : 'is-connected'
                }`}
                data-testid="progress-feed-pill"
                onClick={onOpenFlowTab}
                title={`Crew Progress Feed (${pf.done ?? 0}/${pf.total ?? 0} done, ${pf.blocked ?? 0} blocked) — click to open Crew & Flow`}
              >
                <span className="t-lbl">CREW</span>{' '}
                <span className="t-val is-ok">{pf.agents.length}</span>
                <span className="t-val"> · {pf.pct ?? 0}%</span>
                {(pf.blocked ?? 0) > 0 && (
                  <span className="t-val is-amber"> · {pf.blocked} BLK</span>
                )}
              </button>
            ) : (
              <span
                className="instrument-pill"
                data-testid="progress-feed-pill"
                title={pf.reason ?? 'Progress feed offline'}
              >
                {!online ? (
                  <>
                    <span className="t-lbl">FEED</span>{' '}
                    <span className="t-val is-amber">ctx ?</span>
                  </>
                ) : (
                  <span className="t-lbl">FEED OFFLINE</span>
                )}
              </span>
            ))}

          <span className="t-item t-secondary" data-testid="laps-count">
            <span className="t-lbl">LAPS</span>
            <span
              className={`t-val ${
                !online || !state
                  ? 'is-amber'
                  : state.portfolio.lapsPassed === state.portfolio.lapsTotal
                  ? 'is-ok'
                  : ''
              }`}
            >
              {online &&
              state &&
              state.portfolio.lapsPassed !== null &&
              state.portfolio.lapsTotal !== null
                ? `${state.portfolio.lapsPassed}/${state.portfolio.lapsTotal}`
                : 'ctx ?'}
            </span>
          </span>
        </div>

        <div className="ctrl-group">
          <button
            type="button"
            className={`ctrl-btn ${is3am ? 'is-warn' : ''}`}
            data-testid="mode-toggle"
            aria-pressed={is3am}
            onClick={onToggleMode}
            disabled={busyAction !== null}
            title={
              isStaticDemo
                ? 'Preview 3 AM Lock dimming & read-only banner (HTTP 423 enforced in Live Local Mode)'
                : 'Toggle Observe vs backend-enforced 3 AM Lock (HTTP 423)'
            }
          >
            {is3am ? '3 AM · ON' : '3 AM'}
          </button>

          <button
            type="button"
            className="ctrl-btn"
            data-testid="theme-toggle"
            onClick={onToggleTheme}
            title="Switch Graphite Dark vs Light chrome"
          >
            {theme === 'graphite' ? 'Graphite' : 'Light'}
          </button>

          <button
            type="button"
            className="ctrl-btn"
            data-testid="cam-reset-btn"
            onClick={onResetCamera}
            title="Hotkey 0 · Reset 3D camera vantage"
          >
            0
          </button>

          <button
            type="button"
            className={`ctrl-btn ${shareCopied ? 'is-primary' : ''}`}
            data-testid="share-view-btn"
            onClick={onShareView}
            title="Copy direct shareable URL for current drape, day, links, and Trace Theatre state"
          >
            {shareCopied ? 'Copied!' : 'Share'}
          </button>

          {!isStaticDemo && (
            <>
              <button
                type="button"
                className="ctrl-btn is-primary"
                data-testid="take-snapshot-btn"
                onClick={onTakeSnapshot}
                disabled={mutationsLocked}
                title="Take Snapshot into SQLite WAL"
              >
                {busyAction === 'snapshot' ? '…' : 'Snapshot'}
              </button>

              <button
                type="button"
                className={`ctrl-btn ${confirmReset ? 'is-warn' : ''}`}
                data-testid="reset-sandbox-btn"
                onClick={onResetSandbox}
                disabled={mutationsLocked}
                title="Two-step guarded Sandbox Reset"
              >
                {busyAction === 'reset' ? '…' : confirmReset ? 'Confirm Reset' : 'Reset'}
              </button>

              {confirmReset && (
                <button
                  type="button"
                  className="ctrl-btn"
                  onClick={onCancelReset}
                  disabled={busyAction !== null}
                >
                  ×
                </button>
              )}
            </>
          )}
        </div>
      </div>
    </header>
  );
}
