import { useEffect, useMemo, useState } from 'react';
import type { FormEvent } from 'react';
import { getFactoryZone } from '../../engine/terrainMath';
import type { PileKind } from '../../engine/terrainMath';
import { getClusterPalette } from '../../engine/terrainShaders';
import type {
  AppMode,
  HudState,
  OtelSpan,
  PlotTab,
  ProgressFeedState,
  QuarantineDiffExport,
  RadarTab,
  RepoTelemetry,
  RuntimeMode,
  VerdictRecord,
} from '../../types';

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
  prevRepoId: string | null;
  progressFeed: ProgressFeedState | null;
  railMode: 'radar' | 'microscope';
  radarTab: RadarTab;
  plotTab: PlotTab;
  focusedPile: PileKind | null;
  focusedRuleId: string | null;
  repoVerdicts: VerdictRecord[];
  repoOtelSpans: OtelSpan[];
  quarantineDiff: QuarantineDiffExport | null;
  onSetRadarTab: (tab: RadarTab) => void;
  onSetPlotTab: (tab: PlotTab) => void;
  onSelectRepo: (repoId: string, focusRuleId?: string) => void;
  onHopToPeerRepo: (peerRepoId: string) => void;
  onHoverRepo: (repoId: string | null) => void;
  onHoverPeerRepo: (peerRepoId: string | null) => void;
  onBackClick: () => void;
  onCollapseRail?: () => void;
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

function roleTag(role: string): string {
  const low = role.toLowerCase();
  if (low.includes('qa') || low.includes('guard')) return 'qa';
  if (low.includes('build') || low.includes('release')) return 'build';
  if (low.includes('telemetry') || low.includes('otel') || low.includes('obs')) return 'otel';
  if (low.includes('r&d') || low.includes('research') || low.includes('model')) return 'rnd';
  if (low.includes('sdk') || low.includes('contract')) return 'sdk';
  if (low.includes('product') || low.includes('store') || low.includes('front')) return 'prod';
  if (low.includes('studio') || low.includes('creative') || low.includes('shader')) return 'studio';
  if (low.includes('orch') || low.includes('ops') || low.includes('coord')) return 'ops';
  return low.split(/\s+/)[0]?.slice(0, 6) || 'crew';
}

function formatAgeHours(h: number): string {
  if (!Number.isFinite(h)) return 'n/a';
  if (h < 1) return `${Math.max(1, Math.round(h * 60))}m ago`;
  if (h < 24) return `${Math.round(h)}h ago`;
  return `${Math.round(h / 24)}d ago`;
}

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
  prevRepoId,
  progressFeed,
  railMode,
  radarTab,
  plotTab,
  focusedPile,
  focusedRuleId,
  repoVerdicts,
  repoOtelSpans,
  quarantineDiff,
  onSetRadarTab,
  onSetPlotTab,
  onSelectRepo,
  onHopToPeerRepo,
  onHoverRepo,
  onHoverPeerRepo,
  onBackClick,
  onCollapseRail,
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

  const repoById = useMemo(() => {
    const map = new Map<string, RepoTelemetry>();
    for (const r of sortedRepos) map.set(r.id, r);
    return map;
  }, [sortedRepos]);

  // Build-Up ranked repos (sorted by active faults, dirty files, worktrees, stale branches, unpushed)
  const buildupRepos = useMemo(() => {
    const score = (r: RepoTelemetry) =>
      r.activeFaults.length * 40 +
      (r.hasCriticalBreach ? 25 : 0) +
      r.dirtyFiles * 4 +
      r.worktreeCount * 10 +
      r.staleBranchCount * 6 +
      r.unpushedCommits * 2 +
      Math.max(0, r.branchCount - 1);
    return [...sortedRepos].sort((a, b) => score(b) - score(a) || a.id.localeCompare(b.id));
  }, [sortedRepos]);

  // Live unique repoA -> repoB hop pairs from OTel, trace hops, and lineage links
  const flowHops = useMemo(() => {
    if (!state) return [] as Array<{ from: string; to: string; kind: 'otel' | 'trace' | 'lineage' }>;
    const seen = new Set<string>();
    const out: Array<{ from: string; to: string; kind: 'otel' | 'trace' | 'lineage' }> = [];
    const pushPair = (from: string | null, to: string | null, kind: 'otel' | 'trace' | 'lineage') => {
      if (!from || !to || from === to) return;
      if (!repoById.has(from) || !repoById.has(to)) return;
      const key = `${from}->${to}`;
      if (seen.has(key)) return;
      seen.add(key);
      out.push({ from, to, kind });
    };

    const otelHops = state.otel?.otelTraceHops ?? [];
    for (let i = 1; i < otelHops.length; i++) {
      pushPair(otelHops[i - 1].repoId, otelHops[i].repoId, 'otel');
    }
    const gitHops = state.traceHops ?? [];
    for (let i = 1; i < gitHops.length; i++) {
      pushPair(gitHops[i - 1].repoId, gitHops[i].repoId, 'trace');
    }
    for (const ln of state.lineageLinks ?? []) {
      pushPair(ln.source, ln.target, 'lineage');
    }
    return out.slice(0, 18);
  }, [state, repoById]);

  // Connected peers for the currently selected peak (for golden-arc hop pills in Microscope Live tab)
  const selectedPeerIds = useMemo(() => {
    if (!selectedRepo || !state) return [] as string[];
    const seen = new Set<string>();
    const add = (id: string | null | undefined) => {
      if (!id || id === selectedRepo.id || !repoById.has(id) || seen.has(id)) return;
      seen.add(id);
    };
    for (const hop of flowHops) {
      if (hop.from === selectedRepo.id) add(hop.to);
      else if (hop.to === selectedRepo.id) add(hop.from);
    }
    for (const sim of selectedRepo.similarRepos) {
      if (sim.score >= 0.4) add(sim.repoId);
    }
    for (const cf of selectedRepo.assessment.copyForkOf) {
      add(cf.repoId);
    }
    return Array.from(seen).slice(0, 6);
  }, [selectedRepo, state, flowHops, repoById]);

  // Resource cluster distribution for Flow tab
  const clusterCounts = useMemo(() => {
    const counts = new Map<string, { label: string; count: number; isOnto: boolean }>();
    for (const r of sortedRepos) {
      const pal = getClusterPalette(r.resourceCluster, r.governanceSide === 'ontology');
      const cur = counts.get(pal.label);
      if (cur) cur.count += 1;
      else counts.set(pal.label, { label: pal.label, count: 1, isOnto: r.governanceSide === 'ontology' });
    }
    return Array.from(counts.values()).sort((a, b) => b.count - a.count);
  }, [sortedRepos]);

  const crewAgents = progressFeed?.connected ? progressFeed.agents : [];
  const alertRepos = useMemo(
    () =>
      sortedRepos.filter(
        (r) =>
          r.activeFaults.length > 0 ||
          r.hasCriticalBreach ||
          r.otel.errorCount > 0 ||
          r.dirtyFiles >= 4
      ),
    [sortedRepos]
  );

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
      <section className="rail-section" aria-label="Fault Drill Controls">
        <div className="section-head">
          <h3 className="section-title">FAULT DRILL · LEASE FENCING</h3>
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
              <span className="muted mono txt-xs">#{String(activeFault.id)}</span>
            </div>
            <div className="txt-xs muted">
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
            <div className="muted txt-xs">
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
          className="rail-section"
          data-testid="quarantine-workbench"
          aria-label="Tier-B Quarantine Workbench"
        >
          <div className="section-head">
            <h3 className="section-title">TIER-B QUARANTINE WORKBENCH</h3>
            <span className="pill pill-cyan">STATIC REPLAY</span>
          </div>
          <div className="muted txt-xs">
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
        className="rail-section"
        data-testid="quarantine-workbench"
        aria-label="Tier-B Quarantine Workbench"
      >
        <div className="section-head">
          <h3 className="section-title">TIER-B QUARANTINE WORKBENCH</h3>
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
            <div className="muted txt-xs">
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
            <div className="row-between txt-xs">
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
                  <span className="section-title">TIER-C PATCH &amp; APPLY RECIPE</span>
                  {diffForRepo.recipeCommands.length > 0 && (
                    <button
                      type="button"
                      className="ctrl-btn"
                      onClick={() => {
                        void navigator.clipboard?.writeText(diffForRepo.recipeCommands.join('\n'));
                        setCopiedCmds(true);
                      }}
                    >
                      {copiedCmds ? 'Copied!' : 'Copy Commands'}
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

  /* =========================================================================
     OVERVIEW RADAR TABS: Crew | Build-Up | Flow
     ========================================================================= */
  const renderRadarCrewTab = () => {
    const activeAlerts = sortedRepos.filter(
      (r) => r.activeFaults.length > 0 || r.hasCriticalBreach || r.otel.errorCount > 0
    ).length;

    return (
      <div className="rail-stack" data-testid="pilot-watchlist">
        <div className="radar-watchlist-head">
          <span className="section-title">CREW WATCHLIST ({crewAgents.length})</span>
          {activeAlerts > 0 ? (
            <span className="pill pill-breach">{activeAlerts} ALERT</span>
          ) : (
            <span className="pill pill-ok">NOMINAL</span>
          )}
        </div>

        {/* Live Crew Agent Cards */}
        {crewAgents.map((ag) => {
          const repo = ag.repoId ? repoById.get(ag.repoId) ?? null : null;
          const wearPct = repo ? Math.max(0, Math.min(100, Math.round(repo.driftScore))) : 18;
          const isFault = Boolean(
            repo && (repo.activeFaults.length > 0 || repo.hasCriticalBreach || repo.otel.errorCount > 0)
          );
          const isWeary = !isFault && wearPct >= 60;
          const wearTone = isFault ? 'is-sacred' : isWeary ? 'is-amber' : 'is-cyan';
          const statusLabel = isFault
            ? repo?.activeFaults.length
              ? 'FAULT'
              : 'BREACH'
            : ag.status === 'active'
            ? isWeary
              ? 'CHURNING'
              : 'ACTIVE'
            : ag.status === 'recent'
            ? 'RECENT'
            : 'IDLE';
          const statusCls = isFault
            ? 'pill-breach'
            : statusLabel === 'CHURNING'
            ? 'pill-warn'
            : statusLabel === 'ACTIVE'
            ? 'pill-ok'
            : 'pill-cyan';

          const relatedPeers = repo
            ? flowHops
                .filter((h) => h.from === repo.id || h.to === repo.id)
                .map((h) => (h.from === repo.id ? h.to : h.from))
                .slice(0, 2)
            : [];
          const wsCount = ag.workstreamIds.length;

          return (
            <button
              key={ag.id}
              type="button"
              data-testid={`pilot-row-${ag.name}`}
              className={`crew-watch-card ${isFault ? 'is-breach' : ''}`}
              disabled={!ag.repoId}
              onMouseEnter={() => {
                if (ag.repoId) onHoverRepo(ag.repoId);
              }}
              onMouseLeave={() => onHoverRepo(null)}
              onClick={() => {
                if (ag.repoId) onSelectRepo(ag.repoId);
              }}
            >
              <div className="row-between">
                <div className="crew-card-id">
                  <span className="surface-chip mono">{roleTag(ag.role)}</span>
                  <span className="mono crew-card-repo">{ag.repoId ?? ag.name}</span>
                  <span className="muted txt-xs crew-card-agent">{ag.name}</span>
                </div>
                <div className="chip-row">
                  <span className="muted mono txt-xs">{ag.lastSeenLabel}</span>
                  <span className={`pill ${statusCls}`}>{statusLabel}</span>
                </div>
              </div>

              <div className="crew-dual-bars mono">
                <div className="crew-bar-half">
                  <span className="wear-lbl">WEAR</span>
                  <div className="wear-track" aria-hidden="true">
                    <div
                      className={`wear-fill ${wearTone}`}
                      style={{ width: `${Math.max(5, wearPct)}%` }}
                    />
                  </div>
                  <span className={`wear-val ${wearTone}`}>{wearPct}%</span>
                </div>
                <div className="crew-bar-ctx">
                  <span className="wear-lbl">CTX</span>
                  <span className="muted">ctx n/a</span>
                </div>
              </div>

              <div className="crew-card-foot mono">
                <span>{ag.thread ? `#${ag.thread.replace(/^#/, '')}` : ag.role}</span>
                {wsCount > 0 && <span>· {wsCount} ws</span>}
                {relatedPeers.length > 0 && (
                  <span className="crew-hop-hint">· hop ({relatedPeers.join(', ')})</span>
                )}
              </div>
            </button>
          );
        })}

        {/* High-Dirty / Faulted Repo Callouts */}
        <div className="radar-watchlist-head" style={{ marginTop: 6 }}>
          <span className="section-title">ALERT &amp; HOTSPOT REPOS ({alertRepos.length})</span>
        </div>

        {alertRepos.map((repo) => {
          const isFault =
            repo.activeFaults.length > 0 || repo.hasCriticalBreach || repo.otel.errorCount > 0;
          const pal = getClusterPalette(repo.resourceCluster, repo.governanceSide === 'ontology');
          return (
            <button
              key={repo.id}
              type="button"
              data-testid={`repo-card-${repo.id}`}
              className={`repo-callout-row ${isFault ? 'is-breach' : ''}`}
              onMouseEnter={() => onHoverRepo(repo.id)}
              onMouseLeave={() => onHoverRepo(null)}
              onClick={() => onSelectRepo(repo.id)}
            >
              <div className="row-between">
                <div className="crew-card-id">
                  <span className="surface-chip mono">repo</span>
                  <span className="mono crew-card-repo">{repo.id}</span>
                  <span className="pill">{pal.label}</span>
                </div>
                <span className={`pill ${isFault ? 'pill-breach' : 'pill-warn'}`}>
                  {repo.activeFaults.length > 0
                    ? 'FAULT'
                    : repo.hasCriticalBreach
                    ? 'BREACH'
                    : `${repo.dirtyFiles}D`}
                </span>
              </div>
              <div className="crew-card-foot mono">
                <span>
                  {repo.dirtyFiles} dirty · {repo.branchCount} br · {repo.worktreeCount} wt
                  {repo.unpushedCommits > 0 ? ` · ${repo.unpushedCommits} unpushed` : ''}
                  {repo.otel.errorCount > 0 ? ` · ${repo.otel.errorCount} OTLP err` : ''}
                </span>
              </div>
            </button>
          );
        })}
      </div>
    );
  };

  const renderRadarBuildupTab = () => {
    const hotspotCount = buildupRepos.filter(
      (r) => r.dirtyFiles > 0 || r.worktreeCount > 0 || r.unpushedCommits > 0 || r.branchCount > 2
    ).length;

    return (
      <div className="rail-stack" data-testid="radar-buildup-list">
        <div className="radar-watchlist-head">
          <span className="section-title">DIRTY &amp; WORKTREE HOTSPOTS</span>
          <span className="pill pill-warn">{hotspotCount} repos</span>
        </div>

        {buildupRepos.map((repo) => {
          const isFault =
            repo.activeFaults.length > 0 || repo.hasCriticalBreach || repo.otel.errorCount > 0;
          const pal = getClusterPalette(repo.resourceCluster, repo.governanceSide === 'ontology');
          const zone = getFactoryZone(repo);

          return (
            <button
              key={repo.id}
              type="button"
              data-testid={`repo-card-${repo.id}`}
              className={`buildup-row ${isFault ? 'is-breach' : ''}`}
              onMouseEnter={() => onHoverRepo(repo.id)}
              onMouseLeave={() => onHoverRepo(null)}
              onClick={() => onSelectRepo(repo.id)}
            >
              <div className="row-between">
                <div className="crew-card-id">
                  <span className="mono buildup-repo-name">{repo.id}</span>
                  <span
                    className={`pill ${
                      repo.governanceSide === 'ontology' ? 'pill-cyan' : 'pill-violet'
                    }`}
                  >
                    {pal.label || zone.shortLabel}
                  </span>
                </div>
                <span className="muted mono txt-xs" aria-hidden="true">
                  ›
                </span>
              </div>

              <div className="chip-row mono">
                {isFault && (
                  <span className="pill pill-breach">
                    {repo.activeFaults.length > 0
                      ? 'FAULT'
                      : repo.hasCriticalBreach
                      ? 'BREACH'
                      : `${repo.otel.errorCount} ERR`}
                  </span>
                )}
                {repo.worktreeCount > 0 && (
                  <span className="pill pill-cyan">{repo.worktreeCount} WT</span>
                )}
                {repo.branchCount > 1 && <span className="pill">{repo.branchCount} BR</span>}
                {repo.dirtyFiles > 0 && (
                  <span className="pill pill-warn">{repo.dirtyFiles} dirty</span>
                )}
                {repo.unpushedCommits > 0 && (
                  <span className="pill">{repo.unpushedCommits} unpushed</span>
                )}
                {!isFault &&
                  repo.worktreeCount === 0 &&
                  repo.dirtyFiles === 0 &&
                  repo.unpushedCommits === 0 && <span className="pill pill-ok">clean</span>}
              </div>
            </button>
          );
        })}
      </div>
    );
  };

  const renderRadarFlowTab = () => {
    const recentSpans = state?.otel?.recentSpans ?? [];
    const verdicts = state?.verdicts ?? [];
    const copyForkCount = (state?.similarityLinks ?? []).filter((l) => l.score >= 0.72).length;

    return (
      <div className="rail-stack" data-testid="radar-flow-panel">
        {/* Live Agent Hops & Topology */}
        <section className="rail-section">
          <div className="section-head">
            <h3 className="section-title">LIVE AGENT HOPS &amp; TOPOLOGY</h3>
            <span className="pill pill-warn">{flowHops.length} hops</span>
          </div>

          <div className="flow-hop-wrap">
            {flowHops.map((h) => (
              <button
                key={`${h.from}->${h.to}`}
                type="button"
                data-testid={`flow-hop-${h.from}-${h.to}`}
                className="flow-hop-chip mono"
                onMouseEnter={() => {
                  onHoverRepo(h.to);
                  onHoverPeerRepo(h.to);
                }}
                onMouseLeave={() => {
                  onHoverRepo(null);
                  onHoverPeerRepo(null);
                }}
                onClick={() => onSelectRepo(h.to)}
                title={`Jump to ${h.to} (linked from ${h.from})`}
              >
                {h.from} → {h.to}
              </button>
            ))}
          </div>

          <div className="row-between txt-xs muted" style={{ marginTop: 4 }}>
            <span>Edges</span>
            <div className="chip-row mono">
              <span className="pill pill-cyan">{state?.lineageLinks.length ?? 0} lineage</span>
              <span className="pill pill-ok">{state?.similarityLinks.length ?? 0} sim</span>
              {copyForkCount > 0 && <span className="pill pill-warn">{copyForkCount} fork</span>}
            </div>
          </div>
        </section>

        {/* Resource Clusters */}
        <section className="rail-section">
          <div className="section-head">
            <h3 className="section-title">RESOURCE CLUSTERS</h3>
            <span className="muted mono txt-xs">{sortedRepos.length} repos</span>
          </div>
          <div className="chip-row" style={{ flexWrap: 'wrap' }}>
            {clusterCounts.map((c) => (
              <span
                key={c.label}
                className={`pill mono ${c.isOnto ? 'pill-cyan' : 'pill-violet'}`}
              >
                {c.label} {c.count}
              </span>
            ))}
          </div>
        </section>

        {/* Recent OTel & Guardrail Runs */}
        <section className="rail-section" data-testid="radar-otel-panel">
          <div className="section-head">
            <h3 className="section-title">RECENT OTEL &amp; GUARDRAIL RUNS</h3>
            <span className="muted mono txt-xs">{recentSpans.length}</span>
          </div>

          {recentSpans.length === 0 ? (
            <div className="muted txt-xs">No OTLP spans recorded yet.</div>
          ) : (
            <div className="form-stack">
              {recentSpans.slice(0, 10).map((span) => {
                const isErr = span.statusCode === 'ERROR';
                return (
                  <button
                    key={`${span.traceId}-${span.spanId}-${String(span.id)}`}
                    type="button"
                    data-testid="otel-span-row"
                    className={`rail-otel-row ${isErr ? 'is-error' : ''}`}
                    disabled={!span.repoId}
                    onMouseEnter={() => {
                      if (span.repoId) onHoverRepo(span.repoId);
                    }}
                    onMouseLeave={() => onHoverRepo(null)}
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
                    <div className="mono txt-xs otel-op-clip muted" title={span.operation}>
                      {span.parentSpanId ? '↳ ' : ''}
                      {span.operation}
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </section>

        {/* Append-Only Verdict Audit Log */}
        <section className="rail-section">
          <div className="section-head">
            <h3 className="section-title">AUDIT LOG (VERDICTS)</h3>
            <span className="muted mono txt-xs">{verdicts.length}</span>
          </div>

          {verdicts.length === 0 ? (
            <div className="muted txt-xs">No verdicts recorded yet.</div>
          ) : (
            <div className="form-stack">
              {verdicts.slice(-6).reverse().map((v) => (
                <button
                  key={v.id}
                  type="button"
                  className="audit-log-row"
                  onMouseEnter={() => onHoverRepo(v.repoId)}
                  onMouseLeave={() => onHoverRepo(null)}
                  onClick={() => onSelectRepo(v.repoId)}
                >
                  <div className="row-between">
                    <div className="chip-row">
                      <span className="pill pill-cyan">{v.action}</span>
                      <span className="mono txt-xs fw-bold">{v.repoId}</span>
                    </div>
                    <span className="muted mono txt-xs">#{v.id}</span>
                  </div>
                  <div className="muted txt-xs otel-op-clip">{v.rationale}</div>
                </button>
              ))}
            </div>
          )}
        </section>
      </div>
    );
  };

  /* =========================================================================
     ACTIVE PEAK MICROSCOPE TABS: Live | Code | Runs
     ========================================================================= */
  const renderPlotLiveTab = () => {
    if (!selectedRepo) return null;
    const crew = selectedRepo.crew;
    const agentsHere = crew?.agents ?? [];

    return (
      <div className="rail-stack" data-testid="plot-live-panel">
        {/* Live Crew On This Peak + Clickable -> peer-repo Hop Pills */}
        <section className="rail-section" data-testid="repo-crew-card">
          <div className="section-head">
            <h3 className="section-title">LIVE CREW ON THIS PEAK</h3>
            <span className="pill mono">{agentsHere.length}</span>
          </div>

          {agentsHere.length === 0 ? (
            <div className="muted txt-xs">No active crew agents currently pinned to this peak.</div>
          ) : (
            <div className="form-stack">
              {agentsHere.map((ag) => {
                const wearPct = Math.max(0, Math.min(100, Math.round(selectedRepo.driftScore)));
                const wearTone =
                  selectedRepo.activeFaults.length > 0 || selectedRepo.hasCriticalBreach
                    ? 'is-sacred'
                    : wearPct >= 60
                    ? 'is-amber'
                    : 'is-cyan';
                return (
                  <div key={ag.id} className="crew-live-box">
                    <div className="row-between">
                      <div className="crew-card-id">
                        <span className="surface-chip mono">{roleTag(ag.role)}</span>
                        <strong className="mono txt-xs">{ag.name}</strong>
                        <span className={`pill ${ag.status === 'active' ? 'pill-ok' : 'pill-cyan'}`}>
                          {ag.status.toUpperCase()}
                        </span>
                      </div>
                      <span className="muted mono txt-xs">{ag.lastSeenLabel}</span>
                    </div>

                    {selectedPeerIds.length > 0 && (
                      <div className="peer-hop-row">
                        {selectedPeerIds.slice(0, 4).map((peerId) => (
                          <button
                            key={peerId}
                            type="button"
                            data-testid={`peer-hop-${peerId}`}
                            className="peer-hop-pill mono"
                            onMouseEnter={() => {
                              onHoverPeerRepo(peerId);
                              onHoverRepo(peerId);
                            }}
                            onMouseLeave={() => {
                              onHoverPeerRepo(null);
                              onHoverRepo(null);
                            }}
                            onClick={() => onHopToPeerRepo(peerId)}
                            title={`Jump to peer ${peerId} (pushes ${selectedRepo.id} onto back-stack)`}
                          >
                            → {peerId}
                          </button>
                        ))}
                      </div>
                    )}

                    <div className="crew-dual-bars mono">
                      <div className="crew-bar-half">
                        <span className="wear-lbl">WEAR</span>
                        <div className="wear-track" aria-hidden="true">
                          <div
                            className={`wear-fill ${wearTone}`}
                            style={{ width: `${Math.max(5, wearPct)}%` }}
                          />
                        </div>
                        <span className={`wear-val ${wearTone}`}>{wearPct}%</span>
                      </div>
                      <div className="crew-bar-ctx">
                        <span className="wear-lbl">CTX</span>
                        <span className="muted">ctx n/a</span>
                      </div>
                    </div>

                    <div className="muted txt-xs otel-op-clip">
                      {ag.role}
                      {ag.thread ? ` · #${ag.thread.replace(/^#/, '')}` : ''}
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* Connected Peers Strip (always reachable even when 0 crew pinned here) */}
          {agentsHere.length === 0 && selectedPeerIds.length > 0 && (
            <div className="form-stack" style={{ marginTop: 4 }}>
              <span className="muted txt-xs mono">CONNECTED PEERS (GOLDEN ARCS):</span>
              <div className="peer-hop-row">
                {selectedPeerIds.map((peerId) => (
                  <button
                    key={peerId}
                    type="button"
                    data-testid={`peer-hop-${peerId}`}
                    className="peer-hop-pill mono"
                    onMouseEnter={() => {
                      onHoverPeerRepo(peerId);
                      onHoverRepo(peerId);
                    }}
                    onMouseLeave={() => {
                      onHoverPeerRepo(null);
                      onHoverRepo(null);
                    }}
                    onClick={() => onHopToPeerRepo(peerId)}
                  >
                    → {peerId}
                  </button>
                ))}
              </div>
            </div>
          )}
        </section>

        {/* Active Fault Lease Fencing surfaced prominently when active */}
        {activeFault && renderFaultDrill()}

        {/* Worktrees & Dirty Paths Summary */}
        <section
          className={`rail-section ${
            focusedPile === 'worktrees' || focusedPile === 'dirty' ? 'is-highlighted' : ''
          }`}
          aria-label="Worktrees and Dirty Paths"
        >
          <div className="section-head">
            <h3 className="section-title">WORKTREES &amp; DIRTY PATHS</h3>
            <div className="chip-row mono">
              <span className="pill">{selectedRepo.worktreeCount} wt</span>
              <span className={`pill ${selectedRepo.dirtyFiles > 0 ? 'pill-warn' : ''}`}>
                {selectedRepo.dirtyFiles} dirty
              </span>
            </div>
          </div>

          <div className="chip-row mono" style={{ flexWrap: 'wrap' }}>
            <span className="pill">{selectedRepo.branchCount} branches</span>
            {selectedRepo.staleBranchCount > 0 && (
              <span className="pill pill-warn">{selectedRepo.staleBranchCount} stale</span>
            )}
            <span className="pill">{selectedRepo.unpushedCommits} unpushed</span>
            <span className="pill">elev {selectedRepo.elevation.toFixed(2)}</span>
          </div>

          {selectedRepo.branches.length > 0 && (
            <div className="branch-mini-list mono">
              {selectedRepo.branches.slice(0, 6).map((b) => (
                <div key={b.name} className="row-between txt-xs branch-mini-row">
                  <span className={b.current ? 'ro-cy fw-bold' : 'muted'}>
                    {b.current ? '* ' : '  '}
                    {b.name}
                  </span>
                  <span className={b.stale ? 'ro-am' : 'muted'}>
                    {b.ageDays}d{b.stale ? ' stale' : ''}
                  </span>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Fault drill when clear */}
        {!activeFault && renderFaultDrill()}
      </div>
    );
  };

  const renderPlotCodeTab = () => {
    if (!selectedRepo) return null;
    const asmt = selectedRepo.assessment;

    return (
      <div className="rail-stack" data-testid="plot-code-panel">
        {/* Guardrails & Context-Scoped Fixes */}
        <section className="rail-section" aria-label="Guardrails and Context-Scoped Fixes">
          <div className="section-head">
            <h3 className="section-title">
              GUARDRAILS ({selectedRepo.passingGuardrails}/{selectedRepo.totalGuardrails})
            </h3>
            <span className="muted txt-xs">
              {failingGuardrails.length === 0
                ? 'All passing'
                : `${failingGuardrails.length} actionable`}
            </span>
          </div>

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
                    <strong className="txt-xs">{g.label}</strong>
                    <span className={`pill ${pillCls}`}>{g.status.toUpperCase()}</span>
                  </div>
                  <div className="muted txt-xs">{g.detail}</div>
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

        {/* Copy-Fork & Similarity Peers */}
        {(selectedRepo.similarRepos.length > 0 || asmt.copyForkOf.length > 0) && (
          <section className="rail-section" aria-label="Similarity and Copy-Fork Peers">
            <div className="section-head">
              <h3 className="section-title">COPY-FORK &amp; SIMILARITY PEERS</h3>
            </div>

            {asmt.copyForkOf.length > 0 && (
              <div className="chip-row" style={{ flexWrap: 'wrap' }}>
                {asmt.copyForkOf.map((cf) => (
                  <button
                    key={cf.repoId}
                    type="button"
                    className="peer-hop-pill mono"
                    onMouseEnter={() => {
                      onHoverPeerRepo(cf.repoId);
                      onHoverRepo(cf.repoId);
                    }}
                    onMouseLeave={() => {
                      onHoverPeerRepo(null);
                      onHoverRepo(null);
                    }}
                    onClick={() => onHopToPeerRepo(cf.repoId)}
                  >
                    → FORK {cf.repoId} ({Math.round(cf.score * 100)}%)
                  </button>
                ))}
              </div>
            )}

            <div className="form-stack">
              {selectedRepo.similarRepos.map((sim) => (
                <button
                  key={sim.repoId}
                  type="button"
                  className="buildup-row"
                  onMouseEnter={() => {
                    onHoverPeerRepo(sim.repoId);
                    onHoverRepo(sim.repoId);
                  }}
                  onMouseLeave={() => {
                    onHoverPeerRepo(null);
                    onHoverRepo(null);
                  }}
                  onClick={() => onHopToPeerRepo(sim.repoId)}
                >
                  <div className="row-between">
                    <span className="mono txt-xs fw-bold">→ {sim.repoId}</span>
                    <span className="pill pill-cyan">{Math.round(sim.score * 100)}%</span>
                  </div>
                  {sim.sharedTerms.length > 0 && (
                    <div className="muted mono txt-xs otel-op-clip">
                      shared: {sim.sharedTerms.slice(0, 4).join(', ')}
                    </div>
                  )}
                </button>
              ))}
            </div>
          </section>
        )}

        {/* Observed Practices & Ontology / Contract Evidence */}
        <section className="rail-section" aria-label="Observed Practices and Contracts">
          <div className="section-head">
            <h3 className="section-title">
              ONTOLOGY &amp; CONTRACTS ({selectedRepo.practices.length})
            </h3>
            {asmt.contractCount > 0 && (
              <span className="pill pill-cyan">{asmt.contractCount} contracts</span>
            )}
          </div>
          {selectedRepo.practices.length === 0 ? (
            <div className="muted txt-xs">No declarative practice rules matched yet.</div>
          ) : (
            <div className="form-stack">
              {selectedRepo.practices.map((p) => (
                <div
                  key={p.ruleId}
                  className={`evidence-card ${focusedRuleId === p.ruleId ? 'is-focused' : ''}`}
                >
                  <strong className="txt-xs">{p.intuitivePractice}</strong>
                  <div className="chip-row">
                    <span className="pill pill-cyan">{p.ontologyAxis}</span>
                    <span className="muted txt-xs">{p.formalTerm}</span>
                  </div>
                  {p.evidence.slice(0, 1).map((ev, idx) => (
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

        {/* Tier-B Quarantine Workbench */}
        {renderQuarantineWorkbench()}

        {/* Append-Only Verdict Form */}
        <section className="rail-section" aria-label="Append-Only Verdict History">
          <div className="section-head">
            <h3 className="section-title">APPEND-ONLY VERDICTS ({repoVerdicts.length})</h3>
            <span className="muted mono txt-xs">supersedes_id</span>
          </div>

          {repoVerdicts.length > 0 && (
            <div className="form-stack">
              {repoVerdicts.map((v) => (
                <div
                  key={v.id}
                  data-testid="verdict-item"
                  className={`verdict-item ${v.supersededByIds.length > 0 ? 'is-superseded' : ''}`}
                >
                  <div className="chip-row">
                    <span className="mono fw-bold txt-xs">#{v.id}</span>
                    <span className="pill pill-cyan">{v.action}</span>
                    {v.supersedesId !== null && (
                      <span className="pill">Supersedes #{v.supersedesId}</span>
                    )}
                  </div>
                  <div className="txt-xs">{v.rationale}</div>
                  <div className="muted mono txt-xs">{v.createdAt}</div>
                </div>
              ))}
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
                  <option value="">None (new)</option>
                  {repoVerdicts.map((v) => (
                    <option key={v.id} value={String(v.id)}>
                      #{v.id} ({v.action})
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
              {busyAction === 'verdict' ? 'Appending…' : 'Record Verdict'}
            </button>
          </form>
        </section>
      </div>
    );
  };

  const renderPlotRunsTab = () => {
    if (!selectedRepo) return null;
    const maxDur = Math.max(1, ...repoOtelSpans.map((s) => s.durationMs));

    return (
      <div className="rail-stack" data-testid="plot-runs-panel">
        {/* Repo OTLP Span Waterfall */}
        <section className="rail-section" data-testid="repo-otel-card">
          <div className="section-head">
            <h3 className="section-title">OTLP SPAN WATERFALL</h3>
            <div className="chip-row mono">
              {selectedRepo.otel.errorCount > 0 && (
                <span className="pill pill-breach">{selectedRepo.otel.errorCount} ERR</span>
              )}
              <span className="pill pill-cyan">{repoOtelSpans.length} spans</span>
            </div>
          </div>

          {repoOtelSpans.length === 0 ? (
            <div className="muted txt-xs">
              No OTLP spans pinned to <span className="mono">{selectedRepo.id}</span> yet.
            </div>
          ) : (
            <div className="form-stack">
              {repoOtelSpans.map((span) => {
                const isErr = span.statusCode === 'ERROR';
                const barPct = Math.max(5, Math.min(100, (span.durationMs / maxDur) * 100));
                return (
                  <div
                    key={`${span.traceId}-${span.spanId}-${String(span.id)}`}
                    className={`rail-otel-row is-static-row ${isErr ? 'is-error' : ''}`}
                  >
                    <div className="row-between">
                      <span className="mono txt-xs fw-bold otel-op-clip">{span.operation}</span>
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
                    <div className="otel-dur-track">
                      <div
                        className={`otel-dur-fill ${isErr ? 'is-error' : ''}`}
                        style={{ width: `${barPct}%` }}
                      />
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

        {/* Recent Commits & Milestones */}
        <section className="rail-section" aria-label="Recent Commits and Milestones">
          <div className="section-head">
            <h3 className="section-title">RECENT COMMITS &amp; MILESTONES</h3>
            <span className="pill pill-ok">{selectedRepo.milestoneCount} ms</span>
          </div>

          {selectedRepo.recentCommits.length === 0 ? (
            <div className="muted txt-xs">No recent commits in window.</div>
          ) : (
            <div className="form-stack">
              {selectedRepo.recentCommits.slice(0, 12).map((c) => (
                <div
                  key={`${c.sha}-${c.timestamp}`}
                  className={`commit-mini-row ${c.isMilestone ? 'is-milestone' : ''}`}
                >
                  <div className="row-between mono txt-xs">
                    <span className={c.isMilestone ? 'ro-em fw-bold' : 'ro-cy'}>
                      {c.isMilestone ? '◆ ' : ''}
                      {c.sha.slice(0, 7)}
                    </span>
                    <span className="muted">{formatAgeHours(c.ageHours)}</span>
                  </div>
                  <div className="txt-xs otel-op-clip">{c.message}</div>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    );
  };

  const isMicroscope = online && railMode === 'microscope' && selectedRepo !== null;

  return (
    <aside
      className="microscope-rail"
      data-testid="microscope-rail"
      aria-label="Flow Radar and Active Peak Microscope Rail"
    >
      <div className="rail-header">
        <div className="rail-title-wrap">
          <span className="stage-label">
            {isMicroscope ? 'ACTIVE PEAK · MICROSCOPE' : 'FLOW & ANOMALY RADAR'}
          </span>
          <h2 className="rail-title">
            {!online
              ? 'Telemetry Offline'
              : isMicroscope && selectedRepo
              ? selectedRepo.id
              : 'Crew, Build-Up & Flow'}
          </h2>
        </div>

        <div className="rail-head-actions">
          {isMicroscope && (
            <button
              type="button"
              className="topbar-ctrl-btn"
              data-testid="back-to-radar-btn"
              onClick={onBackClick}
              title={
                prevRepoId
                  ? `Return to previous peak ${prevRepoId}`
                  : 'Esc · Return to Flow & Anomaly Radar'
              }
            >
              ← {prevRepoId ?? 'Radar'}
            </button>
          )}
          {onCollapseRail && (
            <button
              type="button"
              className="topbar-ctrl-btn rail-collapse-glyph"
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

      {/* Compact Active Peak Summary Strip */}
      {isMicroscope && selectedRepo && (
        <div className="plot-meta-strip mono">
          <div className="chip-row" style={{ flexWrap: 'wrap' }}>
            <span className="plot-branch-name">{selectedRepo.currentBranch}</span>
            <span
              className={`pill ${
                selectedRepo.governanceSide === 'ontology' ? 'pill-cyan' : 'pill-violet'
              }`}
            >
              {getFactoryZone(selectedRepo).shortLabel}
            </span>
            <span
              className={`pill ${
                selectedRepo.activeFaults.length > 0 || selectedRepo.hasCriticalBreach
                  ? 'pill-breach'
                  : selectedRepo.healthPct === 100
                  ? 'pill-ok'
                  : 'pill-warn'
              }`}
            >
              {selectedRepo.activeFaults.length > 0
                ? 'FAULT'
                : selectedRepo.hasCriticalBreach
                ? 'BREACH'
                : `HLTH ${selectedRepo.healthPct}%`}
            </span>
            <span className="pill">
              {
                getClusterPalette(
                  selectedRepo.resourceCluster,
                  selectedRepo.governanceSide === 'ontology'
                ).label
              }
            </span>
          </div>
          <div className="muted txt-xs">
            {selectedRepo.dirtyFiles} dirty · {selectedRepo.branchCount} br ·{' '}
            {selectedRepo.worktreeCount} wt · {selectedRepo.unpushedCommits} unpushed ·{' '}
            {selectedRepo.otel.spanCount} spans
          </div>
        </div>
      )}

      {/* Symmetric 3-Tab Underline Bar: Overview (Crew/Build-Up/Flow) vs Microscope (Live/Code/Runs) */}
      {online &&
        (isMicroscope && selectedRepo ? (
          <div className="rail-tabs" role="tablist" aria-label="Active peak microscope tabs">
            <button
              type="button"
              role="tab"
              data-testid="plot-tab-live"
              aria-selected={plotTab === 'live'}
              className={`rail-tab ${plotTab === 'live' ? 'active' : ''}`}
              onClick={() => onSetPlotTab('live')}
            >
              <span>Live</span>
              <span className="tab-badge">{selectedRepo.crew?.agents.length ?? 0}</span>
            </button>
            <button
              type="button"
              role="tab"
              data-testid="plot-tab-code"
              aria-selected={plotTab === 'code'}
              className={`rail-tab ${plotTab === 'code' ? 'active' : ''}`}
              onClick={() => onSetPlotTab('code')}
            >
              <span>Code</span>
              <span className="tab-badge">{selectedRepo.guardrails.length}</span>
            </button>
            <button
              type="button"
              role="tab"
              data-testid="plot-tab-runs"
              aria-selected={plotTab === 'runs'}
              className={`rail-tab ${plotTab === 'runs' ? 'active' : ''}`}
              onClick={() => onSetPlotTab('runs')}
            >
              <span>Runs</span>
              <span className="tab-badge">
                {repoOtelSpans.length + selectedRepo.recentCommits.length}
              </span>
            </button>
          </div>
        ) : (
          <div className="rail-tabs" role="tablist" aria-label="Flow and anomaly radar tabs">
            <button
              type="button"
              role="tab"
              data-testid="radar-tab-crew"
              aria-selected={radarTab === 'crew'}
              className={`rail-tab ${radarTab === 'crew' ? 'active' : ''}`}
              onClick={() => onSetRadarTab('crew')}
            >
              <span>Crew</span>
              <span className="tab-badge">{crewAgents.length}</span>
            </button>
            <button
              type="button"
              role="tab"
              data-testid="radar-tab-buildup"
              aria-selected={radarTab === 'buildup'}
              className={`rail-tab ${radarTab === 'buildup' ? 'active' : ''}`}
              onClick={() => onSetRadarTab('buildup')}
            >
              <span>Build-Up</span>
              <span className="tab-badge">{buildupRepos.length}</span>
            </button>
            <button
              type="button"
              role="tab"
              data-testid="radar-tab-flow"
              aria-selected={radarTab === 'flow'}
              className={`rail-tab ${radarTab === 'flow' ? 'active' : ''}`}
              onClick={() => onSetRadarTab('flow')}
            >
              <span>Flow</span>
              <span className="tab-badge">{flowHops.length}</span>
            </button>
          </div>
        ))}

      <div className="rail-scroll">
        {is3am && (
          <div className="lock-notice" data-testid="lock-3am-notice">
            {isStaticDemo
              ? '3 AM LOCK (DEMO PREVIEW) — Read-only replay; in live local mode mutations return HTTP 423 Locked.'
              : 'Locked in 3 AM posture — switch to Observe for mutations (Tier-C Patch Export & OTLP ingest stay active).'}
          </div>
        )}

        {!isStaticDemo && readOnlyExternal && (
          <div className="lock-notice" data-testid="external-readonly-notice">
            External Read-Only Mode (Tier A) — direct writes return HTTP 403; use Tier-B Quarantine
            to clone &amp; export patches safely.
          </div>
        )}

        {!online ? (
          <section className="rail-section">
            <div className="section-head">
              <h3 className="section-title">INSPECTOR STATUS</h3>
              <span className="pill pill-warn">ctx ?</span>
            </div>
            <div className="muted txt-xs">
              Docked rail stays open with zero blocking modals. Reconnect telemetry to inspect 3D
              plots, live OTel spans, crew workstreams, and append-only verdicts.
            </div>
          </section>
        ) : isMicroscope ? (
          plotTab === 'code' ? (
            renderPlotCodeTab()
          ) : plotTab === 'runs' ? (
            renderPlotRunsTab()
          ) : (
            renderPlotLiveTab()
          )
        ) : radarTab === 'buildup' ? (
          renderRadarBuildupTab()
        ) : radarTab === 'flow' ? (
          renderRadarFlowTab()
        ) : (
          renderRadarCrewTab()
        )}
      </div>
    </aside>
  );
}
