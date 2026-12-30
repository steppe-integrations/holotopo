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
    eyebrow: '01 · FROM LISTS TO 4-ZONE TOPOGRAPHY',
    title: 'Fixed Coordinates Across the Acme Software Factory',
    body: 'Instead of scrolling flat repo lists, all 16 Acme Software Factory repositories own fixed (x, z) spots across 4 spatial zones: Product Offering and Production Line on the West ridge; R&D Lab and Creative Space on the East ridge. Once you learn where a zone lives, change jumps out instantly.',
    legendCue: 'Scene: Day 01 calm baseline · Lens 3 Factory Zones',
  },
  {
    id: 'shapes',
    step: 2,
    eyebrow: '02 · SHAPES & PHYSICAL BUILD-UP',
    title: 'Every Peak Height & Plinth Stack Encodes Real Git Weight',
    body: 'Mountain height rises with drift, dirty files, and branch sprawl. On every summit sit 4 clickable 3D stacks: titanium crates (worktrees & branches), ochre slabs (dirty files & leaks), teal discs (unpushed drift), and emerald pins (milestones), alongside standing Factory Crew pawns.',
    legendCue: 'Scene: Day 14 · Lens 2 Build-Up (basalt -> brass -> alabaster)',
  },
  {
    id: 'colors',
    step: 3,
    eyebrow: '03 · EARNED COLOR & SACRED RED',
    title: 'Sacred Red Only Fires on Real Faults or Breaches',
    body: 'Calm slate and cyan mean healthy; warm ochre warns of buildup. Sacred Red (#e5484d) is strictly reserved for real breaches or faults — on Day 14, acme-build-line (branch cap), acme-qa-gate (policy_drift), and rnd-drift-probe (.venv leak + stale_lease). Single-clicking any peak opens a Tier 1 Glance Card without losing the map.',
    legendCue: 'Scene: Day 14 · Lens 1 Weariness + Tier 1 Glance on acme-qa-gate',
  },
  {
    id: 'links',
    step: 4,
    eyebrow: '04 · CONNECTED LINES & CODE KINSHIP',
    title: '3D Arcs Reveal Lineage, Shared Code & Copy-Forks',
    body: 'Glowing 3D arcs come from pure-stdlib TF-IDF + Jaccard analysis (0 GPU): cyan curves trace declared lineage, teal arcs show structural similarity (>= 0.14), and bright amber bridges flag copy-forks (>= 0.72), like rnd-telemetry-v2 <-> acme-telemetry-bus at 78% overlap across the meridian.',
    legendCue: 'Scene: Lens 4 Similarity Clusters + Key 5 Links active',
  },
  {
    id: 'temporal',
    step: 5,
    eyebrow: '05 · PHYSICAL TIME-MACHINE PULSE',
    title: 'Hover to Light the Peak, Drag to Morph 14 Days',
    body: 'Workspaces breathe across time. Hover any spike in the Time Pulse dock below to beam a live 3D cyan beacon onto its owning peak (Day 06 -> rnd-drift-probe, Day 09 -> acme-telemetry-bus, Day 14 -> acme-qa-gate), or drag the cyan fader handle to morph all 16 mountains smoothly.',
    legendCue: 'Scene: Live 14-Day Temporal Playback active below',
  },
  {
    id: 'trace',
    step: 6,
    eyebrow: '06 · SOFT UNFOLD TO TRACE THEATRE',
    title: 'From Ambient Ghost Filaments to Full Hop-by-Hop Recap',
    body: 'Ambient fading filaments flow softly across Tier 0. Clicking any arc opens the Tier 1 Floating Trace Ribbon; clicking Family-C ↗ or pressing 6 promotes to Tier 2 Trace Theatre with chronological OTLP spans, Git handoffs, and split Origin -> Destination inspection.',
    legendCue: 'Scene: Tier 2 Trace Theatre playing at 2× speed',
  },
  {
    id: 'customize',
    step: 7,
    eyebrow: '07 · MICROSCOPE, SAFETY & CUSTOMIZATION',
    title: 'Drill In Only When Needed — Then Let Your Agent Tailor It',
    body: 'Double-click any peak (or click ↗ on a Glance Card) to inspect guardrails, OTLP spans, and Tier-A/B/C Quarantine in the Plot Microscope. Every shape, color ramp, and rule is documented in the Field Guide and visual-grammar.md so any AI agent can tailor HoloTopo safely.',
    legendCue: 'Scene: Focused rnd-drift-probe Close-Up · Ready for manual command',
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
        <div className="ui-fam-c-group">
          <button
            type="button"
            className="ui-fam-c ui-fam-c-close"
            data-testid="briefing-close-btn"
            onClick={onClose}
            title="Close guided briefing and explore freely"
            aria-label="Close guided briefing"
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
