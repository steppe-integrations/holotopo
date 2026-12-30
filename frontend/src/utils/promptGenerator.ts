import {
  AgentTarget,
  MODULES_CATALOG,
  ModuleSpec,
  REQUIRED_MODULE_IDS,
  getAgentMeta,
} from '../data/modulesCatalog';

export interface BuilderOptions {
  workspaceRoot: string;
  port: number;
  agent: AgentTarget;
}

export interface RolloutStep {
  stepNumber: number;
  moduleId: string;
  title: string;
  badge: string;
  verificationCheck: string;
}

export interface RequirementsPlan {
  selectedModules: ModuleSpec[];
  disabledModules: ModuleSpec[];
  runtimePrereqs: string[];
  ports: string[];
  files: string[];
  rolloutSteps: RolloutStep[];
}

export interface ModularPromptStep {
  id: string;
  stepNumber: number;
  title: string;
  subtitle: string;
  badge: string;
  prompt: string;
  copyHint: string;
}

export const DEFAULT_BUILDER_OPTIONS: BuilderOptions = {
  workspaceRoot: './sandbox/repos',
  port: 8896,
  agent: 'claude-code',
};

export function normalizeSelectedModules(selectedIds: string[]): string[] {
  const chosen = new Set<string>([...REQUIRED_MODULE_IDS, ...selectedIds]);
  return MODULES_CATALOG.modules
    .filter((mod) => chosen.has(mod.id))
    .sort((a, b) => a.order - b.order)
    .map((mod) => mod.id);
}

export function getSelectedModuleSpecs(selectedIds: string[]): ModuleSpec[] {
  const normalized = new Set(normalizeSelectedModules(selectedIds));
  return MODULES_CATALOG.modules
    .filter((mod) => normalized.has(mod.id))
    .sort((a, b) => a.order - b.order);
}

export function getDisabledModuleSpecs(selectedIds: string[]): ModuleSpec[] {
  const normalized = new Set(normalizeSelectedModules(selectedIds));
  return MODULES_CATALOG.modules
    .filter((mod) => !normalized.has(mod.id))
    .sort((a, b) => a.order - b.order);
}

export function findMatchingPresetId(selectedIds: string[]): string | null {
  const normalized = normalizeSelectedModules(selectedIds);
  for (const preset of MODULES_CATALOG.presets) {
    const presetNorm = normalizeSelectedModules(preset.modules);
    if (
      presetNorm.length === normalized.length &&
      presetNorm.every((id, idx) => id === normalized[idx])
    ) {
      return preset.id;
    }
  }
  return null;
}

function dedupe(items: string[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const item of items) {
    const trimmed = item.trim();
    if (!trimmed || seen.has(trimmed)) continue;
    seen.add(trimmed);
    out.push(trimmed);
  }
  return out;
}

function sanitizePort(port: number): number {
  if (!Number.isFinite(port) || port < 1024 || port > 65535) return 8896;
  return Math.round(port);
}

function sanitizeWorkspace(workspace: string): string {
  const trimmed = workspace.trim();
  return trimmed || './sandbox/repos';
}

export function buildRequirementsPlan(
  selectedIds: string[],
  options: BuilderOptions = DEFAULT_BUILDER_OPTIONS
): RequirementsPlan {
  const selectedModules = getSelectedModuleSpecs(selectedIds);
  const disabledModules = getDisabledModuleSpecs(selectedIds);
  const port = sanitizePort(options.port);

  const runtimePrereqs = dedupe(selectedModules.flatMap((mod) => mod.runtimePrereqs));
  const ports = dedupe(
    selectedModules.flatMap((mod) =>
      mod.ports.map((entry) => entry.replace(/8896/g, String(port)))
    )
  );
  const files = dedupe(selectedModules.flatMap((mod) => mod.files));

  const rolloutSteps: RolloutStep[] = selectedModules.map((mod, idx) => ({
    stepNumber: idx + 1,
    moduleId: mod.id,
    title: mod.title,
    badge: mod.badge,
    verificationCheck: mod.verificationCheck.replace(/8896/g, String(port)),
  }));

  return {
    selectedModules,
    disabledModules,
    runtimePrereqs,
    ports,
    files,
    rolloutSteps,
  };
}

export function buildManifestObject(
  selectedIds: string[],
  options: BuilderOptions = DEFAULT_BUILDER_OPTIONS
): Record<string, unknown> {
  const normalized = new Set(normalizeSelectedModules(selectedIds));
  const port = sanitizePort(options.port);
  const workspaceRoot = sanitizeWorkspace(options.workspaceRoot);

  const modulesMap: Record<string, boolean> = {};
  for (const mod of MODULES_CATALOG.modules) {
    modulesMap[mod.id] = normalized.has(mod.id);
  }

  const manifest: Record<string, unknown> = {
    schemaVersion: '3.0.0',
    projectTitle: 'HoloTopo · Holographic Topography',
    workspaceRoot,
    stateDir: './sandbox/state',
    quarantineDir: './sandbox/quarantine',
    modules: modulesMap,
    api: {
      host: '127.0.0.1',
      defaultPort: port,
      hudPort: 4176,
    },
    otel: {
      enabled: normalized.has('trace-theatre-otel'),
      otlpHttpPath: '/v1/traces',
      maxStoredSpans: 2000,
      emitInternalScanSpans: normalized.has('trace-theatre-otel'),
    },
    progressFeed: {
      enabled: false,
      url: normalized.has('crew-progress-flow')
        ? 'http://127.0.0.1:9000/api/progress.json'
        : null,
      pollSeconds: 30,
      timeoutSeconds: 3.0,
      threadRepoMap: {},
    },
    topography: {
      maxPeaks: 36,
      westTerritoryLabel: 'PRODUCTION & PRODUCT',
      eastTerritoryLabel: 'R&D LAB & CREATIVE',
      similarityThreshold: 0.14,
      copyForkThreshold: 0.72,
    },
  };

  return manifest;
}

export function buildManifestJsonString(
  selectedIds: string[],
  options: BuilderOptions = DEFAULT_BUILDER_OPTIONS
): string {
  return JSON.stringify(buildManifestObject(selectedIds, options), null, 2);
}

export function buildBigPrompt(
  selectedIds: string[],
  options: BuilderOptions = DEFAULT_BUILDER_OPTIONS
): string {
  const plan = buildRequirementsPlan(selectedIds, options);
  const agentMeta = getAgentMeta(options.agent);
  const port = sanitizePort(options.port);
  const workspaceRoot = sanitizeWorkspace(options.workspaceRoot);

  const enabledBullets = plan.selectedModules
    .map((mod) => `- [x] ${mod.title} (\`${mod.id}\`): ${mod.tagline}`)
    .join('\n');

  const disabledBullets =
    plan.disabledModules.length > 0
      ? plan.disabledModules
          .map((mod) => `- [ ] ${mod.title} (\`${mod.id}\`) — keep disabled (\`false\`)`)
          .join('\n')
      : '- (All 7 modules enabled)';

  const verificationSteps = plan.rolloutSteps
    .map((step) => `${step.stepNumber}. [${step.moduleId}] ${step.verificationCheck}`)
    .join('\n');

  return [
    `# HoloTopo À La Carte Rollout Prompt (${agentMeta.label})`,
    '',
    'Set up and verify HoloTopo locally using ONLY the selected modules below. Do not modify tracked `holotopo.manifest.json` — write all local settings to the git-ignored `holotopo.local.json`.',
    '',
    '## Safety & Runtime Constraints',
    '- Zero-pip Python 3.10+ runtime (stdlib only; prebuilt `frontend/dist/` is included so Node.js is optional).',
    '- Keep default posture in Observe / Tier-A Read-Only mode for external workspaces (`GIT_OPTIONAL_LOCKS=0` on all git probes).',
    `- Target workspace root: \`${workspaceRoot}\``,
    `- Local API + UI port: \`http://127.0.0.1:${port}/\``,
    `- Agent workflow note (${agentMeta.label}): ${agentMeta.workflowStyle}`,
    '',
    '## Selected Modules (Enable)',
    enabledBullets,
    '',
    '## Excluded Modules (Keep Disabled)',
    disabledBullets,
    '',
    '## Execution Plan',
    '1. Clone `https://github.com/steppe-integrations/holotopo.git` (if not already in the repo) and confirm Python 3.10+ and `git` are on PATH.',
    `2. Generate \`holotopo.local.json\` with \`workspaceRoot: "${workspaceRoot}"\`, \`api.defaultPort: ${port}\`, and exact \`modules\` flags matching the selection above (you can run \`${buildCliCommand(selectedIds, options)}\` or write \`holotopo.local.json\` directly).`,
    `3. Launch HoloTopo: \`python3 holotopo.py --manifest ./holotopo.local.json --port ${port}\`.`,
    `4. Confirm \`GET http://127.0.0.1:${port}/api/health\` returns \`200 OK\` and \`modules\` reflects the selected flags.`,
    '5. Run `python3 -m unittest discover -s backend/tests -p "test_*.py" -v` and confirm 0 failures.',
    '',
    '## Module Verification Checklist',
    verificationSteps,
    '',
    '## Report Back',
    'Provide a concise summary listing: (a) local URL + verified `modules` flags, (b) `git status` confirming zero tracked-file drift, and (c) pass/fail status for each verification step above.',
  ].join('\n');
}

export function buildModularPrompts(
  selectedIds: string[],
  options: BuilderOptions = DEFAULT_BUILDER_OPTIONS
): ModularPromptStep[] {
  const plan = buildRequirementsPlan(selectedIds, options);
  const agentMeta = getAgentMeta(options.agent);
  const port = sanitizePort(options.port);
  const workspaceRoot = sanitizeWorkspace(options.workspaceRoot);
  const steps: ModularPromptStep[] = [];
  let stepNum = 1;

  for (const mod of plan.selectedModules) {
    const promptBody = mod.stepPrompt
      .replace(/8896/g, String(port))
      .replace(/<my-workspace>/g, workspaceRoot);
    steps.push({
      id: `step-${mod.id}`,
      stepNumber: stepNum++,
      title:
        mod.id === 'core-topography'
          ? `Base Setup · ${mod.shortName}`
          : `Module · ${mod.title}`,
      subtitle: mod.tagline,
      badge: mod.badge,
      prompt: [
        `[${agentMeta.label} · Step ${stepNum - 1} — ${mod.title}]`,
        promptBody,
        '',
        `Verification gate: ${mod.verificationCheck.replace(/8896/g, String(port))}`,
      ].join('\n'),
      copyHint: `Copied Step ${stepNum - 1} — ${agentMeta.pasteHint}.`,
    });
  }

  // Finalize: Connect your repos
  steps.push({
    id: 'step-connect-repos',
    stepNumber: stepNum++,
    title: 'Connect Your Local Repos (Git-Ignored Config)',
    subtitle: 'Bind your real workspace path in Tier-A Read-Only Observe mode without dirtying git.',
    badge: 'WORKSPACE',
    prompt: [
      `[${agentMeta.label} · Step ${stepNum - 1} — Connect Local Workspace]`,
      `Update only the git-ignored \`holotopo.local.json\` (never edit tracked \`holotopo.manifest.json\`):`,
      `- Set \`workspaceRoot\` to \`${workspaceRoot}\` (Tier-A Read-Only Observe mode; external repos reject direct mutations with HTTP 403).`,
      `- Set \`api.defaultPort\` to \`${port}\` and keep only my selected \`modules\` flags enabled.`,
      `- Restart \`python3 holotopo.py --manifest ./holotopo.local.json --port ${port}\`.`,
      `Verify \`GET http://127.0.0.1:${port}/api/state\` lists my repositories, WebGL2 renders cleanly, and \`git status\` remains clean.`,
    ].join('\n'),
    copyHint: `Copied Step ${stepNum - 1} — replace workspaceRoot if needed and ${agentMeta.pasteHint}.`,
  });

  // Finalize: Verify & Host
  const enabledNames = plan.selectedModules.map((m) => m.id).join(', ');
  steps.push({
    id: 'step-verify-host',
    stepNumber: stepNum++,
    title: 'Verify Suite & Choose Hosting Mode',
    subtitle: 'Confirm backend + CLI tests pass and optionally configure LAN or GitHub Pages hosting.',
    badge: 'VERIFY',
    prompt: [
      `[${agentMeta.label} · Step ${stepNum - 1} — Verify & Host]`,
      `Run HoloTopo verification for enabled modules (${enabledNames}):`,
      '1. Run `python3 -m unittest discover -s backend/tests -p "test_*.py" -v` and `python3 -m unittest discover -s cli -p "test_*.py" -v`.',
      `2. Confirm \`GET http://127.0.0.1:${port}/api/health\` returns HTTP 200 with zero errors.`,
      '3. Run `python3 scripts/audit_zero_leak.py` before sharing screenshots or publishing a static build.',
      '4. Consult `docs/SELF-HOSTING.md` if I ask to expose a read-only LAN view or deploy a static showcase to GitHub Pages.',
      'Report exact unfiltered pass/total counts and confirm `git status` is clean.',
    ].join('\n'),
    copyHint: `Copied final verification step — ${agentMeta.pasteHint}.`,
  });

  return steps;
}

export function buildCliCommand(
  selectedIds: string[],
  options: BuilderOptions = DEFAULT_BUILDER_OPTIONS
): string {
  const normalized = normalizeSelectedModules(selectedIds);
  const port = sanitizePort(options.port);
  const workspaceRoot = sanitizeWorkspace(options.workspaceRoot);

  const parts = [
    'python3 holotopo.py builder',
    `--modules ${normalized.join(',')}`,
    `--agent ${options.agent}`,
    '--format all',
    '--out ./holotopo-pack',
  ];

  if (workspaceRoot !== './sandbox/repos') {
    const quoted = /\s/.test(workspaceRoot) ? `"${workspaceRoot}"` : workspaceRoot;
    parts.push(`--workspace ${quoted}`);
  }
  if (port !== 8896) {
    parts.push(`--port ${port}`);
  }

  return parts.join(' ');
}

export function buildSelfGrillPrompt(
  selectedIds: string[],
  options: BuilderOptions = DEFAULT_BUILDER_OPTIONS
): string {
  const normalized = normalizeSelectedModules(selectedIds);
  const selectedModules = getSelectedModuleSpecs(normalized);
  const agent = getAgentMeta(options.agent);
  const workspaceRoot = sanitizeWorkspace(options.workspaceRoot);
  const port = sanitizePort(options.port);
  const hasOtel = normalized.includes('trace-theatre-otel');

  const lines: string[] = [
    `Read https://steppe-integrations.github.io/holotopo/agent-grill.md and run Mode A (Recon + Auto-Tap) for ${agent.label}.`,
    '',
    '1. SILENT LOCAL RECON FIRST (GIT_OPTIONAL_LOCKS=0, zero writes):',
    `   - Check Python 3.10+, Git, port ${port}, and inspect \`${workspaceRoot}\` (repo count, existing OpenTelemetry SDKs, governance markers).`,
    '   - Never ask me anything you could inspect yourself.',
    '',
    `2. FOCUSED SELF-GRILL (3-5 questions max, pre-scoped to my ${selectedModules.length} selected modules):`,
    ...selectedModules.map((m) => `   - ${m.id} (${m.shortName})`),
    hasOtel
      ? '   - Reference https://steppe-integrations.github.io/holotopo/otel.md for OTLP/HTTP JSON (`POST /v1/traces`) wiring.'
      : '   - Start Git-only (OTLP can be added later via https://steppe-integrations.github.io/holotopo/otel.md).',
    '   - Reference https://steppe-integrations.github.io/holotopo/ontology.md for practice-to-ontology markers.',
    '',
    '3. SCOPED READ-ONLY SELF-TAP & RECEIPT:',
    `   - Clone steppe-integrations/holotopo, write only git-ignored \`holotopo.local.json\` via:`,
    `     \`python3 holotopo.py builder --modules ${normalized.join(',')} --workspace ${workspaceRoot} --port ${port} --format manifest --out ./holotopo.local.json\``,
    `   - Launch \`python3 holotopo.py --manifest ./holotopo.local.json\`, verify \`GET http://127.0.0.1:${port}/api/health\`, confirm Tier-A Read-Only (0 writes to my repos), and return a 1-screen Form/Setup/Substance table.`,
  ];

  return lines.join('\n');
}
