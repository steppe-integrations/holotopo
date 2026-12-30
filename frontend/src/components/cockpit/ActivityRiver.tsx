import { useState } from 'react';
import type { HudState, RiverDetent, RiverTab } from '../../types';
import { formatSpeed } from '../../utils/traceTheatre';
import type { TracePlaybackSpeed, TraceTheatreHop } from '../../utils/traceTheatre';
import { TraceDeck } from './TraceDeck';
import { TripartiteFlow, WorkstreamsPanel } from './TripartiteFlow';

interface ActivityRiverProps {
  state: HudState | null;
  online: boolean;
  activeTab: RiverTab;
  detent: RiverDetent;
  selectedRepoId: string | null;
  traceActive: boolean;
  traceHops: TraceTheatreHop[];
  traceStepIndex: number;
  tracePaused: boolean;
  traceSpeed: TracePlaybackSpeed;
  onSetTab: (tab: RiverTab) => void;
  onSetDetent: (detent: RiverDetent) => void;
  onFocusRepo: (repoId: string, focusRuleId?: string) => void;
  onInspectFromTrace: (repoId: string) => void;
}

const ALL_TABS: Array<{ id: RiverTab; label: string; moduleKey?: string }> = [
  { id: 'river', label: 'River' },
  { id: 'flow', label: 'Crew & Flow', moduleKey: 'crew-progress-flow' },
  { id: 'workstreams', label: 'Workstreams', moduleKey: 'crew-progress-flow' },
  { id: 'otel', label: 'OTel Traces', moduleKey: 'trace-theatre-otel' },
  { id: 'snapshots', label: 'Snapshots' },
  { id: 'ontology', label: 'Ontology' },
  { id: 'laps', label: 'Laps' },
];

const DETENTS: Array<{ id: RiverDetent; label: string }> = [
  { id: 'compact', label: 'Compact' },
  { id: 'std', label: 'Std' },
  { id: 'tall', label: 'Tall' },
];

const OTLP_QUICKWIRE = 'OTEL_EXPORTER_OTLP_TRACES_ENDPOINT=http://127.0.0.1:8896/v1/traces';

function sourceBadgeLabel(source: string): string {
  if (source === 'internal_scan') return 'SCAN';
  return 'OTLP';
}

export function ActivityRiver({
  state,
  online,
  activeTab,
  detent,
  selectedRepoId,
  traceActive,
  traceHops,
  traceStepIndex,
  tracePaused,
  traceSpeed,
  onSetTab,
  onSetDetent,
  onFocusRepo,
  onInspectFromTrace,
}: ActivityRiverProps) {
  const [copiedOtlp, setCopiedOtlp] = useState<boolean>(false);

  const snapshots = state?.snapshots ?? [];
  const gitTraceHops = state?.traceHops ?? [];
  const otel = state?.otel ?? null;
  const pf = state?.progressFeed ?? null;
  const modules = state?.modules;

  const visibleTabs = ALL_TABS.filter((tab) => !tab.moduleKey || modules?.[tab.moduleKey] !== false);

  const safeTraceIdx =
    traceHops.length > 0 ? Math.max(0, Math.min(traceHops.length - 1, traceStepIndex)) : 0;
  const activeTraceHop = traceHops[safeTraceIdx] ?? null;

  const renderSnapshotsSvg = () => {
    const chartW = 760;
    const chartH = detent === 'tall' ? 210 : detent === 'compact' ? 36 : 126;
    const padL = 42;
    const padR = 24;
    const padT = 16;
    const padB = detent === 'compact' ? 6 : 24;
    const plotW = chartW - padL - padR;
    const plotH = Math.max(20, chartH - padT - padB);

    const pts = snapshots.map((s, idx) => {
      const x =
        snapshots.length === 1
          ? padL + plotW / 2
          : padL + (idx * plotW) / Math.max(1, snapshots.length - 1);
      const pct = Math.max(0, Math.min(100, s.overallHealthPct));
      const y = padT + plotH - (pct / 100) * plotH;
      return { x, y, pct, s };
    });

    const polyline = pts.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');

    return (
      <svg
        data-testid="snapshot-trend-svg"
        viewBox={`0 0 ${chartW} ${chartH}`}
        width="100%"
        height={chartH}
        role="img"
        aria-label="Snapshot Health Trend"
      >
        {[100, 50, 0].map((tick) => {
          const y = padT + plotH - (tick / 100) * plotH;
          return (
            <g key={tick}>
              <line
                x1={padL}
                y1={y}
                x2={chartW - padR}
                y2={y}
                stroke="var(--line-0)"
                strokeDasharray={tick === 0 ? undefined : '3 3'}
              />
              {detent !== 'compact' && (
                <text
                  x={padL - 6}
                  y={y + 3}
                  textAnchor="end"
                  fill="var(--ink-2)"
                  fontSize="9.5"
                  fontFamily="var(--font-mono)"
                >
                  {tick}%
                </text>
              )}
            </g>
          );
        })}

        {pts.length > 1 && (
          <polyline
            fill="none"
            stroke="var(--cyan)"
            strokeWidth="2.2"
            strokeLinejoin="round"
            points={polyline}
          />
        )}

        {pts.map((pt) => (
          <g key={pt.s.id}>
            <circle
              data-testid="snapshot-point"
              cx={pt.x}
              cy={pt.y}
              r="5"
              fill="var(--cyan)"
              stroke="var(--bg-1)"
              strokeWidth="1.8"
            >
              <title>
                #{pt.s.id} {pt.s.label}: {pt.pct}% ({pt.s.passingGuardrails}/{pt.s.totalGuardrails})
              </title>
            </circle>
            {detent !== 'compact' && (
              <>
                <text
                  x={pt.x}
                  y={Math.max(11, pt.y - 8)}
                  textAnchor="middle"
                  fill="var(--ink-0)"
                  fontSize="10"
                  fontWeight="700"
                  fontFamily="var(--font-mono)"
                >
                  {pt.pct}%
                </text>
                <text
                  x={pt.x}
                  y={chartH - 6}
                  textAnchor="middle"
                  fill="var(--ink-2)"
                  fontSize="9"
                  fontFamily="var(--font-mono)"
                >
                  #{pt.s.id} {pt.s.label.slice(0, 14)}
                </text>
              </>
            )}
          </g>
        ))}
      </svg>
    );
  };

  const renderOtelTab = () => {
    if (!otel) return null;
    const spans = otel.recentSpans;
    const maxDur = Math.max(1, ...spans.map((s) => s.durationMs));

    return (
      <div className="form-stack" data-testid="otel-waterfall-panel">
        <div className="quickwire-bar">
          <div className="row-between" style={{ gap: 8, flexWrap: 'wrap' }}>
            <div className="chip-row" style={{ alignItems: 'center' }}>
              <span className="pill pill-cyan">OTLP/HTTP JSON · POST /v1/traces</span>
              <code className="mono small" style={{ color: 'var(--ink-0)' }}>
                {OTLP_QUICKWIRE}
              </code>
              <button
                type="button"
                className="ctrl-btn"
                onClick={() => {
                  void navigator.clipboard?.writeText(OTLP_QUICKWIRE);
                  setCopiedOtlp(true);
                  window.setTimeout(() => setCopiedOtlp(false), 2400);
                }}
              >
                {copiedOtlp ? 'Copied — paste into your terminal' : 'Copy'}
              </button>
            </div>
            <div className="chip-row">
              <span className="pill">{otel.totalSpans} spans</span>
              <span className="pill">{otel.activeTraceCount} traces</span>
              {otel.totalSpans > 0 && otel.p95DurationMs != null && (
                <span className="pill">p95 {Math.round(otel.p95DurationMs)}ms</span>
              )}
              {otel.errorSpans > 0 && (
                <span className="pill pill-breach">{otel.errorSpans} ERROR</span>
              )}
            </div>
          </div>
        </div>

        {spans.length === 0 ? (
          <div className="muted small">
            No OpenTelemetry spans ingested yet. Send OTLP/HTTP JSON to{' '}
            <span className="mono">POST /v1/traces</span> (or take a snapshot) to stream live traces
            here and into <span className="mono">6 Trace</span>.
          </div>
        ) : (
          <div className="otel-span-list">
            {spans.slice(0, detent === 'compact' ? 3 : 24).map((span) => {
              const isErr = span.statusCode === 'ERROR';
              const barPct = Math.max(4, Math.min(100, (span.durationMs / maxDur) * 100));
              const isClickable = Boolean(span.repoId);

              return (
                <div
                  key={`${span.traceId}-${span.spanId}-${String(span.id)}`}
                  data-testid="otel-span-row"
                  className={`otel-span-row ${isErr ? 'is-error' : ''} ${
                    isClickable ? 'is-clickable' : ''
                  }`}
                  onClick={() => {
                    if (span.repoId) onFocusRepo(span.repoId);
                  }}
                  role={isClickable ? 'button' : undefined}
                  tabIndex={isClickable ? 0 : undefined}
                  onKeyDown={(e) => {
                    if (isClickable && (e.key === 'Enter' || e.key === ' ')) {
                      e.preventDefault();
                      if (span.repoId) onFocusRepo(span.repoId);
                    }
                  }}
                >
                  <span className="mono muted" style={{ fontSize: 10 }}>
                    {span.traceId.slice(0, 8)}
                  </span>
                  <span className="mono" style={{ fontWeight: 700, fontSize: 11 }}>
                    {span.repoId ?? span.serviceName}
                  </span>
                  <span
                    className="mono"
                    style={{
                      fontSize: 11,
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                      whiteSpace: 'nowrap',
                    }}
                    title={span.operation}
                  >
                    {span.parentSpanId ? '↳ ' : ''}
                    {span.operation}
                  </span>
                  <div className="otel-dur-track">
                    <div
                      className={`otel-dur-fill ${isErr ? 'is-error' : ''}`}
                      style={{ width: `${barPct}%` }}
                    />
                  </div>
                  <span className="mono small" style={{ textAlign: 'right' }}>
                    {Math.round(span.durationMs)}ms
                  </span>
                  <span
                    className={`pill ${
                      isErr ? 'pill-breach' : span.statusCode === 'OK' ? 'pill-ok' : ''
                    }`}
                  >
                    {span.statusCode}
                  </span>
                  <span className="pill">{sourceBadgeLabel(span.source)}</span>
                </div>
              );
            })}
          </div>
        )}
      </div>
    );
  };

  return (
    <section
      className="river-dock"
      data-testid="activity-river"
      aria-label={traceActive ? 'Trace Deck' : 'Activity River Observatory'}
    >
      <div className="river-header">
        <div className="river-header-left">
          {traceActive ? (
            <>
              <span className="stage-label" style={{ color: '#e4b165' }}>
                TRACE DECK
              </span>
              <span
                className={`pill trace-hop-pill ${
                  activeTraceHop?.severity === 'error' ? 'pill-breach' : 'pill-warn'
                }`}
                data-testid="trace-hop-pill"
                style={{ maxWidth: 460 }}
              >
                {activeTraceHop
                  ? `${activeTraceHop.isOtel ? 'OTEL TRACE' : 'TRACE DECK'} · HOP ${
                      safeTraceIdx + 1
                    } / ${traceHops.length} · ${tracePaused ? 'PAUSED' : 'PLAYING'} · ${formatSpeed(
                      traceSpeed
                    )}`
                  : 'TRACE DECK · 0 HOPS'}
              </span>
            </>
          ) : (
            <>
              <span className="stage-label">ACTIVITY RIVER</span>
              <div className="river-tabs" role="tablist">
                {visibleTabs.map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={activeTab === tab.id}
                    data-testid={`river-tab-${tab.id}`}
                    className={`river-tab-btn ${activeTab === tab.id ? 'active' : ''}`}
                    onClick={() => onSetTab(tab.id)}
                  >
                    {tab.label}
                    {tab.id === 'flow' && online && pf?.connected ? ` (${pf.agents.length})` : ''}
                    {tab.id === 'workstreams' && online && pf?.connected
                      ? ` (${pf.pct ?? 0}%)`
                      : ''}
                    {tab.id === 'otel' && online && otel ? ` (${otel.totalSpans})` : ''}
                    {tab.id === 'snapshots' && online && state ? ` (${state.snapshots.length})` : ''}
                    {tab.id === 'laps' && online && state
                      ? ` (${state.portfolio.lapsPassed ?? 0}/${state.portfolio.lapsTotal ?? 3})`
                      : ''}
                  </button>
                ))}
              </div>
            </>
          )}
        </div>

        <div className="river-tabs" role="group" aria-label="Dock height">
          {DETENTS.map((d) => (
            <button
              key={d.id}
              type="button"
              data-testid={`detent-${d.id}`}
              className={`detent-btn ${detent === d.id ? 'active' : ''}`}
              onClick={() => onSetDetent(d.id)}
            >
              {d.label}
            </button>
          ))}
        </div>
      </div>

      {traceActive && online && state ? (
        <TraceDeck
          hops={traceHops}
          stepIndex={safeTraceIdx}
          onInspectRepo={onInspectFromTrace}
        />
      ) : (
        <div className="river-body">
          {!online || !state ? (
            <div className="muted mono small">
              Activity River awaiting telemetry — unverified history shown honestly as ctx ?.
            </div>
          ) : activeTab === 'river' ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 7 }}>
              {gitTraceHops.length > 0 && detent !== 'compact' && (
                <svg
                  data-testid="river-timeline-svg"
                  viewBox="0 0 820 34"
                  width="100%"
                  height="34"
                  role="img"
                  aria-label="Chronological commit and milestone activity river"
                >
                  <line x1="12" y1="17" x2="808" y2="17" stroke="var(--line-1)" strokeWidth="1.5" />
                  {gitTraceHops.slice(0, 24).map((hop, idx, arr) => {
                    const x =
                      arr.length === 1
                        ? 410
                        : 20 + (idx * 780) / Math.max(1, arr.length - 1);
                    const isFault = hop.severity === 'critical' || hop.kind === 'fault';
                    const fill = isFault
                      ? '#e5484d'
                      : hop.isMilestone
                      ? '#34a87e'
                      : '#38a3c7';
                    return (
                      <g
                        key={hop.id}
                        style={{ cursor: 'pointer' }}
                        onClick={() => onFocusRepo(hop.repoId)}
                      >
                        {hop.isMilestone ? (
                          <polygon
                            points={`${x},9 ${x + 7},17 ${x},25 ${x - 7},17`}
                            fill={fill}
                            stroke="var(--bg-1)"
                            strokeWidth="1.2"
                          >
                            <title>{`${hop.repoId}: ${hop.label}`}</title>
                          </polygon>
                        ) : (
                          <circle
                            cx={x}
                            cy={17}
                            r="4.2"
                            fill={fill}
                            stroke="var(--bg-1)"
                            strokeWidth="1.2"
                          >
                            <title>{`${hop.repoId}: ${hop.label}`}</title>
                          </circle>
                        )}
                      </g>
                    );
                  })}
                </svg>
              )}
              <div className="river-events">
                {gitTraceHops.length === 0 ? (
                  <span className="muted small">
                    No recent commit hops recorded yet (awaiting chronological trace stream).
                  </span>
                ) : (
                  [...gitTraceHops]
                    .reverse()
                    .slice(0, detent === 'compact' ? 6 : 18)
                    .map((hop) => {
                      const isSel = hop.repoId === selectedRepoId;
                      const isFault = hop.severity === 'critical' || hop.kind === 'fault';
                      return (
                        <button
                          key={hop.id}
                          type="button"
                          className={`river-event-chip ${isSel ? 'is-selected-repo' : ''}`}
                          onClick={() => onFocusRepo(hop.repoId)}
                          title={`${hop.timestamp} · ${hop.repoId} · ${hop.label}`}
                        >
                          <span
                            className={`dot ${
                              isFault
                                ? 'dot-sacred'
                                : hop.isMilestone
                                ? 'dot-emerald'
                                : 'dot-cyan'
                            }`}
                            style={{ flexShrink: 0 }}
                          />
                          <span
                            className="mono"
                            style={{ fontWeight: 700, whiteSpace: 'nowrap', flexShrink: 0 }}
                          >
                            {hop.repoId}
                          </span>
                          <span
                            className="muted"
                            style={{
                              overflow: 'hidden',
                              textOverflow: 'ellipsis',
                              whiteSpace: 'nowrap',
                            }}
                          >
                            {hop.label}
                          </span>
                        </button>
                      );
                    })
                )}
              </div>
            </div>
          ) : activeTab === 'flow' ? (
            <TripartiteFlow
              progressFeed={pf}
              online={online}
              detent={detent}
              onFocusRepo={(repoId) => onFocusRepo(repoId)}
            />
          ) : activeTab === 'workstreams' ? (
            <WorkstreamsPanel
              progressFeed={pf}
              online={online}
              detent={detent}
              onFocusRepo={(repoId) => onFocusRepo(repoId)}
            />
          ) : activeTab === 'otel' ? (
            renderOtelTab()
          ) : activeTab === 'snapshots' ? (
            <div>{renderSnapshotsSvg()}</div>
          ) : activeTab === 'ontology' ? (
            <div className="river-ontology-grid">
              {state.ontologyCoverage.map((item) => {
                const pct = Math.max(0, Math.min(100, item.coveragePct));
                return (
                  <div key={item.id} className="river-ont-card">
                    <div className="row-between">
                      <strong style={{ fontSize: 11.5 }}>{item.intuitivePractice}</strong>
                      <span className="mono" style={{ fontWeight: 700 }}>
                        {pct}%
                      </span>
                    </div>
                    <div className="row-between">
                      <span className="pill pill-cyan">{item.ontologyAxis}</span>
                      <span className="muted mono" style={{ fontSize: 10 }}>
                        {item.matchedRepoCount}/{item.totalRepos} repos · {item.evidenceCount} hits
                      </span>
                    </div>
                    <svg viewBox="0 0 220 8" width="100%" height="8" aria-hidden="true">
                      <rect x="0" y="1" width="220" height="6" rx="2" fill="var(--bg-0)" />
                      <rect
                        x="0"
                        y="1"
                        width={Math.max(pct > 0 ? 6 : 0, (pct / 100) * 220)}
                        height="6"
                        rx="2"
                        fill={pct >= 40 ? 'var(--emerald)' : 'var(--cyan)'}
                      />
                    </svg>
                    <div className="chip-row">
                      {item.matchedRepos.map((repoId) => (
                        <button
                          key={repoId}
                          type="button"
                          className="repo-chip"
                          onClick={() => onFocusRepo(repoId, item.id)}
                        >
                          {repoId}
                        </button>
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="river-laps-grid">
              {state.laps.map((lap) => {
                const targetRepos = Array.from(
                  new Set(lap.criteria.map((c) => c.repo).filter((r): r is string => Boolean(r)))
                );
                return (
                  <div
                    key={lap.id}
                    data-testid={`lap-card-${lap.id}`}
                    className={`lap-card ${lap.passed ? 'is-passed' : ''}`}
                  >
                    <div className="row-between">
                      <strong style={{ fontSize: 11.5 }}>{lap.title}</strong>
                      <span className={`pill ${lap.passed ? 'pill-ok' : 'pill-warn'}`}>
                        {lap.passed ? 'PASS' : 'PENDING'}
                      </span>
                    </div>
                    <div className="muted" style={{ fontSize: 10.5 }}>
                      {lap.goal}
                    </div>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
                      {lap.criteria.map((c, idx) => (
                        <div key={idx} style={{ fontSize: 10.5, display: 'flex', gap: 5 }}>
                          <span
                            className="mono"
                            style={{ color: c.passed ? 'var(--emerald)' : 'var(--amber)' }}
                          >
                            {c.passed ? '✓' : '○'}
                          </span>
                          <span>{c.label}</span>
                        </div>
                      ))}
                    </div>
                    {targetRepos.length > 0 && (
                      <div className="chip-row" style={{ marginTop: 'auto' }}>
                        {targetRepos.map((repoId) => (
                          <button
                            key={repoId}
                            type="button"
                            data-testid={`lap-focus-${repoId}`}
                            className="repo-chip"
                            onClick={() => onFocusRepo(repoId)}
                          >
                            Focus {repoId}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </section>
  );
}
