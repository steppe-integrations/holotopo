import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { after, before, describe, test } from 'node:test';
import {
  REPO_ROOT,
  gitSafeEnv,
  startHoloTopoBackend,
} from './chromium-helper.mjs';

const CANONICAL_PRODUCT_OFFERING = [
  'acme-storefront',
  'acme-billing-api',
  'acme-public-sdk',
];

const CANONICAL_PRODUCTION_LINE = [
  'acme-orchestrator',
  'acme-build-line',
  'acme-telemetry-bus',
  'acme-qa-gate',
];

const CANONICAL_RND_LAB = [
  'rnd-drift-probe',
  'rnd-telemetry-v2',
  'rnd-prompt-forge',
  'rnd-model-bench',
  'rnd-chaos-sim',
];

const CANONICAL_CREATIVE_SPACE = [
  'studio-shader-toy',
  'studio-ui-sketch',
  'studio-story-decks',
  'studio-audio-synth',
];

const CANONICAL_WEST = [...CANONICAL_PRODUCT_OFFERING, ...CANONICAL_PRODUCTION_LINE];
const CANONICAL_EAST = [...CANONICAL_RND_LAB, ...CANONICAL_CREATIVE_SPACE];

const EXPECTED_ZONE_BY_REPO = Object.fromEntries([
  ...CANONICAL_PRODUCT_OFFERING.map((id) => [id, 'product_offering']),
  ...CANONICAL_PRODUCTION_LINE.map((id) => [id, 'production_line']),
  ...CANONICAL_RND_LAB.map((id) => [id, 'rnd_lab']),
  ...CANONICAL_CREATIVE_SPACE.map((id) => [id, 'creative_space']),
]);

const MODULE_IDS = [
  'core-topography',
  'structural-similarity',
  'trace-theatre-otel',
  'safety-quarantine',
  'crew-progress-flow',
  'broadcast-obs',
  'self-tap-onboarding',
];

async function jsonRequest(baseUrl, pathname, options = {}) {
  const headers = { ...(options.headers || {}) };
  let body = options.body;
  if (body !== undefined && typeof body !== 'string') {
    headers['Content-Type'] = 'application/json';
    body = JSON.stringify(body);
  }
  const res = await fetch(`${baseUrl}${pathname}`, {
    method: options.method || 'GET',
    headers,
    body,
  });
  const text = await res.text();
  let data = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = null;
  }
  return { status: res.status, headers: res.headers, text, data };
}

function runGit(cwd, args) {
  return execFileSync('git', args, {
    cwd,
    env: gitSafeEnv({
      GIT_AUTHOR_NAME: 'HoloTopo E2E',
      GIT_AUTHOR_EMAIL: 'e2e@example.invalid',
      GIT_COMMITTER_NAME: 'HoloTopo E2E',
      GIT_COMMITTER_EMAIL: 'e2e@example.invalid',
    }),
    encoding: 'utf8',
  }).trim();
}

function createExternalTestWorkspace() {
  const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'holotopo-tier-a-'));
  const wsDir = path.join(tmpRoot, 'external-repos');
  const stateDir = path.join(tmpRoot, 'state');
  const quarantineDir = path.join(REPO_ROOT, 'sandbox', 'quarantine');
  const repoId = 'ext-alpha-e2e';
  const repoDir = path.join(wsDir, repoId);

  fs.mkdirSync(repoDir, { recursive: true });
  fs.mkdirSync(stateDir, { recursive: true });
  fs.mkdirSync(quarantineDir, { recursive: true });

  runGit(repoDir, ['init', '-b', 'main']);
  fs.writeFileSync(
    path.join(repoDir, 'README.md'),
    '# ext-alpha-e2e\n\nExternal read-only fixture repository for HoloTopo Tier-A/B/C verification.\n',
    'utf8'
  );
  fs.mkdirSync(path.join(repoDir, '.venv'), { recursive: true });
  fs.writeFileSync(path.join(repoDir, '.venv', 'leak.txt'), 'tracked-venv-fixture\n', 'utf8');
  runGit(repoDir, ['add', '.']);
  runGit(repoDir, ['commit', '-m', 'chore: seed external fixture repo']);

  const baseManifest = JSON.parse(
    fs.readFileSync(path.join(REPO_ROOT, 'holotopo.manifest.json'), 'utf8')
  );
  const customManifest = {
    ...baseManifest,
    projectTitle: 'HoloTopo External Tier-A Test',
    workspaceRoot: wsDir,
    stateDir,
    quarantineDir,
  };
  const manifestPath = path.join(tmpRoot, 'holotopo.external.json');
  fs.writeFileSync(manifestPath, JSON.stringify(customManifest, null, 2), 'utf8');

  return { tmpRoot, wsDir, stateDir, quarantineDir, repoId, repoDir, manifestPath };
}

describe('HoloTopo Backend, Live Injection, OTLP, Verdicts & 3-Tier Safety (Acme Software Factory)', () => {
  let server = null;

  before(async () => {
    server = await startHoloTopoBackend({ seed: true });
  });

  after(async () => {
    if (server) {
      await server.stop();
    }
  });

  test('GET /api/health returns 200 with all 7 module flags', async () => {
    const res = await jsonRequest(server.url, '/api/health');
    assert.equal(res.status, 200, `Expected 200 from /api/health, got ${res.status}: ${res.text}`);
    assert.ok(res.data && typeof res.data === 'object', 'Health payload must be JSON object');
    assert.ok(res.data.modules && typeof res.data.modules === 'object', '/api/health must expose modules');
    for (const id of MODULE_IDS) {
      assert.equal(
        typeof res.data.modules[id],
        'boolean',
        `Expected boolean modules["${id}"] in /api/health`
      );
    }
    assert.equal(res.data.modules['core-topography'], true);
  });

  test('GET /api/state returns 16 canonical Acme Software Factory repos across 4 factory zones', async () => {
    const res = await jsonRequest(server.url, '/api/state');
    assert.equal(res.status, 200, `Expected 200 from /api/state, got ${res.status}`);
    assert.ok(res.data && Array.isArray(res.data.repos), '/api/state must contain repos array');

    const repoById = new Map(res.data.repos.map((r) => [r.id || r.name, r]));
    assert.equal(res.data.repos.length, 16, `Expected 16 sandbox repos, found ${res.data.repos.length}`);

    for (const id of [...CANONICAL_WEST, ...CANONICAL_EAST]) {
      const repo = repoById.get(id);
      assert.ok(repo, `Missing canonical Acme Factory repo "${id}" in /api/state`);
      assert.equal(
        repo.factoryZone,
        EXPECTED_ZONE_BY_REPO[id],
        `Repo "${id}" expected factoryZone="${EXPECTED_ZONE_BY_REPO[id]}", got "${repo.factoryZone}"`
      );
      assert.ok(
        typeof repo.factoryZoneLabel === 'string' && repo.factoryZoneLabel.length > 0,
        `Repo "${id}" must expose non-empty factoryZoneLabel`
      );
    }

    // Verify 4-zone counts & territory headers
    assert.equal(res.data.topography?.westLabel, 'PRODUCTION & PRODUCT');
    assert.equal(res.data.topography?.eastLabel, 'R&D LAB & CREATIVE');
    assert.deepEqual(res.data.topography?.zoneCounts, {
      product_offering: 3,
      production_line: 4,
      rnd_lab: 5,
      creative_space: 4,
    });

    assert.ok(res.data.modules && typeof res.data.modules === 'object', '/api/state must include modules');
    assert.equal(res.data.modules['core-topography'], true);

    // Clean schema: positive check on telemetry/feed contract with zero legacy bridge keys
    const bridgeKeys = Object.keys(res.data).filter((k) => /bridge/i.test(k));
    assert.deepEqual(bridgeKeys, [], `Unexpected bridge keys in /api/state: ${bridgeKeys.join(', ')}`);
    if (res.data.progressFeed) {
      assert.equal(
        typeof res.data.progressFeed.enabled,
        'boolean',
        'progressFeed.enabled must be boolean'
      );
    }
  });

  test('GET / dynamically injects <meta name="holotopo-runtime" content="live" />', async () => {
    const distIndex = path.join(REPO_ROOT, 'frontend', 'dist', 'index.html');
    assert.ok(
      fs.existsSync(distIndex),
      'frontend/dist/index.html must exist (run npm run build before test:e2e)'
    );

    const res = await jsonRequest(server.url, '/');
    assert.equal(res.status, 200, `Expected 200 from GET /, got ${res.status}`);
    assert.match(
      res.text,
      /<meta\s+name=["']holotopo-runtime["']\s+content=["']live["']\s*\/?>/i,
      'Live backend must inject holotopo-runtime=live meta tag into index.html'
    );
    assert.doesNotMatch(
      res.text,
      /<meta\s+name=["']holotopo-runtime["']\s+content=["']static["']\s*\/?>/i,
      'Static meta tag must be replaced when served by live backend'
    );
  });

  test('POST /v1/traces ingests native OTLP/HTTP JSON spans on Acme Factory repos and exposes them in API', async () => {
    const nowNs = BigInt(Date.now()) * 1000000n;
    const traceId = '4bf92f3577b34da6a3ce929d0e0e4736';
    const rootSpanId = '00f067aa0ba902b7';
    const childSpanId = 'b9c7c989f97918e1';

    const otlpPayload = {
      resourceSpans: [
        {
          resource: {
            attributes: [
              { key: 'service.name', value: { stringValue: 'acme-telemetry-bus' } },
              { key: 'holotopo.repo', value: { stringValue: 'acme-telemetry-bus' } },
            ],
          },
          scopeSpans: [
            {
              scope: { name: 'holotopo.e2e', version: '2.0.0' },
              spans: [
                {
                  traceId,
                  spanId: rootSpanId,
                  name: 'telemetry.bus.validate',
                  kind: 2,
                  startTimeUnixNano: String(nowNs - 120000000n),
                  endTimeUnixNano: String(nowNs - 60000000n),
                  status: { code: 1, message: 'OK' },
                  attributes: [
                    { key: 'repo.id', value: { stringValue: 'acme-telemetry-bus' } },
                  ],
                },
              ],
            },
          ],
        },
        {
          resource: {
            attributes: [
              { key: 'service.name', value: { stringValue: 'acme-orchestrator' } },
              { key: 'holotopo.repo', value: { stringValue: 'acme-orchestrator' } },
            ],
          },
          scopeSpans: [
            {
              scope: { name: 'holotopo.e2e', version: '2.0.0' },
              spans: [
                {
                  traceId,
                  spanId: childSpanId,
                  parentSpanId: rootSpanId,
                  name: 'orchestrator.dispatch.verify',
                  kind: 3,
                  startTimeUnixNano: String(nowNs - 55000000n),
                  endTimeUnixNano: String(nowNs - 10000000n),
                  status: { code: 1, message: 'OK' },
                  attributes: [
                    { key: 'repo.id', value: { stringValue: 'acme-orchestrator' } },
                  ],
                },
              ],
            },
          ],
        },
      ],
    };

    const ingestRes = await jsonRequest(server.url, '/v1/traces', {
      method: 'POST',
      body: otlpPayload,
    });
    assert.equal(
      ingestRes.status,
      200,
      `Expected HTTP 200 from POST /v1/traces, got ${ingestRes.status}: ${ingestRes.text}`
    );

    const tracesRes = await jsonRequest(server.url, '/api/otel/traces');
    assert.equal(tracesRes.status, 200, `Expected 200 from /api/otel/traces, got ${tracesRes.status}`);
    assert.ok(
      tracesRes.text.includes(traceId) && tracesRes.text.includes('telemetry.bus.validate'),
      'Ingested OTLP span must be persisted and returned by /api/otel/traces'
    );

    const stateRes = await jsonRequest(server.url, '/api/state');
    assert.equal(stateRes.status, 200);
    const spans = stateRes.data?.otel?.spans || stateRes.data?.otel?.recentSpans || [];
    for (const sp of spans) {
      if (sp.source) {
        assert.ok(
          ['otlp_direct', 'internal_scan'].includes(sp.source),
          `Unexpected OtelSpanSource "${sp.source}"`
        );
      }
    }
  });

  test('3 AM lock mode enforces HTTP 423 Locked on mutating routes and unlocks cleanly', async () => {
    const lockRes = await jsonRequest(server.url, '/api/mode', {
      method: 'POST',
      body: { mode: '3am' },
    });
    assert.equal(lockRes.status, 200, `POST /api/mode (3am) failed: ${lockRes.status} ${lockRes.text}`);

    try {
      const snapLocked = await jsonRequest(server.url, '/api/snapshots', {
        method: 'POST',
        body: { label: 'should-block-in-3am' },
      });
      assert.equal(
        snapLocked.status,
        423,
        `Expected HTTP 423 for POST /api/snapshots in 3 AM mode, got ${snapLocked.status}: ${snapLocked.text}`
      );

      const verdictLocked = await jsonRequest(server.url, '/api/verdicts', {
        method: 'POST',
        body: {
          repoId: 'rnd-telemetry-v2',
          action: 'archive',
          rationale: 'Should be blocked by 3 AM lock',
        },
      });
      assert.equal(
        verdictLocked.status,
        423,
        `Expected HTTP 423 for POST /api/verdicts in 3 AM mode, got ${verdictLocked.status}: ${verdictLocked.text}`
      );
    } finally {
      const unlockRes = await jsonRequest(server.url, '/api/mode', {
        method: 'POST',
        body: { mode: 'observe' },
      });
      assert.equal(
        unlockRes.status,
        200,
        `Failed to restore observe mode: ${unlockRes.status} ${unlockRes.text}`
      );
    }

    const snapUnlocked = await jsonRequest(server.url, '/api/snapshots', {
      method: 'POST',
      body: { label: 'unlocked-observe-snapshot' },
    });
    assert.ok(
      snapUnlocked.status === 200 || snapUnlocked.status === 201,
      `Expected snapshot creation to succeed after leaving 3 AM mode, got ${snapUnlocked.status}: ${snapUnlocked.text}`
    );
  });

  test('POST /api/verdicts records append-only verdict and non-destructive supersession on rnd-telemetry-v2', async () => {
    const initialRes = await jsonRequest(server.url, '/api/verdicts', {
      method: 'POST',
      body: {
        repoId: 'rnd-telemetry-v2',
        action: 'archive',
        rationale: 'Initial E2E copy-fork triage verdict pending upstream bus review',
      },
    });
    assert.ok(
      initialRes.status === 200 || initialRes.status === 201,
      `Expected 200/201 for initial verdict, got ${initialRes.status}: ${initialRes.text}`
    );
    const firstVerdict = initialRes.data?.effect?.verdict || initialRes.data?.verdict;
    assert.ok(firstVerdict && Number.isInteger(firstVerdict.id), 'Initial verdict must return numeric id');
    assert.equal(firstVerdict.repoId, 'rnd-telemetry-v2');
    assert.equal(firstVerdict.action, 'archive');

    const supersedeRes = await jsonRequest(server.url, '/api/verdicts', {
      method: 'POST',
      body: {
        repoId: 'rnd-telemetry-v2',
        action: 'consolidate',
        rationale: 'Superseding verdict: fold telemetry-v2 improvements back into acme-telemetry-bus',
        supersedesId: firstVerdict.id,
      },
    });
    assert.ok(
      supersedeRes.status === 200 || supersedeRes.status === 201,
      `Expected 200/201 for superseding verdict, got ${supersedeRes.status}: ${supersedeRes.text}`
    );
    const secondVerdict = supersedeRes.data?.effect?.verdict || supersedeRes.data?.verdict;
    assert.ok(secondVerdict && secondVerdict.id > firstVerdict.id, 'Superseding verdict must append a new record');
    assert.equal(
      secondVerdict.supersedesId ?? secondVerdict.supersedes_id,
      firstVerdict.id,
      'Superseding verdict must cite original verdict id'
    );

    const stateRes = await jsonRequest(server.url, '/api/state');
    assert.equal(stateRes.status, 200);
    const repo = (stateRes.data?.repos || []).find((r) => r.id === 'rnd-telemetry-v2');
    const repoVerdicts = repo?.verdicts || stateRes.data?.verdicts?.filter((v) => v.repoId === 'rnd-telemetry-v2') || [];
    const ids = new Set(repoVerdicts.map((v) => v.id));
    assert.ok(ids.has(firstVerdict.id), 'Original verdict must remain preserved (append-only)');
    assert.ok(ids.has(secondVerdict.id), 'Superseding verdict must be present in /api/state');
  });

  test('GET /guide-offline serves standalone offline HTML guide', async () => {
    const res = await jsonRequest(server.url, '/guide-offline');
    assert.equal(
      res.status,
      200,
      `Expected HTTP 200 from /guide-offline, got ${res.status}: ${res.text.slice(0, 200)}`
    );
    assert.match(res.headers.get('content-type') || '', /text\/html/i);
    assert.match(res.text, /HoloTopo/i, '/guide-offline must contain HoloTopo guide HTML');
    assert.doesNotMatch(
      res.text,
      /<script[^>]+src=["']https?:\/\//i,
      'Offline guide must not depend on external CDN scripts'
    );
  });
});

describe('Tier-A External Read-Only (403) + Tier-B Quarantine Clone + Tier-C Diff Export + Discard', () => {
  let fixture = null;
  let extServer = null;

  before(async () => {
    fixture = createExternalTestWorkspace();
    extServer = await startHoloTopoBackend({
      manifestPath: fixture.manifestPath,
      workspaceRoot: fixture.wsDir,
      seed: false,
    });
  });

  after(async () => {
    if (extServer) {
      await extServer.stop();
    }
    if (fixture) {
      fs.rmSync(path.join(fixture.quarantineDir, fixture.repoId), {
        recursive: true,
        force: true,
      });
      fs.rmSync(fixture.tmpRoot, { recursive: true, force: true });
    }
  });

  test('Tier-A rejects direct mutation on external workspace with HTTP 403 and zero repo changes', async () => {
    const headBefore = runGit(fixture.repoDir, ['rev-parse', 'HEAD']);
    const statusBefore = runGit(fixture.repoDir, ['status', '--porcelain']);

    const stateRes = await jsonRequest(extServer.url, '/api/state');
    assert.equal(stateRes.status, 200);
    const extRepo = (stateRes.data?.repos || []).find((r) => (r.id || r.name) === fixture.repoId);
    assert.ok(extRepo, `External workspace repo ${fixture.repoId} must be visible in /api/state`);

    // Attempt direct remediation action against Tier-A external workspace repo
    const directMutate = await jsonRequest(extServer.url, '/api/actions/selfcap-fix', {
      method: 'POST',
      body: {
        repoId: fixture.repoId,
        action: 'clean_venv_leak',
      },
    });
    assert.equal(
      directMutate.status,
      403,
      `Expected HTTP 403 for direct mutation on Tier-A external repo, got ${directMutate.status}: ${directMutate.text}`
    );

    const headAfter = runGit(fixture.repoDir, ['rev-parse', 'HEAD']);
    const statusAfter = runGit(fixture.repoDir, ['status', '--porcelain']);
    assert.equal(headAfter, headBefore, 'External repo HEAD must remain completely unchanged');
    assert.equal(statusAfter, statusBefore, 'External repo working tree must remain completely unchanged');
  });

  test('Tier-B Quarantine clone + Tier-C diff export + discard leaves source repo untouched', async () => {
    const headBefore = runGit(fixture.repoDir, ['rev-parse', 'HEAD']);

    // Tier-B: clone external repo into isolated sandbox/quarantine/<repoId>
    const cloneRes = await jsonRequest(extServer.url, '/api/quarantine/clone', {
      method: 'POST',
      body: { repoId: fixture.repoId },
    });
    assert.ok(
      cloneRes.status === 200 || cloneRes.status === 201,
      `Expected 200/201 from POST /api/quarantine/clone, got ${cloneRes.status}: ${cloneRes.text}`
    );

    const clonePath = path.join(fixture.quarantineDir, fixture.repoId);
    assert.ok(
      fs.existsSync(clonePath),
      `Quarantine clone directory must exist at ${clonePath}`
    );

    // Apply remediation strictly inside the quarantine clone
    const quarantineFixRes = await jsonRequest(extServer.url, '/api/quarantine/fix', {
      method: 'POST',
      body: {
        repoId: fixture.repoId,
        action: 'add_repo_essentials',
      },
    });
    assert.ok(
      quarantineFixRes.status === 200 || quarantineFixRes.status === 201,
      `Expected 200/201 from POST /api/quarantine/fix, got ${quarantineFixRes.status}: ${quarantineFixRes.text}`
    );

    // Tier-C: export clean git diff + apply recipe from quarantine clone
    const diffRes = await jsonRequest(
      extServer.url,
      `/api/quarantine/diff?repoId=${encodeURIComponent(fixture.repoId)}`
    );
    assert.equal(
      diffRes.status,
      200,
      `Expected HTTP 200 from GET /api/quarantine/diff, got ${diffRes.status}: ${diffRes.text}`
    );
    const diffPayload =
      typeof diffRes.data?.diff === 'string'
        ? diffRes.data.diff
        : typeof diffRes.data?.patch === 'string'
          ? diffRes.data.patch
          : diffRes.text;
    assert.ok(
      diffPayload.includes('diff --git') || diffPayload.includes('LICENSE') || diffPayload.includes('.gitignore'),
      `Tier-C diff export should include real diff/patch output; got: ${diffPayload.slice(0, 300)}`
    );

    // Discard quarantine clone
    const discardRes = await jsonRequest(extServer.url, '/api/quarantine/discard', {
      method: 'POST',
      body: { repoId: fixture.repoId },
    });
    assert.equal(
      discardRes.status,
      200,
      `Expected HTTP 200 from POST /api/quarantine/discard, got ${discardRes.status}: ${discardRes.text}`
    );
    assert.equal(
      fs.existsSync(clonePath),
      false,
      `Quarantine clone at ${clonePath} must be removed after discard`
    );

    // Source external repo must remain 100% untouched throughout
    assert.equal(
      runGit(fixture.repoDir, ['rev-parse', 'HEAD']),
      headBefore,
      'External repo HEAD must remain untouched after Tier-B/C quarantine lifecycle'
    );
    assert.equal(
      fs.existsSync(path.join(fixture.repoDir, 'LICENSE')),
      false,
      'External repo working tree must not receive quarantine edits'
    );
  });
});
