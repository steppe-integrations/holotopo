# Contributing to HoloTopo

Thank you for helping improve HoloTopo! This project is designed to stay lean, fast, calm, and safe to run against real local developer workspaces.

## Core Design Rules

Before opening a pull request, please make sure your changes preserve these invariants:

1. **Zero external Python dependencies:** Everything in `backend/`, `cli/`, `holotopo.py`, and `scripts/` must run on Python 3.10+ standard library only.
2. **Non-blocking Git probes:** Always pass `GIT_OPTIONAL_LOCKS=0` in the environment of any `git` subprocess call.
3. **Observe-by-default safety:** Never weaken Tier-A Read-Only enforcement (`HTTP 403` on external workspaces) or backend `3 AM` lock enforcement (`HTTP 423`).
4. **Honest degradation:** Never substitute `0` or fake `"ONLINE"` values when an upstream feed or endpoint is unreachable — surface explicit `OFFLINE` / `unknown` states.
5. **Sacred Red discipline:** Reserve `#e5484d` strictly for genuine faults, guardrail breaches, and span errors.
6. **Single-catalog parity:** If you add or change an à la carte module in `shared/modules_catalog.json`, verify both `cli/holotopo_builder.py` and `frontend/src/pages/BuilderPage.tsx` stay in sync.
7. **Zero local paths or secrets:** Never commit personal paths, LAN IPs, credentials, or private repository data.

## Local Development Setup

```bash
git clone https://github.com/steppe-integrations/holotopo.git
cd holotopo

# Backend + CLI tests (Python 3.10+ only)
npm run test:backend
npm run test:cli

# Frontend dev & build (Node.js 20+)
npm --prefix frontend ci
npm run build
```

If you edit frontend code and expect zero-Node local users to run `python3 holotopo.py` cleanly, rebuild `frontend/dist/` via `npm run build`.

## Verification Before Submitting a PR

Run the full verification suite and include exact pass/total counts in your pull request description:

```bash
npm run test:backend
npm run test:cli
npm run build
npm run test:e2e
python3 scripts/audit_zero_leak.py
```

## Reporting Issues & Proposing Adapters

- **Bug report:** Use the [Bug Report](.github/ISSUE_TEMPLATE/bug_report.yml) template with reproduction steps and OS/Python/browser details.
- **New adapter / telemetry format:** Use the [Adapter Request](.github/ISSUE_TEMPLATE/adapter_request.yml) template and describe the read-only JSON or OTLP payload shape.
- **Feature idea:** Use the [Feature Idea](.github/ISSUE_TEMPLATE/feature_idea.yml) template and explain which module (or new module) it fits into.
