# HoloTopo 14-Day Anonymized Statistical Topology Replay Dataset

This directory contains the static 14-day historical replay dataset powering HoloTopo's public GitHub Pages and static-preview 3D Cockpit demo (**Acme Software Factory**).

## Methodology

To make the public 3D demo behave like a real multi-repository software factory — with heavy-tailed commit bursts, dirty-file waves, branch build-up, cross-repo co-activity, and periodic incidents — this dataset was generated through a strict **numeric-shape-only projection pipeline**:

1. **Aggregate Numeric Shape Extraction (Offline & Out-of-Repo):**
   - Sixteen active git repositories were sampled read-only (`GIT_OPTIONAL_LOCKS=0`) strictly for **anonymous aggregate numeric signals**:
     - Daily commit curves over a 14-day window
     - Commit inter-arrival intervals, burstiness coefficients, and UTC hour-of-day weights
     - Cross-repo co-activity timings (pairs committing within a 60-minute window)
     - Current dirty, staged, untracked, worktree, and branch counts
     - Relative tracked file, documentation file, code file, and extension ratios
   - **Zero identifying strings were extracted or retained:** no real repository names, commit messages, authors, email addresses, branch names, file paths, SHAs, or source code lines ever leave the local machine or enter this repository.
2. **Deterministic Projection onto `Acme Software Factory` (4 Spatial Zones):**
   - The 16 anonymous numeric donor curves were mapped deterministically onto the canonical fictional 16-repo estate (`PRODUCT OFFERING · PRODUCTION LINE ◀ | ▶ R&D LAB · CREATIVE SPACE`):
     - **West — `Product Offering` (`product_offering`, 3 repos):** `acme-storefront`, `acme-billing-api`, `acme-public-sdk`
     - **West — `Production Line` (`production_line`, 4 repos):** `acme-orchestrator`, `acme-build-line`, `acme-qa-gate`, `acme-telemetry-bus`
     - **East — `R&D Lab` (`rnd_lab`, 5 repos):** `rnd-drift-probe`, `rnd-telemetry-v2`, `rnd-prompt-forge`, `rnd-model-bench`, `rnd-chaos-sim`
     - **East — `Creative Space` (`creative_space`, 4 repos):** `studio-shader-toy`, `studio-ui-sketch`, `studio-story-decks`, `studio-audio-synth`
   - **Factory Crew (6):** `Forge-Bot` (Line Builder), `Sentinel` (QA Gatekeeper), `Scout` (R&D Researcher), `Vesper` (Product UI), `Kestrel` (SDK Contracts), `Lyra` (Creative Studio)
   - All commit SHAs, OpenTelemetry `traceId` / `spanId` identifiers, commit descriptions, workstream checklists, and verdict records are 100% synthetic.
3. **Zero-Leak Verification Gate:**
   - Every file under `demo-data/` is verified by `scripts/audit_zero_leak.py` to guarantee zero local paths, zero private hostnames or LAN IPs, zero credentials, zero personal emails, and zero real repository names.

## Files

- `timeline.json`: `DemoTimelineManifest` index covering `Day 01` (`2026-12-16`) through `Day 14` (`2026-12-29`), including a `focusRepoId` beacon target for every day.
- `days/day-01.json` .. `days/day-14.json`: Complete, self-contained `HudState` snapshots normalized identically to the live local backend (`/api/state`).
  - **Default landing day:** `Day 14` (`dayIndex: 13`, `92%` factory health), showcasing 3 genuine Sacred Red incident peaks (`acme-qa-gate`, `rnd-drift-probe`, `acme-build-line`), 2 active faults (`policy_drift`, `stale_lease`), 1 cross-meridian structural copy-fork (`rnd-telemetry-v2 <-> acme-telemetry-bus` at `0.78`), 6 crew pawns across all 4 zones, 6 workstreams with 1 orphan-blocked workstream on `rnd-drift-probe`, and 56 chronological Trace Theatre hops across commits, milestones, OTLP traces, and crew check-ins.
  - **Scrubbing Days 01–14** smoothly evolves elevations, dirty-file stacks, branch counts, fault peaks (Day 06 `rnd-drift-probe`, Day 09 `acme-telemetry-bus`, Day 14 `acme-qa-gate`), snapshots, verdicts, and Lap progress in real time with zero backend calls.
