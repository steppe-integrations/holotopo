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
  findMatchingPresetId,
  normalizeSelectedModules,
} from '../utils/promptGenerator';
import { CopyBlock } from '../components/site/CopyBlock';
import { MediaPreview } from '../components/site/MediaPreview';
import { trackClarityEvent } from '../utils/analytics';

type PromptMode = 'big' | 'modular';

export function BuilderPage() {
  const [selectedIds, setSelectedIds] = useState<string[]>(() =>
    MODULES_CATALOG.modules.filter((m) => m.defaultEnabled).map((m) => m.id)
  );
  const [agent, setAgent] = useState<AgentTarget>('claude-code');
  const [promptMode, setPromptMode] = useState<PromptMode>('big');
  const [workspaceRoot, setWorkspaceRoot] = useState('./sandbox/repos');
  const [portInput, setPortInput] = useState('8896');

  const parsedPort = useMemo(() => {
    const num = Number(portInput);
    return Number.isFinite(num) && num >= 1024 && num <= 65535 ? Math.round(num) : 8896;
  }, [portInput]);

  const builderOptions = useMemo(
    () => ({
      workspaceRoot: workspaceRoot.trim() || './sandbox/repos',
      port: parsedPort,
      agent,
    }),
    [workspaceRoot, parsedPort, agent]
  );

  const normalizedIds = useMemo(() => normalizeSelectedModules(selectedIds), [selectedIds]);
  const selectedSet = useMemo(() => new Set(normalizedIds), [normalizedIds]);
  const activePresetId = useMemo(() => findMatchingPresetId(normalizedIds), [normalizedIds]);

  const requirements = useMemo(
    () => buildRequirementsPlan(normalizedIds, builderOptions),
    [normalizedIds, builderOptions]
  );
  const manifestJson = useMemo(
    () => buildManifestJsonString(normalizedIds, builderOptions),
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

  const applyPreset = (presetModules: string[]) => {
    setSelectedIds(normalizeSelectedModules(presetModules));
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
    <main className="site-main">
      <section className="site-page-header">
        <div className="site-container">
          <span className="site-eyebrow">À La Carte Feature Configurator</span>
          <h1>Build Your HoloTopo Stack</h1>
          <p className="site-lead">
            Pick only the capabilities you want — from a minimal read-only 3D monitor to full
            OTLP Trace Theatre, 3 AM quarantine safety, and Crew Flow. Every selection updates
            your rollout requirements, <code>holotopo.manifest.json</code>, tailored agent
            prompts, and matching CLI command in real time.
          </p>

          {/* PRESETS */}
          <div className="site-preset-bar" role="group" aria-label="Quick presets">
            <span className="site-preset-label">Presets:</span>
            {MODULES_CATALOG.presets.map((preset) => {
              const isActive = activePresetId === preset.id;
              return (
                <button
                  key={preset.id}
                  type="button"
                  className={`site-preset-btn ${isActive ? 'is-active' : ''}`}
                  onClick={() => applyPreset(preset.modules)}
                  data-testid={`preset-${preset.id}`}
                  aria-pressed={isActive}
                  title={preset.description}
                >
                  {preset.label}
                </button>
              );
            })}
          </div>

          {/* LIGHTWEIGHT TARGET CONFIG */}
          <div className="site-config-strip">
            <label className="site-field">
              <span>Target Agent</span>
              <select
                value={agent}
                onChange={(e) => setAgent(e.target.value as AgentTarget)}
                data-testid="builder-agent-select"
              >
                {AGENT_TARGETS.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.label}
                  </option>
                ))}
              </select>
            </label>

            <label className="site-field site-field-wide">
              <span>Workspace Folder (for generated manifest &amp; prompts)</span>
              <input
                type="text"
                value={workspaceRoot}
                onChange={(e) => setWorkspaceRoot(e.target.value)}
                placeholder="./sandbox/repos or /path/to/your/repos"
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
          </div>
        </div>
      </section>

      <section className="site-section">
        <div className="site-container site-builder-layout">
          {/* LEFT: 7 MODULAR FEATURE CARDS */}
          <div className="site-modules-column">
            <div className="site-column-heading">
              <h2>1. Select Modules ({normalizedIds.length} of {MODULES_CATALOG.modules.length})</h2>
              <p className="site-muted-small">
                Hover or click any card preview to watch the live WebGL2 micro-loop.
              </p>
            </div>

            <div className="site-modules-list">
              {MODULES_CATALOG.modules.map((mod) => {
                const checked = selectedSet.has(mod.id);
                return (
                  <article
                    key={mod.id}
                    className={`site-module-card ${checked ? 'is-selected' : ''}`}
                    data-testid={`module-card-${mod.id}`}
                  >
                    <div className="site-module-top">
                      <label className="site-module-check-label">
                        <input
                          type="checkbox"
                          checked={checked}
                          disabled={mod.required}
                          onChange={() => toggleModule(mod.id, mod.required)}
                          data-testid={`module-checkbox-${mod.id}`}
                        />
                        <span className="site-module-title-wrap">
                          <span className="site-module-badges">
                            <span className="site-badge">{mod.badge}</span>
                            <span className="site-hotkey-pill">{mod.hotkey}</span>
                            {mod.required ? (
                              <span className="site-badge site-badge-required">REQUIRED BASE</span>
                            ) : null}
                          </span>
                          <h3>{mod.title}</h3>
                        </span>
                      </label>
                    </div>

                    <p className="site-module-tagline">{mod.tagline}</p>

                    <div className="site-module-body-grid">
                      <MediaPreview
                        videoSrc={mod.media.video}
                        posterSrc={mod.media.poster}
                        alt={`${mod.title} preview`}
                        durationLabel={mod.media.durationLabel}
                        className="site-module-preview"
                      />

                      <ul className="site-module-bullets">
                        {mod.whatItAdds.map((bullet) => (
                          <li key={bullet}>{bullet}</li>
                        ))}
                      </ul>
                    </div>
                  </article>
                );
              })}
            </div>
          </div>

          {/* RIGHT: LIVE-UPDATING OUTPUTS PANEL */}
          <aside className="site-outputs-column" aria-label="Generated configuration outputs">
            <div className="site-column-heading">
              <h2>2. Live Generated Outputs</h2>
              <p className="site-muted-small" data-testid="builder-selection-summary">
                {normalizedIds.length} of {MODULES_CATALOG.modules.length} modules active:{' '}
                {requirements.selectedModules.map((m) => m.shortName).join(' · ')}
              </p>
              <div className="site-jump-links">
                <button
                  type="button"
                  onClick={() =>
                    document.getElementById('out-requirements')?.scrollIntoView({ behavior: 'smooth' })
                  }
                >
                  Requirements
                </button>
                <button
                  type="button"
                  onClick={() =>
                    document.getElementById('out-manifest')?.scrollIntoView({ behavior: 'smooth' })
                  }
                >
                  Manifest JSON
                </button>
                <button
                  type="button"
                  onClick={() =>
                    document.getElementById('out-prompts')?.scrollIntoView({ behavior: 'smooth' })
                  }
                >
                  Agent Prompts
                </button>
                <button
                  type="button"
                  onClick={() =>
                    document.getElementById('out-cli')?.scrollIntoView({ behavior: 'smooth' })
                  }
                >
                  CLI Command
                </button>
              </div>
            </div>

            {/* A. REQUIREMENTS & INCREMENTAL ROLLOUT PLAN */}
            <section className="site-output-panel" id="out-requirements" data-testid="output-requirements">
              <div className="site-output-head">
                <span className="site-output-letter">A</span>
                <div>
                  <h3>Requirements &amp; Incremental Rollout Plan</h3>
                  <p>Exact runtime prerequisites, ports, files, and verification order.</p>
                </div>
              </div>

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
                <h4>Ordered Rollout &amp; Verification Steps</h4>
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
            </section>

            {/* B. GENERATED HOLOTOPO.MANIFEST.JSON */}
            <section className="site-output-panel" id="out-manifest" data-testid="output-manifest">
              <div className="site-output-head">
                <span className="site-output-letter">B</span>
                <div>
                  <h3>Generated holotopo.manifest.json</h3>
                  <p>Save as git-ignored <code>holotopo.local.json</code> (or drop into a fresh repo).</p>
                </div>
              </div>

              <CopyBlock
                variant="block"
                label="holotopo.manifest.json"
                text={manifestJson}
                copyButtonLabel="Copy JSON"
                nextStepMessage="Copied — save as holotopo.local.json and run python3 holotopo.py --manifest ./holotopo.local.json."
                testId="copy-manifest-json"
                secondaryAction={{
                  label: 'Download holotopo.manifest.json',
                  onClick: handleDownloadManifest,
                  testId: 'download-manifest-json',
                }}
              />
            </section>

            {/* C. AGENT PROMPTS (BIG VS STEP-BY-STEP TOGGLE) */}
            <section className="site-output-panel" id="out-prompts" data-testid="output-prompts">
              <div className="site-output-head">
                <span className="site-output-letter">C</span>
                <div>
                  <h3>Agent Rollout Prompts ({agentMeta.label})</h3>
                  <p>Switch between one full-send prompt or incremental per-module steps.</p>
                </div>
              </div>

              <div className="site-prompt-toolbar">
                <div className="site-segmented" role="tablist" aria-label="Prompt granularity">
                  <button
                    type="button"
                    role="tab"
                    aria-selected={promptMode === 'big'}
                    className={`site-seg-btn ${promptMode === 'big' ? 'is-active' : ''}`}
                    onClick={() => setPromptMode('big')}
                    data-testid="prompt-mode-big"
                  >
                    One Big Full-Send Prompt
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={promptMode === 'modular'}
                    className={`site-seg-btn ${promptMode === 'modular' ? 'is-active' : ''}`}
                    onClick={() => setPromptMode('modular')}
                    data-testid="prompt-mode-modular"
                  >
                    Step-by-Step Modular ({modularPrompts.length})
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

              {promptMode === 'big' ? (
                <div data-testid="big-prompt-panel">
                  <CopyBlock
                    variant="block"
                    label={`Full-Send Prompt for ${agentMeta.label} (${normalizedIds.length} modules)`}
                    text={bigPrompt}
                    copyButtonLabel="Copy Full Prompt"
                    nextStepMessage={`Copied — ${agentMeta.pasteHint}.`}
                    testId="copy-big-prompt"
                  />
                </div>
              ) : (
                <div className="site-modular-prompts" data-testid="modular-prompts-panel">
                  {modularPrompts.map((step) => (
                    <div key={step.id} className="site-modular-card" data-testid={`modular-${step.id}`}>
                      <div className="site-modular-card-head">
                        <span className="site-step-pill">Step {step.stepNumber}</span>
                        <span className="site-badge">{step.badge}</span>
                        <h4>{step.title}</h4>
                      </div>
                      <p className="site-muted-small">{step.subtitle}</p>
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
            </section>

            {/* D. MATCHING CLI COMMAND */}
            <section className="site-output-panel" id="out-cli" data-testid="output-cli">
              <div className="site-output-head">
                <span className="site-output-letter">D</span>
                <div>
                  <h3>Matching Headless CLI Command</h3>
                  <p>Generates the exact same manifest, requirements, and prompt pack locally.</p>
                </div>
              </div>

              <CopyBlock
                variant="cmd"
                text={cliCommand}
                copyButtonLabel="Copy CLI"
                nextStepMessage="Copied — paste into your terminal inside the holotopo repo to write ./holotopo-pack."
                testId="copy-cli-command"
              />
            </section>
          </aside>
        </div>
      </section>
    </main>
  );
}
