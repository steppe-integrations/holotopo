import { useEffect, useState } from 'react';
import { VISUAL_GRAMMAR_LIST } from '../data/visualGrammarRegistry';
import type { GrammarTopicId } from '../data/visualGrammarRegistry';
import type { AppView } from '../types';

export interface FieldGuidePageProps {
  onNavigate: (view: AppView, query?: string) => void;
}

const TOPIC_DEMO_LINKS: Record<GrammarTopicId, { label: string; query: string }> = {
  trace: { label: 'Open Live Trace Theatre →', query: 'trace=1' },
  elevation: { label: 'View Day 14 Relief →', query: 'drape=1&day=14' },
  geography: { label: 'View 4-Zone Factory Meridian →', query: 'drape=3' },
  drapes: { label: 'Compare Drapes 1–4 →', query: 'drape=1' },
  plinths: { label: 'Inspect 4 Physical Stacks →', query: 'drape=2&panels=all' },
  links: { label: 'View 5 Links + Copy-Forks →', query: 'drape=4&links=1' },
  pulse: { label: 'Open Time-Scrub Pulse →', query: 'day=6&panels=all' },
  safety: { label: 'Open Full Cockpit & 3 AM →', query: 'panels=all' },
};

function readInitialTopic(): GrammarTopicId | null {
  if (typeof window === 'undefined') return null;
  const hash = window.location.hash || '';
  const qIdx = hash.indexOf('?');
  if (qIdx < 0) return null;
  const params = new URLSearchParams(hash.slice(qIdx + 1));
  const raw = (params.get('topic') || '').toLowerCase() as GrammarTopicId;
  return VISUAL_GRAMMAR_LIST.some((t) => t.id === raw) ? raw : null;
}

export function FieldGuidePage({ onNavigate }: FieldGuidePageProps) {
  const [activeTopic, setActiveTopic] = useState<GrammarTopicId | null>(() => readInitialTopic());
  const [copiedId, setCopiedId] = useState<string | null>(null);

  useEffect(() => {
    if (!activeTopic) return;
    const el = document.getElementById(`fg-topic-${activeTopic}`);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }, [activeTopic]);

  const handleCopy = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
    }
    setCopiedId(id);
    window.setTimeout(() => setCopiedId((cur) => (cur === id ? null : cur)), 3200);
  };

  return (
    <main className="fg-page" data-testid="field-guide-page">
      <div className="fg-container">
        <header className="fg-hero">
          <div className="fg-hero-top">
            <span className="fg-kicker mono">USER GUIDE OVERVIEW · DESIGN THEORY &amp; BASE CONFIGS</span>
            <div className="fg-hero-links mono">
              <a href="./field-guide.md" target="_blank" rel="noreferrer">
                field-guide.md ↗
              </a>
              <a href="./visual-grammar.md" target="_blank" rel="noreferrer">
                visual-grammar.md ↗
              </a>
              <a
                href="https://github.com/steppe-integrations/holotopo"
                target="_blank"
                rel="noreferrer"
              >
                GitHub Repo ↗
              </a>
            </div>
          </div>

          <h1 className="fg-title">
            Use What Humans Are Strong At — Get a Glance Feel for Complex Swarms
          </h1>

          <p className="fg-lead">
            Humans are already assaulted by walls of text. Yet our visual cortex reads fixed
            geography, mountain height, color contrast, and moving arcs in under a quarter of a
            second. <strong>HoloTopo</strong> turns a multi-repo codebase and its AI agents into a
            calm spatial landscape you feel before you read — built for my own workflow, and
            structured cleanly so you (or your coding agent) can customize every encoding to your
            heart&rsquo;s content.
          </p>

          <div className="fg-cta-row">
            <button
              type="button"
              className="site-btn site-btn-primary"
              onClick={() => onNavigate('demo')}
            >
              Launch Full-Bleed 3D Map →
            </button>
            <button
              type="button"
              className="site-btn site-btn-secondary"
              onClick={() => onNavigate('demo', 'briefing=1')}
            >
              ▶ Run 60s Interactive HUD Briefing
            </button>
            <button
              type="button"
              className="site-btn site-btn-secondary"
              onClick={() => onNavigate('builder')}
            >
              Customize Loadout in Builder
            </button>
          </div>
        </header>

        {/* 3-Tier Soft Unfold, 3-Family Affordance Grammar & 4-Zone Factory Spectrum */}
        <section className="fg-section" aria-label="v2.0 3-tier soft unfold and operator jobs">
          <h2 className="fg-h2">v2.0 Screen Real Estate — 3-Tier Soft Unfold</h2>
          <p className="fg-prose">
            Showing every panel at once forces you to parse chrome instead of watching the factory
            breathe. HoloTopo v2.0 opens to a single-horizon <code>48px</code> TopBar, a full-bleed
            3D war-table, and one bottom Command Dock — unfolding smoothly from Tier 0 to Tier 1
            floating glass (~85% open map) to Tier 2 full analytical panes via uniform Family-C{' '}
            <code>↗</code> / <code>↙</code> / <code>×</code> controls:
          </p>

          <div className="fg-layers-grid">
            <article className="fg-layer-card">
              <span className="fg-layer-num mono">TIER 0 · FULL-BLEED WAR-TABLE (~95% MAP)</span>
              <h3>Single-Horizon TopBar + Ambient Ghost Filaments</h3>
              <p>
                See all 16 Acme Software Factory peaks across 4 zones immediately, with 3–4 fading
                multi-hop ambient trace filaments streaming across the meridian, 0 duplicate
                triggers, and a single bottom-center Command Dock (<code>Live Trace [Recap]</code>,{' '}
                <code>« Time Scrub</code>, <code>Radar · 3!</code>, <code>(i)</code>).
              </p>
              <button
                type="button"
                className="fg-inline-link mono"
                onClick={() => onNavigate('demo')}
              >
                Try Tier 0 clean map →
              </button>
            </article>

            <article className="fg-layer-card">
              <span className="fg-layer-num mono">TIER 1 · SOFT UNFOLD FLOATING GLASS (~85% MAP)</span>
              <h3>Floating Trace Ribbon &amp; Peak Glance Card</h3>
              <p>
                Click any glowing arc or <code>Live Trace [Recap]</code> for the compact{' '}
                <strong>Floating Trace Ribbon</strong> (scrubber, <code>⏮ ⏸ ⏭</code>, 1-line why).
                Single-click any peak or stack for the <strong>Floating Peak Glance Card</strong>{' '}
                (zone, health/wear, 4-stack counts) — zero canvas resize, zero grid slam.
              </p>
              <button
                type="button"
                className="fg-inline-link mono"
                onClick={() => onNavigate('demo', 'drape=1&day=14')}
              >
                Explore Tier 1 glance view →
              </button>
            </article>

            <article className="fg-layer-card">
              <span className="fg-layer-num mono">TIER 2 · FULL ANALYTICAL COCKPIT (↗ / KEY 6)</span>
              <h3>Trace Theatre, Plot Microscope &amp; Time-Machine Pulse</h3>
              <p>
                Click Family-C <code>↗</code> (or press <code>6</code> / open <code>Radar</code>)
                for full chronological Trace Theatre, Plot Microscope, OTLP waterfall, and Tier-A/B/C
                Quarantine. Hover the <strong>Pulse</strong> spline to light a live 3D cyan beacon
                on the owning peak; click-and-drag across Days 01–14 to morph terrain in real time
                with a top-center Rewind Anchor.
              </p>
              <button
                type="button"
                className="fg-inline-link mono"
                onClick={() => onNavigate('demo', 'day=6&panels=all')}
              >
                Try Time-Machine Pulse →
              </button>
            </article>

            <article className="fg-layer-card">
              <span className="fg-layer-num mono">GLANCE-FIRST (i) · ZERO-SCROLL DECODER</span>
              <h3>3 Crisp Lines + Collapsed Customize Foldout</h3>
              <p>
                Every inline <code>(i)</code> card opens at <code>340px</code> width with zero
                vertical scrollbar: <strong>What it encodes</strong>, <strong>Why it matters</strong>,
                and <strong>Try this</strong> — with config defaults, GitHub source links, and AI
                customization prompts tucked inside a single collapsed{' '}
                <code>▸ Customize &amp; Source Code</code> foldout.
              </p>
              <button
                type="button"
                className="fg-inline-link mono"
                onClick={() => onNavigate('demo', 'panels=all')}
              >
                Open Full 3-Pane Cockpit →
              </button>
            </article>
          </div>
        </section>

        {/* 3-Family Zero-Word Affordance Grammar & 4-Zone Factory Spectrum */}
        <section className="fg-section" aria-label="3-family zero-word affordance grammar and 4-zone factory spectrum">
          <h2 className="fg-h2">3-Family Zero-Word Affordance Grammar &amp; 4-Zone Spectrum</h2>
          <p className="fg-prose">
            Every visible control inside the cockpit belongs to one of three visual families so a
            first-time or 3 AM operator reads clickability without reading instructions — anchored
            over the 4-zone <strong>Acme Software Factory</strong> sea-floor spectrum (
            <code>PRODUCT OFFERING · PRODUCTION LINE ◀ | ▶ R&amp;D LAB · CREATIVE SPACE</code>):
          </p>

          <div className="fg-layers-grid">
            <article className="fg-layer-card">
              <span className="fg-layer-num mono">FAMILY A · INTERACTIVE ACTIONS &amp; LENSES</span>
              <h3>Bordered, Elevated, Crisp Hover Response</h3>
              <p>
                TopBar lenses (<code>1 Weariness</code>, <code>2 Build-Up</code>,{' '}
                <code>3 Factory Zones</code>, <code>4 Similarity</code>, <code>5 Links</code>,{' '}
                <code>6 Trace</code>), consolidated <code>Menu ▾</code> / <code>More ▾</code>,
                Command Dock actions, and the conditional Sacred Red <code>3 ALERTS</code> pill.
                Zero dead buttons; zero fake-button boxes.
              </p>
            </article>

            <article className="fg-layer-card">
              <span className="fg-layer-num mono">FAMILY B · READ-ONLY TELEMETRY READOUTS</span>
              <h3>Flat, Borderless Metrics + Hover Tooltips</h3>
              <p>
                Readouts like <code>HLTH 92%</code> and <code>OTEL 22</code> sit flat and borderless
                with <code>cursor: default</code> (never boxed like buttons). Hovering any Family-B
                readout reveals an immediate tooltip naming what is measured and its canonical data
                source.
              </p>
            </article>

            <article className="fg-layer-card">
              <span className="fg-layer-num mono">FAMILY C · UNIFORM TOP-RIGHT CONTROLS</span>
              <h3>Consistent ↗ · ↙ · × · S/M/L · (i)</h3>
              <p>
                Every floating card, ribbon, dock header, rail, briefing card, and info popover
                anchors identical <code>22px</code> controls top-right: <code>↗</code> promotes to
                Tier 2, <code>↙</code> steps down to Tier 1, <code>×</code> closes cleanly, and{' '}
                <code>S · M · L</code> adjusts Pulse dock height.
              </p>
            </article>

            <article className="fg-layer-card">
              <span className="fg-layer-num mono">4-ZONE ACME SOFTWARE FACTORY SPECTRUM</span>
              <h3>16 Repos Across West Core &amp; East Frontier</h3>
              <p>
                <strong>West — Product Offering (3):</strong> <code>acme-storefront</code>,{' '}
                <code>acme-billing-api</code>, <code>acme-public-sdk</code>.{' '}
                <strong>Production Line (4):</strong> <code>acme-orchestrator</code>,{' '}
                <code>acme-build-line</code>, <code>acme-qa-gate</code>,{' '}
                <code>acme-telemetry-bus</code>. <strong>East — R&amp;D Lab (5):</strong>{' '}
                <code>rnd-drift-probe</code>, <code>rnd-telemetry-v2</code>,{' '}
                <code>rnd-prompt-forge</code>, <code>rnd-model-bench</code>,{' '}
                <code>rnd-chaos-sim</code>. <strong>Creative Space (4):</strong>{' '}
                <code>studio-shader-toy</code>, <code>studio-ui-sketch</code>,{' '}
                <code>studio-story-decks</code>, <code>studio-audio-synth</code>.
              </p>
            </article>
          </div>
        </section>

        {/* Quick Jump Index */}
        <section className="fg-section" aria-label="Visual grammar and base configuration catalog">
          <div className="fg-section-head">
            <div>
              <h2 className="fg-h2">Base Configurations &amp; Visual Element Reference</h2>
              <p className="fg-prose">
                Every <code>(i)</code> info button inside the live 3D cockpit pulls from this exact
                reference. Click any topic to inspect its human perceptual job, base configuration,
                GitHub source file, and copy-paste AI customization prompt.
              </p>
            </div>
          </div>

          <nav className="fg-topic-pills" aria-label="Jump to visual element">
            {VISUAL_GRAMMAR_LIST.map((topic) => (
              <button
                key={topic.id}
                type="button"
                className={`fg-topic-pill mono ${activeTopic === topic.id ? 'is-active' : ''}`}
                onClick={() => setActiveTopic(topic.id)}
              >
                {String(topic.order).padStart(2, '0')} · {topic.title.split('&')[0].trim()}
              </button>
            ))}
          </nav>

          <div className="fg-cards-stack">
            {VISUAL_GRAMMAR_LIST.map((topic) => {
              const demoLink = TOPIC_DEMO_LINKS[topic.id];
              const isHighlighted = activeTopic === topic.id;
              return (
                <article
                  key={topic.id}
                  id={`fg-topic-${topic.id}`}
                  data-testid={`fg-topic-${topic.id}`}
                  className={`fg-topic-card ${isHighlighted ? 'is-highlighted' : ''}`}
                >
                  <div className="fg-topic-head">
                    <div>
                      <span className="fg-kicker mono">{topic.eyebrow}</span>
                      <h3 className="fg-topic-title">{topic.title}</h3>
                    </div>
                    <button
                      type="button"
                      className="site-btn site-btn-sm site-btn-secondary mono"
                      onClick={() => onNavigate('demo', demoLink.query)}
                    >
                      {demoLink.label}
                    </button>
                  </div>

                  <div className="fg-strength-bar">
                    <span className="fg-strength-lbl mono">HUMAN STRENGTH</span>
                    <span>{topic.humanStrength}</span>
                  </div>

                  <div className="fg-topic-columns">
                    <div className="fg-topic-col">
                      <h4 className="fg-subhead mono">WHAT YOU SEE &amp; WHY IT WORKS</h4>
                      <p className="fg-body">{topic.whatYouSee}</p>
                      <p className="fg-body muted">{topic.whyItMatters}</p>

                      <h4 className="fg-subhead mono">HOW TO READ &amp; TRACE BACK</h4>
                      <ul className="fg-list">
                        {topic.howToTraceOrUse.map((step, i) => (
                          <li key={i}>{step}</li>
                        ))}
                      </ul>
                    </div>

                    <div className="fg-topic-col">
                      <h4 className="fg-subhead mono">BASE CONFIGURATION DEFAULTS</h4>
                      <table className="fg-cfg-table">
                        <tbody>
                          {topic.baseConfig.map((cfg) => (
                            <tr key={cfg.key}>
                              <td className="mono">{cfg.key}</td>
                              <td className="mono fg-cfg-val">{cfg.defaultVal}</td>
                              <td>{cfg.note}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>

                      <h4 className="fg-subhead mono">DIRECT SOURCE IN GITHUB REPO</h4>
                      <div className="fg-repo-links">
                        {topic.repoLinks.map((lnk) => (
                          <a
                            key={lnk.path}
                            href={lnk.url}
                            target="_blank"
                            rel="noreferrer"
                            className="fg-repo-chip mono"
                          >
                            {lnk.label} ↗
                          </a>
                        ))}
                      </div>

                      <h4 className="fg-subhead mono">CUSTOMIZE THIS WITH YOUR AI AGENT</h4>
                      <div className="fg-prompt-box">
                        <code className="fg-prompt-code">{topic.customizePrompt}</code>
                        <button
                          type="button"
                          className="site-btn site-btn-sm site-btn-primary"
                          data-testid={`fg-copy-${topic.id}`}
                          onClick={() => void handleCopy(topic.id, topic.customizePrompt)}
                        >
                          {copiedId === topic.id
                            ? 'Copied — paste into your coding agent'
                            : 'Copy Customization Prompt'}
                        </button>
                      </div>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        </section>

        {/* Bottom Base-Config Philosophy Callout */}
        <section className="fg-section fg-outro">
          <h2 className="fg-h2">Your Local Overrides Stay Separate From Upstream</h2>
          <p className="fg-prose">
            Every threshold, territory label, guardrail, and adapter setting belongs in git-ignored{' '}
            <code>holotopo.local.json</code> — never in tracked <code>holotopo.manifest.json</code>.
            Run <code>python3 holotopo.py setup</code> to generate yours in under 60 seconds, or
            point any AI agent at{' '}
            <a href="./field-guide.md" target="_blank" rel="noreferrer">
              <code>field-guide.md</code>
            </a>{' '}
            and{' '}
            <a href="./agent-grill.md" target="_blank" rel="noreferrer">
              <code>agent-grill.md</code>
            </a>{' '}
            to tailor HoloTopo to your exact stack.
          </p>
        </section>
      </div>
    </main>
  );
}
