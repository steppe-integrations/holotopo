import { useMemo, useRef, useState } from 'react';
import { getFactoryZone } from '../../engine/terrainMath';
import type { AppView, DemoTimelineManifest, HudState, RiverDetent } from '../../types';
import { formatSpeed } from '../../utils/traceTheatre';
import type { TracePlaybackSpeed, TraceTheatreHop } from '../../utils/traceTheatre';
import { InfoPopover } from './InfoPopover';
import { PulseWaveform } from './PulseWaveform';
import type { PulseScrubReadout, RiverLens } from './PulseWaveform';
import { TimelineScrubber } from './TimelineScrubber';
import { TraceDeck } from './TraceDeck';

export interface ActivityRiverProps {
  state: HudState | null;
  online: boolean;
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
  onNavigate?: (view: AppView, query?: string) => void;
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
    summary: 'Multi-line crew & agent activity across Production, R&D, Product & Creative',
  },
  {
    id: 'zones',
    label: 'Zones',
    summary: 'West (Product & Production) vs. East (R&D Lab & Creative Space) balance',
  },
  {
    id: 'health',
    label: 'Health',
    summary: 'Passing guardrail health, dirty buildup pressure & breach/fault incidents',
  },
];

const DETENTS: Array<{ id: RiverDetent; glyph: string; title: string }> = [
  { id: 'compact', glyph: 'S', title: 'Small river height' },
  { id: 'std', glyph: 'M', title: 'Medium river height' },
  { id: 'tall', glyph: 'L', title: 'Large river height' },
  {
    id: 'half',
    glyph: '½',
    title: 'Half screen (50%) — expanded multi-line Activity River',
  },
];

export function ActivityRiver({
  state,
  online,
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
  onNavigate,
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
      : customHeightPx < 145
      ? 'compact'
      : customHeightPx >= 400
      ? 'half'
      : customHeightPx >= 290
      ? 'tall'
      : 'std';

  const summary = useMemo(() => {
    const repos = state?.repos ?? [];
    const gitHops = state?.traceHops ?? [];
    const otelSpans = state?.otel?.totalSpans ?? 0;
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

    return {
      dirtyFiles: state?.topography.totalDirtyFiles ?? 0,
      commitCount: gitHops.length,
      otelSpans,
      activeFaultCount,
      milestoneCount,
      westCount: state?.topography.westCount ?? 0,
      eastCount: state?.topography.eastCount ?? 0,
      healthPct: state?.portfolio.overallHealthPct ?? null,
      crewProd,
      crewRnd,
      crewSdk,
      crewCreative,
      totalCrew: state?.progressFeed?.agents.length ?? crewProd + crewRnd + crewSdk + crewCreative,
    };
  }, [state, demoManifest]);

  const renderRestLegend = () => {
    if (!online || !state) {
      return <span className="ro-muted">Telemetry offline (ctx ?)</span>;
    }

    const items: React.ReactNode[] = [];

    if (activeSet.has('pulse')) {
      items.push(
        <span key="leg-pulse-p" className="ro-leg">
          <i className="ro-sw ro-em" />
          {demoManifest
            ? `${fourUp ? '' : 'Dirty '}${summary.dirtyFiles}D`
            : `${fourUp ? 'C ' : 'Commits '}${summary.commitCount}`}
        </span>
      );
      items.push(
        <span key="leg-pulse-o" className="ro-leg">
          <i className={`ro-sw ${activeSet.has('crew') ? 'ro-cy-dash' : 'ro-cy'}`} />
          {fourUp ? `${summary.otelSpans}o` : `OTel ${summary.otelSpans}`}
        </span>
      );
      if (!fourUp && summary.milestoneCount > 0) {
        items.push(
          <span key="leg-pulse-ms" className="ro-leg">
            <i className="ro-dia" />
            {summary.milestoneCount} ms
          </span>
        );
      }
      if (summary.activeFaultCount > 0 && !activeSet.has('health')) {
        items.push(
          <span key="leg-pulse-f" className="ro-leg ro-co">
            <i className="ro-sw ro-co" />
            {summary.activeFaultCount}!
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
            W {summary.westCount} / E {summary.eastCount}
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

    if (activeSet.has('health')) {
      items.push(
        <span key="leg-hlth-p" className="ro-leg">
          <i className={`ro-sw ${isMulti ? 'ro-em-dot' : 'ro-em'}`} />
          {summary.healthPct != null ? `Hlth ${summary.healthPct}%` : 'Hlth ctx ?'}
        </span>
      );
      if (!fourUp) {
        items.push(
          <span key="leg-hlth-d" className="ro-leg">
            <i className="ro-sw ro-am-dash" />
            {summary.dirtyFiles}D
          </span>
        );
      }
      if (summary.activeFaultCount > 0) {
        items.push(
          <span key="leg-hlth-f" className="ro-leg ro-co">
            <i className="ro-sw ro-co" />
            {summary.activeFaultCount} alert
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
          {normalizedLenses.length >= 3 ? 'scrub' : 'hover to scrub · dbl-click to solo'}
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

  return (
    <section
      ref={dockRef}
      className={`river-dock ${resizing ? 'is-resizing' : ''} ${collapsed ? 'is-collapsed' : ''}`}
      data-testid="activity-river"
      data-collapsed={collapsed ? 'true' : 'false'}
      aria-label={traceActive ? 'Trace Deck' : 'Multi-Lens Activity River'}
    >
      {/* Tactile draggable top splitter handle (double-click toggles M <-> Half Screen) */}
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
              <span className="stage-label">ACTIVITY RIVER</span>
              <div
                className="river-tabs river-lens-group"
                role="group"
                aria-label="Activity River overlay lenses"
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

        {/* Right Windowing Controls: (i), S · M · L · ½ detents + Collapse toggle */}
        <div className="ui-fam-c-group" role="group" aria-label="Activity River sizing and collapse">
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
              {d.glyph}
            </button>
          ))}
          {onToggleCollapse && (
            <button
              type="button"
              className="ui-fam-c ui-fam-c-collapse"
              data-testid="river-collapse-btn"
              aria-expanded={!collapsed}
              onClick={onToggleCollapse}
              title={
                collapsed
                  ? 'Expand Activity River'
                  : 'Collapse Activity River to slim header bar'
              }
              aria-label={collapsed ? 'Expand Activity River' : 'Collapse Activity River'}
            >
              {collapsed ? '▴' : '—'}
            </button>
          )}
        </div>
      </div>

      {!collapsed &&
        (traceActive && online && state ? (
          <TraceDeck
            hops={traceHops}
            stepIndex={safeTraceIdx}
            onInspectRepo={onInspectFromTrace}
          />
        ) : (
          <>
            <div className="river-body is-pulse-body">
              {!online || !state ? (
                <div className="muted mono small river-offline-note">
                  Activity River awaiting telemetry — unverified history shown honestly as ctx ?.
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
                  onHoverDay={setHoveredDayIndex}
                  onHoverRepo={onHoverRepo}
                  onFocusRepo={(id) => onFocusRepo(id)}
                  onScrubChange={setScrubReadout}
                />
              )}
            </div>

            {showScrubber &&
              demoManifest &&
              onSelectDay &&
              onPrevDay &&
              onNextDay &&
              onToggleTimelinePlay && (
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
        ))}
    </section>
  );
}
