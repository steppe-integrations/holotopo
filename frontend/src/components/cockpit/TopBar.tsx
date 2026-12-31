import { useEffect, useRef, useState } from 'react';
import type { AppMode, AppView, DrapeMode, HudState, RuntimeMode } from '../../types';

interface TopBarProps {
  state: HudState | null;
  online: boolean;
  runtimeMode: RuntimeMode;
  effectiveMode: AppMode;
  drapeMode: DrapeMode;
  showLinks: boolean;
  traceActive: boolean;
  readOnlyExternal: boolean;
  mutationsLocked: boolean;
  busyAction: string | null;
  confirmReset: boolean;
  shareCopied: boolean;
  textScale: number;
  onNavigate: (view: AppView, query?: string) => void;
  onSetDrape: (drape: DrapeMode) => void;
  onToggleLinks: () => void;
  onToggleTrace: () => void;
  onOpenAlerts: () => void;
  onToggleMode: () => void;
  onResetCamera: () => void;
  onShareView: () => void;
  onTakeSnapshot: () => void;
  onResetSandbox: () => void;
  onCancelReset: () => void;
  onSetTextScale: (scale: number) => void;
}

const DRAPES: Array<{ key: number; id: DrapeMode; label: string; title: string }> = [
  {
    key: 1,
    id: 'drift',
    label: 'Weariness',
    title: 'Hotkey 1 · Worker weariness & active fault/breach topography',
  },
  {
    key: 2,
    id: 'entropy',
    label: 'Build-Up',
    title: 'Hotkey 2 · Plot build-up: worktrees, dirty terraces & unpushed commits',
  },
  {
    key: 3,
    id: 'ontology',
    label: 'Zones / R&D',
    title: 'Hotkey 3 · Governed Product & Production (West) vs. R&D & Creative (East)',
  },
  {
    key: 4,
    id: 'similarity',
    label: 'Similarity',
    title: 'Hotkey 4 · Code-similarity communities & copy-fork twins',
  },
];

const SCALE_PRESETS: Array<{ id: 'm' | 'l' | 'xl'; label: string; value: number }> = [
  { id: 'm', label: '100%', value: 1.0 },
  { id: 'l', label: '115%', value: 1.15 },
  { id: 'xl', label: '130%', value: 1.3 },
];

function formatDelta(delta: number | null): string {
  if (delta === null) return 'n/a';
  if (delta > 0) return `+${delta}%`;
  return `${delta}%`;
}

export function TopBar({
  state,
  online,
  runtimeMode,
  effectiveMode,
  drapeMode,
  showLinks,
  traceActive,
  readOnlyExternal,
  mutationsLocked,
  busyAction,
  confirmReset,
  shareCopied,
  textScale,
  onNavigate,
  onSetDrape,
  onToggleLinks,
  onToggleTrace,
  onOpenAlerts,
  onToggleMode,
  onResetCamera,
  onShareView,
  onTakeSnapshot,
  onResetSandbox,
  onCancelReset,
  onSetTextScale,
}: TopBarProps) {
  const [utilOpen, setUtilOpen] = useState<boolean>(false);
  const utilWrapRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!utilOpen) return;
    const onDown = (e: MouseEvent) => {
      if (utilWrapRef.current?.contains(e.target as Node)) return;
      setUtilOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopImmediatePropagation();
        setUtilOpen(false);
      }
    };
    window.addEventListener('mousedown', onDown);
    window.addEventListener('keydown', onKey, true);
    return () => {
      window.removeEventListener('mousedown', onDown);
      window.removeEventListener('keydown', onKey, true);
    };
  }, [utilOpen]);

  const is3am = effectiveMode === '3am';
  const isStaticDemo = runtimeMode === 'static-demo';
  const otel = state?.otel ?? null;
  const modules = state?.modules;
  const similarityEnabled = modules?.['structural-similarity'] !== false;
  const traceEnabled = modules?.['trace-theatre-otel'] !== false;

  const alertCount =
    online && state
      ? state.repos.filter(
          (r) => r.hasCriticalBreach || r.activeFaults.length > 0 || r.otel.errorCount > 0
        ).length
      : 0;

  const dirtyCount = online && state ? state.topography.totalDirtyFiles : null;
  const worktreeCount = online && state ? state.topography.totalWorktrees : null;

  const brandTooltip = !online
    ? 'HoloTopo · Return to Overview · Collector offline (ctx ?)'
    : is3am
    ? 'HoloTopo · Return to Overview · 3 AM low-glare read-only posture'
    : isStaticDemo
    ? 'HoloTopo · Return to Overview · Static 14-Day Replay (Acme Software Factory)'
    : readOnlyExternal
    ? 'HoloTopo · Return to Overview · Live Local Tier-A Read-Only Workspace'
    : 'HoloTopo · Return to Overview · Live Local Observe Mode (0 workflows blocked)';

  const postureLabel = !online
    ? 'OFFLINE'
    : isStaticDemo
    ? 'DEMO · 14D'
    : 'OBSERVE · 0 BLOCKED';

  const postureTone = !online ? 'is-warn' : isStaticDemo ? 'is-demo' : 'is-observe';

  const healthTooltip =
    online && state && state.portfolio.overallHealthPct != null
      ? `Estate guardrail health: ${state.portfolio.passingGuardrails ?? 0}/${
          state.portfolio.totalGuardrails ?? 0
        } passing (Δ ${formatDelta(state.portfolio.snapshotDeltaPct)} · Laps ${
          state.portfolio.lapsPassed ?? 0
        }/${state.portfolio.lapsTotal ?? 3}) · Source: Git & Guardrail Collector`
      : 'Estate guardrail health unavailable (ctx ?) · Source: Git & Guardrail Collector';

  const dirtyTooltip =
    online && state
      ? `Uncommitted dirty files: ${state.topography.totalDirtyFiles} across ${
          state.repos.filter((r) => r.dirtyFiles > 0).length
        } repos (${state.topography.totalWorktrees} active worktrees) · Source: Local Git Status`
      : 'Dirty file count unavailable (ctx ?) · Source: Local Git Status';

  const otelTooltip =
    online && otel
      ? `Ingested OTLP spans: ${otel.totalSpans} (${otel.errorSpans} ERROR${
          otel.p95DurationMs != null ? ` · p95 ${Math.round(otel.p95DurationMs)}ms` : ''
        } · ${otel.activeTraceCount} traces) · Source: POST /v1/traces`
      : 'OpenTelemetry span count unavailable (ctx ?) · Source: POST /v1/traces';

  const wtTooltip =
    online && state
      ? `Active git worktrees across displayed workspace: ${state.topography.totalWorktrees} · Source: Git Worktree Probe`
      : 'Worktree count unavailable (ctx ?) · Source: Git Worktree Probe';

  return (
    <header className="topbar" data-testid="top-strip">
      {/* LEFT: Clickable ● HOLOTOPO · HOLOGRAPHIC FLOW (returns to Overview /) + quiet hairline posture pill */}
      <div className="topbar-left">
        <button
          type="button"
          className="brand-block brand-home-btn"
          data-testid="brand-home-btn"
          onClick={() => onNavigate('landing')}
          title={brandTooltip}
          aria-label="HoloTopo Overview"
        >
          <span
            className={`ui-fam-b-led brand-dot ${!online || is3am ? 'degraded' : ''}`}
            aria-hidden="true"
          />
          <span className="brand-title">HOLOTOPO</span>
          <span className="brand-sep" aria-hidden="true">
            ·
          </span>
          <span className="brand-sub">HOLOGRAPHIC FLOW</span>
        </button>

        <span
          className={`posture-pill ${postureTone}`}
          data-testid="posture-pill"
          title={brandTooltip}
        >
          {postureLabel}
        </span>
      </div>

      {/* CENTER: Precision 1–6 Hairline Mono Lens Strip */}
      <nav className="acetate-bar lens-rail" aria-label="Holographic topography drapes and overlays">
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

        {(similarityEnabled || traceEnabled) && <span className="bar-divider" aria-hidden="true" />}

        {similarityEnabled && (
          <button
            type="button"
            data-testid="toggle-links-btn"
            data-overlay="links"
            aria-pressed={showLinks}
            className={`overlay-btn ${showLinks ? 'active' : ''}`}
            onClick={onToggleLinks}
            title="Hotkey 5 · Toggle 3D curved lineage, similarity & copy-fork links"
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
            aria-pressed={traceActive}
            className={`overlay-btn ${traceActive ? 'active' : ''}`}
            onClick={onToggleTrace}
            title="Hotkey 6 · Toggle chronological Signal Trace Playlist & Origin → Destination Deck"
          >
            <kbd>6</kbd>
            <span>Trace</span>
          </button>
        )}
      </nav>

      {/* RIGHT: Flat Tabular Mono Telemetry (DRIFT/HLTH, DIRTY, OTEL, WT, crimson-ink alerts) | 3 AM | 0 | Utility */}
      <div className="topbar-right">
        <div className="telemetry-readout">
          {online && alertCount > 0 ? (
            <button
              type="button"
              className="t-alert-link"
              data-testid="topbar-alerts-btn"
              onClick={onOpenAlerts}
              title={`Focus Flow & Anomaly Radar (${alertCount} active fault/breach/error peak(s))`}
            >
              <span className="ui-fam-b-label">DRIFT</span>
              <span className="t-alert-val mono">
                {alertCount} {alertCount === 1 ? 'alert' : 'alerts'}
              </span>
            </button>
          ) : (
            <span
              className="ui-fam-b tip-right"
              data-testid="topbar-alerts-nominal"
              data-tooltip={
                online
                  ? '0 active faults, guardrail breaches, or OTLP errors · Source: Guardrail & Fault Collector'
                  : 'Alert count unavailable while offline (ctx ?)'
              }
            >
              <span className="ui-fam-b-label">DRIFT</span>
              <span className={`ui-fam-b-val ${online ? 'is-ok' : 'is-amber'}`}>
                {online ? 'nominal' : 'ctx ?'}
              </span>
            </span>
          )}

          <span
            className="ui-fam-b tip-right t-hlth-item"
            data-testid="health-pct"
            data-tooltip={healthTooltip}
          >
            <span className="ui-fam-b-label">HLTH</span>
            <span
              className={`ui-fam-b-val ${
                !online || state?.portfolio.overallHealthPct == null ? 'is-amber' : ''
              }`}
            >
              {online && state?.portfolio.overallHealthPct != null
                ? `${state.portfolio.overallHealthPct}%`
                : 'ctx ?'}
            </span>
          </span>

          <span
            className="ui-fam-b tip-right t-dirty-item"
            data-testid="dirty-pill"
            data-tooltip={dirtyTooltip}
          >
            <span className="ui-fam-b-label">DIRTY</span>
            <span
              className={`ui-fam-b-val ${
                dirtyCount === null || dirtyCount > 0 ? 'is-amber' : ''
              }`}
            >
              {dirtyCount !== null ? dirtyCount : 'ctx ?'}
            </span>
          </span>

          {traceEnabled && (
            <span
              className="ui-fam-b tip-right t-otel-item"
              data-testid="otel-pill"
              data-tooltip={otelTooltip}
            >
              <span className="ui-fam-b-label">OTEL</span>
              <span className={`ui-fam-b-val ${!online || !otel ? 'is-amber' : 'is-cyan'}`}>
                {online && otel ? otel.totalSpans : 'ctx ?'}
              </span>
            </span>
          )}

          <span
            className="ui-fam-b tip-right t-wt-item"
            data-testid="wt-pill"
            data-tooltip={wtTooltip}
          >
            <span className="ui-fam-b-label">WT</span>
            <span className={`ui-fam-b-val ${worktreeCount === null ? 'is-amber' : 'is-cyan'}`}>
              {worktreeCount !== null ? worktreeCount : 'ctx ?'}
            </span>
          </span>
        </div>

        <div className="mode-group">
          <button
            type="button"
            className={`topbar-ctrl-btn ${is3am ? 'active' : ''}`}
            data-testid="mode-toggle"
            aria-pressed={is3am}
            onClick={onToggleMode}
            disabled={busyAction !== null}
            title="Toggle 3 AM calm low-glare read-only posture (HTTP 423 write lock in Live Local mode)"
            aria-label="Toggle 3 AM read-only posture"
          >
            3 AM
          </button>

          <button
            type="button"
            className="topbar-ctrl-btn topbar-cam-btn"
            data-testid="cam-reset-btn"
            onClick={onResetCamera}
            title="Hotkey 0 · Reset 3D camera vantage"
            aria-label="Reset 3D camera (Hotkey 0)"
          >
            0
          </button>

          <div className="ui-fam-a-menu-wrap" ref={utilWrapRef}>
            <button
              type="button"
              className={`topbar-ctrl-btn topbar-util-btn ${utilOpen ? 'active' : ''}`}
              data-testid="topbar-utility-btn"
              aria-expanded={utilOpen}
              aria-haspopup="dialog"
              title="Text scale, Share URL & Quick Guide"
              aria-label="Display scale, Share URL and Quick Guide"
              onClick={() => setUtilOpen((prev) => !prev)}
            >
              <svg
                width="13"
                height="13"
                viewBox="0 0 16 16"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.5"
                strokeLinecap="round"
                aria-hidden="true"
              >
                <line x1="2.5" y1="4" x2="13.5" y2="4" />
                <circle cx="6" cy="4" r="1.5" fill="currentColor" />
                <line x1="2.5" y1="8" x2="13.5" y2="8" />
                <circle cx="10.5" cy="8" r="1.5" fill="currentColor" />
                <line x1="2.5" y1="12" x2="13.5" y2="12" />
                <circle cx="7.5" cy="12" r="1.5" fill="currentColor" />
              </svg>
            </button>

            {utilOpen && (
              <div
                className="ui-fam-a-dropdown is-right utility-popover"
                data-testid="topbar-utility-menu"
                role="dialog"
                aria-label="Cockpit utilities"
              >
                <div className="ui-fam-a-drop-section">TEXT SCALE</div>
                <div className="utility-scale-row" role="group" aria-label="Text size scale">
                  {SCALE_PRESETS.map((p) => {
                    const active = Math.abs(textScale - p.value) < 0.01;
                    return (
                      <button
                        key={p.id}
                        type="button"
                        data-testid={`text-scale-${p.id}`}
                        aria-pressed={active}
                        className={`utility-scale-btn mono ${active ? 'is-active' : ''}`}
                        onClick={() => onSetTextScale(p.value)}
                      >
                        {p.label}
                      </button>
                    );
                  })}
                </div>

                <div className="ui-fam-a-drop-divider" />

                <button
                  type="button"
                  className="ui-fam-a-menuitem"
                  data-testid="share-view-btn"
                  onClick={() => {
                    onShareView();
                    setUtilOpen(false);
                  }}
                >
                  <span>{shareCopied ? 'Copied View Link!' : 'Share View URL'}</span>
                  <span className="drop-meta mono">Copy</span>
                </button>

                <button
                  type="button"
                  className="ui-fam-a-menuitem"
                  data-testid="nav-guide-btn"
                  onClick={() => {
                    setUtilOpen(false);
                    onNavigate('guide');
                  }}
                >
                  <span>Quick Guide</span>
                  <span className="drop-meta mono">?</span>
                </button>

                {!isStaticDemo && (
                  <>
                    <div className="ui-fam-a-drop-divider" />
                    <div className="ui-fam-a-drop-section">LIVE LOCAL</div>

                    <button
                      type="button"
                      className="ui-fam-a-menuitem"
                      data-testid="take-snapshot-btn"
                      disabled={mutationsLocked}
                      onClick={() => {
                        onTakeSnapshot();
                        setUtilOpen(false);
                      }}
                    >
                      <span>{busyAction === 'snapshot' ? 'Taking Snapshot…' : 'Take Snapshot'}</span>
                      <span className="drop-meta mono">WAL</span>
                    </button>

                    <div className="more-reset-row">
                      <button
                        type="button"
                        className={`ui-fam-a-menuitem ${confirmReset ? 'is-warn-item' : ''}`}
                        data-testid="reset-sandbox-btn"
                        disabled={mutationsLocked}
                        onClick={() => {
                          if (confirmReset) {
                            onResetSandbox();
                            setUtilOpen(false);
                          } else {
                            onResetSandbox();
                          }
                        }}
                      >
                        <span>
                          {busyAction === 'reset'
                            ? 'Resetting…'
                            : confirmReset
                            ? 'Confirm Reset Sandbox'
                            : 'Reset Sandbox'}
                        </span>
                        <span className="drop-meta mono">{confirmReset ? '2/2' : '2-Step'}</span>
                      </button>

                      {confirmReset && (
                        <button
                          type="button"
                          className="ui-fam-c ui-fam-c-close"
                          onClick={onCancelReset}
                          disabled={busyAction !== null}
                          title="Cancel sandbox reset"
                          aria-label="Cancel sandbox reset"
                        >
                          ×
                        </button>
                      )}
                    </div>
                  </>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    </header>
  );
}
