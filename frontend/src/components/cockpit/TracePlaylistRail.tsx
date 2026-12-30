import { useEffect, useRef } from 'react';
import type { AppView } from '../../types';
import { formatSpeed, traceKindPillClass } from '../../utils/traceTheatre';
import type {
  TracePlaybackSpeed,
  TraceTheatreHop,
  TraceTimeWindow,
} from '../../utils/traceTheatre';
import { InfoPopover } from './InfoPopover';

interface TracePlaylistRailProps {
  hops: TraceTheatreHop[];
  stepIndex: number;
  paused: boolean;
  speed: TracePlaybackSpeed;
  timeWindow?: TraceTimeWindow;
  onPrev: () => void;
  onNext: () => void;
  onTogglePause: () => void;
  onCycleSpeed: () => void;
  onJumpToHop: (index: number) => void;
  onCollapseToRibbon?: () => void;
  onExitTrace: () => void;
  onNavigate?: (view: AppView, query?: string) => void;
}

export function TracePlaylistRail({
  hops,
  stepIndex,
  paused,
  speed,
  timeWindow = 'all',
  onPrev,
  onNext,
  onTogglePause,
  onCycleSpeed,
  onJumpToHop,
  onCollapseToRibbon,
  onExitTrace,
  onNavigate,
}: TracePlaylistRailProps) {
  const activeRowRef = useRef<HTMLButtonElement | null>(null);
  const total = hops.length;
  const safeIdx = total > 0 ? Math.max(0, Math.min(total - 1, stepIndex)) : 0;
  const activeHop = hops[safeIdx] ?? null;
  const progressPct = total > 0 ? Math.max(0, Math.min(100, ((safeIdx + 1) / total) * 100)) : 0;
  const windowLabel =
    timeWindow === '24h'
      ? 'Last 24 hours'
      : timeWindow === '7d'
      ? 'Last 7 days'
      : 'Full replay window';

  useEffect(() => {
    if (activeRowRef.current) {
      activeRowRef.current.scrollIntoView({ block: 'nearest' });
    }
  }, [safeIdx, total]);

  return (
    <aside
      className="microscope-rail"
      data-testid="microscope-rail"
      aria-label="Signal Trace Playlist Rail"
    >
      <div className="rail-header">
        <div>
          <span className="stage-label">SIGNAL TRACE · KEY 6</span>
          <h2 className="rail-title">
            {total > 0 ? `Chronological Hops (${safeIdx + 1} / ${total})` : 'Chronological Trace'}
          </h2>
          <p className="rail-subtitle">Space Play/Pause · ←/→ Step · Click any hop to jump</p>
        </div>

        {/* Uniform Top-Right Family-C Windowing Group: (i), ↙, × */}
        <div className="ui-fam-c-group">
          <InfoPopover topicId="trace" align="right" onOpenFieldGuide={onNavigate} />
          {onCollapseToRibbon && (
            <button
              type="button"
              className="ui-fam-c ui-fam-c-collapse"
              data-testid="trace-collapse-btn"
              onClick={onCollapseToRibbon}
              title="Collapse back to Tier 1 Floating Trace Ribbon"
              aria-label="Collapse to Tier 1 Floating Trace Ribbon"
            >
              ↙
            </button>
          )}
          <button
            type="button"
            className="ui-fam-c ui-fam-c-close"
            data-testid="trace-exit-btn"
            onClick={onExitTrace}
            title="Key 6 / Esc · Exit Trace Theatre"
            aria-label="Exit Trace Theatre"
          >
            ×
          </button>
        </div>
      </div>

      {/* Contextual "Why It Follows This Path & Hops" Explainer */}
      <div className="trace-explainer-strip" data-testid="trace-explainer-strip">
        <div className="trace-explainer-row mono">
          <span className="pill pill-cyan">{windowLabel}</span>
          <span className="muted">
            {activeHop?.isOtel
              ? 'OTLP span chain (W3C traceparent)'
              : 'Chronological Git & swarm handoff'}
          </span>
        </div>
        <p className="trace-explainer-text">
          {activeHop?.isCrossRepo && activeHop.prevRepoId ? (
            <>
              <strong>Why it hopped:</strong> activity moved from{' '}
              <span className="mono">{activeHop.prevRepoId}</span> (amber origin) →{' '}
              <span className="mono">{activeHop.repoId}</span> (
              {activeHop.severity === 'error' ? 'Sacred Red error halo' : 'cyan destination'}).
              Click <strong>Inspect</strong> below to trace back to spans &amp; files.
            </>
          ) : (
            <>
              <strong>Chronological recap:</strong> replay overnight or recent swarm activity in
              order. Amber rings mark origin peaks; cyan (or red on error) catches destination hops.
            </>
          )}
        </p>
      </div>

      {/* Sticky Transport Controls */}
      <div className="trace-transport" data-testid="trace-transport">
        <div className="trace-transport-row">
          <div className="trace-transport-btns" role="group" aria-label="Trace playback controls">
            <button
              type="button"
              className="ui-fam-a trace-btn"
              data-testid="trace-prev-btn"
              onClick={onPrev}
              disabled={total === 0}
              title="ArrowLeft · Previous hop"
              aria-label="Previous hop"
            >
              ⏮
            </button>

            <button
              type="button"
              className={`ui-fam-a trace-btn trace-btn-play ${paused ? 'is-paused' : ''}`}
              data-testid="trace-play-pause-btn"
              onClick={onTogglePause}
              disabled={total === 0}
              aria-pressed={paused}
              title="Space · Play or Pause"
            >
              {paused ? '▶ Play' : '⏸ Pause'}
            </button>

            <button
              type="button"
              className="ui-fam-a trace-btn"
              data-testid="trace-next-btn"
              onClick={onNext}
              disabled={total === 0}
              title="ArrowRight · Next hop"
              aria-label="Next hop"
            >
              ⏭
            </button>
          </div>

          <div className="trace-transport-right">
            <button
              type="button"
              className={`ui-fam-a trace-btn trace-btn-speed ${speed > 1 ? 'is-fast' : ''}`}
              data-testid="trace-speed-btn"
              onClick={onCycleSpeed}
              disabled={total === 0}
              title="Cycle playback speed (0.5× / 1× / 2× / 4×)"
            >
              {formatSpeed(speed)}
            </button>
            <span className="trace-transport-stat" data-testid="trace-counter">
              {total > 0 ? `${safeIdx + 1}/${total}` : '0/0'}
            </span>
          </div>
        </div>

        <div className="trace-progress-track" aria-hidden="true">
          <div className="trace-progress-fill" style={{ width: `${progressPct.toFixed(1)}%` }} />
        </div>
      </div>

      {/* Scrollable Chronological Hops Playlist */}
      <div
        className="rail-scroll trace-playlist"
        data-testid="trace-playlist"
        role="list"
        aria-label="Chronological trace hops"
      >
        {total === 0 ? (
          <div className="muted small" style={{ padding: '12px 4px' }}>
            No chronological events match the active source filter and time window. Switch to{' '}
            <span className="mono">ALL</span> to inspect the full timeline.
          </div>
        ) : (
          hops.map((hop, idx) => {
            const isActive = idx === safeIdx;
            const isPast = idx < safeIdx;
            const stepNum = String(idx + 1).padStart(2, '0');
            const kindCls = traceKindPillClass(hop.kind);
            const timeMeta =
              hop.durationMs !== null ? `${Math.round(hop.durationMs)}ms` : hop.ageLabel;

            return (
              <button
                key={hop.id}
                ref={isActive ? activeRowRef : undefined}
                type="button"
                role="listitem"
                aria-current={isActive ? 'step' : undefined}
                data-testid="trace-hop-row"
                data-hop-index={idx}
                className={`trace-hop-row ${isActive ? 'is-active' : ''} ${
                  isPast ? 'is-past' : ''
                } ${hop.severity === 'error' ? 'is-error-row' : ''}`}
                onClick={() => onJumpToHop(idx)}
                title={`#${stepNum} · ${
                  hop.isCrossRepo ? `${hop.prevRepoId} → ${hop.repoId}` : hop.repoId
                } · ${hop.kind} · ${hop.label}`}
              >
                <div className="trace-hop-top">
                  <span className="trace-hop-num">{stepNum}</span>
                  <span className="trace-hop-route">
                    {hop.isCrossRepo && hop.prevRepoId ? (
                      <>
                        <span className="trace-hop-prev">{hop.prevRepoId}</span>
                        <span className="trace-hop-arrow" aria-hidden="true">
                          →
                        </span>
                        <span className="trace-hop-curr">{hop.repoId}</span>
                      </>
                    ) : (
                      <span className="trace-hop-curr">{hop.repoId}</span>
                    )}
                  </span>
                  <span className="trace-hop-meta">
                    <span className={`trace-pill ${kindCls}`}>{hop.kind}</span>
                    <span className="trace-hop-time">{timeMeta}</span>
                  </span>
                </div>
                <div className="trace-hop-label">{hop.label}</div>
              </button>
            );
          })
        )}
      </div>
    </aside>
  );
}
