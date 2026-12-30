import { useState } from 'react';
import type { AppView } from '../App';
import { CopyBlock } from '../components/site/CopyBlock';
import { MediaPreview } from '../components/site/MediaPreview';
import { MODE_A_GRILL_PROMPT, MODE_B_COACH_PROMPT } from './HandbookPage';

export interface LandingPageProps {
  runtimeMode: 'live' | 'static-demo';
  onNavigate: (view: AppView, query?: string) => void;
}

export function LandingPage({ runtimeMode, onNavigate }: LandingPageProps) {
  const [landingGrillMode, setLandingGrillMode] = useState<'recon' | 'coach'>('recon');

  return (
    <main className="site-main">
      {/* 1. TELL THEM WHAT YOU'RE GOING TO SHOW THEM (HERO) */}
      <section className="site-hero">
        <div className="site-container site-hero-grid">
          <div className="site-hero-copy">
            <span className="site-eyebrow">Live 3D Map for Multi-Repo Workspaces</span>
            <h1 className="site-hero-title">
              See all your code repos and AI agents at a glance.
            </h1>
            <p className="site-lead">
              When a dozen repositories and agents are moving at once, terminal tabs and folder
              lists turn into noise. HoloTopo turns your workspace into a calm 3D relief map —
              showing volume, tripped alerts, live collaboration, and review in one glance.
            </p>

            <div className="site-cta-row">
              <button
                type="button"
                className="site-btn site-btn-primary site-btn-lg"
                onClick={() => onNavigate('demo')}
                data-testid="cta-launch-demo"
              >
                {runtimeMode === 'live' ? 'Open Live 3D Map' : 'Try Live 3D Map'}
              </button>
              <button
                type="button"
                className="site-btn site-btn-secondary site-btn-lg"
                onClick={() => onNavigate('builder')}
                data-testid="cta-open-builder"
              >
                Set Up on Your Repos
              </button>
            </div>

            <div className="site-hero-tour-row">
              <button
                type="button"
                className="site-inline-link site-tour-link"
                onClick={() => onNavigate('demo', 'briefing=1')}
                data-testid="cta-start-briefing"
              >
                Take the 4-step live tour →
              </button>
            </div>

            <p className="site-spec-line">
              Runs locally on your machine · Read-only by default · Never edits your repos.
            </p>
          </div>

          <div className="site-hero-media">
            <MediaPreview
              videoSrc="./media/holotopo-hero.webm"
              posterSrc="./media/holotopo-hero-poster.png"
              alt="HoloTopo 3D relief map showing 16 repositories, glowing red trouble peaks, and moving light arcs"
              autoPlay
              showReplay
              durationLabel="16 repos · Live 3D replay"
              className="site-hero-preview"
            />
            <div className="site-media-caption">
              <span>
                Real 3D capture from the 14-day <strong>Acme Software Factory</strong> sample
                workspace.
              </span>
              <button
                type="button"
                className="site-inline-link"
                onClick={() => onNavigate('demo')}
              >
                Interact with this 3D map →
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* 2. TELL THEM AGAIN (THE ONLY 4 THINGS YOU NEED TO READ THE MAP) */}
      <section
        className="site-section site-section-alt site-cues-section"
        id="four-cues"
        data-testid="landing-why-spatial"
      >
        <div className="site-container">
          <div className="site-section-head">
            <span className="site-eyebrow">Four Visual Cues</span>
            <h2>The only 4 things you need to read the map</h2>
            <p className="site-section-lead">
              Every repository keeps a permanent spot on the landscape. Learn these four signals
              once and you can scan your whole workspace in two seconds.
            </p>
          </div>

          <div className="site-cues-grid">
            <article className="site-cue-card site-cue-height">
              <div className="site-cue-head">
                <span className="site-cue-dot" aria-hidden="true" />
                <span className="site-cue-kicker">01 · HEIGHT</span>
              </div>
              <h3>Height = Volume</h3>
              <p>
                Quiet repos stay low and flat. Active work, uncommitted files, and extra branches
                raise volume into a taller hill.
              </p>
            </article>

            <article className="site-cue-card site-cue-red">
              <div className="site-cue-head">
                <span className="site-cue-dot" aria-hidden="true" />
                <span className="site-cue-kicker">02 · RED</span>
              </div>
              <h3>Red = Alert tripped</h3>
              <p>
                Red is never decoration. A hill glows red only when a check fails, a lock stalls,
                or an error span fires.
              </p>
            </article>

            <article className="site-cue-card site-cue-arcs">
              <div className="site-cue-head">
                <span className="site-cue-dot" aria-hidden="true" />
                <span className="site-cue-kicker">03 · MOVING LIGHT</span>
              </div>
              <h3>Moving light = Collaboration &amp; local interaction</h3>
              <p>
                Bright arcs travel between hills whenever agents, commits, or local service calls
                interact across repositories.
              </p>
            </article>

            <article className="site-cue-card site-cue-time">
              <div className="site-cue-head">
                <span className="site-cue-dot" aria-hidden="true" />
                <span className="site-cue-kicker">04 · TIMELINE</span>
              </div>
              <h3>Timeline = Review</h3>
              <p>
                Catch up like a video or snap straight to an event. Hover a spike to beam its hill,
                or drag across 14 days.
              </p>
            </article>
          </div>
        </div>
      </section>

      {/* 3, 4, 5. SHOW THEM -> TELL WHAT YOU SHOWED -> SHOW AGAIN -> TELL -> SHOW AGAIN -> TELL */}
      <section className="site-section site-stories-section" id="see-it-in-action">
        <div className="site-container site-stories-stack">
          {/* SHOW #1 + TELL WHAT YOU SHOWED */}
          <article className="site-story-row" data-testid="story-spot-trouble">
            <div className="site-story-media">
              <MediaPreview
                videoSrc="./media/story-01-spot-trouble.webm"
                posterSrc="./media/story-01-spot-trouble.png"
                alt="3D factory map contrasting low calm repos with high volume and tripped red alert on acme-qa-gate"
                autoPlay
                showReplay
                durationLabel="Clip 1 · Volume & alerts"
              />
            </div>
            <div className="site-story-copy">
              <span className="site-story-kicker">01 · VOLUME &amp; ALERTS</span>
              <h2>1. Read volume and tripped alerts in one glance</h2>
              <p className="site-story-lead">
                Instead of checking 16 folders one by one, scan the horizon. Low cool ground is
                quiet; tall hills show volume, and glowing red means an alert tripped.
              </p>
              <div className="site-story-saw-label">What you just saw</div>
              <ul className="site-story-bullets">
                <li>
                  <strong>Instant contrast:</strong> Low-volume repos stay flat while{' '}
                  <code>acme-qa-gate</code> rises with a tripped red alert beside 2 others.
                </li>
                <li>
                  <strong>One click for context:</strong> Clicking the red peak glides the camera
                  in and floats a compact summary right beside the hill.
                </li>
                <li>
                  <strong>Map stays open:</strong> You see which alert tripped and the repo&rsquo;s
                  local counts without losing the rest of the landscape.
                </li>
              </ul>
              <button
                type="button"
                className="site-inline-link site-story-cta"
                onClick={() => onNavigate('demo')}
              >
                Click a peak in the live map →
              </button>
            </div>
          </article>

          {/* SHOW #2 + TELL WHAT YOU SHOWED */}
          <article className="site-story-row is-reversed" data-testid="story-follow-motion">
            <div className="site-story-media">
              <MediaPreview
                videoSrc="./media/story-02-follow-motion.webm"
                posterSrc="./media/story-02-follow-motion.png"
                alt="Glowing light arcs tracing collaboration and local interaction between 3D repository peaks"
                autoPlay
                showReplay
                durationLabel="Clip 2 · Collaboration"
              />
            </div>
            <div className="site-story-copy">
              <span className="site-story-kicker">02 · COLLABORATION &amp; LOCAL INTERACTION</span>
              <h2>2. Follow collaboration and local interaction</h2>
              <p className="site-story-lead">
                When agents, commits, or local services interact across repositories, moving light
                arcs travel directly from the source peak to the destination.
              </p>
              <div className="site-story-saw-label">What you just saw</div>
              <ul className="site-story-bullets">
                <li>
                  <strong>Live interaction trails:</strong> Glowing arcs and fading trails show
                  which repos and agents are collaborating right now.
                </li>
                <li>
                  <strong>Plain-English reason:</strong> Clicking an arc opens a compact strip at
                  the bottom explaining the handoff — no log hunting needed.
                </li>
                <li>
                  <strong>Step at your own pace:</strong> Pause or step forward one interaction at
                  a time while keeping the full 3D landscape open above it.
                </li>
              </ul>
              <button
                type="button"
                className="site-inline-link site-story-cta"
                onClick={() => onNavigate('demo', 'trace=1')}
              >
                Follow a live arc yourself →
              </button>
            </div>
          </article>

          {/* SHOW #3 + TELL WHAT YOU SHOWED */}
          <article className="site-story-row" data-testid="story-rewind-time">
            <div className="site-story-media">
              <MediaPreview
                videoSrc="./media/story-03-rewind-time.webm"
                posterSrc="./media/story-03-rewind-time.png"
                alt="Hovering Day 06 shoots a vertical cyan beam onto rnd-drift-probe and dragging left reviews all 16 hills"
                autoPlay
                showReplay
                durationLabel="Clip 3 · Review timeline"
              />
            </div>
            <div className="site-story-copy">
              <span className="site-story-kicker">03 · TIMELINE REVIEW</span>
              <h2>3. Catch up like a video or snap to an event</h2>
              <p className="site-story-lead">
                A single snapshot hides whether volume is calming down or climbing. Press play to
                review the full window, or snap straight to any spike.
              </p>
              <div className="site-story-saw-label">What you just saw</div>
              <ul className="site-story-bullets">
                <li>
                  <strong>Spotlight before you click:</strong> Hovering a spike shoots a bright
                  cyan beam straight up through <code>rnd-drift-probe</code>.
                </li>
                <li>
                  <strong>Play or snap across 14 days:</strong> Dragging or clicking snaps all 16
                  hills straight to Day 06 to see which alert tripped first.
                </li>
                <li>
                  <strong>One-click return:</strong> A clear top banner keeps you oriented during
                  review and snaps right back to live in one click.
                </li>
              </ul>
              <button
                type="button"
                className="site-inline-link site-story-cta"
                onClick={() => onNavigate('demo', 'day=6&panels=all')}
              >
                Review the 14-day timeline →
              </button>
            </div>
          </article>
        </div>
      </section>

      {/* 6. FINAL RECAP STRIP ("TELL THEM AGAIN WHAT THEY SAW") */}
      <section className="site-recap-section" data-testid="landing-recap-strip">
        <div className="site-container">
          <div className="site-recap-banner">
            <p className="site-recap-text">
              Four cues, whole workspace: <strong>Height</strong> = volume · <strong>Red</strong> =
              alert tripped · <strong>Moving light</strong> = collaboration &amp; local interaction ·{' '}
              <strong>Timeline</strong> = review (play or snap to an event).
            </p>
            <div className="site-recap-actions">
              <button
                type="button"
                className="site-btn site-btn-primary site-btn-lg"
                onClick={() => onNavigate('demo')}
              >
                Try Live 3D Map →
              </button>
              <button
                type="button"
                className="site-btn site-btn-secondary site-btn-lg"
                onClick={() => onNavigate('builder')}
              >
                Set Up on Your Repos →
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* 7. SIMPLE LOCAL SETUP & AGENT HANDOFF */}
      <section className="site-section site-section-alt" id="quickstart">
        <div className="site-container">
          <div className="site-section-head">
            <span className="site-eyebrow">Run It Locally</span>
            <h2>Set up on your own repos in under a minute</h2>
            <p className="site-section-lead">
              Runs locally with Python 3 — nothing to install via <code>pip</code>, no Node.js
              required, and strictly read-only on your repositories by default.
            </p>
          </div>

          <div className="site-quickstart-grid">
            <div className="site-steps-list">
              <div className="site-step-item">
                <div className="site-step-num" aria-hidden="true">
                  1
                </div>
                <div className="site-step-body">
                  <h3>Clone HoloTopo</h3>
                  <p>Pull the local Python runner and prebuilt 3D map.</p>
                  <CopyBlock
                    variant="cmd"
                    text="git clone https://github.com/steppe-integrations/holotopo.git && cd holotopo"
                    copyButtonLabel="Copy"
                    nextStepMessage="Copied — paste into your terminal to clone HoloTopo."
                    testId="copy-qs-clone"
                  />
                </div>
              </div>

              <div className="site-step-item">
                <div className="site-step-num" aria-hidden="true">
                  2
                </div>
                <div className="site-step-body">
                  <h3>Point at your repos folder</h3>
                  <p>
                    Saves a local git-ignored config without touching your repositories. Skip this
                    step to try the bundled 16-repo sample first.
                  </p>
                  <CopyBlock
                    variant="cmd"
                    text="python3 holotopo.py setup"
                    copyButtonLabel="Copy"
                    nextStepMessage="Copied — paste into your terminal to run the 30-second setup wizard."
                    testId="copy-qs-setup"
                  />
                </div>
              </div>

              <div className="site-step-item">
                <div className="site-step-num" aria-hidden="true">
                  3
                </div>
                <div className="site-step-body">
                  <h3>Open the local 3D map</h3>
                  <p>
                    Starts your local map at <code>http://127.0.0.1:8896/</code>.
                  </p>
                  <CopyBlock
                    variant="cmd"
                    text="python3 holotopo.py"
                    copyButtonLabel="Copy"
                    nextStepMessage="Copied — paste into your terminal, then open http://127.0.0.1:8896/."
                    testId="copy-qs-launch"
                  />
                </div>
              </div>
            </div>

            <div className="site-agent-quickstart" id="agent-self-grill" data-testid="landing-agent-grill">
              <h3>Or let your coding agent set it up</h3>
              <p className="site-muted-prose">
                Paste this prompt into Claude Code, Codex, Cursor, Hermes, or Antigravity. Your
                agent inspects your workspace read-only first, asks 3–5 quick questions, and wires
                everything cleanly.
              </p>

              <div className="site-mode-tabs site-mode-tabs-compact" role="tablist" aria-label="Agent setup mode">
                <button
                  type="button"
                  role="tab"
                  aria-selected={landingGrillMode === 'recon'}
                  data-testid="landing-grill-mode-recon"
                  className={`site-mode-tab ${landingGrillMode === 'recon' ? 'is-active' : ''}`}
                  onClick={() => setLandingGrillMode('recon')}
                >
                  Coding Agent
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={landingGrillMode === 'coach'}
                  data-testid="landing-grill-mode-coach"
                  className={`site-mode-tab ${landingGrillMode === 'coach' ? 'is-active' : ''}`}
                  onClick={() => setLandingGrillMode('coach')}
                >
                  Web Chat Model
                </button>
              </div>

              {landingGrillMode === 'recon' ? (
                <CopyBlock
                  variant="block"
                  label="Coding Agent Prompt (Claude Code / Codex / Cursor / Hermes / Antigravity)"
                  text={MODE_A_GRILL_PROMPT}
                  copyButtonLabel="Copy Agent Prompt"
                  nextStepMessage="Copied — paste into your coding agent inside your repos folder."
                  testId="landing-copy-grill-recon"
                />
              ) : (
                <CopyBlock
                  variant="block"
                  label="Web Chat Prompt (Claude.ai / ChatGPT / Gemini Web)"
                  text={MODE_B_COACH_PROMPT}
                  copyButtonLabel="Copy Chat Prompt"
                  nextStepMessage="Copied — paste into any web chat model to build a tailored setup prompt."
                  testId="landing-copy-grill-coach"
                />
              )}

              <p className="site-muted-small" style={{ marginTop: 12, marginBottom: 0 }}>
                Want to pick individual features first?{' '}
                <button
                  type="button"
                  className="site-inline-link"
                  onClick={() => onNavigate('builder')}
                >
                  Customize your setup in the Builder →
                </button>
              </p>
            </div>
          </div>

          {/* QUIET SINGLE-LINE REFERENCE STRIP */}
          <div className="site-ref-strip" aria-label="Technical reference">
            <span className="site-ref-strip-label">Reference:</span>
            <button
              type="button"
              className="site-inline-link"
              data-testid="landing-open-handbook"
              onClick={() => onNavigate('handbook')}
            >
              Technical Manual
            </button>
            <span className="site-ref-dot" aria-hidden="true">·</span>
            <button
              type="button"
              className="site-inline-link"
              data-testid="landing-open-otel"
              onClick={() => onNavigate('otel')}
            >
              OpenTelemetry Spec
            </button>
            <span className="site-ref-dot" aria-hidden="true">·</span>
            <button
              type="button"
              className="site-inline-link"
              data-testid="landing-open-ontology"
              onClick={() => onNavigate('ontology')}
            >
              Ontology Spec
            </button>
            <span className="site-ref-dot" aria-hidden="true">·</span>
            <a href="./llms.txt" target="_blank" rel="noreferrer" className="site-inline-link">
              <code>llms.txt</code>
            </a>
          </div>

          {/* CONCISE DATASET DISCLOSURE */}
          <p className="site-dataset-note" id="dataset">
            <strong>About the live demo:</strong> The browser demo runs 100% locally in your tab
            with zero backend calls, replaying 14 days of anonymized rhythms on the fictional
            16-repo <strong>Acme Software Factory</strong> workspace (no real repository names,
            commits, or source code). Self-hosted local runs load zero external scripts.
          </p>
        </div>
      </section>
    </main>
  );
}
