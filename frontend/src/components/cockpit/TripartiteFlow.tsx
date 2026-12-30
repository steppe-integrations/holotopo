import { useMemo, useState } from 'react';
import type {
  ProgressAgentStatus,
  ProgressFeedState,
  ProgressItemState,
  RiverDetent,
} from '../../types';

interface TripartiteFlowProps {
  progressFeed: ProgressFeedState | null;
  online: boolean;
  detent: RiverDetent;
  onFocusRepo: (repoId: string) => void;
}

interface WorkstreamsPanelProps {
  progressFeed: ProgressFeedState | null;
  online: boolean;
  detent: RiverDetent;
  onFocusRepo: (repoId: string) => void;
}

type HoverNode =
  | { col: 'agent'; id: string }
  | { col: 'ws'; id: string }
  | { col: 'repo'; id: string }
  | null;

type WorkstreamFilter = 'all' | ProgressItemState;

function statusDotColor(status: ProgressAgentStatus): string {
  if (status === 'active') return '#34d399';
  if (status === 'recent') return '#38bdf8';
  return '#64748b';
}

function truncateText(text: string, maxLen: number): string {
  if (text.length <= maxLen) return text;
  return `${text.slice(0, Math.max(1, maxLen - 1))}…`;
}

function renderDegradedNotice(progressFeed: ProgressFeedState | null, online: boolean) {
  const isOfflineApi = !online || !progressFeed;
  const isDisabled = progressFeed?.status === 'disabled';
  return (
    <div className="degraded-inline" data-testid="progress-feed-degraded">
      <div className="row-between">
        <div className="chip-row" style={{ alignItems: 'center' }}>
          <span className="pill pill-warn">
            {isOfflineApi ? 'API OFFLINE' : isDisabled ? 'PROGRESS FEED DISABLED' : 'FEED OFFLINE'}
          </span>
          <strong>
            {isOfflineApi
              ? 'Telemetry Offline'
              : isDisabled
              ? 'Crew Progress Feed Not Configured'
              : `Progress Feed Unreachable${progressFeed?.url ? ` (${progressFeed.url})` : ''}`}
          </strong>
        </div>
        <span className="pill pill-warn">ctx ?</span>
      </div>
      <div className="muted small">
        Wire a read-only status JSON endpoint via{' '}
        <span className="mono">HOLOTOPO_PROGRESS_URL=http://…/api/progress.json</span> or set{' '}
        <span className="mono">progressFeed.url</span> + <span className="mono">threadRepoMap</span>{' '}
        in <span className="mono">holotopo.local.json</span> to unlock 3D Crew Pawns, Tripartite
        Flow, Orphan Blocker detection, and Scheduled Shifts.
        {progressFeed?.reason ? ` (${progressFeed.reason})` : ''}
      </div>
    </div>
  );
}

export function TripartiteFlow({
  progressFeed,
  online,
  detent,
  onFocusRepo,
}: TripartiteFlowProps) {
  const [hovered, setHovered] = useState<HoverNode>(null);

  const flow = progressFeed?.flow ?? null;

  // Build transitive highlight sets whenever any node is hovered
  const highlight = useMemo(() => {
    if (!hovered || !flow) return null;
    const agents = new Set<string>();
    const wss = new Set<string>();
    const repos = new Set<string>();

    if (hovered.col === 'agent') {
      agents.add(hovered.id);
      for (const e of flow.agentToWorkstream) {
        if (e.source === hovered.id) wss.add(e.target);
      }
      for (const e of flow.workstreamToRepo) {
        if (wss.has(e.source)) repos.add(e.target);
      }
      const ag = flow.agents.find((a) => a.id === hovered.id);
      if (ag?.repoId) repos.add(ag.repoId);
    } else if (hovered.col === 'ws') {
      wss.add(hovered.id);
      for (const e of flow.agentToWorkstream) {
        if (e.target === hovered.id) agents.add(e.source);
      }
      for (const e of flow.workstreamToRepo) {
        if (e.source === hovered.id) repos.add(e.target);
      }
    } else if (hovered.col === 'repo') {
      repos.add(hovered.id);
      for (const e of flow.workstreamToRepo) {
        if (e.target === hovered.id) wss.add(e.source);
      }
      for (const e of flow.agentToWorkstream) {
        if (wss.has(e.target)) agents.add(e.source);
      }
      for (const ag of flow.agents) {
        if (ag.repoId === hovered.id) agents.add(ag.id);
      }
    }

    return { agents, wss, repos };
  }, [hovered, flow]);

  if (!online || !progressFeed || !progressFeed.connected || !flow) {
    return (
      <div className="tripartite-flow-panel" data-testid="tripartite-flow-panel">
        {renderDegradedNotice(progressFeed, online)}
      </div>
    );
  }

  const agents = flow.agents;
  const workstreams = flow.workstreams;
  const repos = flow.repos;

  const rowH = detent === 'tall' ? 30 : 25;
  const rowGap = detent === 'tall' ? 6 : 4;
  const padTop = 18;
  const padBottom = 8;
  const maxRows = Math.max(1, agents.length, workstreams.length, repos.length);
  const svgW = 920;
  const svgH = Math.max(96, padTop + maxRows * (rowH + rowGap) + padBottom);

  const col1X = 8;
  const col1W = 236;
  const col2X = 330;
  const col2W = 286;
  const col3X = 706;
  const col3W = 206;

  const layoutColumn = <T extends { id: string }>(items: T[], align: 'top' | 'center' = 'top') => {
    const contentH = items.length * rowH + Math.max(0, items.length - 1) * rowGap;
    const availH = svgH - padTop - padBottom;
    const startY =
      align === 'top' ? padTop : padTop + Math.max(0, (availH - contentH) * 0.5);
    const map = new Map<string, { y: number; cy: number }>();
    items.forEach((it, idx) => {
      const y = startY + idx * (rowH + rowGap);
      map.set(it.id, { y, cy: y + rowH * 0.5 });
    });
    return map;
  };

  const agentPos = layoutColumn(agents, 'top');
  const wsPos = layoutColumn(workstreams, 'top');
  const repoPos = layoutColumn(repos, 'top');

  const collisionTooltip = flow.identityCollisions
    .map((c) => `${c.canonical}: ${c.variants.join(' / ')}`)
    .join('; ');

  return (
    <div className="tripartite-flow-panel" data-testid="tripartite-flow-panel">
      {/* Summary Header Strip */}
      <div className="flow-summary-strip">
        <div className="chip-row" style={{ alignItems: 'center' }}>
          <span className="pill pill-ok">
            {progressFeed.pct ?? 0}% · {progressFeed.done ?? 0}/{progressFeed.total ?? 0} done
          </span>
          {(progressFeed.blocked ?? 0) > 0 && (
            <span className="pill pill-warn">{progressFeed.blocked} blocked</span>
          )}
          {flow.orphanBlockerCount > 0 && (
            <span
              className="pill flow-orphan-chip"
              data-testid="flow-orphan-summary"
              title="Blocked workstreams with zero active or recent assigned agents"
            >
              {flow.orphanBlockerCount} orphan blocker{flow.orphanBlockerCount === 1 ? '' : 's'}
            </span>
          )}
          {flow.identityCollisions.length > 0 && (
            <span
              className="pill pill-warn"
              data-testid="flow-collision-summary"
              title={collisionTooltip}
            >
              {flow.identityCollisions.length} identity collision
              {flow.identityCollisions.length === 1 ? '' : 's'}
            </span>
          )}
          {progressFeed.leader && (
            <span className="pill pill-cyan">leader: {progressFeed.leader}</span>
          )}
        </div>
        <span className="muted mono" style={{ fontSize: 9.5, whiteSpace: 'nowrap' }}>
          Hover to trace · Click repo to fly 3D camera
        </span>
      </div>

      {/* Scheduled Shifts Horizon Strip */}
      <div className="next-shifts-bar" data-testid="next-shifts-bar">
        <span className="stage-label" style={{ flexShrink: 0 }}>
          NEXT SHIFTS (NOW → +24h)
        </span>
        {progressFeed.jobs.length === 0 ? (
          <span className="muted small">No scheduled shifts reported.</span>
        ) : (
          <div className="chip-row" style={{ flexWrap: 'wrap' }}>
            {progressFeed.jobs.map((job) => {
              const isOverdue = job.inSeconds !== null && job.inSeconds < 0;
              return (
                <span
                  key={job.name}
                  data-testid="shift-countdown-pill"
                  className={`shift-pill ${isOverdue ? 'is-overdue' : ''}`}
                  title={`${job.name} · state=${job.state}${
                    job.nextRun ? ` · next=${job.nextRun}` : ''
                  }`}
                >
                  <span className="mono" style={{ fontWeight: 600 }}>
                    {job.name}
                  </span>
                  <span className="shift-countdown">{job.countdownLabel}</span>
                </span>
              );
            })}
          </div>
        )}
      </div>

      {/* Interactive 3-Column 2D SVG Constellation Flow */}
      {detent !== 'compact' && (
        <div className="flow-svg-wrap">
          <svg
            data-testid="tripartite-flow-svg"
            viewBox={`0 0 ${svgW} ${svgH}`}
            width="100%"
            height={svgH}
            role="img"
            aria-label="Tripartite Crew to Workstream to Repository Flow"
          >
            <text x={col1X + 4} y={13} className="flow-col-hdr">
              CREW AGENTS ({agents.length})
            </text>
            <text x={col2X + 4} y={13} className="flow-col-hdr">
              WORKSTREAMS ({workstreams.length})
            </text>
            <text x={col3X + 4} y={13} className="flow-col-hdr">
              MAPPED REPOS ({repos.length})
            </text>

            {/* Cubic Bezier Ribbons: Agent -> Workstream */}
            <g className="flow-edges-group">
              {flow.agentToWorkstream.map((edge, idx) => {
                const aP = agentPos.get(edge.source);
                const wP = wsPos.get(edge.target);
                if (!aP || !wP) return null;
                const x1 = col1X + col1W;
                const y1 = aP.cy;
                const x2 = col2X;
                const y2 = wP.cy;
                const cx1 = x1 + (x2 - x1) * 0.45;
                const cx2 = x2 - (x2 - x1) * 0.45;
                const active =
                  !highlight ||
                  (highlight.agents.has(edge.source) && highlight.wss.has(edge.target));
                const stroke = statusDotColor(edge.status);
                return (
                  <path
                    key={`aw-${edge.source}-${edge.target}-${idx}`}
                    d={`M ${x1} ${y1} C ${cx1} ${y1}, ${cx2} ${y2}, ${x2} ${y2}`}
                    fill="none"
                    stroke={stroke}
                    strokeWidth={highlight && active ? 2.2 : 1.35}
                    opacity={highlight ? (active ? 0.92 : 0.12) : 0.48}
                  >
                    <title>{`${edge.agentName} → ${edge.workstreamTitle}`}</title>
                  </path>
                );
              })}

              {/* Cubic Bezier Ribbons: Workstream -> Repo */}
              {flow.workstreamToRepo.map((edge, idx) => {
                const wP = wsPos.get(edge.source);
                const rP = repoPos.get(edge.target);
                if (!wP || !rP) return null;
                const x1 = col2X + col2W;
                const y1 = wP.cy;
                const x2 = col3X;
                const y2 = rP.cy;
                const cx1 = x1 + (x2 - x1) * 0.45;
                const cx2 = x2 - (x2 - x1) * 0.45;
                const active =
                  !highlight ||
                  (highlight.wss.has(edge.source) && highlight.repos.has(edge.target));
                const stroke = edge.isOrphanBlocked ? '#f59e0b' : '#38a3c7';
                return (
                  <path
                    key={`wr-${edge.source}-${edge.target}-${idx}`}
                    d={`M ${x1} ${y1} C ${cx1} ${y1}, ${cx2} ${y2}, ${x2} ${y2}`}
                    fill="none"
                    stroke={stroke}
                    strokeWidth={highlight && active ? 2.3 : edge.isOrphanBlocked ? 1.8 : 1.35}
                    strokeDasharray={edge.isOrphanBlocked ? '5 3' : undefined}
                    opacity={
                      highlight ? (active ? 0.95 : 0.12) : edge.isOrphanBlocked ? 0.8 : 0.52
                    }
                  >
                    <title>{`${edge.workstreamTitle} → ${edge.repoId}`}</title>
                  </path>
                );
              })}
            </g>

            {/* Column 1: Agents */}
            {agents.map((ag) => {
              const pos = agentPos.get(ag.id);
              if (!pos) return null;
              const isDim = Boolean(highlight && !highlight.agents.has(ag.id));
              const isClickable = Boolean(ag.repoId);
              const dotCol = statusDotColor(ag.status);
              const roleSub = ag.thread ? `#${ag.thread.replace(/^#/, '')}` : ag.role;

              return (
                <g
                  key={ag.id}
                  data-testid={`flow-agent-node-${ag.name}`}
                  className={`flow-node ${isClickable ? 'is-clickable' : ''}`}
                  opacity={isDim ? 0.28 : 1}
                  onMouseEnter={() => setHovered({ col: 'agent', id: ag.id })}
                  onMouseLeave={() => setHovered(null)}
                  onClick={() => {
                    if (ag.repoId) onFocusRepo(ag.repoId);
                  }}
                >
                  <title>
                    {`${ag.name} (${ag.role}) · ${ag.status}${
                      ag.thread ? ` · #${ag.thread.replace(/^#/, '')}` : ''
                    }${ag.repoId ? ` · Click to fly to ${ag.repoId}` : ''}${
                      ag.duplicateIdentity ? ' · Case-collision duplicate identity!' : ''
                    }`}
                  </title>
                  <rect
                    x={col1X}
                    y={pos.y}
                    width={col1W}
                    height={rowH}
                    rx={4}
                    className={`flow-node-rect ${ag.duplicateIdentity ? 'is-warn-stroke' : ''}`}
                  />
                  <circle cx={col1X + 12} cy={pos.cy} r={3.8} fill={dotCol} />
                  <text x={col1X + 22} y={pos.y + rowH * 0.42} className="flow-node-title">
                    {truncateText(ag.name, ag.duplicateIdentity ? 16 : 21)}
                  </text>
                  <text x={col1X + 22} y={pos.y + rowH * 0.8} className="flow-node-sub">
                    {truncateText(`${ag.role} · ${roleSub}`, 28)}
                  </text>
                  {ag.duplicateIdentity && (
                    <g data-testid="flow-dup-badge">
                      <rect
                        x={col1X + col1W - 34}
                        y={pos.y + Math.max(3, (rowH - 14) * 0.5)}
                        width={28}
                        height={14}
                        rx={3}
                        fill="rgba(217, 155, 56, 0.22)"
                        stroke="#d99b38"
                        strokeWidth={1}
                      />
                      <text
                        x={col1X + col1W - 20}
                        y={pos.cy + 2.8}
                        textAnchor="middle"
                        className="flow-badge-amber"
                      >
                        DUP
                      </text>
                    </g>
                  )}
                </g>
              );
            })}

            {/* Column 2: Workstreams */}
            {workstreams.map((ws) => {
              const pos = wsPos.get(ws.id);
              if (!pos) return null;
              const isDim = Boolean(highlight && !highlight.wss.has(ws.id));
              const isClickable = Boolean(ws.repoId);
              const fillW = Math.max(0, Math.min(col2W - 4, ((col2W - 4) * ws.pct) / 100));

              return (
                <g
                  key={ws.id}
                  data-testid={`flow-ws-node-${ws.id}`}
                  className={`flow-node ${isClickable ? 'is-clickable' : ''}`}
                  opacity={isDim ? 0.28 : 1}
                  onMouseEnter={() => setHovered({ col: 'ws', id: ws.id })}
                  onMouseLeave={() => setHovered(null)}
                  onClick={() => {
                    if (ws.repoId) onFocusRepo(ws.repoId);
                  }}
                >
                  <title>
                    {`${ws.title} · ${ws.done}/${ws.total} done (${ws.pct}%) · ${ws.blockedCount} blocked${
                      ws.isOrphanBlocked ? ' · ORPHAN BLOCKER (0 active/recent agents!)' : ''
                    }${ws.repoId ? ` · repo: ${ws.repoId}` : ''}`}
                  </title>
                  <rect
                    x={col2X}
                    y={pos.y}
                    width={col2W}
                    height={rowH}
                    rx={4}
                    className={`flow-node-rect ${ws.isOrphanBlocked ? 'is-orphan-stroke' : ''}`}
                  />
                  <rect
                    x={col2X + 2}
                    y={pos.y + rowH - 4}
                    width={fillW}
                    height={2.5}
                    rx={1.2}
                    fill={ws.isOrphanBlocked ? '#f59e0b' : ws.pct >= 100 ? '#34d399' : '#38a3c7'}
                  />
                  <text x={col2X + 8} y={pos.y + rowH * 0.42} className="flow-node-title">
                    {truncateText(ws.title, ws.isOrphanBlocked ? 23 : 31)}
                  </text>
                  <text x={col2X + 8} y={pos.y + rowH * 0.78} className="flow-node-sub">
                    {`${ws.done}/${ws.total} (${ws.pct}%)${
                      ws.blockedCount > 0 ? ` · ${ws.blockedCount} blk` : ''
                    }`}
                  </text>
                  {ws.isOrphanBlocked ? (
                    <g data-testid="flow-orphan-badge">
                      <rect
                        x={col2X + col2W - 72}
                        y={pos.y + Math.max(3, (rowH - 14) * 0.5)}
                        width={66}
                        height={14}
                        rx={3}
                        fill="rgba(245, 158, 11, 0.2)"
                        stroke="#f59e0b"
                        strokeWidth={1}
                      />
                      <text
                        x={col2X + col2W - 39}
                        y={pos.cy + 2.8}
                        textAnchor="middle"
                        className="flow-badge-orphan"
                      >
                        ORPHAN BLK
                      </text>
                    </g>
                  ) : (
                    <text
                      x={col2X + col2W - 8}
                      y={pos.cy + 3}
                      textAnchor="end"
                      className="flow-pct-txt"
                    >
                      {ws.pct}%
                    </text>
                  )}
                </g>
              );
            })}

            {/* Column 3: Mapped Repos */}
            {repos.map((rp) => {
              const pos = repoPos.get(rp.id);
              if (!pos) return null;
              const isDim = Boolean(highlight && !highlight.repos.has(rp.id));

              return (
                <g
                  key={rp.id}
                  data-testid={`flow-repo-node-${rp.id}`}
                  className="flow-node is-clickable"
                  opacity={isDim ? 0.28 : 1}
                  onMouseEnter={() => setHovered({ col: 'repo', id: rp.id })}
                  onMouseLeave={() => setHovered(null)}
                  onClick={() => onFocusRepo(rp.id)}
                >
                  <title>{`Click to fly 3D camera to ${rp.id} (${rp.agentCount} crew · ${rp.workstreamCount} workstreams · ${rp.blockedItems} blocked)`}</title>
                  <rect
                    x={col3X}
                    y={pos.y}
                    width={col3W}
                    height={rowH}
                    rx={4}
                    className={`flow-node-rect ${
                      rp.blockedItems > 0 ? 'is-warn-stroke' : 'is-repo-stroke'
                    }`}
                  />
                  <text x={col3X + 9} y={pos.y + rowH * 0.42} className="flow-node-title">
                    {truncateText(rp.label, 22)}
                  </text>
                  <text x={col3X + 9} y={pos.y + rowH * 0.78} className="flow-node-sub">
                    {`${rp.agentCount} crew · ${rp.workstreamCount} ws${
                      rp.blockedItems > 0 ? ` · ${rp.blockedItems} blk` : ''
                    }`}
                  </text>
                  <text
                    x={col3X + col3W - 8}
                    y={pos.cy + 3.5}
                    textAnchor="end"
                    className="flow-fly-arrow"
                  >
                    →
                  </text>
                </g>
              );
            })}
          </svg>
        </div>
      )}
    </div>
  );
}

export function WorkstreamsPanel({
  progressFeed,
  online,
  detent,
  onFocusRepo,
}: WorkstreamsPanelProps) {
  const [filter, setFilter] = useState<WorkstreamFilter>('all');

  if (!online || !progressFeed || !progressFeed.connected) {
    return (
      <div className="workstreams-panel" data-testid="workstreams-panel">
        {renderDegradedNotice(progressFeed, online)}
      </div>
    );
  }

  const filterButtons: Array<{ id: WorkstreamFilter; label: string; count: number }> = [
    { id: 'all', label: 'All', count: progressFeed.total ?? 0 },
    { id: 'blocked', label: 'Blocked', count: progressFeed.blocked ?? 0 },
    { id: 'open', label: 'Open', count: progressFeed.open ?? 0 },
    { id: 'done', label: 'Done', count: progressFeed.done ?? 0 },
  ];

  const visibleSections = progressFeed.sections
    .map((sec) => {
      const filteredItems =
        filter === 'all' ? sec.items : sec.items.filter((it) => it.state === filter);
      return { sec, filteredItems };
    })
    .filter(
      ({ sec, filteredItems }) =>
        filter === 'all' || filteredItems.length > 0 || (filter === 'blocked' && sec.blockedCount > 0)
    );

  return (
    <div className="workstreams-panel" data-testid="workstreams-panel">
      <div className="row-between" style={{ gap: 8, flexWrap: 'wrap' }}>
        <div className="filter-group" role="group" aria-label="Workstream item state filter">
          {filterButtons.map((fb) => (
            <button
              key={fb.id}
              type="button"
              data-testid={`workstreams-filter-${fb.id}`}
              className={`filter-pill ${filter === fb.id ? 'active' : ''}`}
              onClick={() => setFilter(fb.id)}
            >
              {fb.label} ({fb.count})
            </button>
          ))}
        </div>
        <div className="chip-row">
          <span className="pill pill-ok">
            {progressFeed.pct ?? 0}% overall ({progressFeed.done ?? 0}/{progressFeed.total ?? 0})
          </span>
          {(progressFeed.blocked ?? 0) > 0 && (
            <span className="pill pill-warn">{progressFeed.blocked} blocked</span>
          )}
        </div>
      </div>

      {visibleSections.length === 0 ? (
        <div className="muted small">
          No workstream items match filter <span className="mono">{filter.toUpperCase()}</span>.
        </div>
      ) : (
        <div className="workstreams-grid">
          {visibleSections.map(({ sec, filteredItems }) => (
            <div
              key={sec.id}
              data-testid={`workstream-card-${sec.id}`}
              className={`ws-card ${sec.isOrphanBlocked ? 'is-orphan' : ''}`}
            >
              <div className="row-between" style={{ gap: 6 }}>
                <strong style={{ fontSize: 11.5 }}>{sec.title}</strong>
                <div className="chip-row" style={{ flexShrink: 0 }}>
                  {sec.isOrphanBlocked && <span className="pill flow-orphan-chip">ORPHAN BLK</span>}
                  <span className="mono" style={{ fontWeight: 700, fontSize: 10.5 }}>
                    {sec.done}/{sec.total} ({sec.pct}%)
                  </span>
                </div>
              </div>

              <div className="ws-progress-track" aria-hidden="true">
                <div
                  className={`ws-progress-fill ${sec.isOrphanBlocked ? 'is-orphan' : ''}`}
                  style={{ width: `${Math.max(0, Math.min(100, sec.pct))}%` }}
                />
              </div>

              <div className="row-between small">
                <span className="muted" style={{ fontSize: 10 }}>
                  {sec.assignedAgents.length > 0
                    ? `Crew: ${sec.assignedAgents.slice(0, 3).join(', ')}`
                    : 'No assigned crew'}
                </span>
                {sec.repoId && (
                  <button
                    type="button"
                    className="repo-chip"
                    onClick={() => onFocusRepo(sec.repoId!)}
                  >
                    {sec.repoId} →
                  </button>
                )}
              </div>

              {detent !== 'compact' && filteredItems.length > 0 && (
                <div className="chip-row" style={{ marginTop: 2 }}>
                  {filteredItems.slice(0, detent === 'tall' ? 16 : 6).map((item) => (
                    <span
                      key={item.id}
                      data-testid="workstream-item-chip"
                      data-item-state={item.state}
                      className={`ws-item-chip is-${item.state}`}
                      title={`${item.state.toUpperCase()}: ${item.title}`}
                    >
                      <span aria-hidden="true">
                        {item.state === 'done' ? '✓' : item.state === 'blocked' ? '⛔' : '○'}
                      </span>
                      <span>{truncateText(item.title, 34)}</span>
                    </span>
                  ))}
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
