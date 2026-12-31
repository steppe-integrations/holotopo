import { useEffect, useState } from 'react';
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
  title: string;
  detail: string;
}

const CHECKLIST_ITEMS: ChecklistItem[] = [
  {
    id: 'clone',
    title: 'Clone HoloTopo and confirm Python 3.10+ & git',
    detail: 'Prebuilt frontend/dist/ is included; zero pip installs and zero Node.js required.',
  },
  {
    id: 'setup',
    title: 'Run `python3 holotopo.py setup` for git-ignored local config',
    detail: 'Creates holotopo.local.json pointing to your workspace without modifying tracked files.',
  },
  {
    id: 'launch',
    title: 'Start `python3 holotopo.py` and verify HTTP 200 on `/api/health`',
    detail: 'Open http://127.0.0.1:8896/ and confirm WebGL2 renders your repos cleanly.',
  },
  {
    id: 'drapes',
    title: 'Verify hotkeys 1–4 (Drapes), 5 (Links), and 6 (Trace)',
    detail: 'Confirm Weariness, Build-Up, Zones / R&D, Similarity, and Links switch cleanly.',
  },
  {
    id: 'safety',
    title: 'Verify Observe posture, 3 AM Lock (HTTP 423), and Tier-B Quarantine',
    detail: 'External workspaces stay read-only (HTTP 403) while 3 AM blocks all writes.',
  },
  {
    id: 'otel',
    title: '(Optional) Send a smoke-test OTLP/HTTP JSON trace to `POST /v1/traces`',
    detail: 'Verify the OTEL counter increments and Key 6 Trace Theatre animates the hop.',
  },
  {
    id: 'obs-or-feed',
    title: '(Optional) Configure `progressFeed.url` or `?obs=1` 16:9 overlay',
    detail: 'Connect a read-only JSON crew feed or paste an OBS Browser Source URL.',
  },
];

function buildAgentOnboardingPrompt(agent: AgentTarget): string {
  const meta = getAgentMeta(agent);
  return [
    `# HoloTopo Onboarding (${meta.label})`,
    '',
    'Please inspect this HoloTopo checkout and wire it safely to my local repositories:',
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

const ROLLBACK_COMMANDS = `# 1. Stop the running HoloTopo server (Ctrl+C in its terminal)

# 2. Remove local git-ignored config, sandbox state, and quarantine clones (< 10 s):
rm -f holotopo.local.json
rm -rf sandbox/state sandbox/quarantine

# 3. Unset optional OpenTelemetry exporter env var in your shell:
unset OTEL_EXPORTER_OTLP_TRACES_ENDPOINT

# 4. External repositories were never modified in Observe / Tier-A mode.
#    To remove HoloTopo completely, delete the cloned holotopo/ folder.`;

export function GuidePage({ runtimeMode, onNavigate }: GuidePageProps) {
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
          <span className="site-eyebrow">Interactive Cutover &amp; Onboarding Guide</span>
          <h1>From Clone to Live 3D Topography in Minutes</h1>
          <p className="site-lead">
            Plain-English checklist, keyboard reference, multi-agent copy-paste prompts, 16:9
            broadcast overlay recipes, self-hosting options, and instant rollback. Your progress
            saves automatically in <code>localStorage</code>.
          </p>

          <div className="site-safety-banner">
            Observe by default · Tier-A Read-Only external repos · <code>GIT_OPTIONAL_LOCKS=0</code>{' '}
            · Backend <code>3 AM</code> lock (<code>HTTP 423</code>) · &lt; 30 s rollback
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
              2. Multi-Agent Prompts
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
              4. ?obs=1 Broadcast URLs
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
              6. Rollback
            </button>
            {runtimeMode === 'live' ? (
              <a href="/guide-offline" target="_blank" rel="noreferrer">
                Open Standalone Offline GUIDE.html ↗
              </a>
            ) : (
              <a
                href="https://github.com/steppe-integrations/holotopo/blob/main/docs/GUIDE.html"
                target="_blank"
                rel="noreferrer"
              >
                Standalone Offline GUIDE.html ↗
              </a>
            )}
          </div>
        </div>
      </section>

      <div className="site-container site-guide-narrow site-guide-stack">
        {/* 1. INTERACTIVE CHECKLIST */}
        <section className="site-card" id="guide-checklist" data-testid="guide-checklist">
          <div className="site-card-head-row">
            <div>
              <h2>1. Onboarding Checklist</h2>
              <p className="site-muted-prose">
                Track each step locally in your browser (key:{' '}
                <code>{CHECKLIST_STORAGE_KEY}</code>).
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

        {/* 2. MULTI-AGENT ONBOARDING PROMPTS */}
        <section className="site-card" id="guide-agents" data-testid="guide-agents">
          <h2>2. Multi-Agent Onboarding Prompts</h2>
          <p className="site-muted-prose">
            Choose your coding agent to copy a ready-to-run onboarding prompt, or jump to the{' '}
            <button
              type="button"
              className="site-inline-link"
              onClick={() => onNavigate('builder')}
            >
              À La Carte Feature Builder
            </button>{' '}
            for a module-specific prompt pack.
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
            <h3>Optional OTLP/HTTP JSON Smoke Test</h3>
            <p className="site-muted-prose">
              Send one synthetic OpenTelemetry span to verify native <code>POST /v1/traces</code>{' '}
              ingestion without instrumenting an app first.
            </p>
            <CopyBlock
              variant="block"
              label="curl OTLP/HTTP JSON smoke test"
              text={OTLP_SMOKE_CMD}
              copyButtonLabel="Copy curl"
              nextStepMessage="Copied — paste into your terminal while holotopo.py is running, then press 6 in the cockpit."
              testId="copy-guide-otlp-curl"
            />
          </div>
        </section>

        {/* 3. HOTKEYS CHEAT SHEET */}
        <section className="site-card" id="guide-hotkeys">
          <h2>3. Fifteen-Second Hotkeys Cheat Sheet</h2>
          <p className="site-muted-prose">
            Every keyboard shortcut is strictly read-only and ignores keystrokes when focus is
            inside an input or textarea.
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
                    Switch terrain drapes: <strong>1 Weariness</strong> ·{' '}
                    <strong>2 Build-Up</strong> · <strong>3 Zones / R&amp;D</strong> ·{' '}
                    <strong>4 Similarity</strong>
                  </td>
                </tr>
                <tr>
                  <td>
                    <kbd>5</kbd>
                  </td>
                  <td>Toggle 3D curved structural similarity, lineage, and copy-fork arcs</td>
                </tr>
                <tr>
                  <td>
                    <kbd>6</kbd>
                  </td>
                  <td>
                    Enter or exit <strong>Trace Theatre</strong> (docked right Trace Playlist +
                    bottom Origin → Destination Trace Deck); hover any peak, stack, or crew pylon
                    mid-trace for live 2-line reticles
                  </td>
                </tr>
                <tr>
                  <td>
                    <strong>Click Peak / Radar</strong>
                  </td>
                  <td>
                    Clicking a peak casts luminous golden connection arcs to connected peers and
                    drills the right rail from <strong>Flow &amp; Anomaly Radar</strong> (
                    <code>Crew · Build-Up · Flow</code>) into <strong>Peak Microscope</strong> (
                    <code>Live · Code · Runs</code>) with a white dashed River Spotlight; follow{' '}
                    <code>→ peer-repo</code> pills or click <code>← Overview</code> in the drill
                    breadcrumb
                  </td>
                </tr>
                <tr>
                  <td>
                    <strong>ALL · ACTIVE · DRIFT / DIRTY · Δ</strong>
                  </td>
                  <td>
                    Flush top-left stage filter strip; toggle <strong>Δ</strong> to overlay dashed
                    historical ghost elevation rings and <code>+Δ</code> / <code>-Δ</code> markers
                    against baseline
                  </td>
                </tr>
                <tr>
                  <td>
                    <strong>Fleet River (4 Lenses)</strong>
                  </td>
                  <td>
                    Always-open dot-toggle river (<code>● Pulse · ● Crew · ● Zones / R&amp;D · ● OTel</code>{' '}
                    — click to overlay, double-click to solo) with integrated clickable{' '}
                    <code>D01..D14</code> X-axis, <code>▶ 14d</code> playback,{' '}
                    <code>Compact · Std · Tall · ½</code> detents, hover-to-peak 3D cyan beacon,
                    and bottom <code>22px</code> Source Health Strip
                  </td>
                </tr>
                <tr>
                  <td>
                    <kbd>Space</kbd> · <kbd>←</kbd> <kbd>→</kbd>
                  </td>
                  <td>Play/Pause Trace Theatre and step previous/next hop (speed <code>0.5×–4×</code>)</td>
                </tr>
                <tr>
                  <td>
                    <kbd>F</kbd> / Double-click · Right-drag
                  </td>
                  <td>
                    Toggle Close-Up camera on the selected repository peak (<kbd>F</kbd> or
                    double-click); left-drag orbits, right-drag or <kbd>Shift</kbd>+drag pans
                  </td>
                </tr>
                <tr>
                  <td>
                    <kbd>0</kbd> / <kbd>Esc</kbd> · <strong>Utility Icon</strong>
                  </td>
                  <td>
                    Direct <kbd>0</kbd> button resets camera · <kbd>Esc</kbd> returns to Radar ·
                    clicking <code>HOLOTOPO</code> returns to Overview · single far-right utility
                    icon holds Text Scale (<code>100% / 115% / 130%</code>), Share View URL, and
                    Quick Guide (<code>?</code>)
                  </td>
                </tr>
                <tr>
                  <td>
                    <strong>3 AM</strong>
                  </td>
                  <td>
                    Direct hairline TopBar lock — dims glare and enforces <code>HTTP 423 Locked</code>{' '}
                    on all mutating backend routes while keeping reads and OTLP ingest live
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </section>

        {/* 4. BROADCAST / OBS OVERLAY RECIPES */}
        <section className="site-card" id="guide-obs">
          <h2>4. 16:9 Broadcast &amp; OBS Overlay URL Recipes</h2>
          <p className="site-muted-prose">
            Add <code>?obs=1</code> to strip sidebars and toolbars into a crisp 16:9 capture view
            for OBS Browser Sources, release videos, or team TV screens. Works identically against
            your local server and the public GitHub Pages replay.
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
          <h2>5. Self-Hosting Modes</h2>
          <div className="site-hosting-grid">
            <div>
              <h3>Local Workstation (Recommended)</h3>
              <p>
                Bind strictly to <code>127.0.0.1:8896</code> via <code>python3 holotopo.py</code>.
                Zero authentication complexity, zero network exposure, instant reads against your
                local Git repos.
              </p>
            </div>
            <div>
              <h3>Read-Only LAN Team View</h3>
              <p>
                Put a TLS reverse proxy (Caddy/Nginx) with authentication in front of HoloTopo and
                keep <code>3 AM Lock</code> enabled (or proxy only <code>GET</code> +{' '}
                <code>POST /v1/traces</code>) so teammates browse safely without write access.
              </p>
            </div>
            <div>
              <h3>GitHub Pages Static Showcase</h3>
              <p>
                Push <code>frontend/dist/</code> via the included{' '}
                <code>.github/workflows/pages.yml</code>. Because <code>index.html</code> ships
                with <code>&lt;meta name=&quot;holotopo-runtime&quot; content=&quot;static&quot; /&gt;</code>,
                static hosts automatically serve the 14-day replay with zero <code>/api/*</code>{' '}
                404 errors.
              </p>
            </div>
          </div>
        </section>

        {/* 6. ROLLBACK */}
        <section className="site-card" id="guide-rollback">
          <h2>6. Instant &lt; 30 s Rollback &amp; Clean Removal</h2>
          <p className="site-muted-prose">
            Because HoloTopo uses <code>GIT_OPTIONAL_LOCKS=0</code>, keeps external workspaces in
            Tier-A Read-Only mode, and isolates local settings in git-ignored{' '}
            <code>holotopo.local.json</code>, backing out takes seconds and never touches your
            repositories.
          </p>

          <CopyBlock
            variant="block"
            label="Clean Rollback Commands"
            text={ROLLBACK_COMMANDS}
            copyButtonLabel="Copy Rollback"
            nextStepMessage="Copied — run any command above in your terminal to reset or remove local state."
            testId="copy-guide-rollback"
          />
        </section>
      </div>
    </main>
  );
}
