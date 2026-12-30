import { useEffect, useRef, useState } from 'react';
import type {
  AppMode,
  AppView,
  DrapeMode,
  HudState,
  RuntimeMode,
  ThemeMode,
  TopographyFilter,
  TraceTier,
} from '../../types';

interface TopBarProps {
  state: HudState | null;
  online: boolean;
  runtimeMode: RuntimeMode;
  effectiveMode: AppMode;
  theme: ThemeMode;
  drapeMode: DrapeMode;
  filterMode: TopographyFilter;
  showLinks: boolean;
  traceTier: TraceTier;
  fullCockpitOpen: boolean;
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
  onSetFilter: (filter: TopographyFilter) => void;
  onToggleLinks: () => void;
  onToggleTrace: () => void;
  onOpenAlerts: () => void;
  onToggleFullCockpit: () => void;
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
    title: '1 · Health & Alerts — calm repos stay cool; tripped alerts glow red',
  },
  {
    key: 2,
    id: 'entropy',
    label: 'Volume',
    title: '2 · Volume — highlight uncommitted files, branches, and local buildup',
  },
  {
    key: 3,
    id: 'ontology',
    label: 'Zones',
    title: '3 · Factory Zones — Product & Production (West) | R&D Lab & Creative Space (East)',
  },
  {
    key: 4,
    id: 'similarity',
    label: 'Similar',
    title: '4 · Similar Code — color repos sharing structure or duplicating each other',
  },
];

const FILTERS: Array<{ id: TopographyFilter; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'breached', label: 'Breached' },
  { id: 'ontology', label: 'Production' },
  { id: 'rnd', label: 'R&D' },
];

const SCALE_PRESETS: Array<{ id: 's' | 'm' | 'l' | 'xl'; label: string; pct: string; value: number }> = [
  { id: 's', label: 'S', pct: '90%', value: 0.9 },
  { id: 'm', label: 'M', pct: '100%', value: 1.0 },
  { id: 'l', label: 'L', pct: '115%', value: 1.15 },
  { id: 'xl', label: 'XL', pct: '130%', value: 1.3 },
];

function scaleTierTag(scale: number): string {
  if (scale <= 0.95) return 'S';
  if (scale < 1.08) return 'M';
  if (scale < 1.22) return 'L';
  return 'XL';
}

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
  filterMode,
  showLinks,
  traceTier,
  fullCockpitOpen,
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
  onSetFilter,
  onToggleLinks,
  onToggleTrace,
  onOpenAlerts,
  onToggleFullCockpit,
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
  const [openDropdown, setOpenDropdown] = useState<'menu' | 'display' | 'more' | null>(null);
  const [viewportSize, setViewportSize] = useState<{ w: number; h: number }>(() =>
    typeof window !== 'undefined'
      ? { w: window.innerWidth, h: window.innerHeight }
      : { w: 1440, h: 900 }
  );
  const menuWrapRef = useRef<HTMLDivElement | null>(null);
  const displayWrapRef = useRef<HTMLDivElement | null>(null);
  const moreWrapRef = useRef<HTMLDivElement | null>(null);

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
      if (openDropdown === 'menu' && menuWrapRef.current?.contains(target)) return;
      if (openDropdown === 'display' && displayWrapRef.current?.contains(target)) return;
      if (openDropdown === 'more' && moreWrapRef.current?.contains(target)) return;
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
  const isTraceTheatre = traceTier === 'theatre';
  const scalePct = Math.round(textScale * 100);
  const tierShort = scaleTierTag(textScale);
  const isCustomScale = Math.abs(textScale - 1.0) > 0.01;

  const alertCount =
    online && state
      ? state.repos.filter(
          (r) => r.hasCriticalBreach || r.activeFaults.length > 0 || r.otel.errorCount > 0
        ).length
      : 0;

  const brandTooltip = !online
    ? 'HoloTopo · OFFLINE — telemetry unreachable; unverified values shown as ctx ? · Source: Local Collector'
    : is3am
    ? 'HoloTopo · 3 AM Lock — low-glare read-only posture (HTTP 423 write lock in Live Local mode) · Source: Runtime Posture'
    : isStaticDemo
    ? 'HoloTopo · Static 14-Day Replay (Acme Software Factory, 0 backend calls) · Source: Bundled Demo JSON'
    : readOnlyExternal
    ? 'HoloTopo · Live Local (Tier-A Read-Only External Workspace) · Source: Local Git & OTLP Collector'
    : 'HoloTopo · Live Local Observe Mode (0 workflows blocked, GIT_OPTIONAL_LOCKS=0) · Source: Local Git & OTLP Collector';

  const healthTooltip =
    online && state && state.portfolio.overallHealthPct != null
      ? `Estate guardrail health: ${state.portfolio.passingGuardrails ?? 0}/${
          state.portfolio.totalGuardrails ?? 0
        } passing (Δ ${formatDelta(state.portfolio.snapshotDeltaPct)} · Laps ${
          state.portfolio.lapsPassed ?? 0
        }/${state.portfolio.lapsTotal ?? 3} · ${state.topography.totalDirtyFiles} dirty · ${
          state.topography.totalWorktrees
        } WT) · Source: Git & Guardrail Collector`
      : 'Estate guardrail health unavailable (ctx ?) — collector offline · Source: Git & Guardrail Collector';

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
      {/* LEFT: Brand Mark + Menu ▾ + Single Intrinsic-Width [ Aa ▾ ] Display Popover */}
      <div className="topbar-left">
        <div
          className="brand-block ui-fam-b tip-left"
          data-tooltip={brandTooltip}
          aria-label={brandTooltip}
        >
          <span
            className={`ui-fam-b-led brand-dot ${!online || is3am ? 'degraded' : ''}`}
            aria-hidden="true"
          />
          <span className="brand-title">HOLOTOPO</span>
        </div>

        <div className="ui-fam-a-menu-wrap" ref={menuWrapRef}>
          <button
            type="button"
            className={`ui-fam-a ui-fam-a-menu ${openDropdown === 'menu' ? 'is-active' : ''}`}
            data-testid="topbar-menu-btn"
            aria-expanded={openDropdown === 'menu'}
            aria-haspopup="menu"
            onClick={() => setOpenDropdown((cur) => (cur === 'menu' ? null : 'menu'))}
          >
            <span>Menu</span>
            <span className="menu-caret" aria-hidden="true">
              ▾
            </span>
          </button>

          {openDropdown === 'menu' && (
            <div
              className="ui-fam-a-dropdown is-left"
              data-testid="topbar-menu-dropdown"
              role="menu"
              aria-label="HoloTopo pages"
            >
              <div className="ui-fam-a-drop-section">EXPLORE</div>
              <button
                type="button"
                role="menuitem"
                className="ui-fam-a-menuitem"
                data-testid="nav-home-btn"
                onClick={() => handleNavClick('landing')}
              >
                <span>Overview</span>
                <span className="drop-meta">Start Here</span>
              </button>
              <button
                type="button"
                role="menuitem"
                className="ui-fam-a-menuitem is-accent"
                data-testid="nav-builder-btn"
                onClick={() => handleNavClick('builder')}
              >
                <span>Set It Up (Builder)</span>
                <span className="drop-meta">Your Repos</span>
              </button>

              <div className="ui-fam-a-drop-divider" />
              <div className="ui-fam-a-drop-section">REFERENCE</div>
              <button
                type="button"
                role="menuitem"
                className="ui-fam-a-menuitem"
                data-testid="nav-handbook-btn"
                onClick={() => handleNavClick('handbook')}
              >
                <span>Technical Manual</span>
                <span className="drop-meta">Handbook</span>
              </button>
              <button
                type="button"
                role="menuitem"
                className="ui-fam-a-menuitem"
                data-testid="nav-guide-btn"
                onClick={() => handleNavClick('guide')}
              >
                <span>Setup Checklist &amp; OBS</span>
                <span className="drop-meta">Power Users</span>
              </button>
              <button
                type="button"
                role="menuitem"
                className="ui-fam-a-menuitem"
                data-testid="nav-otel-btn"
                onClick={() => handleNavClick('otel')}
              >
                <span>OpenTelemetry Spec</span>
                <span className="drop-meta mono">POST /v1/traces</span>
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

        {/* Display Popover Trigger [ Aa ▾ ] — bounded owner for Text Scale + Theme */}
        <div className="ui-fam-a-menu-wrap" ref={displayWrapRef}>
          <button
            type="button"
            className={`ui-fam-a ui-fam-a-menu display-menu-trigger ${
              openDropdown === 'display' ? 'is-active' : ''
            } ${isCustomScale ? 'is-customized' : ''}`}
            data-testid="display-menu-btn"
            aria-expanded={openDropdown === 'display'}
            aria-haspopup="dialog"
            data-tooltip={`Display settings · Text ${scalePct}% (${tierShort}) · ${
              theme === 'graphite' ? 'Graphite' : 'Light'
            } theme`}
            aria-label={`Display settings (Text ${scalePct}%, ${theme} theme)`}
            onClick={() => setOpenDropdown((cur) => (cur === 'display' ? null : 'display'))}
          >
            <span className="display-aa-glyph">Aa</span>
            {isCustomScale && <span className="display-tier-badge mono">· {tierShort}</span>}
            <span className="menu-caret" aria-hidden="true">
              ▾
            </span>
          </button>

          {openDropdown === 'display' && (
            <div
              className="ui-fam-a-dropdown is-left display-menu-dropdown"
              data-testid="display-menu-dropdown"
              role="dialog"
              aria-label="Display text size and theme"
            >
              <div className="ui-fam-a-drop-section">TEXT &amp; HUD SCALE</div>

              <div className="display-preset-grid" role="group" aria-label="Text size presets">
                {SCALE_PRESETS.map((preset) => {
                  const active = Math.abs(textScale - preset.value) < 0.01;
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      data-testid={`scale-preset-${preset.id}`}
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
                  data-testid="text-scale-reset"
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
                  Auto-fit for {viewportSize.w}×{viewportSize.h}
                </span>
                {isCustomScale && (
                  <button
                    type="button"
                    className="display-reset-link"
                    onClick={onResetTextScale}
                  >
                    Reset to Auto
                  </button>
                )}
              </div>

              <div className="ui-fam-a-drop-divider" />
              <div className="ui-fam-a-drop-section">APPEARANCE</div>

              <div className="display-theme-seg" role="group" aria-label="Cockpit color theme">
                <button
                  type="button"
                  className={`display-theme-btn ${theme === 'graphite' ? 'is-active' : ''}`}
                  data-testid={theme === 'light' ? 'theme-toggle' : undefined}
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
                  data-testid={theme === 'graphite' ? 'theme-toggle' : undefined}
                  aria-pressed={theme === 'light'}
                  onClick={() => {
                    if (theme !== 'light') onToggleTheme();
                  }}
                >
                  Light
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* CENTER: Recessed Lens Rail (Meridian-Centered on >= 1840px displays) */}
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
            aria-pressed={isTraceTheatre}
            className={`ui-fam-a overlay-btn ${isTraceTheatre ? 'active is-active' : ''}`}
            onClick={onToggleTrace}
            title="Hotkey 6 · Toggle full Trace timeline & origin-to-destination view"
          >
            <kbd>6</kbd>
            <span>Trace</span>
          </button>
        )}
      </nav>

      {/* RIGHT: Borderless Family-B Readouts | Divider | Alerts + 3 AM Lock + More ▾ */}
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
              title={`Open Radar Watchlist to triage ${alertCount} active breach/fault/error peak(s)`}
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
            className={`ui-fam-a tip-right ${is3am ? 'is-warn is-active' : ''}`}
            data-testid="mode-toggle"
            aria-pressed={is3am}
            onClick={onToggleMode}
            disabled={busyAction !== null}
            data-tooltip="Dim glare & lock all writes (read-only late-night posture)"
            aria-label="Dim glare and lock all writes (read-only late-night posture)"
          >
            {is3am ? '3 AM Locked' : '3 AM Lock'}
          </button>

          <div className="ui-fam-a-menu-wrap" ref={moreWrapRef}>
            <button
              type="button"
              className={`ui-fam-a ui-fam-a-menu ${openDropdown === 'more' ? 'is-active' : ''}`}
              data-testid="topbar-more-btn"
              aria-expanded={openDropdown === 'more'}
              aria-haspopup="menu"
              onClick={() => setOpenDropdown((cur) => (cur === 'more' ? null : 'more'))}
            >
              {filterMode !== 'all' && <span className="more-filter-dot" aria-hidden="true" />}
              <span>More</span>
              <span className="menu-caret" aria-hidden="true">
                ▾
              </span>
            </button>

            {openDropdown === 'more' && (
              <div
                className="ui-fam-a-dropdown is-right topbar-more-dropdown"
                data-testid="topbar-more-menu"
                role="menu"
                aria-label="Topography filter and workspace tools"
              >
                <div className="ui-fam-a-drop-section">TOPOGRAPHY FILTER</div>
                <div className="more-filter-grid" role="group" aria-label="Filter repositories">
                  {FILTERS.map((f) => (
                    <button
                      key={f.id}
                      type="button"
                      data-testid={`filter-${f.id}`}
                      aria-pressed={filterMode === f.id}
                      className={`ui-fam-a more-filter-btn ${
                        filterMode === f.id ? 'is-active' : ''
                      }`}
                      onClick={() => {
                        onSetFilter(f.id);
                        setOpenDropdown(null);
                      }}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>

                <div className="ui-fam-a-drop-divider" />
                <div className="ui-fam-a-drop-section">VIEW &amp; CAMERA</div>

                <button
                  type="button"
                  role="menuitem"
                  className="ui-fam-a-menuitem"
                  data-testid="cam-reset-btn"
                  onClick={() => {
                    onResetCamera();
                    setOpenDropdown(null);
                  }}
                >
                  <span>0 Reset Camera</span>
                  <span className="drop-meta">Overview</span>
                </button>

                <button
                  type="button"
                  role="menuitem"
                  className="ui-fam-a-menuitem"
                  data-testid="share-view-btn"
                  onClick={() => {
                    onShareView();
                    setOpenDropdown(null);
                  }}
                >
                  <span>{shareCopied ? 'Copied View Link!' : 'Share View'}</span>
                  <span className="drop-meta">Copy URL</span>
                </button>

                <div className="ui-fam-a-drop-divider" />
                <div className="ui-fam-a-drop-section">GUIDED &amp; WORKSPACE</div>

                <button
                  type="button"
                  role="menuitem"
                  className="ui-fam-a-menuitem"
                  data-testid="start-briefing-btn"
                  onClick={() => {
                    onToggleBriefing();
                    setOpenDropdown(null);
                  }}
                >
                  <span>{briefingActive ? 'Exit 4-Step Tour' : '▶ 4-Step Tour'}</span>
                  <span className="drop-meta">Quick Guide</span>
                </button>

                <button
                  type="button"
                  role="menuitem"
                  className="ui-fam-a-menuitem"
                  data-testid="open-full-cockpit-btn"
                  onClick={() => {
                    onToggleFullCockpit();
                    setOpenDropdown(null);
                  }}
                >
                  <span>
                    {fullCockpitOpen ? 'Return to Full Map' : 'Full 3-Pane Cockpit'}
                  </span>
                  <span className="drop-meta">{fullCockpitOpen ? 'Open Map' : 'Radar + Pulse'}</span>
                </button>

                {!isStaticDemo && (
                  <>
                    <div className="ui-fam-a-drop-divider" />
                    <div className="ui-fam-a-drop-section">LIVE LOCAL ACTIONS</div>

                    <button
                      type="button"
                      role="menuitem"
                      className="ui-fam-a-menuitem"
                      data-testid="take-snapshot-btn"
                      disabled={mutationsLocked}
                      onClick={() => {
                        onTakeSnapshot();
                        setOpenDropdown(null);
                      }}
                    >
                      <span>{busyAction === 'snapshot' ? 'Taking Snapshot…' : 'Take Snapshot'}</span>
                      <span className="drop-meta mono">SQLite WAL</span>
                    </button>

                    <div className="more-reset-row">
                      <button
                        type="button"
                        role="menuitem"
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
                          {confirmReset ? 'Step 2/2' : '2-Step'}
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
