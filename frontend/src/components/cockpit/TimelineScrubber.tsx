import type { DemoTimelineManifest } from '../../types';

export interface TimelineScrubberProps {
  manifest: DemoTimelineManifest | null;
  dayIndex: number;
  hoveredDayIndex?: number | null;
  playing: boolean;
  loadingDay: boolean;
  onSelectDay: (dayIndex: number) => void;
  onHoverDay?: (dayIndex: number | null) => void;
  onHoverRepo?: (repoId: string | null) => void;
  onPrevDay: () => void;
  onNextDay: () => void;
  onTogglePlay: () => void;
}

export function TimelineScrubber({
  manifest,
  dayIndex,
  hoveredDayIndex = null,
  playing,
  loadingDay,
  onSelectDay,
  onHoverDay,
  onHoverRepo,
  onPrevDay,
  onNextDay,
  onTogglePlay,
}: TimelineScrubberProps) {
  const days = manifest?.days ?? [];
  const totalDays = days.length;
  const safeIdx = totalDays > 0 ? Math.max(0, Math.min(totalDays - 1, dayIndex)) : 0;
  const previewDay =
    hoveredDayIndex !== null && hoveredDayIndex !== safeIdx
      ? days[hoveredDayIndex] ?? null
      : null;
  const currentDay = days[safeIdx] ?? null;
  const shownDay = previewDay ?? currentDay;

  return (
    <section
      className="timeline-scrubber"
      data-testid="timeline-scrubber"
      aria-label="14-Day Historical Time Scrubber"
    >
      <div className="timeline-unified-row">
        <div className="timeline-transport" role="group" aria-label="Replay timeline playback">
          <button
            type="button"
            className="ui-fam-a timeline-ctrl-btn"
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
            className={`ui-fam-a timeline-ctrl-btn timeline-play-btn ${playing ? 'is-playing' : ''}`}
            data-testid="timeline-play-btn"
            onClick={onTogglePlay}
            disabled={totalDays === 0}
            aria-pressed={playing}
            title={playing ? 'Pause 14-day evolution (Space)' : 'Play 14-day evolution (Space)'}
          >
            {playing ? '⏸ Pause' : '▶ 14d'}
          </button>

          <button
            type="button"
            className="ui-fam-a timeline-ctrl-btn"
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
          onMouseLeave={() => {
            onHoverDay?.(null);
            onHoverRepo?.(null);
          }}
        >
          {days.map((day) => {
            const isActive = day.dayIndex === safeIdx;
            const isHovered = day.dayIndex === hoveredDayIndex;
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
                  isHovered ? 'is-hovered' : ''
                } ${hasFaultOrBreach ? 'has-breach' : ''}`}
                onClick={() => onSelectDay(day.dayIndex)}
                onMouseEnter={() => {
                  onHoverDay?.(day.dayIndex);
                  onHoverRepo?.(day.focusRepoId ?? null);
                }}
                onFocus={() => {
                  onHoverDay?.(day.dayIndex);
                  onHoverRepo?.(day.focusRepoId ?? null);
                }}
                onBlur={() => {
                  onHoverDay?.(null);
                  onHoverRepo?.(null);
                }}
                title={`Hover to light ${day.focusRepoId ?? 'focal peak'} · Click to morph 3D terrain to ${day.dateLabel} (${day.isoDate}) — ${day.headline} · ${day.healthPct}% hlth · ${day.dirtyFiles} dirty${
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

        <div className="timeline-compact-meta">
          <span
            className={`timeline-date-label ${previewDay ? 'is-preview' : ''}`}
            data-testid="timeline-date-label"
          >
            {shownDay ? (previewDay ? `↗ ${shownDay.dateLabel}` : shownDay.dateLabel) : '…'}
          </span>
          <span
            className="timeline-headline"
            data-testid="timeline-headline"
            title={
              shownDay
                ? `${shownDay.isoDate} · ${shownDay.headline} — ${shownDay.eventNote}`
                : ''
            }
          >
            {shownDay
              ? previewDay
                ? `${shownDay.focusRepoId ? `${shownDay.focusRepoId} · ` : ''}${shownDay.headline}`
                : shownDay.headline
              : 'Loading…'}
          </span>
          {loadingDay && <span className="pill pill-cyan">SYNC</span>}
        </div>
      </div>
    </section>
  );
}
