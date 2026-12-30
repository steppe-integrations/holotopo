# HoloTopo 14-Day Anonymized Statistical Topology Replay Dataset

This directory contains the static 14-day historical replay dataset powering HoloTopo's public GitHub Pages and static-preview 3D Cockpit demo (`Northwind Mesh`).

## Methodology

To make the public 3D demo behave like a real multi-repository engineering estate — with heavy-tailed commit bursts, dirty-file waves, branch build-up, cross-repo co-activity, and periodic incidents — this dataset was generated through a strict **numeric-shape-only projection pipeline**:

1. **Aggregate Numeric Shape Extraction (Offline & Out-of-Repo):**
   - Sixteen active git repositories were sampled read-only (`GIT_OPTIONAL_LOCKS=0`) strictly for **anonymous aggregate numeric signals**:
     - Daily commit curves over a 14-day window
     - Commit inter-arrival intervals, burstiness coefficients, and UTC hour-of-day weights
     - Cross-repo co-activity timings (pairs committing within a 60-minute window)
     - Current dirty, staged, untracked, worktree, and branch counts
     - Relative tracked file, documentation file, code file, and extension ratios
   - **Zero identifying strings were extracted or retained:** no real repository names, commit messages, authors, email addresses, branch names, file paths, SHAs, or source code lines ever leave the local machine or enter this repository.
2. **Deterministic Projection onto `Northwind Mesh`:**
   - The 16 anonymous numeric donor curves were mapped deterministically onto the canonical fictional 16-repo estate:
     - **West — `GOVERNED CORE` (7 repos):** `atlas-kernel`, `ledger-api`, `mesh-router`, `schema-guard`, `trace-ingest`, `policy-engine`, `edge-gateway`
     - **East — `EXPLORATORY R&D` (9 repos):** `shader-bench`, `synth-planner`, `drift-probe`, `vector-lab`, `pulse-sim`, `terrain-exp`, `graph-sketch`, `replay-forge`, `signal-weave`
   - **Fictional Crew (6):** `Astra`, `Kestrel`, `Rowan`, `Bram`, `Talia`, `Nori`
   - All commit SHAs, OpenTelemetry `traceId` / `spanId` identifiers, commit descriptions, workstream checklists, and verdict records are 100% synthetic.
3. **Zero-Leak Verification Gate:**
   - Every file under `demo-data/` is verified by `scripts/audit_zero_leak.py` to guarantee zero local paths, zero private hostnames or LAN IPs, zero credentials, zero personal emails, and zero real repository names.

## Files

- `timeline.json`: `DemoTimelineManifest` index covering `Day 01` (`2026-12-16`) through `Day 14` (`2026-12-29`).
- `days/day-01.json` .. `days/day-14.json`: Complete, self-contained `HudState` snapshots normalized identically to the live local backend (`/api/state`).
  - **Default landing day:** `Day 14` (`dayIndex: 13`), showcasing 3 genuine Sacred Red incident peaks (`drift-probe`, `policy-engine`, `atlas-kernel`), 1 structural copy-fork pair (`trace-ingest <-> replay-forge` at `0.78`), 6 crew pawns, 6 workstreams with 1 orphan-blocked workstream, and 56 chronological Trace Theatre hops across commits, milestones, OTLP traces, and crew check-ins.
  - **Scrubbing Days 01–14** smoothly evolves elevations, dirty-file stacks, branch counts, fault peaks (Days 6–7, Day 9, Days 13–14), snapshots, verdicts, and Lap progress in real time with zero backend calls.
