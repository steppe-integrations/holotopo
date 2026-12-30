# HoloTopo

**3D Holographic Topography, Trace Theatre, and À La Carte Agent-Onboarding Cockpit for Multi-Repo Estates.**

[![License: Apache 2.0](https://img.shields.io/badge/License-Apache%202.0-0f766e.svg)](LICENSE)
[![Python 3.10+ Stdlib Only](https://img.shields.io/badge/Python-3.10%2B%20Zero%20Pip-0f766e.svg)](#under-60-second-quickstart)
[![WebGL2 + 2.5D Fallback](https://img.shields.io/badge/Renderer-Vanilla%20WebGL2%20%2B%202.5D-1d4ed8.svg)](docs/ARCHITECTURE.md)
[![Live 3D Demo](https://img.shields.io/badge/Live%20Demo-GitHub%20Pages-0f766e.svg)](https://steppe-integrations.github.io/holotopo/#/demo)

**[Try Live 3D Map](https://steppe-integrations.github.io/holotopo/#/demo)** ·
**[Set It Up (Builder)](https://steppe-integrations.github.io/holotopo/#/builder)** ·
**[Technical Manual](https://steppe-integrations.github.io/holotopo/#/handbook)** ·
**[OTel Spec (`/otel`)](https://steppe-integrations.github.io/holotopo/#/otel)** ·
**[Ontology Spec (`/ontology`)](https://steppe-integrations.github.io/holotopo/#/ontology)** ·
**[Raw `llms.txt`](https://steppe-integrations.github.io/holotopo/llms.txt)**

![HoloTopo 3D Holographic Topography Showcase](docs/media/holotopo-hero.gif)

---

## Point Your AI Agent Here (1-URL Self-Grill Protocol)

Skip explaining bespoke concepts from scratch. Point any coding agent (or chat model) at **`llms.txt`** and **`agent-grill.md`** — it runs silent read-only recon on your workspace (`GIT_OPTIONAL_LOCKS=0`), grills you on only the 3–5 unresolved intent questions, and generates a tailored, safe `holotopo.local.json`:

- **Machine-Readable Entry (`llms.txt`):** `https://steppe-integrations.github.io/holotopo/llms.txt`
- **Dual-Mode Agent Self-Grill (`agent-grill.md`):** `https://steppe-integrations.github.io/holotopo/agent-grill.md`
  - **Mode A · Recon + Auto-Tap (Coding Agents):** Inspects your local repos & OTel SDKs silently first, asks 3–5 focused questions, writes git-ignored `holotopo.local.json`, launches read-only, and returns a Form/Setup/Substance table.
  - **Mode B · Prompt Coach (Chat Models):** Interviews you 1 question at a time and synthesizes a tailored manifest + copy-paste setup prompt.
- **Symbiotic 1-Screen Standard Specs (Zero-JS Raw Markdown + Print-Grade B&W Web Views):**
  - Interactive 4-Step Live Tour: [`#/demo?briefing=1`](https://steppe-integrations.github.io/holotopo/#/demo?briefing=1) · Visual Grammar & Customization Spec: [`visual-grammar.md`](https://steppe-integrations.github.io/holotopo/visual-grammar.md)
  - OpenTelemetry (`POST /v1/traces` OTLP/HTTP JSON): [`#/otel`](https://steppe-integrations.github.io/holotopo/#/otel) · [`otel.md`](https://steppe-integrations.github.io/holotopo/otel.md)
  - Applied Systems Ontology (W3C PROV-O · DDD · OTel SemConv): [`#/ontology`](https://steppe-integrations.github.io/holotopo/#/ontology) · [`ontology.md`](https://steppe-integrations.github.io/holotopo/ontology.md)
  - 1-Screen Textbook Index: [`#/handbook`](https://steppe-integrations.github.io/holotopo/#/handbook) · [`handbook.md`](https://steppe-integrations.github.io/holotopo/handbook.md)

---

## Why HoloTopo? (4 Visual Cues for Your Whole Workspace)

When a dozen repositories and AI coding agents are moving at once, terminal tabs and folder lists turn into noise. HoloTopo renders your local Git workspace as a calm 3D relief map built around four plain visual cues:

- **Height = Volume** — quiet repos stay low and flat; active changes, uncommitted files, and extra branches raise volume into taller hills.
- **Red = Alert tripped** — Sacred Red (`#e5484d`) is never decoration, firing only when a guardrail breaches, a lock stalls, or an error span fires.
- **Moving light = Collaboration & local interaction** — glowing arcs trace commits, agent handoffs, and native OpenTelemetry (`POST /v1/traces`) interactions between repos; click any arc for a 1-sentence reason or press `6` for full Trace Theatre.
- **Timeline = Review** — catch up like a video or snap straight to an event; hover a spike to beam a cyan locator onto the owning repo, or drag across 14 days.

Under the hood: 4-zone spatial layout (`Product Offering · Production Line ◀ | ▶ R&D Lab · Creative Space`), pure-stdlib TF-IDF + Jaccard similarity & copy-fork detection (`4`, `5`), Observe-by-default (`GIT_OPTIONAL_LOCKS=0`), Tier-A external read-only protection (`HTTP 403`), backend-enforced `3 AM` lock (`HTTP 423`), and isolated Tier-B quarantine clones with Tier-C git diff export.

---

## Under-60-Second Quickstart

**Zero `pip install`. Zero Node.js required to run locally.** Prebuilt `frontend/dist/` is checked in and served directly by Python 3.10+ stdlib.

```bash
git clone https://github.com/steppe-integrations/holotopo.git
cd holotopo

# 1. Optional: point git-ignored holotopo.local.json at your local repos
python3 holotopo.py setup

# 2. Launch the local HTTP API, OTLP receiver, and 3D cockpit on http://127.0.0.1:8896/
python3 holotopo.py
```

Skip `setup` to launch immediately against the deterministic 16-repo **Acme Software Factory** sandbox (`./sandbox/repos`).

---

## 7 Modular Capabilities (À La Carte)

Adopt everything at once or start with just the read-only 3D monitor. Use the **[Web Feature Builder](https://steppe-integrations.github.io/holotopo/#/builder)** or the matching headless CLI (`python3 holotopo.py builder`) to generate tailored requirements, `holotopo.manifest.json`, and copy-paste agent prompts.

| # | Module ID | Hotkey / Route | What It Adds |
|---|---|---|---|
| 1 | `core-topography` *(required)* | `1` `2` `3` `4` | Zero-pip Git collector (`GIT_OPTIONAL_LOCKS=0`), WebGL2 terrain + 2.5D fallback, 4 drapes, Microscope Rail, Activity River |
| 2 | `structural-similarity` | `4` `5` | Pure-stdlib TF-IDF + Jaccard similarity scoring, copy-fork detection (`>= 0.72`), glowing 3D arcs |
| 3 | `trace-theatre-otel` | `6` · `Space` · `←/→` | Native OTLP/HTTP JSON receiver (`POST /v1/traces`), SQLite WAL ring buffer, 3D comet replay & Playlist Rail |
| 4 | `safety-quarantine` | `3 AM` Toggle | Tier-A Read-Only (`HTTP 403`), backend `3 AM` Lock (`HTTP 423`), Tier-B isolated clone, Tier-C diff export, verdict supersession |
| 5 | `crew-progress-flow` | `Flow` Tab | Generic read-only JSON `progressFeed` adapter, 3D Crew Pawns, Tripartite Crew ↔ Workstream ↔ Repo SVG with orphan-blocker alerts |
| 6 | `broadcast-obs` | `?obs=1` | Chrome-stripped 16:9 broadcast overlay URLs (`?obs=1&drape=1`, `?obs=1&trace=1&speed=2`) for OBS & release captures |
| 7 | `self-tap-onboarding` | `/guide` · `/builder` | Plain-English `setup` wizard, interactive `/guide`, standalone offline `docs/GUIDE.html`, CLI + Web À La Carte configurator |

### Headless CLI Feature Builder

```bash
# List available presets & modules
python3 holotopo.py builder --list-modules

# Generate manifest + requirements + Big & Step-by-Step prompts for Claude Code
python3 holotopo.py builder \
  --preset agent-observability \
  --agent claude-code \
  --format all \
  --out ./holotopo-pack

# Or choose an exact module subset for Codex / Cursor / Hermes / Antigravity
python3 holotopo.py builder \
  --modules core-topography,trace-theatre-otel,safety-quarantine \
  --agent codex \
  --workspace ~/code \
  --format big-prompt
```

---

## Multi-Agent Onboarding

HoloTopo includes tailored copy-paste onboarding prompts for **Claude Code**, **Codex**, **Cursor**, **Hermes**, and **Antigravity**:

- Web interactive prompts: [`#/guide`](https://steppe-integrations.github.io/holotopo/#/guide) and [`#/builder`](https://steppe-integrations.github.io/holotopo/#/builder)
- Offline self-contained HTML: [`docs/GUIDE.html`](docs/GUIDE.html) (works directly over `file://`)
- Markdown playbooks: [`docs/AGENT-ONBOARDING.md`](docs/AGENT-ONBOARDING.md)

---

## Safety Posture & 3-Tier Quarantine

| Boundary | Behavior |
|---|---|
| **Observe by default** | All Git reads pass `GIT_OPTIONAL_LOCKS=0` and never take `.git/index.lock`. |
| **Tier-A Read-Only** | External workspaces outside `./sandbox/repos` reject direct mutation endpoints with `HTTP 403`. |
| **`3 AM` Lock** | Dims cockpit glare and enforces `HTTP 423 Locked` across every mutating backend endpoint while reads & OTLP ingest stay live. |
| **Tier-B Quarantine** | Clone a target repo into `./sandbox/quarantine/<repo>` to test fixes safely in complete isolation. |
| **Tier-C Diff Export** | Export a clean `git diff` + copyable apply recipe so you review and apply changes on your own terms. |

---

## Anonymized 14-Day Replay Dataset

The live browser demo at [`steppe-integrations.github.io/holotopo/#/demo`](https://steppe-integrations.github.io/holotopo/#/demo) runs 100% client-side with **zero backend API requests**. It replays 14 days of anonymized statistical topology rhythms projected onto the fictional 16-repository **Acme Software Factory** estate across 4 spatial zones — **West:** 3 Product Offering (`acme-storefront`, `acme-billing-api`, `acme-public-sdk`) + 4 Production Line (`acme-orchestrator`, `acme-build-line`, `acme-qa-gate`, `acme-telemetry-bus`); **East:** 5 R&D Lab (`rnd-drift-probe`, `rnd-telemetry-v2`, `rnd-prompt-forge`, `rnd-model-bench`, `rnd-chaos-sim`) + 4 Creative Space (`studio-shader-toy`, `studio-ui-sketch`, `studio-story-decks`, `studio-audio-synth`) — plus 6 fictional Factory Crew members (`Forge-Bot`, `Sentinel`, `Scout`, `Vesper`, `Kestrel`, `Lyra`). No real repository names, commit messages, file paths, authors, or source lines exist anywhere in the dataset. See [`frontend/public/demo-data/README.md`](frontend/public/demo-data/README.md) for methodology details.

---

## Documentation

- [`COLD-START.md`](COLD-START.md) — 2-minute contributor & agent orientation
- [`docs/UI-DISSECTION-V2.md`](docs/UI-DISSECTION-V2.md) — v2.0 UI audit, 3-Family zero-word affordances, 3-Tier Soft Unfold & `data-testid` contract
- [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) — System design, dual-surface SPA, WebGL2 engine & API map
- [`docs/CONTRACTS.md`](docs/CONTRACTS.md) — Runtime detection, routing, `HudState`, and Acme Software Factory dataset contracts
- [`docs/EXTENDING.md`](docs/EXTENDING.md) — OTLP/HTTP JSON & generic `progressFeed` JSON contracts, custom guardrails
- [`docs/AGENT-ONBOARDING.md`](docs/AGENT-ONBOARDING.md) — Playbooks for Claude Code, Codex, Cursor, Hermes, Antigravity
- [`docs/SELF-HOSTING.md`](docs/SELF-HOSTING.md) — Localhost, read-only LAN reverse proxy, GitHub Pages, and OBS overlays
- [`DECISIONS.md`](DECISIONS.md) — Architecture Decision Records (ADRs)
- [`CONTRIBUTING.md`](CONTRIBUTING.md) — Contribution workflow & verification gates

---

## Attribution & License

Released under the [Apache License 2.0](LICENSE) (see [NOTICE](NOTICE)).

Created by **[Derek Ciula](https://steppeintegrations.com/about/)** and published by **[Steppe Integrations](https://steppeintegrations.com)**.
