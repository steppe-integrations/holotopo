import { useMemo, useState } from 'react';
import {
  AGENT_TARGETS,
  AgentTarget,
  MODULES_CATALOG,
  getAgentMeta,
} from '../data/modulesCatalog';
import {
  buildBigPrompt,
  buildCliCommand,
  buildManifestJsonString,
  buildModularPrompts,
  buildRequirementsPlan,
  buildSelfGrillPrompt,
  findMatchingPresetId,
  normalizeSelectedModules,
} from '../utils/promptGenerator';
import { CopyBlock } from '../components/site/CopyBlock';
import { MediaPreview } from '../components/site/MediaPreview';
import { trackClarityEvent } from '../utils/analytics';

type PromptMode = 'grill' | 'big' | 'modular';
type OutputTab = 'prompt' | 'manifest' | 'cli' | 'requirements';

interface PersonaMission {
  presetId: string;
  title: string;
  painKilled: string;
  modules: string[];
  defaultPromptMode: PromptMode;
  defaultTab: OutputTab;
}

const PERSONA_MISSIONS: PersonaMission[] = [
  {
    presetId: 'agent-observability',
    title: 'Multi-Repo & Agents',
    painKilled: '10+ repos & AI agents · spot volume, alerts, and handoffs fast',
    modules: [
      'core-topography',
      'structural-similarity',
      'trace-theatre-otel',
      'safety-quarantine',
      'crew-progress-flow',
    ],
    defaultPromptMode: 'grill',
    defaultTab: 'prompt',
  },
  {
    presetId: 'creator-broadcast',
    title: 'Visual & Demo Mode',
    painKilled: '3D map, live light trails, and clean 16:9 recording mode',
    modules: [
      'core-topography',
      'structural-similarity',
      'trace-theatre-otel',
      'broadcast-obs',
    ],
    defaultPromptMode: 'big',
    defaultTab: 'prompt',
  },
  {
    presetId: 'minimal-monitor',
    title: 'Read-Only Monitor',
    painKilled: 'Just the 3D map with strict read-only 3 AM lock',
    modules: ['core-topography', 'safety-quarantine'],
    defaultPromptMode: 'grill',
    defaultTab: 'manifest',
  },
  {
    presetId: 'full-stack',
    title: 'Everything Included',
    painKilled: 'All 7 capabilities · traces, crew flow, isolation, and setup wizard',
    modules: MODULES_CATALOG.modules.map((m) => m.id),
    defaultPromptMode: 'grill',
    defaultTab: 'prompt',
  },
];

export function BuilderPage() {
  const [selectedIds, setSelectedIds] = useState<string[]>(() =>
    normalizeSelectedModules(PERSONA_MISSIONS[0].modules)
  );
  const [focusedModuleId, setFocusedModuleId] = useState<string>('core-topography');
  const [agent, setAgent] = useState<AgentTarget>('claude-code');
  const [promptMode, setPromptMode] = useState<PromptMode>('grill');
  const [outputTab, setOutputTab] = useState<OutputTab>('prompt');
  const [workspaceRoot, setWorkspaceRoot] = useState('~/code');
  const [portInput, setPortInput] = useState('8896');

  const parsedPort = useMemo(() => {
    const num = Number(portInput);
    return Number.isFinite(num) && num >= 1024 && num <= 65535 ? Math.round(num) : 8896;
  }, [portInput]);

  const builderOptions = useMemo(
    () => ({
      workspaceRoot: workspaceRoot.trim() || '~/code',
      port: parsedPort,
      agent,
    }),
    [workspaceRoot, parsedPort, agent]
  );

  const normalizedIds = useMemo(() => normalizeSelectedModules(selectedIds), [selectedIds]);
  const selectedSet = useMemo(() => new Set(normalizedIds), [normalizedIds]);
  const activePresetId = useMemo(() => findMatchingPresetId(normalizedIds), [normalizedIds]);

  const focusedModule = useMemo(
    () =>
      MODULES_CATALOG.modules.find((m) => m.id === focusedModuleId) ??
      MODULES_CATALOG.modules[0],
    [focusedModuleId]
  );

  const requirements = useMemo(
    () => buildRequirementsPlan(normalizedIds, builderOptions),
    [normalizedIds, builderOptions]
  );
  const manifestJson = useMemo(
    () => buildManifestJsonString(normalizedIds, builderOptions),
    [normalizedIds, builderOptions]
  );
  const selfGrillPrompt = useMemo(
    () => buildSelfGrillPrompt(normalizedIds, builderOptions),
    [normalizedIds, builderOptions]
  );
  const bigPrompt = useMemo(
    () => buildBigPrompt(normalizedIds, builderOptions),
    [normalizedIds, builderOptions]
  );
  const modularPrompts = useMemo(
    () => buildModularPrompts(normalizedIds, builderOptions),
    [normalizedIds, builderOptions]
  );
  const cliCommand = useMemo(
    () => buildCliCommand(normalizedIds, builderOptions),
    [normalizedIds, builderOptions]
  );

  const agentMeta = getAgentMeta(agent);

  const toggleModule = (moduleId: string, required: boolean) => {
    setFocusedModuleId(moduleId);
    if (required) return;
    setSelectedIds((prev) => {
      const next = new Set(normalizeSelectedModules(prev));
      if (next.has(moduleId)) {
        next.delete(moduleId);
      } else {
        next.add(moduleId);
      }
      return normalizeSelectedModules(Array.from(next));
    });
  };

  const applyPersona = (mission: PersonaMission) => {
    setSelectedIds(normalizeSelectedModules(mission.modules));
    setPromptMode(mission.defaultPromptMode);
    trackClarityEvent(`builder:persona:${mission.presetId}`);
  };

  const handleDownloadManifest = () => {
    trackClarityEvent('download:holotopo.manifest.json');
    const blob = new Blob([manifestJson + '\n'], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'holotopo.manifest.json';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  return (
    <main className="site-main lb-page" data-testid="loadout-builder">
      {/* COMPACT PERSONA MISSION HEADER (~115px total — zero above-the-fold tax) */}
      <section className="lb-header">
        <div className="site-container">
          <div className="lb-header-top">
            <div>
              <h1 className="lb-title">Set Up HoloTopo on Your Repos</h1>
              <p className="lb-subtitle">
                Pick what you want to see, preview each piece in 3D, and copy a ready-to-run
                prompt or config.
              </p>
            </div>
            <div
              className="lb-summary-badge"
              data-testid="builder-selection-summary"
              title="Read-only loadout readout computed from selected modules in shared/modules_catalog.json"
            >
              <strong>
                {normalizedIds.length} of {MODULES_CATALOG.modules.length}
              </strong>{' '}
              active · {requirements.selectedModules.map((m) => m.shortName).join(' · ')}
            </div>
          </div>

          {/* 4 PERSONA MISSION CARDS */}
          <div className="lb-persona-grid" role="group" aria-label="Mission loadouts by persona">
            {PERSONA_MISSIONS.map((mission) => {
              const isActive = activePresetId === mission.presetId;
              return (
                <button
                  key={mission.presetId}
                  type="button"
                  className={`lb-persona-card ${isActive ? 'is-active' : ''}`}
                  onClick={() => applyPersona(mission)}
                  data-testid={`preset-${mission.presetId}`}
                  aria-pressed={isActive}
                >
                  <span className="lb-persona-head">
                    <strong>{mission.title}</strong>
                    <span className="lb-persona-count">{mission.modules.length}/7</span>
                  </span>
                  <span className="lb-persona-pain">{mission.painKilled}</span>
                </button>
              );
            })}
          </div>
        </div>
      </section>

      {/* FIXED-GEOMETRY 2-COLUMN 1-SCREEN WORKBENCH */}
      <section className="lb-workbench-section">
        <div className="site-container lb-workbench-grid">
          {/* LEFT: ALL 7 MODULES AT TOP (0px GAP TO OUTPUTS) + LIVE WEBGL2 PREVIEW STAGE BELOW */}
          <div className="lb-left-col" data-testid="builder-modules-col">
            {/* COMPACT 7-MODULE LOADOUT RACK (ALL 7 VISIBLE ABOVE FOLD AT 0px FROM OUTPUT DOCK) */}
            <div className="lb-module-rack" role="list" aria-label="HoloTopo modules">
              {MODULES_CATALOG.modules.map((mod) => {
                const checked = selectedSet.has(mod.id);
                const isFocused = focusedModule.id === mod.id;
                return (
                  <div
                    key={mod.id}
                    role="listitem"
                    className={`lb-module-row ${checked ? 'is-checked' : ''} ${
                      isFocused ? 'is-focused' : ''
                    }`}
                    data-testid={`module-card-${mod.id}`}
                    onMouseEnter={() => setFocusedModuleId(mod.id)}
                    onClick={() => setFocusedModuleId(mod.id)}
                  >
                    <label
                      className="lb-row-check"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        disabled={mod.required}
                        onChange={() => toggleModule(mod.id, mod.required)}
                        data-testid={`module-checkbox-${mod.id}`}
                        aria-label={`Include ${mod.title}`}
                      />
                    </label>

                    <button
                      type="button"
                      className="lb-row-main"
                      onClick={() => setFocusedModuleId(mod.id)}
                      data-testid={`module-preview-btn-${mod.id}`}
                    >
                      <span className="lb-row-title-line">
                        <strong>{mod.shortName}</strong>
                        {mod.required ? (
                          <span className="lb-base-pill">BASE</span>
                        ) : null}
                      </span>
                      <span className="lb-row-desc">{mod.tagline}</span>
                    </button>

                    <span className="lb-row-right">
                      <span className="site-hotkey-pill">{mod.hotkey}</span>
                      <span className="lb-preview-dot" aria-hidden="true">
                        {isFocused ? '▶' : ''}
                      </span>
                    </span>
                  </div>
                );
              })}
            </div>

            <div className="lb-preview-stage" data-testid="builder-preview-stage">
              <MediaPreview
                key={focusedModule.id}
                videoSrc={focusedModule.media.video}
                posterSrc={focusedModule.media.poster}
                alt={`${focusedModule.title} live WebGL2 preview`}
                autoPlay
                durationLabel={`${focusedModule.hotkey} · ${focusedModule.media.durationLabel}`}
                className="lb-stage-media"
              />
              <div className="lb-stage-caption">
                <div className="lb-stage-caption-head">
                  <span className="site-badge">{focusedModule.badge}</span>
                  <strong>{focusedModule.title}</strong>
                  <span className="site-hotkey-pill">{focusedModule.hotkey}</span>
                </div>
                <p>{focusedModule.tagline}</p>
                <details className="lb-stage-details">
                  <summary>What this module adds ({focusedModule.whatItAdds.length})</summary>
                  <ul>
                    {focusedModule.whatItAdds.map((bullet) => (
                      <li key={bullet}>{bullet}</li>
                    ))}
                  </ul>
                </details>
              </div>
            </div>
          </div>

          {/* RIGHT: STICKY 0px-GAP ATTACHED-TAB HANDOFF DOCK */}
          <aside
            className="lb-right-dock"
            aria-label="Generated configuration outputs"
            data-testid="builder-output-dock"
          >
            <div className="lb-dock-tabs" role="tablist" aria-label="Output format">
              <button
                type="button"
                role="tab"
                aria-selected={outputTab === 'prompt'}
                data-testid="output-tab-prompt"
                className={`lb-dock-tab ${outputTab === 'prompt' ? 'is-active' : ''}`}
                onClick={() => setOutputTab('prompt')}
              >
                Agent Prompt
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={outputTab === 'manifest'}
                data-testid="output-tab-manifest"
                className={`lb-dock-tab ${outputTab === 'manifest' ? 'is-active' : ''}`}
                onClick={() => setOutputTab('manifest')}
              >
                Manifest JSON
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={outputTab === 'cli'}
                data-testid="output-tab-cli"
                className={`lb-dock-tab ${outputTab === 'cli' ? 'is-active' : ''}`}
                onClick={() => setOutputTab('cli')}
              >
                CLI Command
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={outputTab === 'requirements'}
                data-testid="output-tab-requirements"
                className={`lb-dock-tab ${outputTab === 'requirements' ? 'is-active' : ''}`}
                onClick={() => setOutputTab('requirements')}
              >
                Prereqs &amp; Files ({requirements.files.length})
              </button>
            </div>

            <div className="lb-dock-panel" role="tabpanel" data-testid="builder-active-panel">
              {outputTab === 'prompt' ? (
                <div className="lb-dock-body" data-testid="output-prompts">
                  <div className="lb-dock-toolbar">
                    <div className="site-segmented" role="tablist" aria-label="Prompt style">
                      <button
                        type="button"
                        role="tab"
                        aria-selected={promptMode === 'grill'}
                        className={`site-seg-btn ${promptMode === 'grill' ? 'is-active' : ''}`}
                        onClick={() => setPromptMode('grill')}
                        data-testid="prompt-mode-grill"
                      >
                        Guided Setup (Recommended)
                      </button>
                      <button
                        type="button"
                        role="tab"
                        aria-selected={promptMode === 'big'}
                        className={`site-seg-btn ${promptMode === 'big' ? 'is-active' : ''}`}
                        onClick={() => setPromptMode('big')}
                        data-testid="prompt-mode-big"
                      >
                        All-at-Once
                      </button>
                      <button
                        type="button"
                        role="tab"
                        aria-selected={promptMode === 'modular'}
                        className={`site-seg-btn ${promptMode === 'modular' ? 'is-active' : ''}`}
                        onClick={() => setPromptMode('modular')}
                        data-testid="prompt-mode-modular"
                      >
                        Step-by-Step ({modularPrompts.length})
                      </button>
                    </div>

                    <div className="site-agent-pills" role="group" aria-label="Target coding agent">
                      {AGENT_TARGETS.map((target) => (
                        <button
                          key={target.id}
                          type="button"
                          className={`site-chip-btn ${agent === target.id ? 'is-active' : ''}`}
                          onClick={() => setAgent(target.id)}
                          data-testid={`agent-chip-${target.id}`}
                        >
                          {target.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  {promptMode === 'grill' ? (
                    <div data-testid="grill-prompt-panel">
                      <CopyBlock
                        variant="block"
                        label={`Guided Setup Prompt for ${agentMeta.label} (${normalizedIds.length} modules)`}
                        text={selfGrillPrompt}
                        copyButtonLabel="Copy Guided Setup Prompt"
                        nextStepMessage={`Copied — ${agentMeta.pasteHint}. Your agent inspects read-only first, then asks 3-5 focused questions.`}
                        testId="copy-grill-prompt"
                      />
                    </div>
                  ) : promptMode === 'big' ? (
                    <div data-testid="big-prompt-panel">
                      <CopyBlock
                        variant="block"
                        label={`All-at-Once Prompt for ${agentMeta.label} (${normalizedIds.length} modules)`}
                        text={bigPrompt}
                        copyButtonLabel="Copy All-at-Once Prompt"
                        nextStepMessage={`Copied — ${agentMeta.pasteHint}.`}
                        testId="copy-big-prompt"
                      />
                    </div>
                  ) : (
                    <div className="lb-modular-scroll" data-testid="modular-prompts-panel">
                      {modularPrompts.map((step) => (
                        <div
                          key={step.id}
                          className="site-modular-card"
                          data-testid={`modular-${step.id}`}
                        >
                          <div className="site-modular-card-head">
                            <span className="site-step-pill">Step {step.stepNumber}</span>
                            <span className="site-badge">{step.badge}</span>
                            <h4>{step.title}</h4>
                          </div>
                          <CopyBlock
                            variant="block"
                            text={step.prompt}
                            copyButtonLabel={`Copy Step ${step.stepNumber}`}
                            nextStepMessage={step.copyHint}
                            testId={`copy-modular-${step.stepNumber}`}
                          />
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              ) : null}

              {outputTab === 'manifest' ? (
                <div className="lb-dock-body" data-testid="output-manifest">
                  <div className="lb-inline-inputs">
                    <label className="site-field site-field-wide">
                      <span>Your Workspace Folder (drop-in path)</span>
                      <input
                        type="text"
                        value={workspaceRoot}
                        onChange={(e) => setWorkspaceRoot(e.target.value)}
                        placeholder="~/code or /path/to/your/repos"
                        data-testid="builder-workspace-input"
                      />
                    </label>

                    <label className="site-field site-field-narrow">
                      <span>Local Port</span>
                      <input
                        type="number"
                        min={1024}
                        max={65535}
                        value={portInput}
                        onChange={(e) => setPortInput(e.target.value)}
                        data-testid="builder-port-input"
                      />
                    </label>

                    <button
                      type="button"
                      className="site-btn site-btn-ghost site-btn-sm lb-sandbox-btn"
                      onClick={() => setWorkspaceRoot('./sandbox/repos')}
                      title="Use the bundled 16-repo Acme Software Factory sandbox instead of your own repos"
                    >
                      Use sandbox
                    </button>
                  </div>

                  <CopyBlock
                    variant="block"
                    label="holotopo.manifest.json (save as git-ignored holotopo.local.json)"
                    text={manifestJson}
                    copyButtonLabel="Copy JSON"
                    nextStepMessage="Copied — save as holotopo.local.json and run python3 holotopo.py --manifest ./holotopo.local.json."
                    testId="copy-manifest-json"
                    secondaryAction={{
                      label: 'Download .json',
                      onClick: handleDownloadManifest,
                      testId: 'download-manifest-json',
                    }}
                  />
                </div>
              ) : null}

              {outputTab === 'cli' ? (
                <div className="lb-dock-body" data-testid="output-cli">
                  <p className="site-muted-small" style={{ margin: 0 }}>
                    Runs headless via Python 3 stdlib with exact parity to your current Loadout
                    Bay selection:
                  </p>
                  <CopyBlock
                    variant="cmd"
                    label="Headless CLI Configurator"
                    text={cliCommand}
                    copyButtonLabel="Copy CLI"
                    nextStepMessage="Copied — paste into your terminal inside the holotopo checkout to generate ./holotopo-pack."
                    testId="copy-cli-command"
                  />
                </div>
              ) : null}

              {outputTab === 'requirements' ? (
                <div className="lb-dock-body" data-testid="output-requirements">
                  <div className="site-req-grid">
                    <div>
                      <h4>Runtime Prerequisites</h4>
                      <ul className="site-plain-list">
                        {requirements.runtimePrereqs.map((req) => (
                          <li key={req}>{req}</li>
                        ))}
                      </ul>
                    </div>
                    <div>
                      <h4>Ports &amp; Endpoints</h4>
                      <ul className="site-plain-list">
                        {requirements.ports.map((port) => (
                          <li key={port}>
                            <code>{port}</code>
                          </li>
                        ))}
                      </ul>
                    </div>
                  </div>

                  <div className="site-req-sub">
                    <h4>Ordered Verification Steps ({requirements.rolloutSteps.length})</h4>
                    <ol className="site-rollout-list">
                      {requirements.rolloutSteps.map((step) => (
                        <li key={step.moduleId}>
                          <strong>{step.title}</strong>
                          <span>{step.verificationCheck}</span>
                        </li>
                      ))}
                    </ol>
                  </div>

                  <details className="site-details">
                    <summary>Files involved ({requirements.files.length})</summary>
                    <ul className="site-files-list">
                      {requirements.files.map((file) => (
                        <li key={file}>
                          <code>{file}</code>
                        </li>
                      ))}
                    </ul>
                  </details>
                </div>
              ) : null}
            </div>
          </aside>
        </div>

        {/* COMPACT SAFE-BY-DEFAULT & 10-SECOND ROLLBACK CARD */}
        <div className="site-container">
          <div className="lb-safety-card" data-testid="builder-safety-card">
            <div className="lb-safety-main">
              <strong>Safe by default &amp; 10-second rollback:</strong>{' '}
              <span>
                Read-only on your external repositories by default, zero <code>pip</code> or Node.js
                required locally (Python 3.10+ stdlib + prebuilt bundle).
              </span>
            </div>
            <div className="lb-safety-actions">
              <details className="lb-rollback-details">
                <summary>Rollback commands</summary>
                <pre className="lb-rollback-pre">{`rm -f holotopo.local.json
rm -rf sandbox/state sandbox/quarantine
unset OTEL_EXPORTER_OTLP_TRACES_ENDPOINT`}</pre>
              </details>
              <a href="#/guide" className="site-inline-link lb-safety-guide-link">
                Setup Checklist &amp; OBS →
              </a>
            </div>
          </div>
        </div>
      </section>
    </main>
  );
}
