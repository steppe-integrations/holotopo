import { useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import { getFactoryZone } from '../../engine/terrainMath';
import type { PileKind } from '../../engine/terrainMath';
import { getClusterPalette } from '../../engine/terrainShaders';
import type {
  AppMode,
  AppView,
  HudState,
  OtelSpan,
  ProgressFeedState,
  QuarantineDiffExport,
  RadarTab,
  RepoTelemetry,
  RuntimeMode,
  VerdictRecord,
} from '../../types';
import { InfoPopover } from './InfoPopover';

interface MicroscopeRailProps {
  state: HudState | null;
  online: boolean;
  runtimeMode: RuntimeMode;
  mode: AppMode;
  readOnlyExternal: boolean;
  mutationsLocked: boolean;
  busyAction: string | null;
  sortedRepos: RepoTelemetry[];
  selectedRepo: RepoTelemetry | null;
  progressFeed: ProgressFeedState | null;
  railMode: 'radar' | 'microscope';
  radarTab: RadarTab;
  focusedPile: PileKind | null;
  focusedRuleId: string | null;
  repoVerdicts: VerdictRecord[];
  repoOtelSpans: OtelSpan[];
  quarantineDiff: QuarantineDiffExport | null;
  onSetRadarTab: (tab: RadarTab) => void;
  onSelectRepo: (repoId: string, focusRuleId?: string) => void;
  onShowRadar: () => void;
  onToggleCloseUp?: () => void;
  onCollapseRail?: () => void;
  onNavigate?: (view: AppView, query?: string) => void;
  onApplyFix: (repoId: string, action: string) => void;
  onQuarantineClone: (repoId: string) => void;
  onQuarantineFix: (repoId: string, action: string) => void;
  onQuarantineDiff: (repoId: string) => void;
  onQuarantineDiscard: (repoId: string) => void;
  onInjectFault: (repoId: string, faultType: string) => void;
  onResolveFault: (
    repoId: string,
    faultType: string,
    workerStopped: boolean,
    rationale: string
  ) => void;
  onRecordVerdict: (params: {
    repoId: string;
    action: string;
    rationale: string;
    supersedesId: number | null;
  }) => Promise<boolean>;
}

const FIX_LABELS: Record<string, string> = {
  clean_venv_leak: 'Clean .venv Leak',
  prune_stale_branches: 'Prune Stale Branches',
  add_repo_essentials: 'Add License & .gitignore',
  declare_tier_header: 'Declare Tier',
  add_ci_workflow: 'Add CI Workflow',
  sync_main_branch: 'Sync main',
};

const VERDICT_ACTIONS = ['archive', 'keep', 'promote', 'consolidate', 'deprecate', 'defer'];
const OTLP_QUICKWIRE = 'OTEL_EXPORTER_OTLP_TRACES_ENDPOINT=http://127.0.0.1:8896/v1/traces';

export function MicroscopeRail({
  state,
  online,
  runtimeMode,
  mode,
  readOnlyExternal,
  mutationsLocked,
  busyAction,
  sortedRepos,
  selectedRepo,
  progressFeed,
  railMode,
  radarTab,
  focusedPile,
  focusedRuleId,
  repoVerdicts,
  repoOtelSpans,
  quarantineDiff,
  onSetRadarTab,
  onSelectRepo,
  onShowRadar,
  onToggleCloseUp,
  onCollapseRail,
  onNavigate,
  onApplyFix,
  onQuarantineClone,
  onQuarantineFix,
  onQuarantineDiff,
  onQuarantineDiscard,
  onInjectFault,
  onResolveFault,
  onRecordVerdict,
}: MicroscopeRailProps) {
  const [workerStopped, setWorkerStopped] = useState<boolean>(false);
  const [faultRationale, setFaultRationale] = useState<string>('');
  const [verdictAction, setVerdictAction] = useState<string>('archive');
  const [supersedesId, setSupersedesId] = useState<string>('');
  const [verdictRationale, setVerdictRationale] = useState<string>('');
  const [copiedCmds, setCopiedCmds] = useState<boolean>(false);
  const [copiedOtlp, setCopiedOtlp] = useState<boolean>(false);

  const repoId = selectedRepo?.id ?? null;

  useEffect(() => {
    setWorkerStopped(false);
    setFaultRationale('');
    setSupersedesId('');
    setVerdictRationale('');
    setCopiedCmds(false);
  }, [repoId]);

  const is3am = mode === '3am';
  const isStaticDemo = runtimeMode === 'static-demo';
  const activeFault = selectedRepo?.activeFaults[0] ?? null;
  const failingGuardrails = selectedRepo?.guardrails.filter((g) => !g.passed) ?? [];
  const quarantineLocked = !online || is3am || isStaticDemo || busyAction !== null;

  const otel = state?.otel ?? null;
  const ontologyCoverage = state?.ontologyCoverage ?? [];
  const laps = state?.laps ?? [];
  const snapshots = state?.snapshots ?? [];

  const handleVerdictSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!selectedRepo || mutationsLocked) return;
    const trimmed = verdictRationale.trim();
    if (!trimmed) return;
    const ok = await onRecordVerdict({
      repoId: selectedRepo.id,
      action: verdictAction,
      rationale: trimmed,
      supersedesId: supersedesId ? Number.parseInt(supersedesId, 10) : null,
    });
    if (ok) {
      setVerdictRationale('');
      setSupersedesId('');
    }
  };

  const renderFaultDrill = () => {
    if (!selectedRepo) return null;
    return (
      <section className="rail-card" aria-label="Fault Drill Controls">
        <div className="section-head">
          <h3 className="section-title">Fault Drill · Lease Fencing</h3>
          {activeFault ? (
            <span className="pill pill-breach">ACTIVE FAULT</span>
          ) : (
            <span className="pill pill-ok">CLEAR</span>
          )}
        </div>

        {activeFault ? (
          <div className="fault-alert-card">
            <div className="row-between">
              <strong className="mono" style={{ color: 'var(--sacred-red)' }}>
                {activeFault.faultType}
              </strong>
              <span className="muted mono small">#{String(activeFault.id)}</span>
            </div>
            <div className="small">
              Lease takeover requires explicit <span className="mono">worker_stopped=true</span> and
              dated rationale.
            </div>
            <div className="form-stack">
              <label className="checkbox-label">
                <input
                  type="checkbox"
                  name="workerStopped"
                  checked={workerStopped}
                  onChange={(e) => setWorkerStopped(e.target.checked)}
                  disabled={mutationsLocked}
                />
                <span>
                  Confirm <span className="mono">worker_stopped</span> precondition
                </span>
              </label>

              <input
                type="text"
                className="input"
                name="faultRationale"
                placeholder="Dated rationale confirming worker stopped..."
                value={faultRationale}
                onChange={(e) => setFaultRationale(e.target.value)}
                disabled={mutationsLocked}
              />

              <button
                type="button"
                className="ctrl-btn is-primary"
                disabled={mutationsLocked}
                onClick={() =>
                  onResolveFault(
                    selectedRepo.id,
                    activeFault.faultType,
                    workerStopped,
                    faultRationale
                  )
                }
              >
                {busyAction === 'fault:resolve' ? 'Resolving…' : 'Resolve Fault'}
              </button>
            </div>
          </div>
        ) : (
          <div className="form-stack">
            <div className="muted small">
              Inject a bounded <span className="mono">stale_lease</span> fault on{' '}
              <span className="mono">{selectedRepo.id}</span> to test Sacred Red &amp; fencing.
            </div>
            <button
              type="button"
              className="ctrl-btn"
              disabled={mutationsLocked}
              onClick={() => onInjectFault(selectedRepo.id, 'stale_lease')}
            >
              {busyAction === 'fault:inject' ? 'Injecting…' : 'Inject Stale Lease'}
            </button>
          </div>
        )}
      </section>
    );
  };

  const renderQuarantineWorkbench = () => {
    if (!selectedRepo) return null;
    const q = selectedRepo.quarantine;
    const diffForRepo =
      quarantineDiff && quarantineDiff.repoId === selectedRepo.id ? quarantineDiff : null;

    if (isStaticDemo) {
      return (
        <section
          className="rail-card"
          data-testid="quarantine-workbench"
          aria-label="Tier-B Quarantine Workbench"
        >
          <div className="section-head">
            <h3 className="section-title">Tier-B Quarantine Workbench</h3>
            <div className="chip-row">
              <InfoPopover topicId="safety" align="right" onOpenFieldGuide={onNavigate} />
              <span className="pill pill-cyan">STATIC REPLAY</span>
            </div>
          </div>
          <div className="muted small">
            In Live Local Mode, <span className="mono">{selectedRepo.id}</span> stays Tier-A
            read-only while Quarantine clones into{' '}
            <span className="mono">sandbox/quarantine/{selectedRepo.id}</span> (
            <span className="mono">--no-hardlinks</span>), runs safe remediations, and exports a
            Tier-C <span className="mono">git diff</span> + apply recipe.
          </div>
          <div className="chip-row">
            <button
              type="button"
              className="ctrl-btn is-primary"
              data-testid="quarantine-clone-btn"
              disabled
              title="Run locally with python3 holotopo.py to enable live Quarantine clones"
            >
              Clone to Quarantine (Live Local)
            </button>
          </div>
        </section>
      );
    }

    return (
      <section
        className="rail-card"
        data-testid="quarantine-workbench"
        aria-label="Tier-B Quarantine Workbench"
      >
        <div className="section-head">
          <h3 className="section-title">Tier-B Quarantine Workbench</h3>
          {q.cloned ? (
            <span className="pill pill-cyan">CLONE ACTIVE</span>
          ) : readOnlyExternal ? (
            <span className="pill pill-warn" data-testid="readonly-assessment-badge">
              TIER A READ-ONLY
            </span>
          ) : (
            <span className="pill">TIER A SOURCE</span>
          )}
        </div>

        {!q.cloned ? (
          <>
            <div className="muted small">
              Clone <span className="mono">{selectedRepo.id}</span> into{' '}
              <span className="mono">sandbox/quarantine/</span> via{' '}
              <span className="mono">--no-hardlinks</span> to test fixes without touching the source
              repo.
            </div>
            <button
              type="button"
              className="ctrl-btn is-primary"
              data-testid="quarantine-clone-btn"
              disabled={quarantineLocked}
              onClick={() => onQuarantineClone(selectedRepo.id)}
            >
              {busyAction === `quarantine:clone:${selectedRepo.id}`
                ? 'Cloning…'
                : 'Clone to Quarantine'}
            </button>
          </>
        ) : (
          <>
            <div className="row-between small">
              <span className="mono muted">
                {q.pathLabel ?? `sandbox/quarantine/${selectedRepo.id}`}
              </span>
              <span className="mono">
                +{q.aheadCommits} commits · {q.dirtyFiles} dirty
              </span>
            </div>

            {failingGuardrails.length > 0 && (
              <div className="chip-row">
                {failingGuardrails.map((g) => {
                  const act = g.remediationAction;
                  if (!act) return null;
                  return (
                    <button
                      key={act}
                      type="button"
                      className="ctrl-btn"
                      data-testid={`quarantine-fix-${act}`}
                      disabled={quarantineLocked}
                      onClick={() => onQuarantineFix(selectedRepo.id, act)}
                    >
                      Q-Fix: {FIX_LABELS[act] ?? g.label}
                    </button>
                  );
                })}
              </div>
            )}

            <div className="chip-row">
              <button
                type="button"
                className="ctrl-btn is-primary"
                data-testid="quarantine-diff-btn"
                disabled={!online || busyAction !== null}
                onClick={() => onQuarantineDiff(selectedRepo.id)}
              >
                {busyAction === `quarantine:diff:${selectedRepo.id}`
                  ? 'Exporting…'
                  : 'Export Tier-C Patch'}
              </button>

              <button
                type="button"
                className="ctrl-btn is-warn"
                data-testid="quarantine-discard-btn"
                disabled={quarantineLocked}
                onClick={() => onQuarantineDiscard(selectedRepo.id)}
              >
                Discard Clone
              </button>
            </div>

            {diffForRepo && (
              <div className="form-stack" data-testid="quarantine-diff-output">
                <div className="row-between">
                  <span className="section-title">Tier-C Patch &amp; Apply Recipe</span>
                  {diffForRepo.recipeCommands.length > 0 && (
                    <button
                      type="button"
                      className="ctrl-btn"
                      onClick={() => {
                        void navigator.clipboard?.writeText(diffForRepo.recipeCommands.join('\n'));
                        setCopiedCmds(true);
                      }}
                    >
                      {copiedCmds ? 'Copied — paste into terminal' : 'Copy Commands'}
                    </button>
                  )}
                </div>
                {diffForRepo.commits.length > 0 && (
                  <div className="muted mono txt-xs">{diffForRepo.commits.join(' · ')}</div>
                )}
                <pre className="diff-box">
                  {diffForRepo.patch || '# No diff yet — apply a Q-Fix above first.'}
                </pre>
                {diffForRepo.recipeCommands.length > 0 && (
                  <pre className="code-snippet">{diffForRepo.recipeCommands.join('\n')}</pre>
                )}
              </div>
            )}
          </>
        )}
      </section>
    );
  };

  const renderAssessmentCard = () => {
    if (!selectedRepo) return null;
    const asmt = selectedRepo.assessment;
    const hasContent =
      asmt.contracts.length > 0 ||
      asmt.registry !== null ||
      asmt.appRegistry !== null ||
      asmt.reviewReportCount > 0 ||
      asmt.governanceDocs.length > 0 ||
      asmt.copyForkOf.length > 0;
    if (!hasContent) return null;

    return (
      <section
        className="rail-card"
        data-testid="assessment-card"
        aria-label="Architectural Assessment"
      >
        <div className="section-head">
          <h3 className="section-title">Architectural Assessment</h3>
          <div className="chip-row">
            {asmt.contractCount > 0 && (
              <span className="pill pill-cyan">{asmt.contractCount} contracts</span>
            )}
            {asmt.reviewReportCount > 0 && (
              <span className="pill">{asmt.reviewReportCount} reviews</span>
            )}
          </div>
        </div>

        {asmt.copyForkOf.length > 0 && (
          <div className="form-stack">
            <span className="muted small">Detected Copy-Fork Siblings:</span>
            <div className="chip-row">
              {asmt.copyForkOf.map((cf) => (
                <button
                  key={cf.repoId}
                  type="button"
                  className="ctrl-btn is-warn"
                  onClick={() => onSelectRepo(cf.repoId)}
                >
                  Copy-fork of {cf.repoId} ({Math.round(cf.score * 100)}%)
                </button>
              ))}
            </div>
          </div>
        )}

        {asmt.contracts.length > 0 && (
          <div className="form-stack">
            <span className="muted small">Active Contracts:</span>
            {asmt.contracts.slice(0, 4).map((c, idx) => (
              <div key={`${c.taskId}-${idx}`} className="evidence-card">
                <div className="row-between">
                  <strong className="mono txt-sm">{c.taskId}</strong>
                  <span className="pill pill-cyan">{c.priority}</span>
                </div>
                {c.taskName && <div className="small">{c.taskName}</div>}
                <div className="row-between muted mono txt-xs">
                  <span>owner: {c.owner}</span>
                  <span>
                    files: {c.existingAllowedFiles}/{c.allowedFilesCount}
                  </span>
                </div>
              </div>
            ))}
          </div>
        )}

        {asmt.registry && (
          <div className="evidence-card">
            <div className="row-between">
              <strong className="mono txt-sm">
                registry.json (v{asmt.registry.schemaVersion})
              </strong>
              <span className="pill pill-ok">{asmt.registry.tools.length} tools</span>
            </div>
            <div className="muted small">
              {asmt.registry.secretPolicy ? `secret_policy: ${asmt.registry.secretPolicy}` : ''}{' '}
              {asmt.registry.dependenciesCount > 0
                ? `· ${asmt.registry.dependenciesCount} deps`
                : ''}
            </div>
            {asmt.registry.tools.length > 0 && (
              <div className="chip-row">
                {asmt.registry.tools.slice(0, 6).map((t) => (
                  <span key={t.id} className="pill" title={`${t.type} ${t.endpoint}`}>
                    {t.id} ({t.status})
                  </span>
                ))}
              </div>
            )}
          </div>
        )}

        {asmt.appRegistry && (
          <div className="evidence-card">
            <div className="row-between">
              <strong className="mono txt-sm">
                app-registry.json (v{asmt.appRegistry.version})
              </strong>
              <span className="pill pill-cyan">{asmt.appRegistry.apps.length} apps</span>
            </div>
            {asmt.appRegistry.apps.slice(0, 4).map((app) => (
              <div key={app.id} className="small" style={{ marginTop: 2 }}>
                <span className="mono" style={{ fontWeight: 700 }}>
                  {app.name}
                </span>{' '}
                <span className="muted">
                  · {app.capabilities.length} caps · {app.stateEvents.length} events
                </span>
              </div>
            ))}
          </div>
        )}

        {asmt.governanceDocs.length > 0 && (
          <div className="chip-row">
            {asmt.governanceDocs.map((doc) => (
              <span key={doc} className="pill">
                {doc}
              </span>
            ))}
          </div>
        )}
      </section>
    );
  };

  const renderRepoCrewCard = () => {
    if (!selectedRepo) return null;
    const crew = selectedRepo.crew;
    if (!crew || (crew.agents.length === 0 && crew.workstreams.length === 0)) {
      return null;
    }

    return (
      <section
        className={`rail-card ${focusedPile === 'crew' ? 'is-highlighted' : ''}`}
        data-testid="repo-crew-card"
        aria-label="Grounded Crew and Workstreams"
      >
        <div className="section-head">
          <h3 className="section-title">Crew &amp; Workstreams</h3>
          <div className="chip-row">
            {crew.agents.length > 0 && (
              <span className="pill pill-ok">{crew.agents.length} crew</span>
            )}
            {crew.blockedItems > 0 && (
              <span className="pill pill-warn">{crew.blockedItems} blocked</span>
            )}
          </div>
        </div>

        {crew.agents.length > 0 && (
          <div className="pilot-list">
            {crew.agents.map((ag) => (
              <div key={ag.id} className="pilot-row is-static">
                <div className="pilot-row-main">
                  <span className={`crew-dot is-${ag.status}`} />
                  <strong className="mono txt-sm">{ag.name}</strong>
                  <span className="muted small">{ag.role}</span>
                  {ag.duplicateIdentity && (
                    <span className="pill pill-warn" title="Duplicate case-collision identity">
                      DUP
                    </span>
                  )}
                </div>
                <div className="pilot-row-meta mono">
                  {ag.thread && <span>#{ag.thread.replace(/^#/, '')}</span>}
                  <span>{ag.lastSeenLabel}</span>
                </div>
              </div>
            ))}
          </div>
        )}

        {crew.workstreams.length > 0 && (
          <div className="form-stack">
            {crew.workstreams.map((ws) => (
              <div
                key={ws.id}
                className={`guardrail-row ${ws.isOrphanBlocked ? 'is-orphan-row' : ''}`}
              >
                <div className="row-between">
                  <strong className="txt-sm">{ws.title}</strong>
                  <div className="chip-row">
                    {ws.isOrphanBlocked && (
                      <span className="pill flow-orphan-chip">ORPHAN BLK</span>
                    )}
                    <span className="mono txt-sm fw-bold">
                      {ws.done}/{ws.total} ({ws.pct}%)
                    </span>
                  </div>
                </div>
                {ws.blockedCount > 0 && (
                  <div className="muted small">{ws.blockedCount} blocked item(s)</div>
                )}
              </div>
            ))}
          </div>
        )}
      </section>
    );
  };

  const renderOtelSpansCard = () => {
    if (!selectedRepo) return null;
    const ot = selectedRepo.otel;
    const hasLiveSignals = ot.spanCount > 0 || repoOtelSpans.length > 0;

    return (
      <section className="rail-card" data-testid="repo-otel-card" aria-label="OpenTelemetry Spans">
        <div className="section-head">
          <h3 className="section-title">Live OTel Spans</h3>
          <div className="chip-row">
            {ot.errorCount > 0 && <span className="pill pill-breach">{ot.errorCount} ERR</span>}
            {ot.spanCount > 0 && <span className="pill pill-cyan">{ot.spanCount} spans</span>}
          </div>
        </div>

        {!hasLiveSignals ? (
          <div className="muted small">
            No OpenTelemetry spans pinned to <span className="mono">{selectedRepo.id}</span> yet.
          </div>
        ) : (
          <div className="form-stack">
            {repoOtelSpans.slice(0, 5).map((span) => {
              const isErr = span.statusCode === 'ERROR';
              return (
                <div
                  key={`${span.traceId}-${span.spanId}`}
                  className={`guardrail-row ${isErr ? 'is-breach' : ''}`}
                >
                  <div className="row-between">
                    <span className="mono txt-sm fw-semi">{span.operation}</span>
                    <div className="chip-row">
                      <span className="mono muted txt-xs">{Math.round(span.durationMs)}ms</span>
                      <span
                        className={`pill ${
                          isErr ? 'pill-breach' : span.statusCode === 'OK' ? 'pill-ok' : ''
                        }`}
                      >
                        {span.statusCode}
                      </span>
                    </div>
                  </div>
                  <div className="muted mono txt-xs">
                    trace {span.traceId.slice(0, 12)} · {span.source}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>
    );
  };

  const renderRadarCrewTab = () => {
    if (!progressFeed || !progressFeed.connected) {
      return (
        <section className="rail-card" data-testid="progress-feed-degraded">
          <div className="section-head">
            <h3 className="section-title">Factory Crew</h3>
            <span className="pill pill-warn">ctx ?</span>
          </div>
          <div className="muted small">
            Wire <span className="mono">HOLOTOPO_PROGRESS_URL</span> in{' '}
            <span className="mono">holotopo.local.json</span> to map live crew agents, workstreams,
            orphan blockers, and scheduled shifts.
          </div>
        </section>
      );
    }

    return (
      <>
        <section className="rail-card" data-testid="pilot-watchlist" aria-label="Crew Watchlist">
          <div className="section-head">
            <h3 className="section-title">CREW ROSTER ({progressFeed.agents.length})</h3>
            <div className="chip-row">
              <span className="pill pill-ok">{progressFeed.activeCount ?? 0} active</span>
              {progressFeed.flow.identityCollisions.length > 0 && (
                <span className="pill pill-warn">
                  {progressFeed.flow.identityCollisions.length} DUP
                </span>
              )}
            </div>
          </div>

          <div className="pilot-list">
            {progressFeed.agents.map((ag) => {
              const canFly = Boolean(ag.repoId);
              return (
                <button
                  key={ag.id}
                  type="button"
                  data-testid={`pilot-row-${ag.name}`}
                  className={`pilot-row ${canFly ? 'is-clickable' : ''}`}
                  disabled={!canFly}
                  onClick={() => {
                    if (ag.repoId) onSelectRepo(ag.repoId);
                  }}
                  title={
                    canFly
                      ? `Click to glide 3D camera to ${ag.repoId}`
                      : `${ag.name} (${ag.role}) — unmapped thread`
                  }
                >
                  <div className="pilot-row-main">
                    <span className={`crew-dot is-${ag.status}`} />
                    <span className="mono txt-sm fw-bold">{ag.name}</span>
                    <span className="muted small pilot-role-clip">{ag.role}</span>
                    {ag.duplicateIdentity && (
                      <span
                        className="pill pill-warn"
                        data-testid="pilot-dup-badge"
                        title="Duplicate case-collision identity"
                      >
                        DUP
                      </span>
                    )}
                  </div>
                  <div className="pilot-row-meta mono">
                    {ag.thread && (
                      <span className="pilot-thread">#{ag.thread.replace(/^#/, '')}</span>
                    )}
                    <span>{ag.lastSeenLabel}</span>
                    {ag.repoId && <span className="pill pill-cyan">{ag.repoId}</span>}
                  </div>
                </button>
              );
            })}
          </div>
        </section>

        {/* Compact Tripartite Flow & Workstreams Progress */}
        {progressFeed.sections.length > 0 && (
          <section
            className="rail-card"
            data-testid="radar-workstreams-card"
            aria-label="Workstreams and Tripartite Flow"
          >
            <div className="section-head">
              <h3 className="section-title">WORKSTREAMS ({progressFeed.pct ?? 0}%)</h3>
              <div className="chip-row">
                <span className="pill pill-ok">
                  {progressFeed.done ?? 0}/{progressFeed.total ?? 0}
                </span>
                {progressFeed.flow.orphanBlockerCount > 0 && (
                  <span className="pill flow-orphan-chip">
                    {progressFeed.flow.orphanBlockerCount} ORPHAN
                  </span>
                )}
              </div>
            </div>

            <div className="form-stack">
              {progressFeed.sections.map((sec) => {
                const pct = Math.max(0, Math.min(100, sec.pct));
                return (
                  <div
                    key={sec.id}
                    className={`rail-ws-row ${sec.isOrphanBlocked ? 'is-orphan' : ''}`}
                  >
                    <div className="row-between">
                      <strong className="txt-sm">{sec.title}</strong>
                      <div className="chip-row">
                        {sec.isOrphanBlocked && (
                          <span className="pill flow-orphan-chip">ORPHAN BLK</span>
                        )}
                        <span className="mono txt-xs fw-bold">
                          {sec.done}/{sec.total} ({pct}%)
                        </span>
                      </div>
                    </div>
                    <div className="wear-track" aria-hidden="true">
                      <div
                        className={`wear-fill ${
                          sec.isOrphanBlocked
                            ? 'is-sacred'
                            : sec.blockedCount > 0
                            ? 'is-amber'
                            : 'is-cyan'
                        }`}
                        style={{ width: `${Math.max(4, pct)}%` }}
                      />
                    </div>
                    <div className="row-between txt-xs muted">
                      <span>
                        {sec.assignedAgents.length > 0
                          ? sec.assignedAgents.join(', ')
                          : 'Unassigned'}
                      </span>
                      {sec.repoId && (
                        <button
                          type="button"
                          className="repo-chip"
                          onClick={() => onSelectRepo(sec.repoId!)}
                        >
                          {sec.repoId}
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        )}

        {/* Scheduled Shifts */}
        {progressFeed.jobs.length > 0 && (
          <section className="rail-card" aria-label="Scheduled Shifts">
            <div className="section-head">
              <h3 className="section-title">NEXT SHIFTS (24H)</h3>
              {progressFeed.leader && (
                <span className="pill pill-cyan">leader: {progressFeed.leader}</span>
              )}
            </div>
            <div className="chip-row" style={{ flexWrap: 'wrap' }}>
              {progressFeed.jobs.map((job) => (
                <span
                  key={job.name}
                  className={`shift-pill ${
                    job.inSeconds !== null && job.inSeconds < 0 ? 'is-overdue' : ''
                  }`}
                >
                  <span className="mono fw-semi">{job.name}</span>
                  <span className="shift-countdown">{job.countdownLabel}</span>
                </span>
              ))}
            </div>
          </section>
        )}
      </>
    );
  };

  const renderRadarOtelTab = () => {
    const spans = otel?.recentSpans ?? [];
    const maxDur = Math.max(1, ...spans.map((s) => s.durationMs));
    return (
      <>
        <section
          className="rail-card"
          data-testid="radar-otel-panel"
          aria-label="Live OpenTelemetry Spans"
        >
          <div className="section-head">
            <h3 className="section-title">LIVE OTLP SPANS</h3>
            <div className="chip-row">
              {otel && <span className="pill pill-cyan">{otel.totalSpans} spans</span>}
              {otel && otel.errorSpans > 0 && (
                <span className="pill pill-breach">{otel.errorSpans} ERR</span>
              )}
              {otel?.p95DurationMs != null && (
                <span className="pill">p95 {Math.round(otel.p95DurationMs)}ms</span>
              )}
            </div>
          </div>

          <div className="rail-quickwire">
            <code className="mono txt-xs rail-quickwire-code" title={OTLP_QUICKWIRE}>
              POST /v1/traces · OTLP/HTTP JSON
            </code>
            <button
              type="button"
              className="ui-fam-a rail-copy-btn"
              onClick={() => {
                void navigator.clipboard?.writeText(OTLP_QUICKWIRE);
                setCopiedOtlp(true);
                window.setTimeout(() => setCopiedOtlp(false), 2200);
              }}
            >
              {copiedOtlp ? 'Copied!' : 'Copy Env'}
            </button>
          </div>

          {spans.length === 0 ? (
            <div className="muted small">
              No OpenTelemetry spans ingested yet. Send OTLP/HTTP JSON to{' '}
              <span className="mono">POST /v1/traces</span>.
            </div>
          ) : (
            <div className="form-stack">
              {spans.slice(0, 14).map((span) => {
                const isErr = span.statusCode === 'ERROR';
                const barPct = Math.max(5, Math.min(100, (span.durationMs / maxDur) * 100));
                const clickable = Boolean(span.repoId);
                return (
                  <button
                    key={`${span.traceId}-${span.spanId}-${String(span.id)}`}
                    type="button"
                    data-testid="otel-span-row"
                    className={`rail-otel-row ${isErr ? 'is-error' : ''}`}
                    disabled={!clickable}
                    onClick={() => {
                      if (span.repoId) onSelectRepo(span.repoId);
                    }}
                  >
                    <div className="row-between">
                      <span className="mono txt-xs fw-bold">
                        {span.repoId ?? span.serviceName}
                      </span>
                      <div className="chip-row">
                        <span className="mono txt-xs muted">{Math.round(span.durationMs)}ms</span>
                        <span
                          className={`pill ${
                            isErr ? 'pill-breach' : span.statusCode === 'OK' ? 'pill-ok' : ''
                          }`}
                        >
                          {span.statusCode}
                        </span>
                      </div>
                    </div>
                    <div className="mono txt-xs otel-op-clip" title={span.operation}>
                      {span.parentSpanId ? '↳ ' : ''}
                      {span.operation}
                    </div>
                    <div className="otel-dur-track">
                      <div
                        className={`otel-dur-fill ${isErr ? 'is-error' : ''}`}
                        style={{ width: `${barPct}%` }}
                      />
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </section>

        {/* Guardrail Ontology Coverage Summary */}
        {ontologyCoverage.length > 0 && (
          <section className="rail-card" aria-label="Guardrail Ontology Coverage">
            <div className="section-head">
              <h3 className="section-title">GUARDRAIL ONTOLOGY ({ontologyCoverage.length})</h3>
            </div>
            <div className="form-stack">
              {ontologyCoverage.map((item) => {
                const pct = Math.max(0, Math.min(100, item.coveragePct));
                return (
                  <div key={item.id} className="rail-ont-mini-row">
                    <div className="row-between">
                      <strong className="txt-xs">{item.intuitivePractice}</strong>
                      <span className="mono txt-xs fw-bold">{pct}%</span>
                    </div>
                    <div className="row-between txt-xs muted">
                      <span className="pill pill-cyan">{item.ontologyAxis}</span>
                      <span className="mono">
                        {item.matchedRepoCount}/{item.totalRepos} repos
                      </span>
                    </div>
                    <div className="wear-track" aria-hidden="true">
                      <div
                        className={`wear-fill ${pct >= 40 ? 'is-cyan' : 'is-violet'}`}
                        style={{ width: `${Math.max(4, pct)}%` }}
                      />
                    </div>
                    {item.matchedRepos.length > 0 && (
                      <div className="chip-row">
                        {item.matchedRepos.slice(0, 4).map((rid) => (
                          <button
                            key={rid}
                            type="button"
                            className="repo-chip"
                            onClick={() => onSelectRepo(rid, item.id)}
                          >
                            {rid}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </section>
        )}

        {/* Laps & Snapshots Summary */}
        {(laps.length > 0 || snapshots.length > 0) && (
          <section className="rail-card" aria-label="Laps and Snapshots Summary">
            <div className="section-head">
              <h3 className="section-title">LAPS &amp; SNAPSHOTS</h3>
              {state && (
                <span className="pill pill-cyan">
                  Laps {state.portfolio.lapsPassed ?? 0}/{state.portfolio.lapsTotal ?? laps.length}
                </span>
              )}
            </div>

            {laps.length > 0 && (
              <div className="form-stack">
                {laps.map((lap) => (
                  <div key={lap.id} className="rail-lap-mini-row">
                    <div className="row-between">
                      <strong className="txt-xs">{lap.title}</strong>
                      <span className={`pill ${lap.passed ? 'pill-ok' : 'pill-warn'}`}>
                        {lap.passed ? 'PASS' : 'PENDING'}
                      </span>
                    </div>
                    <div className="muted txt-xs">{lap.goal}</div>
                  </div>
                ))}
              </div>
            )}

            {snapshots.length > 0 && (
              <div className="chip-row" style={{ flexWrap: 'wrap', marginTop: 4 }}>
                {snapshots.slice(-6).map((snap) => (
                  <span key={snap.id} className="pill mono">
                    #{snap.id} {snap.overallHealthPct}%
                  </span>
                ))}
              </div>
            )}
          </section>
        )}
      </>
    );
  };

  const radarHeaderTitle =
    radarTab === 'crew'
      ? `Factory Crew (${progressFeed?.agents.length ?? 0})`
      : radarTab === 'otel'
      ? `OTel & Guardrails (${otel?.totalSpans ?? 0})`
      : `Estate Watchlist (${sortedRepos.length})`;

  const radarHeaderSubtitle =
    radarTab === 'crew'
      ? 'Active agents, workstreams & orphan blockers'
      : radarTab === 'otel'
      ? 'Live OTLP spans, ontology coverage & snapshots'
      : 'Click any repository to glide 3D camera & inspect';

  return (
    <aside
      className="microscope-rail"
      data-testid="microscope-rail"
      aria-label="Flow Radar and Plot Microscope Rail"
    >
      <div className="rail-header">
        <div className="rail-title-wrap">
          <span className="stage-label">
            {railMode === 'radar' || !selectedRepo ? 'FLOW & ANOMALY RADAR' : 'PLOT MICROSCOPE'}
          </span>
          <h2 className="rail-title">
            {!online
              ? 'Telemetry Offline'
              : railMode === 'radar' || !selectedRepo
              ? radarHeaderTitle
              : selectedRepo.name}
          </h2>
          <p className="rail-subtitle">
            {!online
              ? 'ctx ? — unverified metrics withheld'
              : railMode === 'radar' || !selectedRepo
              ? radarHeaderSubtitle
              : `${selectedRepo.tierLabel} · Health ${selectedRepo.healthPct}% · ${selectedRepo.currentBranch}`}
          </p>
        </div>

        <div className="ui-fam-c-group">
          {online && railMode === 'microscope' && selectedRepo && (
            <>
              <button
                type="button"
                className="ui-fam-c"
                data-testid="back-to-radar-btn"
                onClick={onShowRadar}
                title="Esc · Return to Flow & Anomaly Radar"
              >
                ← Radar
              </button>
              {onToggleCloseUp && (
                <button
                  type="button"
                  className="ui-fam-c mono"
                  data-testid="rail-closeup-btn"
                  onClick={onToggleCloseUp}
                  title="Hotkey F · Toggle 3D close-up camera"
                >
                  F
                </button>
              )}
            </>
          )}
          {railMode === 'radar' && (
            <InfoPopover topicId="elevation" align="right" onOpenFieldGuide={onNavigate} />
          )}
          {onCollapseRail && (
            <button
              type="button"
              className="ui-fam-c"
              data-testid="rail-collapse-btn"
              onClick={onCollapseRail}
              title="Collapse right panel"
              aria-label="Collapse right panel"
            >
              »
            </button>
          )}
        </div>
      </div>

      {/* Symmetric 3-Tab Radar Switcher (Watchlist | Crew | OTel) */}
      {online && (railMode === 'radar' || !selectedRepo) && (
        <div className="radar-subtabs is-3col" role="tablist" aria-label="Radar sections">
          <button
            type="button"
            role="tab"
            data-testid="radar-tab-watchlist"
            aria-selected={radarTab === 'watchlist'}
            className={`radar-subtab-btn ${radarTab === 'watchlist' ? 'active' : ''}`}
            onClick={() => onSetRadarTab('watchlist')}
          >
            <span>Watchlist</span>
            <span className="radar-subtab-cnt mono">{sortedRepos.length}</span>
          </button>
          <button
            type="button"
            role="tab"
            data-testid="radar-tab-crew"
            aria-selected={radarTab === 'crew'}
            className={`radar-subtab-btn ${radarTab === 'crew' ? 'active' : ''}`}
            onClick={() => onSetRadarTab('crew')}
          >
            <span>Crew</span>
            <span className="radar-subtab-cnt mono">{progressFeed?.agents.length ?? 0}</span>
          </button>
          <button
            type="button"
            role="tab"
            data-testid="radar-tab-otel"
            aria-selected={radarTab === 'otel'}
            className={`radar-subtab-btn ${radarTab === 'otel' ? 'active' : ''}`}
            onClick={() => onSetRadarTab('otel')}
          >
            <span>OTel</span>
            <span className="radar-subtab-cnt mono">{otel?.totalSpans ?? 0}</span>
          </button>
        </div>
      )}

      <div className="rail-scroll">
        {is3am && (
          <div className="lock-notice" data-testid="lock-3am-notice">
            {isStaticDemo
              ? '3 AM LOCK (DEMO PREVIEW) — Read-only replay mode; in live local mode the backend enforces HTTP 423 Locked on every mutation.'
              : 'Locked in 3 AM posture — switch to Observe for mutations (Tier-C Patch Export & passive OTLP ingest remain active).'}
          </div>
        )}

        {!isStaticDemo && readOnlyExternal && (
          <div className="lock-notice" data-testid="external-readonly-notice">
            External Read-Only Mode (Tier A) — direct writes blocked with HTTP 403; use Tier-B
            Quarantine to clone &amp; export patches safely.
          </div>
        )}

        {!online ? (
          <section className="rail-card">
            <div className="section-head">
              <h3 className="section-title">Inspector Status</h3>
              <span className="pill pill-warn">ctx ?</span>
            </div>
            <div className="muted small">
              Docked rail stays open with zero blocking modals. Reconnect telemetry to inspect 3D
              plots, live OTel spans, crew workstreams, and append-only verdicts.
            </div>
          </section>
        ) : railMode === 'radar' || !selectedRepo ? (
          radarTab === 'crew' ? (
            renderRadarCrewTab()
          ) : radarTab === 'otel' ? (
            renderRadarOtelTab()
          ) : (
            <div className="radar-watchlist-wrap" aria-label="Estate Watchlist">
              <div className="radar-watchlist-head">
                <span className="section-title">ESTATE WATCHLIST ({sortedRepos.length})</span>
                {(() => {
                  const alertCnt = sortedRepos.filter(
                    (r) =>
                      r.hasCriticalBreach || r.activeFaults.length > 0 || r.otel.errorCount > 0
                  ).length;
                  return alertCnt > 0 ? (
                    <span className="pill pill-breach">{alertCnt} ALERT</span>
                  ) : (
                    <span className="pill pill-ok">NOMINAL</span>
                  );
                })()}
              </div>
              <div className="radar-repo-list">
                {sortedRepos.map((repo) => {
                  const isCritical =
                    repo.hasCriticalBreach ||
                    repo.activeFaults.length > 0 ||
                    repo.otel.errorCount > 0;
                  const isOnto = repo.governanceSide === 'ontology';
                  const zone = getFactoryZone(repo);
                  const wearPct = Math.max(0, Math.min(100, Math.round(repo.driftScore)));
                  const isBuildup = !isCritical && (wearPct >= 40 || repo.dirtyFiles >= 5);
                  const wearTone = isCritical
                    ? 'is-sacred'
                    : isBuildup
                    ? 'is-amber'
                    : isOnto
                    ? 'is-cyan'
                    : 'is-violet';
                  return (
                    <button
                      key={repo.id}
                      type="button"
                      data-testid={`repo-card-${repo.id}`}
                      className={`repo-card ${isCritical ? 'is-breach' : ''}`}
                      onClick={() => onSelectRepo(repo.id)}
                    >
                      <div className="row-between">
                        <div className="repo-card-name-group">
                          <span className={`pill ${isOnto ? 'pill-cyan' : 'pill-violet'}`}>
                            {zone.shortLabel}
                          </span>
                          <span className="mono repo-card-title">{repo.name}</span>
                        </div>
                        {isCritical ? (
                          <span className="pill pill-breach">
                            {repo.activeFaults.length > 0
                              ? 'FAULT'
                              : repo.otel.errorCount > 0
                              ? `${repo.otel.errorCount} ERR`
                              : 'BREACH'}
                          </span>
                        ) : isBuildup ? (
                          <span className="pill pill-warn">BUILDUP</span>
                        ) : (
                          <span className="pill pill-ok">NOMINAL</span>
                        )}
                      </div>

                      <div className="wear-bar-row mono">
                        <span className="wear-lbl">WEAR</span>
                        <div className="wear-track" aria-hidden="true">
                          <div
                            className={`wear-fill ${wearTone}`}
                            style={{ width: `${Math.max(4, wearPct)}%` }}
                          />
                        </div>
                        <span className={`wear-val ${wearTone}`}>{wearPct}%</span>
                      </div>

                      <div className="row-between repo-card-foot mono">
                        <span>
                          {repo.dirtyFiles}D · {repo.branchCount}b · {repo.worktreeCount}WT
                        </span>
                        <span>
                          {repo.otel.spanCount > 0
                            ? `${repo.otel.spanCount} spans`
                            : `${repo.healthPct}% hlth`}
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          )
        ) : (
          <>
            {/* Governance Zone, Cluster & 4 Physical Pile Summary */}
            <section className="rail-card">
              <div className="row-between">
                <div className="chip-row">
                  <span
                    className={`pill ${
                      selectedRepo.governanceSide === 'ontology' ? 'pill-cyan' : 'pill-violet'
                    }`}
                  >
                    {getFactoryZone(selectedRepo).label}
                  </span>
                  <span className="pill">
                    {getClusterPalette(
                      selectedRepo.resourceCluster,
                      selectedRepo.governanceSide === 'ontology'
                    ).label}
                  </span>
                </div>
                <span
                  className={`pill ${
                    selectedRepo.activeFaults.length > 0 ||
                    selectedRepo.otel.errorCount > 0 ||
                    selectedRepo.hasCriticalBreach
                      ? 'pill-breach'
                      : selectedRepo.healthPct === 100
                      ? 'pill-ok'
                      : 'pill-warn'
                  }`}
                >
                  {selectedRepo.activeFaults.length > 0
                    ? `${selectedRepo.activeFaults.length} FAULT`
                    : selectedRepo.otel.errorCount > 0
                    ? `${selectedRepo.otel.errorCount} ERR`
                    : `${selectedRepo.healthPct}%`}
                </span>
              </div>

              <div className="pile-stats-grid">
                <div
                  className={`pile-stat ${focusedPile === 'worktrees' ? 'is-focused' : ''} ${
                    selectedRepo.branchCount > 3 ? 'is-breach' : ''
                  }`}
                >
                  <div className="pile-stat-val">
                    {selectedRepo.branchCount}b/{selectedRepo.worktreeCount}w
                  </div>
                  <div className="pile-stat-lbl">Br / WT</div>
                </div>
                {(() => {
                  const hygieneBreach = selectedRepo.guardrails.some(
                    (g) => g.id === 'hygiene_clean' && !g.passed
                  );
                  return (
                    <div
                      className={`pile-stat ${focusedPile === 'dirty' ? 'is-focused' : ''} ${
                        hygieneBreach ? 'is-breach' : ''
                      }`}
                    >
                      <div
                        className="pile-stat-val"
                        style={hygieneBreach ? { color: 'var(--sacred-red)' } : undefined}
                      >
                        {hygieneBreach
                          ? selectedRepo.dirtyFiles === 0
                            ? 'LEAK'
                            : `${selectedRepo.dirtyFiles}+leak`
                          : selectedRepo.dirtyFiles}
                      </div>
                      <div className="pile-stat-lbl">
                        {hygieneBreach ? 'Dirty / Hyg' : 'Dirty'}
                      </div>
                    </div>
                  );
                })()}
                <div className={`pile-stat ${focusedPile === 'unpushed' ? 'is-focused' : ''}`}>
                  <div className="pile-stat-val">{selectedRepo.unpushedCommits}</div>
                  <div className="pile-stat-lbl">Unpushed</div>
                </div>
                <div className={`pile-stat ${focusedPile === 'milestones' ? 'is-focused' : ''}`}>
                  <div className="pile-stat-val">{selectedRepo.milestoneCount}</div>
                  <div className="pile-stat-lbl">Milestones</div>
                </div>
              </div>
            </section>

            {/* Surface active fault immediately at top */}
            {activeFault && renderFaultDrill()}

            {/* Grounded Crew & Mapped Workstreams */}
            {renderRepoCrewCard()}

            {/* Live OTel Spans */}
            {renderOtelSpansCard()}

            {/* Architectural Assessment */}
            {renderAssessmentCard()}

            {/* Guardrails & Context-Scoped Fixes */}
            <section className="rail-card" aria-label="Guardrails and Context-Scoped Fixes">
              <div className="section-head">
                <h3 className="section-title">
                  Guardrails ({selectedRepo.passingGuardrails}/{selectedRepo.totalGuardrails})
                </h3>
                <span className="muted small">
                  {failingGuardrails.length === 0
                    ? 'All passing'
                    : `${failingGuardrails.length} actionable`}
                </span>
              </div>

              {failingGuardrails.length === 0 && (
                <div className="pill pill-ok">All 6 guardrails passing — zero fixes needed</div>
              )}

              <div className="form-stack">
                {selectedRepo.guardrails.map((g) => {
                  const pillCls =
                    g.status === 'pass'
                      ? 'pill-ok'
                      : g.status === 'breach'
                      ? 'pill-breach'
                      : 'pill-warn';
                  const actionKey = !g.passed ? g.remediationAction : null;
                  const btnLabel = actionKey ? FIX_LABELS[actionKey] ?? `Fix ${g.label}` : null;
                  return (
                    <div
                      key={g.id}
                      className={`guardrail-row ${g.status === 'breach' ? 'is-breach' : ''}`}
                    >
                      <div className="row-between">
                        <strong className="txt-md">{g.label}</strong>
                        <span className={`pill ${pillCls}`}>{g.status.toUpperCase()}</span>
                      </div>
                      <div className="muted small">{g.detail}</div>
                      {actionKey && btnLabel && !readOnlyExternal && !isStaticDemo && (
                        <div>
                          <button
                            type="button"
                            className="ctrl-btn is-primary"
                            disabled={mutationsLocked}
                            onClick={() => onApplyFix(selectedRepo.id, actionKey)}
                          >
                            {busyAction === actionKey ? 'Applying…' : btnLabel}
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </section>

            {/* Tier-B Quarantine Workbench */}
            {renderQuarantineWorkbench()}

            {/* Fault Drill when clear */}
            {!activeFault && renderFaultDrill()}

            {/* Similar Repos (TF-IDF) */}
            {selectedRepo.similarRepos.length > 0 && (
              <section className="rail-card" aria-label="Similar Repositories">
                <div className="section-head">
                  <h3 className="section-title">Similar Repos (TF-IDF)</h3>
                  <span className="muted small">Click to fly 3D cam</span>
                </div>
                <div className="form-stack">
                  {selectedRepo.similarRepos.map((sim) => (
                    <button
                      key={sim.repoId}
                      type="button"
                      className="repo-card"
                      onClick={() => onSelectRepo(sim.repoId)}
                    >
                      <div className="row-between">
                        <span className="mono" style={{ fontWeight: 700 }}>
                          {sim.repoId}
                        </span>
                        <span className="pill pill-cyan">{Math.round(sim.score * 100)}% match</span>
                      </div>
                      {sim.sharedTerms.length > 0 && (
                        <div className="muted mono txt-xs">
                          shared: {sim.sharedTerms.slice(0, 4).join(', ')}
                        </div>
                      )}
                    </button>
                  ))}
                </div>
              </section>
            )}

            {/* Observed Intuitive Practices -> Ontology Evidence */}
            <section className="rail-card" aria-label="Observed Practices">
              <div className="section-head">
                <h3 className="section-title">
                  Observed Practices ({selectedRepo.practices.length})
                </h3>
              </div>
              {selectedRepo.practices.length === 0 ? (
                <div className="muted small">No declarative practice rules matched yet.</div>
              ) : (
                <div className="form-stack">
                  {selectedRepo.practices.map((p) => (
                    <div
                      key={p.ruleId}
                      className={`evidence-card ${focusedRuleId === p.ruleId ? 'is-focused' : ''}`}
                    >
                      <strong className="txt-md">{p.intuitivePractice}</strong>
                      <div className="chip-row">
                        <span className="pill pill-cyan">{p.ontologyAxis}</span>
                        <span className="muted small">{p.formalTerm}</span>
                      </div>
                      {p.evidence.slice(0, 2).map((ev, idx) => (
                        <div key={idx}>
                          <div className="mono muted txt-xs">
                            {ev.file}:{ev.line}
                          </div>
                          <pre className="code-snippet">{ev.snippet}</pre>
                        </div>
                      ))}
                    </div>
                  ))}
                </div>
              )}
            </section>

            {/* Append-Only Verdict / ADR History & Supersession Form */}
            <section className="rail-card" aria-label="Append-Only Verdict History">
              <div className="section-head">
                <h3 className="section-title">Append-Only Verdicts ({repoVerdicts.length})</h3>
                <span className="muted mono small">supersedes_id</span>
              </div>

              {repoVerdicts.length === 0 ? (
                <div className="muted small">
                  No verdicts recorded on <span className="mono">{selectedRepo.id}</span> yet.
                </div>
              ) : (
                <div className="form-stack">
                  {repoVerdicts.map((v) => {
                    const isSuperseded = v.supersededByIds.length > 0;
                    return (
                      <div
                        key={v.id}
                        data-testid="verdict-item"
                        className={`verdict-item ${isSuperseded ? 'is-superseded' : ''}`}
                      >
                        <div className="chip-row">
                          <span className="mono" style={{ fontWeight: 700 }}>
                            #{v.id}
                          </span>
                          <span className="pill pill-cyan">{v.action}</span>
                          {v.supersedesId !== null && (
                            <span className="pill">Supersedes #{v.supersedesId}</span>
                          )}
                          {isSuperseded && (
                            <span className="pill pill-warn">
                              Superseded by #{v.supersededByIds.join(', #')}
                            </span>
                          )}
                        </div>
                        <div className="txt-sm">{v.rationale}</div>
                        <div className="muted mono txt-xs">{v.createdAt}</div>
                      </div>
                    );
                  })}
                </div>
              )}

              <form
                className="form-stack"
                data-testid="verdict-form"
                onSubmit={(e) => void handleVerdictSubmit(e)}
              >
                <div className="form-row-2">
                  <label className="field-label">
                    <span>Action</span>
                    <select
                      className="select"
                      name="action"
                      value={verdictAction}
                      onChange={(e) => setVerdictAction(e.target.value)}
                      disabled={mutationsLocked}
                    >
                      {VERDICT_ACTIONS.map((a) => (
                        <option key={a} value={a}>
                          {a}
                        </option>
                      ))}
                    </select>
                  </label>

                  <label className="field-label">
                    <span>Supersedes</span>
                    <select
                      className="select"
                      name="supersedesId"
                      value={supersedesId}
                      onChange={(e) => setSupersedesId(e.target.value)}
                      disabled={mutationsLocked}
                    >
                      <option value="">None (new verdict)</option>
                      {repoVerdicts.map((v) => (
                        <option key={v.id} value={String(v.id)}>
                          #{v.id} ({v.action}) — {v.rationale.slice(0, 26)}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>

                <label className="field-label">
                  <span>Rationale</span>
                  <textarea
                    className="textarea"
                    name="verdictRationale"
                    placeholder="Record append-only decision rationale..."
                    value={verdictRationale}
                    onChange={(e) => setVerdictRationale(e.target.value)}
                    disabled={mutationsLocked}
                  />
                </label>

                <button
                  type="submit"
                  className="ctrl-btn is-primary"
                  disabled={mutationsLocked || verdictRationale.trim().length === 0}
                >
                  {busyAction === 'verdict'
                    ? 'Appending…'
                    : supersedesId
                    ? `Append Superseding Verdict (#${supersedesId})`
                    : 'Record Verdict'}
                </button>
              </form>
            </section>
          </>
        )}
      </div>
    </aside>
  );
}
