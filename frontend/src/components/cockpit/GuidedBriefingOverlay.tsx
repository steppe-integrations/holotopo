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
    id: 'relief',
    step: 1,
    eyebrow: '01 · FROM LISTS TO TOPOGRAPHY',
    title: 'Fixed Coordinates — Like a Topographical Satellite Map',
    body: 'Instead of scrolling 16 flat folder lists, every repository owns a fixed (x, z) location on the terrain. West holds your Governed Core; East holds Exploratory R&D across the central meridian. Once your brain learns where a repo lives, you never have to re-read its name to spot change.',
    legendCue: 'Scene: Day 01 calm baseline · Drape 1 Overview',
  },
  {
    id: 'shapes',
    step: 2,
    eyebrow: '02 · SHAPES & PHYSICAL BUILD-UP',
    title: 'Every Peak Height & Plinth Stack Encodes Real Git Weight',
    body: 'Mountain height rises with drift, dirty files, and branch sprawl. On every plinth sit 4 clickable 3D stacks: titanium crates (worktrees & branches), ochre slabs (dirty/hygiene leaks), teal discs (unpushed drift), and emerald pins (milestones). Standing pawns mark active AI crew.',
    legendCue: 'Scene: Day 14 · Drape 2 Build-Up (basalt -> brass -> alabaster)',
  },
  {
    id: 'colors',
    step: 3,
    eyebrow: '03 · EARNED COLOR & SACRED RED',
    title: 'Sacred Red Only Fires on Real Faults or Breaches',
    body: 'Calm slate and cyan mean healthy; warm ochre warns of buildup. Sacred Red (#e5484d) is strictly reserved for real guardrail breaches, active lease faults, or OTLP errors. A busy peak can rise tall from dirty files yet stay non-red when its guardrails pass.',
    legendCue: 'Scene: Day 14 · Drape 1 Weariness (3 real breach/fault peaks)',
  },
  {
    id: 'links',
    step: 4,
    eyebrow: '04 · CONNECTED LINES & CODE KINSHIP',
    title: '3D Arcs Reveal Lineage, Shared Code & Copy-Forks',
    body: 'Those glowing connected lines come from pure-stdlib TF-IDF + Jaccard analysis (0 GPU): cyan arcs trace declared lineage parents, teal curves show structural similarity (>= 0.14), and bright amber arcs flag high-overlap copy-forks (>= 0.72, like replay-forge <-> trace-ingest).',
    legendCue: 'Scene: Drape 4 Similarity Clusters + Key 5 Links active',
  },
  {
    id: 'temporal',
    step: 5,
    eyebrow: '05 · TEMPORALNESS OVER 14 DAYS',
    title: 'Watch Your Estate Breathe, Flare & Settle Across Time',
    body: 'Workspaces are living temporal systems, not static snapshots. The 14-day scrubber below is playing right now — watch mountains swell during dirty bursts, flare red on Days 06, 07, 09, 13, and 14, and settle back down after cleanup.',
    legendCue: 'Scene: Live 14-Day Temporal Playback active below',
  },
  {
    id: 'trace',
    step: 6,
    eyebrow: '06 · CINEMATIC TRACE THEATRE',
    title: 'Follow Live OTLP Spans & Commits as 3D Comets',
    body: 'Key 6 Trace Theatre dims the background so attention locks onto chronological hops: amber rings mark the Origin repo, cyan or red halos catch the Destination comet, and the right rail lets you Space-pause or step hop-by-hop across OTLP/HTTP JSON spans and commits.',
    legendCue: 'Scene: Key 6 Trace Theatre playing at 2x speed',
  },
  {
    id: 'customize',
    step: 7,
    eyebrow: '07 · MICROSCOPE, SAFETY & CUSTOMIZATION',
    title: 'Drill In Only When Needed — Then Let Your Agent Tailor It',
    body: 'Click any peak (or press F) to inspect guardrails, OTLP spans, and isolated Quarantine diffs in the docked Microscope Rail. Every shape, color ramp, and arc rule is documented in visual-grammar.md so any AI agent can customize HoloTopo to your exact preferences.',
    legendCue: 'Scene: Focused drift-probe Close-Up · Ready for manual command',
    ctaLabel: 'Finish & Explore Free',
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
      aria-label="Interactive HUD Guided Briefing"
    >
      <div className="hud-briefing-top">
        <span className="hud-briefing-eyebrow">{beat.eyebrow}</span>
        <div className="hud-briefing-dots" role="tablist" aria-label="Briefing steps">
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
        <button
          type="button"
          className="hud-briefing-close"
          data-testid="briefing-close-btn"
          onClick={onClose}
          title="Close guided briefing and explore freely"
        >
          ×
        </button>
      </div>

      <h3 className="hud-briefing-title" data-testid="briefing-step-title">
        {beat.title}
      </h3>
      <p className="hud-briefing-body">{beat.body}</p>

      <div className="hud-briefing-cue">{beat.legendCue}</div>

      <div className="hud-briefing-footer">
        <div className="hud-briefing-links">
          <a
            href="./visual-grammar.md"
            target="_blank"
            rel="noreferrer"
            className="hud-briefing-spec-link"
          >
            visual-grammar.md
          </a>
          <button
            type="button"
            className="hud-briefing-spec-link"
            onClick={() => {
              onClose();
              onNavigate('builder');
            }}
          >
            Build Loadout →
          </button>
        </div>

        <div className="hud-briefing-nav">
          <button
            type="button"
            className="ctrl-btn"
            data-testid="briefing-prev-btn"
            disabled={isFirst}
            onClick={() => onStepChange(Math.max(0, clamped - 1))}
          >
            ← Back
          </button>
          {isLast ? (
            <button
              type="button"
              className="ctrl-btn is-primary"
              data-testid="briefing-finish-btn"
              onClick={onClose}
            >
              {beat.ctaLabel ?? 'Explore Free'}
            </button>
          ) : (
            <button
              type="button"
              className="ctrl-btn is-primary"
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
