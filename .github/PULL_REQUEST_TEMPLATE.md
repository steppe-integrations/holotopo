## Summary

<!-- Explain what changed and why. -->

## Verification Receipts

Include unfiltered pass/total counts:

- [ ] `npm run test:backend` — `X / X passed`
- [ ] `npm run test:cli` — `X / X passed`
- [ ] `npm run build` — `0 TypeScript errors`
- [ ] `npm run test:e2e` — `X / X passed`
- [ ] `python3 scripts/audit_zero_leak.py` — `0 findings`

## Invariants Checklist

- [ ] Zero external `pip` dependencies added to `backend/` or `cli/`
- [ ] Every `git` subprocess sets `GIT_OPTIONAL_LOCKS=0`
- [ ] Tier-A Read-Only (`HTTP 403`) and `3 AM` Lock (`HTTP 423`) enforcement preserved
- [ ] Sacred Red (`#e5484d`) remains strictly reserved for real faults, breaches, and span errors
- [ ] `shared/modules_catalog.json`, `cli/holotopo_builder.py`, and `BuilderPage.tsx` remain in sync (if modules changed)
- [ ] No private paths, secrets, LAN IPs, or personal identifiers included
