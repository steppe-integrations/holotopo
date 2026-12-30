# HoloTopo · Practice -> Ontology Standard Extension (`/ontology`)

> **Why Ontology?** Good engineering habits are rarely style preferences. Mapping everyday code patterns directly to **W3C PROV-O**, **Domain-Driven Design (DDD)**, and **OTel GenAI Semantic Conventions** turns gut instinct into declarative, machine-verifiable workspace governance — rendered across the 4-zone **West (`PRODUCT OFFERING · PRODUCTION LINE`) vs. East (`R&D LAB · CREATIVE SPACE`)** meridian in Drape `3` (`Factory Zones`).

- Live 3D Factory Zones Drape Demo: https://steppe-integrations.github.io/holotopo/#/demo?drape=3&tab=ontology
- Human B&W Show & Tell Page: https://steppe-integrations.github.io/holotopo/#/ontology
- Agent Self-Grill Protocol: https://steppe-integrations.github.io/holotopo/agent-grill.md

---

## 1. Reference Glossary — Plain English First, Industry Standards Inline

| Term | Plain-English Intuition | Real Bug When Missing | W3C PROV-O | DDD | OTel GenAI SemConv |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **Entity** | A distinct thing with a stable ID surviving renames/state changes | Renaming a display brand shatters git links & audit lookups | `prov:Entity` / `prov:Agent` | Entity (`identity != Value Object`) | OTel Resource & opaque `*.id` |
| **Disjointness (`X != Y`)** | Two concepts never substitute for each other (`execution != review`, `audit != trace`) | Completed runs auto-approve unreviewed work or sampled traces replace compliance logs | `owl:disjointWith` | Bounded Context firewall | Separate `gen_ai.*`, `service.*`, `client.*` |
| **Relation** | Named link connecting two separate entities | Flat strings hide which surface failed vs. which model ran | `prov:wasAssociatedWith` / `prov:wasGeneratedBy` | Domain Association / Context Map | Span Links & parent-child edges |
| **Independent Lifecycle** | Each concern owns its own state machine advancing only on its own evidence | One green `"done"` or `"ONLINE"` badge hides stale locks or unreachable peers | `prov:Activity` state vs. `prov:Entity` state | Aggregate lifecycle invariants | Distinct `status`, `lease.state`, `error.type` |
| **Evidence Lane** | Match each record to its durability channel (fail-closed Audit vs. best-effort Trace) | Dead trace collector blocks live work or drops compliance proof | `prov:Bundle` | Transactional Outbox vs. telemetry | Audit Logs `!=` Traces `!=` Metrics |
| **Provenance / Supersession** | Leave past records immutable; append dated updates pointing to `supersedes_id` | Overwriting verdicts erases post-incident forensics | `prov:wasRevisionOf` / `prov:wasDerivedFrom` | Append-Only Event / Dated Errata | Immutable span/audit + `supersedes_id` |

---

## 2. Practice -> Ontology Lookup Table

Every rule in `holotopo.manifest.json` (`practiceOntologyRules[]`) scans repositories read-only and cites exact `file:line` evidence in the **Ontology** view (`More ▾` in the Pulse dock) and **Microscope Rail**:

| Everyday Practice | Rule ID | Formal Ontology Axis | Acme Software Factory Example | Failure Mode Prevented |
| :--- | :--- | :--- | :--- | :--- |
| SQLite WAL + `BEGIN IMMEDIATE` + `worker_stopped` check | `wal_fencing_lock` | **Independent Lifecycles** | `acme-telemetry-bus`, `acme-billing-api` | Split-brain writers & unsafe stale-lock takeover while a worker is still alive |
| `0600` + `O_EXCL` token files & secret exclusion | `zero_trust_token_custody` | **Zero-Trust Custody** | `acme-qa-gate`, `acme-storefront` | Symlink/TOCTOU races, world-readable credentials, tracked `.env` / `.venv/` leaks |
| Returning `None` / rendering `ctx ?` on upstream miss | `honest_degraded_none` | **Zero Proxy Substitution (`Unknown != 0`)** | `acme-orchestrator`, `?simulateOffline=1` | Outages or stalled collectors masquerading as `0%` drift or `"ONLINE"` |
| Write-ahead JSONL / SQLite intent stub before mutation | `write_ahead_audit` | **Fail-Closed Audit vs. Best-Effort Trace** | `acme-billing-api`, HoloTopo `write_intents` | Silent partial writes on crash; uncertain mutations reconciled instead of blindly retried |
| Explicit capability allow-list & `is_relative_to` path jail | `capability_boundary` | **Orthogonal Identity & Path-Jail** | `acme-orchestrator`, `acme-public-sdk` | Conflating actor identity with disk permissions (`HTTP 403` on escape) |
| Appending decisions citing `supersedes_id` | `immutable_supersession` | **Immutable Supersession** | `rnd-telemetry-v2` (Lap 3), `DECISIONS.md` | Silent history rewrites erasing why an earlier architectural call existed |
| Separate `canonical_slug` & `lineage_parent` from display label | `brand_vs_slug_separation` | **Disjoint Brand vs. Slug** | `rnd-telemetry-v2 -> acme-telemetry-bus` | Copy-fork confusion when display names evolve faster than repo slugs |
| Testing risky fixes in `--no-hardlinks` clones before patching source | Tier A -> B -> C Quarantine | **Zero-Trust Custody** | `backend/quarantine.py` | Accidental dirty edits on real external repos (`0` source bytes mutated) |

---

## 3. Five Independent State Machines & Three Evidence Lanes

| State Machine | Valid States | Why It Stays Orthogonal |
| :--- | :--- | :--- |
| **Repo Lifecycle Tier** | `T0`, `T1`, `T2`, `T3`, `Superseded` | A healthy `T2` service can have a temporary fault without demoting its tier |
| **Fault / Lease State** | `clean` -> `active` (`stale_lease`) -> `resolved` (`worker_stopped=true`) | Resolving a lease requires verifying worker stoppage, not editing repo metadata |
| **Operator Posture** | `observe` <-> `3am` (`HTTP 423` mutation lock) | Late-night fatigue protection never mutates or suppresses repo telemetry |
| **Pre-Write Intent** | `pending` -> `accepted` \| `refused` \| `uncertain` | Blocked (`423`/`403`) attempts leave durable audit records |
| **Quarantine Clone** | `tier-a source` -> `cloned` -> `patched` -> `discarded` | Isolated experiments in `sandbox/quarantine/` evolve independently of source repos |

**Three Evidence Lanes:** (1) Observed Telemetry (read-only git/OTel/similarity), (2) Fail-Closed Audit (SQLite WAL `write_intents`, `snapshots`, `faults`, append-only `verdicts`), (3) Verification Receipts (`RECEIPTS.md` Form / Setup / Substance).

---

## 4. Declarative Governance Markers & Custom Rule Template

Drop a custom rule into git-ignored `holotopo.local.json`:

```json
{
  "id": "idempotency_key_guard",
  "intuitivePractice": "Idempotency-Key header required on mutating HTTP routes",
  "ontologyAxis": "Fail-Closed Audit vs. Best-Effort Trace",
  "formalTerm": "At-Most-Once Command Execution",
  "nextAction": "Persist command keys before side effects and return cached receipts on retry.",
  "fileGlobs": ["**/*.py", "**/*.ts", "**/*.go"],
  "patterns": ["Idempotency-Key", "idempotency_key"]
}
```

Optional lightweight repo certification marker (`.holotopo/certified.json`):

```json
{
  "canonical_slug": "acme-qa-gate",
  "tier": "T3",
  "lineage_parent": null,
  "owners": ["production-line"]
}
```

---

## 5. Companion Specs

- OpenTelemetry OTLP Spec: https://steppe-integrations.github.io/holotopo/otel.md
- 1-Screen Textbook Index: https://steppe-integrations.github.io/holotopo/handbook.md
- Agent Self-Grill Protocol: https://steppe-integrations.github.io/holotopo/agent-grill.md
