import { getFactoryZone } from '../../engine/terrainMath';
import type { PileKind } from '../../engine/terrainMath';
import type { AppView, RepoTelemetry } from '../../types';
import { InfoPopover } from './InfoPopover';

interface PeakGlanceCardProps {
  repo: RepoTelemetry;
  focusedPile?: PileKind | null;
  onExpandToMicroscope: () => void;
  onClose: () => void;
  onToggleCloseUp?: () => void;
  onNavigate?: (view: AppView, query?: string) => void;
}

export function PeakGlanceCard({
  repo,
  focusedPile = null,
  onExpandToMicroscope,
  onClose,
  onToggleCloseUp,
  onNavigate,
}: PeakGlanceCardProps) {
  const zone = getFactoryZone(repo);
  const activeFault = repo.activeFaults[0] ?? null;
  const hygieneBreach = repo.guardrails.some((g) => g.id === 'hygiene_clean' && !g.passed);
  const failingGuardrail = repo.guardrails.find((g) => !g.passed) ?? null;
  const isCritical =
    repo.hasCriticalBreach || repo.activeFaults.length > 0 || repo.otel.errorCount > 0;
  const wearPct = Math.max(0, Math.min(100, Math.round(repo.driftScore)));
  const isBuildup = !isCritical && (wearPct >= 40 || repo.dirtyFiles >= 5);
  const wearTone = isCritical
    ? 'is-sacred'
    : isBuildup
    ? 'is-amber'
    : zone.side === 'west'
    ? 'is-cyan'
    : 'is-violet';

  const statusText = activeFault
    ? `FAULT · ${activeFault.faultType}`
    : repo.otel.errorCount > 0
    ? `${repo.otel.errorCount} OTLP ERR`
    : repo.hasCriticalBreach
    ? 'BREACH'
    : isBuildup
    ? 'BUILDUP'
    : 'NOMINAL';

  let oneLineSummary = `${repo.passingGuardrails}/${repo.totalGuardrails} guardrails passing · ${repo.otel.spanCount} OTLP spans`;
  if (activeFault) {
    oneLineSummary = `Active fault: ${activeFault.faultType} (${repo.otel.errorCount} OTLP err · ${repo.crew.agents.length} crew)`;
  } else if (repo.otel.errorCount > 0) {
    oneLineSummary = `${repo.otel.errorCount} OTLP ERROR span(s) across ${repo.otel.spanCount} recent traces`;
  } else if (failingGuardrail) {
    oneLineSummary = `${failingGuardrail.label}: ${failingGuardrail.detail}`;
  } else if (repo.crew.agents.length > 0) {
    const names = repo.crew.agents
      .slice(0, 2)
      .map((a) => a.name)
      .join(', ');
    oneLineSummary = `Crew: ${names} · ${repo.otel.spanCount} OTLP spans · ${repo.currentBranch}`;
  }

  return (
    <aside
      className={`peak-glance-card ${isCritical ? 'is-critical' : ''}`}
      data-testid="peak-glance-card"
      aria-label={`Peak Glance Card for ${repo.displayName}`}
    >
      <div className="peak-glance-head">
        <div className="peak-glance-identity">
          <div className="peak-glance-title-row">
            <h3 className="peak-glance-name" title={repo.displayName}>
              {repo.displayName}
            </h3>
          </div>
          <div className="peak-glance-subrow">
            <span className="peak-glance-slug mono">{repo.canonicalSlug || repo.id}</span>
            <span
              className="peak-glance-zone mono"
              data-testid="peak-glance-zone"
              style={{
                borderColor: `${zone.accentHex}75`,
                color: zone.accentHex,
                backgroundColor: `${zone.accentHex}1c`,
              }}
            >
              {zone.label}
            </span>
          </div>
        </div>

        <div className="ui-fam-c-group">
          <InfoPopover topicId="plinths" align="right" onOpenFieldGuide={onNavigate} />
          <button
            type="button"
            className="ui-fam-c ui-fam-c-expand"
            data-testid="peak-glance-expand"
            onClick={onExpandToMicroscope}
            title="Expand to Tier 2 Plot Microscope (Guardrails, OTLP & Quarantine)"
            aria-label="Expand to full Plot Microscope"
          >
            ↗
          </button>
          <button
            type="button"
            className="ui-fam-c ui-fam-c-close"
            data-testid="peak-glance-close"
            onClick={onClose}
            title="Close Glance Card (Esc)"
            aria-label="Close Peak Glance Card"
          >
            ×
          </button>
        </div>
      </div>

      {/* Health / Wear bar */}
      <div className="peak-glance-health">
        <div className="row-between">
          <span
            className="ui-fam-b tip-left"
            data-tooltip={`Repository guardrail health (${repo.passingGuardrails}/${repo.totalGuardrails} passing) · Source: Git & Guardrail Collector`}
          >
            <span className="ui-fam-b-label">HLTH</span>
            <span className="ui-fam-b-val">{repo.healthPct}%</span>
          </span>
          <span
            className={`pill ${
              isCritical ? 'pill-breach' : isBuildup ? 'pill-warn' : 'pill-ok'
            }`}
          >
            {statusText}
          </span>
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
      </div>

      {/* 4-stack physical plinth summary (flat Family-B metrics) */}
      <div className="pile-stats-grid is-glance-flat" aria-label="4 physical plinth stacks">
        <div
          className={`pile-stat is-flat-metric ${focusedPile === 'worktrees' ? 'is-focused' : ''} ${
            repo.branchCount > 3 ? 'is-breach' : ''
          }`}
        >
          <div className="pile-stat-val">
            {repo.branchCount}b/{repo.worktreeCount}w
          </div>
          <div className="pile-stat-lbl">Br/WT</div>
        </div>

        <div
          className={`pile-stat is-flat-metric ${focusedPile === 'dirty' ? 'is-focused' : ''} ${
            hygieneBreach ? 'is-breach' : ''
          }`}
        >
          <div
            className="pile-stat-val"
            style={hygieneBreach ? { color: 'var(--sacred-red)' } : undefined}
          >
            {hygieneBreach
              ? repo.dirtyFiles === 0
                ? 'LEAK'
                : `${repo.dirtyFiles}+lk`
              : repo.dirtyFiles}
          </div>
          <div className="pile-stat-lbl">{hygieneBreach ? 'Hyg' : 'Dirty'}</div>
        </div>

        <div className={`pile-stat is-flat-metric ${focusedPile === 'unpushed' ? 'is-focused' : ''}`}>
          <div className="pile-stat-val">{repo.unpushedCommits}</div>
          <div className="pile-stat-lbl">Unpushed</div>
        </div>

        <div
          className={`pile-stat is-flat-metric ${focusedPile === 'milestones' ? 'is-focused' : ''}`}
        >
          <div className="pile-stat-val">{repo.milestoneCount}</div>
          <div className="pile-stat-lbl">Milestones</div>
        </div>
      </div>

      {/* 1-line active fault / OTLP / crew summary */}
      <div
        className={`peak-glance-summary ${isCritical ? 'is-sacred' : ''}`}
        title={oneLineSummary}
      >
        {oneLineSummary}
      </div>

      <div className="peak-glance-foot">
        <span className="muted mono small">
          {repo.currentBranch} · {repo.otel.spanCount} spans
        </span>
        <div className="peak-glance-foot-actions">
          {onToggleCloseUp && (
            <button
              type="button"
              className="ui-fam-a peak-glance-action-btn"
              onClick={onToggleCloseUp}
              title="Hotkey F · Toggle close-up camera orbit"
            >
              F Close-Up
            </button>
          )}
        </div>
      </div>
    </aside>
  );
}
