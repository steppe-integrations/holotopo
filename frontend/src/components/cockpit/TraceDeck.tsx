import { formatGapLabel, traceKindPillClass } from '../../utils/traceTheatre';
import type { TraceTheatreHop } from '../../utils/traceTheatre';

interface TraceDeckProps {
  hops: TraceTheatreHop[];
  stepIndex: number;
  onInspectRepo: (repoId: string) => void;
}

export function TraceDeck({ hops, stepIndex, onInspectRepo }: TraceDeckProps) {
  const total = hops.length;
  if (total === 0) {
    return (
      <div className="trace-deck" data-testid="trace-deck">
        <div className="trace-deck-empty">
          No chronological events match the active Trace Theatre filter — switch source or window to
          ALL.
        </div>
      </div>
    );
  }

  const idx = Math.max(0, Math.min(total - 1, stepIndex));
  const curr = hops[idx];
  const prev = idx > 0 ? hops[idx - 1] : null;
  const origin = prev ?? curr;

  const gapText = prev ? formatGapLabel(curr.gapMs) : null;
  const routeTag = !prev ? 'START' : curr.isCrossRepo ? 'HOP' : 'BEAT';
  const routeCls = !prev ? 'is-start' : curr.isCrossRepo ? 'is-hop' : 'is-beat';
  const isErrorDest = curr.severity === 'error';

  return (
    <div className="trace-deck" data-testid="trace-deck">
      {/* LEFT CARD: INITIATING · ORIGIN */}
      <section className="trace-pane trace-pane-origin" aria-label="Initiating origin event">
        <div className="trace-pane-hdr">
          <span className="trace-eyebrow origin">
            {prev ? 'INITIATING · ORIGIN' : 'SEQUENCE ORIGIN · STEP 1'}
          </span>
          <span className="trace-pane-hdr-meta">
            <span className="trace-hdr-time">
              {origin.utcClock} · {origin.ageLabel}
            </span>
            {gapText && (
              <span className="trace-gap-pill" title="Elapsed time from initiating event">
                +{gapText}
              </span>
            )}
          </span>
        </div>

        <div className="trace-pane-title-row">
          <div className="trace-pane-title-left">
            <strong className="trace-pane-repo" title={origin.repoId}>
              {origin.repoId}
            </strong>
            <span className="trace-pane-badges">
              <span
                className={`pill ${
                  origin.governanceSide === 'ontology' ? 'pill-cyan' : 'pill-violet'
                }`}
              >
                {origin.governanceSide === 'ontology' ? 'WEST PROD' : 'EAST R&D'}
              </span>
              <span className="pill trace-branch-badge" title={origin.branch}>
                {origin.branch}
              </span>
              {prev && (
                <span className={`trace-pill ${traceKindPillClass(prev.kind)}`}>{prev.kind}</span>
              )}
            </span>
          </div>
        </div>

        <div
          className={`trace-pane-body ${prev ? '' : 'is-origin-note'}`}
          title={prev ? prev.label : `Sequence starts here (${total} chronological events)`}
        >
          {prev
            ? prev.label
            : `First chronological signal in the active filter — trace starts here (${total} hops).`}
        </div>

        <div className="trace-pane-foot">
          {origin.shaOrTrace && (
            <span className="trace-foot-item trace-foot-sha">
              {origin.isOtel ? `trace:${origin.shaOrTrace}` : origin.shaOrTrace}
            </span>
          )}
          {origin.dirtyFiles > 0 && (
            <>
              <span className="trace-foot-sep">·</span>
              <span className="trace-foot-item trace-foot-amber">{origin.dirtyFiles} dirty</span>
            </>
          )}
          {origin.worktreeCount > 0 && (
            <>
              <span className="trace-foot-sep">·</span>
              <span className="trace-foot-item">{origin.worktreeCount} wt</span>
            </>
          )}
          {!origin.shaOrTrace && origin.dirtyFiles === 0 && origin.worktreeCount === 0 && (
            <span className="trace-foot-muted">{origin.repoId}</span>
          )}
        </div>
      </section>

      {/* CENTER CONNECTOR */}
      <div
        className={`trace-connector ${routeCls} ${isErrorDest ? 'is-error' : ''}`}
        aria-label={`Hop ${idx + 1} of ${total} (${routeTag})`}
      >
        <span className="trace-arrow-circle" aria-hidden="true">
          →
        </span>
        <span className="trace-hop-count">
          {idx + 1}/{total}
        </span>
        <span className={`trace-route-tag ${routeCls}`}>{routeTag}</span>
      </div>

      {/* RIGHT CARD: RECEIVING · DESTINATION */}
      <section
        className={`trace-pane trace-pane-dest ${isErrorDest ? 'is-error' : ''}`}
        aria-label="Receiving destination event"
      >
        <div className="trace-pane-hdr">
          <span className={`trace-eyebrow dest ${isErrorDest ? 'is-error' : ''}`}>
            RECEIVING · DESTINATION
          </span>
          <span className="trace-pane-hdr-meta">
            <span className="trace-hdr-time">
              {curr.utcClock} · {curr.ageLabel}
            </span>
            <span className={`trace-pill ${traceKindPillClass(curr.kind)}`}>{curr.kind}</span>
          </span>
        </div>

        <div className="trace-pane-title-row">
          <div className="trace-pane-title-left">
            <strong className="trace-pane-repo" title={curr.repoId}>
              {curr.repoId}
            </strong>
            <span className="trace-pane-badges">
              <span
                className={`pill ${
                  curr.governanceSide === 'ontology' ? 'pill-cyan' : 'pill-violet'
                }`}
              >
                {curr.governanceSide === 'ontology' ? 'WEST PROD' : 'EAST R&D'}
              </span>
              <span className="pill trace-branch-badge" title={curr.branch}>
                {curr.branch}
              </span>
              {curr.shaOrTrace && (
                <span className="pill trace-sha-badge">{curr.shaOrTrace}</span>
              )}
            </span>
          </div>

          <button
            type="button"
            className="ui-fam-a trace-inspect-btn"
            data-testid="trace-inspect-btn"
            onClick={() => onInspectRepo(curr.repoId)}
            title={`Exit Trace Theatre and inspect ${curr.repoId} in Plot Microscope`}
          >
            Inspect {curr.repoId} →
          </button>
        </div>

        <div className="trace-pane-body" title={curr.label}>
          {curr.label}
        </div>

        <div className="trace-pane-foot">
          {curr.durationMs !== null && (
            <>
              <span className="trace-foot-item">{Math.round(curr.durationMs)}ms</span>
              <span className="trace-foot-sep">·</span>
            </>
          )}
          {curr.otelSource && (
            <>
              <span className="trace-foot-item">{curr.otelSource}</span>
              <span className="trace-foot-sep">·</span>
            </>
          )}
          {curr.dirtyFiles > 0 && (
            <>
              <span className="trace-foot-item trace-foot-amber">{curr.dirtyFiles} dirty</span>
              <span className="trace-foot-sep">·</span>
            </>
          )}
          {curr.worktreeCount > 0 && (
            <>
              <span className="trace-foot-item">{curr.worktreeCount} wt</span>
              <span className="trace-foot-sep">·</span>
            </>
          )}
          <span className="trace-foot-muted">
            {curr.repoId} · {curr.kind}
          </span>
        </div>
      </section>
    </div>
  );
}
