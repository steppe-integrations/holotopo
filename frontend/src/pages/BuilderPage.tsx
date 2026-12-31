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
    painKilled: 'Topography, links, traces, 3 AM lock & crew pylons',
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
    painKilled: 'Topography, links, Trace Theatre & 16:9 ?obs=1',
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
    painKilled: 'Core 3D relief map + strict 3 AM write lock',
    modules: ['core-topography', 'safety-quarantine'],
    defaultPromptMode: 'grill',
    defaultTab: 'manifest',
  },
  {
    presetId: 'full-stack',
    title: 'Everything Included',
    painKilled: 'All 7 modules enabled',
    modules: MODULES_CATALOG.modules.map((m) => m.id),
    defaultPromptMode: 'grill',
    defaultTab: 'prompt',
  },
];

async function copyTextSafe(text: string): Promise<boolean> {
  if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // Fallback below
    }
  }
  try {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(ta);
    return ok;
  } catch {
    return false;
  }
}

export function BuilderPage() {
  const [selectedIds, setSelectedIds] = useState<string[]>(() =>
    normalizeSelectedModules(PERSONA_MISSIONS[0].modules)
  );
  const [focusedModuleId, setFocusedModuleId] = useState<string>('core-topography');
  const [agent, setAgent] = useState<AgentTarget>('claude-code');
  const [promptMode, setPromptMode] = useState<PromptMode>('grill');
  const [outputTab, setOutputTab] = useState<OutputTab>('prompt');
  const [drawerOpen, setDrawerOpen] = useState<boolean>(false);
  const [workspaceRoot, setWorkspaceRoot] = useState('~/code');
  const [portInput, setPortInput] = useState('8896');
  const [deployFeedback, setDeployFeedback] = useState<string>('');
  const [copiedAction, setCopiedAction] = useState<string | null>(null);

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
    setCopiedAction('download');
    setDeployFeedback('Downloaded holotopo.manifest.json — save locally as holotopo.local.json.');
    window.setTimeout(() => setCopiedAction((c) => (c === 'download' ? null : c)), 3200);
  };

  const handleQuickCopy = async (action: 'prompt' | 'cli', text: string, msg: string) => {
    const ok = await copyTextSafe(text);
    setCopiedAction(action);
    setDeployFeedback(ok ? msg : 'Clipboard unavailable — open Inspect & Customize below to copy.');
    if (ok) trackClarityEvent(`copy:builder-${action}`);
    window.setTimeout(() => setCopiedAction((c) => (c === action ? null : c)), 3200);
  };

  return (
    <main className="site-main lb-page" data-testid="loadout-builder">
      <div className="site-container">
        {/* COMPACT HEADER — ZERO TEXT TRUNCATION */}
        <header className="lb-header">
          <div>
            <div className="fm-spread-eyebrow">
              <span className="fm-spread-num">LOADOUT BAY</span> · À LA CARTE CONFIGURATOR
            </div>
            <h1 className="lb-title" style={{ margin: '2px 0 4px 0' }}>
              Set Up HoloTopo on Your Repos
            </h1>
            <p className="fm-spread-sub">
              Toggle capabilities left, preview each module right, and copy your ready-to-run setup
              in one click.
            </p>
          </div>
          <div
            className="lb-deploy-summary"
            data-testid="builder-selection-summary"
            style={{ maxWidth: 520 }}
          >
            <strong>
              {normalizedIds.length} of {MODULES_CATALOG.modules.length} active:
            </strong>{' '}
            {requirements.selectedModules.map((m) => m.shortName).join(' · ')}
          </div>
        </header>

        {/* 4 MISSION PRESET CHIPS */}
        <div className="lb-preset-row" role="group" aria-label="Mission loadouts by persona">
          {PERSONA_MISSIONS.map((mission) => {
            const isActive = activePresetId === mission.presetId;
            return (
              <button
                key={mission.presetId}
                type="button"
                className={`lb-preset-chip ${isActive ? 'is-active' : ''}`}
                onClick={() => applyPersona(mission)}
                data-testid={`preset-${mission.presetId}`}
                aria-pressed={isActive}
                title={mission.painKilled}
              >
                {mission.title} ({mission.modules.length}/7)
              </button>
            );
          })}
        </div>

        {/* 2-COLUMN VISUAL LOADOUT WORKBENCH */}
        <div className="lb-visual-grid">
          {/* LEFT: ALL 7 READABLE MODULE CARDS (ZERO TRUNCATION) */}
          <div className="lb-rack" role="list" aria-label="HoloTopo modules" data-testid="builder-modules-col">
            {MODULES_CATALOG.modules.map((mod) => {
              const checked = selectedSet.has(mod.id);
              const isFocused = focusedModule.id === mod.id;
              return (
                <div
                  key={mod.id}
                  role="listitem"
                  className={`lb-module-card ${checked ? 'is-selected' : ''} ${
                    isFocused ? 'is-focused' : ''
                  }`}
                  data-testid={`module-card-${mod.id}`}
                  onMouseEnter={() => setFocusedModuleId(mod.id)}
                  onClick={() => setFocusedModuleId(mod.id)}
                >
                  <div className="lb-module-top">
                    <label
                      className="lb-module-check"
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
                      <span className="lb-module-title">{mod.shortName}</span>
                    </label>
                    <button
                      type="button"
                      className="site-btn site-btn-ghost site-btn-sm"
                      onClick={(e) => {
                        e.stopPropagation();
                        setFocusedModuleId(mod.id);
                      }}
                      data-testid={`module-preview-btn-${mod.id}`}
                    >
                      {isFocused ? '▶ Viewing' : 'Preview'}
                    </button>
                  </div>

                  <p className="lb-module-tagline" style={{ paddingLeft: 24 }}>
                    {mod.tagline}
                  </p>

                  <div className="lb-module-tags">
                    {mod.required ? (
                      <span className="lb-module-badge is-core">BASE</span>
                    ) : null}
                    <span className="lb-module-badge">{mod.badge}</span>
                    <span className="lb-module-badge">{mod.hotkey}</span>
                  </div>
                </div>
              );
            })}
          </div>

          {/* RIGHT: PROMINENT VISUAL PREVIEW STAGE + 1-CLICK DEPLOY BAR + COLLAPSIBLE DRAWER */}
          <aside className="lb-stage-col" aria-label="Module preview and deploy controls">
            <div className="lb-stage-card" data-testid="builder-preview-stage">
              <div className="lb-stage-head">
                <strong className="lb-module-title">{focusedModule.title}</strong>
                <div className="lb-stage-hotkeys">
                  <span className="lb-module-badge">{focusedModule.badge}</span>
                  <span className="lb-module-badge">{focusedModule.hotkey}</span>
                </div>
              </div>

              <MediaPreview
                key={focusedModule.id}
                videoSrc={focusedModule.media.video}
                posterSrc={focusedModule.media.poster}
                alt={`${focusedModule.title} live WebGL2 preview`}
                autoPlay
                showReplay
                durationLabel={`${focusedModule.hotkey} · ${focusedModule.media.durationLabel}`}
              />

              <div className="lb-stage-meta">
                <p className="lb-module-desc">{focusedModule.tagline}</p>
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

            {/* 1-CLICK DEPLOY ACTION BAR */}
            <div className="lb-deploy-bar" data-testid="builder-deploy-bar">
              <div className="lb-deploy-summary">
                Ready for <strong>{agentMeta.label}</strong> ·{' '}
                <code>{builderOptions.workspaceRoot}</code> · port <code>{parsedPort}</code>
              </div>

              <div className="lb-deploy-actions">
                <button
                  type="button"
                  className="site-btn site-btn-primary"
                  data-testid="deploy-copy-prompt"
                  onClick={() =>
                    void handleQuickCopy(
                      'prompt',
                      selfGrillPrompt,
                      `Copied Guided Agent Prompt for ${agentMeta.label} — ${agentMeta.pasteHint}.`
                    )
                  }
                >
                  {copiedAction === 'prompt' ? 'Copied Prompt!' : 'Copy Guided Agent Prompt'}
                </button>
                <button
                  type="button"
                  className="site-btn site-btn-secondary"
                  data-testid="deploy-copy-cli"
                  onClick={() =>
                    void handleQuickCopy(
                      'cli',
                      cliCommand,
                      'Copied CLI command — paste inside your holotopo checkout.'
                    )
                  }
                >
                  {copiedAction === 'cli' ? 'Copied CLI!' : 'Copy CLI Command'}
                </button>
                <button
                  type="button"
                  className="site-btn site-btn-secondary"
                  data-testid="download-manifest-btn"
                  onClick={handleDownloadManifest}
                >
                  {copiedAction === 'download' ? 'Downloaded!' : 'Download Manifest JSON'}
                </button>
              </div>

              {deployFeedback ? (
                <div className="fm-launch-feedback" role="status" aria-live="polite">
                  {deployFeedback}
                </div>
              ) : null}
            </div>

            {/* SLEEK COLLAPSIBLE INSPECT / CUSTOMIZE PROMPT & CONFIG DRAWER */}
            <div className="lb-drawer" data-testid="builder-output-dock">
              <button
                type="button"
                className="lb-drawer-trigger"
                aria-expanded={drawerOpen}
                data-testid="builder-drawer-toggle"
                onClick={() => setDrawerOpen((open) => !open)}
              >
                <span>Inspect / Customize Prompt &amp; Config</span>
                <span aria-hidden="true">{drawerOpen ? '▴' : '▾'}</span>
              </button>

              {drawerOpen ? (
                <div className="lb-drawer-body">
                  {/* Workspace & Port + Agent Picker */}
                  <div className="lb-config-grid">
                    <label className="site-field">
                      <span>Your Workspace Folder</span>
                      <input
                        type="text"
                        value={workspaceRoot}
                        onChange={(e) => setWorkspaceRoot(e.target.value)}
                        placeholder="~/code or /path/to/your/repos"
                        data-testid="builder-workspace-input"
                      />
                    </label>
                    <label className="site-field">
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
                  </div>

                  <div className="lb-agent-row" role="group" aria-label="Target coding agent">
                    {AGENT_TARGETS.map((target) => (
                      <button
                        key={target.id}
                        type="button"
                        className={`lb-preset-chip ${agent === target.id ? 'is-active' : ''}`}
                        onClick={() => setAgent(target.id)}
                        data-testid={`agent-chip-${target.id}`}
                      >
                        {target.label}
                      </button>
                    ))}
                    <button
                      type="button"
                      className="site-btn site-btn-ghost site-btn-sm"
                      onClick={() => setWorkspaceRoot('./sandbox/repos')}
                      title="Use the bundled 16-repo Acme Software Factory sandbox"
                    >
                      Use sandbox
                    </button>
                  </div>

                  {/* Output Format Tabs */}
                  <div className="lb-output-tabs" role="tablist" aria-label="Output format">
                    <button
                      type="button"
                      role="tab"
                      aria-selected={outputTab === 'prompt'}
                      data-testid="output-tab-prompt"
                      className={`lb-preset-chip ${outputTab === 'prompt' ? 'is-active' : ''}`}
                      onClick={() => setOutputTab('prompt')}
                    >
                      Agent Prompt
                    </button>
                    <button
                      type="button"
                      role="tab"
                      aria-selected={outputTab === 'manifest'}
                      data-testid="output-tab-manifest"
                      className={`lb-preset-chip ${outputTab === 'manifest' ? 'is-active' : ''}`}
                      onClick={() => setOutputTab('manifest')}
                    >
                      Manifest JSON
                    </button>
                    <button
                      type="button"
                      role="tab"
                      aria-selected={outputTab === 'cli'}
                      data-testid="output-tab-cli"
                      className={`lb-preset-chip ${outputTab === 'cli' ? 'is-active' : ''}`}
                      onClick={() => setOutputTab('cli')}
                    >
                      CLI Command
                    </button>
                    <button
                      type="button"
                      role="tab"
                      aria-selected={outputTab === 'requirements'}
                      data-testid="output-tab-requirements"
                      className={`lb-preset-chip ${outputTab === 'requirements' ? 'is-active' : ''}`}
                      onClick={() => setOutputTab('requirements')}
                    >
                      Prereqs ({requirements.files.length})
                    </button>
                  </div>

                  <div className="lb-output-panel" role="tabpanel" data-testid="builder-active-panel">
                    {outputTab === 'prompt' ? (
                      <div data-testid="output-prompts">
                        <div className="lb-mode-row" role="tablist" aria-label="Prompt style" style={{ marginBottom: 10 }}>
                          <button
                            type="button"
                            role="tab"
                            aria-selected={promptMode === 'grill'}
                            className={`lb-preset-chip ${promptMode === 'grill' ? 'is-active' : ''}`}
                            onClick={() => setPromptMode('grill')}
                            data-testid="prompt-mode-grill"
                          >
                            Guided Setup (Recommended)
                          </button>
                          <button
                            type="button"
                            role="tab"
                            aria-selected={promptMode === 'big'}
                            className={`lb-preset-chip ${promptMode === 'big' ? 'is-active' : ''}`}
                            onClick={() => setPromptMode('big')}
                            data-testid="prompt-mode-big"
                          >
                            All-at-Once
                          </button>
                          <button
                            type="button"
                            role="tab"
                            aria-selected={promptMode === 'modular'}
                            className={`lb-preset-chip ${promptMode === 'modular' ? 'is-active' : ''}`}
                            onClick={() => setPromptMode('modular')}
                            data-testid="prompt-mode-modular"
                          >
                            Step-by-Step ({modularPrompts.length})
                          </button>
                        </div>

                        {promptMode === 'grill' ? (
                          <div data-testid="grill-prompt-panel">
                            <CopyBlock
                              variant="block"
                              label={`Guided Setup Prompt for ${agentMeta.label} (${normalizedIds.length} modules)`}
                              text={selfGrillPrompt}
                              copyButtonLabel="Copy Guided Setup Prompt"
                              nextStepMessage={`Copied — ${agentMeta.pasteHint}.`}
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
                      <div data-testid="output-manifest">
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
                      <div data-testid="output-cli">
                        <CopyBlock
                          variant="cmd"
                          label="Headless CLI Configurator (exact parity)"
                          text={cliCommand}
                          copyButtonLabel="Copy CLI"
                          nextStepMessage="Copied — paste inside your holotopo checkout to generate ./holotopo-pack."
                          testId="copy-cli-command"
                        />
                      </div>
                    ) : null}

                    {outputTab === 'requirements' ? (
                      <div data-testid="output-requirements">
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
                </div>
              ) : null}
            </div>
          </aside>
        </div>

        {/* COMPACT SAFE-BY-DEFAULT & 10-SECOND ROLLBACK CARD */}
        <div className="lb-safety-card" data-testid="builder-safety-card">
          <div className="lb-safety-main">
            <strong>Safe by default &amp; 10-second rollback:</strong>{' '}
            <span>
              Read-only on external repos by default, zero <code>pip</code> or Node.js required
              locally (Python 3.10+ stdlib + prebuilt bundle).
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
    </main>
  );
}
