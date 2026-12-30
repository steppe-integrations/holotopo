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

        {/* Docked 2-Column Cockpit Architecture & Multi-Line Activity River */}
        <section className="fg-section" aria-label="v3.0 docked 2-column cockpit and operator jobs">
          <h2 className="fg-h2">v3.0 Docked 2-Column Cockpit — Zero Hidden Panels</h2>
          <p className="fg-prose">
            HoloTopo opens straight into a crisp 2-column instrument layout: a single{' '}
            <code>48px</code> TopBar (<code>Site ▾</code> on the far left, <code>1–6</code> lenses
            centered, direct <code>3 AM</code> + <code>0</code> Reset Camera + single{' '}
            <code>View ▾</code> display settings on the far right), an uncluttered 3D stage with
            inline top-left <code>TOPOGRAPHY [ALL / ALERTS / PROD / R&amp;D]</code> filters, an
            always-open 4-lens multi-toggle <strong>Activity River</strong> along the bottom, and a
            docked 3-tab <strong>Radar</strong> rail on the right:
          </p>

          <div className="fg-layers-grid">
            <article className="fg-layer-card">
              <span className="fg-layer-num mono">TOPBAR · 3-PART AVIONICS RHYTHM</span>
              <h3>Site ▾ · Lenses 1–6 · Direct 3 AM, 0 &amp; View ▾</h3>
              <p>
                Far left holds <code>HOLOTOPO</code> + <code>Site ▾</code>; center holds{' '}
                <code>1 Health</code>, <code>2 Volume</code>, <code>3 Zones</code>,{' '}
                <code>4 Similar</code>, <code>5 Links</code>, and <code>6 Trace</code>; far right
                shows flat <code>HLTH</code>, <code>DIRTY</code>, <code>OTEL</code> readouts,
                Sacred Red <code>3 ALERTS</code>, direct <code>3 AM</code> &amp; <code>0</code>{' '}
                reset buttons, and one unified <code>View ▾</code> menu (Text Size{' '}
                <code>S/M/L/XL</code>, Theme, Panel toggles, Share View, 4-Step Tour).
              </p>
              <button
                type="button"
                className="fg-inline-link mono"
                onClick={() => onNavigate('demo')}
              >
                Open 2-column cockpit →
              </button>
            </article>

            <article className="fg-layer-card">
              <span className="fg-layer-num mono">BOTTOM · ALWAYS-OPEN ACTIVITY RIVER</span>
              <h3>4-Lens Multi-Toggle Curves + Time Machine</h3>
              <p>
                Stack any combination of <code>Pulse</code>, <code>Crew</code>,{' '}
                <code>Prod / R&amp;D</code>, and <code>Health</code> splines (click to overlay,
                double-click to solo). Hovering beams a live 3D cyan locator onto the owning hill;
                dragging across Days 01–14 morphs terrain in real time; resize via{' '}
                <code>S · M · L · ½</code>, drag the top splitter, or fold to a slim bar.
              </p>
              <button
                type="button"
                className="fg-inline-link mono"
                onClick={() => onNavigate('demo', 'day=6')}
              >
                Scrub 14-day Activity River →
              </button>
            </article>

            <article className="fg-layer-card">
              <span className="fg-layer-num mono">RIGHT RAIL · 3-TAB RADAR ⇄ MICROSCOPE</span>
              <h3>Watchlist · Crew · OTel + Peak Microscope</h3>
              <p>
                Browse severity-sorted repos (<code>Watchlist</code>), 6-agent workstreams (
                <code>Crew</code>), and live OTLP spans / ontology / laps (<code>OTel</code>)
                right beside the map. Click any hill or Watchlist card to drill straight into{' '}
                <strong>Peak Microscope</strong> (adding a white dashed Spotlight curve in the
                River); click <code>← Radar</code> to return or <code>»</code> to collapse.
              </p>
              <button
                type="button"
                className="fg-inline-link mono"
                onClick={() => onNavigate('demo', 'drape=1&day=14')}
              >
                Inspect Radar &amp; Microscope →
              </button>
            </article>

            <article className="fg-layer-card">
              <span className="fg-layer-num mono">TRACE THEATRE · KEY 6 OR ARC CLICK</span>
              <h3>Synchronized Playlist Rail + Bottom Trace Deck</h3>
              <p>
                Click any glowing cross-repo comet arc or press <code>6</code> to swap the right
                rail to the chronological <strong>Trace Playlist</strong> and the bottom strip to
                the split Origin → Destination <strong>Trace Deck</strong> (<code>Space</code>{' '}
                play/pause, <code>←/→</code> step, <code>0.5×–4×</code> speed). Press{' '}
                <code>Esc</code> to return cleanly to Radar and the Activity River.
              </p>
              <button
                type="button"
                className="fg-inline-link mono"
                onClick={() => onNavigate('demo', 'trace=1')}
              >
                Open Trace Theatre →
              </button>
            </article>
          </div>
        </section>

        {/* Visual Affordances & 4-Zone Factory Spectrum */}
        <section className="fg-section" aria-label="Visual affordances and 4-zone factory spectrum">
          <h2 className="fg-h2">Visual Affordances &amp; 4-Zone Factory Spectrum</h2>
          <p className="fg-prose">
            Every visible control inside the cockpit keeps interactive actions, flat telemetry
            readouts, and panel sizing visually distinct — anchored over the 4-zone{' '}
            <strong>Acme Software Factory</strong> sea-floor spectrum (
            <code>PRODUCT OFFERING · PRODUCTION LINE ◀ | ▶ R&amp;D LAB · CREATIVE SPACE</code>):
          </p>

          <div className="fg-layers-grid">
            <article className="fg-layer-card">
              <span className="fg-layer-num mono">DIRECT ACTIONS &amp; INLINE FILTERS</span>
              <h3>Bordered Lenses, Inline Stage Bar &amp; Sacred Red</h3>
              <p>
                TopBar lenses (<code>1 Health</code>, <code>2 Volume</code>, <code>3 Zones</code>,{' '}
                <code>4 Similar</code>, <code>5 Links</code>, <code>6 Trace</code>), direct{' '}
                <code>3 AM</code> &amp; <code>0</code> reset controls, inline top-left{' '}
                <code>TOPOGRAPHY [ALL / ALERTS / PROD / R&amp;D]</code> filters, and the
                conditional Sacred Red <code>3 ALERTS</code> pill. Zero dead buttons.
              </p>
            </article>

            <article className="fg-layer-card">
              <span className="fg-layer-num mono">READ-ONLY TELEMETRY READOUTS</span>
              <h3>Flat, Borderless Metrics + Hover Tooltips</h3>
              <p>
                Readouts like <code>HLTH 92%</code>, <code>DIRTY</code>, and <code>OTEL 22</code>{' '}
                sit flat and borderless with <code>cursor: default</code> (never boxed like
                buttons). Hovering any readout reveals an immediate tooltip naming what is measured
                and its canonical data source.
              </p>
            </article>

            <article className="fg-layer-card">
              <span className="fg-layer-num mono">DOCK CONTROLS &amp; GLANCE-FIRST (i)</span>
              <h3>S · M · L · ½ Detents, Collapse &amp; Zero-Scroll (i)</h3>
              <p>
                Resize the Activity River with <code>S · M · L · ½</code> or its top drag splitter,
                fold it to a slim bar via <code>—</code>, collapse the right rail via{' '}
                <code>»</code> (reopening from <code>« Radar</code>), and open compact{' '}
                <code>340px</code> zero-scroll <code>(i)</code> decoders anywhere.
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
