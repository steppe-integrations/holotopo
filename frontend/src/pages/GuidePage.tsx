import { ReactNode, useEffect, useState } from 'react';
import type { AppView } from '../App';
import { AGENT_TARGETS, AgentTarget, getAgentMeta } from '../data/modulesCatalog';
import { CopyBlock } from '../components/site/CopyBlock';

export interface GuidePageProps {
  runtimeMode: 'live' | 'static-demo';
  onNavigate: (view: AppView) => void;
}

const CHECKLIST_STORAGE_KEY = 'holotopo-guide-checklist-v1';

interface ChecklistItem {
  id: string;
  title: ReactNode;
  detail: ReactNode;
}

const CHECKLIST_ITEMS: ChecklistItem[] = [
  {
    id: 'clone',
    title: <>Clone HoloTopo and confirm Python 3.10+ &amp; <code>git</code></>,
    detail: <>Prebuilt <code>frontend/dist/</code> included — zero <code>pip</code>, zero Node.js.</>,
  },
  {
    id: 'setup',
    title: <>Run <code>python3 holotopo.py setup</code> for git-ignored config</>,
    detail: <>Writes <code>holotopo.local.json</code> without touching tracked files.</>,
  },
  {
    id: 'launch',
    title: (
      <>
        Start <code>python3 holotopo.py --manifest holotopo.local.json</code> (or bare{' '}
        <code>python3 holotopo.py</code>, which auto-loads <code>holotopo.local.json</code>) and
        confirm <code>/api/health</code> returns <code>200</code>
      </>
    ),
    detail: <>Open <code>http://127.0.0.1:8896/</code> and verify live WebGL2 rendering.</>,
  },
  {
    id: 'drapes',
    title: <>Verify hotkeys <kbd>1</kbd>–<kbd>4</kbd> (Drapes), <kbd>5</kbd> (Links), and <kbd>6</kbd> (Trace)</>,
    detail: <>Confirm Weariness, Build-Up + <code>Δ</code>, Zones / R&amp;D, Similarity, and Links switch cleanly.</>,
  },
  {
    id: 'safety',
    title: <>Confirm Observe posture, <code>3 AM</code> Lock (<code>HTTP 423</code>), and Quarantine</>,
    detail: <>External repos stay Tier-A Read-Only (<code>HTTP 403</code>) while <code>3 AM</code> locks all writes.</>,
  },
  {
    id: 'otel',
    title: <>(Optional) Send one smoke-test span to <code>POST /v1/traces</code></>,
    detail: <>Confirm the Fleet River <code>OTel</code> curve updates and <kbd>6</kbd> replays the hop.</>,
  },
  {
    id: 'obs-or-feed',
    title: <>(Optional) Wire <code>progressFeed.url</code> or <code>?obs=1</code> 16:9 overlay</>,
    detail: <>Connect a read-only crew JSON feed or copy an OBS Browser Source URL.</>,
  },
];

function buildAgentOnboardingPrompt(agent: AgentTarget): string {
  const meta = getAgentMeta(agent);
  return [
    `# HoloTopo Onboarding (${meta.label})`,
    '',
    'Inspect this HoloTopo checkout and wire it safely to my local repositories:',
    '1. Read `COLD-START.md` and `docs/CONTRACTS.md` first.',
    '2. Run `python3 holotopo.py setup --yes --workspace <PATH_TO_MY_REPOS> --out holotopo.local.json` (never edit tracked `holotopo.manifest.json`).',
    '3. Start `python3 holotopo.py --manifest ./holotopo.local.json` and check `GET http://127.0.0.1:8896/api/health`.',
    '4. Run `python3 -m unittest discover -s backend/tests -p "test_*.py" -v` and `python3 -m unittest discover -s cli -p "test_*.py" -v`.',
    '5. Confirm external repos enforce Tier-A Read-Only (HTTP 403) and `git status` stays clean.',
    `6. ${meta.workflowStyle}`,
  ].join('\n');
}

const OTLP_SMOKE_CMD = `curl -sS -X POST http://127.0.0.1:8896/v1/traces \\
  -H "Content-Type: application/json" \\
  -d '{"resourceSpans":[{"resource":{"attributes":[{"key":"service.name","value":{"stringValue":"acme-orchestrator"}}]},"scopeSpans":[{"spans":[{"traceId":"0123456789abcdef0123456789abcdef","spanId":"0123456789abcdef","name":"smoke.check","startTimeUnixNano":"1735540000000000000","endTimeUnixNano":"1735540000042000000","status":{"code":1}}]}]}]}'`;

const ROLLBACK_COMMANDS = `# 1. Stop HoloTopo (Ctrl+C)
# 2. Remove git-ignored config, sandbox state & quarantine clones (< 10 s):
rm -f holotopo.local.json
rm -rf sandbox/state sandbox/quarantine
# 3. Unset optional OpenTelemetry exporter env var:
unset OTEL_EXPORTER_OTLP_TRACES_ENDPOINT`;

export function GuidePage({ runtimeMode: _runtimeMode, onNavigate }: GuidePageProps) {
  const [checks, setChecks] = useState<Record<string, boolean>>(() => {
    try {
      const raw = window.localStorage.getItem(CHECKLIST_STORAGE_KEY);
      if (!raw) return {};
      const parsed = JSON.parse(raw);
      return parsed && typeof parsed === 'object' ? (parsed as Record<string, boolean>) : {};
    } catch {
      return {};
    }
  });
  const [selectedAgent, setSelectedAgent] = useState<AgentTarget>('claude-code');

  useEffect(() => {
    try {
      window.localStorage.setItem(CHECKLIST_STORAGE_KEY, JSON.stringify(checks));
    } catch {
      // Ignore restricted storage contexts
    }
  }, [checks]);

  const completedCount = CHECKLIST_ITEMS.filter((item) => Boolean(checks[item.id])).length;
  const pct = Math.round((completedCount / CHECKLIST_ITEMS.length) * 100);
  const agentMeta = getAgentMeta(selectedAgent);

  const toggleItem = (id: string) => {
    setChecks((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const resetChecklist = () => {
    setChecks({});
  };

  return (
    <main className="site-main">
      <section className="site-page-header">
        <div className="site-container site-guide-narrow">
          <span className="site-eyebrow">Illustrated Setup &amp; OBS Reference</span>
          <h1 id="guide-title">Cutover Checklist, Visual Reference &amp; Broadcast URLs</h1>
          <p className="site-lead">
            Local setup checklist, hotkeys, OTLP verification, 16:9 <code>?obs=1</code> URLs, and
            instant rollback. Checklist state persists automatically in <code>localStorage</code>.
          </p>

          <div className="site-safety-banner">
            Observe by default · Tier-A Read-Only · <code>GIT_OPTIONAL_LOCKS=0</code> ·{' '}
            <code>3 AM</code> Lock (<code>HTTP 423</code>) · &lt; 10 s rollback
          </div>

          <div className="site-guide-quick-links">
            <button
              type="button"
              onClick={() =>
                document.getElementById('guide-checklist')?.scrollIntoView({ behavior: 'smooth' })
              }
            >
              1. Checklist
            </button>
            <button
              type="button"
              onClick={() =>
                document.getElementById('guide-agents')?.scrollIntoView({ behavior: 'smooth' })
              }
            >
              2. Agent Prompts &amp; OTLP
            </button>
            <button
              type="button"
              onClick={() =>
                document.getElementById('guide-hotkeys')?.scrollIntoView({ behavior: 'smooth' })
              }
            >
              3. Hotkeys
            </button>
            <button
              type="button"
              onClick={() =>
                document.getElementById('guide-obs')?.scrollIntoView({ behavior: 'smooth' })
              }
            >
              4. ?obs=1 Overlays
            </button>
            <button
              type="button"
              onClick={() =>
                document.getElementById('guide-hosting')?.scrollIntoView({ behavior: 'smooth' })
              }
            >
              5. Self-Hosting
            </button>
            <button
              type="button"
              onClick={() =>
                document.getElementById('guide-rollback')?.scrollIntoView({ behavior: 'smooth' })
              }
            >
              6. Safety &amp; Rollback
            </button>
            <a
              href="./guide-offline.html"
              target="_blank"
              rel="noreferrer"
              data-testid="guide-offline-link"
            >
              Offline GUIDE.html ↗
            </a>
          </div>
        </div>
      </section>

      <div className="site-container site-guide-narrow site-guide-stack">
        {/* 3-UP ILLUSTRATED OBSIDIAN REFERENCE STRIP */}
        <div className="guide-plate-grid" data-testid="guide-visual-plates">
          <figure className="guide-plate-card" style={{ margin: 0 }}>
            <div className="guide-plate-media">
              <img
                src="./media/plate-fleet-river.png"
                alt="Dot-toggle Fleet River with multi-lens Pulse, Crew, Zones splines, D01..D14 X-axis, Spotlight curve, and 22px Source Health Strip"
                className="guide-plate-img"
                loading="lazy"
              />
            </div>
            <figcaption className="guide-plate-body">
              <span className="guide-plate-kicker">VERIFY · OTLP &amp; TIMELINE</span>
              <h3 id="guide-plate-fleet-river" className="guide-plate-title">Fleet River &amp; Source Strip</h3>
              <p className="guide-plate-caption">
                Confirm live spans update <code className="guide-inline-code">● OTel</code> and the{' '}
                <code className="guide-inline-code">22px</code> Source Health Strip.
              </p>
            </figcaption>
          </figure>

          <figure className="guide-plate-card" style={{ margin: 0 }}>
            <div className="guide-plate-media">
              <img
                src="./media/feat-06-broadcast-obs.png"
                alt="Chrome-free 16:9 ?obs=1 full-bleed obsidian topography view for OBS Browser Sources"
                className="guide-plate-img"
                loading="lazy"
              />
            </div>
            <figcaption className="guide-plate-body">
              <span className="guide-plate-kicker">CAPTURE · 16:9 BROADCAST</span>
              <h3 id="guide-plate-obs-overlay" className="guide-plate-title">Pure ?obs=1 Overlay</h3>
              <p className="guide-plate-caption">
                Append <code className="guide-inline-code">?obs=1</code> to strip all chrome for
                OBS Browser Sources.
              </p>
            </figcaption>
          </figure>

          <figure className="guide-plate-card" style={{ margin: 0 }}>
            <div className="guide-plate-media">
              <img
                src="./media/feat-04-safety-quarantine.png"
                alt="3 AM Lock active alongside Code tab Tier-B isolated Quarantine workbench and append-only verdicts"
                className="guide-plate-img"
                loading="lazy"
              />
            </div>
            <figcaption className="guide-plate-body">
              <span className="guide-plate-kicker">SAFETY · HTTP 423 &amp; TIER-B</span>
              <h3 id="guide-plate-safety-quarantine" className="guide-plate-title">3 AM Lock &amp; Quarantine</h3>
              <p className="guide-plate-caption">
                Lock all writes (<code className="guide-inline-code">HTTP 423</code>) or export
                clean diffs from isolated clones.
              </p>
            </figcaption>
          </figure>
        </div>

        {/* 1. INTERACTIVE CHECKLIST */}
        <section className="guide-checklist-card" id="guide-checklist" data-testid="guide-checklist">
          <div className="site-card-head-row">
            <div>
              <h2 id="guide-checklist-heading">1. Cutover Checklist</h2>
              <p className="site-muted-prose">
                Saved locally under <code>{CHECKLIST_STORAGE_KEY}</code>.
              </p>
            </div>
            <div className="site-checklist-meta">
              <span data-testid="guide-checklist-progress">
                {completedCount} / {CHECKLIST_ITEMS.length} completed
              </span>
              <button
                type="button"
                className="site-btn site-btn-ghost site-btn-sm"
                onClick={resetChecklist}
                data-testid="guide-checklist-reset"
              >
                Reset
              </button>
            </div>
          </div>

          <div className="site-progress-track" aria-hidden="true">
            <div className="site-progress-fill" style={{ width: `${pct}%` }} />
          </div>

          <ul className="site-checklist-list">
            {CHECKLIST_ITEMS.map((item) => {
              const checked = Boolean(checks[item.id]);
              return (
                <li
                  key={item.id}
                  className={`site-check-row ${checked ? 'is-done' : ''}`}
                >
                  <label>
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => toggleItem(item.id)}
                      data-testid={`guide-check-${item.id}`}
                    />
                    <span>
                      <strong>{item.title}</strong>
                      <small>{item.detail}</small>
                    </span>
                  </label>
                </li>
              );
            })}
          </ul>
        </section>

        {/* 2. MULTI-AGENT ONBOARDING PROMPTS & OTLP VERIFICATION */}
        <section className="site-card" id="guide-agents" data-testid="guide-agents">
          <h2 id="guide-agents-heading">2. Agent Rollout Prompts &amp; Fleet River OTLP Check</h2>
          <p className="site-muted-prose">
            Pick your agent or open the{' '}
            <button
              type="button"
              className="site-inline-link"
              onClick={() => onNavigate('builder')}
            >
              Visual Loadout Builder
            </button>{' '}
            for module-scoped packs.
          </p>

          <div className="site-agent-pills" role="group" aria-label="Choose agent prompt">
            {AGENT_TARGETS.map((target) => (
              <button
                key={target.id}
                type="button"
                className={`site-chip-btn ${selectedAgent === target.id ? 'is-active' : ''}`}
                onClick={() => setSelectedAgent(target.id)}
                data-testid={`guide-agent-${target.id}`}
              >
                {target.label}
              </button>
            ))}
          </div>

          <CopyBlock
            variant="block"
            label={`Onboarding Prompt — ${agentMeta.label}`}
            text={buildAgentOnboardingPrompt(selectedAgent)}
            copyButtonLabel={`Copy for ${agentMeta.label}`}
            nextStepMessage={`Copied — replace <PATH_TO_MY_REPOS> and ${agentMeta.pasteHint}.`}
            testId="copy-guide-agent-prompt"
          />

          <div className="site-sub-block">
            <h3 id="guide-otlp-smoke-heading">OTLP/HTTP JSON Smoke Test</h3>
            <CopyBlock
              variant="block"
              label="curl OTLP/HTTP JSON smoke test (POST /v1/traces)"
              text={OTLP_SMOKE_CMD}
              copyButtonLabel="Copy curl"
              nextStepMessage="Copied — paste while holotopo.py is running, then press 6 in the cockpit."
              testId="copy-guide-otlp-curl"
            />
          </div>
        </section>

        {/* 3. HOTKEYS CHEAT SHEET */}
        <section className="site-card" id="guide-hotkeys">
          <h2 id="guide-hotkeys-heading">3. Fifteen-Second Hotkeys Cheat Sheet</h2>
          <p className="site-muted-prose">
            Strictly read-only; ignored whenever focus is inside an input or textarea.
          </p>

          <div className="site-table-wrap">
            <table className="site-table">
              <thead>
                <tr>
                  <th>Key / Control</th>
                  <th>Action in 3D Cockpit</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td>
                    <kbd>1</kbd> <kbd>2</kbd> <kbd>3</kbd> <kbd>4</kbd>
                  </td>
                  <td>
                    Switch drapes: <strong>1 Weariness</strong> · <strong>2 Build-Up</strong> ·{' '}
                    <strong>3 Zones / R&amp;D</strong> · <strong>4 Similarity</strong>
                  </td>
                </tr>
                <tr>
                  <td>
                    <kbd>5</kbd> · <kbd>6</kbd>
                  </td>
                  <td>
                    <kbd>5</kbd> toggles 3D similarity &amp; copy-fork arcs · <kbd>6</kbd> opens{' '}
                    <strong>Trace Theatre</strong> (right Trace Playlist + bottom Trace Deck;{' '}
                    <kbd>Space</kbd> / <kbd>←</kbd> <kbd>→</kbd> step <code>0.5×–4×</code>)
                  </td>
                </tr>
                <tr>
                  <td>
                    <strong>Click Peak / Radar</strong>
                  </td>
                  <td>
                    Casts golden connection arcs to peers and drills right rail{' '}
                    <code>Crew · Build-Up · Flow</code> ⇄ <code>Live · Code · Runs</code> with
                    clickable <code>→ peer-repo</code> hops and Drill Breadcrumb
                  </td>
                </tr>
                <tr>
                  <td>
                    <strong>ALL · ACTIVE · DRIFT / DIRTY · Δ</strong>
                  </td>
                  <td>
                    Flush top-left stage filters; <strong>Δ</strong> overlays dashed historical
                    elevation rings and <code>+Δ</code> / <code>-Δ</code> markers
                  </td>
                </tr>
                <tr>
                  <td>
                    <strong>Fleet River</strong>
                  </td>
                  <td>
                    Dot-toggle <code>● Pulse · ● Crew · ● Zones / R&amp;D · ● OTel</code> (click
                    overlays, double-click solos), integrated <code>D01..D14</code> ticks,{' '}
                    <code>▶ 14d</code> play, <code>Compact · Std · Tall · ½</code>
                  </td>
                </tr>
                <tr>
                  <td>
                    <kbd>F</kbd> / Dbl-click · Right-drag
                  </td>
                  <td>
                    <kbd>F</kbd> or double-click toggles peak Close-Up · left-drag orbits,
                    right-drag or <kbd>Shift</kbd>+drag pans
                  </td>
                </tr>
                <tr>
                  <td>
                    <kbd>0</kbd> / <kbd>Esc</kbd> · <strong>Utility Icon</strong>
                  </td>
                  <td>
                    <kbd>0</kbd> resets camera · <kbd>Esc</kbd> returns to Radar · far-right
                    utility menu holds Text Scale (<code>100% / 115% / 130%</code>), Share View,
                    and Quick Guide
                  </td>
                </tr>
                <tr>
                  <td>
                    <strong>3 AM</strong>
                  </td>
                  <td>
                    Dims glare and enforces <code>HTTP 423 Locked</code> on all writes while reads
                    and <code>POST /v1/traces</code> stay live
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </section>

        {/* 4. BROADCAST / OBS OVERLAY RECIPES */}
        <section className="site-card" id="guide-obs">
          <h2 id="guide-obs-heading">4. 16:9 Broadcast &amp; OBS Overlay URLs</h2>
          <p className="site-muted-prose">
            Append <code className="guide-inline-code">?obs=1</code> to strip all chrome into a pure
            16:9 obsidian canvas.
          </p>

          <div className="site-cmd-stack">
            <CopyBlock
              variant="cmd"
              label="Local Weariness Drape (1920×1080 or 1280×720)"
              text="http://127.0.0.1:8896/?obs=1&drape=1"
              copyButtonLabel="Copy URL"
              nextStepMessage="Copied — paste into an OBS Browser Source pointed at your local HoloTopo server."
              testId="copy-obs-local-drape"
            />
            <CopyBlock
              variant="cmd"
              label="Local Trace Theatre Replay (2x speed)"
              text="http://127.0.0.1:8896/?obs=1&trace=1&speed=2"
              copyButtonLabel="Copy URL"
              nextStepMessage="Copied — opens chrome-stripped Trace Theatre at 2x playback speed."
              testId="copy-obs-local-trace"
            />
            <CopyBlock
              variant="cmd"
              label="Public Static Demo Broadcast Overlay"
              text="https://steppe-integrations.github.io/holotopo/?obs=1&links=1&trace=1"
              copyButtonLabel="Copy URL"
              nextStepMessage="Copied — opens the hosted 14-day replay directly in 16:9 broadcast overlay mode."
              testId="copy-obs-public"
            />
          </div>
        </section>

        {/* 5. SELF-HOSTING OPTIONS */}
        <section className="site-card" id="guide-hosting">
          <h2 id="guide-hosting-heading">5. Self-Hosting Modes</h2>
          <div className="site-hosting-grid">
            <div>
              <h3 id="guide-hosting-local">Local Workstation</h3>
              <p>
                Bind strictly to <code>127.0.0.1:8896</code> via <code>python3 holotopo.py</code>.
                Zero network exposure, instant local Git scans.
              </p>
            </div>
            <div>
              <h3 id="guide-hosting-lan">Read-Only LAN View</h3>
              <p>
                Front with an authenticated TLS reverse proxy (Caddy/Nginx) and keep{' '}
                <code>3 AM</code> enabled (or allow only <code>GET</code> +{' '}
                <code>POST /v1/traces</code>).
              </p>
            </div>
            <div>
              <h3 id="guide-hosting-pages">GitHub Pages Static</h3>
              <p>
                Ship <code>frontend/dist/</code> via <code>.github/workflows/pages.yml</code>. The{' '}
                <code>holotopo-runtime=static</code> meta tag loads the 14-day replay with zero{' '}
                <code>/api/*</code> 404s.
              </p>
            </div>
          </div>
        </section>

        {/* 6. SAFETY & ROLLBACK */}
        <section className="site-card" id="guide-rollback">
          <h2 id="guide-rollback-heading">6. 3 AM Lock, Isolated Quarantine &amp; &lt; 10 s Rollback</h2>
          <p className="site-muted-prose">
            External workspaces mount read-only (<code className="guide-inline-code">GIT_OPTIONAL_LOCKS=0</code>,{' '}
            <code className="guide-inline-code">HTTP 403</code> on direct writes) and local config
            stays git-ignored in <code className="guide-inline-code">holotopo.local.json</code>.
          </p>

          <CopyBlock
            variant="block"
            label="Instant Rollback Commands"
            text={ROLLBACK_COMMANDS}
            copyButtonLabel="Copy Rollback"
            nextStepMessage="Copied — run in your HoloTopo checkout to clear local state cleanly."
            testId="copy-guide-rollback"
          />
        </section>
      </div>
    </main>
  );
}
