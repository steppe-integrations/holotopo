import { useEffect, useMemo, useState } from 'react';
import type { AppView } from '../types';
import { trackClarityEvent } from '../utils/analytics';

export interface OtelSpecPageProps {
  onNavigate: (view: AppView, query?: string) => void;
}

const OTEL_TABS = ['conceptual', 'contract', 'smoke', 'validator'] as const;
type OtelTab = (typeof OTEL_TABS)[number];
type SdkLang = 'curl' | 'python' | 'node';

function readOtelTabFromLocation(): OtelTab {
  const hash = window.location.hash || '';
  const hashQuery = hash.includes('?') ? hash.slice(hash.indexOf('?') + 1) : '';
  const hashTab = new URLSearchParams(hashQuery).get('tab');
  if (hashTab && (OTEL_TABS as readonly string[]).includes(hashTab)) {
    return hashTab as OtelTab;
  }
  const searchTab = new URLSearchParams(window.location.search).get('tab');
  if (searchTab && (OTEL_TABS as readonly string[]).includes(searchTab)) {
    return searchTab as OtelTab;
  }
  return 'conceptual';
}

function syncOtelTabToUrl(nextTab: OtelTab): void {
  const hash = window.location.hash || '#/otel';
  const [rawPath, rawQuery = ''] = hash.split('?');
  const basePath = rawPath && rawPath.startsWith('#/') ? rawPath : '#/otel';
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

const VALIDATOR_CLEAN_SAMPLE = JSON.stringify(
  {
    resourceSpans: [
      {
        resource: {
          attributes: [
            { key: 'service.name', value: { stringValue: 'acme-storefront' } },
            { key: 'repo.id', value: { stringValue: 'acme-storefront' } },
          ],
        },
        scopeSpans: [
          {
            spans: [
              {
                traceId: '4bf92f3577b34da6a3ce929d0e0e4736',
                spanId: '00f067aa0ba902b7',
                name: 'http.ingress.dispatch',
                startTimeUnixNano: '1767080000000000000',
                endTimeUnixNano: '1767080000090000000',
                status: { code: 1 },
              },
            ],
          },
        ],
      },
      {
        resource: {
          attributes: [
            { key: 'service.name', value: { stringValue: 'worker-svc' } },
            { key: 'resource_key', value: { stringValue: 'repo:acme/acme-telemetry-bus/main' } },
          ],
        },
        scopeSpans: [
          {
            spans: [
              {
                traceId: '4bf92f3577b34da6a3ce929d0e0e4736',
                spanId: 'b7ad6b7169203331',
                parentSpanId: '00f067aa0ba902b7',
                name: 'wal.acquire_fenced_lease',
                startTimeUnixNano: '1767080000095000000',
                endTimeUnixNano: '1767080000215000000',
                status: { code: 2, message: 'stale_lease_precondition_failed' },
              },
            ],
          },
        ],
      },
    ],
  },
  null,
  2
);

const VALIDATOR_LEAK_SAMPLE = JSON.stringify(
  {
    resourceSpans: [
      {
        resource: {
          attributes: [{ key: 'service.name', value: { stringValue: 'acme-orchestrator' } }],
        },
        scopeSpans: [
          {
            spans: [
              {
                traceId: '99f92f3577b34da6a3ce929d0e0e4736',
                spanId: 'd1f067aa0ba902b7',
                name: 'upstream.model.invoke',
                startTimeUnixNano: '1767080001000000000',
                endTimeUnixNano: '1767080001340000000',
                status: { code: 2, message: 'HTTP 429 rate limited' },
                attributes: [
                  {
                    key: 'http.request.header.authorization',
                    value: { stringValue: 'Bearer example_redacted_placeholder_token' },
                  },
                ],
              },
            ],
          },
        ],
      },
    ],
  },
  null,
  2
);

interface ValidatedSpanRow {
  traceId: string;
  spanId: string;
  parentSpanId: string | null;
  operation: string;
  serviceName: string;
  pinnedPeak: string | null;
  resolutionSource: 'repo.id' | 'resource_key' | 'service.name' | 'unmatched';
  statusCode: 'OK' | 'ERROR' | 'UNSET';
  sacredRed: boolean;
  durationMs: number | null;
  hygieneFlags: string[];
}

const SECRET_KEY_RE = /(authorization|api[_-]?key|password|passwd|secret|private[_-]?key|access[_-]?token|cookie)/i;
const SECRET_VAL_RE = /(bearer\s+\S+|basic\s+[A-Za-z0-9+/=]{12,}|private\s+key)/i;

function extractAttrMap(attrs: unknown): Record<string, string> {
  const out: Record<string, string> = {};
  if (!Array.isArray(attrs)) return out;
  for (const item of attrs) {
    if (!item || typeof item !== 'object') continue;
    const rec = item as Record<string, unknown>;
    const key = typeof rec.key === 'string' ? rec.key : '';
    if (!key) continue;
    const valObj = (rec.value ?? {}) as Record<string, unknown>;
    const raw =
      valObj.stringValue ?? valObj.intValue ?? valObj.doubleValue ?? valObj.boolValue ?? '';
    out[key] = String(raw);
  }
  return out;
}

function parseRepoFromResourceKey(rk: string): string | null {
  const trimmed = rk.trim();
  if (!trimmed) return null;
  const cleaned = trimmed.replace(/^repo:/i, '');
  const parts = cleaned.split('/').filter(Boolean);
  if (parts.length >= 2) return parts[1];
  return parts[0] ?? null;
}

function validateOtlpPayload(rawText: string): {
  error: string | null;
  spans: ValidatedSpanRow[];
  hygieneHits: number;
  errorSpans: number;
  crossRepoHops: number;
} {
  const trimmed = rawText.trim();
  if (!trimmed) {
    return { error: 'Paste an OTLP/HTTP JSON payload above or load a sample.', spans: [], hygieneHits: 0, errorSpans: 0, crossRepoHops: 0 };
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(trimmed);
  } catch (err) {
    return {
      error: `Invalid JSON: ${err instanceof Error ? err.message : String(err)}`,
      spans: [],
      hygieneHits: 0,
      errorSpans: 0,
      crossRepoHops: 0,
    };
  }
  if (!parsed || typeof parsed !== 'object' || !Array.isArray((parsed as Record<string, unknown>).resourceSpans)) {
    return {
      error: 'Expected top-level OTLP/HTTP JSON object with a "resourceSpans": [...] array.',
      spans: [],
      hygieneHits: 0,
      errorSpans: 0,
      crossRepoHops: 0,
    };
  }

  const rows: ValidatedSpanRow[] = [];
  const resSpans = (parsed as { resourceSpans: unknown[] }).resourceSpans;
  for (const rs of resSpans) {
    if (!rs || typeof rs !== 'object') continue;
    const rsObj = rs as Record<string, unknown>;
    const resObj = (rsObj.resource ?? {}) as Record<string, unknown>;
    const resAttrs = extractAttrMap(resObj.attributes);
    const scopeSpans = Array.isArray(rsObj.scopeSpans) ? rsObj.scopeSpans : [];
    for (const ss of scopeSpans) {
      if (!ss || typeof ss !== 'object') continue;
      const spans = Array.isArray((ss as Record<string, unknown>).spans)
        ? ((ss as Record<string, unknown>).spans as unknown[])
        : [];
      for (const sp of spans) {
        if (!sp || typeof sp !== 'object') continue;
        const spObj = sp as Record<string, unknown>;
        const spanAttrs = extractAttrMap(spObj.attributes);
        const merged = { ...resAttrs, ...spanAttrs };
        const serviceName = merged['service.name'] || 'unknown-service';

        let pinnedPeak: string | null = null;
        let resolutionSource: ValidatedSpanRow['resolutionSource'] = 'unmatched';
        if (merged['repo.id']) {
          pinnedPeak = merged['repo.id'];
          resolutionSource = 'repo.id';
        } else if (merged['resource_key']) {
          pinnedPeak = parseRepoFromResourceKey(merged['resource_key']);
          resolutionSource = pinnedPeak ? 'resource_key' : 'unmatched';
        } else if (merged['service.name'] && merged['service.name'] !== 'unknown-service') {
          pinnedPeak = merged['service.name'];
          resolutionSource = 'service.name';
        }

        const statusObj = (spObj.status ?? {}) as Record<string, unknown>;
        const rawCode = statusObj.code;
        const statusCode: ValidatedSpanRow['statusCode'] =
          rawCode === 2 || rawCode === 'STATUS_CODE_ERROR' || rawCode === 'ERROR'
            ? 'ERROR'
            : rawCode === 1 || rawCode === 'STATUS_CODE_OK' || rawCode === 'OK'
            ? 'OK'
            : 'UNSET';

        let durationMs: number | null = null;
        try {
          if (spObj.startTimeUnixNano && spObj.endTimeUnixNano) {
            const diff = BigInt(String(spObj.endTimeUnixNano)) - BigInt(String(spObj.startTimeUnixNano));
            durationMs = Number(diff / 1_000_000n);
          }
        } catch {
          durationMs = null;
        }

        const hygieneFlags: string[] = [];
        for (const [k, v] of Object.entries(merged)) {
          if (SECRET_KEY_RE.test(k)) hygieneFlags.push(`sensitive key: ${k}`);
          else if (SECRET_VAL_RE.test(v)) hygieneFlags.push(`credential pattern in ${k}`);
        }
        const op = typeof spObj.name === 'string' ? spObj.name : 'span';
        if (SECRET_VAL_RE.test(op)) hygieneFlags.push('credential pattern in span name');

        rows.push({
          traceId: typeof spObj.traceId === 'string' ? spObj.traceId : '',
          spanId: typeof spObj.spanId === 'string' ? spObj.spanId : '',
          parentSpanId: typeof spObj.parentSpanId === 'string' && spObj.parentSpanId ? spObj.parentSpanId : null,
          operation: op,
          serviceName,
          pinnedPeak,
          resolutionSource,
          statusCode,
          sacredRed: statusCode === 'ERROR',
          durationMs,
          hygieneFlags,
        });
      }
    }
  }

  const bySpanId = new Map(rows.map((r) => [r.spanId, r]));
  let crossRepoHops = 0;
  for (const row of rows) {
    if (row.parentSpanId) {
      const parent = bySpanId.get(row.parentSpanId);
      if (parent && parent.pinnedPeak && row.pinnedPeak && parent.pinnedPeak !== row.pinnedPeak) {
        crossRepoHops += 1;
      }
    }
  }

  return {
    error: rows.length === 0 ? 'Parsed JSON cleanly, but found 0 spans under resourceSpans[].scopeSpans[].spans[].' : null,
    spans: rows,
    hygieneHits: rows.reduce((sum, r) => sum + r.hygieneFlags.length, 0),
    errorSpans: rows.filter((r) => r.statusCode === 'ERROR').length,
    crossRepoHops,
  };
}

const ENV_WIRING = `export OTEL_EXPORTER_OTLP_ENDPOINT=http://127.0.0.1:8896
export OTEL_EXPORTER_OTLP_PROTOCOL=http/json
export OTEL_SERVICE_NAME=acme-telemetry-bus`;

const CURL_SMOKE = `curl -sS -X POST http://127.0.0.1:8896/v1/traces \\
  -H 'Content-Type: application/json' \\
  -d '{
    "resourceSpans": [
      {
        "resource": {
          "attributes": [
            { "key": "service.name", "value": { "stringValue": "acme-storefront" } },
            { "key": "repo.id", "value": { "stringValue": "acme-storefront" } }
          ]
        },
        "scopeSpans": [{
          "spans": [{
            "traceId": "4bf92f3577b34da6a3ce929d0e0e4736",
            "spanId": "00f067aa0ba902b7",
            "name": "http.ingress.dispatch",
            "startTimeUnixNano": "1767080000000000000",
            "endTimeUnixNano": "1767080000090000000",
            "status": { "code": 1 }
          }]
        }]
      },
      {
        "resource": {
          "attributes": [
            { "key": "service.name", "value": { "stringValue": "acme-telemetry-bus" } },
            { "key": "repo.id", "value": { "stringValue": "acme-telemetry-bus" } }
          ]
        },
        "scopeSpans": [{
          "spans": [{
            "traceId": "4bf92f3577b34da6a3ce929d0e0e4736",
            "spanId": "b7ad6b7169203331",
            "parentSpanId": "00f067aa0ba902b7",
            "name": "wal.acquire_fenced_lease",
            "startTimeUnixNano": "1767080000095000000",
            "endTimeUnixNano": "1767080000215000000",
            "status": { "code": 2, "message": "stale_lease_precondition_failed" }
          }]
        }]
      }
    ]
  }'`;

const PYTHON_SMOKE = `# Zero-pip Python 3 stdlib OTLP/HTTP JSON push (no collector sidecar needed)
import json, time, urllib.request

now_ns = time.time_ns()
payload = {
    "resourceSpans": [{
        "resource": {"attributes": [
            {"key": "service.name", "value": {"stringValue": "acme-orchestrator"}},
            {"key": "repo.id", "value": {"stringValue": "acme-orchestrator"}},
        ]},
        "scopeSpans": [{"spans": [{
            "traceId": "10f92f3577b34da6a3ce929d0e0e4736",
            "spanId": "a1f067aa0ba902b7",
            "name": "scheduler.commit_batch",
            "startTimeUnixNano": str(now_ns - 42_000_000),
            "endTimeUnixNano": str(now_ns),
            "status": {"code": 1},
        }]}],
    }]
}
req = urllib.request.Request(
    "http://127.0.0.1:8896/v1/traces",
    data=json.dumps(payload).encode("utf-8"),
    headers={"Content-Type": "application/json"},
)
with urllib.request.urlopen(req, timeout=2) as res:
    print(res.status, res.read().decode("utf-8"))`;

const NODE_SMOKE = `// Node 20+ native fetch OTLP/HTTP JSON push (zero packages required)
const nowNs = BigInt(Date.now()) * 1_000_000n;
const res = await fetch('http://127.0.0.1:8896/v1/traces', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({
    resourceSpans: [{
      resource: { attributes: [
        { key: 'service.name', value: { stringValue: 'acme-qa-gate' } },
        { key: 'repo.id', value: { stringValue: 'acme-qa-gate' } },
      ]},
      scopeSpans: [{ spans: [{
        traceId: '22f92f3577b34da6a3ce929d0e0e4736',
        spanId: 'c3f067aa0ba902b7',
        name: 'qa.gate.evaluate',
        startTimeUnixNano: String(nowNs - 35_000_000n),
        endTimeUnixNano: String(nowNs),
        status: { code: 1 },
      }]}],
    }],
  }),
});
console.log(res.status, await res.text());`;

const OTEL_MERMAID = `flowchart LR
  Op["[ACTOR] Operator & Agent"] -->|"HTTP traceparent"| Ingress["[SERVICE] App / Agent Runtime"]
  Ingress -->|"Write-ahead TX (fail-closed)"| Audit[["[AUDIT] Fail-Closed Audit Lane (write_intents)"]]
  Ingress -.->|"Async OTLP/HTTP JSON POST /v1/traces"| Rx["[RECEIVER] HoloTopo OTLP Ingest (stdlib)"]
  Rx -.->|"FIFO ring buffer (<= 2000 spans)"| Wal["[STORE] SQLite WAL (otel_spans)"]
  Wal -->|"Pin-to-Peak (repo.id -> resource_key -> service.name)"| Stage["[VIEW] WebGL2 Key 6 Trace Theatre"]
  Audit -.->|"Non-blocking even in 3 AM HTTP 423"| Rx`;

export function OtelSpecPage({ onNavigate }: OtelSpecPageProps) {
  const [tab, setTab] = useState<OtelTab>(() => readOtelTabFromLocation());
  const [sdkLang, setSdkLang] = useState<SdkLang>('curl');
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [validatorInput, setValidatorInput] = useState<string>(VALIDATOR_CLEAN_SAMPLE);
  const [printingAll, setPrintingAll] = useState(
    () => typeof window !== 'undefined' && Boolean(window.matchMedia?.('print')?.matches)
  );

  const validation = useMemo(() => validateOtlpPayload(validatorInput), [validatorInput]);

  useEffect(() => {
    const syncFromHash = () => setTab(readOtelTabFromLocation());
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

  const selectTab = (nextTab: OtelTab) => {
    setTab(nextTab);
    syncOtelTabToUrl(nextTab);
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

  const activeSnippet =
    sdkLang === 'curl' ? CURL_SMOKE : sdkLang === 'python' ? PYTHON_SMOKE : NODE_SMOKE;

  return (
    <main className={`tb-page${printingAll ? ' tb-print-all' : ''}`} data-testid="otel-spec-page">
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
              <button type="button" className="tb-link-btn" onClick={() => onNavigate('ontology')}>
                /ontology Show &amp; Tell →
              </button>
              <span className="tb-mono tb-muted">
                /otel · print-grade monochrome OpenTelemetry extension spec
              </span>
            </div>

            <div className="tb-title-row">
              <h1 id="otel-title">OpenTelemetry Trace Architecture Walkthrough</h1>
              <span className="tb-tag">NATIVE OTLP/HTTP JSON</span>
              <span className="tb-tag tb-tag-dashed">B&amp;W · ZERO CHROMA</span>
            </div>
          </div>

          <div className="tb-controls tb-no-print">
            <a
              href="./otel.md"
              target="_blank"
              rel="noreferrer"
              className="tb-btn tb-mono"
              data-testid="otel-raw-md"
            >
              Raw otel.md
            </a>
            <button
              type="button"
              className="tb-btn tb-btn-solid"
              data-testid="otel-deep-link-demo"
              onClick={() => onNavigate('demo', 'trace=1&speed=2')}
            >
              Open 3D Trace Theatre →
            </button>
            <button
              type="button"
              className="tb-btn"
              data-testid="otel-print-btn"
              onClick={handlePrintAll}
            >
              Print / PDF
            </button>
          </div>
        </header>

        <div className="tb-anchor-bar">
          <p className="tb-anchor-text">
            <strong>ANCHOR QUESTION:</strong> An agent task hops across repositories and fails
            downstream — trace the exact failing hop over standard{' '}
            <code>OTLP/HTTP JSON</code> (<code>POST /v1/traces</code>), keep fail-closed audit
            records strictly separate from best-effort traces, and verify zero secrets leak into
            telemetry.
          </p>
          <span className="tb-tag tb-tag-dashed">ZERO PROPRIETARY AGENT SDK</span>
        </div>

        <div className="tb-workspace">
          <div className="tb-tablist tb-no-print" role="tablist" aria-label="OTel walkthrough views">
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'conceptual'}
              data-testid="otel-tab-conceptual"
              className={`tb-tab${tab === 'conceptual' ? ' tb-tab-active' : ''}`}
              onClick={() => selectTab('conceptual')}
            >
              1. Conceptual Dual-Lane (SVG)
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'contract'}
              data-testid="otel-tab-contract"
              className={`tb-tab${tab === 'contract' ? ' tb-tab-active' : ''}`}
              onClick={() => selectTab('contract')}
            >
              2. Wire Contract &amp; Pin-to-Peak
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'smoke'}
              data-testid="otel-tab-smoke"
              className={`tb-tab${tab === 'smoke' ? ' tb-tab-active' : ''}`}
              onClick={() => selectTab('smoke')}
            >
              3. Smoke Tests &amp; Specimens
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'validator'}
              data-testid="otel-tab-validator"
              className={`tb-tab${tab === 'validator' ? ' tb-tab-active' : ''}`}
              onClick={() => {
                selectTab('validator');
                trackClarityEvent('otel:open-live-validator');
              }}
            >
              4. Live OTLP Validator (In-Browser)
            </button>
          </div>

          {tab === 'conceptual' || printingAll ? (
            <div className="tb-tabpanel" role="tabpanel" data-tab-panel="conceptual">
              {printingAll ? (
                <div className="tb-print-tab-heading">1. Conceptual Dual-Lane (SVG)</div>
              ) : null}
              <div className="tb-stack">
                <section className="tb-section">
                  <div className="tb-section-head">
                    <div>
                      <h2 id="otel-conceptual-architecture" className="tb-section-title">
                        1. Conceptual Architecture — Bounded Contexts &amp; Dual-Lane Telemetry
                      </h2>
                      <span className="tb-section-sub">
                        Fail-closed write-ahead audit stays strictly separate from best-effort async OTLP traces
                      </span>
                    </div>
                    <span className="tb-mono tb-muted">6 nodes · 6 edges</span>
                  </div>

                  <div className="tb-svg-stage">
                    <svg
                      viewBox="0 0 980 280"
                      className="tb-svg"
                      role="img"
                      aria-label="Monochrome dual-lane OpenTelemetry trace architecture diagram"
                    >
                      <defs>
                        <marker id="otel-arr" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto">
                          <path d="M 0 1 L 10 5 L 0 9 z" fill="currentColor" />
                        </marker>
                      </defs>

                      <g fill="var(--tb-paper)" stroke="var(--tb-ink)" strokeWidth="1.5">
                        {/* Top row */}
                        <rect x="20" y="26" width="195" height="80" rx="6" />
                        <rect x="275" y="26" width="215" height="80" rx="6" />
                        <rect x="550" y="26" width="205" height="80" rx="6" />
                        <rect x="805" y="26" width="155" height="80" rx="6" />
                        {/* Bottom row: double frame audit + dashed async OTLP receiver */}
                        <rect x="275" y="168" width="215" height="82" rx="6" />
                        <rect x="280" y="173" width="205" height="72" rx="4" strokeWidth="1" />
                        <rect x="550" y="168" width="205" height="82" rx="6" strokeDasharray="5 3" />
                      </g>

                      <g fill="var(--tb-ink)" fontFamily="ui-sans-serif, system-ui, sans-serif" fontSize="11.5">
                        <text x="32" y="46" fontFamily="monospace" fontSize="10" fontWeight="700">[ACTOR]</text>
                        <text x="32" y="64" fontWeight="700">Operator / Agent</text>
                        <text x="32" y="81" fontSize="10.5" fill="var(--tb-muted)">Runs task with traceparent;</text>
                        <text x="32" y="95" fontSize="10.5" fill="var(--tb-muted)">strips secrets before egress</text>

                        <text x="287" y="46" fontFamily="monospace" fontSize="10" fontWeight="700">[SERVICE · ORIGIN]</text>
                        <text x="287" y="64" fontWeight="700">Repo Service / Worker</text>
                        <text x="287" y="81" fontSize="10.5" fill="var(--tb-muted)">Sets repo.id + service.name;</text>
                        <text x="287" y="95" fontSize="10.5" fill="var(--tb-muted)">propagates parentSpanId</text>

                        <text x="562" y="46" fontFamily="monospace" fontSize="10" fontWeight="700">[RECEIVER · STDLIB]</text>
                        <text x="562" y="64" fontWeight="700">HoloTopo POST /v1/traces</text>
                        <text x="562" y="81" fontSize="10.5" fill="var(--tb-muted)">Native OTLP/HTTP JSON;</text>
                        <text x="562" y="95" fontSize="10.5" fill="var(--tb-muted)">never blocked by 3 AM lock</text>

                        <text x="817" y="46" fontFamily="monospace" fontSize="10" fontWeight="700">[3D VIEW]</text>
                        <text x="817" y="64" fontWeight="700">Trace Theatre</text>
                        <text x="817" y="81" fontSize="10.5" fill="var(--tb-muted)">Comet arcs &amp; Sacred</text>
                        <text x="817" y="95" fontSize="10.5" fill="var(--tb-muted)">Red strictly on ERROR</text>

                        <text x="291" y="191" fontFamily="monospace" fontSize="10" fontWeight="700">[AUDIT · FAIL-CLOSED]</text>
                        <text x="291" y="209" fontWeight="700">Write-Ahead Intent Ledger</text>
                        <text x="291" y="226" fontSize="10.5" fill="var(--tb-muted)">SQLite WAL BEGIN IMMEDIATE;</text>
                        <text x="291" y="240" fontSize="10.5" fill="var(--tb-muted)">halts mutation on 423 / 403</text>

                        <text x="562" y="191" fontFamily="monospace" fontSize="10" fontWeight="700">[STORE · BEST-EFFORT]</text>
                        <text x="562" y="209" fontWeight="700">SQLite otel_spans Ring</text>
                        <text x="562" y="226" fontSize="10.5" fill="var(--tb-muted)">FIFO cap (2000 spans); outage</text>
                        <text x="562" y="240" fontSize="10.5" fill="var(--tb-muted)">drops spans, never blocks work</text>
                      </g>

                      <g stroke="var(--tb-ink)" strokeWidth="1.4" fill="none" markerEnd="url(#otel-arr)">
                        <line x1="215" y1="66" x2="273" y2="66" />
                        <line x1="382" y1="106" x2="382" y2="166" />
                        <line x1="490" y1="66" x2="548" y2="66" strokeDasharray="5 3" />
                        <line x1="652" y1="106" x2="652" y2="166" strokeDasharray="5 3" />
                        <line x1="755" y1="66" x2="803" y2="66" />
                        <line x1="755" y1="206" x2="880" y2="108" strokeDasharray="5 3" />
                      </g>
                    </svg>
                  </div>

                  <div className="tb-legend">
                    <div className="tb-legend-items tb-mono">
                      <span>Solid arrow = synchronous / fail-closed</span>
                      <span>Dashed arrow = async best-effort / OTLP export</span>
                      <span>Double frame = fail-closed audit lane</span>
                      <span>Dashed box = bounded OTLP ring buffer</span>
                    </div>
                  </div>
                  <details className="tb-disclosure">
                    <summary>View monochrome Mermaid source (OTel Dual-Lane)</summary>
                    <pre className="tb-copy-pre">{OTEL_MERMAID}</pre>
                  </details>
                </section>
              </div>
            </div>
          ) : null}

          {tab === 'contract' || printingAll ? (
            <div className="tb-tabpanel" role="tabpanel" data-tab-panel="contract">
              {printingAll ? (
                <div className="tb-print-tab-heading">2. Wire Contract &amp; Pin-to-Peak</div>
              ) : null}
              <div className="tb-stack">
                <section className="tb-section">
                  <div className="tb-section-head">
                    <h2 id="otel-env-wiring" className="tb-section-title">
                      1. Three-Env-Var Drop-In Wiring (Any OTel SDK)
                    </h2>
                    <button
                      type="button"
                      className="tb-btn tb-no-print"
                      onClick={() => copyText('env', ENV_WIRING)}
                    >
                      {copiedKey === 'env' ? 'Copied' : 'Copy Env Vars'}
                    </button>
                  </div>
                  <pre className="tb-copy-pre">{ENV_WIRING}</pre>
                  {copiedKey === 'env' ? (
                    <div className="tb-copy-feedback">
                      Copied — export in your service shell before launching; spans land at POST /v1/traces.
                    </div>
                  ) : null}
                </section>

                <section className="tb-section">
                  <div className="tb-section-head">
                    <h2 id="otel-pin-to-peak" className="tb-section-title">
                      2. Pin-to-Peak Resolution Order &amp; HTTP Routes
                    </h2>
                    <span className="tb-section-sub">
                      Zero guessed peaks — unmatched services stay explicit with repoId: null
                    </span>
                  </div>
                  <div className="tb-table-wrap">
                    <table className="tb-table">
                      <thead>
                        <tr>
                          <th>Priority</th>
                          <th>OTLP Attribute</th>
                          <th>Example</th>
                          <th>Mapped 3D Peak</th>
                        </tr>
                      </thead>
                      <tbody>
                        <tr>
                          <td className="tb-mono"><strong>1</strong></td>
                          <td className="tb-mono">repo.id</td>
                          <td className="tb-mono">&quot;acme-orchestrator&quot;</td>
                          <td>Pins directly to <code>acme-orchestrator</code> peak</td>
                        </tr>
                        <tr>
                          <td className="tb-mono"><strong>2</strong></td>
                          <td className="tb-mono">resource_key</td>
                          <td className="tb-mono">&quot;repo:acme/acme-telemetry-bus/main&quot;</td>
                          <td>Extracts <code>acme-telemetry-bus</code> peak</td>
                        </tr>
                        <tr>
                          <td className="tb-mono"><strong>3</strong></td>
                          <td className="tb-mono">service.name</td>
                          <td className="tb-mono">&quot;acme-storefront&quot;</td>
                          <td>Matches workspace repo slug <code>acme-storefront</code></td>
                        </tr>
                        <tr>
                          <td className="tb-mono"><strong>4</strong></td>
                          <td className="tb-mono">Unmatched service</td>
                          <td className="tb-mono">&quot;external-worker&quot;</td>
                          <td>Stored in OTel tab with <code>repoId: null</code> (no fake mapping)</td>
                        </tr>
                      </tbody>
                    </table>
                  </div>
                </section>
              </div>
            </div>
          ) : null}

          {tab === 'smoke' || printingAll ? (
            <div className="tb-tabpanel" role="tabpanel" data-tab-panel="smoke">
              {printingAll ? (
                <div className="tb-print-tab-heading">3. Smoke Tests &amp; Specimens</div>
              ) : null}
              <div className="tb-stack">
                <section className="tb-section">
                  <div className="tb-section-head">
                    <div>
                      <h2 id="otel-smoke-test" className="tb-section-title">
                        1. Zero-Dependency OTLP Smoke Test
                      </h2>
                      <span className="tb-section-sub">
                        Sends a real OTLP/HTTP JSON span directly to http://127.0.0.1:8896/v1/traces
                      </span>
                    </div>
                    <div className="tb-controls tb-no-print">
                      <div className="tb-segmented" role="group" aria-label="Smoke test language">
                        <button
                          type="button"
                          className={`tb-seg-btn${sdkLang === 'curl' ? ' tb-seg-btn-active' : ''}`}
                          onClick={() => setSdkLang('curl')}
                        >
                          curl (Parent → Error Child)
                        </button>
                        <button
                          type="button"
                          className={`tb-seg-btn${sdkLang === 'python' ? ' tb-seg-btn-active' : ''}`}
                          onClick={() => setSdkLang('python')}
                        >
                          Python stdlib
                        </button>
                        <button
                          type="button"
                          className={`tb-seg-btn${sdkLang === 'node' ? ' tb-seg-btn-active' : ''}`}
                          onClick={() => setSdkLang('node')}
                        >
                          Node fetch
                        </button>
                      </div>
                      <button
                        type="button"
                        className="tb-btn tb-btn-solid"
                        data-testid="otel-copy-smoke"
                        onClick={() => copyText('smoke', activeSnippet)}
                      >
                        {copiedKey === 'smoke' ? 'Copied' : 'Copy Smoke Test'}
                      </button>
                    </div>
                  </div>
                  <pre className="tb-copy-pre">{activeSnippet}</pre>
                  {copiedKey === 'smoke' ? (
                    <div className="tb-copy-feedback">
                      Copied — run while <code>python3 holotopo.py</code> is active, then press Key 6 in the cockpit to watch the comet hop.
                    </div>
                  ) : null}
                </section>

                <section className="tb-section">
                  <div className="tb-section-head">
                    <h2 id="otel-specimens" className="tb-section-title">
                      2. Executable Specimens &amp; Negative Controls
                    </h2>
                    <span className="tb-section-sub">
                      Pass criteria enforced by backend/tests/test_backend.py
                    </span>
                  </div>
                  <div className="tb-three-col">
                    <article className="tb-card">
                      <div className="tb-card-head">
                        <h3 id="otel-specimen-cross-repo" className="tb-card-title">
                          Specimen 01 · Cross-Repo Chain
                        </h3>
                        <span className="tb-tag tb-tag-solid">PASS</span>
                      </div>
                      <p style={{ margin: 0 }}>
                        Parent span on <code>acme-storefront</code> (<code>code: 1 OK</code>) links via <code>parentSpanId</code> to child on <code>acme-telemetry-bus</code>, animating a directional comet arc across Tier 0 ghost filaments, Tier 1 Trace Ribbon, and Key 6 Trace Theatre.
                      </p>
                    </article>

                    <article className="tb-card">
                      <div className="tb-card-head">
                        <h3 id="otel-specimen-sacred-red" className="tb-card-title">
                          Specimen 02 · Earned Sacred Red
                        </h3>
                        <span className="tb-tag tb-tag-solid">PASS</span>
                      </div>
                      <p style={{ margin: 0 }}>
                        Span with <code>status.code = 2</code> (<code>ERROR</code>) elevates <code>errorSpans</code> and activates Sacred Red (<code>#e5484d</code>) on its mapped peak without false alarms on healthy neighbors.
                      </p>
                    </article>

                    <article className="tb-card tb-card-dashed">
                      <div className="tb-card-head">
                        <h3 id="otel-specimen-3am-safety" className="tb-card-title">
                          Specimen 03 · 3 AM Passive Safety
                        </h3>
                        <span className="tb-tag">NEGATIVE CONTROL</span>
                      </div>
                      <p style={{ margin: 0 }}>
                        Under <code>3 AM</code> lock, operator mutations return <code>HTTP 423</code> while passive <code>POST /v1/traces</code> still returns <code>HTTP 200</code> so telemetry never drops during late-night triage.
                      </p>
                    </article>
                  </div>
                </section>
              </div>
            </div>
          ) : null}

          {tab === 'validator' || printingAll ? (
            <div className="tb-tabpanel" role="tabpanel" data-tab-panel="validator">
              {printingAll ? (
                <div className="tb-print-tab-heading">4. Live OTLP Validator (In-Browser)</div>
              ) : null}
              <div className="tb-stack" data-testid="otel-validator-panel">
                <section className="tb-section">
                  <div className="tb-section-head">
                    <div>
                      <h2 id="otel-live-validator" className="tb-section-title">
                        Paste Any OTLP/HTTP JSON Trace — Live In-Browser Pin-to-Peak &amp; Secret Check
                      </h2>
                      <span className="tb-section-sub">
                        100% client-side (zero bytes leave your browser) — matches backend/otel.py resolution rules
                      </span>
                    </div>
                    <div className="tb-controls tb-no-print">
                      <button
                        type="button"
                        className="tb-btn"
                        data-testid="otel-load-clean-sample"
                        onClick={() => {
                          setValidatorInput(VALIDATOR_CLEAN_SAMPLE);
                          trackClarityEvent('otel:validate-clean-sample');
                        }}
                      >
                        Load Cross-Repo Sample
                      </button>
                      <button
                        type="button"
                        className="tb-btn"
                        data-testid="otel-load-leak-sample"
                        onClick={() => {
                          setValidatorInput(VALIDATOR_LEAK_SAMPLE);
                          trackClarityEvent('otel:validate-leak-sample');
                        }}
                      >
                        Load Secret-Leak Control
                      </button>
                      <button
                        type="button"
                        className="tb-btn"
                        onClick={() => setValidatorInput('')}
                      >
                        Clear
                      </button>
                    </div>
                  </div>

                  <div className="tb-section-body tb-stack">
                    <textarea
                      className="tb-textarea"
                      rows={11}
                      spellCheck={false}
                      aria-label="OTLP/HTTP JSON payload to validate"
                      data-testid="otel-validator-textarea"
                      value={validatorInput}
                      onChange={(e) => {
                        setValidatorInput(e.target.value);
                        trackClarityEvent('otel:validate-custom-edit');
                      }}
                      placeholder='Paste standard OTLP/HTTP JSON: { "resourceSpans": [...] }'
                    />

                    <div className="tb-anchor-bar" data-testid="otel-validator-verdict">
                      {validation.error ? (
                        <>
                          <p className="tb-anchor-text">
                            <strong>PARSE STATUS:</strong> {validation.error}
                          </p>
                          <span className="tb-tag tb-tag-dashed">INVALID OTLP JSON</span>
                        </>
                      ) : validation.hygieneHits > 0 ? (
                        <>
                          <p className="tb-anchor-text">
                            <strong>HYGIENE WARNING:</strong> Parsed {validation.spans.length} span(s), but caught{' '}
                            <strong>{validation.hygieneHits} sensitive header/credential attribute(s)</strong>. Strip secrets before exporting to <code>POST /v1/traces</code>.
                          </p>
                          <span className="tb-tag tb-tag-solid">SCRUB BEFORE EXPORT</span>
                        </>
                      ) : (
                        <>
                          <p className="tb-anchor-text">
                            <strong>READY FOR POST /v1/traces:</strong> {validation.spans.length} valid span(s) ·{' '}
                            {validation.crossRepoHops} cross-repo Trace Theatre comet hop(s) ·{' '}
                            {validation.errorSpans} Sacred Red error trigger(s) · 0 secret hygiene warnings.
                          </p>
                          <span className="tb-tag tb-tag-solid">PASS · ZERO LEAKS</span>
                        </>
                      )}
                    </div>

                    {validation.spans.length > 0 ? (
                      <div className="tb-table-wrap">
                        <table className="tb-table" data-testid="otel-validator-table">
                          <thead>
                            <tr>
                              <th>Span Operation</th>
                              <th>Service</th>
                              <th>Pinned 3D Peak</th>
                              <th>Resolution Rule</th>
                              <th>Status / Sacred Red</th>
                              <th>Duration</th>
                              <th>Secret Hygiene</th>
                            </tr>
                          </thead>
                          <tbody>
                            {validation.spans.map((row, idx) => (
                              <tr key={`${row.spanId}-${idx}`}>
                                <td className="tb-mono">
                                  <strong>{row.operation}</strong>
                                  {row.parentSpanId ? (
                                    <div className="tb-muted" style={{ fontSize: 11 }}>
                                      parent: {row.parentSpanId.slice(0, 8)}
                                    </div>
                                  ) : null}
                                </td>
                                <td className="tb-mono">{row.serviceName}</td>
                                <td className="tb-mono">
                                  {row.pinnedPeak ? (
                                    <span className="tb-tag">{row.pinnedPeak}</span>
                                  ) : (
                                    <span className="tb-tag tb-tag-dashed">null (unmapped)</span>
                                  )}
                                </td>
                                <td className="tb-mono">{row.resolutionSource}</td>
                                <td className="tb-mono">
                                  {row.sacredRed ? (
                                    <span className="tb-tag tb-tag-solid">ERROR · SACRED RED</span>
                                  ) : (
                                    <span className="tb-tag">{row.statusCode}</span>
                                  )}
                                </td>
                                <td className="tb-mono">
                                  {row.durationMs !== null ? `${row.durationMs} ms` : '—'}
                                </td>
                                <td className="tb-mono">
                                  {row.hygieneFlags.length > 0 ? (
                                    <span className="tb-tag tb-tag-solid">
                                      FLAG: {row.hygieneFlags.join('; ')}
                                    </span>
                                  ) : (
                                    <span>CLEAN</span>
                                  )}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    ) : null}
                  </div>
                </section>
              </div>
            </div>
          ) : null}
        </div>
      </div>
    </main>
  );
}
