import type { DemoTimelineManifest } from '../../types';

export interface TimelineScrubberProps {
  manifest: DemoTimelineManifest | null;
  dayIndex: number;
  playing: boolean;
  loadingDay: boolean;
  onSelectDay: (dayIndex: number) => void;
  onPrevDay: () => void;
  onNextDay: () => void;
  onTogglePlay: () => void;
}

export function TimelineScrubber({
  manifest,
  dayIndex,
  playing,
  loadingDay,
  onSelectDay,
  onPrevDay,
  onNextDay,
  onTogglePlay,
}: TimelineScrubberProps) {
  const days = manifest?.days ?? [];
  const totalDays = days.length;
  const safeIdx = totalDays > 0 ? Math.max(0, Math.min(totalDays - 1, dayIndex)) : 0;
  const currentDay = days[safeIdx] ?? null;

  return (
    <section
      className="timeline-scrubber"
      data-testid="timeline-scrubber"
      aria-label="14-Day Historical Time Scrubber"
    >
      <div className="timeline-top-row">
        <div className="timeline-meta-left">
          <span className="timeline-date-label" data-testid="timeline-date-label">
            {currentDay
              ? `${currentDay.dateLabel} · ${currentDay.isoDate}`
              : 'Loading 14-day replay…'}
          </span>
          <span
            className="timeline-headline"
            data-testid="timeline-headline"
            title={currentDay ? `${currentDay.headline} — ${currentDay.eventNote}` : ''}
          >
            {currentDay ? currentDay.headline : 'Fetching anonymized topology snapshots…'}
          </span>
        </div>

        <div className="timeline-meta-right">
          {currentDay && (
            <span className="timeline-day-stats mono" data-testid="timeline-day-stats">
              <span>{currentDay.healthPct}% hlth</span>
              <span className="muted">·</span>
              <span>{currentDay.dirtyFiles} dirty</span>
              {(currentDay.breachCount > 0 || currentDay.activeFaultCount > 0) && (
                <>
                  <span className="muted">·</span>
                  <span className="timeline-stat-sacred">
                    {currentDay.breachCount} br
                    {currentDay.activeFaultCount > 0 ? ` / ${currentDay.activeFaultCount} fault` : ''}
                  </span>
                </>
              )}
            </span>
          )}
          {loadingDay && <span className="pill pill-cyan">LOADING</span>}
          <span className="timeline-replay-badge" data-testid="timeline-replay-badge">
            STATIC REPLAY · {manifest?.spanDays ?? 14}-DAY DATASET
          </span>
        </div>
      </div>

      <div className="timeline-controls-row">
        <div className="timeline-transport" role="group" aria-label="Replay timeline playback">
          <button
            type="button"
            className="timeline-ctrl-btn"
            data-testid="timeline-prev-btn"
            onClick={onPrevDay}
            disabled={totalDays === 0}
            title="Previous day (←)"
            aria-label="Previous day"
          >
            ‹
          </button>

          <button
            type="button"
            className={`timeline-ctrl-btn timeline-play-btn ${playing ? 'is-playing' : ''}`}
            data-testid="timeline-play-btn"
            onClick={onTogglePlay}
            disabled={totalDays === 0}
            aria-pressed={playing}
            title={playing ? 'Pause 14-day evolution (Space)' : 'Play 14-day evolution (Space)'}
          >
            {playing ? '⏸ Pause' : '▶ Play 14d'}
          </button>

          <button
            type="button"
            className="timeline-ctrl-btn"
            data-testid="timeline-next-btn"
            onClick={onNextDay}
            disabled={totalDays === 0}
            title="Next day (→)"
            aria-label="Next day"
          >
            ›
          </button>
        </div>

        <div
          className="timeline-days"
          role="tablist"
          aria-label="14-day historical snapshots"
        >
          {days.map((day) => {
            const isActive = day.dayIndex === safeIdx;
            const hasFaultOrBreach = day.breachCount > 0 || day.activeFaultCount > 0;
            const dayNumPadded = String(day.dayNumber).padStart(2, '0');
            return (
              <button
                key={day.dayIndex}
                type="button"
                role="tab"
                aria-selected={isActive}
                aria-current={isActive ? 'step' : undefined}
                data-testid={`timeline-day-${day.dayNumber}`}
                data-day-index={day.dayIndex}
                data-has-breach={hasFaultOrBreach ? 'true' : 'false'}
                className={`timeline-day-btn ${isActive ? 'is-active' : ''} ${
                  hasFaultOrBreach ? 'has-breach' : ''
                }`}
                onClick={() => onSelectDay(day.dayIndex)}
                title={`${day.dateLabel} (${day.isoDate}) — ${day.headline} · ${day.healthPct}% hlth · ${day.dirtyFiles} dirty${
                  hasFaultOrBreach
                    ? ` · ${day.breachCount} breach, ${day.activeFaultCount} fault`
                    : ''
                }`}
              >
                <span className="timeline-day-num">{dayNumPadded}</span>
                {hasFaultOrBreach && (
                  <span
                    className="timeline-breach-dot"
                    data-testid="timeline-breach-dot"
                    aria-label="Breach or active fault on this day"
                  />
                )}
              </button>
            );
          })}
        </div>
      </div>
    </section>
  );
}
