import type {
  ActionReceipt,
  AgentCheckinHop,
  AppMode,
  AppRegistryAssessment,
  AssessmentSummary,
  BranchInfo,
  ContractAssessment,
  CopyForkRef,
  FaultRecord,
  GuardrailCheck,
  GuardrailSummaryItem,
  HudState,
  IdentityCollision,
  LapStatus,
  LineageLink,
  OntologyCoverageItem,
  OtelSpan,
  OtelSpanSource,
  OtelStatusCode,
  OtelSummary,
  OtelTraceHop,
  PracticeMatch,
  ProgressAgent,
  ProgressAgentStatus,
  ProgressAgentToWorkstreamEdge,
  ProgressFeedState,
  ProgressFlow,
  ProgressFlowAgent,
  ProgressFlowRepo,
  ProgressFlowWorkstream,
  ProgressItem,
  ProgressItemState,
  ProgressJob,
  ProgressSection,
  ProgressWorkstreamToRepoEdge,
  QuarantineDiffExport,
  RecentCommit,
  RegistryAssessment,
  RepoAssessment,
  RepoCrewState,
  RepoCrewWorkstream,
  RepoOtelSummary,
  RepoTelemetry,
  RuntimeMode,
  SimilarRepoRef,
  SimilarityLink,
  SnapshotRecord,
  TraceHop,
  VerdictRecord,
  WriteIntentRecord,
} from './types';

type RawObj = Record<string, unknown>;

const DEFAULT_MODULES: Record<string, boolean> = {
  'core-topography': true,
  'structural-similarity': true,
  'trace-theatre-otel': true,
  'safety-quarantine': true,
  'crew-progress-flow': true,
  'broadcast-obs': true,
  'self-tap-onboarding': true,
};

function asObj(v: unknown): RawObj {
  return v && typeof v === 'object' && !Array.isArray(v) ? (v as RawObj) : {};
}

function asArr(v: unknown): unknown[] {
  return Array.isArray(v) ? v : [];
}

function asStr(v: unknown, fallback = ''): string {
  return typeof v === 'string' ? v : fallback;
}

function asNullableStr(v: unknown): string | null {
  return typeof v === 'string' && v.length > 0 ? v : null;
}

function asNum(v: unknown, fallback = 0): number {
  return typeof v === 'number' && Number.isFinite(v) ? v : fallback;
}

function asNullableNum(v: unknown): number | null {
  return typeof v === 'number' && Number.isFinite(v) ? v : null;
}

function asBool(v: unknown, fallback = false): boolean {
  return typeof v === 'boolean' ? v : fallback;
}

/**
 * Merges query parameters from both `window.location.search` and any `?…` segment
 * trailing a hash route (e.g. `#/demo?obs=1&trace=1`). Search params win on duplicates.
 */
export function getEffectiveSearchParams(): URLSearchParams {
  if (typeof window === 'undefined') return new URLSearchParams();
  const merged = new URLSearchParams();
  const hash = window.location.hash || '';
  const hashQ = hash.indexOf('?');
  if (hashQ >= 0) {
    const hashParams = new URLSearchParams(hash.slice(hashQ + 1));
    hashParams.forEach((value, key) => {
      merged.set(key, value);
    });
  }
  const searchParams = new URLSearchParams(window.location.search || '');
  searchParams.forEach((value, key) => {
    merged.set(key, value);
  });
  return merged;
}

function isLoopbackHost(hostname: string): boolean {
  const h = hostname.toLowerCase();
  return h === 'localhost' || h === '127.0.0.1' || h === '::1' || h === '[::1]';
}

/**
 * Runtime detection contract (zero /api/* 404 guarantee on static hosts):
 *  1. ?mode=demo or ?replay=1 -> 'static-demo'
 *  2. ?mode=live -> 'live'
 *  3. window.location.protocol === 'file:' -> 'static-demo'
 *  4. <meta name="holotopo-runtime" content="live" /> -> 'live'
 *  5. Vite dev (import.meta.env.DEV) on loopback -> 'live'
 *  6. Otherwise (GitHub Pages, vite preview, static CDN) -> 'static-demo'
 */
export function resolveRuntimeMode(): RuntimeMode {
  if (typeof window === 'undefined') return 'static-demo';

  const params = getEffectiveSearchParams();
  const modeParam = (params.get('mode') || '').toLowerCase();
  const replayParam = params.get('replay');

  if (modeParam === 'demo' || replayParam === '1' || replayParam === 'true') {
    return 'static-demo';
  }
  if (modeParam === 'live') {
    return 'live';
  }
  if (window.location.protocol === 'file:') {
    return 'static-demo';
  }

  if (typeof document !== 'undefined') {
    const meta = document.querySelector('meta[name="holotopo-runtime"]');
    const content = (meta?.getAttribute('content') || '').trim().toLowerCase();
    if (content === 'live') {
      return 'live';
    }
  }

  const isViteDev = Boolean((import.meta as ImportMeta & { env?: { DEV?: boolean } }).env?.DEV);
  if (isViteDev && isLoopbackHost(window.location.hostname)) {
    return 'live';
  }

  return 'static-demo';
}

export function isSimulatedOffline(): boolean {
  if (typeof window === 'undefined') return false;
  const params = getEffectiveSearchParams();
  const val = params.get('simulateOffline');
  return val === '1' || val === 'true';
}

function normalizeOtelStatus(raw: unknown): OtelStatusCode {
  const s = asStr(raw).toUpperCase();
  if (s === 'ERROR' || s === 'STATUS_CODE_ERROR' || raw === 2) return 'ERROR';
  if (s === 'OK' || s === 'STATUS_CODE_OK' || raw === 1) return 'OK';
  return 'UNSET';
}

function normalizeOtelSource(raw: unknown): OtelSpanSource {
  const s = asStr(raw).toLowerCase();
  if (s === 'internal_scan') return 'internal_scan';
  return 'otlp_direct';
}

function normalizeOtelSpan(raw: unknown, idx: number): OtelSpan {
  const o = asObj(raw);
  return {
    id: (o.id as number | string) ?? idx,
    traceId: asStr(o.traceId ?? o.trace_id),
    spanId: asStr(o.spanId ?? o.span_id),
    parentSpanId: asNullableStr(o.parentSpanId ?? o.parent_span_id),
    serviceName: asStr(o.serviceName ?? o.service_name, 'unknown-service'),
    repoId: asNullableStr(o.repoId ?? o.repo_id),
    operation: asStr(o.operation ?? o.name, 'span'),
    statusCode: normalizeOtelStatus(o.statusCode ?? o.status_code),
    durationMs: asNum(o.durationMs ?? o.duration_ms, 0),
    startedAt: asStr(o.startedAt ?? o.started_at ?? o.timestamp),
    source: normalizeOtelSource(o.source),
    attributes: asObj(o.attributes),
  };
}

function normalizeOtelTraceHop(raw: unknown, idx: number): OtelTraceHop {
  const o = asObj(raw);
  const spanId = asStr(o.spanId ?? o.span_id, `span-${idx}`);
  return {
    id: asStr(o.id, `otel-${spanId}-${idx}`),
    traceId: asStr(o.traceId ?? o.trace_id),
    spanId,
    parentSpanId: asNullableStr(o.parentSpanId ?? o.parent_span_id),
    repoId: asNullableStr(o.repoId ?? o.repo_id),
    serviceName: asStr(o.serviceName ?? o.service_name, 'service'),
    operation: asStr(o.operation ?? o.name, 'span'),
    durationMs: asNum(o.durationMs ?? o.duration_ms, 0),
    statusCode: normalizeOtelStatus(o.statusCode ?? o.status_code),
    source: normalizeOtelSource(o.source),
    timestamp: asStr(o.timestamp ?? o.startedAt ?? o.started_at),
  };
}

function normalizeAgentStatus(raw: unknown): ProgressAgentStatus {
  const s = asStr(raw, 'idle').toLowerCase();
  if (s === 'active' || s === 'recent') return s;
  return 'idle';
}

function normalizeItemState(raw: unknown): ProgressItemState {
  const s = asStr(raw, 'open').toLowerCase();
  if (s === 'done' || s === 'blocked') return s;
  return 'open';
}

function normalizeProgressAgent(raw: unknown, idx: number): ProgressAgent {
  const o = asObj(raw);
  const name = asStr(o.name, `agent-${idx}`);
  return {
    id: asStr(o.id, `agent:${name}:${idx}`),
    name,
    canonicalName: asStr(o.canonicalName ?? o.canonical_name, name.toLowerCase()),
    role: asStr(o.role, 'crew'),
    status: normalizeAgentStatus(o.status),
    lastSeen: asNullableNum(o.lastSeen ?? o.last_seen),
    lastSeenAt: asNullableStr(o.lastSeenAt ?? o.last_seen_at),
    lastSeenAgeSeconds: asNullableNum(o.lastSeenAgeSeconds ?? o.last_seen_age_seconds),
    lastSeenLabel: asStr(o.lastSeenLabel ?? o.last_seen_label, 'unknown'),
    thread: asStr(o.thread),
    repoId: asNullableStr(o.repoId ?? o.repo_id),
    duplicateIdentity: asBool(o.duplicateIdentity ?? o.duplicate_identity, false),
    workstreamIds: asArr(o.workstreamIds ?? o.workstream_ids)
      .map((x) => asStr(x))
      .filter(Boolean),
  };
}

function normalizeRepoCrew(raw: unknown): RepoCrewState {
  const o = asObj(raw);
  const agents = asArr(o.agents).map(normalizeProgressAgent);
  const workstreams: RepoCrewWorkstream[] = asArr(o.workstreams).map((w, idx) => {
    const wo = asObj(w);
    return {
      id: asStr(wo.id, `ws-${idx}`),
      title: asStr(wo.title, `Workstream ${idx + 1}`),
      pct: asNum(wo.pct, 0),
      done: asNum(wo.done, 0),
      total: asNum(wo.total, 0),
      blockedCount: asNum(wo.blockedCount ?? wo.blocked_count, 0),
      isOrphanBlocked: asBool(wo.isOrphanBlocked ?? wo.is_orphan_blocked, false),
    };
  });
  return {
    agents,
    activeCount: asNum(
      o.activeCount ?? o.active_count,
      agents.filter((a) => a.status === 'active').length
    ),
    recentCount: asNum(
      o.recentCount ?? o.recent_count,
      agents.filter((a) => a.status === 'recent').length
    ),
    idleCount: asNum(
      o.idleCount ?? o.idle_count,
      agents.filter((a) => a.status === 'idle').length
    ),
    workstreamCount: asNum(o.workstreamCount ?? o.workstream_count, workstreams.length),
    blockedItems: asNum(o.blockedItems ?? o.blocked_items, 0),
    openItems: asNum(o.openItems ?? o.open_items, 0),
    doneItems: asNum(o.doneItems ?? o.done_items, 0),
    workstreams,
  };
}

function normalizeProgressFeed(raw: unknown): ProgressFeedState {
  const o = asObj(raw);
  const enabled = asBool(o.enabled, false);
  const connected = asBool(o.connected, false);
  const rawStatus = asStr(
    o.status,
    enabled ? (connected ? 'connected' : 'offline') : 'disabled'
  ).toLowerCase();
  const status: ProgressFeedState['status'] =
    rawStatus === 'connected' || rawStatus === 'online'
      ? 'connected'
      : rawStatus === 'offline'
      ? 'offline'
      : 'disabled';

  const agents = asArr(o.agents).map(normalizeProgressAgent);

  const sections: ProgressSection[] = asArr(o.sections).map((s, sIdx) => {
    const so = asObj(s);
    const items: ProgressItem[] = asArr(so.items).map((it, iIdx) => {
      const io = asObj(it);
      return {
        id: asStr(io.id, `${sIdx}-${iIdx}`),
        title: asStr(io.title, `Item ${iIdx + 1}`),
        state: normalizeItemState(io.state),
      };
    });
    return {
      id: asStr(so.id, `ws-${sIdx}`),
      title: asStr(so.title, `Workstream ${sIdx + 1}`),
      done: asNum(so.done, items.filter((i) => i.state === 'done').length),
      total: asNum(so.total, items.length),
      blockedCount: asNum(
        so.blockedCount ?? so.blocked_count,
        items.filter((i) => i.state === 'blocked').length
      ),
      openCount: asNum(
        so.openCount ?? so.open_count,
        items.filter((i) => i.state === 'open').length
      ),
      pct: asNum(so.pct, 0),
      repoId: asNullableStr(so.repoId ?? so.repo_id),
      assignedAgents: asArr(so.assignedAgents ?? so.assigned_agents)
        .map((x) => asStr(x))
        .filter(Boolean),
      assignedActiveOrRecent: asNum(
        so.assignedActiveOrRecent ?? so.assigned_active_or_recent,
        0
      ),
      isOrphanBlocked: asBool(so.isOrphanBlocked ?? so.is_orphan_blocked, false),
      items,
    };
  });

  const jobs: ProgressJob[] = asArr(o.jobs).map((j, jIdx) => {
    const jo = asObj(j);
    return {
      name: asStr(jo.name, `shift-${jIdx}`),
      state: asStr(jo.state, 'scheduled'),
      nextRun: asNullableStr(jo.nextRun ?? jo.next_run),
      inSeconds: asNullableNum(jo.inSeconds ?? jo.in_seconds),
      countdownLabel: asStr(jo.countdownLabel ?? jo.countdown_label, 'scheduled'),
    };
  });

  const flowRaw = asObj(o.flow);
  const flowAgents: ProgressFlowAgent[] = asArr(flowRaw.agents).map((a, idx) => {
    const ao = asObj(a);
    const name = asStr(ao.name, `agent-${idx}`);
    return {
      id: asStr(ao.id, `agent:${name}:${idx}`),
      name,
      role: asStr(ao.role, 'crew'),
      status: normalizeAgentStatus(ao.status),
      thread: asStr(ao.thread),
      repoId: asNullableStr(ao.repoId ?? ao.repo_id),
      duplicateIdentity: asBool(ao.duplicateIdentity ?? ao.duplicate_identity, false),
    };
  });
  const flowWorkstreams: ProgressFlowWorkstream[] = asArr(flowRaw.workstreams).map((w, idx) => {
    const wo = asObj(w);
    return {
      id: asStr(wo.id, `ws-${idx}`),
      title: asStr(wo.title, `Workstream ${idx + 1}`),
      done: asNum(wo.done, 0),
      total: asNum(wo.total, 0),
      pct: asNum(wo.pct, 0),
      blockedCount: asNum(wo.blockedCount ?? wo.blocked_count, 0),
      openCount: asNum(wo.openCount ?? wo.open_count, 0),
      repoId: asNullableStr(wo.repoId ?? wo.repo_id),
      isOrphanBlocked: asBool(wo.isOrphanBlocked ?? wo.is_orphan_blocked, false),
    };
  });
  const flowRepos: ProgressFlowRepo[] = asArr(flowRaw.repos).map((r) => {
    const ro = asObj(r);
    const id = asStr(ro.id);
    return {
      id,
      label: asStr(ro.label, id),
      agentCount: asNum(ro.agentCount ?? ro.agent_count, 0),
      workstreamCount: asNum(ro.workstreamCount ?? ro.workstream_count, 0),
      blockedItems: asNum(ro.blockedItems ?? ro.blocked_items, 0),
    };
  });
  const agentToWorkstream: ProgressAgentToWorkstreamEdge[] = asArr(
    flowRaw.agentToWorkstream ?? flowRaw.agent_to_workstream
  ).map((e) => {
    const eo = asObj(e);
    return {
      source: asStr(eo.source),
      target: asStr(eo.target),
      agentName: asStr(eo.agentName ?? eo.agent_name),
      workstreamTitle: asStr(eo.workstreamTitle ?? eo.workstream_title),
      status: normalizeAgentStatus(eo.status),
    };
  });
  const workstreamToRepo: ProgressWorkstreamToRepoEdge[] = asArr(
    flowRaw.workstreamToRepo ?? flowRaw.workstream_to_repo
  ).map((e) => {
    const eo = asObj(e);
    return {
      source: asStr(eo.source),
      target: asStr(eo.target),
      workstreamTitle: asStr(eo.workstreamTitle ?? eo.workstream_title),
      repoId: asStr(eo.repoId ?? eo.repo_id),
      isOrphanBlocked: asBool(eo.isOrphanBlocked ?? eo.is_orphan_blocked, false),
    };
  });
  const identityCollisions: IdentityCollision[] = asArr(
    flowRaw.identityCollisions ?? flowRaw.identity_collisions
  ).map((c) => {
    const co = asObj(c);
    return {
      canonical: asStr(co.canonical),
      variants: asArr(co.variants)
        .map((v) => asStr(v))
        .filter(Boolean),
    };
  });

  const flow: ProgressFlow = {
    agents: flowAgents,
    workstreams: flowWorkstreams,
    repos: flowRepos,
    agentToWorkstream,
    workstreamToRepo,
    orphanBlockerCount: asNum(
      flowRaw.orphanBlockerCount ?? flowRaw.orphan_blocker_count,
      sections.filter((s) => s.isOrphanBlocked).length
    ),
    identityCollisions,
  };

  const checkinHops: AgentCheckinHop[] = asArr(o.checkinHops ?? o.checkin_hops).map((h, idx) => {
    const ho = asObj(h);
    return {
      id: asStr(ho.id, `crew-checkin-${idx}`),
      timestamp: asStr(ho.timestamp),
      repoId: asStr(ho.repoId ?? ho.repo_id),
      kind: asStr(ho.kind, 'crew_checkin'),
      agentName: asStr(ho.agentName ?? ho.agent_name, 'crew'),
      agentStatus: normalizeAgentStatus(ho.agentStatus ?? ho.agent_status),
      role: asStr(ho.role, 'crew'),
      thread: asStr(ho.thread),
      label: asStr(ho.label, 'Agent check-in'),
      severity: asStr(ho.severity, 'ok'),
    };
  });

  const byRepoRaw = asObj(o.byRepo ?? o.by_repo);
  const byRepo: Record<string, RepoCrewState> = {};
  for (const [rid, val] of Object.entries(byRepoRaw)) {
    byRepo[rid] = normalizeRepoCrew(val);
  }

  return {
    enabled,
    connected,
    status,
    url: asNullableStr(o.url),
    pct: connected ? asNullableNum(o.pct) : null,
    total: connected ? asNullableNum(o.total) : null,
    done: connected ? asNullableNum(o.done) : null,
    blocked: connected ? asNullableNum(o.blocked) : null,
    open: connected ? asNullableNum(o.open) : null,
    activeCount: connected ? asNullableNum(o.activeCount ?? o.active_count) : null,
    leader: connected ? asNullableStr(o.leader) : null,
    generatedAt: connected ? asNullableStr(o.generatedAt ?? o.generated_at) : null,
    sections,
    agents,
    jobs,
    flow,
    checkinHops,
    byRepo,
    reason: asNullableStr(o.reason),
  };
}

function normalizeAssessment(raw: unknown): RepoAssessment {
  const o = asObj(raw);
  const contracts: ContractAssessment[] = asArr(o.contracts).map((c) => {
    const co = asObj(c);
    const allowedArr = asArr(co.allowedFiles ?? co.allowed_files);
    return {
      file: asStr(co.file),
      taskId: asStr(co.taskId ?? co.task_id, 'contract'),
      taskName: asStr(co.taskName ?? co.task_name ?? co.title, ''),
      priority: asStr(co.priority, 'P2'),
      owner: asStr(co.owner, 'unassigned'),
      brandScope: asStr(co.brandScope ?? co.brand_scope),
      allowedFilesCount: asNum(co.totalAllowedFiles ?? co.allowedFilesCount, allowedArr.length),
      existingAllowedFiles: asNum(co.existingAllowedFiles ?? co.existing_allowed_files, 0),
      forbiddenActionsCount: asNum(
        co.forbiddenActionsCount,
        asArr(co.forbiddenActions ?? co.forbidden_actions).length
      ),
      acceptanceCriteriaCount: asNum(
        co.acceptanceCriteriaCount,
        asArr(co.acceptanceCriteria ?? co.acceptance_criteria).length
      ),
      validationCommandsCount: asNum(
        co.validationCommandsCount,
        asArr(co.validationCommands ?? co.validation_commands).length
      ),
    };
  });

  let registry: RegistryAssessment | null = null;
  if (o.registry && typeof o.registry === 'object') {
    const ro = asObj(o.registry);
    registry = {
      schemaVersion: asStr(ro.schemaVersion ?? ro.schema_version, '1.0'),
      scope: asStr(ro.scope),
      secretPolicy: asStr(ro.secretPolicy ?? ro.secret_policy),
      dependenciesCount: asNum(
        ro.dependencyCount ?? ro.dependenciesCount ?? ro.dependencies_count ?? ro.dependencies,
        0
      ),
      tools: asArr(ro.tools).map((t) => {
        const to = asObj(t);
        return {
          id: asStr(to.id),
          type: asStr(to.type),
          runtime: asStr(to.runtime),
          endpoint: asStr(to.endpoint),
          status: asStr(to.status, 'unknown'),
          verifiedAt: asNullableStr(to.verifiedAt ?? to.verified_at),
        };
      }),
    };
  }

  let appRegistry: AppRegistryAssessment | null = null;
  if (o.appRegistry && typeof o.appRegistry === 'object') {
    const ao = asObj(o.appRegistry);
    appRegistry = {
      version: asStr(ao.version, '1.0'),
      apps: asArr(ao.apps).map((a) => {
        const appObj = asObj(a);
        return {
          id: asStr(appObj.id),
          name: asStr(appObj.name, asStr(appObj.id)),
          status: asStr(appObj.status, 'active'),
          capabilities: asArr(appObj.capabilities)
            .map((x) => asStr(x))
            .filter(Boolean),
          stateEvents: asArr(appObj.stateEvents ?? appObj.state_events)
            .map((x) => asStr(x))
            .filter(Boolean),
          routeCount: asNum(appObj.routeCount ?? appObj.route_count, 0),
        };
      }),
    };
  }

  const copyForkOf: CopyForkRef[] = asArr(o.copyForkOf ?? o.copy_fork_of)
    .map((cf) => {
      const cfo = asObj(cf);
      return {
        repoId: asStr(cfo.repoId ?? cfo.repo_id),
        score: asNum(cfo.score, 0),
      };
    })
    .filter((cf) => cf.repoId.length > 0);

  return {
    contracts,
    contractCount: asNum(o.contractCount ?? o.contract_count, contracts.length),
    registry,
    appRegistry,
    reviewReportCount: asNum(o.reviewReportCount ?? o.review_report_count, 0),
    governanceDocs: asArr(o.governanceDocs ?? o.governance_docs)
      .map((d) => asStr(d))
      .filter(Boolean),
    copyForkOf,
  };
}

function normalizeFault(raw: unknown): FaultRecord {
  const o = asObj(raw);
  return {
    id: (o.id as number | string) ?? 0,
    repoId: asStr(o.repoId ?? o.repo_id),
    faultType: asStr(o.faultType ?? o.fault_type, 'stale_lease'),
    status: asStr(o.status, 'active') === 'resolved' ? 'resolved' : 'active',
    injectedAt: asStr(o.injectedAt ?? o.injected_at),
    resolvedAt: (o.resolvedAt ?? o.resolved_at ?? null) as string | null,
    workerStopped: asBool(o.workerStopped ?? o.worker_stopped, false),
    rationale: (o.rationale ?? null) as string | null,
  };
}

function normalizeGuardrails(raw: unknown): GuardrailCheck[] {
  if (Array.isArray(raw)) {
    return raw.map((item) => {
      const g = asObj(item);
      const passed = asBool(g.passed ?? g.pass, asStr(g.status).toLowerCase() === 'pass');
      const rawStatus = asStr(g.status).toLowerCase();
      const critical = asBool(
        g.critical ?? g.isCritical,
        !passed && (g.id === 'hygiene_clean' || g.id === 'branch_cap')
      );
      let status: 'pass' | 'breach' | 'warn' = passed ? 'pass' : critical ? 'breach' : 'warn';
      if (rawStatus === 'pass' || rawStatus === 'ok') status = 'pass';
      else if (rawStatus === 'breach' || rawStatus === 'critical') status = 'breach';
      else if (rawStatus === 'warn' || rawStatus === 'warning') status = 'warn';
      return {
        id: asStr(g.id),
        label: asStr(g.label, asStr(g.id)),
        status,
        passed,
        critical: status === 'breach' || critical,
        detail: asStr(g.detail ?? g.message),
        description: asStr(g.description),
        remediationAction: (g.remediationAction ?? g.remediation_action ?? null) as string | null,
      };
    });
  }
  const obj = asObj(raw);
  return Object.entries(obj).map(([id, val]) => {
    const g = asObj(val);
    const passed = asBool(g.passed ?? g.pass, false);
    const critical = asBool(g.critical, !passed && (id === 'hygiene_clean' || id === 'branch_cap'));
    const status: 'pass' | 'breach' | 'warn' = passed ? 'pass' : critical ? 'breach' : 'warn';
    return {
      id,
      label: asStr(g.label, id),
      status,
      passed,
      critical,
      detail: asStr(g.detail ?? g.message),
      description: asStr(g.description),
      remediationAction: (g.remediationAction ?? g.remediation_action ?? null) as string | null,
    };
  });
}

function normalizeBranches(raw: unknown): BranchInfo[] {
  return asArr(raw).map((b) => {
    if (typeof b === 'string') {
      return { name: b, ageDays: 0, stale: false, current: false };
    }
    const o = asObj(b);
    return {
      name: asStr(o.name),
      ageDays: asNum(o.ageDays ?? o.age_days),
      stale: asBool(o.stale ?? o.isStale ?? o.is_stale, false),
      current: asBool(o.current ?? o.isCurrent ?? o.is_current, false),
      isDefault: asBool(o.isDefault ?? o.is_default, false),
    };
  });
}

function normalizePractices(raw: unknown): PracticeMatch[] {
  return asArr(raw).map((p) => {
    const o = asObj(p);
    const evidence = asArr(o.evidence ?? o.matches).map((e) => {
      const eo = asObj(e);
      return {
        file: asStr(eo.file ?? eo.path),
        line: asNum(eo.line, 1),
        snippet: asStr(eo.snippet ?? eo.text),
        pattern: asStr(eo.pattern),
      };
    });
    return {
      ruleId: asStr(o.ruleId ?? o.rule_id ?? o.id),
      intuitivePractice: asStr(o.intuitivePractice ?? o.intuitive_practice),
      ontologyAxis: asStr(o.ontologyAxis ?? o.ontology_axis),
      formalTerm: asStr(o.formalTerm ?? o.formal_term),
      nextAction: asStr(o.nextAction ?? o.next_action),
      evidence,
    };
  });
}

function normalizeModules(raw: unknown): Record<string, boolean> {
  const obj = asObj(raw);
  const out: Record<string, boolean> = { ...DEFAULT_MODULES };
  for (const [k, v] of Object.entries(obj)) {
    if (typeof v === 'boolean') {
      out[k] = v;
    }
  }
  return out;
}

function normalizeRepo(raw: unknown, allFaults: FaultRecord[], idx: number): RepoTelemetry {
  const o = asObj(raw);
  const git = asObj(o.git);
  const id = asStr(o.id ?? o.name);
  const guardrails = normalizeGuardrails(o.guardrails);
  const passing = asNum(
    o.passingGuardrails ?? o.passing_guardrails,
    guardrails.filter((g) => g.passed).length
  );
  const total = asNum(o.totalGuardrails ?? o.total_guardrails, guardrails.length || 6);
  const activeFaults = asArr(o.activeFaults ?? o.active_faults).length
    ? asArr(o.activeFaults ?? o.active_faults).map(normalizeFault)
    : allFaults.filter((f) => f.repoId === id && f.status === 'active');

  const otelRaw = asObj(o.otel);
  const otel: RepoOtelSummary = {
    spanCount: asNum(otelRaw.spanCount ?? otelRaw.span_count, 0),
    errorCount: asNum(otelRaw.errorCount ?? otelRaw.error_count, 0),
    p95DurationMs: asNullableNum(otelRaw.p95DurationMs ?? otelRaw.p95_duration_ms),
    lastSpanAt: asNullableStr(otelRaw.lastSpanAt ?? otelRaw.last_span_at),
    latestTraceId: asNullableStr(otelRaw.latestTraceId ?? otelRaw.latest_trace_id),
  };

  const hasCriticalBreach = asBool(
    o.hasCriticalBreach ?? o.has_critical_breach,
    activeFaults.length > 0 ||
      otel.errorCount > 0 ||
      guardrails.some((g) => !g.passed && g.critical)
  );

  const tier = asStr(o.tier, 'Undeclared');
  const targetTier = (o.targetTier ?? o.target_tier ?? null) as string | null;
  const tierLabel = asStr(o.tierLabel, targetTier ? `${tier} → ${targetTier}` : tier);
  const healthPct = asNum(
    o.healthPct ?? o.health_pct,
    total > 0 ? Math.round((100 * passing) / total) : 0
  );
  const practices = normalizePractices(o.practices ?? o.ontologyMatches ?? o.ontology_matches);

  const rawSide = asStr(o.governanceSide ?? o.governance_side).toLowerCase();
  const governanceSide: 'ontology' | 'rnd' =
    rawSide === 'ontology' || rawSide === 'rnd'
      ? rawSide
      : tier === 'T1' || tier === 'T2' || tier === 'T3' || practices.length >= 2
      ? 'ontology'
      : 'rnd';

  const fallbackX = governanceSide === 'ontology' ? -2.4 - (idx % 3) * 1.15 : 1.7 + (idx % 3) * 1.25;
  const fallbackZ = ((idx % 4) - 1.5) * 1.45;
  const dirtyCount = asNum(o.dirtyFiles ?? o.dirtyCount ?? o.dirty_count ?? git.dirtyCount, 0);
  const branchCount = asNum(o.branchCount ?? o.branch_count ?? git.branchCount, 1);
  const staleBranchCount = asNum(o.staleBranchCount ?? o.stale_branch_count ?? git.staleBranchCount, 0);
  const worktreeCount = asNum(o.worktreeCount ?? o.worktree_count, 0);
  const unpushedCommits = asNum(o.unpushedCommits ?? o.unpushed_commits, 0);
  const commitCount = asNum(o.commitCount ?? o.commit_count ?? git.commitCount, 0);
  const milestoneCount = asNum(o.milestoneCount ?? o.milestone_count, Math.min(3, Math.ceil(commitCount / 3)));

  const driftScore = asNum(
    o.driftScore ?? o.drift_score,
    hasCriticalBreach ? 94 : Math.max(8, 100 - healthPct)
  );
  const entropyScore = asNum(
    o.entropyScore ?? o.entropy_score,
    Math.min(1, dirtyCount / 8 + worktreeCount / 3 + staleBranchCount / 4 + Math.max(0, branchCount - 3) * 0.25)
  );
  const ontologyScore = asNum(
    o.ontologyScore ?? o.ontology_score,
    Math.min(1, (governanceSide === 'ontology' ? 0.5 : 0.15) + practices.length * 0.12)
  );
  const elevation = asNum(
    o.elevation,
    Math.min(
      1.9,
      Math.max(
        0.24,
        0.35 + (1 - healthPct / 100) * 0.9 + entropyScore * 0.55 + (activeFaults.length > 0 ? 0.35 : 0)
      )
    )
  );

  const recentCommits: RecentCommit[] = asArr(o.recentCommits ?? o.recent_commits).map((c) => {
    const co = asObj(c);
    return {
      sha: asStr(co.sha),
      timestamp: asStr(co.timestamp),
      ageHours: asNum(co.ageHours ?? co.age_hours, 0),
      message: asStr(co.message),
      isMilestone: asBool(co.isMilestone ?? co.is_milestone, false),
    };
  });

  const similarRepos: SimilarRepoRef[] = asArr(o.similarRepos ?? o.similar_repos).map((sr) => {
    const so = asObj(sr);
    return {
      repoId: asStr(so.repoId ?? so.repo_id),
      score: asNum(so.score, 0),
      sharedTerms: asArr(so.sharedTerms ?? so.shared_terms)
        .map((t) => asStr(t))
        .filter(Boolean),
    };
  });

  const qObj = asObj(o.quarantine);

  return {
    id,
    name: asStr(o.name, id),
    displayName: asStr(o.displayName, id),
    canonicalSlug: asStr(o.canonicalSlug, id),
    tier,
    targetTier,
    tierLabel,
    isActive: asBool(o.isActive, tier !== 'Superseded'),
    healthPct,
    riskScore: asNum(o.riskScore ?? o.risk_score, 0),
    hasCriticalBreach,
    passingGuardrails: passing,
    totalGuardrails: total,
    guardrails,
    currentBranch: asStr(o.currentBranch ?? o.current_branch ?? git.currentBranch, 'main'),
    defaultBranch: asStr(o.defaultBranch ?? o.default_branch ?? git.defaultBranch, 'main'),
    branchCount,
    staleBranchCount,
    branches: normalizeBranches(o.branches ?? git.branches),
    commitCount,
    sessionCount: asNum(o.sessionCount ?? o.session_count ?? git.sessionCount, 0),
    mainAgeDays: asNum(o.mainAgeDays ?? o.main_age_days ?? git.mainAgeDays, 0),
    stagingAheadOfProd: asNullableNum(
      o.stagingAheadOfProd ?? o.staging_ahead_of_prod ?? git.stagingAheadOfProd
    ),
    trackedFiles: asNum(o.trackedFiles ?? o.tracked_files ?? git.trackedFiles, 0),
    docFiles: asNum(o.docFiles ?? o.doc_files ?? git.docFiles, 0),
    codeFiles: asNum(o.codeFiles ?? o.code_files ?? git.codeFiles, 0),
    docToCodeRatio: asNum(o.docToCodeRatio ?? o.doc_to_code_ratio ?? git.docToCodeRatio, 0),
    dirtyCount,
    lineageParents: asArr(o.lineageParents)
      .map((p) => asStr(p))
      .filter(Boolean),
    practices,
    activeFaults,
    governanceSide,
    governanceMarkers: asArr(o.governanceMarkers ?? o.governance_markers)
      .map((m) => asStr(m))
      .filter(Boolean),
    x: asNum(o.x, fallbackX),
    z: asNum(o.z, fallbackZ),
    elevation,
    driftScore,
    entropyScore,
    ontologyScore,
    resourceCluster: asStr(
      o.resourceCluster ?? o.resource_cluster,
      governanceSide === 'ontology' ? 'control_plane' : 'rnd_frontier'
    ),
    dirtyFiles: dirtyCount,
    stagedFiles: asNum(o.stagedFiles ?? o.staged_files, 0),
    untrackedFiles: asNum(o.untrackedFiles ?? o.untracked_files, 0),
    unpushedCommits,
    worktreeCount,
    milestoneCount,
    recentCommits,
    commitsLast24h: asNum(o.commitsLast24h ?? o.commits_last_24h, 0),
    commitsLast7d: asNum(o.commitsLast7d ?? o.commits_last_7d, commitCount),
    similarRepos,
    quarantine: {
      cloned: asBool(qObj.cloned, false),
      pathLabel: (qObj.pathLabel ?? qObj.path_label ?? null) as string | null,
      aheadCommits: asNum(qObj.aheadCommits ?? qObj.ahead_commits, 0),
      dirtyFiles: asNum(qObj.dirtyFiles ?? qObj.dirty_files, 0),
    },
    assessment: normalizeAssessment(o.assessment),
    otel,
    crew: normalizeRepoCrew(o.crew),
  };
}

export function normalizeHudState(raw: unknown): HudState {
  const root = asObj(raw);
  const ws = asObj(root.workspace);
  const pf = asObj(root.portfolio);
  const wipRaw = asObj(pf.wip ?? pf.wipCap ?? pf.wip_cap);
  const topoRaw = asObj(root.topography);

  const faults = asArr(root.faults).map(normalizeFault);
  const repos = asArr(root.repos).map((r, idx) => normalizeRepo(r, faults, idx));

  const lineageLinks: LineageLink[] = asArr(root.lineageLinks ?? root.lineage_links).map((l) => {
    const o = asObj(l);
    return {
      source: asStr(o.source ?? o.from ?? o.child),
      target: asStr(o.target ?? o.to ?? o.parent),
      kind: asStr(o.kind, 'lineage-parent'),
      relation: asStr(o.relation ?? o.label ?? o.type, 'lineage'),
      targetExists: asBool(o.targetExists, true),
    };
  });

  const similarityLinks: SimilarityLink[] = asArr(
    root.similarityLinks ?? root.similarity_links
  ).map((l) => {
    const o = asObj(l);
    return {
      source: asStr(o.source),
      target: asStr(o.target),
      kind: asStr(o.kind, 'similarity'),
      score: asNum(o.score, 0),
      sharedTerms: asArr(o.sharedTerms ?? o.shared_terms)
        .map((t) => asStr(t))
        .filter(Boolean),
    };
  });

  const traceHops: TraceHop[] = asArr(root.traceHops ?? root.trace_hops).map((h, idx) => {
    const o = asObj(h);
    return {
      id: asStr(o.id, `hop-${idx}`),
      timestamp: asStr(o.timestamp),
      repoId: asStr(o.repoId ?? o.repo_id),
      kind: asStr(o.kind, 'commit'),
      label: asStr(o.label, 'Commit activity'),
      sha: asStr(o.sha),
      isMilestone: asBool(o.isMilestone ?? o.is_milestone, false),
      severity: asStr(o.severity, 'normal'),
    };
  });

  const otelRoot = asObj(root.otel);
  const sourcesRaw = asObj(otelRoot.sources);
  const otel: OtelSummary = {
    totalSpans: asNum(otelRoot.totalSpans ?? otelRoot.total_spans, 0),
    errorSpans: asNum(otelRoot.errorSpans ?? otelRoot.error_spans, 0),
    activeTraceCount: asNum(otelRoot.activeTraceCount ?? otelRoot.active_trace_count, 0),
    p95DurationMs: asNullableNum(otelRoot.p95DurationMs ?? otelRoot.p95_duration_ms),
    sources: {
      otlp_direct: asNum(sourcesRaw.otlp_direct, 0),
      internal_scan: asNum(sourcesRaw.internal_scan, 0),
    },
    recentSpans: asArr(otelRoot.recentSpans ?? otelRoot.recent_spans).map(normalizeOtelSpan),
    otelTraceHops: asArr(
      otelRoot.otelTraceHops ?? otelRoot.traceHops ?? otelRoot.otel_trace_hops
    ).map(normalizeOtelTraceHop),
  };

  const progressFeed = normalizeProgressFeed(root.progressFeed ?? root.progress_feed);

  const asmtRaw = asObj(root.assessmentSummary ?? root.assessment_summary);
  const assessmentSummary: AssessmentSummary = {
    totalContracts: asNum(
      asmtRaw.totalContracts ?? asmtRaw.total_contracts,
      repos.reduce((acc, r) => acc + r.assessment.contractCount, 0)
    ),
    reposWithRegistry: asNum(
      asmtRaw.reposWithRegistry ?? asmtRaw.repos_with_registry,
      repos.filter((r) => r.assessment.registry !== null).length
    ),
    reposWithAppRegistry: asNum(
      asmtRaw.reposWithAppRegistry ?? asmtRaw.repos_with_app_registry,
      repos.filter((r) => r.assessment.appRegistry !== null).length
    ),
    totalReviewReports: asNum(
      asmtRaw.totalReviewReports ?? asmtRaw.total_review_reports,
      repos.reduce((acc, r) => acc + r.assessment.reviewReportCount, 0)
    ),
    copyForkPairsCount: asNum(
      asmtRaw.copyForkPairsCount ?? asmtRaw.copy_fork_pairs_count,
      Array.isArray(asmtRaw.copyForkPairs)
        ? asmtRaw.copyForkPairs.length
        : similarityLinks.filter((l) => l.score >= 0.72).length
    ),
  };

  const ontologyCoverage: OntologyCoverageItem[] = asArr(
    root.ontologyCoverage ?? root.ontology_coverage
  ).map((item) => {
    const o = asObj(item);
    const matchedRepos = asArr(o.matchedRepos ?? o.matched_repos).map((r) => asStr(r));
    return {
      id: asStr(o.id ?? o.ruleId ?? o.rule_id),
      intuitivePractice: asStr(o.intuitivePractice ?? o.intuitive_practice),
      ontologyAxis: asStr(o.ontologyAxis ?? o.ontology_axis),
      formalTerm: asStr(o.formalTerm ?? o.formal_term),
      nextAction: asStr(o.nextAction ?? o.next_action),
      matchedRepos,
      matchedRepoCount: asNum(o.matchedRepoCount, matchedRepos.length),
      totalRepos: asNum(o.totalRepos, repos.length),
      coveragePct: asNum(o.coveragePct ?? o.coverage_pct, 0),
      evidenceCount: asNum(o.evidenceCount ?? o.evidence_count, 0),
      sampleEvidence: asArr(o.sampleEvidence).map((se) => {
        const seo = asObj(se);
        return {
          repoId: asStr(seo.repoId ?? seo.repo_id),
          file: asStr(seo.file),
          line: asNum(seo.line, 1),
          snippet: asStr(seo.snippet),
        };
      }),
    };
  });

  const snapshots: SnapshotRecord[] = asArr(root.snapshots).map((s) => {
    const o = asObj(s);
    return {
      id: asNum(o.id, 0),
      createdAt: asStr(o.createdAt ?? o.created_at),
      label: asStr(o.label, 'Snapshot'),
      overallHealthPct: asNum(o.overallHealthPct ?? o.overall_health_pct ?? o.healthPct, 0),
      passingGuardrails: asNum(o.passingGuardrails ?? o.passing_guardrails, 0),
      totalGuardrails: asNum(o.totalGuardrails ?? o.total_guardrails, 0),
      activeFaultCount: asNum(o.activeFaultCount ?? o.active_fault_count, 0),
      repoScores: (asObj(o.repoScores ?? o.repo_scores) as Record<string, number>) ?? {},
    };
  });

  const rawVerdicts = asArr(root.verdicts).map((v) => {
    const o = asObj(v);
    return {
      id: asNum(o.id, 0),
      createdAt: asStr(o.createdAt ?? o.created_at),
      repoId: asStr(o.repoId ?? o.repo_id),
      action: asStr(o.action),
      rationale: asStr(o.rationale),
      supersedesId: asNullableNum(o.supersedesId ?? o.supersedes_id),
      supersededByIds: asArr(o.supersededByIds ?? o.superseded_by_ids).map((n) => asNum(n, 0)),
    };
  });

  const supersededMap = new Map<number, number[]>();
  for (const v of rawVerdicts) {
    if (v.supersedesId !== null) {
      const list = supersededMap.get(v.supersedesId) ?? [];
      list.push(v.id);
      supersededMap.set(v.supersedesId, list);
    }
  }
  const verdicts: VerdictRecord[] = rawVerdicts.map((v) => ({
    ...v,
    supersededByIds: v.supersededByIds.length ? v.supersededByIds : supersededMap.get(v.id) ?? [],
  }));

  const intents: WriteIntentRecord[] = asArr(root.intents).map((i) => {
    const o = asObj(i);
    const st = asStr(o.status, 'accepted');
    return {
      id: (o.id as number | string) ?? 0,
      createdAt: asStr(o.createdAt ?? o.created_at),
      action: asStr(o.action),
      repoId: (o.repoId ?? o.repo_id ?? null) as string | null,
      status:
        st === 'pending' || st === 'accepted' || st === 'refused' || st === 'uncertain'
          ? st
          : 'accepted',
      reason: (o.reason ?? null) as string | null,
      completedAt: (o.completedAt ?? o.completed_at ?? null) as string | null,
    };
  });

  const laps: LapStatus[] = asArr(root.laps).map((l, idx) => {
    const o = asObj(l);
    const criteria = asArr(o.criteria).map((c) => {
      const co = asObj(c);
      return {
        type: asStr(co.type),
        repo: asStr(co.repo),
        guardrail: asStr(co.guardrail),
        faultType: asStr(co.faultType),
        action: asStr(co.action),
        label: asStr(co.label),
        passed: asBool(co.passed ?? co.pass, false),
        detail: asStr(co.detail),
      };
    });
    return {
      id: asStr(o.id, `lap-${idx + 1}`),
      number: asNum(o.number, idx + 1),
      title: asStr(o.title, `Lap ${idx + 1}`),
      goal: asStr(o.goal),
      ontologyFocus: asStr(o.ontologyFocus ?? o.ontology_focus),
      passed: asBool(o.passed, asStr(o.status).toLowerCase() === 'pass'),
      passedCriteria: asNum(o.passedCriteria, criteria.filter((c) => c.passed).length),
      totalCriteria: asNum(o.totalCriteria, criteria.length),
      criteria,
    };
  });

  const guardrailSummary: GuardrailSummaryItem[] = asArr(pf.guardrailSummary).map((gs) => {
    const o = asObj(gs);
    return {
      id: asStr(o.id),
      label: asStr(o.label),
      passingRepos: asNum(o.passingRepos, 0),
      totalRepos: asNum(o.totalRepos, repos.length),
      passPct: asNum(o.passPct, 0),
    };
  });

  const isSandbox = asBool(
    ws.isSandbox ?? ws.is_sandbox,
    !asBool(ws.readOnlyExternal ?? ws.read_only_external, false)
  );
  const readOnlyExternal = asBool(ws.readOnlyExternal ?? ws.read_only_external, !isSandbox);

  const lapsPassed =
    asNullableNum(pf.lapsPassed ?? pf.laps_passed) ?? laps.filter((l) => l.passed).length;
  const lapsTotal = asNullableNum(pf.lapsTotal ?? pf.laps_total) ?? (laps.length || 3);

  const sortedByRisk = [...repos].sort((a, b) => b.riskScore - a.riskScore);
  const highestRiskRepoId =
    asStr(pf.highestRiskRepoId ?? pf.highest_risk_repo_id) || (sortedByRisk[0]?.id ?? null);

  const modeRaw = asStr(root.mode, 'observe').toLowerCase();
  const mode: AppMode = modeRaw === '3am' ? '3am' : 'observe';

  const wipActive = asNum(
    wipRaw.active ?? wipRaw.activeCount ?? pf.wipActive,
    repos.filter((r) => r.isActive).length
  );
  const wipMax = asNum(wipRaw.max ?? wipRaw.maxActiveTotal ?? pf.wipMax, 12);

  const westCount = asNum(
    topoRaw.westCount,
    repos.filter((r) => r.governanceSide === 'ontology').length
  );
  const eastCount = asNum(
    topoRaw.eastCount,
    repos.filter((r) => r.governanceSide === 'rnd').length
  );

  return {
    collectedAt: asStr(root.collectedAt ?? root.collected_at, new Date().toISOString()),
    mode,
    modules: normalizeModules(root.modules),
    workspace: {
      root: asStr(ws.root ?? ws.workspaceRoot ?? ws.workspace_root, './sandbox/repos'),
      workspaceLabel: asStr(ws.workspaceLabel ?? ws.root, './sandbox/repos'),
      isSandbox,
      readOnlyExternal,
      mutationsAllowed: asBool(ws.mutationsAllowed, isSandbox && !readOnlyExternal),
      repoCount: asNum(ws.repoCount ?? ws.repo_count, repos.length),
    },
    portfolio: {
      overallHealthPct: asNullableNum(pf.overallHealthPct ?? pf.overall_health_pct ?? pf.healthPct),
      snapshotDeltaPct: asNullableNum(pf.snapshotDeltaPct ?? pf.snapshot_delta_pct),
      passingGuardrails: asNullableNum(pf.passingGuardrails ?? pf.passing_guardrails),
      totalGuardrails: asNullableNum(pf.totalGuardrails ?? pf.total_guardrails),
      criticalBreachCount: asNum(
        pf.criticalBreachCount,
        repos.filter((r) => r.hasCriticalBreach).length
      ),
      activeFaultCount: asNum(
        pf.activeFaultCount ?? pf.active_fault_count,
        faults.filter((f) => f.status === 'active').length
      ),
      hasCriticalBreach: asBool(
        pf.hasCriticalBreach,
        repos.some((r) => r.hasCriticalBreach)
      ),
      highestRiskRepoId,
      wip: {
        label: asStr(wipRaw.label, '1-2-1'),
        active: wipActive,
        max: wipMax,
        exceeded: asBool(wipRaw.exceeded, wipActive > wipMax),
        supersededCount: asNum(wipRaw.supersededCount, repos.filter((r) => !r.isActive).length),
      },
      guardrailSummary,
      lapsPassed,
      lapsTotal,
    },
    repos,
    lineageLinks,
    similarityLinks,
    traceHops,
    topography: {
      westCount,
      eastCount,
      westLabel: asStr(topoRaw.westLabel, 'GOVERNED CORE'),
      eastLabel: asStr(topoRaw.eastLabel, 'EXPLORATORY R&D'),
      totalDirtyFiles: asNum(
        topoRaw.totalDirtyFiles,
        repos.reduce((acc, r) => acc + r.dirtyFiles, 0)
      ),
      totalWorktrees: asNum(
        topoRaw.totalWorktrees,
        repos.reduce((acc, r) => acc + r.worktreeCount, 0)
      ),
      totalUnpushed: asNum(
        topoRaw.totalUnpushed,
        repos.reduce((acc, r) => acc + r.unpushedCommits, 0)
      ),
      copyForkThreshold: asNum(topoRaw.copyForkThreshold ?? topoRaw.copy_fork_threshold, 0.72),
    },
    quarantineRepos: asArr(root.quarantineRepos ?? root.quarantine_repos)
      .map((q) => asStr(q))
      .filter(Boolean),
    ontologyCoverage,
    snapshots,
    verdicts,
    faults,
    intents,
    laps,
    otel,
    assessmentSummary,
    progressFeed,
  };
}

export interface FetchStateResult {
  online: boolean;
  simulatedOffline: boolean;
  state: HudState | null;
  error: string | null;
}

export async function fetchHudState(): Promise<FetchStateResult> {
  if (isSimulatedOffline()) {
    return {
      online: false,
      simulatedOffline: true,
      state: null,
      error: 'Simulated offline mode (?simulateOffline=1) — telemetry intentionally withheld.',
    };
  }

  try {
    const res = await fetch('/api/state', {
      method: 'GET',
      headers: { Accept: 'application/json' },
      cache: 'no-store',
    });
    if (!res.ok) {
      return {
        online: false,
        simulatedOffline: false,
        state: null,
        error: `Telemetry API returned HTTP ${res.status}`,
      };
    }
    const json: unknown = await res.json();
    return {
      online: true,
      simulatedOffline: false,
      state: normalizeHudState(json),
      error: null,
    };
  } catch {
    return {
      online: false,
      simulatedOffline: false,
      state: null,
      error: 'Telemetry API unreachable on /api/state (backend offline or starting).',
    };
  }
}

export interface ApiMutationResult {
  ok: boolean;
  httpStatus: number;
  state: HudState | null;
  rawBody: RawObj;
  receipt: ActionReceipt;
}

async function postApi(
  path: string,
  actionLabel: string,
  payload: Record<string, unknown> = {}
): Promise<ApiMutationResult> {
  const now = new Date().toISOString();
  if (isSimulatedOffline()) {
    return {
      ok: false,
      httpStatus: 0,
      state: null,
      rawBody: {},
      receipt: {
        status: 'refused',
        code: 'OFFLINE',
        action: actionLabel,
        summary: 'Cannot execute operation while offline (?simulateOffline=1).',
        timestamp: now,
      },
    };
  }

  try {
    const res = await fetch(path, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify(payload),
    });

    let body: RawObj = {};
    try {
      body = asObj(await res.json());
    } catch {
      body = {};
    }

    const intent = asObj(body.intent);
    const intentId = (intent.id ?? body.intentId ?? body.intent_id ?? null) as
      | number
      | string
      | null;
    const stateRaw = body.state;
    const nextState = stateRaw ? normalizeHudState(stateRaw) : null;

    if (res.ok) {
      const msg = asStr(intent.reason ?? body.message ?? body.summary, `${actionLabel} completed.`);
      return {
        ok: true,
        httpStatus: res.status,
        state: nextState,
        rawBody: body,
        receipt: {
          status: 'accepted',
          code: asStr(body.code, 'OK'),
          intentId,
          action: actionLabel,
          summary: msg,
          timestamp: now,
        },
      };
    }

    const code = asStr(
      body.code,
      res.status === 423 ? 'LOCKED_3AM' : res.status === 403 ? 'PATH_JAIL' : `HTTP_${res.status}`
    );
    const reason = asStr(
      body.reason ?? body.error ?? body.message ?? intent.reason,
      `Request refused (HTTP ${res.status}).`
    );

    return {
      ok: false,
      httpStatus: res.status,
      state: nextState,
      rawBody: body,
      receipt: {
        status: 'refused',
        code,
        intentId,
        action: actionLabel,
        summary: reason,
        timestamp: now,
      },
    };
  } catch {
    return {
      ok: false,
      httpStatus: 0,
      state: null,
      rawBody: {},
      receipt: {
        status: 'uncertain',
        code: 'NETWORK_ERROR',
        action: actionLabel,
        summary: 'API unreachable; outcome unconfirmed. Refresh to reconcile.',
        timestamp: now,
      },
    };
  }
}

export function postMode(mode: AppMode): Promise<ApiMutationResult> {
  return postApi('/api/mode', `mode:${mode}`, { mode });
}

export function postSnapshot(label?: string): Promise<ApiMutationResult> {
  return postApi('/api/snapshots', 'take_snapshot', label ? { label } : {});
}

export function postSelfcapFix(repoId: string, action: string): Promise<ApiMutationResult> {
  return postApi('/api/actions/selfcap-fix', action, { repoId, action });
}

export function postFaultAction(params: {
  op: 'inject' | 'resolve';
  repoId: string;
  faultType: string;
  workerStopped?: boolean;
  rationale?: string;
}): Promise<ApiMutationResult> {
  return postApi('/api/actions/fault', `fault:${params.op}`, params);
}

export function postVerdict(params: {
  repoId: string;
  action: string;
  rationale: string;
  supersedesId?: number | null;
}): Promise<ApiMutationResult> {
  return postApi('/api/verdicts', `verdict:${params.action}`, {
    repoId: params.repoId,
    action: params.action,
    rationale: params.rationale,
    supersedesId: params.supersedesId ?? null,
  });
}

export function postSandboxReset(): Promise<ApiMutationResult> {
  return postApi('/api/sandbox/reset', 'sandbox_reset', {});
}

export function postQuarantineClone(repoId: string): Promise<ApiMutationResult> {
  return postApi('/api/quarantine/clone', `quarantine:clone:${repoId}`, { repoId });
}

export function postQuarantineFix(repoId: string, action: string): Promise<ApiMutationResult> {
  return postApi('/api/quarantine/fix', `quarantine:fix:${action}`, { repoId, action });
}

export function postQuarantineDiscard(repoId: string): Promise<ApiMutationResult> {
  return postApi('/api/quarantine/discard', `quarantine:discard:${repoId}`, { repoId });
}

export async function postQuarantineDiff(repoId: string): Promise<{
  ok: boolean;
  diff: QuarantineDiffExport | null;
  receipt: ActionReceipt;
}> {
  const res = await postApi('/api/quarantine/diff', `quarantine:diff:${repoId}`, { repoId });
  if (!res.ok) {
    return { ok: false, diff: null, receipt: res.receipt };
  }
  const b = res.rawBody;
  const eff = asObj(b.effect ?? b);
  const patch = asStr(b.patch ?? eff.patch);
  const commits = asArr(b.commits ?? eff.commits)
    .map((c) => asStr(c))
    .filter(Boolean);
  const recipeCommands = asArr(b.recipeCommands ?? eff.recipeCommands ?? b.commands ?? eff.commands)
    .map((c) => asStr(c))
    .filter(Boolean);
  return {
    ok: true,
    diff: {
      repoId,
      patch,
      commits,
      recipeCommands,
      summary: asStr(b.summary ?? eff.summary),
    },
    receipt: {
      ...res.receipt,
      summary: res.receipt.summary || `Exported Tier-C patch & commands for ${repoId}.`,
    },
  };
}
