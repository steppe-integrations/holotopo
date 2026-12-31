import { useEffect, useState } from 'react';
import type { AppView } from '../types';

export interface OntologySpecPageProps {
  onNavigate: (view: AppView, query?: string) => void;
}

const ONTOLOGY_TABS = ['glossary', 'stepper', 'practice', 'templates'] as const;
type OntologyTab = (typeof ONTOLOGY_TABS)[number];

function readOntologyTabFromLocation(): OntologyTab {
  const hash = window.location.hash || '';
  const hashQuery = hash.includes('?') ? hash.slice(hash.indexOf('?') + 1) : '';
  const hashTab = new URLSearchParams(hashQuery).get('tab');
  if (hashTab && (ONTOLOGY_TABS as readonly string[]).includes(hashTab)) {
    return hashTab as OntologyTab;
  }
  const searchTab = new URLSearchParams(window.location.search).get('tab');
  if (searchTab && (ONTOLOGY_TABS as readonly string[]).includes(searchTab)) {
    return searchTab as OntologyTab;
  }
  return 'glossary';
}

function syncOntologyTabToUrl(nextTab: OntologyTab): void {
  const hash = window.location.hash || '#/ontology';
  const [rawPath, rawQuery = ''] = hash.split('?');
  const basePath = rawPath && rawPath.startsWith('#/') ? rawPath : '#/ontology';
  const params = new URLSearchParams(rawQuery);
  params.set('tab', nextTab);
  const nextHash = `${basePath}?${params.toString()}`;
  if (window.location.hash !== nextHash) {
    window.history.replaceState(
      null,
      '',
      `${window.location.pathname}${window.location.search}${nextHash}`
    );
  }
}

interface UnfoldStep {
  step: number;
  title: string;
  disjointRule: string;
  splitAction: string;
  bugEliminated: string;
  highlightedKeys: string[];
  collapsedJson: Record<string, unknown>;
  unfoldedJson: Record<string, unknown>;
}

const UNFOLD_STEPS: UnfoldStep[] = [
  {
    step: 0,
    title: 'Collapsed Status Blob (Day-1 Trap)',
    disjointRule: 'ANTI-PATTERN BASELINE',
    splitAction: 'Notice how one flat object mixes display brand, worker identity, lifecycle tier, lease lock, and review status.',
    bugEliminated: 'Baseline failure mode: a single green "ok" badge hides stale locks, fork lineage, and unreviewed writes.',
    highlightedKeys: ['name', 'status', 'actor'],
    collapsedJson: {
      name: 'Telemetry Stream v2 (Copied)',
      actor: 'Claude-Local-Reviewer',
      status: 'ok',
      errors: 0,
      locked: false,
    },
    unfoldedJson: {
      warning: 'Click Step 1 → Step 3 to unfold this blob cleanly across orthogonal axes.',
      targetEstate: 'Acme Software Factory (16-repo public fixture)',
      axes: ['Identity vs. Brand', 'Independent State Machines', 'Disjoint Evidence Lanes'],
    },
  },
  {
    step: 1,
    title: 'Disjoint Brand vs. Canonical Slug',
    disjointRule: 'BRAND ≠ SLUG',
    splitAction: 'Split mutable display label from immutable canonical_slug and explicit lineage_parent.',
    bugEliminated: 'Renaming a product or copy-forking a repo no longer shatters tooling links, TF-IDF lineage arcs, or audit lookups.',
    highlightedKeys: ['canonical_slug', 'display_name', 'lineage_parent'],
    collapsedJson: {
      name: 'Telemetry Stream v2 (Copied)',
      repo: 'rnd-telemetry-v2-copy',
      status: 'deprecated-ish',
    },
    unfoldedJson: {
      canonical_slug: 'rnd-telemetry-v2',
      display_name: 'Telemetry Stream v2',
      lineage_parent: 'acme-telemetry-bus',
      tier: 'Superseded',
    },
  },
  {
    step: 2,
    title: 'Independent State Machines',
    disjointRule: 'TIER ≠ FAULT ≠ POSTURE',
    splitAction: 'Keep repo lifecycle tier, lease fault state, and 3 AM operator posture as strictly independent fields.',
    bugEliminated: 'A temporary stale lease no longer demotes a T2 repo or lets a stale lock be seized without worker_stopped=true.',
    highlightedKeys: ['tier', 'fault_state', 'worker_stopped', 'operator_posture'],
    collapsedJson: {
      repo: 'acme-telemetry-bus',
      status: 'red',
      force_unlock: true,
    },
    unfoldedJson: {
      canonical_slug: 'acme-telemetry-bus',
      tier: 'T2',
      fault_state: { kind: 'stale_lease', status: 'resolved', worker_stopped: true },
      operator_posture: '3am (HTTP 423 mutation lock)',
    },
  },
  {
    step: 3,
    title: 'Disjoint Lanes & Immutable Supersession',
    disjointRule: 'AUDIT ≠ TRACE · APPEND-ONLY',
    splitAction: 'Separate fail-closed write_intents and append-only verdicts (supersedes_id) from best-effort OTLP traces.',
    bugEliminated: 'Outages never masquerade as 0% drift (Unknown != 0) and revising a verdict never erases historical rationale.',
    highlightedKeys: ['evidence_lane', 'supersedes_id', 'telemetry_state'],
    collapsedJson: {
      verdict: 'keep (edited in place)',
      otel_errors: 0,
      collector: 'ONLINE',
    },
    unfoldedJson: {
      evidence_lane: 'fail_closed_audit_wal',
      verdict: { id: 12, action: 'archive', supersedes_id: 7, rationale: 'Merged into acme-telemetry-bus' },
      telemetry_state: { status: 'OFFLINE', otel_errors: null, display: 'ctx ?' },
    },
  },
];

const CUSTOM_RULE_SNIPPET = `{
  "id": "idempotency_key_guard",
  "intuitivePractice": "Idempotency-Key header required on mutating HTTP routes",
  "ontologyAxis": "Fail-Closed Audit vs. Best-Effort Trace",
  "formalTerm": "At-Most-Once Command Execution",
  "nextAction": "Persist command keys before side effects and return cached receipts on retry.",
  "fileGlobs": ["**/*.py", "**/*.ts", "**/*.go"],
  "patterns": ["Idempotency-Key", "idempotency_key"]
}`;

const CERTIFIED_MARKER_SNIPPET = `{
  "canonical_slug": "acme-qa-gate",
  "tier": "T3",
  "lineage_parent": null,
  "owners": ["production-line"]
}`;

function highlightJsonLines(
  payload: Record<string, unknown>,
  keys: string[]
): Array<{ text: string; highlighted: boolean }> {
  const lines = JSON.stringify(payload, null, 2).split('\n');
  return lines.map((line) => ({
    text: line,
    highlighted: keys.some((k) => line.includes(`"${k}"`)),
  }));
}

export function OntologySpecPage({ onNavigate }: OntologySpecPageProps) {
  const [tab, setTab] = useState<OntologyTab>(() => readOntologyTabFromLocation());
  const [stepIdx, setStepIdx] = useState<number>(1);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [printingAll, setPrintingAll] = useState(
    () => typeof window !== 'undefined' && Boolean(window.matchMedia?.('print')?.matches)
  );

  const currentStep = UNFOLD_STEPS[stepIdx];
  const collapsedLines = highlightJsonLines(currentStep.collapsedJson, currentStep.highlightedKeys);
  const unfoldedLines = highlightJsonLines(currentStep.unfoldedJson, currentStep.highlightedKeys);

  useEffect(() => {
    const syncFromHash = () => setTab(readOntologyTabFromLocation());
    const handleBeforePrint = () => setPrintingAll(true);
    const handleAfterPrint = () => setPrintingAll(false);
    const printMql = window.matchMedia?.('print');
    const handlePrintMedia = (e: MediaQueryListEvent) => setPrintingAll(e.matches);
    window.addEventListener('hashchange', syncFromHash);
    window.addEventListener('popstate', syncFromHash);
    window.addEventListener('beforeprint', handleBeforePrint);
    window.addEventListener('afterprint', handleAfterPrint);
    printMql?.addEventListener?.('change', handlePrintMedia);
    return () => {
      window.removeEventListener('hashchange', syncFromHash);
      window.removeEventListener('popstate', syncFromHash);
      window.removeEventListener('beforeprint', handleBeforePrint);
      window.removeEventListener('afterprint', handleAfterPrint);
      printMql?.removeEventListener?.('change', handlePrintMedia);
    };
  }, []);

  const selectTab = (nextTab: OntologyTab) => {
    setTab(nextTab);
    syncOntologyTabToUrl(nextTab);
  };

  const handlePrintAll = () => {
    setPrintingAll(true);
    window.requestAnimationFrame(() => {
      window.requestAnimationFrame(() => {
        window.print();
        window.setTimeout(() => setPrintingAll(false), 1200);
      });
    });
  };

  const copyText = async (key: string, text: string) => {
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
    setCopiedKey(key);
    window.setTimeout(() => setCopiedKey(null), 4000);
  };

  return (
    <main className={`tb-page${printingAll ? ' tb-print-all' : ''}`} data-testid="ontology-spec-page">
      <div className="tb-shell">
        <header className="tb-header">
          <div className="tb-header-left">
            <div className="tb-back-row">
              <button type="button" className="tb-link-btn" onClick={() => onNavigate('landing')}>
                ← Back to Overview
              </button>
              <button type="button" className="tb-link-btn" onClick={() => onNavigate('handbook')}>
                /handbook
              </button>
              <button type="button" className="tb-link-btn" onClick={() => onNavigate('otel')}>
                /otel Walkthrough →
              </button>
              <span className="tb-mono tb-muted">
                /ontology · applied systems ontology show &amp; tell
              </span>
            </div>

            <div className="tb-title-row">
              <h1 id="ontology-title">Applied Systems Ontology — Show &amp; Tell</h1>
              <span className="tb-tag">W3C PROV-O · DDD · OTEL SEMCONV</span>
              <span className="tb-tag tb-tag-dashed">B&amp;W · ZERO CHROMA</span>
            </div>
          </div>

          <div className="tb-controls tb-no-print">
            <a
              href="./ontology.md"
              target="_blank"
              rel="noreferrer"
              className="tb-btn tb-mono"
              data-testid="ontology-raw-md"
            >
              Raw ontology.md
            </a>
            <button
              type="button"
              className="tb-btn tb-btn-solid"
              data-testid="ontology-deep-link-demo"
              onClick={() => onNavigate('demo', 'drape=3&tab=ontology')}
            >
              Open 3D Factory Zones Drape →
            </button>
            <button
              type="button"
              className="tb-btn"
              data-testid="ontology-print-btn"
              onClick={handlePrintAll}
            >
              Print / PDF
            </button>
          </div>
        </header>

        <div className="tb-anchor-bar">
          <p className="tb-anchor-text">
            <strong>TEACHING GOAL:</strong> Show how unfolding a collapsed Day-1 status blob across
            orthogonal identity axes, 5 independent state machines, 3 disjoint evidence lanes, and
            immutable supersession kills concrete multi-agent failure modes — using open standards
            every engineer and AI model already knows.
          </p>
          <span className="tb-tag tb-tag-dashed">DRAPE 3 · 4 FACTORY ZONES (WEST vs EAST)</span>
        </div>

        <div className="tb-workspace">
          <div className="tb-tablist tb-no-print" role="tablist" aria-label="Ontology chapters">
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'glossary'}
              data-testid="ontology-tab-glossary"
              className={`tb-tab${tab === 'glossary' ? ' tb-tab-active' : ''}`}
              onClick={() => selectTab('glossary')}
            >
              1. Glossary &amp; Standards
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'stepper'}
              data-testid="ontology-tab-stepper"
              className={`tb-tab${tab === 'stepper' ? ' tb-tab-active' : ''}`}
              onClick={() => selectTab('stepper')}
            >
              2. Collapse → Unfold Stepper
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'practice'}
              data-testid="ontology-tab-practice"
              className={`tb-tab${tab === 'practice' ? ' tb-tab-active' : ''}`}
              onClick={() => selectTab('practice')}
            >
              3. Practice → Ontology &amp; State Machines
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'templates'}
              data-testid="ontology-tab-templates"
              className={`tb-tab${tab === 'templates' ? ' tb-tab-active' : ''}`}
              onClick={() => selectTab('templates')}
            >
              4. Custom Rules &amp; Markers
            </button>
          </div>

          {tab === 'glossary' || printingAll ? (
            <div className="tb-tabpanel" role="tabpanel" data-tab-panel="glossary">
              {printingAll ? (
                <div className="tb-print-tab-heading">1. Glossary &amp; Standards</div>
              ) : null}
              <section className="tb-section">
                <div className="tb-section-head">
                  <div>
                    <h2 id="ontology-glossary" className="tb-section-title">
                      1-Page Reference Glossary — Plain English First, Standards Inline
                    </h2>
                    <span className="tb-section-sub">
                      Maps everyday operational intuition directly to W3C PROV-O, DDD, and OTel GenAI Semantic Conventions
                    </span>
                  </div>
                  <span className="tb-mono tb-muted">6 core concepts</span>
                </div>

                <div className="tb-table-wrap">
                  <table className="tb-table">
                    <thead>
                      <tr>
                        <th>Term</th>
                        <th>Plain-English Intuition</th>
                        <th>Real Bug When Missing</th>
                        <th>W3C PROV-O</th>
                        <th>DDD</th>
                        <th>OTel GenAI SemConv</th>
                      </tr>
                    </thead>
                    <tbody>
                      <tr>
                        <td><strong>Entity</strong></td>
                        <td>A distinct thing with a stable ID that survives renames and state changes (repo, session, work item, model call).</td>
                        <td>Renaming a display brand shatters git remotes, lineage arcs, and audit lookups because the label doubled as the key.</td>
                        <td className="tb-mono">prov:Entity / prov:Agent</td>
                        <td>Entity (identity != Value Object)</td>
                        <td className="tb-mono">OTel Resource &amp; opaque *.id</td>
                      </tr>
                      <tr>
                        <td><strong>Disjointness (&ldquo;X ≠ Y&rdquo;)</strong></td>
                        <td>A hard rule stating two concepts never substitute for each other (model ≠ app, execution ≠ review, audit ≠ trace).</td>
                        <td>A completed run auto-approves unreviewed work, or a sampled trace silently replaces compliance audit proof.</td>
                        <td className="tb-mono">owl:disjointWith (Agent ≠ Activity ≠ Entity)</td>
                        <td>Bounded Context firewall</td>
                        <td className="tb-mono">Separate gen_ai.*, service.*, client.* attrs</td>
                      </tr>
                      <tr>
                        <td><strong>Relation</strong></td>
                        <td>A named link connecting two separate entities (crew member works on stream; invocation targets repo).</td>
                        <td>Flat strings like &ldquo;Model-CLI-Reviewer&rdquo; make it impossible to tell which surface failed vs. which model ran.</td>
                        <td className="tb-mono">prov:wasAssociatedWith / prov:wasGeneratedBy</td>
                        <td>Domain Association / Context Map</td>
                        <td className="tb-mono">Span Links &amp; parent-child edges</td>
                      </tr>
                      <tr>
                        <td><strong>Independent Lifecycle</strong></td>
                        <td>Each concern owns its own state machine (Tier, Fault Lease, 3 AM Posture, Intent) advancing only on its own evidence.</td>
                        <td>One green &ldquo;done&rdquo; or static &ldquo;ONLINE&rdquo; badge masks unreviewed outputs, stale snapshots, and unreachable peers.</td>
                        <td className="tb-mono">prov:Activity state vs. prov:Entity state</td>
                        <td>Aggregate lifecycle invariants</td>
                        <td className="tb-mono">Distinct status, lease.state, error.type</td>
                      </tr>
                      <tr>
                        <td><strong>Evidence Lane</strong></td>
                        <td>Matching each record to the durability channel built for its job: fail-closed Audit, best-effort Trace, or Receipts.</td>
                        <td>A dead trace collector either blocks live tasks or drops compliance records; unbounded IDs blow up telemetry storage.</td>
                        <td className="tb-mono">prov:Bundle (provenance container)</td>
                        <td>Transactional Outbox vs. telemetry</td>
                        <td className="tb-mono">Audit Logs ≠ Traces ≠ Metrics</td>
                      </tr>
                      <tr>
                        <td><strong>Provenance / Supersession</strong></td>
                        <td>Leaving past records immutable and appending a new dated record pointing to the previous ID (<code>supersedes_id</code>).</td>
                        <td>Overwriting verdicts in place or backfilling today&apos;s config onto yesterday&apos;s turn erases post-incident forensics.</td>
                        <td className="tb-mono">prov:wasRevisionOf / prov:wasDerivedFrom</td>
                        <td>Append-Only Event / Dated Errata</td>
                        <td className="tb-mono">Immutable span/audit + supersedes_id</td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              </section>
            </div>
          ) : null}

          {tab === 'stepper' || printingAll ? (
            <div className="tb-tabpanel" role="tabpanel" data-tab-panel="stepper">
              {printingAll ? (
                <div className="tb-print-tab-heading">2. Collapse → Unfold Stepper</div>
              ) : null}
              <section className="tb-section">
                <div className="tb-section-head">
                  <div>
                    <h2 id="ontology-stepper" className="tb-section-title">
                      Collapse → Unfold Progression (Step {currentStep.step} of {UNFOLD_STEPS.length - 1})
                    </h2>
                    <span className="tb-section-sub">
                      Click any step or Prev/Next to inspect the exact JSON split and bug killed
                    </span>
                  </div>
                  <div className="tb-controls tb-no-print">
                    <button
                      type="button"
                      className="tb-btn"
                      data-testid="ontology-stepper-prev"
                      disabled={stepIdx === 0}
                      onClick={() => setStepIdx((i) => Math.max(0, i - 1))}
                    >
                      ← Prev
                    </button>
                    <button
                      type="button"
                      className="tb-btn tb-btn-solid"
                      data-testid="ontology-stepper-next"
                      disabled={stepIdx >= UNFOLD_STEPS.length - 1}
                      onClick={() => setStepIdx((i) => Math.min(UNFOLD_STEPS.length - 1, i + 1))}
                    >
                      Next →
                    </button>
                  </div>
                </div>

                <div className="tb-step-bar" role="group" aria-label="Unfolding steps">
                  {UNFOLD_STEPS.map((s, idx) => (
                    <button
                      key={s.step}
                      type="button"
                      data-testid={`ontology-step-${s.step}`}
                      className={`tb-step-btn${idx === stepIdx ? ' tb-step-btn-active' : ''}`}
                      onClick={() => setStepIdx(idx)}
                    >
                      <span className="tb-mono">Step {s.step}</span>
                      <span>{s.title}</span>
                    </button>
                  ))}
                </div>

                <div className="tb-step-summary" data-testid="ontology-step-summary">
                  <div className="tb-step-headline">
                    <h3 id="ontology-stepper-current">
                      Step {currentStep.step}: {currentStep.title}
                    </h3>
                    <span className="tb-tag tb-tag-solid">{currentStep.disjointRule}</span>
                  </div>
                  <div className="tb-step-facts">
                    <div>
                      <span className="tb-mono tb-fact-label">SPLIT ACTION</span>
                      <p>{currentStep.splitAction}</p>
                    </div>
                    <div>
                      <span className="tb-mono tb-fact-label">BUG ELIMINATED</span>
                      <p>{currentStep.bugEliminated}</p>
                    </div>
                  </div>
                  <div className="tb-key-row">
                    <span className="tb-mono tb-fact-label" style={{ margin: 0 }}>
                      KEY FIELDS CHANGED:
                    </span>
                    {currentStep.highlightedKeys.map((k) => (
                      <span key={k} className="tb-tag">
                        {k}
                      </span>
                    ))}
                  </div>
                </div>

                <div className="tb-two-col">
                  <div className="tb-json-box">
                    <div className="tb-json-head">
                      <span className="tb-mono">BEFORE · COLLAPSED PAYLOAD</span>
                      <span className="tb-tag tb-tag-dashed">AMBIGUOUS</span>
                    </div>
                    <pre className="tb-json-pre">
                      {collapsedLines.map((ln, idx) => (
                        <span
                          key={idx}
                          className={`tb-json-line${ln.highlighted ? ' tb-json-hl' : ''}`}
                        >
                          {ln.text}
                        </span>
                      ))}
                    </pre>
                  </div>

                  <div className="tb-json-box tb-json-box-unfolded">
                    <div className="tb-json-head">
                      <span className="tb-mono">AFTER · UNFOLDED ONTOLOGICAL PAYLOAD</span>
                      <span className="tb-tag tb-tag-solid">ORTHOGONAL</span>
                    </div>
                    <pre className="tb-json-pre">
                      {unfoldedLines.map((ln, idx) => (
                        <span
                          key={idx}
                          className={`tb-json-line${ln.highlighted ? ' tb-json-hl' : ''}`}
                        >
                          {ln.text}
                        </span>
                      ))}
                    </pre>
                  </div>
                </div>
              </section>
            </div>
          ) : null}

          {tab === 'practice' || printingAll ? (
            <div className="tb-tabpanel" role="tabpanel" data-tab-panel="practice">
              {printingAll ? (
                <div className="tb-print-tab-heading">3. Practice → Ontology &amp; State Machines</div>
              ) : null}
              <div className="tb-stack">
                <section className="tb-section">
                  <div className="tb-section-head">
                    <h2 id="ontology-practice-lookup" className="tb-section-title">
                      1. Practice → Ontology Lookup Table (Acme Software Factory)
                    </h2>
                    <span className="tb-section-sub">
                      Every habit resolves to file:line evidence in the Activity River &amp; Microscope Rail
                    </span>
                  </div>
                  <div className="tb-table-wrap">
                    <table className="tb-table">
                      <thead>
                        <tr>
                          <th>Intuitive Habit</th>
                          <th>Rule ID</th>
                          <th>Ontology Axis</th>
                          <th>Acme Software Factory</th>
                          <th>Failure Mode Prevented</th>
                        </tr>
                      </thead>
                      <tbody>
                        <tr>
                          <td>SQLite WAL + <code>BEGIN IMMEDIATE</code> + <code>worker_stopped</code></td>
                          <td className="tb-mono">wal_fencing_lock</td>
                          <td><strong>Independent Lifecycles</strong></td>
                          <td className="tb-mono">acme-telemetry-bus, acme-billing-api</td>
                          <td>Split-brain writers &amp; unsafe stale-lock takeover while old worker is alive</td>
                        </tr>
                        <tr>
                          <td><code>0600</code> + <code>O_EXCL</code> token custody &amp; secret checks</td>
                          <td className="tb-mono">zero_trust_token_custody</td>
                          <td><strong>Zero-Trust Custody</strong></td>
                          <td className="tb-mono">acme-qa-gate, acme-storefront</td>
                          <td>Symlink/TOCTOU races, world-readable tokens, tracked <code>.env</code> / <code>.venv/</code></td>
                        </tr>
                        <tr>
                          <td>Explicit <code>None</code> / <code>ctx ?</code> on upstream failure</td>
                          <td className="tb-mono">honest_degraded_none</td>
                          <td><strong>Zero Proxy Substitution</strong></td>
                          <td className="tb-mono">acme-orchestrator, ?simulateOffline=1</td>
                          <td>Outages masquerading as <code>0%</code> drift or fake <code>&quot;ONLINE&quot;</code></td>
                        </tr>
                        <tr>
                          <td>Write-ahead JSONL / SQLite intent stub before mutation</td>
                          <td className="tb-mono">write_ahead_audit</td>
                          <td><strong>Fail-Closed Audit Lane</strong></td>
                          <td className="tb-mono">acme-billing-api, write_intents</td>
                          <td>Silent partial mutations on crash; uncertain writes reconciled, never blindly retried</td>
                        </tr>
                        <tr>
                          <td>Capability allow-list &amp; <code>is_relative_to</code> path jail</td>
                          <td className="tb-mono">capability_boundary</td>
                          <td><strong>Orthogonal Identity</strong></td>
                          <td className="tb-mono">acme-orchestrator, acme-public-sdk</td>
                          <td>Path-traversal escapes (<code>HTTP 403</code>) and blurred actor/disk boundaries</td>
                        </tr>
                        <tr>
                          <td>Appending verdicts citing <code>supersedes_id</code></td>
                          <td className="tb-mono">immutable_supersession</td>
                          <td><strong>Immutable Supersession</strong></td>
                          <td className="tb-mono">rnd-telemetry-v2 (Lap 3)</td>
                          <td>Silent history edits erasing why an earlier architectural decision existed</td>
                        </tr>
                        <tr>
                          <td>Separate <code>canonical_slug</code> &amp; <code>lineage_parent</code> from brand</td>
                          <td className="tb-mono">brand_vs_slug_separation</td>
                          <td><strong>Disjoint Brand vs. Slug</strong></td>
                          <td className="tb-mono">rnd-telemetry-v2 → acme-telemetry-bus</td>
                          <td>Copy-fork drift when display labels evolve independently from canonical IDs</td>
                        </tr>
                      </tbody>
                    </table>
                  </div>
                </section>

                <section className="tb-section">
                  <div className="tb-section-head">
                    <h2 id="ontology-state-machines" className="tb-section-title">
                      2. Five Independent State Machines
                    </h2>
                    <span className="tb-section-sub">
                      Never collapse orthogonal lifecycles into one green badge
                    </span>
                  </div>
                  <div className="tb-table-wrap">
                    <table className="tb-table">
                      <thead>
                        <tr>
                          <th>State Machine</th>
                          <th>Valid States</th>
                          <th>Why It Stays Orthogonal</th>
                        </tr>
                      </thead>
                      <tbody>
                        <tr><td><strong>Repo Lifecycle Tier</strong></td><td className="tb-mono">T0 | T1 | T2 | T3 | Superseded</td><td>A temporary fault never silently demotes a T2 core service.</td></tr>
                        <tr><td><strong>Fault / Lease State</strong></td><td className="tb-mono">clean → active → resolved (worker_stopped=true)</td><td>Lease takeover requires proving worker termination, not editing repo metadata.</td></tr>
                        <tr><td><strong>Operator Posture</strong></td><td className="tb-mono">observe ↔ 3am (HTTP 423)</td><td>Late-night fatigue locks protect writes without mutating telemetry.</td></tr>
                        <tr><td><strong>Pre-Write Intent</strong></td><td className="tb-mono">pending → accepted | refused | uncertain</td><td>Blocked (<code>423</code>/<code>403</code>) mutations still leave durable audit records.</td></tr>
                        <tr><td><strong>Quarantine Clone</strong></td><td className="tb-mono">tier-a source → cloned → patched → discarded</td><td>Isolated sandbox experiments never alter the real repository tree.</td></tr>
                      </tbody>
                    </table>
                  </div>
                </section>
              </div>
            </div>
          ) : null}

          {tab === 'templates' || printingAll ? (
            <div className="tb-tabpanel" role="tabpanel" data-tab-panel="templates">
              {printingAll ? (
                <div className="tb-print-tab-heading">4. Custom Rules &amp; Markers</div>
              ) : null}
              <section className="tb-section">
                <div className="tb-section-head">
                  <h2 id="ontology-custom-templates" className="tb-section-title">
                    Custom Practice Rules &amp; Certified Repository Markers
                  </h2>
                  <span className="tb-section-sub">
                    Drop into git-ignored holotopo.local.json or .holotopo/certified.json
                  </span>
                </div>
                <div className="tb-two-col">
                  <div className="tb-copy-box">
                    <div className="tb-copy-head">
                      <span className="tb-mono">CUSTOM PRACTICE RULE (holotopo.local.json)</span>
                      <button
                        type="button"
                        className="tb-btn tb-no-print"
                        data-testid="ontology-copy-rule"
                        onClick={() => copyText('rule', CUSTOM_RULE_SNIPPET)}
                      >
                        {copiedKey === 'rule' ? 'Copied' : 'Copy JSON'}
                      </button>
                    </div>
                    <pre className="tb-copy-pre">{CUSTOM_RULE_SNIPPET}</pre>
                    {copiedKey === 'rule' ? (
                      <div className="tb-copy-feedback">
                        Copied — append to practiceOntologyRules[] in your git-ignored holotopo.local.json.
                      </div>
                    ) : null}
                  </div>

                  <div className="tb-copy-box">
                    <div className="tb-copy-head">
                      <span className="tb-mono">OPTIONAL MARKER (.holotopo/certified.json)</span>
                      <button
                        type="button"
                        className="tb-btn tb-no-print"
                        data-testid="ontology-copy-marker"
                        onClick={() => copyText('marker', CERTIFIED_MARKER_SNIPPET)}
                      >
                        {copiedKey === 'marker' ? 'Copied' : 'Copy JSON'}
                      </button>
                    </div>
                    <pre className="tb-copy-pre">{CERTIFIED_MARKER_SNIPPET}</pre>
                    {copiedKey === 'marker' ? (
                      <div className="tb-copy-feedback">
                        Copied — place inside a repo to anchor it on the West Production &amp; Product ridge in Drape 3 (Factory Zones).
                      </div>
                    ) : null}
                  </div>
                </div>
              </section>
            </div>
          ) : null}
        </div>
      </div>
    </main>
  );
}
