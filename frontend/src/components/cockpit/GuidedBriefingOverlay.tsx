import type { AppView } from '../../types';

export interface BriefingBeat {
  id: string;
  step: number;
  eyebrow: string;
  title: string;
  body: string;
  legendCue: string;
  ctaLabel?: string;
}

export const BRIEFING_BEATS: BriefingBeat[] = [
  {
    id: 'height',
    step: 1,
    eyebrow: '01 · HEIGHT = VOLUME',
    title: 'Quiet repos stay flat. High volume rises into hills.',
    body: 'Every repository keeps a fixed spot on the map — production repos on the left, R&D and creative work on the right. Active changes, uncommitted files, and extra branches raise volume into taller hills you recognize at a glance.',
    legendCue: 'Showing: Day 14 · 1 Health overview · quiet low repos vs. high-volume hills',
  },
  {
    id: 'red',
    step: 2,
    eyebrow: '02 · RED = ALERT TRIPPED',
    title: 'Red is never decoration — only a tripped alert.',
    body: 'High volume warms to amber, never red. Red lights up strictly when an alert is tripped (acme-qa-gate, acme-build-line, rnd-drift-probe). Click any glowing hill for a compact summary right beside the map.',
    legendCue: 'Showing: Day 14 · quick summary open on acme-qa-gate',
  },
  {
    id: 'motion',
    step: 3,
    eyebrow: '03 · MOVING LIGHT = COLLABORATION',
    title: 'Glowing arcs trace collaboration and local interaction.',
    body: 'When agents, commits, or local services interact across repositories, moving light arcs cross the valley. Click any arc (or press 6) to pause the interaction and read why it happened in one plain sentence.',
    legendCue: 'Showing: Live interaction strip open on a cross-repo arc',
  },
  {
    id: 'rewind',
    step: 4,
    eyebrow: '04 · TIMELINE = REVIEW',
    title: 'Catch up like a video or snap straight to an event.',
    body: 'Review 14 days without leaving the map. Hover any spike to beam a cyan locator onto the owning repo, press play to catch up, or drag and snap straight to any event.',
    legendCue: 'Showing: Snapped to Day 06 (rnd-drift-probe) · play, drag, or click any day',
    ctaLabel: 'Explore Free',
  },
];

interface GuidedBriefingOverlayProps {
  active: boolean;
  stepIndex: number;
  onStepChange: (nextIdx: number) => void;
  onClose: () => void;
  onNavigate: (view: AppView, query?: string) => void;
}

export function GuidedBriefingOverlay({
  active,
  stepIndex,
  onStepChange,
  onClose,
  onNavigate,
}: GuidedBriefingOverlayProps) {
  if (!active) return null;
  const clamped = Math.max(0, Math.min(BRIEFING_BEATS.length - 1, stepIndex));
  const beat = BRIEFING_BEATS[clamped];
  const isFirst = clamped === 0;
  const isLast = clamped === BRIEFING_BEATS.length - 1;

  return (
    <aside
      className="hud-briefing-card"
      data-testid="guided-briefing-overlay"
      aria-label="4-Step Live Tour"
    >
      <div className="hud-briefing-top">
        <span className="hud-briefing-eyebrow">{beat.eyebrow}</span>
        <div className="hud-briefing-dots" role="tablist" aria-label="Tour steps">
          {BRIEFING_BEATS.map((b, idx) => (
            <button
              key={b.id}
              type="button"
              role="tab"
              aria-selected={idx === clamped}
              aria-label={`Step ${b.step}: ${b.title}`}
              data-testid={`briefing-dot-${b.step}`}
              className={`hud-briefing-dot ${idx === clamped ? 'is-active' : ''} ${
                idx < clamped ? 'is-done' : ''
              }`}
              onClick={() => onStepChange(idx)}
            />
          ))}
        </div>
        <div className="ui-fam-c-group">
          <button
            type="button"
            className="ui-fam-c ui-fam-c-close"
            data-testid="briefing-close-btn"
            onClick={onClose}
            title="Close tour and explore freely"
            aria-label="Close tour"
          >
            ×
          </button>
        </div>
      </div>

      <h3 className="hud-briefing-title" data-testid="briefing-step-title">
        {beat.title}
      </h3>
      <p className="hud-briefing-body">{beat.body}</p>

      <div className="hud-briefing-cue">{beat.legendCue}</div>

      <div className="hud-briefing-footer">
        <div className="hud-briefing-links">
          <button
            type="button"
            className="hud-briefing-spec-link"
            onClick={() => {
              onClose();
              onNavigate('builder');
            }}
          >
            Set Up on Your Repos →
          </button>
          <button
            type="button"
            className="hud-briefing-spec-link"
            onClick={() => {
              onClose();
              onNavigate('handbook');
            }}
          >
            Technical Manual
          </button>
        </div>

        <div className="hud-briefing-nav">
          <button
            type="button"
            className="ui-fam-a"
            data-testid="briefing-prev-btn"
            disabled={isFirst}
            onClick={() => onStepChange(Math.max(0, clamped - 1))}
          >
            ← Back
          </button>
          {isLast ? (
            <button
              type="button"
              className="ui-fam-a is-primary"
              data-testid="briefing-finish-btn"
              onClick={onClose}
            >
              {beat.ctaLabel ?? 'Explore Free'}
            </button>
          ) : (
            <button
              type="button"
              className="ui-fam-a is-primary"
              data-testid="briefing-next-btn"
              onClick={() => onStepChange(Math.min(BRIEFING_BEATS.length - 1, clamped + 1))}
            >
              Next ({clamped + 2}/{BRIEFING_BEATS.length}) →
            </button>
          )}
        </div>
      </div>
    </aside>
  );
}
