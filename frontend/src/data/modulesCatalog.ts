import rawCatalog from '../../../shared/modules_catalog.json';

export interface ModuleMediaSpec {
  video: string;
  poster: string;
  durationLabel: string;
}

export interface ModuleSpec {
  id: string;
  order: number;
  shortName: string;
  title: string;
  badge: string;
  hotkey: string;
  required: boolean;
  defaultEnabled: boolean;
  tagline: string;
  whatItAdds: string[];
  runtimePrereqs: string[];
  ports: string[];
  files: string[];
  media: ModuleMediaSpec;
  manifestPatch: Record<string, unknown>;
  verificationCheck: string;
  stepPrompt: string;
}

export interface PresetSpec {
  id: string;
  label: string;
  description: string;
  modules: string[];
}

export interface ModulesCatalog {
  schemaVersion: string;
  presets: PresetSpec[];
  modules: ModuleSpec[];
}

export type AgentTarget = 'claude-code' | 'codex' | 'cursor' | 'hermes' | 'antigravity';

export interface AgentTargetMeta {
  id: AgentTarget;
  label: string;
  pasteHint: string;
  workflowStyle: string;
}

export const AGENT_TARGETS: AgentTargetMeta[] = [
  {
    id: 'claude-code',
    label: 'Claude Code',
    pasteHint: 'paste into your Claude Code terminal session inside the holotopo directory',
    workflowStyle: 'Run shell verification commands directly, show unfiltered pass/total test output, and never modify tracked holotopo.manifest.json.',
  },
  {
    id: 'codex',
    label: 'Codex',
    pasteHint: 'paste into OpenAI Codex CLI or Codex desktop task prompt',
    workflowStyle: 'Apply changes cleanly with explicit shell checks, verify zero tracked-file drift via git status, and report concise verification receipts.',
  },
  {
    id: 'cursor',
    label: 'Cursor',
    pasteHint: 'paste into Cursor Agent / Composer chat with the holotopo workspace open',
    workflowStyle: 'Inspect referenced files before editing, keep local overrides isolated in holotopo.local.json, and verify live endpoints in the integrated terminal.',
  },
  {
    id: 'hermes',
    label: 'Hermes',
    pasteHint: 'paste into your Hermes autonomous agent session',
    workflowStyle: 'Execute non-interactive CLI steps deterministically, validate JSON contracts and HTTP status codes, and surface any degraded states explicitly.',
  },
  {
    id: 'antigravity',
    label: 'Antigravity',
    pasteHint: 'paste into an Antigravity agent conversation pointed at holotopo',
    workflowStyle: 'Batch independent file checks, verify backend health and browser rendering end-to-end, and report Form / Setup / Substance verification results.',
  },
];

export const MODULES_CATALOG: ModulesCatalog = rawCatalog as ModulesCatalog;

export const MODULE_MAP: Record<string, ModuleSpec> = Object.fromEntries(
  MODULES_CATALOG.modules.map((mod) => [mod.id, mod])
);

export const REQUIRED_MODULE_IDS: string[] = MODULES_CATALOG.modules
  .filter((mod) => mod.required)
  .map((mod) => mod.id);

export function getAgentMeta(agent: AgentTarget): AgentTargetMeta {
  return AGENT_TARGETS.find((item) => item.id === agent) ?? AGENT_TARGETS[0];
}
