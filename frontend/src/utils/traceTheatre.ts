import type {
  HudState,
  OtelSpanSource,
  OtelStatusCode,
  RepoTelemetry,
  TraceSourceFilter,
} from '../types';

export type { TraceSourceFilter };
export type TraceTimeWindow = '24h' | '7d' | 'all';
export type TracePlaybackSpeed = 0.5 | 1 | 2 | 4;
export type TraceHopKind = 'OTLP' | 'SCAN' | 'ERR' | 'MS' | 'COMMIT' | 'CREW';

export const TRACE_SPEEDS: TracePlaybackSpeed[] = [0.5, 1, 2, 4];

export interface TraceTheatreHop {
  id: string;
  tsMs: number;
  timestamp: string;
  utcClock: string;
  ageLabel: string;
  repoId: string;
  prevRepoId: string | null;
  isCrossRepo: boolean;
  gapMs: number | null;
  kind: TraceHopKind;
  sourceGroup: 'otel' | 'git_ms' | 'crew';
  severity: 'ok' | 'milestone' | 'error';
  label: string;
  branch: string;
  governanceSide: 'ontology' | 'rnd';
  shaOrTrace: string;
  durationMs: number | null;
  dirtyFiles: number;
  worktreeCount: number;
  otelSource?: OtelSpanSource;
  statusCode?: OtelStatusCode;
  isOtel: boolean;
}

export function formatSpeed(speed: TracePlaybackSpeed): string {
  return Number.isInteger(speed) ? `${speed}×` : `${speed.toFixed(1)}×`;
}

export function formatUtcClock(tsMs: number): string {
  if (!Number.isFinite(tsMs) || tsMs <= 0) return '--:-- UTC';
  const d = new Date(tsMs);
  const hh = String(d.getUTCHours()).padStart(2, '0');
  const mm = String(d.getUTCMinutes()).padStart(2, '0');
  const ss = String(d.getUTCSeconds()).padStart(2, '0');
  return `${hh}:${mm}:${ss}Z`;
}

export function formatAgeLabel(tsMs: number, nowMs: number): string {
  if (!Number.isFinite(tsMs) || tsMs <= 0) return 'now';
  const diffSec = Math.max(0, Math.round((nowMs - tsMs) / 1000));
  if (diffSec < 60) return `${diffSec}s ago`;
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 48) return `${diffHr}h ago`;
  const diffDays = Math.floor(diffHr / 24);
  return `${diffDays}d ago`;
}

export function formatGapLabel(gapMs: number | null): string | null {
  if (gapMs === null || !Number.isFinite(gapMs)) return null;
  const totalSec = Math.max(0, Math.round(gapMs / 1000));
  if (totalSec === 0) return '0s';
  if (totalSec < 60) return `${totalSec}s`;
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  if (mins < 60) return secs > 0 ? `${mins}m ${secs}s` : `${mins}m`;
  const hrs = Math.floor(mins / 60);
  const remMins = mins % 60;
  if (hrs < 48) return remMins > 0 ? `${hrs}h ${remMins}m` : `${hrs}h`;
  const days = Math.floor(hrs / 24);
  const remHrs = hrs % 24;
  return remHrs > 0 ? `${days}d ${remHrs}h` : `${days}d`;
}

function parseIsoMs(iso: string | null | undefined, fallbackMs: number): number {
  if (!iso) return fallbackMs;
  const parsed = Date.parse(iso);
  return Number.isFinite(parsed) ? parsed : fallbackMs;
}

interface RawHopItem {
  id: string;
  tsMs: number;
  timestamp: string;
  repoId: string;
  kind: TraceHopKind;
  sourceGroup: 'otel' | 'git_ms' | 'crew';
  severity: 'ok' | 'milestone' | 'error';
  label: string;
  shaOrTrace: string;
  durationMs: number | null;
  otelSource?: OtelSpanSource;
  statusCode?: OtelStatusCode;
  isOtel: boolean;
}

export function buildTraceTheatreHops(
  state: HudState | null,
  sourceFilter: TraceSourceFilter,
  timeWindow: TraceTimeWindow
): TraceTheatreHop[] {
  if (!state) return [];

  const nowMs = parseIsoMs(state.collectedAt, Date.now());
  const repoMap = new Map<string, RepoTelemetry>();
  for (const r of state.repos) {
    repoMap.set(r.id, r);
  }
  const fallbackRepoId = state.portfolio.highestRiskRepoId ?? state.repos[0]?.id ?? 'workspace';

  const raw: RawHopItem[] = [];
  const seenCommitKeys = new Set<string>();

  // 1. Direct OTLP spans + internal scan spans
  for (const sp of state.otel.otelTraceHops) {
    const repoId = sp.repoId && repoMap.has(sp.repoId) ? sp.repoId : fallbackRepoId;
    const isErr = sp.statusCode === 'ERROR';
    const isScan = sp.source === 'internal_scan';
    const kind: TraceHopKind = isErr ? 'ERR' : isScan ? 'SCAN' : 'OTLP';
    const tsMs = parseIsoMs(sp.timestamp, nowMs);
    const durSuffix = Number.isFinite(sp.durationMs) ? ` (${Math.round(sp.durationMs)}ms)` : '';
    raw.push({
      id: sp.id || `otel-${sp.spanId}`,
      tsMs,
      timestamp: sp.timestamp || new Date(tsMs).toISOString(),
      repoId,
      kind,
      sourceGroup: 'otel',
      severity: isErr ? 'error' : 'ok',
      label: `${sp.serviceName}: ${sp.operation}${durSuffix}`,
      shaOrTrace: sp.traceId ? sp.traceId.slice(0, 12) : sp.spanId.slice(0, 8),
      durationMs: sp.durationMs,
      otelSource: sp.source,
      statusCode: sp.statusCode,
      isOtel: true,
    });
  }

  // 2. Crew progress check-in hops
  if (state.progressFeed?.connected && state.progressFeed.checkinHops.length > 0) {
    for (const ch of state.progressFeed.checkinHops) {
      const repoId = ch.repoId && repoMap.has(ch.repoId) ? ch.repoId : fallbackRepoId;
      const tsMs = parseIsoMs(ch.timestamp, nowMs);
      const threadTag = ch.thread ? `#${ch.thread.replace(/^#/, '')}` : ch.agentStatus;
      raw.push({
        id: ch.id,
        tsMs,
        timestamp: ch.timestamp || new Date(tsMs).toISOString(),
        repoId,
        kind: 'CREW',
        sourceGroup: 'crew',
        severity: ch.severity === 'error' || ch.severity === 'critical' ? 'error' : 'ok',
        label: ch.label || `${ch.agentName} (${ch.role}) ${ch.agentStatus}`,
        shaOrTrace: threadTag.slice(0, 14),
        durationMs: null,
        isOtel: false,
      });
    }
  }

  // 3. Git commits, milestones & fault hops from state.traceHops
  for (const gh of state.traceHops) {
    if (!gh.repoId || !repoMap.has(gh.repoId)) continue;
    const dedupKey = gh.sha ? `${gh.repoId}:${gh.sha.slice(0, 8)}` : gh.id;
    seenCommitKeys.add(dedupKey);
    const tsMs = parseIsoMs(gh.timestamp, nowMs);
    const isErr = gh.severity === 'critical' || gh.severity === 'error' || gh.kind === 'fault';
    const kind: TraceHopKind = isErr ? 'ERR' : gh.isMilestone ? 'MS' : 'COMMIT';
    raw.push({
      id: gh.id,
      tsMs,
      timestamp: gh.timestamp || new Date(tsMs).toISOString(),
      repoId: gh.repoId,
      kind,
      sourceGroup: 'git_ms',
      severity: isErr ? 'error' : gh.isMilestone ? 'milestone' : 'ok',
      label: gh.label || 'Commit activity',
      shaOrTrace: gh.sha ? gh.sha.slice(0, 7) : '',
      durationMs: null,
      isOtel: false,
    });
  }

  // 4. Supplement with repo.recentCommits if any weren't already in traceHops
  for (const repo of state.repos) {
    for (const c of repo.recentCommits) {
      const dedupKey = c.sha ? `${repo.id}:${c.sha.slice(0, 8)}` : `${repo.id}:${c.timestamp}`;
      if (seenCommitKeys.has(dedupKey)) continue;
      seenCommitKeys.add(dedupKey);
      const tsMs = parseIsoMs(c.timestamp, nowMs - c.ageHours * 3600 * 1000);
      raw.push({
        id: `rc-${repo.id}-${c.sha.slice(0, 8)}`,
        tsMs,
        timestamp: c.timestamp || new Date(tsMs).toISOString(),
        repoId: repo.id,
        kind: c.isMilestone ? 'MS' : 'COMMIT',
        sourceGroup: 'git_ms',
        severity: c.isMilestone ? 'milestone' : 'ok',
        label: c.message || 'Commit',
        shaOrTrace: c.sha ? c.sha.slice(0, 7) : '',
        durationMs: null,
        isOtel: false,
      });
    }
  }

  // Filter by source
  let filtered = raw.filter((item) => {
    if (sourceFilter === 'otel') return item.sourceGroup === 'otel';
    if (sourceFilter === 'git_ms') return item.sourceGroup === 'git_ms';
    if (sourceFilter === 'errors') return item.severity === 'error';
    return true;
  });

  // Filter by time window
  if (timeWindow !== 'all') {
    const windowMs = timeWindow === '24h' ? 24 * 3600 * 1000 : 7 * 24 * 3600 * 1000;
    const cutoff = nowMs - windowMs;
    filtered = filtered.filter((item) => item.tsMs >= cutoff);
  }

  // Sort oldest -> newest chronologically, retain up to 64 newest hops
  filtered.sort((a, b) => a.tsMs - b.tsMs || a.id.localeCompare(b.id));
  const capped = filtered.slice(-64);

  return capped.map((item, idx) => {
    const prev = idx > 0 ? capped[idx - 1] : null;
    const repo = repoMap.get(item.repoId);
    const prevRepoId = prev ? prev.repoId : null;
    const isCrossRepo = Boolean(prevRepoId && prevRepoId !== item.repoId);
    const gapMs = prev ? Math.max(0, item.tsMs - prev.tsMs) : null;

    return {
      ...item,
      utcClock: formatUtcClock(item.tsMs),
      ageLabel: formatAgeLabel(item.tsMs, nowMs),
      prevRepoId,
      isCrossRepo,
      gapMs,
      branch: repo?.currentBranch ?? 'main',
      governanceSide: repo?.governanceSide ?? 'rnd',
      dirtyFiles: repo?.dirtyFiles ?? 0,
      worktreeCount: repo?.worktreeCount ?? 0,
    };
  });
}

export function traceKindPillClass(kind: TraceHopKind): string {
  switch (kind) {
    case 'ERR':
      return 'tp-sacred';
    case 'MS':
    case 'CREW':
      return 'tp-emerald';
    case 'SCAN':
      return 'tp-teal';
    case 'OTLP':
      return 'tp-amber';
    default:
      return 'tp-cyan';
  }
}
