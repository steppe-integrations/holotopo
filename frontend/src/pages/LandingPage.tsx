import { useState } from 'react';
import type { AppView } from '../App';
import { CopyBlock } from '../components/site/CopyBlock';
import { MediaPreview } from '../components/site/MediaPreview';
import { MODE_A_GRILL_PROMPT, MODE_B_COACH_PROMPT } from './HandbookPage';

export interface LandingPageProps {
  runtimeMode: 'live' | 'static-demo';
  onNavigate: (view: AppView, query?: string) => void;
}

const QUICKSTART_AGENT_PROMPT = `Clone https://github.com/steppe-integrations/holotopo.git (zero-pip Python 3.10+ stdlib; prebuilt frontend/dist/ is included so Node.js is optional).
Run \`python3 holotopo.py setup --yes --workspace <PATH_TO_MY_REPOS> --out holotopo.local.json\` without modifying tracked \`holotopo.manifest.json\`.
Start \`python3 holotopo.py --manifest ./holotopo.local.json\`, verify \`GET http://127.0.0.1:8896/api/health\` returns 200 OK, confirm external repos stay Tier-A Read-Only (Observe mode), and verify \`git status\` stays clean.`;

export function LandingPage({ runtimeMode, onNavigate }: LandingPageProps) {
  const [landingGrillMode, setLandingGrillMode] = useState<'recon' | 'coach'>('recon');

  return (
    <main className="site-main">
      {/* HERO */}
      <section className="site-hero">
        <div className="site-container site-hero-grid">
          <div className="site-hero-copy">
            <span className="site-eyebrow">
              Zero-Pip Python 3 · Vanilla WebGL2 · MIT Open Source
            </span>
            <h1 className="site-hero-title">
              See your entire multi-repo workspace as live 3D topography.
            </h1>
            <p className="site-lead">
              HoloTopo turns local Git repositories, structural code similarity, and native
              OpenTelemetry traces into a calm, read-only WebGL2 elevation map. Spot dirty
              buildup, copy-forks, active faults, and agent traffic in seconds — then adopt
              only the modules you want.
            </p>

            <div className="site-cta-row">
              <button
                type="button"
                className="site-btn site-btn-primary site-btn-lg"
                onClick={() => onNavigate('demo')}
                data-testid="cta-launch-demo"
              >
                {runtimeMode === 'live' ? 'Open Live 3D Cockpit' : 'Launch Live 3D Demo'}
              </button>
              <button
                type="button"
                className="site-btn site-btn-secondary site-btn-lg"
                onClick={() => onNavigate('demo', 'briefing=1')}
                data-testid="cta-start-briefing"
              >
                ▶ 60s Guided HUD Briefing
              </button>
              <button
                type="button"
                className="site-btn site-btn-ghost site-btn-lg"
                onClick={() => onNavigate('builder')}
                data-testid="cta-open-builder"
              >
                Build Loadout
              </button>
            </div>

            <p className="site-spec-line">
              Observe by default · <code>GIT_OPTIONAL_LOCKS=0</code> · Backend-enforced{' '}
              <code>3 AM</code> lock (<code>HTTP 423</code>) · Zero Node.js required to run locally
            </p>
          </div>

          <div className="site-hero-media">
            <MediaPreview
              videoSrc="./media/holotopo-hero.webm"
              posterSrc="./media/holotopo-hero-poster.png"
              alt="HoloTopo 3D WebGL2 topography cycling drapes, structural similarity links, and Trace Theatre comet arcs across 16 repositories"
              autoPlay
              showReplay
              durationLabel="Live capture · 16-repo replay"
              className="site-hero-preview"
            />
            <div className="site-media-caption">
              <span>
                Real WebGL2 capture from the 14-day <strong>Acme Software Factory</strong> replay dataset.
              </span>
              <button
                type="button"
                className="site-inline-link"
                onClick={() => onNavigate('demo')}
              >
                Interact with this 3D scene →
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* WHY FIXED 3D TOPOGRAPHY BEATS WALLS OF TEXT (TOPOGRAPHICAL RELIEF / SATELLITE -> HOLO HUD) */}
      <section className="site-section site-cognition-section" id="why-spatial" data-testid="landing-why-spatial">
        <div className="site-container">
          <div className="site-section-head">
            <span className="site-eyebrow">Topographical Maps · Satellite View · Live Holographic HUD</span>
            <h2>Read Your Whole Multi-Repo Estate Like a Relief Map — Not a Wall of Text</h2>
            <p className="site-section-lead">
              You already know how to read terrain on a topographical map or satellite view in a
              single glance. HoloTopo brings that same fixed geography and temporal motion to 10–30+
              Git repos and AI agent swarms — eliminating context-shift fatigue so your brain stays
              free for creative work.
            </p>
          </div>

          <div className="site-cognition-grid">
            <article className="site-cognition-beat">
              <span className="site-cognition-num">01 · SPATIAL MEMORY</span>
              <h3>Fixed 4-Zone Coordinates — Learn Where Each Repo Lives Once</h3>
              <p>
                Every repo keeps a permanent <code>(x, z)</code> position across four spatial zones
                (<strong>Product Offering · Production Line</strong> West of the meridian;{' '}
                <strong>R&amp;D Lab · Creative Space</strong> East). Once you know where a service
                sits, you spot movement immediately without re-reading folder lists.
              </p>
            </article>

            <article className="site-cognition-beat">
              <span className="site-cognition-num">02 · &lt; 250 MS VISUAL POP-OUT</span>
              <h3>Elevation, Plinth Shapes &amp; Earned Sacred Red</h3>
              <p>
                Height, 3D artifact stacks, and a single strictly reserved{' '}
                <strong>Sacred Red</strong> channel fire parallel visual processing — replacing slow,
                serial lexical reading. Every visual cue is formally documented in{' '}
                <a href="./visual-grammar.md" target="_blank" rel="noreferrer" className="site-inline-link">
                  <code>visual-grammar.md</code>
                </a>{' '}
                so any agent can customize it for your team.
              </p>
            </article>

            <article className="site-cognition-beat">
              <span className="site-cognition-num">03 · TEMPORAL EXPOSURE &amp; SOFT UNFOLD</span>
              <h3>Scrub Rhythm Across Days — Unfold Depth Only When Earned</h3>
              <p>
                Start on a full-bleed Tier 0 map with multi-hop ambient trace filaments, click any
                peak or arc for Tier 1 floating glass, or drag the Physical Time-Machine Pulse
                (with live hover-to-peak cyan beacon) across Days 01–14. Take the{' '}
                <button
                  type="button"
                  className="site-inline-link"
                  onClick={() => onNavigate('demo', 'briefing=1')}
                >
                  7-step interactive HUD briefing →
                </button>{' '}
                to see every layer unveiled live in 60 seconds.
              </p>
            </article>
          </div>
        </div>
      </section>

      {/* FLAGSHIP 1-URL AGENT SELF-GRILL + SYMBIOTIC STANDARDS TEXTBOOK */}
      <section className="site-section site-section-alt" id="agent-self-grill" data-testid="landing-agent-grill">
        <div className="site-container">
          <div className="site-section-head">
            <span className="site-eyebrow">1-URL Seamless Adoption · Human + Machine Readable</span>
            <h2>Point Your AI Agent Here (Self-Grill Protocol)</h2>
            <p className="site-section-lead">
              Don&apos;t memorize bespoke jargon. Hand your agent{' '}
              <a href="./llms.txt" target="_blank" rel="noreferrer" className="site-inline-link">
                <code>llms.txt</code>
              </a>{' '}
              or{' '}
              <a href="./agent-grill.md" target="_blank" rel="noreferrer" className="site-inline-link">
                <code>agent-grill.md</code>
              </a>{' '}
              so it inspects your workspace silently first, grills you on only the 3–5 unresolved
              intent questions, and configures HoloTopo strictly read-only.
            </p>
          </div>

          <div className="site-grill-box">
            <div className="site-grill-bar">
              <div className="site-mode-tabs" role="tablist" aria-label="Agent self-grill mode">
                <button
                  type="button"
                  role="tab"
                  aria-selected={landingGrillMode === 'recon'}
                  data-testid="landing-grill-mode-recon"
                  className={`site-mode-tab ${landingGrillMode === 'recon' ? 'is-active' : ''}`}
                  onClick={() => setLandingGrillMode('recon')}
                >
                  Mode A · Recon + Auto-Tap (Coding Agent)
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={landingGrillMode === 'coach'}
                  data-testid="landing-grill-mode-coach"
                  className={`site-mode-tab ${landingGrillMode === 'coach' ? 'is-active' : ''}`}
                  onClick={() => setLandingGrillMode('coach')}
                >
                  Mode B · Prompt Coach (Chat Model)
                </button>
              </div>
              <div className="site-grill-raw-links">
                <a href="./llms.txt" target="_blank" rel="noreferrer">
                  Raw <code>llms.txt</code>
                </a>
                <a href="./agent-grill.md" target="_blank" rel="noreferrer">
                  Raw <code>agent-grill.md</code>
                </a>
                <a href="./visual-grammar.md" target="_blank" rel="noreferrer">
                  Raw <code>visual-grammar.md</code>
                </a>
              </div>
            </div>

            {landingGrillMode === 'recon' ? (
              <CopyBlock
                variant="block"
                label="Mode A · Coding Agent Self-Grill (Claude Code / Codex / Cursor / Hermes / Antigravity)"
                text={MODE_A_GRILL_PROMPT}
                copyButtonLabel="Copy Mode A Trigger"
                nextStepMessage="Copied — paste into your coding agent inside your repos folder. It inspects read-only first, then asks 3-5 focused questions."
                testId="landing-copy-grill-recon"
              />
            ) : (
              <CopyBlock
                variant="block"
                label="Mode B · Chat Model Prompt Coach (Claude.ai / ChatGPT / Gemini Web)"
                text={MODE_B_COACH_PROMPT}
                copyButtonLabel="Copy Mode B Trigger"
                nextStepMessage="Copied — paste into any web chat model. It will interview you 1 question at a time and emit a tailored manifest + coding prompt."
                testId="landing-copy-grill-coach"
              />
            )}

            <div className="site-standards-strip">
              <div className="site-standards-item">
                <span className="site-standards-tag">B&amp;W TEXTBOOK</span>
                <strong>Self-Service Technical Manual</strong>
                <p>Glance in 30s, dive deep, print to PDF, or point a model at raw Markdown.</p>
                <div className="site-standards-actions">
                  <button
                    type="button"
                    className="site-inline-link"
                    data-testid="landing-open-handbook"
                    onClick={() => onNavigate('handbook')}
                  >
                    Open /handbook →
                  </button>
                  <a href="./handbook.md" target="_blank" rel="noreferrer" className="site-inline-link">
                    handbook.md
                  </a>
                </div>
              </div>

              <div className="site-standards-item">
                <span className="site-standards-tag">INDUSTRY STANDARD · /OTEL</span>
                <strong>OpenTelemetry OTLP/HTTP JSON</strong>
                <p>3 env vars, native <code>POST /v1/traces</code>, dual-lane audit vs. trace SVG.</p>
                <div className="site-standards-actions">
                  <button
                    type="button"
                    className="site-inline-link"
                    data-testid="landing-open-otel"
                    onClick={() => onNavigate('otel')}
                  >
                    Open /otel Spec →
                  </button>
                  <button
                    type="button"
                    className="site-inline-link"
                    onClick={() => onNavigate('demo', 'trace=1&speed=2')}
                  >
                    3D Trace Theatre →
                  </button>
                </div>
              </div>

              <div className="site-standards-item">
                <span className="site-standards-tag">INDUSTRY STANDARD · /ONTOLOGY</span>
                <strong>W3C PROV-O · DDD · SemConv</strong>
                <p>Collapse → Unfold stepper, 5 independent state machines, practice lookup.</p>
                <div className="site-standards-actions">
                  <button
                    type="button"
                    className="site-inline-link"
                    data-testid="landing-open-ontology"
                    onClick={() => onNavigate('ontology')}
                  >
                    Open /ontology Spec →
                  </button>
                  <button
                    type="button"
                    className="site-inline-link"
                    onClick={() => onNavigate('demo', 'drape=3&tab=ontology')}
                  >
                    3D Drape 3 →
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* UNDER-60-SECOND SELF-TAP QUICKSTART */}
      <section className="site-section" id="quickstart">
        <div className="site-container">
          <div className="site-section-head">
            <span className="site-eyebrow">Under 60 Seconds</span>
            <h2>Self-Tap Quickstart (Zero Pip, Zero Node.js)</h2>
            <p className="site-section-lead">
              HoloTopo runs strictly on Python 3.10+ standard library and ships with a prebuilt
              browser bundle in <code>frontend/dist/</code>. Your external repositories stay
              read-only in Tier-A Observe mode unless you explicitly clone one into isolated
              Quarantine.
            </p>
          </div>

          <div className="site-quickstart-grid">
            <div className="site-steps-list">
              <div className="site-step-item">
                <div className="site-step-num" aria-hidden="true">1</div>
                <div className="site-step-body">
                  <h3>Clone the repository</h3>
                  <p>Pull the zero-dependency Python runtime and prebuilt WebGL2 cockpit.</p>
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
                <div className="site-step-num" aria-hidden="true">2</div>
                <div className="site-step-body">
                  <h3>Point at your repos (git-ignored config)</h3>
                  <p>
                    The plain-English wizard writes <code>holotopo.local.json</code> without
                    touching tracked files. Or skip straight to Step 3 to explore the seeded
                    16-repo sandbox.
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
                <div className="site-step-num" aria-hidden="true">3</div>
                <div className="site-step-body">
                  <h3>Launch the local 3D cockpit</h3>
                  <p>
                    Starts the local HTTP API, OTLP receiver, and WebGL2 cockpit on{' '}
                    <code>http://127.0.0.1:8896/</code>.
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

            <div className="site-agent-quickstart">
              <h3>Or hand it to your coding agent (60-Second Prompt)</h3>
              <p className="site-muted-prose">
                Prefer letting Claude Code, Codex, Cursor, Hermes, or Antigravity wire it up?
                Review the full prompt below, copy it, and replace{' '}
                <code>&lt;PATH_TO_MY_REPOS&gt;</code>. Need only a subset of features?{' '}
                <button
                  type="button"
                  className="site-inline-link"
                  onClick={() => onNavigate('builder')}
                >
                  Generate a custom prompt in the Feature Builder →
                </button>
              </p>
              <CopyBlock
                variant="block"
                label="60-Second Agent Quickstart Prompt"
                text={QUICKSTART_AGENT_PROMPT}
                copyButtonLabel="Copy Prompt"
                nextStepMessage="Copied — paste into Claude Code, Codex, Cursor, Hermes, or Antigravity."
                testId="copy-qs-agent-prompt"
              />
            </div>
          </div>
        </div>
      </section>

      {/* 4-PILLAR CAPABILITIES */}
      <section className="site-section" id="capabilities">
        <div className="site-container">
          <div className="site-section-head">
            <span className="site-eyebrow">Calm Spatial Observability</span>
            <h2>Built to orient you in seconds — without alert fatigue</h2>
            <p className="site-section-lead">
              Every visual encoding is earned. Sacred Red (<code>#e5484d</code>) is reserved
              strictly for active faults, guardrail breaches, and span errors — never used as
              decoration.
            </p>
          </div>

          <div className="site-pillars-grid">
            <article className="site-pillar">
              <div className="site-pillar-meta">Hotkeys 1 · 2 · 3 · 4 · 5</div>
              <h3>3D Holographic Drapes &amp; 4-Zone Kinship Arcs</h3>
              <p>
                Switch instantaneously between <strong>Weariness</strong>,{' '}
                <strong>Build-Up</strong>, <strong>Factory Zones</strong> (Product Offering ·
                Production Line ◀ | ▶ R&amp;D Lab · Creative Space), and{' '}
                <strong>Similarity</strong> drapes on a vanilla WebGL2 terrain (with automatic
                2.5D Canvas fallback). Press <code>5</code> to reveal pure-stdlib TF-IDF and
                Jaccard similarity arcs plus copy-fork warnings.
              </p>
            </article>

            <article className="site-pillar">
              <div className="site-pillar-meta">Tier 0 Ghost Trails · Tier 1 Ribbon · Key 6</div>
              <h3>Trace Theatre &amp; Native OTLP Receiver</h3>
              <p>
                Point any OpenTelemetry SDK at <code>http://127.0.0.1:8896/v1/traces</code>{' '}
                (JSON/HTTP). HoloTopo stores spans in a SQLite WAL ring buffer, streams multi-hop
                ambient ghost filaments over the map, unfolds into a compact Tier 1 Floating Trace
                Ribbon on click, and opens full Key <code>6</code> Trace Theatre (<code>Space</code>{' '}
                play/pause, <code>0.5×–4×</code> speed) on demand.
              </p>
            </article>

            <article className="site-pillar">
              <div className="site-pillar-meta">Tier-A 403 · 3 AM HTTP 423</div>
              <h3>3-Tier Quarantine &amp; 3 AM Safety Lock</h3>
              <p>
                Default posture is strictly <strong>Observe</strong>. External workspace repos
                reject direct mutations with <code>HTTP 403</code>. Toggle{' '}
                <strong>3 AM Lock</strong> to dim glare and enforce <code>HTTP 423 Locked</code>{' '}
                across every mutating backend endpoint. When you do want a fix, clone into
                isolated Tier-B Quarantine and export a clean Tier-C git diff.
              </p>
            </article>

            <article className="site-pillar">
              <div className="site-pillar-meta">7 Modules · CLI + Web Parity</div>
              <h3>Zero-Pip Local Runtime &amp; À La Carte Adoption</h3>
              <p>
                Keep everything local with Python 3 stdlib, <code>GIT_OPTIONAL_LOCKS=0</code>,
                and optional generic read-only <code>progressFeed</code> JSON for multi-agent
                crew flow. Adopt just the base 3D monitor or all 7 modules — generated via the
                interactive Builder or <code>python3 holotopo.py builder</code>.
              </p>
            </article>
          </div>
        </div>
      </section>

      {/* ANONYMIZED 14-DAY DATASET DISCLOSURE */}
      <section className="site-section site-section-alt" id="dataset">
        <div className="site-container site-disclosure-box">
          <div>
            <span className="site-eyebrow">Transparency &amp; Privacy</span>
            <h2>About the Live Browser Demo Dataset</h2>
            <p className="site-prose">
              The live 3D demo hosted on GitHub Pages runs 100% client-side in{' '}
              <strong>Static Replay Mode</strong> with zero backend API calls (the public{' '}
              <code>steppe-integrations.github.io</code> demo uses Microsoft Clarity UX analytics
              only; local self-hosted instances run via <code>python3 holotopo.py</code> and{' '}
              <code>?obs=1</code> overlays load zero third-party scripts or external telemetry).
              Its 14-day interactive timeline is an{' '}
              <strong>anonymized statistical topology replay</strong> projected onto a fictional
              16-repository workspace (<strong>Acme Software Factory</strong>: 7 West repos across{' '}
              <strong>Product Offering</strong> and <strong>Production Line</strong>, 9 East repos
              across <strong>R&amp;D Lab</strong> and <strong>Creative Space</strong>, and 6
              fictional Factory Crew members: <code>Forge-Bot</code>, <code>Sentinel</code>,{' '}
              <code>Scout</code>, <code>Vesper</code>, <code>Kestrel</code>, and <code>Lyra</code>).
              No real repository names, commit messages, authors, file paths, or source code exist
              anywhere in the dataset.
            </p>
          </div>
          <div className="site-disclosure-actions">
            <button
              type="button"
              className="site-btn site-btn-primary"
              onClick={() => onNavigate('demo')}
            >
              Scrub the 14-Day Replay
            </button>
            <button
              type="button"
              className="site-btn site-btn-secondary"
              onClick={() => onNavigate('builder')}
            >
              Configure Your Own Stack
            </button>
          </div>
        </div>
      </section>
    </main>
  );
}
