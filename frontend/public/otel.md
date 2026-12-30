# HoloTopo · OpenTelemetry Standard Extension (`/otel`)

> **Why OTel?** Zero proprietary agents, zero vendor SDK lock-in, zero explanation tax. HoloTopo embeds a native **OTLP/HTTP JSON** receiver (`POST /v1/traces`) in Python 3 stdlib backed by SQLite WAL so any existing OpenTelemetry SDK or `curl` smoke test immediately lights up 3D peaks and Key `6` Trace Theatre comet arcs.

- Live 3D Trace Theatre Demo: https://steppe-integrations.github.io/holotopo/#/demo?trace=1&speed=2
- Human B&W Spec Page: https://steppe-integrations.github.io/holotopo/#/otel
- Agent Self-Grill Protocol: https://steppe-integrations.github.io/holotopo/agent-grill.md

---

## 1. Three-Env-Var Drop-In Wiring

Point any OpenTelemetry SDK (Python, Node.js, Go, .NET, Rust) directly at HoloTopo — no collector sidecar required:

```bash
export OTEL_EXPORTER_OTLP_ENDPOINT=http://127.0.0.1:8896
export OTEL_EXPORTER_OTLP_PROTOCOL=http/json
export OTEL_SERVICE_NAME=trace-ingest
```

---

## 2. Wire Contract & Endpoints

| Endpoint | Method | Purpose | `3 AM` Lock (`HTTP 423`) |
| :--- | :--- | :--- | :--- |
| `/v1/traces` | `POST` | Standard OTLP/HTTP JSON (`resourceSpans[].scopeSpans[].spans[]`) | **Allowed** (passive telemetry) |
| `/api/otel/traces` | `POST` | Identical OTLP/HTTP JSON ingest alias | **Allowed** (passive telemetry) |
| `/api/otel/traces?repoId=<id>&limit=50` | `GET` | Stored spans, `p95DurationMs`, error counts, and chronological `otelTraceHops` | **Allowed** (read-only) |

- **Storage:** SQLite WAL ring buffer (`otel_spans`), FIFO capped by `otel.maxStoredSpans` (default `2000`).
- **Sacred Red (`#e5484d`) Rule:** Only spans with `status.code = 2` (`STATUS_CODE_ERROR`) trigger Sacred Red error accents on their mapped 3D peak and Trace Theatre hop.
- **Internal Scans:** Explicit snapshots and quarantine actions emit `source: "internal_scan"` spans; passive `GET /api/state` polling never writes spans.

---

## 3. Pin-to-Peak Repo Resolution Order

HoloTopo pins every incoming span to a 3D repository peak using the first matching key:

| Priority | OTLP Field / Attribute | Example Value | Mapped Repo Peak |
| :--- | :--- | :--- | :--- |
| **1** | Span or resource attribute `repo.id` | `"atlas-kernel"` | `atlas-kernel` |
| **2** | Span or resource attribute `resource_key` | `"repo:org/trace-ingest/main"` | `trace-ingest` |
| **3** | Resource attribute `service.name` | `"edge-gateway"` | `edge-gateway` |
| **4** | Unmatched service | `"external-worker"` | Stored & visible in OTel tab (`repoId: null`, zero guessed peak) |

Parent/child spans sharing a `traceId` (`parentSpanId` -> `spanId`) across two repos render as glowing ballistic **Origin -> Destination** comet arcs in Key `6` **Trace Theatre**.

---

## 4. Zero-Dependency `curl` Smoke Test (Parent OK -> Child ERROR)

```bash
curl -sS -X POST http://127.0.0.1:8896/v1/traces \
  -H 'Content-Type: application/json' \
  -d '{
    "resourceSpans": [
      {
        "resource": {
          "attributes": [
            { "key": "service.name", "value": { "stringValue": "edge-gateway" } },
            { "key": "repo.id", "value": { "stringValue": "edge-gateway" } }
          ]
        },
        "scopeSpans": [{
          "spans": [{
            "traceId": "4bf92f3577b34da6a3ce929d0e0e4736",
            "spanId": "00f067aa0ba902b7",
            "name": "http.ingress.dispatch",
            "startTimeUnixNano": "1767080000000000000",
            "endTimeUnixNano": "1767080000090000000",
            "status": { "code": 1 }
          }]
        }]
      },
      {
        "resource": {
          "attributes": [
            { "key": "service.name", "value": { "stringValue": "trace-ingest" } },
            { "key": "repo.id", "value": { "stringValue": "trace-ingest" } }
          ]
        },
        "scopeSpans": [{
          "spans": [{
            "traceId": "4bf92f3577b34da6a3ce929d0e0e4736",
            "spanId": "b7ad6b7169203331",
            "parentSpanId": "00f067aa0ba902b7",
            "name": "wal.acquire_fenced_lease",
            "startTimeUnixNano": "1767080000095000000",
            "endTimeUnixNano": "1767080000215000000",
            "status": { "code": 2, "message": "stale_lease_precondition_failed" }
          }]
        }]
      }
    ]
  }'
```

Verify immediately:

```bash
curl -s "http://127.0.0.1:8896/api/otel/traces?limit=10"
```

Then press **`6`** in the cockpit (`http://127.0.0.1:8896/`) to watch the `edge-gateway -> trace-ingest` comet hop replay.

---

## 5. Companion Specs

- Practice -> Ontology Spec: https://steppe-integrations.github.io/holotopo/ontology.md
- 1-Screen Textbook Index: https://steppe-integrations.github.io/holotopo/handbook.md
- Agent Self-Grill Protocol: https://steppe-integrations.github.io/holotopo/agent-grill.md
