import { useEffect, useRef, useState } from 'react';
import type {
  AppMode,
  AppView,
  DrapeMode,
  HudState,
  RuntimeMode,
  ThemeMode,
} from '../../types';

interface TopBarProps {
  state: HudState | null;
  online: boolean;
  runtimeMode: RuntimeMode;
  effectiveMode: AppMode;
  theme: ThemeMode;
  drapeMode: DrapeMode;
  showLinks: boolean;
  traceActive: boolean;
  railOpen: boolean;
  riverCollapsed: boolean;
  briefingActive: boolean;
  readOnlyExternal: boolean;
  mutationsLocked: boolean;
  busyAction: string | null;
  confirmReset: boolean;
  shareCopied: boolean;
  textScale: number;
  canDecreaseTextScale: boolean;
  canIncreaseTextScale: boolean;
  onNavigate: (view: AppView, query?: string) => void;
  onSetDrape: (drape: DrapeMode) => void;
  onToggleLinks: () => void;
  onToggleTrace: () => void;
  onOpenAlerts: () => void;
  onToggleRail: () => void;
  onToggleRiver: () => void;
  onToggleBriefing: () => void;
  onToggleMode: () => void;
  onToggleTheme: () => void;
  onResetCamera: () => void;
  onShareView: () => void;
  onTakeSnapshot: () => void;
  onResetSandbox: () => void;
  onCancelReset: () => void;
  onSetTextScale: (scale: number) => void;
  onDecreaseTextScale: () => void;
  onIncreaseTextScale: () => void;
  onResetTextScale: () => void;
}

const DRAPES: Array<{ key: number; id: DrapeMode; label: string; title: string }> = [
  {
    key: 1,
    id: 'drift',
    label: 'Health',
    title: 'Hotkey 1 · Health & Alerts — calm repos stay cool; tripped alerts glow red',
  },
  {
    key: 2,
    id: 'entropy',
    label: 'Volume',
    title: 'Hotkey 2 · Volume — highlight uncommitted files, branches, and local buildup',
  },
  {
    key: 3,
    id: 'ontology',
    label: 'Zones',
    title: 'Hotkey 3 · Factory Zones — Product & Production (West) | R&D Lab & Creative (East)',
  },
  {
    key: 4,
    id: 'similarity',
    label: 'Similar',
    title: 'Hotkey 4 · Similar Code — color repos sharing structure or duplicating each other',
  },
];

const SCALE_PRESETS: Array<{ id: 's' | 'm' | 'l' | 'xl'; label: string; pct: string; value: number }> = [
  { id: 's', label: 'S', pct: '90%', value: 0.9 },
  { id: 'm', label: 'M', pct: '100%', value: 1.0 },
  { id: 'l', label: 'L', pct: '115%', value: 1.15 },
  { id: 'xl', label: 'XL', pct: '130%', value: 1.3 },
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
  theme,
  drapeMode,
  showLinks,
  traceActive,
  railOpen,
  riverCollapsed,
  briefingActive,
  readOnlyExternal,
  mutationsLocked,
  busyAction,
  confirmReset,
  shareCopied,
  textScale,
  canDecreaseTextScale,
  canIncreaseTextScale,
  onNavigate,
  onSetDrape,
  onToggleLinks,
  onToggleTrace,
  onOpenAlerts,
  onToggleRail,
  onToggleRiver,
  onToggleBriefing,
  onToggleMode,
  onToggleTheme,
  onResetCamera,
  onShareView,
  onTakeSnapshot,
  onResetSandbox,
  onCancelReset,
  onSetTextScale,
  onDecreaseTextScale,
  onIncreaseTextScale,
  onResetTextScale,
}: TopBarProps) {
  const [openDropdown, setOpenDropdown] = useState<'site' | 'view' | null>(null);
  const [viewportSize, setViewportSize] = useState<{ w: number; h: number }>(() =>
    typeof window !== 'undefined'
      ? { w: window.innerWidth, h: window.innerHeight }
      : { w: 1440, h: 900 }
  );
  const siteWrapRef = useRef<HTMLDivElement | null>(null);
  const viewWrapRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const onResize = () => setViewportSize({ w: window.innerWidth, h: window.innerHeight });
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  useEffect(() => {
    if (!openDropdown) return;
    const onDown = (e: MouseEvent) => {
      const target = e.target as Node;
      if (openDropdown === 'site' && siteWrapRef.current?.contains(target)) return;
      if (openDropdown === 'view' && viewWrapRef.current?.contains(target)) return;
      setOpenDropdown(null);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopImmediatePropagation();
        setOpenDropdown(null);
      }
    };
    window.addEventListener('mousedown', onDown);
    window.addEventListener('keydown', onKey, true);
    return () => {
      window.removeEventListener('mousedown', onDown);
      window.removeEventListener('keydown', onKey, true);
    };
  }, [openDropdown]);

  const is3am = effectiveMode === '3am';
  const isStaticDemo = runtimeMode === 'static-demo';
  const otel = state?.otel ?? null;
  const modules = state?.modules;
  const similarityEnabled = modules?.['structural-similarity'] !== false;
  const traceEnabled = modules?.['trace-theatre-otel'] !== false;
  const scalePct = Math.round(textScale * 100);
  const isCustomScale = Math.abs(textScale - 1.0) > 0.01;

  const alertCount =
    online && state
      ? state.repos.filter(
          (r) => r.hasCriticalBreach || r.activeFaults.length > 0 || r.otel.errorCount > 0
        ).length
      : 0;

  const dirtyCount = online && state ? state.topography.totalDirtyFiles : null;

  const brandTooltip = !online
    ? 'HoloTopo · OFFLINE — telemetry unreachable; unverified values shown as ctx ?'
    : is3am
    ? 'HoloTopo · 3 AM Lock — low-glare read-only posture (HTTP 423 write lock in Live Local mode)'
    : isStaticDemo
    ? 'HoloTopo · Return to Overview · Static 14-Day Replay (Acme Software Factory, 0 backend calls)'
    : readOnlyExternal
    ? 'HoloTopo · Return to Overview · Live Local (Tier-A Read-Only External Workspace)'
    : 'HoloTopo · Return to Overview · Live Local Observe Mode (0 workflows blocked, GIT_OPTIONAL_LOCKS=0)';

  const postureLabel = !online
    ? 'OFFLINE'
    : isStaticDemo
    ? 'DEMO · 14D'
    : 'OBSERVE';

  const postureTone = !online
    ? 'is-warn'
    : isStaticDemo
    ? 'is-demo'
    : 'is-observe';

  const healthTooltip =
    online && state && state.portfolio.overallHealthPct != null
      ? `Estate guardrail health: ${state.portfolio.passingGuardrails ?? 0}/${
          state.portfolio.totalGuardrails ?? 0
        } passing (Δ ${formatDelta(state.portfolio.snapshotDeltaPct)} · Laps ${
          state.portfolio.lapsPassed ?? 0
        }/${state.portfolio.lapsTotal ?? 3}) · Source: Git & Guardrail Collector`
      : 'Estate guardrail health unavailable (ctx ?) — collector offline · Source: Git & Guardrail Collector';

  const dirtyTooltip =
    online && state
      ? `Uncommitted dirty files: ${state.topography.totalDirtyFiles} across ${
          state.repos.filter((r) => r.dirtyFiles > 0).length
        } repos (${state.topography.totalWorktrees} worktrees) · Source: Local Git Status Probe`
      : 'Dirty file count unavailable (ctx ?) — collector offline · Source: Local Git Status Probe';

  const otelTooltip =
    online && otel
      ? `Ingested OpenTelemetry spans: ${otel.totalSpans} total (${otel.errorSpans} ERROR${
          otel.p95DurationMs != null ? ` · p95 ${Math.round(otel.p95DurationMs)}ms` : ''
        } · ${otel.activeTraceCount} traces) · Source: POST /v1/traces (SQLite WAL ring buffer)`
      : 'OpenTelemetry span count unavailable (ctx ?) — collector offline · Source: POST /v1/traces';

  const handleNavClick = (view: AppView) => {
    setOpenDropdown(null);
    onNavigate(view);
  };

  return (
    <header className="topbar" data-testid="top-strip">
      {/* LEFT: Brand Mark + ONE Site ▾ menu + Subtle Posture Pill */}
      <div className="topbar-left">
        <button
          type="button"
          className="brand-block brand-home-btn"
          data-testid="brand-home-btn"
          onClick={() => handleNavClick('landing')}
          title={brandTooltip}
          aria-label="HoloTopo Overview"
        >
          <span
            className={`ui-fam-b-led brand-dot ${!online || is3am ? 'degraded' : ''}`}
            aria-hidden="true"
          />
          <span className="brand-title">HOLOTOPO</span>
        </button>

        <div className="ui-fam-a-menu-wrap" ref={siteWrapRef}>
          <button
            type="button"
            className={`ui-fam-a ui-fam-a-menu ${openDropdown === 'site' ? 'is-active' : ''}`}
            data-testid="topbar-site-btn"
            aria-expanded={openDropdown === 'site'}
            aria-haspopup="menu"
            onClick={() => setOpenDropdown((cur) => (cur === 'site' ? null : 'site'))}
          >
            <span>Site</span>
            <span className="menu-caret" aria-hidden="true">
              ▾
            </span>
          </button>

          {openDropdown === 'site' && (
            <div
              className="ui-fam-a-dropdown is-left"
              data-testid="topbar-site-menu"
              role="menu"
              aria-label="HoloTopo site pages"
            >
              <div className="ui-fam-a-drop-section">PAGES</div>
              <button
                type="button"
                role="menuitem"
                className="ui-fam-a-menuitem"
                data-testid="nav-home-btn"
                onClick={() => handleNavClick('landing')}
              >
                <span>Overview</span>
                <span className="drop-meta">Start</span>
              </button>
              <button
                type="button"
                role="menuitem"
                className="ui-fam-a-menuitem is-accent"
                data-testid="nav-builder-btn"
                onClick={() => handleNavClick('builder')}
              >
                <span>Set It Up</span>
                <span className="drop-meta">Builder</span>
              </button>
              <button
                type="button"
                role="menuitem"
                className="ui-fam-a-menuitem"
                data-testid="nav-guide-btn"
                onClick={() => handleNavClick('guide')}
              >
                <span>Setup Guide</span>
                <span className="drop-meta">CLI &amp; OBS</span>
              </button>

              <div className="ui-fam-a-drop-divider" />
              <div className="ui-fam-a-drop-section">SPECIFICATIONS</div>
              <button
                type="button"
                role="menuitem"
                className="ui-fam-a-menuitem"
                data-testid="nav-handbook-btn"
                onClick={() => handleNavClick('handbook')}
              >
                <span>B&amp;W Textbook</span>
                <span className="drop-meta">Handbook</span>
              </button>
              <button
                type="button"
                role="menuitem"
                className="ui-fam-a-menuitem"
                data-testid="nav-otel-btn"
                onClick={() => handleNavClick('otel')}
              >
                <span>OTel Spec</span>
                <span className="drop-meta mono">/v1/traces</span>
              </button>
              <button
                type="button"
                role="menuitem"
                className="ui-fam-a-menuitem"
                data-testid="nav-ontology-btn"
                onClick={() => handleNavClick('ontology')}
              >
                <span>Ontology Spec</span>
                <span className="drop-meta">4 Zones</span>
              </button>
            </div>
          )}
        </div>

        <span
          className={`posture-pill ${postureTone}`}
          data-testid="posture-pill"
          title={brandTooltip}
        >
          {postureLabel}
        </span>
      </div>

      {/* CENTER: Precision Horizontal 1–6 Avionics Lens Strip */}
      <nav className="acetate-bar lens-rail" aria-label="Spatial lenses and overlays">
        {DRAPES.map((d) => (
          <button
            key={d.id}
            type="button"
            data-testid={`drape-btn-${d.key}`}
            data-drape={d.id}
            aria-pressed={drapeMode === d.id}
            className={`ui-fam-a drape-btn ${drapeMode === d.id ? 'active is-active' : ''}`}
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
            className={`ui-fam-a overlay-btn ${showLinks ? 'active is-active' : ''}`}
            onClick={onToggleLinks}
            title="Hotkey 5 · Toggle 3D curved lineage, similarity & copy-fork arcs"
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
            className={`ui-fam-a overlay-btn ${traceActive ? 'active is-active' : ''}`}
            onClick={onToggleTrace}
            title="Hotkey 6 · Toggle Signal Trace Playlist & Origin → Destination Deck"
          >
            <kbd>6</kbd>
            <span>Trace</span>
          </button>
        )}
      </nav>

      {/* RIGHT: Flat Telemetry (HLTH / DIRTY / OTEL) | Alerts | 3 AM | 0 | ONE View ▾ */}
      <div className="topbar-right">
        <div className="telemetry-readout">
          <span
            className="ui-fam-b tip-right"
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
                dirtyCount === null ? 'is-amber' : dirtyCount > 0 ? 'is-amber' : ''
              }`}
            >
              {dirtyCount !== null ? dirtyCount : 'ctx ?'}
            </span>
          </span>

          {traceEnabled && (
            <span
              className="ui-fam-b tip-right"
              data-testid="otel-pill"
              data-tooltip={otelTooltip}
            >
              <span className="ui-fam-b-label">OTEL</span>
              <span className={`ui-fam-b-val ${!online || !otel ? 'is-amber' : ''}`}>
                {online && otel ? otel.totalSpans : 'ctx ?'}
              </span>
            </span>
          )}
        </div>

        <span className="topbar-sep" aria-hidden="true" />

        <div className="ctrl-group">
          {online && alertCount > 0 ? (
            <button
              type="button"
              className="ui-fam-a is-sacred topbar-alerts-btn"
              data-testid="topbar-alerts-btn"
              onClick={onOpenAlerts}
              title={`Focus Radar Watchlist (${alertCount} active breach/fault/error peak(s))`}
            >
              <span className="mono">{alertCount}</span>{' '}
              <span>{alertCount === 1 ? 'ALERT' : 'ALERTS'}</span>
            </button>
          ) : (
            <span
              className="ui-fam-b tip-right"
              data-testid="topbar-alerts-nominal"
              data-tooltip={
                online
                  ? '0 active guardrail breaches, lease faults, or OTLP errors · Source: Guardrail & Fault Collector'
                  : 'Alert count unavailable while offline (ctx ?) · Source: Guardrail & Fault Collector'
              }
            >
              <span className={`ui-fam-b-val ${online ? 'is-ok' : 'is-amber'}`}>
                {online ? '0 ALERTS' : 'ctx ?'}
              </span>
            </span>
          )}

          <button
            type="button"
            className={`ui-fam-a tip-right topbar-3am-btn ${is3am ? 'is-warn is-active' : ''}`}
            data-testid="mode-toggle"
            aria-pressed={is3am}
            onClick={onToggleMode}
            disabled={busyAction !== null}
            data-tooltip="Toggle 3 AM calm low-glare read-only posture (HTTP 423 write lock in Live Local mode)"
            aria-label="Toggle 3 AM read-only posture"
          >
            3 AM
          </button>

          <button
            type="button"
            className="ui-fam-a topbar-cam-btn mono"
            data-testid="cam-reset-btn"
            onClick={onResetCamera}
            title="Hotkey 0 · Reset 3D camera"
            aria-label="Reset 3D camera (Hotkey 0)"
          >
            0
          </button>

          <div className="ui-fam-a-menu-wrap" ref={viewWrapRef}>
            <button
              type="button"
              className={`ui-fam-a ui-fam-a-menu ${openDropdown === 'view' ? 'is-active' : ''}`}
              data-testid="topbar-view-btn"
              aria-expanded={openDropdown === 'view'}
              aria-haspopup="dialog"
              onClick={() => setOpenDropdown((cur) => (cur === 'view' ? null : 'view'))}
            >
              <span>View</span>
              <span className="menu-caret" aria-hidden="true">
                ▾
              </span>
            </button>

            {openDropdown === 'view' && (
              <div
                className="ui-fam-a-dropdown is-right view-menu-dropdown"
                data-testid="topbar-view-menu"
                role="dialog"
                aria-label="Display and workspace settings"
              >
                <div className="ui-fam-a-drop-section">TEXT SIZE</div>

                <div className="display-preset-grid" role="group" aria-label="Text size presets">
                  {SCALE_PRESETS.map((preset) => {
                    const active = Math.abs(textScale - preset.value) < 0.01;
                    return (
                      <button
                        key={preset.id}
                        type="button"
                        data-testid={`text-scale-${preset.id}`}
                        aria-pressed={active}
                        className={`display-preset-btn ${active ? 'is-active' : ''}`}
                        onClick={() => onSetTextScale(preset.value)}
                      >
                        <span className="display-preset-key">{preset.label}</span>
                        <span className="display-preset-pct mono">{preset.pct}</span>
                      </button>
                    );
                  })}
                </div>

                <div className="display-stepper-row" role="group" aria-label="Fine text scale stepper">
                  <button
                    type="button"
                    className="display-step-btn"
                    data-testid="text-scale-dec"
                    disabled={!canDecreaseTextScale}
                    onClick={onDecreaseTextScale}
                    aria-label="Decrease text size"
                  >
                    −
                  </button>
                  <button
                    type="button"
                    className="display-step-readout mono"
                    data-testid="text-scale-value"
                    onClick={onResetTextScale}
                    title="Reset text scale to 100% Auto"
                  >
                    {scalePct}%
                  </button>
                  <button
                    type="button"
                    className="display-step-btn"
                    data-testid="text-scale-inc"
                    disabled={!canIncreaseTextScale}
                    onClick={onIncreaseTextScale}
                    aria-label="Increase text size"
                  >
                    +
                  </button>
                </div>

                <div className="display-autofit-row">
                  <span className="display-autofit-caption mono">
                    Auto-fit {viewportSize.w}×{viewportSize.h}
                  </span>
                  {isCustomScale && (
                    <button
                      type="button"
                      className="display-reset-link"
                      onClick={onResetTextScale}
                    >
                      Reset
                    </button>
                  )}
                </div>

                <div className="ui-fam-a-drop-divider" />
                <div className="ui-fam-a-drop-section">THEME</div>

                <div className="display-theme-seg" role="group" aria-label="Cockpit color theme">
                  <button
                    type="button"
                    className={`display-theme-btn ${theme === 'graphite' ? 'is-active' : ''}`}
                    data-testid={theme === 'light' ? 'theme-toggle' : 'theme-graphite-btn'}
                    aria-pressed={theme === 'graphite'}
                    onClick={() => {
                      if (theme !== 'graphite') onToggleTheme();
                    }}
                  >
                    Graphite
                  </button>
                  <button
                    type="button"
                    className={`display-theme-btn ${theme === 'light' ? 'is-active' : ''}`}
                    data-testid={theme === 'graphite' ? 'theme-toggle' : 'theme-light-btn'}
                    aria-pressed={theme === 'light'}
                    onClick={() => {
                      if (theme !== 'light') onToggleTheme();
                    }}
                  >
                    Light
                  </button>
                </div>

                <div className="ui-fam-a-drop-divider" />
                <div className="ui-fam-a-drop-section">PANELS</div>

                <button
                  type="button"
                  className="ui-fam-a-menuitem"
                  data-testid="toggle-rail-btn"
                  onClick={onToggleRail}
                >
                  <span>Right Radar Rail</span>
                  <span className={`drop-meta mono ${railOpen ? 'is-on' : ''}`}>
                    {railOpen ? 'Shown' : 'Hidden'}
                  </span>
                </button>

                <button
                  type="button"
                  className="ui-fam-a-menuitem"
                  data-testid="toggle-river-btn"
                  onClick={onToggleRiver}
                >
                  <span>Bottom Activity River</span>
                  <span className={`drop-meta mono ${!riverCollapsed ? 'is-on' : ''}`}>
                    {riverCollapsed ? 'Collapsed' : 'Expanded'}
                  </span>
                </button>

                <div className="ui-fam-a-drop-divider" />
                <div className="ui-fam-a-drop-section">UTILITIES</div>

                <button
                  type="button"
                  className="ui-fam-a-menuitem"
                  data-testid="share-view-btn"
                  onClick={() => {
                    onShareView();
                    setOpenDropdown(null);
                  }}
                >
                  <span>{shareCopied ? 'Copied View Link!' : 'Share View URL'}</span>
                  <span className="drop-meta">Copy</span>
                </button>

                <button
                  type="button"
                  className="ui-fam-a-menuitem"
                  data-testid="start-briefing-btn"
                  onClick={() => {
                    onToggleBriefing();
                    setOpenDropdown(null);
                  }}
                >
                  <span>{briefingActive ? 'Exit 4-Step Tour' : '▶ 4-Step Tour'}</span>
                  <span className="drop-meta">Guide</span>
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
                        setOpenDropdown(null);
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
                            setOpenDropdown(null);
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
                        <span className="drop-meta">
                          {confirmReset ? '2/2' : '2-Step'}
                        </span>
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
