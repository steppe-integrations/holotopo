import { useState } from 'react';
import type { AppView } from '../types';
import { trackClarityEvent } from '../utils/analytics';

export interface HandbookPageProps {
  runtimeMode: 'live' | 'static-demo';
  onNavigate: (view: AppView, query?: string) => void;
}

type HandbookTab = 'grill' | 'architecture' | 'hotkeys' | 'safety';
type GrillMode = 'recon' | 'coach';

const LLMS_TXT_URL = 'https://steppe-integrations.github.io/holotopo/llms.txt';
const AGENT_GRILL_URL = 'https://steppe-integrations.github.io/holotopo/agent-grill.md';

export const MODE_A_GRILL_PROMPT = `Read ${AGENT_GRILL_URL} and run Mode A (Recon + Auto-Tap):
1. Silently inspect my local workspace read-only first (GIT_OPTIONAL_LOCKS=0): Python/Git versions, repo count, existing OpenTelemetry SDKs, governance markers, and port 8896.
2. Grill me with ONLY the 3-5 unresolved intent questions (with a Recommended default for each) — never ask what you could inspect.
3. Once I confirm, clone steppe-integrations/holotopo, write only git-ignored holotopo.local.json via \`python3 holotopo.py builder\`, start \`python3 holotopo.py --manifest holotopo.local.json\`, verify GET /api/health + /api/state (read-only), and hand back a 1-screen Form/Setup/Substance table.`;

export const MODE_B_COACH_PROMPT = `Read ${AGENT_GRILL_URL} and run Mode B (Prompt Coach):
Interview me one branching question at a time (5 questions max, with a Recommended default for each) about my repo count, top blind spot, safety tier, OTel/Ontology interest, and target coding tool.
Then output: (1) the exact \`python3 holotopo.py builder ...\` CLI command, (2) a tailored git-ignored \`holotopo.local.json\`, and (3) one concise, copy-pasteable prompt I can hand to my coding agent.`;

const COLD_START_CMD = `git clone https://github.com/steppe-integrations/holotopo.git && cd holotopo
python3 holotopo.py setup                      # writes git-ignored holotopo.local.json
python3 holotopo.py --manifest holotopo.local.json`;

const ROLLBACK_CMD = `# 1. Disable optional OTLP export immediately (< 5 s)
unset OTEL_EXPORTER_OTLP_ENDPOINT

# 2. Remove local config & ephemeral sandbox/quarantine state (< 10 s)
rm -f holotopo.local.json
rm -rf sandbox/

# 3. Your external repositories were never mutated (Tier-A Read-Only Observe)`;

const ARCH_MERMAID = `flowchart LR
  Agent["External AI Agent / Operator"] -->|"Read llms.txt + agent-grill.md"| SelfTap["Recon + 3-5 Intent Questions"]
  SelfTap -->|"Writes git-ignored config"| LocalCfg["holotopo.local.json"]
  Repos["Local Git Estate (GIT_OPTIONAL_LOCKS=0)"] -->|"Read-only scan"| Collector["Python 3 Stdlib Collector"]
  Apps["Instrumented Apps / Agents"] -.->|"Async OTLP/HTTP JSON POST /v1/traces"| OtelRx["Native OTLP Receiver"]
  Collector --> State["GET /api/state (Zero-Pip HTTP)"]
  OtelRx --> Wal["SQLite WAL Ring Buffer"]
  Wal --> State
  State --> Cockpit["WebGL2 3D Topography + Trace Theatre"]
  Operator["Mutation / Quarantine Action"] ==>|"Fail-closed HTTP 423 (3 AM) / 403 (Tier-A)"| Audit[["Fail-Closed Audit Lane (write_intents)"]]
  Audit ==>|"Tier-B --no-hardlinks clone"| Quar["sandbox/quarantine/<repo> -> Tier-C git diff"]`;

function MonochromeCopyBox({
  label,
  badge,
  text,
  copyLabel = 'Copy',
  nextStep,
  testId,
}: {
  label: string;
  badge?: string;
  text: string;
  copyLabel?: string;
  nextStep: string;
  testId?: string;
}) {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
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
    setCopied(true);
    if (testId) trackClarityEvent(`copy:${testId}`);
    window.setTimeout(() => setCopied(false), 4500);
  };

  return (
    <div className="tb-copy-box" data-testid={testId}>
      <div className="tb-copy-head">
        <span>
          <span className="tb-mono">{label}</span>
          {badge ? (
            <>
              {' '}
              <span className="tb-tag tb-tag-dashed">{badge}</span>
            </>
          ) : null}
        </span>
        <button
          type="button"
          className="tb-btn tb-no-print"
          onClick={handleCopy}
          data-testid={testId ? `${testId}-btn` : undefined}
        >
          {copied ? 'Copied' : copyLabel}
        </button>
      </div>
      <pre className="tb-copy-pre">{text}</pre>
      {copied ? (
        <div className="tb-copy-feedback" role="status" aria-live="polite">
          {nextStep}
        </div>
      ) : null}
    </div>
  );
}

export function HandbookPage({ runtimeMode, onNavigate }: HandbookPageProps) {
  const [tab, setTab] = useState<HandbookTab>('grill');
  const [grillMode, setGrillMode] = useState<GrillMode>('recon');
  const [copiedUrl, setCopiedUrl] = useState<string | null>(null);

  const copyQuickUrl = async (url: string, label: string) => {
    try {
      await navigator.clipboard.writeText(url);
    } catch {
      // Fallback ignored if clipboard blocked
    }
    setCopiedUrl(label);
    window.setTimeout(() => setCopiedUrl(null), 3500);
  };

  return (
    <main className="tb-page" data-testid="handbook-page">
      <div className="tb-shell">
        <header className="tb-header">
          <div className="tb-header-left">
            <div className="tb-back-row">
              <button
                type="button"
                className="tb-link-btn"
                onClick={() => onNavigate('landing')}
              >
                ← Back to Overview
              </button>
              <button
                type="button"
                className="tb-link-btn"
                onClick={() => onNavigate('otel')}
              >
                /otel Walkthrough →
              </button>
              <button
                type="button"
                className="tb-link-btn"
                onClick={() => onNavigate('ontology')}
              >
                /ontology Show &amp; Tell →
              </button>
              <span className="tb-mono tb-muted">
                /handbook · print-grade human + machine-readable textbook
              </span>
            </div>

            <div className="tb-title-row">
              <h1>HoloTopo Technical Textbook &amp; Agent Self-Grill</h1>
              <span className="tb-tag">ZERO-PIP PYTHON 3 + WEBGL2</span>
              <span className="tb-tag tb-tag-dashed">B&amp;W · ZERO CHROMA</span>
            </div>
          </div>

          <div className="tb-controls tb-no-print">
            <a
              href="./llms.txt"
              target="_blank"
              rel="noreferrer"
              className="tb-btn tb-mono"
              data-testid="handbook-raw-llms"
            >
              Raw llms.txt
            </a>
            <a
              href="./handbook.md"
              target="_blank"
              rel="noreferrer"
              className="tb-btn tb-mono"
            >
              Raw handbook.md
            </a>
            <button
              type="button"
              className="tb-btn tb-btn-solid"
              onClick={() => onNavigate('demo')}
            >
              {runtimeMode === 'live' ? 'Open 3D Cockpit →' : 'Open 3D Demo →'}
            </button>
            <button type="button" className="tb-btn" onClick={() => window.print()}>
              Print / PDF
            </button>
          </div>
        </header>

        <div className="tb-anchor-bar">
          <p className="tb-anchor-text">
            <strong>SELF-SERVICE GOAL:</strong> Glance in 30 seconds, dive as deep as you need,
            or point any external AI agent at <code>/llms.txt</code> and{' '}
            <code>/agent-grill.md</code> so it inspects your workspace, asks only 3–5 unresolved
            questions, and wires HoloTopo safely in Tier-A Read-Only Observe mode.
          </p>
          <span className="tb-tag tb-tag-dashed">HUMAN + MACHINE READABLE</span>
        </div>

        <div className="tb-workspace">
          <div className="tb-tablist tb-no-print" role="tablist" aria-label="Textbook chapters">
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'grill'}
              data-testid="handbook-tab-grill"
              className={`tb-tab${tab === 'grill' ? ' tb-tab-active' : ''}`}
              onClick={() => setTab('grill')}
            >
              1. Agent Self-Grill (Mode A &amp; B)
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'architecture'}
              data-testid="handbook-tab-architecture"
              className={`tb-tab${tab === 'architecture' ? ' tb-tab-active' : ''}`}
              onClick={() => setTab('architecture')}
            >
              2. Cold Start &amp; Architecture
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'hotkeys'}
              data-testid="handbook-tab-hotkeys"
              className={`tb-tab${tab === 'hotkeys' ? ' tb-tab-active' : ''}`}
              onClick={() => setTab('hotkeys')}
            >
              3. Hotkeys &amp; ?obs=1 Broadcast
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'safety'}
              data-testid="handbook-tab-safety"
              className={`tb-tab${tab === 'safety' ? ' tb-tab-active' : ''}`}
              onClick={() => setTab('safety')}
            >
              4. Safety &amp; &lt; 30 s Rollback
            </button>
          </div>

          <div className="tb-tabpanel" role="tabpanel">
            {tab === 'grill' ? (
              <div className="tb-stack">
                <section className="tb-section">
                  <div className="tb-section-head">
                    <div>
                      <h2 className="tb-section-title">
                        1. Point Any AI Agent at One URL (Zero JS Needed)
                      </h2>
                      <span className="tb-section-sub">
                        External agents can fetch plain-text endpoints directly via curl or WebFetch
                      </span>
                    </div>
                    <div className="tb-segmented tb-no-print" role="group" aria-label="Agent grill mode">
                      <button
                        type="button"
                        data-testid="grill-mode-recon"
                        className={`tb-seg-btn${grillMode === 'recon' ? ' tb-seg-btn-active' : ''}`}
                        onClick={() => setGrillMode('recon')}
                      >
                        Mode A · Recon + Auto-Tap (Coding Agent)
                      </button>
                      <button
                        type="button"
                        data-testid="grill-mode-coach"
                        className={`tb-seg-btn${grillMode === 'coach' ? ' tb-seg-btn-active' : ''}`}
                        onClick={() => setGrillMode('coach')}
                      >
                        Mode B · Prompt Coach (Chat Model)
                      </button>
                    </div>
                  </div>

                  <div className="tb-section-body tb-stack">
                    <div className="tb-two-col" style={{ padding: 0 }}>
                      <div className="tb-url-row">
                        <div>
                          <div className="tb-fact-label tb-mono">AGENT ENTRY INDEX</div>
                          <a
                            href="./llms.txt"
                            target="_blank"
                            rel="noreferrer"
                            className="tb-link-anchor tb-mono"
                          >
                            {LLMS_TXT_URL}
                          </a>
                        </div>
                        <button
                          type="button"
                          className="tb-btn tb-no-print"
                          onClick={() => copyQuickUrl(LLMS_TXT_URL, 'llms.txt URL')}
                        >
                          {copiedUrl === 'llms.txt URL' ? 'Copied' : 'Copy URL'}
                        </button>
                      </div>

                      <div className="tb-url-row">
                        <div>
                          <div className="tb-fact-label tb-mono">SELF-GRILL PROTOCOL</div>
                          <a
                            href="./agent-grill.md"
                            target="_blank"
                            rel="noreferrer"
                            className="tb-link-anchor tb-mono"
                          >
                            {AGENT_GRILL_URL}
                          </a>
                        </div>
                        <button
                          type="button"
                          className="tb-btn tb-no-print"
                          onClick={() => copyQuickUrl(AGENT_GRILL_URL, 'agent-grill.md URL')}
                        >
                          {copiedUrl === 'agent-grill.md URL' ? 'Copied' : 'Copy URL'}
                        </button>
                      </div>
                    </div>

                    {grillMode === 'recon' ? (
                      <MonochromeCopyBox
                        label="MODE A · RECON + AUTO-TAP TRIGGER"
                        badge="CLAUDE CODE / CODEX / CURSOR / HERMES / ANTIGRAVITY"
                        text={MODE_A_GRILL_PROMPT}
                        copyLabel="Copy Mode A Prompt"
                        nextStep="Copied — paste into your coding agent inside your repos workspace. It inspects read-only first, then asks 3-5 focused questions."
                        testId="handbook-copy-mode-a"
                      />
                    ) : (
                      <MonochromeCopyBox
                        label="MODE B · PROMPT COACH TRIGGER"
                        badge="CLAUDE.AI / CHATGPT / GEMINI WEB"
                        text={MODE_B_COACH_PROMPT}
                        copyLabel="Copy Mode B Prompt"
                        nextStep="Copied — paste into any chat model. It will interview you 1 question at a time and produce a tailored manifest + coding prompt."
                        testId="handbook-copy-mode-b"
                      />
                    )}
                  </div>
                </section>

                <section className="tb-section">
                  <div className="tb-section-head">
                    <h2 className="tb-section-title">
                      How the Agent Self-Grill Eliminates Generic Boilerplate
                    </h2>
                    <span className="tb-section-sub">
                      Inspect everything discoverable silently; grill the human only on intent
                    </span>
                  </div>
                  <div className="tb-table-wrap">
                    <table className="tb-table">
                      <thead>
                        <tr>
                          <th>Phase</th>
                          <th>Mode A (Coding Agent)</th>
                          <th>Mode B (Chat Model)</th>
                          <th>Guarantee</th>
                        </tr>
                      </thead>
                      <tbody>
                        <tr>
                          <td className="tb-mono"><strong>1. Recon</strong></td>
                          <td>Checks Python 3.10+, Git, repo count, OTel SDKs, governance markers (<code>DECISIONS.md</code>, <code>SPEC.md</code>), and port <code>8896</code> silently (<code>GIT_OPTIONAL_LOCKS=0</code>).</td>
                          <td>Asks Q1 (repo count &amp; top blind spot) in 1 crisp question with defaults.</td>
                          <td>Zero redundant questions; zero writes to user repos.</td>
                        </tr>
                        <tr>
                          <td className="tb-mono"><strong>2. Self-Grill</strong></td>
                          <td>Asks ONLY 3–5 unresolved choices: workspace tier, OTLP timing (<code>/otel</code>), Ontology rules (<code>/ontology</code>), optional modules, and done bar.</td>
                          <td>Walks Q2–Q5 one question at a time (safety tier, OTel/Ontology scope, extras, target tool).</td>
                          <td>Human keeps full agency over scope and safety posture.</td>
                        </tr>
                        <tr>
                          <td className="tb-mono"><strong>3. Self-Tap</strong></td>
                          <td>Runs <code>python3 holotopo.py builder</code> &rarr; writes git-ignored <code>holotopo.local.json</code>, launches local server, verifies <code>/api/health</code> + <code>/api/state</code>.</td>
                          <td>Outputs exact <code>holotopo.py builder</code> command, tailored <code>holotopo.local.json</code>, and 1 full-send coding prompt.</td>
                          <td>Form / Setup / Substance verification table + <code>&lt; 30 s</code> rollback.</td>
                        </tr>
                      </tbody>
                    </table>
                  </div>
                </section>
              </div>
            ) : null}

            {tab === 'architecture' ? (
              <div className="tb-stack">
                <section className="tb-section">
                  <div className="tb-section-head">
                    <h2 className="tb-section-title">1. Three-Step Cold Start (Zero Pip, Zero Node.js)</h2>
                    <span className="tb-section-sub">
                      Prebuilt frontend/dist/ is checked in — Python 3.10+ stdlib serves everything
                    </span>
                  </div>
                  <div className="tb-section-body">
                    <MonochromeCopyBox
                      label="LOCAL LAUNCH SEQUENCE"
                      badge="< 60 SECONDS"
                      text={COLD_START_CMD}
                      copyLabel="Copy Commands"
                      nextStep="Copied — paste into your terminal, then open http://127.0.0.1:8896/."
                      testId="handbook-copy-coldstart"
                    />
                  </div>
                </section>

                <section className="tb-section">
                  <div className="tb-section-head">
                    <h2 className="tb-section-title">2. Conceptual Architecture — Dual-Lane Read-Only Topography</h2>
                    <span className="tb-section-sub">
                      Symbiotic industry standards: OpenTelemetry (/otel) + Applied Ontology (/ontology)
                    </span>
                  </div>
                  <div className="tb-svg-stage">
                    <svg
                      viewBox="0 0 980 265"
                      className="tb-svg"
                      role="img"
                      aria-label="Monochrome conceptual architecture diagram of HoloTopo"
                    >
                      <defs>
                        <marker id="tb-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto">
                          <path d="M 0 1 L 10 5 L 0 9 z" fill="currentColor" />
                        </marker>
                      </defs>
                      {/* Boxes */}
                      <g fill="var(--tb-paper)" stroke="var(--tb-ink)" strokeWidth="1.5">
                        <rect x="20" y="25" width="195" height="72" rx="6" />
                        <rect x="20" y="150" width="195" height="72" rx="6" strokeDasharray="5 3" />
                        <rect x="285" y="25" width="205" height="72" rx="6" />
                        <rect x="285" y="150" width="205" height="72" rx="6" />
                        <rect x="560" y="25" width="190" height="72" rx="6" />
                        {/* Double frame = fail-closed audit lane */}
                        <rect x="560" y="150" width="190" height="72" rx="6" />
                        <rect x="565" y="155" width="180" height="62" rx="4" strokeWidth="1" />
                        <rect x="805" y="25" width="155" height="197" rx="6" />
                      </g>

                      {/* Labels */}
                      <g fill="var(--tb-ink)" fontFamily="ui-sans-serif, system-ui, sans-serif" fontSize="11.5">
                        <text x="32" y="44" fontFamily="monospace" fontSize="10" fontWeight="700">[SOURCE · READ-ONLY]</text>
                        <text x="32" y="62" fontWeight="700">Local Git Estate</text>
                        <text x="32" y="79" fontSize="10.5" fill="var(--tb-muted)">GIT_OPTIONAL_LOCKS=0 · 0 writes</text>

                        <text x="32" y="169" fontFamily="monospace" fontSize="10" fontWeight="700">[EXTENSION · /OTEL]</text>
                        <text x="32" y="187" fontWeight="700">Apps / Agents / SDKs</text>
                        <text x="32" y="204" fontSize="10.5" fill="var(--tb-muted)">Standard OTLP/HTTP JSON spans</text>

                        <text x="297" y="44" fontFamily="monospace" fontSize="10" fontWeight="700">[COLLECTOR · STDLIB]</text>
                        <text x="297" y="62" fontWeight="700">Git + TF-IDF + Ontology</text>
                        <text x="297" y="79" fontSize="10.5" fill="var(--tb-muted)">Guardrails, similarity, /ontology rules</text>

                        <text x="297" y="169" fontFamily="monospace" fontSize="10" fontWeight="700">[INGEST · PASSIVE]</text>
                        <text x="297" y="187" fontWeight="700">POST /v1/traces + WAL</text>
                        <text x="297" y="204" fontSize="10.5" fill="var(--tb-muted)">Allowed even under 3 AM HTTP 423</text>

                        <text x="572" y="44" fontFamily="monospace" fontSize="10" fontWeight="700">[PROJECTION · READ]</text>
                        <text x="572" y="62" fontWeight="700">GET /api/state + SPA</text>
                        <text x="572" y="79" fontSize="10.5" fill="var(--tb-muted)">Single-process Python HTTP server</text>

                        <text x="576" y="171" fontFamily="monospace" fontSize="10" fontWeight="700">[FAIL-CLOSED AUDIT]</text>
                        <text x="576" y="189" fontWeight="700">Intents &amp; Quarantine</text>
                        <text x="576" y="206" fontSize="10.5" fill="var(--tb-muted)">423 (3 AM) · 403 (Tier-A) · Tier-B/C</text>

                        <text x="817" y="48" fontFamily="monospace" fontSize="10" fontWeight="700">[SURFACE]</text>
                        <text x="817" y="68" fontWeight="700">WebGL2 3D Cockpit</text>
                        <text x="817" y="88" fontSize="10.5" fill="var(--tb-muted)">• 4 Drapes (1-4)</text>
                        <text x="817" y="106" fontSize="10.5" fill="var(--tb-muted)">• 5 Links (TF-IDF)</text>
                        <text x="817" y="124" fontSize="10.5" fill="var(--tb-muted)">• 6 Trace Theatre</text>
                        <text x="817" y="142" fontSize="10.5" fill="var(--tb-muted)">• 14-Day Replay</text>
                        <text x="817" y="160" fontSize="10.5" fill="var(--tb-muted)">• ?obs=1 16:9</text>
                        <text x="817" y="178" fontSize="10.5" fill="var(--tb-muted)">• 2.5D Fallback</text>
                        <text x="817" y="204" fontFamily="monospace" fontSize="10" fontWeight="700">127.0.0.1:8896</text>
                      </g>

                      {/* Arrows */}
                      <g stroke="var(--tb-ink)" strokeWidth="1.4" fill="none" markerEnd="url(#tb-arrow)">
                        <line x1="215" y1="61" x2="283" y2="61" />
                        <line x1="215" y1="186" x2="283" y2="186" strokeDasharray="5 3" />
                        <line x1="490" y1="61" x2="558" y2="61" />
                        <line x1="490" y1="186" x2="558" y2="100" strokeDasharray="5 3" />
                        <line x1="750" y1="61" x2="803" y2="61" />
                        <line x1="805" y1="186" x2="752" y2="186" />
                      </g>
                    </svg>
                  </div>
                  <div className="tb-legend">
                    <div className="tb-legend-items tb-mono">
                      <span>Solid arrow = synchronous / read-only or fail-closed</span>
                      <span>Dashed arrow = async best-effort OTLP telemetry</span>
                      <span>Double frame = fail-closed audit &amp; quarantine lane</span>
                    </div>
                  </div>
                  <details className="tb-disclosure">
                    <summary>View monochrome Mermaid source (Architecture)</summary>
                    <pre className="tb-copy-pre">{ARCH_MERMAID}</pre>
                  </details>
                </section>

                <section className="tb-section">
                  <div className="tb-section-head">
                    <h2 className="tb-section-title">3. Four Drapes + Two Symbiotic Industry Extensions</h2>
                    <span className="tb-section-sub">
                      Jump directly to a standard spec or live 3D lens
                    </span>
                  </div>
                  <div className="tb-table-wrap">
                    <table className="tb-table">
                      <thead>
                        <tr>
                          <th>Key</th>
                          <th>Lens</th>
                          <th>Signal Encoded</th>
                          <th>Standard Extension</th>
                          <th className="tb-no-print">Deep Link</th>
                        </tr>
                      </thead>
                      <tbody>
                        <tr>
                          <td className="tb-mono"><strong>1</strong></td>
                          <td>Weariness</td>
                          <td>Guardrail health, weariness &amp; drift; Sacred Red (`#e5484d`) strictly restrained to upper summit caps of real faults/breaches/errors</td>
                          <td>Core Git + OTel</td>
                          <td className="tb-no-print">
                            <button type="button" className="tb-link-btn" onClick={() => onNavigate('demo', 'drape=1')}>
                              Open Drape 1 →
                            </button>
                          </td>
                        </tr>
                        <tr>
                          <td className="tb-mono"><strong>2</strong></td>
                          <td>Build-Up</td>
                          <td>Worktrees, dirty/untracked files, stale branches, unpushed drift</td>
                          <td>Core Git</td>
                          <td className="tb-no-print">
                            <button type="button" className="tb-link-btn" onClick={() => onNavigate('demo', 'drape=2')}>
                              Open Drape 2 →
                            </button>
                          </td>
                        </tr>
                        <tr>
                          <td className="tb-mono"><strong>3</strong></td>
                          <td>Zones / R&amp;D</td>
                          <td>4-zone spectrum across `X = 0` meridian: `PRODUCT OFFERING · PRODUCTION LINE` (West) vs. `R&amp;D LAB · CREATIVE SPACE` (East)</td>
                          <td>
                            <button type="button" className="tb-link-btn" onClick={() => onNavigate('ontology')}>
                              /ontology (W3C PROV-O · DDD)
                            </button>
                          </td>
                          <td className="tb-no-print">
                            <button type="button" className="tb-link-btn" onClick={() => onNavigate('demo', 'drape=3&tab=ontology')}>
                              Open Drape 3 →
                            </button>
                          </td>
                        </tr>
                        <tr>
                          <td className="tb-mono"><strong>4 · 5</strong></td>
                          <td>Similarity &amp; Links</td>
                          <td>Pure-stdlib TF-IDF + Jaccard clusters, 3D lineage arcs &amp; golden `FORK 78%` copy-fork warnings (`&gt;= 0.72`)</td>
                          <td>Zero-Pip Stdlib</td>
                          <td className="tb-no-print">
                            <button type="button" className="tb-link-btn" onClick={() => onNavigate('demo', 'drape=4&links=1')}>
                              Open Links →
                            </button>
                          </td>
                        </tr>
                        <tr>
                          <td className="tb-mono"><strong>6</strong></td>
                          <td>Trace</td>
                          <td>Chronological OTLP spans, commits &amp; crew hops as 3D comet arcs</td>
                          <td>
                            <button type="button" className="tb-link-btn" onClick={() => onNavigate('otel')}>
                              /otel (OTLP/HTTP JSON)
                            </button>
                          </td>
                          <td className="tb-no-print">
                            <button type="button" className="tb-link-btn" onClick={() => onNavigate('demo', 'trace=1&speed=2')}>
                              Open Trace Theatre →
                            </button>
                          </td>
                        </tr>
                      </tbody>
                    </table>
                  </div>
                </section>
              </div>
            ) : null}

            {tab === 'hotkeys' ? (
              <div className="tb-stack">
                <section className="tb-section">
                  <div className="tb-section-head">
                    <h2 className="tb-section-title">15-Second Cockpit Hotkeys &amp; Broadcast URLs</h2>
                    <span className="tb-section-sub">
                      Identical controls in Live Local Mode and Static GitHub Pages Replay Mode
                    </span>
                  </div>
                  <div className="tb-table-wrap">
                    <table className="tb-table">
                      <thead>
                        <tr>
                          <th>Control / URL</th>
                          <th>Effect</th>
                        </tr>
                      </thead>
                      <tbody>
                        <tr><td className="tb-mono"><strong>1 · 2 · 3 · 4</strong></td><td>Switch 3D drapes: `1 Weariness`, `2 Build-Up`, `3 Zones / R&amp;D`, `4 Similarity`</td></tr>
                        <tr><td className="tb-mono"><strong>5</strong></td><td>Toggle 3D curved Lineage, TF-IDF Similarity &amp; Copy-Fork arcs</td></tr>
                        <tr><td className="tb-mono"><strong>6</strong></td><td>Enter or exit Trace Theatre (docked right Trace Playlist + bottom Origin → Destination Trace Deck; `Space`, `←`/`→`, `0.5×–4×`; 2-line hover reticles stay live mid-trace)</td></tr>
                        <tr><td className="tb-mono"><strong>Peak Click / Radar</strong></td><td>Clicking a peak casts golden connection arcs to peers and drills the right rail from `Flow &amp; Anomaly Radar` (`Crew · Build-Up · Flow`) into `Peak Microscope` (`Live · Code · Runs`) with drill breadcrumb &amp; white dashed River Spotlight; `← Radar` or `Esc` returns</td></tr>
                        <tr><td className="tb-mono"><strong>ALL · ACTIVE · DRIFT / DIRTY · Δ</strong></td><td>Flush top-left stage filter strip + `Δ` historical ghost delta summit rings (`+Δ` / `-Δ` vs baseline)</td></tr>
                        <tr><td className="tb-mono"><strong>Fleet River</strong></td><td>Always-open dot-toggle 4-lens river (`● Pulse · ● Crew · ● Zones / R&amp;D · ● OTel` — click to stack, double-click to solo), integrated `D01..D14` X-axis + `▶ 14d` play, hover cyan peak beacon, `Compact · Std · Tall · ½` detents &amp; bottom `22px` Source Health Strip</td></tr>
                        <tr><td className="tb-mono"><strong>F / Double-click · Right-drag</strong></td><td>Toggle architectural Close-Up framing on selected repository peak; left-drag orbits, right-drag or `Shift`+drag pans</td></tr>
                        <tr><td className="tb-mono"><strong>0 / Esc · Utility Icon</strong></td><td>Direct `0` button resets camera · `Esc` returns to Radar · `HOLOTOPO` returns to Overview · single far-right utility icon holds Text Scale (`100% / 115% / 130%`), Share View &amp; Quick Guide (`?`)</td></tr>
                        <tr><td className="tb-mono"><strong>3 AM</strong></td><td>Direct hairline TopBar lock — low-glare dimming + backend `HTTP 423 Locked` on every mutating endpoint</td></tr>
                        <tr><td className="tb-mono"><strong>?obs=1&amp;trace=1&amp;speed=2</strong></td><td>Chrome-stripped 16:9 broadcast overlay for OBS Browser Sources and release captures</td></tr>
                        <tr><td className="tb-mono"><strong>?simulateOffline=1</strong></td><td>Honest degraded mode verification (`OFFLINE` banner + `ctx ?`, zero fake `0`)</td></tr>
                      </tbody>
                    </table>
                  </div>
                </section>
              </div>
            ) : null}

            {tab === 'safety' ? (
              <div className="tb-stack">
                <section className="tb-section">
                  <div className="tb-section-head">
                    <h2 className="tb-section-title">Three-Tier Safety Boundary &amp; &lt; 30 s Instant Rollback</h2>
                    <span className="tb-section-sub">
                      Zero source bytes mutated on external workspaces
                    </span>
                  </div>
                  <div className="tb-three-col">
                    <article className="tb-card">
                      <div className="tb-card-head">
                        <h3 className="tb-card-title">Tier A · Read-Only Observe</h3>
                        <span className="tb-tag">HTTP 403 GUARD</span>
                      </div>
                      <p style={{ margin: 0 }}>
                        External workspaces run strictly read-only with <code>GIT_OPTIONAL_LOCKS=0</code>. Direct mutation endpoints return <code>HTTP 403</code>.
                      </p>
                    </article>

                    <article className="tb-card">
                      <div className="tb-card-head">
                        <h3 className="tb-card-title">Tier B · Isolated Quarantine</h3>
                        <span className="tb-tag">--NO-HARDLINKS</span>
                      </div>
                      <p style={{ margin: 0 }}>
                        Clone a target repo into path-jailed <code>sandbox/quarantine/&lt;repo&gt;</code> to rehearse branch pruning or hygiene cleanup in complete isolation.
                      </p>
                    </article>

                    <article className="tb-card">
                      <div className="tb-card-head">
                        <h3 className="tb-card-title">Tier C · Reviewable Patch</h3>
                        <span className="tb-tag tb-tag-solid">GIT DIFF EXPORT</span>
                      </div>
                      <p style={{ margin: 0 }}>
                        Export a unified <code>git diff</code> + <code>git apply --check</code> recipe (allowed read-only even during <code>3 AM</code> lock), then discard the clone cleanly.
                      </p>
                    </article>
                  </div>

                  <div className="tb-section-body">
                    <MonochromeCopyBox
                      label="INSTANT < 30 S ROLLBACK"
                      badge="ZERO REPO MUTATIONS"
                      text={ROLLBACK_CMD}
                      copyLabel="Copy Rollback"
                      nextStep="Copied — run in your HoloTopo checkout to remove all local state cleanly."
                      testId="handbook-copy-rollback"
                    />
                  </div>
                </section>
              </div>
            ) : null}
          </div>
        </div>
      </div>
    </main>
  );
}
