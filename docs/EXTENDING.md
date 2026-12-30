# Extending HoloTopo

HoloTopo is built around open, zero-lock-in JSON contracts so you can stream traces from any OpenTelemetry SDK, connect any multi-agent or team status JSON feed, define workspace-specific guardrails, or add new à la carte modules.

---

## 1. Native OTLP/HTTP JSON Contract (`POST /v1/traces`)

HoloTopo exposes a zero-dependency OpenTelemetry OTLP/HTTP JSON receiver on `POST http://127.0.0.1:8896/v1/traces` (path configurable via `otel.otlpHttpPath`).

### SDK Environment Variables

Configure any OpenTelemetry SDK that supports `http/json` OTLP export:

```bash
export OTEL_EXPORTER_OTLP_PROTOCOL=http/json
export OTEL_EXPORTER_OTLP_TRACES_ENDPOINT=http://127.0.0.1:8896/v1/traces
export OTEL_SERVICE_NAME=acme-orchestrator
```

### Accepted Payload Shape

Standard OTLP/HTTP JSON (`resourceSpans[].scopeSpans[].spans[]`):

```json
{
  "resourceSpans": [
    {
      "resource": {
        "attributes": [
          { "key": "service.name", "value": { "stringValue": "acme-orchestrator" } },
          { "key": "repo.id", "value": { "stringValue": "acme-orchestrator" } }
        ]
      },
      "scopeSpans": [
        {
          "scope": { "name": "my-service", "version": "1.0.0" },
          "spans": [
            {
              "traceId": "0123456789abcdef0123456789abcdef",
              "spanId": "1111111111111111",
              "parentSpanId": "",
              "name": "rpc.dispatch",
              "kind": 2,
              "startTimeUnixNano": "1735540000000000000",
              "endTimeUnixNano": "1735540000085000000",
              "attributes": [
                { "key": "http.route", "value": { "stringValue": "/v1/sync" } }
              ],
              "status": { "code": 1, "message": "" }
            }
          ]
        }
      ]
    }
  ]
}
```

### Repository Attribution Rules

HoloTopo maps each span to a terrain peak in priority order:

1. Explicit attributes: `repo.id`, `repo_id`, `repository`, or `code.repo`
2. Resource key attributes: `resource_key` or `resource.key` (supports `repo:<name>` or `org/<repo>/path`)
3. Fallback: `service.name` (exact match or longest-first substring match against scanned repository IDs)

### Status Codes & Sacred Red

- `status.code = 2` (or `"ERROR"` / `"STATUS_CODE_ERROR"`) marks the span as `ERROR` and lights up Sacred Red (`#e5484d`) in Trace Theatre and the Activity River `OTel` tab.
- `status.code = 1` (`"OK"`) or `0` (`"UNSET"`) renders normally.

### Quick `curl` Smoke Test

```bash
curl -sS -X POST http://127.0.0.1:8896/v1/traces \
  -H "Content-Type: application/json" \
  -d '{
    "resourceSpans": [{
      "resource": {
        "attributes": [
          {"key": "service.name", "value": {"stringValue": "acme-telemetry-bus"}}
        ]
      },
      "scopeSpans": [{
        "spans": [{
          "traceId": "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
          "spanId": "bbbbbbbbbbbbbbbb",
          "name": "ingest.batch",
          "startTimeUnixNano": "1735540000000000000",
          "endTimeUnixNano": "1735540000050000000",
          "status": {"code": 1}
        }]
      }]
    }]
  }'
```

Then inspect `GET http://127.0.0.1:8896/api/otel/traces` or press **`6`** in the cockpit to replay it.

---

## 2. Generic Read-Only `progressFeed` JSON Contract

HoloTopo's Crew Pawns and Tripartite Flow (`Crew <-> Workstreams <-> Repositories`) are decoupled from any specific tracker. Enable `progressFeed` in your git-ignored `holotopo.local.json`:

```json
{
  "progressFeed": {
    "enabled": true,
    "url": "http://127.0.0.1:9000/api/progress.json",
    "pollSeconds": 30,
    "timeoutSeconds": 3.0,
    "threadRepoMap": {
      "orchestrator-core": "acme-orchestrator",
      "#telemetry": "acme-telemetry-bus",
      "qa-gate": "acme-qa-gate"
    }
  }
}
```

You can also override the URL at runtime via `HOLOTOPO_PROGRESS_URL`.

### Expected Upstream JSON Payload

Your HTTP `GET` endpoint should return a JSON object with `agents`, `sections` (workstreams), and optional `jobs`:

```json
{
  "generatedAt": "2026-12-29T18:00:00Z",
  "leader": "Forge-Bot",
  "agents": [
    {
      "name": "Forge-Bot",
      "role": "line-builder",
      "status": "active",
      "lastSeen": "2026-12-29T17:58:00Z",
      "thread": "#orchestrator-core"
    },
    {
      "name": "Kestrel",
      "role": "sdk-contracts",
      "status": "recent",
      "last_seen": 1798566900,
      "thread": "#telemetry"
    }
  ],
  "sections": [
    {
      "title": "Orchestrator Lease Fencing",
      "items": [
        { "id": "k-1", "title": "Add WAL fencing guard", "state": "done" },
        { "id": "k-2", "title": "Prune stale branches", "state": "open" }
      ]
    },
    {
      "title": "Telemetry Bus Backpressure",
      "items": [
        { "id": "i-1", "title": "Resolve stale lease lock", "state": "blocked" }
      ]
    }
  ],
  "jobs": [
    {
      "name": "nightly-hygiene-audit",
      "nextRun": "2026-12-30T02:00:00Z",
      "state": "scheduled"
    }
  ]
}
```

### Field Notes & Built-In Analysis

- **`agents[].status`:** `"active"` | `"recent"` | `"idle"`. Active/recent agents appear as 3D Crew Pawns perched on their mapped repository peaks.
- **`agents[].lastSeen` / `last_seen`:** Accepts ISO-8601 UTC strings, Unix seconds, or Unix milliseconds. Emits chronological `crew_checkin` hops into Trace Theatre.
- **`sections[].items[].state`:** `"done"` | `"open"` | `"blocked"`.
- **Automatic Repo Mapping:** Checks `threadRepoMap` exact keys first, then `threadRepoMap` keyword matches, then direct substring match against known repository IDs.
- **Identity Collision Detection:** If two agent records collide case-insensitively (e.g., `"Forge-Bot"` and `"forge-bot"`), HoloTopo flags `identityCollisions` cleanly in the Flow view.
- **Orphan-Blocker Detection:** If a workstream has `blocked` items and zero active/recent assigned agents, HoloTopo increments `orphanBlockerCount` and highlights the workstream.
- **Honest Offline Degradation:** If `progressFeed.url` times out, returns HTTP 4xx/5xx, or returns invalid JSON, HoloTopo reports `connected: false`, `status: "offline"`, and `null` counts — never fake zeros.

---

## 3. Custom Guardrails & Practice Ontology Rules

You can tailor guardrails, territory labels, and `practiceOntologyRules` inside your git-ignored `holotopo.local.json` without editing tracked `holotopo.manifest.json`:

- **`topography.westTerritoryLabel` / `eastTerritoryLabel`:** Rename the two terrain halves to match your organization (defaults: `"PRODUCTION & PRODUCT"` vs. `"R&D LAB & CREATIVE"`, supporting the 4-zone Factory Spectrum: `product_offering`, `production_line`, `rnd_lab`, `creative_space`).
- **`topography.ontologyMarkers`:** Filenames whose presence boosts a repo's Drape 3 (`Factory Zones`) governance score (`DECISIONS.md`, `CHARTER.md`, `SPEC.md`, `CONTRACT.md`, `AGENTS.md`, etc.).
- **`topography.similarityThreshold` & `copyForkThreshold`:** Tune TF-IDF + Jaccard arc sensitivity (defaults: `0.14` and `0.72`).
- **`practiceOntologyRules`:** Declarative regex rules mapped to `fileGlobs` that recognize sound engineering practices (e.g., WAL fencing, capability boundaries, append-only supersession).

---

## 4. Adding an À La Carte Module

Both the Web Feature Builder (`frontend/src/pages/BuilderPage.tsx`) and the CLI configurator (`cli/holotopo_builder.py`) read from one shared catalog:

1. Add your module entry (unique `id`, `order`, `title`, `badge`, `whatItAdds`, `runtimePrereqs`, `ports`, `files`, `media`, `manifestPatch`, `verificationCheck`, `stepPrompt`) to [`shared/modules_catalog.json`](../shared/modules_catalog.json).
2. Add the default flag in `holotopo.manifest.json` under `modules`.
3. Honor `config.modules["<your-module>"]` in the backend/frontend components.
4. Run `npm run test:cli && npm run test:backend && npm run build` to verify full Web + CLI parity.
