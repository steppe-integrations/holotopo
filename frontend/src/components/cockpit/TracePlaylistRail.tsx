import { useEffect, useRef } from 'react';
import { formatSpeed, traceKindPillClass } from '../../utils/traceTheatre';
import type { TracePlaybackSpeed, TraceTheatreHop } from '../../utils/traceTheatre';

interface TracePlaylistRailProps {
  hops: TraceTheatreHop[];
  stepIndex: number;
  paused: boolean;
  speed: TracePlaybackSpeed;
  onPrev: () => void;
  onNext: () => void;
  onTogglePause: () => void;
  onCycleSpeed: () => void;
  onJumpToHop: (index: number) => void;
  onExitTrace: () => void;
}

export function TracePlaylistRail({
  hops,
  stepIndex,
  paused,
  speed,
  onPrev,
  onNext,
  onTogglePause,
  onCycleSpeed,
  onJumpToHop,
  onExitTrace,
}: TracePlaylistRailProps) {
  const activeRowRef = useRef<HTMLButtonElement | null>(null);
  const total = hops.length;
  const safeIdx = total > 0 ? Math.max(0, Math.min(total - 1, stepIndex)) : 0;
  const progressPct = total > 0 ? Math.max(0, Math.min(100, ((safeIdx + 1) / total) * 100)) : 0;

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

        <button
          type="button"
          className="ctrl-btn"
          data-testid="trace-exit-btn"
          onClick={onExitTrace}
          title="Key 6 / Esc · Exit Trace Theatre"
        >
          ← Exit Trace
        </button>
      </div>

      {/* Sticky Transport Controls */}
      <div className="trace-transport" data-testid="trace-transport">
        <div className="trace-transport-row">
          <div className="trace-transport-btns" role="group" aria-label="Trace playback controls">
            <button
              type="button"
              className="trace-btn"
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
              className={`trace-btn trace-btn-play ${paused ? 'is-paused' : ''}`}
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
              className="trace-btn"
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
              className={`trace-btn trace-btn-speed ${speed > 1 ? 'is-fast' : ''}`}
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
