import { useRef, useState } from 'react';
import type { AppView } from '../App';
import { MODE_A_GRILL_PROMPT } from './HandbookPage';
import { trackClarityEvent } from '../utils/analytics';

export interface LandingPageProps {
  runtimeMode: 'live' | 'static-demo';
  onNavigate: (view: AppView, query?: string) => void;
}

interface AnatomyPin {
  id: string;
  num: string;
  xPct: number;
  yPct: number;
  title: string;
  spec: string;
  query?: string;
}

const HERO_ANATOMY_PINS: AnatomyPin[] = [
  {
    id: '01',
    num: '01',
    xPct: 42.0,
    yPct: 3.0,
    title: '44px Hairline TopBar Lenses',
    spec: 'Switch 1 Weariness, 2 Build-Up, 3 Zones / R&D, 4 Similarity, 5 Links, and 6 Trace without moving the camera.',
    query: 'drape=1',
  },
  {
    id: '02',
    num: '02',
    xPct: 44.8,
    yPct: 26.5,
    title: 'Bathymetric Terrain & Plinths',
    spec: 'Height encodes repo volume; crimson summit caps fire strictly on active faults or breached guardrails.',
    query: 'drape=1',
  },
  {
    id: '03',
    num: '03',
    xPct: 25.5,
    yPct: 8.2,
    title: 'Flush Stage Filters + Δ Ghost Delta',
    spec: 'Filter ALL / ACTIVE / DRIFT / DIRTY or toggle Δ dashed historical elevation rings against baseline.',
    query: 'drape=2',
  },
  {
    id: '04',
    num: '04',
    xPct: 18.5,
    yPct: 43.0,
    title: 'Peak Drill & Golden Peer Arcs',
    spec: 'Click any peak to cast golden connection arcs to peer repos and open its Live / Code / Runs rail.',
  },
  {
    id: '05',
    num: '05',
    xPct: 36.0,
    yPct: 88.5,
    title: 'Dot-Toggle Fleet River & Source Strip',
    spec: 'Stack ● Pulse, ● Crew, ● Zones / R&D, and ● OTel above clickable D01..D14 ticks and the 22px Source Strip.',
    query: 'day=6',
  },
  {
    id: '06',
    num: '06',
    xPct: 86.5,
    yPct: 33.0,
    title: 'Symmetric Crew / Build-Up / Flow Rail',
    spec: 'Hover any row to beam its hill on the 3D map; click to drill straight into Peak Microscope.',
  },
];

interface PlinthCallout {
  num: string;
  shortTag: string;
  title: string;
  desc: string;
  tone: 'red' | 'amber' | 'teal' | 'emerald' | 'cyan';
  stroke: string;
  target: [number, number];
  points: string;
  tagPos: [number, number];
}

// Calibrated directly against plate-macro-plinth.png (1280x720, acme-build-line)
const PLINTH_CALLOUTS: PlinthCallout[] = [
  {
    num: '01',
    shortTag: '01 · 5 BR Crates',
    title: 'Worktree & Branch Crates',
    desc: 'Stacks per branch/worktree; top caps red above cap (5 BR).',
    tone: 'red',
    stroke: '#e5484d',
    target: [39.2, 41.5],
    points: '39.2,41.5 29.0,28.5 23.0,28.5',
    tagPos: [14.5, 28.5],
  },
  {
    num: '02',
    shortTag: '02 · Dirty Slabs',
    title: 'Dirty Drafting Slabs',
    desc: 'Ochre slabs count uncommitted files and hygiene leaks (4D).',
    tone: 'amber',
    stroke: '#d99b38',
    target: [55.2, 45.2],
    points: '55.2,45.2 58.2,29.0 71.0,29.0 74.8,17.5',
    tagPos: [83.0, 17.5],
  },
  {
    num: '03',
    shortTag: '03 · Unpushed ↑1',
    title: 'Unpushed Coin Stack',
    desc: 'Cyan discs count local commits waiting to push (↑1).',
    tone: 'teal',
    stroke: '#4ea8a1',
    target: [57.0, 52.0],
    points: '57.0,52.0 68.0,64.0 74.5,64.0',
    tagPos: [83.5, 64.0],
  },
  {
    num: '04',
    shortTag: '04 · Pins & Milestones',
    title: 'Commit Pins & Milestone Spires',
    desc: 'Front-rim commit pins beside gold-crowned emerald milestone spires.',
    tone: 'emerald',
    stroke: '#34a87e',
    target: [41.5, 55.5],
    points: '41.5,55.5 34.0,81.5 28.0,81.5',
    tagPos: [18.5, 81.5],
  },
  {
    num: '05',
    shortTag: '05 · Worker + Micro-Bars',
    title: 'Worker Pylon & Live Micro-Bars',
    desc: 'Standing agent pylon with wear/ctx bars and subagent cubes.',
    tone: 'cyan',
    stroke: '#38a3c7',
    target: [64.6, 39.0],
    points: '64.6,39.0 73.5,39.0',
    tagPos: [83.5, 39.0],
  },
];

const LENS_PLATES = [
  {
    idx: '01',
    hotkey: '1 Weariness',
    badgeClass: '',
    img: './media/plate-lens-weariness.png',
    alt: 'Lens 1 Weariness showing calm oceanic terrain and restrained crimson fault summit caps',
    caption: 'Oceanic relief; crimson fault caps.',
    query: 'drape=1',
  },
  {
    idx: '02',
    hotkey: '2 Build-Up + Δ',
    badgeClass: 'is-amber',
    img: './media/plate-lens-buildup-delta.png',
    alt: 'Lens 2 Build-Up with Δ ghost delta historical elevation rings active',
    caption: 'Brass volume + Δ ghost rings.',
    query: 'drape=2',
  },
  {
    idx: '03',
    hotkey: '3 Zones / R&D',
    badgeClass: 'is-violet',
    img: './media/plate-lens-zones.png',
    alt: 'Lens 3 Zones / R&D splitting West Product and Production from East R&D and Creative Space',
    caption: 'West Production vs. East R&D.',
    query: 'drape=3',
  },
  {
    idx: '04',
    hotkey: '4 Similarity + 5 Links',
    badgeClass: 'is-teal',
    img: './media/plate-lens-similarity.png',
    alt: 'Lens 4 Similarity with 5 Links highlighting six code communities and the golden 78% fork bridge',
    caption: 'Six clusters + 78% fork bridge.',
    query: 'drape=4&links=1',
  },
] as const;

const LAUNCH_CMDS = [
  {
    id: 'clone',
    num: '01',
    cmd: 'git clone https://github.com/steppe-integrations/holotopo.git && cd holotopo',
    testId: 'copy-qs-clone',
    msg: 'Copied step 01 — paste into your terminal to clone HoloTopo.',
  },
  {
    id: 'setup',
    num: '02',
    cmd: 'python3 holotopo.py setup',
    testId: 'copy-qs-setup',
    msg: 'Copied step 02 — writes git-ignored holotopo.local.json (zero repo edits).',
  },
  {
    id: 'launch',
    num: '03',
    cmd: 'python3 holotopo.py',
    testId: 'copy-qs-launch',
    msg: 'Copied step 03 — starts local cockpit on http://127.0.0.1:8896/.',
  },
] as const;

async function copyToClipboard(text: string): Promise<boolean> {
  if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // Fallback below
    }
  }
  try {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(ta);
    return ok;
  } catch {
    return false;
  }
}

export function LandingPage({ runtimeMode, onNavigate }: LandingPageProps) {
  const [heroMode, setHeroMode] = useState<'reel' | 'anatomy'>('reel');
  const [activePinId, setActivePinId] = useState<string>('01');
  const [reelPlaying, setReelPlaying] = useState<boolean>(true);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [copyFeedback, setCopyFeedback] = useState<string>('');
  const heroVideoRef = useRef<HTMLVideoElement | null>(null);

  const activePin =
    HERO_ANATOMY_PINS.find((pin) => pin.id === activePinId) ?? HERO_ANATOMY_PINS[0];

  const handleCopy = async (id: string, text: string, feedback: string) => {
    const ok = await copyToClipboard(text);
    setCopiedId(id);
    setCopyFeedback(ok ? feedback : 'Clipboard unavailable — copy manually from the command above.');
    if (ok) trackClarityEvent(`copy:${id}`);
    window.setTimeout(() => {
      setCopiedId((cur) => (cur === id ? null : cur));
    }, 3200);
  };

  const toggleReelPlay = () => {
    const vid = heroVideoRef.current;
    if (!vid) return;
    if (reelPlaying) {
      vid.pause();
      setReelPlaying(false);
    } else {
      vid.play().catch(() => {});
      setReelPlaying(true);
    }
  };

  const replayReel = () => {
    const vid = heroVideoRef.current;
    if (!vid) return;
    vid.currentTime = 0;
    vid.play().catch(() => {});
    setReelPlaying(true);
  };

  return (
    <main className="site-main" data-testid="landing-field-manual">
      {/* SPREAD 1 — WIDESCREEN HERO CINEMA & INTERACTIVE ANATOMY (01–06) */}
      <section className="fm-hero">
        <div className="site-container">
          <div className="fm-hero-head">
            <span className="fm-hero-kicker">
              OBSIDIAN 3D TOPOGRAPHY · ZERO-PIP PYTHON 3 · APACHE 2.0
            </span>
            <h1 className="fm-hero-title">
              Your entire multi-repo workspace as live 3D terrain.
            </h1>
            <p className="fm-hero-sub">
              Read volume, alerts, code similarity, and agent handoffs in one glance — local and
              read-only.
            </p>
            <div className="fm-hero-actions">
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
              <button
                type="button"
                className="fm-hero-quiet-link"
                onClick={() => onNavigate('demo', 'trace=1')}
                data-testid="cta-start-briefing"
              >
                Watch 6 Trace replay →
              </button>
            </div>
          </div>

          <div className="fm-hero-stage" data-testid="hero-stage">
            <span className="fm-corner-tl" aria-hidden="true" />
            <span className="fm-corner-tr" aria-hidden="true" />
            <span className="fm-corner-bl" aria-hidden="true" />
            <span className="fm-corner-br" aria-hidden="true" />

            <div className="fm-stage-bar">
              <span className="fm-stage-title">
                ACME SOFTWARE FACTORY · 16 REPOS · 14-DAY REPLAY
              </span>
              <div className="fm-stage-tabs" role="tablist" aria-label="Hero stage view">
                <button
                  type="button"
                  role="tab"
                  aria-selected={heroMode === 'reel'}
                  className={`fm-stage-tab ${heroMode === 'reel' ? 'is-active' : ''}`}
                  data-testid="hero-tab-reel"
                  onClick={() => {
                    setHeroMode('reel');
                    setReelPlaying(true);
                  }}
                >
                  ▶ Live 3D Reel
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={heroMode === 'anatomy'}
                  className={`fm-stage-tab ${heroMode === 'anatomy' ? 'is-active' : ''}`}
                  data-testid="hero-tab-anatomy"
                  onClick={() => setHeroMode('anatomy')}
                >
                  ◎ Anatomy (01–06)
                </button>
              </div>
            </div>

            <div className="fm-stage-frame">
              <img
                src="./media/holotopo-hero-poster.png"
                alt="HoloTopo v3.1 obsidian 3D topography with 44px hairline TopBar, Fleet River, and Crew Radar"
                className="fm-stage-poster"
                loading="eager"
              />
              {heroMode === 'reel' ? (
                <video
                  ref={heroVideoRef}
                  src="./media/holotopo-hero.webm"
                  poster="./media/holotopo-hero-poster.png"
                  className="fm-stage-video"
                  autoPlay
                  muted
                  loop
                  playsInline
                  onPlay={() => setReelPlaying(true)}
                  onPause={() => setReelPlaying(false)}
                />
              ) : (
                <>
                  <svg
                    className="fm-anatomy-svg"
                    viewBox="0 0 100 100"
                    preserveAspectRatio="none"
                    aria-hidden="true"
                  >
                    <circle
                      cx={activePin.xPct}
                      cy={activePin.yPct}
                      r="3.8"
                      fill="none"
                      stroke="rgba(56, 163, 199, 0.55)"
                      strokeWidth="0.35"
                      strokeDasharray="1.2 0.9"
                    />
                  </svg>
                  {HERO_ANATOMY_PINS.map((pin) => {
                    const isActive = pin.id === activePin.id;
                    return (
                      <button
                        key={pin.id}
                        type="button"
                        className={`fm-callout-pin ${isActive ? 'is-active' : ''}`}
                        style={{ left: `${pin.xPct}%`, top: `${pin.yPct}%` }}
                        aria-label={`${pin.num}: ${pin.title}`}
                        aria-pressed={isActive}
                        data-testid={`anatomy-pin-${pin.id}`}
                        onMouseEnter={() => setActivePinId(pin.id)}
                        onFocus={() => setActivePinId(pin.id)}
                        onClick={() => setActivePinId(pin.id)}
                      >
                        {pin.num}
                      </button>
                    );
                  })}
                </>
              )}
            </div>

            {heroMode === 'anatomy' ? (
              <div className="fm-callout-card" data-testid="anatomy-callout-card">
                <div className="fm-callout-main">
                  <span className="fm-callout-num">{activePin.num}</span>
                  <span className="fm-callout-copy">
                    <strong>{activePin.title}</strong> — {activePin.spec}
                  </span>
                </div>
                <button
                  type="button"
                  className="site-btn site-btn-secondary site-btn-sm fm-callout-cta"
                  onClick={() => onNavigate('demo', activePin.query)}
                >
                  Open in 3D →
                </button>
              </div>
            ) : (
              <div className="fm-callout-card">
                <div className="fm-callout-main">
                  <span className="fm-callout-num">LIVE</span>
                  <span className="fm-callout-copy">
                    <strong>100% WebGL2</strong> — Runs locally on your Git repos with zero uploads.
                  </span>
                </div>
                <div className="site-media-btn-group">
                  <button
                    type="button"
                    className="site-btn site-btn-ghost site-btn-sm"
                    onClick={toggleReelPlay}
                  >
                    {reelPlaying ? 'Pause' : 'Play'}
                  </button>
                  <button
                    type="button"
                    className="site-btn site-btn-ghost site-btn-sm"
                    onClick={replayReel}
                  >
                    Replay
                  </button>
                  <button
                    type="button"
                    className="site-btn site-btn-secondary site-btn-sm"
                    onClick={() => setHeroMode('anatomy')}
                  >
                    Inspect Anatomy →
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </section>

      {/* SPREAD 2 — MACRO PLINTH BLUEPRINT ("ANATOMY OF A PEAK") */}
      <section className="fm-spread" id="anatomy-of-a-peak" data-testid="spread-macro-plinth">
        <div className="site-container">
          <div className="fm-spread-head">
            <div>
              <div className="fm-spread-eyebrow">
                <span className="fm-spread-num">PLATE 01</span> · ANATOMY OF A PEAK
              </div>
              <h2 className="fm-spread-title">Five physical miniatures on every plinth</h2>
            </div>
            <p className="fm-spread-sub">
              Branch load, dirty files, unpushed commits, milestones, and crew at a glance.
            </p>
          </div>

          <div className="fm-blueprint-spread">
            <div className="fm-blueprint-frame">
              <img
                src="./media/plate-macro-plinth.png"
                alt="Macro close-up of acme-build-line plinth showing branch crates, dirty slabs, unpushed coin stack, commit pins, milestone spires, and worker pylon"
                className="fm-blueprint-img"
                loading="lazy"
              />
              <svg
                className="fm-leader-svg"
                viewBox="0 0 100 100"
                preserveAspectRatio="none"
                aria-hidden="true"
              >
                {PLINTH_CALLOUTS.map((item) => (
                  <g key={item.num}>
                    <polyline
                      className="fm-leader-line"
                      points={item.points}
                      stroke={item.stroke}
                    />
                    <circle
                      className="fm-leader-dot"
                      cx={item.target[0]}
                      cy={item.target[1]}
                      r="0.72"
                      fill={item.stroke}
                    />
                  </g>
                ))}
              </svg>
              {PLINTH_CALLOUTS.map((item) => (
                <span
                  key={item.num}
                  className={`fm-leader-tag is-${item.tone}`}
                  style={{ left: `${item.tagPos[0]}%`, top: `${item.tagPos[1]}%` }}
                >
                  {item.shortTag}
                </span>
              ))}
            </div>

            <div className="fm-legend-grid">
              {PLINTH_CALLOUTS.map((item) => (
                <div key={item.num} className={`fm-legend-item is-${item.tone}`}>
                  <span className="fm-legend-num">{item.num}</span>
                  <span className="fm-legend-title">{item.title}</span>
                  <span className="fm-legend-desc">{item.desc}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* SPREAD 3 — THE 4 TACTICAL LENSES (2×2 VISUAL QUAD) */}
      <section className="fm-spread" id="tactical-lenses" data-testid="spread-tactical-lenses">
        <div className="site-container">
          <div className="fm-spread-head">
            <div>
              <div className="fm-spread-eyebrow">
                <span className="fm-spread-num">PLATE 02</span> · FOUR TACTICAL LENSES
              </div>
              <h2 className="fm-spread-title">One landscape, four instant hotkeys</h2>
            </div>
            <p className="fm-spread-sub">
              Click any plate to launch that lens live.
            </p>
          </div>

          <div className="fm-quad-grid">
            {LENS_PLATES.map((plate) => (
              <button
                key={plate.idx}
                type="button"
                className="fm-quad-card"
                data-testid={`lens-plate-${plate.idx}`}
                onClick={() => onNavigate('demo', plate.query)}
              >
                <div className="fm-quad-media">
                  <img
                    src={plate.img}
                    alt={plate.alt}
                    className="fm-quad-img"
                    loading="lazy"
                  />
                  <span className="fm-quad-idx">{plate.idx}</span>
                </div>
                <div className="fm-quad-foot">
                  <span className={`fm-hotkey-badge ${plate.badgeClass}`}>
                    {plate.hotkey}
                  </span>
                  <span className="fm-quad-caption">{plate.caption}</span>
                  <span className="fm-quad-launch">Open →</span>
                </div>
              </button>
            ))}
          </div>
        </div>
      </section>

      {/* SPREAD 4 — CONNECTIONS & TIME (2-UP DETAIL PLATES) */}
      <section className="fm-spread" id="connections-time" data-testid="spread-connections-time">
        <div className="site-container">
          <div className="fm-spread-head">
            <div>
              <div className="fm-spread-eyebrow">
                <span className="fm-spread-num">PLATE 03</span> · CONNECTIONS &amp; TIME
              </div>
              <h2 className="fm-spread-title">Jump across peers or rewind 14 days</h2>
            </div>
            <p className="fm-spread-sub">
              Calm at rest — golden arcs and telemetry engage on click.
            </p>
          </div>

          <div className="fm-pair-grid">
            <article className="fm-pair-card" data-testid="plate-golden-arcs">
              <div className="fm-pair-head">
                <span>GOLDEN PEER ARCS · MICROSCOPE</span>
                <span>Click any peak</span>
              </div>
              <div className="fm-pair-media">
                <img
                  src="./media/plate-golden-arcs.png"
                  alt="Selected acme-qa-gate casting golden parabolic connection arcs across peer peaks with Drill Breadcrumb and Live tab"
                  className="fm-pair-img"
                  loading="lazy"
                />
              </div>
              <div className="fm-pair-foot">
                <div>
                  <h3 className="fm-pair-title">Click a peak, trace its peers</h3>
                  <p className="fm-pair-caption">
                    Golden peer arcs, Drill Breadcrumb, and <code>Live / Code / Runs</code> hops.
                  </p>
                </div>
                <button
                  type="button"
                  className="site-btn site-btn-secondary site-btn-sm"
                  onClick={() => onNavigate('demo')}
                >
                  Inspect Peak →
                </button>
              </div>
            </article>

            <article className="fm-pair-card" data-testid="plate-fleet-river">
              <div className="fm-pair-head">
                <span>DOT-TOGGLE FLEET RIVER · D01..D14</span>
                <span>Click stack · Dbl-click solo</span>
              </div>
              <div className="fm-pair-media">
                <img
                  src="./media/plate-fleet-river.png"
                  alt="Multi-lens Fleet River overlaying Pulse, Crew, and Zones splines with Spotlight curve, D01..D14 axis, and 22px Source Health Strip"
                  className="fm-pair-img"
                  loading="lazy"
                />
              </div>
              <div className="fm-pair-foot">
                <div>
                  <h3 className="fm-pair-title">Stack four curves, rewind any day</h3>
                  <p className="fm-pair-caption">
                    <code>● Pulse · ● Crew · ● Zones · ● OTel</code> + dashed{' '}
                    <code>Spotlight</code> + Source Strip.
                  </p>
                </div>
                <button
                  type="button"
                  className="site-btn site-btn-secondary site-btn-sm"
                  onClick={() => onNavigate('demo', 'day=6')}
                >
                  Scrub Day 06 →
                </button>
              </div>
            </article>
          </div>
        </div>
      </section>

      {/* SLIM 1-STRIP QUICK LAUNCH FOOTER */}
      <section className="fm-spread" id="quickstart">
        <div className="site-container">
          <div className="fm-launch-strip" data-testid="fm-launch-strip">
            <div className="fm-launch-head">
              <div>
                <h2 className="fm-spread-title">Run locally in 30 seconds</h2>
                <p className="fm-spread-sub">
                  Python 3.10+ stdlib · Zero <code>pip</code> · Read-only · 16-repo{' '}
                  <strong>Acme Software Factory</strong> replay
                </p>
              </div>
            </div>

            <div className="fm-launch-cmds">
              {LAUNCH_CMDS.map((item) => (
                <div key={item.id} className="fm-launch-cmd">
                  <span className="fm-launch-cmd-num">{item.num}</span>
                  <code className="fm-launch-cmd-code">{item.cmd}</code>
                  <button
                    type="button"
                    className="fm-launch-copy-btn"
                    data-testid={item.testId}
                    onClick={() => void handleCopy(item.id, item.cmd, item.msg)}
                  >
                    {copiedId === item.id ? 'Copied' : 'Copy'}
                  </button>
                </div>
              ))}
            </div>

            <div className="fm-launch-actions">
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, alignItems: 'center' }}>
                <button
                  type="button"
                  className="site-btn site-btn-primary"
                  data-testid="landing-copy-agent-prompt"
                  onClick={() =>
                    void handleCopy(
                      'agent-prompt',
                      MODE_A_GRILL_PROMPT,
                      'Copied! Paste into Claude Code, Codex, Cursor, Hermes, or Antigravity.'
                    )
                  }
                >
                  {copiedId === 'agent-prompt'
                    ? 'Copied Agent Prompt!'
                    : 'Copy Agent Setup Prompt'}
                </button>
                <button
                  type="button"
                  className="site-btn site-btn-secondary"
                  onClick={() => onNavigate('builder')}
                >
                  Customize Loadout →
                </button>
              </div>

              {copyFeedback ? (
                <span
                  className="fm-launch-feedback"
                  role="status"
                  aria-live="polite"
                  data-testid="fm-launch-feedback"
                >
                  {copyFeedback}
                </span>
              ) : null}
            </div>
          </div>
        </div>
      </section>
    </main>
  );
}
