# HoloTopo Agent Self-Grill Protocol (v2.0)

> **Purpose:** Teach any external AI agent (or chat model) how to interview the user and inspect their workspace *before* touching a single file — eliminating generic boilerplate and producing an exact, read-only, standards-aligned HoloTopo setup in under 3 minutes.

Choose the mode that matches your runtime:
- **Mode A · Recon + Auto-Tap** — Use when you have shell/filesystem access (Claude Code, Codex, Cursor, Hermes, Antigravity, Aider).
- **Mode B · Prompt Coach** — Use when you are a chat-only web model (Claude.ai, ChatGPT, Gemini Web) preparing a crisp prompt and manifest for the user.

---

## Mode A · Recon + Auto-Tap (Coding Agents with Shell Access)

### Phase 1 — Silent Local Recon (Do NOT Ask What You Can Inspect)
Before asking the user a single question, run read-only checks (`GIT_OPTIONAL_LOCKS=0` on all git probes; zero writes):

```bash
# 1. Runtime prerequisites (zero pip, zero Node required)
python3 --version && git --version

# 2. Discover local workspace structure (adjust root to user's active repos folder)
# Count immediate child repos, languages, and existing governance markers
ls -1
```

Inspect silently for:
1. **Repo count & layout:** How many Git repositories live under the user's workspace parent folder (typical sweet spot: 4–36)?
2. **Existing OpenTelemetry wiring:** Do any repos already import `@opentelemetry/*`, `opentelemetry-*`, or set `OTEL_EXPORTER_OTLP_*`?
3. **Existing Ontology / Governance markers:** Are `DECISIONS.md`, `CHARTER.md`, `SPEC.md`, `CONTRACT.md`, `AGENTS.md`, `registry.json`, or CI workflows already present?
4. **Port availability:** Is loopback `127.0.0.1:8896` free?
5. **Existing crew/status feed:** Does the user already serve a JSON progress/status feed for multi-agent workstreams?

Report a crisp 3-line summary of what you observed so the user sees you did your homework.

### Phase 2 — Focused Self-Grill (Ask ONLY 3–5 Unresolved Intent Questions)
Never dump a 15-question survey. Ask ONLY the questions that recon could not answer, offering a `(Recommended)` default for each:

1. **Workspace Boundary & Safety Tier:**
   - *"I found `<N>` Git repos under `<dir>`. Should HoloTopo monitor `<dir>` in strict **Tier-A Read-Only Observe** mode (`0` writes to your repos, recommended), or start with the bundled 16-repo Acme Software Factory sandbox first?"*
2. **OpenTelemetry (`/otel`) Wiring Timing:**
   - *"Do you want Git-only 3D topography first (zero code edits, recommended for minute 1), or also wire standard OTLP/HTTP JSON (`POST http://127.0.0.1:8896/v1/traces`) from `<detected-service>` right now?"*
3. **Ontology (`/ontology`) Guardrails & Markers:**
   - *"Keep the standard 6 guardrails (branch cap `<= 3`, artifact hygiene, license/ignore, tier header, CI/tests, trunk freshness) + 7 practice-to-ontology rules, or add custom marker filenames for your org?"*
4. **Optional Modules (Check only what solves a real pain point):**
   - `structural-similarity` (`5 Links` TF-IDF copy-fork arcs)
   - `crew-progress-flow` (generic read-only JSON `progressFeed` + Tripartite Flow SVG)
   - `broadcast-obs` (`?obs=1` clean 16:9 video/OBS overlay)
5. **Verification Bar:**
   - *"To call this done: should I leave HoloTopo running locally on `http://127.0.0.1:8896/` and hand you a 1-screen Form/Setup/Substance receipt, or also test one live OTLP trace hop in Key 6 Trace Theatre?"*

### Phase 3 — Minimal Scoped Self-Tap & Read-Only Verification
Only after the user confirms their choices:

1. Clone `https://github.com/steppe-integrations/holotopo.git` into a clean directory (never inside one of their existing repos).
2. Generate the tailored manifest and module pack using the headless CLI:
   ```bash
   python3 holotopo.py builder \
     --modules <confirmed-comma-separated-modules> \
     --workspace <confirmed-workspace-path> \
     --port <confirmed-port> \
     --format manifest \
     --out ./holotopo.local.json
   ```
   *(Never modify tracked `holotopo.manifest.json`. Keep `holotopo.local.json` git-ignored.)*
3. Launch the single-process zero-Node runtime:
   ```bash
   python3 holotopo.py --manifest ./holotopo.local.json
   ```
4. Verify Form / Setup / Substance before reporting done:
   - **Form:** `git status --short` in both HoloTopo and the user's repos is unchanged (`0` unexpected writes).
   - **Setup:** `GET http://127.0.0.1:<port>/api/health` returns `200 OK` with `"readOnlyExternal": true` (for external workspaces) and expected `modules` flags.
   - **Substance:** `GET http://127.0.0.1:<port>/api/state` returns the expected repo count; if OTLP was enabled, send one smoke span from `https://steppe-integrations.github.io/holotopo/otel.md` and confirm `GET /api/otel/traces` records it.
5. Return the live local URL (`http://127.0.0.1:<port>/`), the exact 1-line stop/rollback command, and the unfiltered verification table.

---

## Mode B · Prompt Coach (Chat-Only Web Models)

If you do NOT have shell access (e.g., Claude.ai, ChatGPT, Gemini Web), act as a concise architectural interviewer:

1. **Tell the user in 1 sentence:** *"I'll ask 5 quick questions (one at a time, with recommended defaults) and then generate a tailored `holotopo.local.json` and a copy-paste prompt for your coding agent."*
2. **Ask these 5 branching questions one at a time** (skip any the user already answered):
   - **Q1 (Estate Shape):** Roughly how many Git repos are you juggling, and what's the #1 blind spot right now (dirty/branch sprawl, copy-forks, agent/service traces, or unclear repo governance)?
   - **Q2 (Safety Posture):** Start strictly Read-Only (`Observe` + `3 AM` `HTTP 423` lock, recommended), or also enable Tier-B isolated Quarantine clones for diff-based cleanup?
   - **Q3 (Standards Extensions):** Which standard extensions matter on Day 1 — **OTel** (`POST /v1/traces` OTLP/HTTP JSON), **Ontology** (guardrails + practice-to-ontology mapping), **both**, or **Git topography only**?
   - **Q4 (Extras):** Do you want a generic read-only Crew Progress Feed JSON adapter, `?obs=1` 16:9 broadcast overlay URLs, or neither?
   - **Q5 (Target Execution Tool):** Where will you run the output — **Claude Code**, **Codex**, **Cursor**, **Hermes**, **Antigravity**, or **manual terminal**?
3. **Output Deliverable (Exact 3 Blocks):**
   - **Block 1:** Tailored `python3 holotopo.py builder ...` CLI command matching their exact answers.
   - **Block 2:** Tailored `holotopo.local.json` snippet (preserving `Observe` default and git-ignored path).
   - **Block 3:** One concise, copy-pasteable full-send prompt for their target tool that cites `https://steppe-integrations.github.io/holotopo/otel.md` and `https://steppe-integrations.github.io/holotopo/ontology.md` only for the extensions they selected.

---

## Companion 1-Screen Standard Specs

- Field Guide & v2.0 3-Tier Soft Unfold: https://steppe-integrations.github.io/holotopo/field-guide.md
- Visual Grammar & Customization Dictionary: https://steppe-integrations.github.io/holotopo/visual-grammar.md
- OpenTelemetry OTLP/HTTP JSON Spec: https://steppe-integrations.github.io/holotopo/otel.md
- Practice -> Ontology Standard Spec: https://steppe-integrations.github.io/holotopo/ontology.md
- 1-Screen Textbook Index: https://steppe-integrations.github.io/holotopo/handbook.md
- Full Agent Index: https://steppe-integrations.github.io/holotopo/llms.txt
