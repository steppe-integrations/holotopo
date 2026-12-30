import { useEffect, useRef, useState } from 'react';
import type { AppView, DemoTimelineManifest, HudState, RiverDetent, RiverTab } from '../../types';
import { formatSpeed } from '../../utils/traceTheatre';
import type { TracePlaybackSpeed, TraceTheatreHop } from '../../utils/traceTheatre';
import { InfoPopover } from './InfoPopover';
import { PulseWaveform } from './PulseWaveform';
import type { PulseScrubReadout } from './PulseWaveform';
import { TimelineScrubber } from './TimelineScrubber';
import { TraceDeck } from './TraceDeck';
import { TripartiteFlow, WorkstreamsPanel } from './TripartiteFlow';

interface ActivityRiverProps {
  state: HudState | null;
  online: boolean;
  activeTab: RiverTab;
  detent: RiverDetent;
  selectedRepoId: string | null;
  traceActive: boolean;
  traceHops: TraceTheatreHop[];
  traceStepIndex: number;
  tracePaused: boolean;
  traceSpeed: TracePlaybackSpeed;
  showScrubber?: boolean;
  demoManifest?: DemoTimelineManifest | null;
  demoDayIndex?: number;
  timelinePlaying?: boolean;
  loadingDemoDay?: boolean;
  onSelectDay?: (dayIndex: number) => void;
  onPrevDay?: () => void;
  onNextDay?: () => void;
  onToggleTimelinePlay?: () => void;
  onHoverRepo?: (repoId: string | null) => void;
  onSetTab: (tab: RiverTab) => void;
  onSetDetent: (detent: RiverDetent) => void;
  customHeightPx?: number | null;
  onCustomResizeHeight?: (heightPx: number) => void;
  onFocusRepo: (repoId: string, focusRuleId?: string) => void;
  onInspectFromTrace: (repoId: string) => void;
  onCollapseTraceToRibbon?: () => void;
  onCloseDock?: () => void;
  onNavigate?: (view: AppView, query?: string) => void;
}

const PRIMARY_TABS: Array<{ id: RiverTab; label: string; moduleKey?: string }> = [
  { id: 'river', label: 'Time Pulse' },
  { id: 'flow', label: 'Crew Flow', moduleKey: 'crew-progress-flow' },
  { id: 'otel', label: 'OTel', moduleKey: 'trace-theatre-otel' },
];

const MORE_TABS: Array<{ id: RiverTab; label: string; moduleKey?: string }> = [
  { id: 'snapshots', label: 'Snapshots' },
  { id: 'ontology', label: 'Ontology' },
  { id: 'laps', label: 'Laps' },
  { id: 'workstreams', label: 'Workstreams', moduleKey: 'crew-progress-flow' },
];

const DETENTS: Array<{ id: RiverDetent; glyph: string; title: string }> = [
  { id: 'compact', glyph: 'S', title: 'Small dock strip' },
  { id: 'std', glyph: 'M', title: 'Medium dock height' },
  { id: 'tall', glyph: 'L', title: 'Large dock height' },
  {
    id: 'half',
    glyph: '½',
    title: 'Half screen (50%) — full view for Crew Flow, OTel & Ontology',
  },
];

const OTLP_QUICKWIRE = 'OTEL_EXPORTER_OTLP_TRACES_ENDPOINT=http://127.0.0.1:8896/v1/traces';

function sourceBadgeLabel(source: string): string {
  if (source === 'internal_scan') return 'SCAN';
  return 'OTLP';
}

export function ActivityRiver({
  state,
  online,
  activeTab,
  detent,
  selectedRepoId,
  traceActive,
  traceHops,
  traceStepIndex,
  tracePaused,
  traceSpeed,
  showScrubber = false,
  demoManifest = null,
  demoDayIndex = 13,
  timelinePlaying = false,
  loadingDemoDay = false,
  onSelectDay,
  onPrevDay,
  onNextDay,
  onToggleTimelinePlay,
  onHoverRepo,
  onSetTab,
  onSetDetent,
  customHeightPx = null,
  onCustomResizeHeight,
  onFocusRepo,
  onInspectFromTrace,
  onCollapseTraceToRibbon,
  onCloseDock,
  onNavigate,
}: ActivityRiverProps) {
  const [copiedOtlp, setCopiedOtlp] = useState<boolean>(false);
  const [scrubReadout, setScrubReadout] = useState<PulseScrubReadout | null>(null);
  const [hoveredDayIndex, setHoveredDayIndex] = useState<number | null>(null);
  const [moreOpen, setMoreOpen] = useState<boolean>(false);
  const [resizing, setResizing] = useState<boolean>(false);
  const moreWrapRef = useRef<HTMLDivElement | null>(null);
  const dockRef = useRef<HTMLElement | null>(null);
  const resizeDragRef = useRef<{ startY: number; startH: number } | null>(null);

  useEffect(() => {
    if (!moreOpen) return;
    const onDown = (e: MouseEvent) => {
      if (moreWrapRef.current?.contains(e.target as Node)) return;
      setMoreOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopImmediatePropagation();
        setMoreOpen(false);
      }
    };
    window.addEventListener('mousedown', onDown);
    window.addEventListener('keydown', onKey, true);
    return () => {
      window.removeEventListener('mousedown', onDown);
      window.removeEventListener('keydown', onKey, true);
    };
  }, [moreOpen]);

  const snapshots = state?.snapshots ?? [];
  const gitTraceHops = state?.traceHops ?? [];
  const otel = state?.otel ?? null;
  const pf = state?.progressFeed ?? null;
  const modules = state?.modules;
  const activeFaultCount = state
    ? state.repos.filter(
        (r) => r.activeFaults.length > 0 || r.hasCriticalBreach || r.otel.errorCount > 0
      ).length
    : 0;
  const milestoneCount = demoManifest
    ? demoManifest.days.filter((d) =>
        /snapshot|baseline|resolved|lap\s*\d|checkpoint|verdict/i.test(d.headline)
      ).length
    : gitTraceHops.filter((h) => h.isMilestone).length;

  const visiblePrimaryTabs = PRIMARY_TABS.filter(
    (tab) => !tab.moduleKey || modules?.[tab.moduleKey] !== false
  );
  const visibleMoreTabs = MORE_TABS.filter(
    (tab) => !tab.moduleKey || modules?.[tab.moduleKey] !== false
  );
  const activeMoreTab = visibleMoreTabs.find((t) => t.id === activeTab) ?? null;

  const safeTraceIdx =
    traceHops.length > 0 ? Math.max(0, Math.min(traceHops.length - 1, traceStepIndex)) : 0;
  const activeTraceHop = traceHops[safeTraceIdx] ?? null;

  const isCustomHeight = customHeightPx !== null;
  const effectiveDetent: RiverDetent =
    customHeightPx === null
      ? detent
      : customHeightPx < 145
      ? 'compact'
      : customHeightPx >= 400
      ? 'half'
      : customHeightPx >= 290
      ? 'tall'
      : 'std';

  const renderSnapshotsSvg = () => {
    const chartW = 760;
    const chartH =
      effectiveDetent === 'half'
        ? 260
        : effectiveDetent === 'tall'
        ? 210
        : effectiveDetent === 'compact'
        ? 36
        : 126;
    const padL = 42;
    const padR = 24;
    const padT = 16;
    const padB = effectiveDetent === 'compact' ? 6 : 24;
    const plotW = chartW - padL - padR;
    const plotH = Math.max(20, chartH - padT - padB);

    const pts = snapshots.map((s, idx) => {
      const x =
        snapshots.length === 1
          ? padL + plotW / 2
          : padL + (idx * plotW) / Math.max(1, snapshots.length - 1);
      const pct = Math.max(0, Math.min(100, s.overallHealthPct));
      const y = padT + plotH - (pct / 100) * plotH;
      return { x, y, pct, s };
    });

    const polyline = pts.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');

    return (
      <svg
        data-testid="snapshot-trend-svg"
        viewBox={`0 0 ${chartW} ${chartH}`}
        width="100%"
        height={chartH}
        role="img"
        aria-label="Snapshot Health Trend"
      >
        {[100, 50, 0].map((tick) => {
          const y = padT + plotH - (tick / 100) * plotH;
          return (
            <g key={tick}>
              <line
                x1={padL}
                y1={y}
                x2={chartW - padR}
                y2={y}
                stroke="var(--line-0)"
                strokeDasharray={tick === 0 ? undefined : '3 3'}
              />
              {effectiveDetent !== 'compact' && (
                <text
                  x={padL - 6}
                  y={y + 3}
                  textAnchor="end"
                  fill="var(--ink-2)"
                  fontSize="11"
                  fontFamily="var(--font-mono)"
                >
                  {tick}%
                </text>
              )}
            </g>
          );
        })}

        {pts.length > 1 && (
          <polyline
            fill="none"
            stroke="var(--cyan)"
            strokeWidth="2.2"
            strokeLinejoin="round"
            points={polyline}
          />
        )}

        {pts.map((pt) => (
          <g key={pt.s.id}>
            <circle
              data-testid="snapshot-point"
              cx={pt.x}
              cy={pt.y}
              r="5"
              fill="var(--cyan)"
              stroke="var(--bg-1)"
              strokeWidth="1.8"
            >
              <title>
                #{pt.s.id} {pt.s.label}: {pt.pct}% ({pt.s.passingGuardrails}/{pt.s.totalGuardrails})
              </title>
            </circle>
            {effectiveDetent !== 'compact' && (
              <>
                <text
                  x={pt.x}
                  y={Math.max(12, pt.y - 8)}
                  textAnchor="middle"
                  fill="var(--ink-0)"
                  fontSize="11"
                  fontWeight="700"
                  fontFamily="var(--font-mono)"
                >
                  {pt.pct}%
                </text>
                <text
                  x={pt.x}
                  y={chartH - 5}
                  textAnchor="middle"
                  fill="var(--ink-2)"
                  fontSize="11"
                  fontFamily="var(--font-mono)"
                >
                  #{pt.s.id} {pt.s.label.slice(0, 14)}
                </text>
              </>
            )}
          </g>
        ))}
      </svg>
    );
  };

  const renderOtelTab = () => {
    if (!otel) return null;
    const spans = otel.recentSpans;
    const maxDur = Math.max(1, ...spans.map((s) => s.durationMs));

    return (
      <div className="form-stack" data-testid="otel-waterfall-panel">
        <div className="quickwire-bar">
          <div className="row-between" style={{ gap: 8, flexWrap: 'wrap' }}>
            <div className="chip-row" style={{ alignItems: 'center' }}>
              <span className="pill pill-cyan">OTLP/HTTP JSON · POST /v1/traces</span>
              <code className="mono small" style={{ color: 'var(--ink-0)' }}>
                {OTLP_QUICKWIRE}
              </code>
              <button
                type="button"
                className="ui-fam-a"
                onClick={() => {
                  void navigator.clipboard?.writeText(OTLP_QUICKWIRE);
                  setCopiedOtlp(true);
                  window.setTimeout(() => setCopiedOtlp(false), 2400);
                }}
              >
                {copiedOtlp ? 'Copied — paste into your terminal' : 'Copy'}
              </button>
            </div>
            <div className="chip-row">
              <span className="pill">{otel.totalSpans} spans</span>
              <span className="pill">{otel.activeTraceCount} traces</span>
              {otel.totalSpans > 0 && otel.p95DurationMs != null && (
                <span className="pill">p95 {Math.round(otel.p95DurationMs)}ms</span>
              )}
              {otel.errorSpans > 0 && (
                <span className="pill pill-breach">{otel.errorSpans} ERROR</span>
              )}
            </div>
          </div>
        </div>

        {spans.length === 0 ? (
          <div className="muted small">
            No OpenTelemetry spans ingested yet. Send OTLP/HTTP JSON to{' '}
            <span className="mono">POST /v1/traces</span> (or take a snapshot) to stream live traces
            here and into <span className="mono">6 Trace</span>.
          </div>
        ) : (
          <div className="otel-span-list">
            {spans
              .slice(0, effectiveDetent === 'compact' ? 3 : effectiveDetent === 'half' ? 48 : 24)
              .map((span) => {
              const isErr = span.statusCode === 'ERROR';
              const barPct = Math.max(4, Math.min(100, (span.durationMs / maxDur) * 100));
              const isClickable = Boolean(span.repoId);

              return (
                <div
                  key={`${span.traceId}-${span.spanId}-${String(span.id)}`}
                  data-testid="otel-span-row"
                  className={`otel-span-row ${isErr ? 'is-error' : ''} ${
                    isClickable ? 'is-clickable' : ''
                  }`}
                  onClick={() => {
                    if (span.repoId) onFocusRepo(span.repoId);
                  }}
                  role={isClickable ? 'button' : undefined}
                  tabIndex={isClickable ? 0 : undefined}
                  onKeyDown={(e) => {
                    if (isClickable && (e.key === 'Enter' || e.key === ' ')) {
                      e.preventDefault();
                      if (span.repoId) onFocusRepo(span.repoId);
                    }
                  }}
                >
                  <span className="mono muted txt-xs">
                    {span.traceId.slice(0, 8)}
                  </span>
                  <span className="mono txt-sm fw-bold">
                    {span.repoId ?? span.serviceName}
                  </span>
                  <span
                    className="mono txt-sm otel-op-clip"
                    title={span.operation}
                  >
                    {span.parentSpanId ? '↳ ' : ''}
                    {span.operation}
                  </span>
                  <div className="otel-dur-track">
                    <div
                      className={`otel-dur-fill ${isErr ? 'is-error' : ''}`}
                      style={{ width: `${barPct}%` }}
                    />
                  </div>
                  <span className="mono small" style={{ textAlign: 'right' }}>
                    {Math.round(span.durationMs)}ms
                  </span>
                  <span
                    className={`pill ${
                      isErr ? 'pill-breach' : span.statusCode === 'OK' ? 'pill-ok' : ''
                    }`}
                  >
                    {span.statusCode}
                  </span>
                  <span className="pill">{sourceBadgeLabel(span.source)}</span>
                </div>
              );
            })}
          </div>
        )}
      </div>
    );
  };

  const tabCountLabel = (tabId: RiverTab): string => {
    if (!online) return '';
    if (tabId === 'flow' && pf?.connected) return ` (${pf.agents.length})`;
    if (tabId === 'workstreams' && pf?.connected) return ` (${pf.pct ?? 0}%)`;
    if (tabId === 'otel' && otel) return ` (${otel.totalSpans})`;
    if (tabId === 'snapshots' && state) return ` (${state.snapshots.length})`;
    if (tabId === 'laps' && state)
      return ` (${state.portfolio.lapsPassed ?? 0}/${state.portfolio.lapsTotal ?? 3})`;
    return '';
  };

  return (
    <section
      ref={dockRef}
      className={`river-dock ${resizing ? 'is-resizing' : ''}`}
      data-testid="activity-river"
      aria-label={traceActive ? 'Trace Deck' : 'Physical Time-Machine Pulse Dock'}
    >
      {/* Tactile draggable top splitter handle (double-click toggles M <-> Half Screen) */}
      <div
        className={`river-resize-handle ${resizing ? 'is-resizing' : ''}`}
        data-testid="river-resize-handle"
        role="separator"
        aria-orientation="horizontal"
        aria-label="Drag to resize bottom panel (double-click for half screen)"
        title="Drag up/down to resize · Double-click for half screen"
        onPointerDown={(e) => {
          if (e.button !== 0 || !onCustomResizeHeight || !dockRef.current) return;
          e.preventDefault();
          try {
            e.currentTarget.setPointerCapture(e.pointerId);
          } catch {
            // Ignore synthetic events without active pointer
          }
          resizeDragRef.current = {
            startY: e.clientY,
            startH: dockRef.current.getBoundingClientRect().height,
          };
          setResizing(true);
        }}
        onPointerMove={(e) => {
          if (!resizeDragRef.current || !onCustomResizeHeight) return;
          const deltaY = resizeDragRef.current.startY - e.clientY;
          onCustomResizeHeight(resizeDragRef.current.startH + deltaY);
        }}
        onPointerUp={(e) => {
          if (!resizeDragRef.current) return;
          resizeDragRef.current = null;
          setResizing(false);
          if (e.currentTarget.hasPointerCapture(e.pointerId)) {
            e.currentTarget.releasePointerCapture(e.pointerId);
          }
        }}
        onPointerCancel={() => {
          resizeDragRef.current = null;
          setResizing(false);
        }}
        onDoubleClick={() => {
          onSetDetent(detent === 'half' && !isCustomHeight ? 'std' : 'half');
        }}
      >
        <span className="river-resize-grip" aria-hidden="true" />
      </div>

      <div className="river-header">
        <div className="river-header-left">
          {traceActive ? (
            <>
              <span className="stage-label" style={{ color: '#e4b165' }}>
                TRACE DECK
              </span>
              <span
                className={`pill trace-hop-pill ${
                  activeTraceHop?.severity === 'error' ? 'pill-breach' : 'pill-warn'
                }`}
                data-testid="trace-hop-pill"
                style={{ maxWidth: 460 }}
              >
                {activeTraceHop
                  ? `${activeTraceHop.isOtel ? 'OTEL TRACE' : 'TRACE DECK'} · HOP ${
                      safeTraceIdx + 1
                    } / ${traceHops.length} · ${tracePaused ? 'PAUSED' : 'PLAYING'} · ${formatSpeed(
                      traceSpeed
                    )}`
                  : 'TRACE DECK · 0 HOPS'}
              </span>
            </>
          ) : (
            <div className="river-tabs" role="tablist" aria-label="Pulse dock views">
              {visiblePrimaryTabs.map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={activeTab === tab.id}
                  data-testid={`river-tab-${tab.id}`}
                  className={`ui-fam-a river-tab-btn ${activeTab === tab.id ? 'active is-active' : ''}`}
                  onClick={() => {
                    onSetTab(tab.id);
                    setMoreOpen(false);
                  }}
                >
                  {tab.label}
                  {tabCountLabel(tab.id)}
                </button>
              ))}

              <div className="ui-fam-a-menu-wrap" ref={moreWrapRef}>
                <button
                  type="button"
                  className={`ui-fam-a ui-fam-a-menu river-tab-btn ${
                    activeMoreTab || moreOpen ? 'active is-active' : ''
                  }`}
                  data-testid="river-tab-more"
                  aria-expanded={moreOpen}
                  aria-haspopup="menu"
                  onClick={() => setMoreOpen((v) => !v)}
                >
                  <span>{activeMoreTab ? `More · ${activeMoreTab.label}` : 'More'}</span>
                  <span className="menu-caret" aria-hidden="true">
                    ▾
                  </span>
                </button>

                {moreOpen && (
                  <div
                    className="ui-fam-a-dropdown is-up is-left river-more-dropdown"
                    data-testid="river-more-menu"
                    role="menu"
                    aria-label="Additional river views"
                  >
                    {visibleMoreTabs.map((tab) => (
                      <button
                        key={tab.id}
                        type="button"
                        role="menuitem"
                        data-testid={`river-tab-${tab.id}`}
                        className={`ui-fam-a-menuitem ${activeTab === tab.id ? 'is-active' : ''}`}
                        onClick={() => {
                          onSetTab(tab.id);
                          setMoreOpen(false);
                        }}
                      >
                        <span>{tab.label}</span>
                        <span className="drop-meta">{tabCountLabel(tab.id).trim()}</span>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>

        {!traceActive && activeTab === 'river' && online && state && (
          <div className="river-pulse-legend mono" aria-hidden="true">
            {scrubReadout ? (
              <span className={`pulse-legend-scrub ${scrubReadout.isFault ? 'is-sacred' : ''}`}>
                <strong>{scrubReadout.label}</strong> · {scrubReadout.detail}
              </span>
            ) : (
              <>
                <span className="pulse-leg-item">
                  <i className="pulse-swatch is-emerald" />
                  {demoManifest ? `${state.topography.totalDirtyFiles}D` : `${gitTraceHops.length}c`}
                </span>
                <span className="pulse-leg-item">
                  <i className="pulse-swatch is-cyan-dash" />
                  {otel?.totalSpans ?? 0} otel
                </span>
                <span className="pulse-leg-item">
                  <i className="pulse-swatch is-diamond" />
                  {milestoneCount} ms
                </span>
                {activeFaultCount > 0 && (
                  <span className="pulse-leg-item is-sacred">
                    <i className="pulse-swatch is-sacred" />
                    {activeFaultCount}!
                  </span>
                )}
                <span className="pulse-scrub-hint">drag wave to time-travel</span>
              </>
            )}
          </div>
        )}

        {/* Uniform Top-Right Family-C Windowing Controls: (i), S, M, L, ↙ (in Trace), × */}
        <div className="ui-fam-c-group" role="group" aria-label="Dock sizing and controls">
          <InfoPopover
            topicId={traceActive ? 'trace' : 'pulse'}
            align="up-right"
            onOpenFieldGuide={onNavigate}
          />
          {DETENTS.map((d) => (
            <button
              key={d.id}
              type="button"
              data-testid={`detent-${d.id}`}
              className={`ui-fam-c ui-fam-c-detent ${
                !isCustomHeight && detent === d.id ? 'active is-active' : ''
              }`}
              onClick={() => onSetDetent(d.id)}
              title={d.title}
              aria-label={d.title}
              aria-pressed={!isCustomHeight && detent === d.id}
            >
              {d.glyph}
            </button>
          ))}
          {traceActive && onCollapseTraceToRibbon && (
            <button
              type="button"
              className="ui-fam-c ui-fam-c-collapse"
              data-testid="trace-deck-collapse-btn"
              onClick={onCollapseTraceToRibbon}
              title="Collapse Trace Theatre back to Tier 1 Floating Trace Ribbon"
              aria-label="Collapse to Floating Trace Ribbon"
            >
              ↙
            </button>
          )}
          {onCloseDock && !traceActive && (
            <button
              type="button"
              className="ui-fam-c ui-fam-c-close"
              data-testid="close-pulse-dock-btn"
              onClick={onCloseDock}
              title="Close Pulse dock to return to full-bleed 3D map"
              aria-label="Close Pulse dock"
            >
              ×
            </button>
          )}
        </div>
      </div>

      {traceActive && online && state ? (
        <TraceDeck
          hops={traceHops}
          stepIndex={safeTraceIdx}
          onInspectRepo={onInspectFromTrace}
        />
      ) : (
        <>
          <div className={`river-body ${activeTab === 'river' ? 'is-pulse-body' : ''}`}>
            {!online || !state ? (
              <div className="muted mono small" style={{ padding: '8px 12px' }}>
                Activity River awaiting telemetry — unverified history shown honestly as ctx ?.
              </div>
            ) : activeTab === 'river' ? (
              <PulseWaveform
                state={state}
                demoManifest={showScrubber ? demoManifest : null}
                demoDayIndex={demoDayIndex}
                hoveredDayIndex={hoveredDayIndex}
                detent={effectiveDetent}
                selectedRepoId={selectedRepoId}
                onSelectDay={onSelectDay}
                onHoverDay={setHoveredDayIndex}
                onHoverRepo={onHoverRepo}
                onFocusRepo={(id) => onFocusRepo(id)}
                onScrubChange={setScrubReadout}
              />
            ) : activeTab === 'flow' ? (
              <TripartiteFlow
                progressFeed={pf}
                online={online}
                detent={effectiveDetent === 'half' ? 'tall' : effectiveDetent}
                onFocusRepo={(repoId) => onFocusRepo(repoId)}
              />
            ) : activeTab === 'workstreams' ? (
              <WorkstreamsPanel
                progressFeed={pf}
                online={online}
                detent={effectiveDetent === 'half' ? 'tall' : effectiveDetent}
                onFocusRepo={(repoId) => onFocusRepo(repoId)}
              />
            ) : activeTab === 'otel' ? (
              renderOtelTab()
            ) : activeTab === 'snapshots' ? (
              <div>{renderSnapshotsSvg()}</div>
            ) : activeTab === 'ontology' ? (
              <div className="river-ontology-grid">
                {state.ontologyCoverage.map((item) => {
                  const pct = Math.max(0, Math.min(100, item.coveragePct));
                  return (
                    <div key={item.id} className="river-ont-card">
                      <div className="row-between">
                        <strong className="txt-md">{item.intuitivePractice}</strong>
                        <span className="mono fw-bold">
                          {pct}%
                        </span>
                      </div>
                      <div className="row-between">
                        <span className="pill pill-cyan">{item.ontologyAxis}</span>
                        <span className="muted mono txt-xs">
                          {item.matchedRepoCount}/{item.totalRepos} repos · {item.evidenceCount} hits
                        </span>
                      </div>
                      <svg viewBox="0 0 220 8" width="100%" height="8" aria-hidden="true">
                        <rect x="0" y="1" width="220" height="6" rx="2" fill="var(--bg-0)" />
                        <rect
                          x="0"
                          y="1"
                          width={Math.max(pct > 0 ? 6 : 0, (pct / 100) * 220)}
                          height="6"
                          rx="2"
                          fill={pct >= 40 ? 'var(--emerald)' : 'var(--cyan)'}
                        />
                      </svg>
                      <div className="chip-row">
                        {item.matchedRepos.map((repoId) => (
                          <button
                            key={repoId}
                            type="button"
                            className="repo-chip"
                            onClick={() => onFocusRepo(repoId, item.id)}
                          >
                            {repoId}
                          </button>
                        ))}
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="river-laps-grid">
                {state.laps.map((lap) => {
                  const targetRepos = Array.from(
                    new Set(lap.criteria.map((c) => c.repo).filter((r): r is string => Boolean(r)))
                  );
                  return (
                    <div
                      key={lap.id}
                      data-testid={`lap-card-${lap.id}`}
                      className={`lap-card ${lap.passed ? 'is-passed' : ''}`}
                    >
                      <div className="row-between">
                        <strong className="txt-md">{lap.title}</strong>
                        <span className={`pill ${lap.passed ? 'pill-ok' : 'pill-warn'}`}>
                          {lap.passed ? 'PASS' : 'PENDING'}
                        </span>
                      </div>
                      <div className="muted txt-sm">
                        {lap.goal}
                      </div>
                      <div className="lap-criteria-list">
                        {lap.criteria.map((c, idx) => (
                          <div key={idx} className="lap-criterion-row txt-sm">
                            <span
                              className="mono"
                              style={{ color: c.passed ? 'var(--emerald)' : 'var(--amber)' }}
                            >
                              {c.passed ? '✓' : '○'}
                            </span>
                            <span>{c.label}</span>
                          </div>
                        ))}
                      </div>
                      {targetRepos.length > 0 && (
                        <div className="chip-row" style={{ marginTop: 'auto' }}>
                          {targetRepos.map((repoId) => (
                            <button
                              key={repoId}
                              type="button"
                              data-testid={`lap-focus-${repoId}`}
                              className="repo-chip"
                              onClick={() => onFocusRepo(repoId)}
                            >
                              Focus {repoId}
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {showScrubber && onSelectDay && onPrevDay && onNextDay && onToggleTimelinePlay && (
            <TimelineScrubber
              manifest={demoManifest}
              dayIndex={demoDayIndex}
              hoveredDayIndex={hoveredDayIndex}
              playing={timelinePlaying}
              loadingDay={loadingDemoDay}
              onSelectDay={onSelectDay}
              onHoverDay={setHoveredDayIndex}
              onHoverRepo={onHoverRepo}
              onPrevDay={onPrevDay}
              onNextDay={onNextDay}
              onTogglePlay={onToggleTimelinePlay}
            />
          )}
        </>
      )}
    </section>
  );
}
