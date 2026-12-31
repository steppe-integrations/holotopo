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
              onClick={() => onNavigate('demo', 'trace=1')}
            >
              ▶ Open 6 Trace Replay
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

        {/* Obsidian 2-Column Cockpit Architecture & Multi-Lens Fleet River */}
        <section className="fg-section" aria-label="v3.1 obsidian 2-column cockpit and operator jobs">
          <h2 className="fg-h2">v3.1 Obsidian 2-Column Cockpit — Calm at Rest, Deep on Demand</h2>
          <p className="fg-prose">
            HoloTopo opens directly into a calm obsidian 2-column instrument surface: a{' '}
            <code>44px</code> hairline TopBar (<code>HOLOTOPO · HOLOGRAPHIC FLOW</code> far left,{' '}
            <code>1–6</code> drapes/overlays centered, flat tabular readouts + direct{' '}
            <code>3 AM</code> &amp; <code>0</code> Reset Camera + single far-right utility icon), a
            bathymetric 3D landscape with flush top-left{' '}
            <code>HOLOGRAPHIC TOPOGRAPHY  ALL · ACTIVE · DRIFT / DIRTY · Δ</code> controls, an
            always-open dot-toggle <strong>Fleet River</strong> along the bottom, and a symmetric
            right-hand rail (<code>Crew · Build-Up · Flow</code> ⇄{' '}
            <code>Live · Code · Runs</code>):
          </p>

          <div className="fg-layers-grid">
            <article className="fg-layer-card">
              <span className="fg-layer-num mono">TOPBAR · 44PX HAIRLINE AVIONICS</span>
              <h3>1 Weariness · 2 Build-Up · 3 Zones / R&amp;D · 4 Similarity</h3>
              <p>
                Far left clicks <code>HOLOTOPO</code> straight back to Overview; center switches{' '}
                <code>1 Weariness</code>, <code>2 Build-Up</code>, <code>3 Zones / R&amp;D</code>,{' '}
                <code>4 Similarity</code>, <code>5 Links</code>, and <code>6 Trace</code>; far
                right displays flat tabular readouts, direct <code>3 AM</code> &amp; <code>0</code>{' '}
                controls, and one quiet utility menu for Text Scale (<code>100% / 115% / 130%</code>
                ), Share View URL, and Quick Guide (<code>?</code>).
              </p>
              <button
                type="button"
                className="fg-inline-link mono"
                onClick={() => onNavigate('demo')}
              >
                Open obsidian cockpit →
              </button>
            </article>

            <article className="fg-layer-card">
              <span className="fg-layer-num mono">BOTTOM · DOT-TOGGLE FLEET RIVER</span>
              <h3>● Pulse · ● Crew · ● Zones / R&amp;D · ● OTel + D01..D14</h3>
              <p>
                Stack any combination of the 4 dot-toggle splines (click to overlay, double-click
                to solo) directly above an integrated clickable <code>D01..D14</code> X-axis with{' '}
                <code>▶ 14d</code> playback, hover-to-peak 3D cyan beacon,{' '}
                <code>Compact · Std · Tall · ½</code> detents, and a flush <code>22px</code>{' '}
                <strong>Source Health Strip</strong> at the base.
              </p>
              <button
                type="button"
                className="fg-inline-link mono"
                onClick={() => onNavigate('demo', 'day=6')}
              >
                Scrub Fleet River timeline →
              </button>
            </article>

            <article className="fg-layer-card">
              <span className="fg-layer-num mono">RIGHT RAIL · SYMMETRIC RADAR ⇄ MICROSCOPE</span>
              <h3>Crew / Build-Up / Flow ⇄ Live / Code / Runs</h3>
              <p>
                Hovering any Radar card lights up its mountain live; clicking any peak casts
                luminous golden connection arcs to connected peers and drills into{' '}
                <strong>Peak Microscope</strong> (<code>Live · Code · Runs</code>, clickable{' '}
                <code>→ peer-repo</code> hop pills, drill breadcrumb, and white dashed River
                Spotlight).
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
              <span className="fg-layer-num mono">STAGE · GOLDEN ARCS, Δ GHOST DELTA &amp; 6 TRACE</span>
              <h3>Dead-Calm Overview, Δ Contours &amp; Split Trace Theatre</h3>
              <p>
                Frame 0 stays serene with zero looping idle sky comets. Toggle <code>Δ</code> in
                the flush top-left strip for dashed historical elevation rings, or press{' '}
                <code>6</code> (<code>Trace</code>) for chronological comet playback with the right
                Trace Playlist, bottom Origin → Destination Trace Deck, and live 2-line hover
                reticles.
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
          <h2 className="fg-h2">Obsidian Hairline Grammar &amp; 4-Zone Factory Spectrum</h2>
          <p className="fg-prose">
            Every visible element keeps interactive drapes, flat tabular telemetry, and panel
            detents whisper-quiet and readable — anchored over the 4-zone{' '}
            <strong>Acme Software Factory</strong> sea-floor spectrum (
            <code>PRODUCT OFFERING · PRODUCTION LINE ◀ | ▶ R&amp;D LAB · CREATIVE SPACE</code>):
          </p>

          <div className="fg-layers-grid">
            <article className="fg-layer-card">
              <span className="fg-layer-num mono">HAIRLINE DRAPES &amp; FLUSH STAGE STRIP</span>
              <h3>1–6 Lenses, ALL / ACTIVE / DRIFT / DIRTY / Δ &amp; Sacred Red</h3>
              <p>
                Center drapes (<code>1 Weariness</code>, <code>2 Build-Up</code>,{' '}
                <code>3 Zones / R&amp;D</code>, <code>4 Similarity</code>, <code>5 Links</code>,{' '}
                <code>6 Trace</code>), flush top-left stage filters + <code>Δ</code> ghost delta
                toggle, and Sacred Red strictly restrained to the upper summit cap of real
                faults/breaches.
              </p>
            </article>

            <article className="fg-layer-card">
              <span className="fg-layer-num mono">FLAT TABULAR TELEMETRY &amp; SOURCE STRIP</span>
              <h3>Borderless Metrics + 22px Provenance Bar</h3>
              <p>
                Top-right readouts (<code>HLTH</code>, <code>DIRTY</code>, <code>OTEL</code>,{' '}
                <code>WT</code>, crimson-ink alerts) sit flat and borderless alongside the bottom{' '}
                <code>22px</code> Source Health Strip reporting live crew, OTel spans, guardrails,
                replay status, and Observe posture honestly.
              </p>
            </article>

            <article className="fg-layer-card">
              <span className="fg-layer-num mono">SYMMETRIC TABS, DETENTS &amp; DRILL BREADCRUMB</span>
              <h3>Compact / Std / Tall / ½ · ← Overview · Close-Up (F)</h3>
              <p>
                Resize the Fleet River with plain-text <code>Compact · Std · Tall · ½</code>{' '}
                detents or the top drag splitter, collapse the right rail with <code>»</code>, and
                step cleanly across peer hops with the flush drill breadcrumb beneath the top-left
                stage strip.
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
