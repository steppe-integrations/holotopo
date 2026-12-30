import { useRef } from 'react';
import type { AppView } from '../../types';
import { formatSpeed, traceKindPillClass } from '../../utils/traceTheatre';
import type { TracePlaybackSpeed, TraceTheatreHop } from '../../utils/traceTheatre';
import { InfoPopover } from './InfoPopover';

interface TraceRibbonProps {
  hops: TraceTheatreHop[];
  stepIndex: number;
  paused: boolean;
  speed: TracePlaybackSpeed;
  onPrev: () => void;
  onNext: () => void;
  onTogglePause: () => void;
  onCycleSpeed: () => void;
  onJumpToHop: (index: number) => void;
  onExpandToTheatre: () => void;
  onClose: () => void;
  onNavigate?: (view: AppView, query?: string) => void;
}

function buildWhyItHopped(hop: TraceTheatreHop | null, idx: number, total: number): string {
  if (!hop) return 'No chronological hops matched in the active trace window.';
  if (hop.isCrossRepo && hop.prevRepoId) {
    if (hop.severity === 'error') {
      return `Why it hopped: fault/error signal crossed ${hop.prevRepoId} → ${hop.repoId} — ${hop.label}`;
    }
    if (hop.isOtel) {
      return `Why it hopped: W3C OTLP trace moved ${hop.prevRepoId} → ${hop.repoId} — ${hop.label}`;
    }
    if (hop.kind === 'CREW') {
      return `Why it hopped: factory crew focus shifted ${hop.prevRepoId} → ${hop.repoId} — ${hop.label}`;
    }
    return `Why it hopped: chronological commit handoff ${hop.prevRepoId} → ${hop.repoId} — ${hop.label}`;
  }
  return `Hop ${idx + 1}/${total} on ${hop.repoId}: ${hop.label}`;
}

export function TraceRibbon({
  hops,
  stepIndex,
  paused,
  speed,
  onPrev,
  onNext,
  onTogglePause,
  onCycleSpeed,
  onJumpToHop,
  onExpandToTheatre,
  onClose,
  onNavigate,
}: TraceRibbonProps) {
  const scrubberRef = useRef<HTMLDivElement | null>(null);
  const draggingRef = useRef<boolean>(false);

  const total = hops.length;
  const safeIdx = total > 0 ? Math.max(0, Math.min(total - 1, stepIndex)) : 0;
  const activeHop = hops[safeIdx] ?? null;
  const progressPct = total > 1 ? (safeIdx / (total - 1)) * 100 : total === 1 ? 100 : 0;
  const isError = activeHop?.severity === 'error';

  const jumpFromClientX = (clientX: number) => {
    const el = scrubberRef.current;
    if (!el || total === 0) return;
    const rect = el.getBoundingClientRect();
    if (rect.width <= 0) return;
    const frac = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
    const targetIdx = Math.round(frac * (total - 1));
    onJumpToHop(targetIdx);
  };

  return (
    <aside
      className={`trace-ribbon ${isError ? 'is-error' : ''}`}
      data-testid="trace-ribbon"
      aria-label="Floating Trace Ribbon"
    >
      <div className="trace-ribbon-top">
        <div className="trace-ribbon-controls" role="group" aria-label="Trace ribbon playback">
          <button
            type="button"
            className="ui-fam-a trace-ribbon-btn"
            data-testid="trace-ribbon-prev"
            onClick={onPrev}
            disabled={total === 0}
            title="Previous hop (←)"
            aria-label="Previous hop"
          >
            ⏮
          </button>
          <button
            type="button"
            className={`ui-fam-a trace-ribbon-btn is-play ${paused ? '' : 'is-active'}`}
            data-testid="trace-ribbon-play-pause"
            onClick={onTogglePause}
            disabled={total === 0}
            aria-pressed={!paused}
            title={paused ? 'Play trace (Space)' : 'Pause trace (Space)'}
            aria-label={paused ? 'Play trace' : 'Pause trace'}
          >
            {paused ? '▶' : '⏸'}
          </button>
          <button
            type="button"
            className="ui-fam-a trace-ribbon-btn"
            data-testid="trace-ribbon-next"
            onClick={onNext}
            disabled={total === 0}
            title="Next hop (→)"
            aria-label="Next hop"
          >
            ⏭
          </button>
          <button
            type="button"
            className={`ui-fam-a trace-ribbon-btn ${speed > 1 ? 'is-warn' : ''}`}
            onClick={onCycleSpeed}
            disabled={total === 0}
            title="Cycle playback speed (0.5× / 1× / 2× / 4×)"
          >
            {formatSpeed(speed)}
          </button>
        </div>

        <div className="trace-ribbon-summary">
          <span
            className="ui-fam-b tip-up trace-ribbon-counter"
            data-tooltip="Current chronological hop out of all OTLP spans, crew check-ins & Git commits in window · Source: OTLP + Git Collector"
          >
            <span className="ui-fam-b-val">
              {total > 0 ? `${safeIdx + 1}/${total}` : '0/0'}
            </span>
          </span>

          {activeHop && (
            <>
              <span className={`trace-pill ${traceKindPillClass(activeHop.kind)}`}>
                {activeHop.kind}
              </span>
              <span className="trace-ribbon-route mono" title={activeHop.label}>
                {activeHop.isCrossRepo && activeHop.prevRepoId ? (
                  <>
                    <span className="trace-ribbon-origin">{activeHop.prevRepoId}</span>
                    <span className="trace-ribbon-arrow" aria-hidden="true">
                      →
                    </span>
                    <span className={`trace-ribbon-dest ${isError ? 'is-sacred' : ''}`}>
                      {activeHop.repoId}
                    </span>
                  </>
                ) : (
                  <span className={`trace-ribbon-dest ${isError ? 'is-sacred' : ''}`}>
                    {activeHop.repoId}
                  </span>
                )}
              </span>
            </>
          )}
        </div>

        <div className="ui-fam-c-group">
          <InfoPopover topicId="trace" align="up-right" onOpenFieldGuide={onNavigate} />
          <button
            type="button"
            className="ui-fam-c ui-fam-c-expand"
            data-testid="trace-ribbon-expand"
            onClick={onExpandToTheatre}
            title="Expand to Tier 2 Trace Theatre (Full Playlist + Split Deck)"
            aria-label="Expand to full Trace Theatre"
          >
            ↗
          </button>
          <button
            type="button"
            className="ui-fam-c ui-fam-c-close"
            data-testid="trace-ribbon-close"
            onClick={onClose}
            title="Close Trace Ribbon (Esc)"
            aria-label="Close Trace Ribbon"
          >
            ×
          </button>
        </div>
      </div>

      {/* Scrubbable compact hop timeline */}
      <div
        ref={scrubberRef}
        className="trace-ribbon-scrubber"
        role="slider"
        aria-label="Scrub trace hops"
        aria-valuemin={1}
        aria-valuemax={Math.max(1, total)}
        aria-valuenow={total > 0 ? safeIdx + 1 : 0}
        tabIndex={0}
        onPointerDown={(e) => {
          if (e.button !== 0 || total === 0) return;
          e.currentTarget.setPointerCapture(e.pointerId);
          draggingRef.current = true;
          jumpFromClientX(e.clientX);
        }}
        onPointerMove={(e) => {
          if (!draggingRef.current) return;
          jumpFromClientX(e.clientX);
        }}
        onPointerUp={(e) => {
          if (!draggingRef.current) return;
          draggingRef.current = false;
          if (e.currentTarget.hasPointerCapture(e.pointerId)) {
            e.currentTarget.releasePointerCapture(e.pointerId);
          }
        }}
        onPointerCancel={() => {
          draggingRef.current = false;
        }}
      >
        <div className="trace-ribbon-track">
          <div className="trace-ribbon-fill" style={{ width: `${progressPct.toFixed(1)}%` }} />
          {total > 1 &&
            hops.map((h, i) =>
              h.severity === 'error' ? (
                <span
                  key={h.id}
                  className="trace-ribbon-err-tick"
                  style={{ left: `${((i / (total - 1)) * 100).toFixed(1)}%` }}
                  aria-hidden="true"
                />
              ) : null
            )}
          <span
            className="trace-ribbon-thumb"
            style={{ left: `${progressPct.toFixed(1)}%` }}
            aria-hidden="true"
          />
        </div>
      </div>

      {/* 1-line plain-English why-it-hopped */}
      <div
        className="trace-ribbon-why"
        data-testid="trace-ribbon-why"
        title={buildWhyItHopped(activeHop, safeIdx, total)}
      >
        {buildWhyItHopped(activeHop, safeIdx, total)}
      </div>
    </aside>
  );
}
