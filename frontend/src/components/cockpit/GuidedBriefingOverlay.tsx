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
    eyebrow: '01 · HEIGHT = WORK PILING UP',
    title: 'Calm repos stay flat. Busy repos rise into hills.',
    body: 'Every repository owns a fixed spot on the map — production repos on the left, R&D and creative work on the right. Once you learn where a repo lives, you spot changes before reading a single name.',
    legendCue: 'Showing: Day 14 overview · calm flat repos vs. rising hills',
  },
  {
    id: 'red',
    step: 2,
    eyebrow: '02 · RED = ACTUALLY BROKEN',
    title: 'Red never appears as decoration — only for real failures.',
    body: 'Normal busy work warms to amber, never red. Red lights up strictly when something actually breaks (acme-qa-gate, acme-build-line, rnd-drift-probe). Click any glowing hill for a quick summary right beside the map.',
    legendCue: 'Showing: Day 14 · quick summary card open on acme-qa-gate',
  },
  {
    id: 'motion',
    step: 3,
    eyebrow: '03 · ARCS = WORK JUMPING REPOS',
    title: 'Glowing arcs trace live work moving between repos.',
    body: 'When traffic, checks, or agents cross from one repository into another, a comet arcs across the valley. Click any arc (or press 6) to pause the motion and see why it jumped in one plain sentence.',
    legendCue: 'Showing: Live trace ribbon open on a cross-repo jump',
  },
  {
    id: 'rewind',
    step: 4,
    eyebrow: '04 · DRAG TIME = REWIND ANY DAY',
    title: 'Hover a spike to light its hill. Drag left to rewind.',
    body: 'The timeline below lets you travel across 14 days without leaving the map. Hover any past spike to shine a cyan beam straight onto the owning repo, or drag left to watch how an issue started and settled.',
    legendCue: 'Showing: Rewound to Day 06 (rnd-drift-probe) · drag or click any day',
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
