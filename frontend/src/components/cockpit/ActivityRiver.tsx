import { useMemo, useRef, useState } from 'react';
import { getFactoryZone } from '../../engine/terrainMath';
import type {
  AppMode,
  DemoTimelineManifest,
  HudState,
  RiverDetent,
  RuntimeMode,
} from '../../types';
import { formatSpeed } from '../../utils/traceTheatre';
import type { TracePlaybackSpeed, TraceTheatreHop } from '../../utils/traceTheatre';
import { PulseWaveform } from './PulseWaveform';
import type { PulseScrubReadout, RiverLens } from './PulseWaveform';
import { TraceDeck } from './TraceDeck';

export interface ActivityRiverProps {
  state: HudState | null;
  online: boolean;
  runtimeMode: RuntimeMode;
  effectiveMode: AppMode;
  activeLenses: RiverLens[];
  detent: RiverDetent;
  collapsed?: boolean;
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
  onToggleLens: (lens: RiverLens) => void;
  onSoloLens: (lens: RiverLens) => void;
  onSetDetent: (detent: RiverDetent) => void;
  onToggleCollapse?: () => void;
  customHeightPx?: number | null;
  onCustomResizeHeight?: (heightPx: number) => void;
  onFocusRepo: (repoId: string, focusRuleId?: string) => void;
  onInspectFromTrace: (repoId: string) => void;
}

const LENS_DEFS: Array<{ id: RiverLens; label: string; summary: string }> = [
  {
    id: 'pulse',
    label: 'Pulse',
    summary: 'Commits/activity, OTel flow, milestone diamonds & Sacred Red fault spikes',
  },
  {
    id: 'crew',
    label: 'Crew',
    summary: 'Active crew & agent activity across Production, R&D, Product & Creative',
  },
  {
    id: 'zones',
    label: 'Zones / R&D',
    summary: 'West (Product & Production) vs. East (R&D Lab & Creative Space) balance',
  },
  {
    id: 'otel',
    label: 'OTel',
    summary: 'OpenTelemetry OK spans, latency/buildup pressure & ERROR bursts',
  },
];

const DETENTS: Array<{ id: RiverDetent; label: string; title: string }> = [
  { id: 'compact', label: 'Compact', title: 'Compact (76px): slim River sparkline + source strip' },
  { id: 'std', label: 'Std', title: 'Standard: balanced multi-line Fleet River' },
  { id: 'tall', label: 'Tall', title: 'Tall: expanded Fleet River observatory' },
  { id: 'half', label: '½', title: 'Half screen (50%) — expanded multi-line Fleet River' },
];

export function ActivityRiver({
  state,
  online,
  runtimeMode,
  effectiveMode,
  activeLenses,
  detent,
  collapsed = false,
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
  onToggleLens,
  onSoloLens,
  onSetDetent,
  onToggleCollapse,
  customHeightPx = null,
  onCustomResizeHeight,
  onFocusRepo,
  onInspectFromTrace,
}: ActivityRiverProps) {
  const [scrubReadout, setScrubReadout] = useState<PulseScrubReadout | null>(null);
  const [hoveredDayIndex, setHoveredDayIndex] = useState<number | null>(null);
  const [resizing, setResizing] = useState<boolean>(false);

  const dockRef = useRef<HTMLElement | null>(null);
  const resizeDragRef = useRef<{ startY: number; startH: number } | null>(null);

  const normalizedLenses: RiverLens[] =
    activeLenses && activeLenses.length > 0 ? activeLenses : ['pulse'];
  const activeSet = useMemo(() => new Set<RiverLens>(normalizedLenses), [normalizedLenses]);
  const isMulti = normalizedLenses.length > 1;
  const fourUp = normalizedLenses.length >= 4;

  const safeTraceIdx =
    traceHops.length > 0 ? Math.max(0, Math.min(traceHops.length - 1, traceStepIndex)) : 0;
  const activeTraceHop = traceHops[safeTraceIdx] ?? null;

  const isCustomHeight = customHeightPx !== null;
  const effectiveDetent: RiverDetent =
    customHeightPx === null
      ? detent
      : customHeightPx < 120
      ? 'compact'
      : customHeightPx >= 390
      ? 'half'
      : customHeightPx >= 270
      ? 'tall'
      : 'std';

  const summary = useMemo(() => {
    const repos = state?.repos ?? [];
    const gitHops = state?.traceHops ?? [];
    const otelSpans = state?.otel?.totalSpans ?? 0;
    const otelErrors = state?.otel?.errorSpans ?? 0;
    const activeFaultCount = repos.filter(
      (r) => r.activeFaults.length > 0 || r.hasCriticalBreach || r.otel.errorCount > 0
    ).length;
    const milestoneCount = demoManifest
      ? demoManifest.days.filter((d) =>
          /snapshot|baseline|resolved|lap\s*\d|checkpoint|verdict/i.test(d.headline)
        ).length
      : gitHops.filter((h) => h.isMilestone).length;

    let crewProd = 0;
    let crewRnd = 0;
    let crewSdk = 0;
    let crewCreative = 0;
    for (const r of repos) {
      const z = getFactoryZone(r).id;
      const c = r.crew?.agents.length ?? 0;
      if (z === 'production_line') crewProd += c;
      else if (z === 'rnd_lab') crewRnd += c;
      else if (z === 'product_offering') crewSdk += c;
      else crewCreative += c;
    }

    const totalCrew =
      state?.progressFeed?.agents.length ?? crewProd + crewRnd + crewSdk + crewCreative;
    const activeCrew =
      state?.progressFeed?.activeCount ??
      state?.progressFeed?.agents.filter((a) => a.status === 'active' || a.status === 'recent')
        .length ??
      totalCrew;

    return {
      repoCount: repos.length,
      dirtyFiles: state?.topography.totalDirtyFiles ?? 0,
      commitCount: gitHops.length,
      otelSpans,
      otelErrors,
      activeFaultCount,
      milestoneCount,
      westCount: state?.topography.westCount ?? 0,
      eastCount: state?.topography.eastCount ?? 0,
      healthPct: state?.portfolio.overallHealthPct ?? null,
      crewProd,
      crewRnd,
      crewSdk,
      crewCreative,
      totalCrew,
      activeCrew,
      progressConnected: Boolean(state?.progressFeed?.connected),
      readOnlyExternal: Boolean(state?.workspace.readOnlyExternal),
    };
  }, [state, demoManifest]);

  const renderRestLegend = () => {
    if (!online || !state) {
      return <span className="ro-muted">Telemetry offline (ctx ?)</span>;
    }

    const items: React.ReactNode[] = [];

    if (activeSet.has('pulse')) {
      items.push(
        <span key="leg-pulse-c" className="ro-leg">
          <i className="ro-sw ro-em" />
          {demoManifest
            ? `${fourUp ? '' : 'Commits '}${summary.commitCount}`
            : `${fourUp ? 'C ' : 'Commits '}${summary.commitCount}`}
        </span>
      );
      if (!activeSet.has('otel')) {
        items.push(
          <span key="leg-pulse-o" className="ro-leg">
            <i className={`ro-sw ${activeSet.has('crew') ? 'ro-cy-dash' : 'ro-cy'}`} />
            {fourUp ? `${summary.otelSpans}o` : `OTel ${summary.otelSpans}`}
          </span>
        );
      }
      if (!fourUp && summary.milestoneCount > 0) {
        items.push(
          <span key="leg-pulse-ms" className="ro-leg">
            <i className="ro-dia" />
            {summary.milestoneCount} ms
          </span>
        );
      }
      if (summary.activeFaultCount > 0 && !activeSet.has('otel')) {
        items.push(
          <span key="leg-pulse-f" className="ro-leg ro-co">
            <i className="ro-sw ro-co" />
            {summary.activeFaultCount} fault
          </span>
        );
      }
    }

    if (activeSet.has('crew')) {
      if (isMulti) {
        items.push(
          <span key="leg-crew-m" className="ro-leg">
            <i className="ro-sw ro-cy" />
            <i className="ro-sw ro-am" />
            {fourUp ? `Crew ${summary.totalCrew}` : `Crew ${summary.totalCrew} (Prod/R&D/SDK)`}
          </span>
        );
      } else {
        items.push(
          <span key="leg-crew-prod" className="ro-leg">
            <i className="ro-sw ro-cy" />
            Prod {summary.crewProd}
          </span>,
          <span key="leg-crew-rnd" className="ro-leg">
            <i className="ro-sw ro-am" />
            R&amp;D {summary.crewRnd}
          </span>,
          <span key="leg-crew-sdk" className="ro-leg">
            <i className="ro-sw ro-tl" />
            SDK {summary.crewSdk}
          </span>,
          <span key="leg-crew-cr" className="ro-leg">
            <i className="ro-sw ro-sky-dash" />
            Creative {summary.crewCreative}
          </span>
        );
      }
    }

    if (activeSet.has('zones')) {
      if (isMulti) {
        items.push(
          <span key="leg-zones-m" className="ro-leg">
            <i className="ro-sw ro-sap-dash" />
            <i className="ro-sw ro-vi" />
            West {summary.westCount} / East {summary.eastCount}
          </span>
        );
      } else {
        items.push(
          <span key="leg-zones-w" className="ro-leg">
            <i className="ro-sw ro-cy" />
            West {summary.westCount}
          </span>,
          <span key="leg-zones-e" className="ro-leg">
            <i className="ro-sw ro-vi" />
            East {summary.eastCount}
          </span>
        );
      }
    }

    if (activeSet.has('otel')) {
      items.push(
        <span key="leg-otel-ok" className="ro-leg">
          <i className={`ro-sw ${isMulti ? 'ro-cy-dash' : 'ro-cy'}`} />
          OTel {summary.otelSpans}
        </span>
      );
      if (!fourUp) {
        items.push(
          <span key="leg-otel-slow" className="ro-leg">
            <i className="ro-sw ro-am-dash" />
            {summary.dirtyFiles}D
          </span>
        );
      }
      if (summary.otelErrors > 0 || summary.activeFaultCount > 0) {
        items.push(
          <span key="leg-otel-err" className="ro-leg ro-co">
            <i className="ro-sw ro-co" />
            {summary.otelErrors > 0 ? `${summary.otelErrors} err` : `${summary.activeFaultCount} fault`}
          </span>
        );
      }
    }

    return (
      <>
        <span className="ro-line ro-rest-line">
          {items.map((node, idx) => (
            <span key={idx} className="ro-item-wrap">
              {idx > 0 && (
                <span className="ro-sep" aria-hidden="true">
                  ·
                </span>
              )}
              {node}
            </span>
          ))}
        </span>
        <span className="ro-hint">
          {normalizedLenses.length >= 3 ? 'scrub' : 'hover to scrub'}
        </span>
      </>
    );
  };

  const renderScrubReadout = (r: PulseScrubReadout) => {
    const segs = r.segments ?? [];
    return (
      <>
        <span className={`ro-line ${r.isFault ? 'is-sacred' : ''}`}>
          <span className="ro-time">{r.timeLabel ?? r.label}</span>
          {segs.length > 0 ? (
            segs.map((seg, i) => (
              <span key={i} className="ro-item-wrap">
                <span className="ro-sep" aria-hidden="true">
                  ·
                </span>
                <span className={`ro-${seg.tone}`}>{seg.text}</span>
              </span>
            ))
          ) : (
            <>
              <span className="ro-sep" aria-hidden="true">
                ·
              </span>
              <span>{r.detail}</span>
            </>
          )}
          {r.topRepoId && (
            <>
              <span className="ro-sep" aria-hidden="true">
                ·
              </span>
              <strong className="ro-repos">{r.topRepoId}</strong>
            </>
          )}
          {r.milestoneText && (
            <>
              <span className="ro-sep" aria-hidden="true">
                ·
              </span>
              <span className="ro-em ro-ms">◆ {r.milestoneText}</span>
            </>
          )}
        </span>
        {r.hintText && <span className="ro-hint">{r.hintText}</span>}
      </>
    );
  };

  const renderSourceHealthStrip = () => {
    const isDemo = runtimeMode === 'static-demo';
    const is3am = effectiveMode === '3am';
    const totalDays = demoManifest?.days.length ?? 14;
    const isRewound = isDemo && demoDayIndex < Math.max(0, totalDays - 1);
    const activeDayNum = demoDayIndex + 1;

    const crewCls = !online
      ? 'src-offline'
      : isDemo || summary.progressConnected
      ? summary.activeCrew > 0
        ? 'src-ok'
        : 'src-stale'
      : 'src-stale';
    const crewLabel = !online
      ? 'crew offline'
      : isDemo || summary.progressConnected
      ? `crew ${summary.totalCrew} active`
      : 'crew standby';

    const otelCls = !online
      ? 'src-offline'
      : summary.otelErrors > 0
      ? 'src-stale'
      : 'src-ok';
    const otelLabel = !online
      ? 'otel ctx ?'
      : summary.otelErrors > 0
      ? `otel ${summary.otelSpans} spans (${summary.otelErrors} err)`
      : `otel ${summary.otelSpans} spans`;

    const guardCls = !online
      ? 'src-offline'
      : summary.activeFaultCount > 0
      ? 'src-stale'
      : 'src-ok';
    const guardLabel = !online
      ? 'guardrails ctx ?'
      : `guardrails ${summary.repoCount}r`;

    const sourceCls = !online
      ? 'src-offline'
      : isRewound
      ? 'src-stale'
      : !isDemo && summary.readOnlyExternal
      ? 'src-stale'
      : 'src-ok';
    const sourceLabel = !online
      ? 'collector unreachable'
      : isDemo
      ? isRewound
        ? `14d replay · D${String(activeDayNum).padStart(2, '0')} rewound`
        : '14d replay'
      : summary.readOnlyExternal
      ? 'live tier-a read-only'
      : 'live local';

    const postureCls = !online ? 'src-offline' : is3am ? 'src-stale' : 'src-ok';
    const postureLabel = !online
      ? 'offline · ctx ?'
      : is3am
      ? '3 am lock · read-only'
      : 'observe 0 blocked';

    const tags = [
      { key: 'crew', cls: crewCls, text: crewLabel },
      { key: 'otel', cls: otelCls, text: otelLabel },
      { key: 'guardrails', cls: guardCls, text: guardLabel },
      { key: 'source', cls: sourceCls, text: sourceLabel },
      { key: 'posture', cls: postureCls, text: postureLabel },
    ];

    return (
      <div
        className="source-health-strip mono"
        data-testid="source-health-strip"
        role="status"
        aria-label="Live telemetry source health"
      >
        {tags.map((tag, idx) => (
          <span key={tag.key} className="src-tag">
            {idx > 0 && (
              <span className="src-sep" aria-hidden="true">
                ·
              </span>
            )}
            <span className={`src-dot ${tag.cls}`} aria-hidden="true">
              ●
            </span>
            <span className={tag.cls === 'src-offline' ? 'src-offline' : undefined}>{tag.text}</span>
          </span>
        ))}
      </div>
    );
  };

  return (
    <section
      ref={dockRef}
      className={`river-dock ${resizing ? 'is-resizing' : ''} ${collapsed ? 'is-collapsed' : ''}`}
      data-testid="activity-river"
      data-collapsed={collapsed ? 'true' : 'false'}
      aria-label={traceActive ? 'Trace Deck' : 'Multi-Lens Fleet River'}
    >
      {/* Tactile draggable top splitter handle (double-click toggles Std <-> Half Screen) */}
      {!collapsed && (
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
      )}

      <div className="river-header">
        <div className="river-header-left">
          {traceActive ? (
            <>
              <span className="stage-label trace-stage-label">TRACE DECK</span>
              <span
                className={`pill trace-hop-pill ${
                  activeTraceHop?.severity === 'error' ? 'pill-breach' : 'pill-warn'
                }`}
                data-testid="trace-hop-pill"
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
            <>
              <span className="stage-label">FLEET RIVER</span>
              <div
                className="river-tabs river-lens-group"
                role="group"
                aria-label="Fleet River overlay lenses"
              >
                {LENS_DEFS.map((lens) => {
                  const isActive = activeSet.has(lens.id);
                  return (
                    <button
                      key={lens.id}
                      type="button"
                      data-testid={`river-lens-${lens.id}`}
                      data-lens={lens.id}
                      data-river-lens={lens.id}
                      aria-pressed={isActive}
                      className={`river-lens-btn is-lens-${lens.id} ${
                        isActive ? 'active is-active' : ''
                      }`}
                      title={`${lens.summary} · Click to overlay · Double-click to solo`}
                      onClick={() => {
                        if (collapsed && onToggleCollapse) {
                          onToggleCollapse();
                        }
                        onToggleLens(lens.id);
                      }}
                      onDoubleClick={(e) => {
                        e.preventDefault();
                        if (collapsed && onToggleCollapse) {
                          onToggleCollapse();
                        }
                        onSoloLens(lens.id);
                      }}
                    >
                      {lens.label}
                    </button>
                  );
                })}
              </div>

              {showScrubber && demoManifest && onToggleTimelinePlay && (
                <button
                  type="button"
                  className={`river-play-btn mono ${timelinePlaying ? 'is-playing' : ''}`}
                  data-testid="timeline-play-btn"
                  aria-pressed={timelinePlaying}
                  onClick={() => {
                    if (collapsed && onToggleCollapse) {
                      onToggleCollapse();
                    }
                    onToggleTimelinePlay();
                  }}
                  title={
                    timelinePlaying
                      ? 'Pause 14-day evolution (Space)'
                      : 'Play 14-day evolution (Space)'
                  }
                >
                  {timelinePlaying ? '⏸ 14d' : '▶ 14d'}
                </button>
              )}

              {loadingDemoDay && (
                <span className="river-sync-tag mono" aria-live="polite">
                  SYNC
                </span>
              )}
            </>
          )}
        </div>

        {/* Center Live Readout & Rest Swatch Legend */}
        {!traceActive && (
          <div
            className={`river-readout mono ${isMulti ? 'is-multi' : ''}`}
            data-testid="river-readout"
            aria-live="polite"
          >
            {scrubReadout ? renderScrubReadout(scrubReadout) : renderRestLegend()}
          </div>
        )}

        {/* Right Plain-Text Hairline Height Detents + Collapse Toggle (ZERO (i) icons!) */}
        <div className="river-detent-group" role="group" aria-label="Fleet River height and collapse">
          {DETENTS.map((d) => (
            <button
              key={d.id}
              type="button"
              data-testid={`detent-${d.id}`}
              data-detent={d.id}
              className={`detent-btn ${
                !collapsed && !isCustomHeight && detent === d.id ? 'active is-active' : ''
              }`}
              onClick={() => {
                if (collapsed && onToggleCollapse) {
                  onToggleCollapse();
                }
                onSetDetent(d.id);
              }}
              title={d.title}
              aria-label={d.title}
              aria-pressed={!collapsed && !isCustomHeight && detent === d.id}
            >
              {d.label}
            </button>
          ))}
          {onToggleCollapse && (
            <button
              type="button"
              className="detent-btn river-collapse-btn"
              data-testid="river-collapse-btn"
              aria-expanded={!collapsed}
              onClick={onToggleCollapse}
              title={collapsed ? 'Expand Fleet River' : 'Collapse Fleet River to slim header strip'}
              aria-label={collapsed ? 'Expand Fleet River' : 'Collapse Fleet River'}
            >
              {collapsed ? '▴' : '—'}
            </button>
          )}
        </div>
      </div>

      {!collapsed && (
        <>
          {traceActive && online && state ? (
            <TraceDeck
              hops={traceHops}
              stepIndex={safeTraceIdx}
              onInspectRepo={onInspectFromTrace}
            />
          ) : (
            <div className="river-body is-pulse-body">
              {!online || !state ? (
                <div className="muted mono small river-offline-note">
                  Fleet River awaiting telemetry — unverified history shown honestly as ctx ?.
                </div>
              ) : (
                <PulseWaveform
                  state={state}
                  activeLenses={normalizedLenses}
                  demoManifest={showScrubber ? demoManifest : null}
                  demoDayIndex={demoDayIndex}
                  hoveredDayIndex={hoveredDayIndex}
                  detent={effectiveDetent}
                  selectedRepoId={selectedRepoId}
                  onSelectDay={onSelectDay}
                  onPrevDay={onPrevDay}
                  onNextDay={onNextDay}
                  onHoverDay={setHoveredDayIndex}
                  onHoverRepo={onHoverRepo}
                  onFocusRepo={(id) => onFocusRepo(id)}
                  onScrubChange={setScrubReadout}
                />
              )}
            </div>
          )}

          {renderSourceHealthStrip()}
        </>
      )}
    </section>
  );
}
