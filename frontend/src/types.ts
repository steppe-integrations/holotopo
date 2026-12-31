export type AppView =
  | 'landing'
  | 'demo'
  | 'field-guide'
  | 'handbook'
  | 'otel'
  | 'ontology'
  | 'builder'
  | 'guide';
export type RuntimeMode = 'live' | 'static-demo';

export interface CockpitViewProps {
  runtimeMode: RuntimeMode;
  onNavigate: (view: AppView, query?: string) => void;
}

export type AppMode = 'observe' | '3am';
export type ThemeMode = 'graphite' | 'light';
export type DrapeMode = 'drift' | 'entropy' | 'ontology' | 'similarity';
export type TopographyFilter = 'all' | 'active' | 'breached' | 'ontology' | 'rnd';
export type FactoryZoneId =
  | 'product_offering'
  | 'production_line'
  | 'rnd_lab'
  | 'creative_space';
export type TraceTier = 'ambient' | 'ribbon' | 'theatre';
export type InspectTier = 'none' | 'glance' | 'microscope';
export type RiverLens = 'pulse' | 'crew' | 'zones' | 'otel';
export type RadarTab = 'crew' | 'buildup' | 'flow';
export type PlotTab = 'live' | 'code' | 'runs';
export type RiverTab =
  | 'river'
  | 'flow'
  | 'workstreams'
  | 'snapshots'
  | 'ontology'
  | 'laps'
  | 'otel';
export type RiverDetent = 'compact' | 'std' | 'tall' | 'half';
export type TraceSourceFilter = 'all' | 'otel' | 'git_ms' | 'errors';

export interface WorkspaceInfo {
  root: string;
  workspaceLabel: string;
  isSandbox: boolean;
  readOnlyExternal: boolean;
  mutationsAllowed: boolean;
  repoCount: number;
}

export interface WipSummary {
  label: string;
  active: number;
  max: number;
  exceeded: boolean;
  supersededCount: number;
}

export interface GuardrailSummaryItem {
  id: string;
  label: string;
  passingRepos: number;
  totalRepos: number;
  passPct: number;
}

export interface PortfolioSummary {
  overallHealthPct: number | null;
  snapshotDeltaPct: number | null;
  passingGuardrails: number | null;
  totalGuardrails: number | null;
  criticalBreachCount: number;
  activeFaultCount: number;
  hasCriticalBreach: boolean;
  highestRiskRepoId: string | null;
  wip: WipSummary;
  guardrailSummary: GuardrailSummaryItem[];
  lapsPassed: number | null;
  lapsTotal: number | null;
}

export interface GuardrailCheck {
  id: string;
  label: string;
  status: 'pass' | 'breach' | 'warn';
  passed: boolean;
  critical: boolean;
  detail: string;
  description?: string;
  remediationAction?: string | null;
}

export interface BranchInfo {
  name: string;
  ageDays: number;
  stale: boolean;
  current: boolean;
  isDefault?: boolean;
}

export interface PracticeEvidence {
  file: string;
  line: number;
  snippet: string;
  pattern?: string;
}

export interface PracticeMatch {
  ruleId: string;
  intuitivePractice: string;
  ontologyAxis: string;
  formalTerm: string;
  nextAction: string;
  evidence: PracticeEvidence[];
}

export interface FaultRecord {
  id: number | string;
  repoId: string;
  faultType: string;
  status: 'active' | 'resolved';
  injectedAt: string;
  resolvedAt?: string | null;
  workerStopped?: boolean;
  rationale?: string | null;
}

export interface RecentCommit {
  sha: string;
  timestamp: string;
  ageHours: number;
  message: string;
  isMilestone: boolean;
}

export interface SimilarRepoRef {
  repoId: string;
  score: number;
  sharedTerms: string[];
}

export interface RepoQuarantineStatus {
  cloned: boolean;
  pathLabel: string | null;
  aheadCommits: number;
  dirtyFiles: number;
}

// Native OpenTelemetry types
export type OtelStatusCode = 'OK' | 'ERROR' | 'UNSET';
export type OtelSpanSource = 'otlp_direct' | 'internal_scan';

export interface OtelSpan {
  id: number | string;
  traceId: string;
  spanId: string;
  parentSpanId: string | null;
  serviceName: string;
  repoId: string | null;
  operation: string;
  statusCode: OtelStatusCode;
  durationMs: number;
  startedAt: string;
  source: OtelSpanSource;
  attributes: Record<string, unknown>;
}

export interface OtelTraceHop {
  id: string;
  traceId: string;
  spanId: string;
  parentSpanId: string | null;
  repoId: string | null;
  serviceName: string;
  operation: string;
  durationMs: number;
  statusCode: OtelStatusCode;
  source: OtelSpanSource;
  timestamp: string;
}

export interface RepoOtelSummary {
  spanCount: number;
  errorCount: number;
  p95DurationMs: number | null;
  lastSpanAt: string | null;
  latestTraceId: string | null;
}

export interface OtelSummary {
  totalSpans: number;
  errorSpans: number;
  activeTraceCount: number;
  p95DurationMs: number | null;
  sources: {
    otlp_direct: number;
    internal_scan: number;
  };
  recentSpans: OtelSpan[];
  otelTraceHops: OtelTraceHop[];
}

// Generic Read-Only Crew Progress Feed, Tripartite Flow & Scheduled Shifts
export type ProgressItemState = 'done' | 'open' | 'blocked';
export type ProgressAgentStatus = 'active' | 'recent' | 'idle';

export interface ProgressItem {
  id: string;
  title: string;
  state: ProgressItemState;
}

export interface ProgressSection {
  id: string;
  title: string;
  done: number;
  total: number;
  blockedCount: number;
  openCount: number;
  pct: number;
  repoId: string | null;
  assignedAgents: string[];
  assignedActiveOrRecent: number;
  isOrphanBlocked: boolean;
  items: ProgressItem[];
}

export interface ProgressAgent {
  id: string;
  name: string;
  canonicalName: string;
  role: string;
  status: ProgressAgentStatus;
  lastSeen: number | null;
  lastSeenAt: string | null;
  lastSeenAgeSeconds: number | null;
  lastSeenLabel: string;
  thread: string;
  repoId: string | null;
  duplicateIdentity: boolean;
  workstreamIds: string[];
}

export interface ProgressJob {
  name: string;
  state: string;
  nextRun: string | null;
  inSeconds: number | null;
  countdownLabel: string;
}

export interface IdentityCollision {
  canonical: string;
  variants: string[];
}

export interface ProgressFlowAgent {
  id: string;
  name: string;
  role: string;
  status: ProgressAgentStatus;
  thread: string;
  repoId: string | null;
  duplicateIdentity: boolean;
}

export interface ProgressFlowWorkstream {
  id: string;
  title: string;
  done: number;
  total: number;
  pct: number;
  blockedCount: number;
  openCount: number;
  repoId: string | null;
  isOrphanBlocked: boolean;
}

export interface ProgressFlowRepo {
  id: string;
  label: string;
  agentCount: number;
  workstreamCount: number;
  blockedItems: number;
}

export interface ProgressAgentToWorkstreamEdge {
  source: string;
  target: string;
  agentName: string;
  workstreamTitle: string;
  status: ProgressAgentStatus;
}

export interface ProgressWorkstreamToRepoEdge {
  source: string;
  target: string;
  workstreamTitle: string;
  repoId: string;
  isOrphanBlocked: boolean;
}

export interface ProgressFlow {
  agents: ProgressFlowAgent[];
  workstreams: ProgressFlowWorkstream[];
  repos: ProgressFlowRepo[];
  agentToWorkstream: ProgressAgentToWorkstreamEdge[];
  workstreamToRepo: ProgressWorkstreamToRepoEdge[];
  orphanBlockerCount: number;
  identityCollisions: IdentityCollision[];
}

export interface AgentCheckinHop {
  id: string;
  timestamp: string;
  repoId: string;
  kind: string;
  agentName: string;
  agentStatus: ProgressAgentStatus;
  role: string;
  thread: string;
  label: string;
  severity: string;
}

export interface RepoCrewWorkstream {
  id: string;
  title: string;
  pct: number;
  done: number;
  total: number;
  blockedCount: number;
  isOrphanBlocked: boolean;
}

export interface RepoCrewState {
  agents: ProgressAgent[];
  activeCount: number;
  recentCount: number;
  idleCount: number;
  workstreamCount: number;
  blockedItems: number;
  openItems: number;
  doneItems: number;
  workstreams: RepoCrewWorkstream[];
}

export interface ProgressFeedState {
  enabled: boolean;
  connected: boolean;
  status: 'connected' | 'offline' | 'disabled';
  url: string | null;
  pct: number | null;
  total: number | null;
  done: number | null;
  blocked: number | null;
  open: number | null;
  activeCount: number | null;
  leader: string | null;
  generatedAt: string | null;
  sections: ProgressSection[];
  agents: ProgressAgent[];
  jobs: ProgressJob[];
  flow: ProgressFlow;
  checkinHops: AgentCheckinHop[];
  byRepo: Record<string, RepoCrewState>;
  reason: string | null;
}

// Architectural Contract / Registry / App-Registry Assessment types
export interface ContractAssessment {
  file: string;
  taskId: string;
  taskName: string;
  priority: string;
  owner: string;
  brandScope: string;
  allowedFilesCount: number;
  existingAllowedFiles: number;
  forbiddenActionsCount: number;
  acceptanceCriteriaCount: number;
  validationCommandsCount: number;
}

export interface RegistryToolSummary {
  id: string;
  type: string;
  runtime: string;
  endpoint: string;
  status: string;
  verifiedAt: string | null;
}

export interface RegistryAssessment {
  schemaVersion: string;
  scope: string;
  secretPolicy: string;
  dependenciesCount: number;
  tools: RegistryToolSummary[];
}

export interface AppRegistryEntry {
  id: string;
  name: string;
  status: string;
  capabilities: string[];
  stateEvents: string[];
  routeCount: number;
}

export interface AppRegistryAssessment {
  version: string;
  apps: AppRegistryEntry[];
}

export interface CopyForkRef {
  repoId: string;
  score: number;
}

export interface RepoAssessment {
  contracts: ContractAssessment[];
  contractCount: number;
  registry: RegistryAssessment | null;
  appRegistry: AppRegistryAssessment | null;
  reviewReportCount: number;
  governanceDocs: string[];
  copyForkOf: CopyForkRef[];
}

export interface AssessmentSummary {
  totalContracts: number;
  reposWithRegistry: number;
  reposWithAppRegistry: number;
  totalReviewReports: number;
  copyForkPairsCount: number;
}

export interface RepoTelemetry {
  id: string;
  name: string;
  displayName: string;
  canonicalSlug: string;
  tier: string;
  targetTier?: string | null;
  tierLabel: string;
  isActive: boolean;
  healthPct: number;
  riskScore: number;
  hasCriticalBreach: boolean;
  passingGuardrails: number;
  totalGuardrails: number;
  guardrails: GuardrailCheck[];
  currentBranch: string;
  defaultBranch: string;
  branchCount: number;
  staleBranchCount: number;
  branches: BranchInfo[];
  commitCount: number;
  sessionCount: number;
  mainAgeDays: number;
  stagingAheadOfProd: number | null;
  trackedFiles: number;
  docFiles: number;
  codeFiles: number;
  docToCodeRatio: number;
  dirtyCount: number;
  lineageParents: string[];
  practices: PracticeMatch[];
  activeFaults: FaultRecord[];
  // Spatial Topography & Similarity fields
  governanceSide: 'ontology' | 'rnd';
  factoryZone?: FactoryZoneId;
  factoryZoneLabel?: string;
  governanceMarkers: string[];
  x: number;
  z: number;
  elevation: number;
  driftScore: number;
  entropyScore: number;
  ontologyScore: number;
  resourceCluster: string;
  dirtyFiles: number;
  stagedFiles: number;
  untrackedFiles: number;
  unpushedCommits: number;
  worktreeCount: number;
  milestoneCount: number;
  recentCommits: RecentCommit[];
  commitsLast24h: number;
  commitsLast7d: number;
  similarRepos: SimilarRepoRef[];
  quarantine: RepoQuarantineStatus;
  // Assessment, Native OTel & Crew Progress
  assessment: RepoAssessment;
  otel: RepoOtelSummary;
  crew: RepoCrewState;
}

export interface LineageLink {
  source: string;
  target: string;
  kind: string;
  relation: string;
  targetExists: boolean;
}

export interface SimilarityLink {
  source: string;
  target: string;
  kind: string;
  score: number;
  sharedTerms: string[];
}

export interface TraceHop {
  id: string;
  timestamp: string;
  repoId: string;
  kind: string;
  label: string;
  sha: string;
  isMilestone: boolean;
  severity: string;
}

export interface ActiveTraceStep {
  mode: 'otel' | 'git';
  index: number;
  total: number;
  id: string;
  repoId: string | null;
  label: string;
  severity: string;
  traceId?: string;
  operation?: string;
  durationMs?: number;
  statusCode?: OtelStatusCode;
  source?: OtelSpanSource;
}

export interface TopographySummary {
  westCount: number;
  eastCount: number;
  westLabel: string;
  eastLabel: string;
  zoneCounts?: Partial<Record<FactoryZoneId, number>>;
  totalDirtyFiles: number;
  totalWorktrees: number;
  totalUnpushed: number;
  copyForkThreshold: number;
}

export interface SampleEvidenceItem {
  repoId: string;
  file: string;
  line: number;
  snippet: string;
}

export interface OntologyCoverageItem {
  id: string;
  intuitivePractice: string;
  ontologyAxis: string;
  formalTerm: string;
  nextAction: string;
  matchedRepos: string[];
  matchedRepoCount: number;
  totalRepos: number;
  coveragePct: number;
  evidenceCount: number;
  sampleEvidence: SampleEvidenceItem[];
}

export interface SnapshotRecord {
  id: number;
  createdAt: string;
  label: string;
  overallHealthPct: number;
  passingGuardrails: number;
  totalGuardrails: number;
  activeFaultCount: number;
  repoScores: Record<string, number>;
}

export interface VerdictRecord {
  id: number;
  createdAt: string;
  repoId: string;
  action: string;
  rationale: string;
  supersedesId: number | null;
  supersededByIds: number[];
}

export interface WriteIntentRecord {
  id: number | string;
  createdAt: string;
  action: string;
  repoId?: string | null;
  status: 'pending' | 'accepted' | 'refused' | 'uncertain';
  reason?: string | null;
  completedAt?: string | null;
}

export interface LapCriterionStatus {
  type?: string;
  repo?: string;
  guardrail?: string;
  faultType?: string;
  action?: string;
  label: string;
  passed: boolean;
  detail?: string;
}

export interface LapStatus {
  id: string;
  number: number;
  title: string;
  goal: string;
  ontologyFocus: string;
  passed: boolean;
  passedCriteria: number;
  totalCriteria: number;
  criteria: LapCriterionStatus[];
}

export interface HudState {
  collectedAt: string;
  mode: AppMode;
  modules?: Record<string, boolean>;
  workspace: WorkspaceInfo;
  portfolio: PortfolioSummary;
  repos: RepoTelemetry[];
  lineageLinks: LineageLink[];
  similarityLinks: SimilarityLink[];
  traceHops: TraceHop[];
  topography: TopographySummary;
  quarantineRepos: string[];
  ontologyCoverage: OntologyCoverageItem[];
  snapshots: SnapshotRecord[];
  verdicts: VerdictRecord[];
  faults: FaultRecord[];
  intents: WriteIntentRecord[];
  laps: LapStatus[];
  otel: OtelSummary;
  assessmentSummary: AssessmentSummary;
  progressFeed: ProgressFeedState;
}

export interface QuarantineDiffExport {
  repoId: string;
  patch: string;
  commits: string[];
  recipeCommands: string[];
  summary?: string;
}

export interface ActionReceipt {
  status: 'accepted' | 'refused' | 'uncertain' | 'error';
  code?: string;
  intentId?: number | string | null;
  action: string;
  summary: string;
  timestamp: string;
}

// 14-Day Historical Replay Dataset Contract
export interface DemoTimelineDay {
  dayIndex: number;
  dayNumber: number;
  dateLabel: string;
  isoDate: string;
  headline: string;
  eventNote: string;
  focusRepoId?: string;
  stateFile: string;
  healthPct: number;
  dirtyFiles: number;
  breachCount: number;
  activeFaultCount: number;
  otelSpans: number;
  traceHopCount: number;
}

export interface DemoTimelineManifest {
  schemaVersion: string;
  datasetKind: 'anonymized-statistical-topology-replay';
  disclaimer: string;
  estateName: string;
  spanDays: number;
  generatedAt: string;
  summary: {
    repoCount: number;
    westCount: number;
    eastCount: number;
    totalTraceHops: number;
    crewCount: number;
    faultEvents: number;
  };
  days: DemoTimelineDay[];
}
