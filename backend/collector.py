"""Read-only Git + filesystem collector, Practice-to-Ontology detector, Assessor, and Spatial Topography assembler.

Operates dynamically from holotopo.manifest.json with zero hardcoded repository names.
All git commands run strictly read-only with GIT_OPTIONAL_LOCKS=0.
"""

from __future__ import annotations

import fnmatch
import os
import re
import subprocess
from datetime import datetime, timezone
from pathlib import Path, PurePosixPath
from typing import Any

from .assessment import assess_repository, build_assessment_summary
from .manifest import ManifestConfig
from .progress_feed import empty_repo_crew
from .similarity import (
    FACTORY_ZONE_LABELS,
    SKIP_SCAN_DIR_PARTS,
    classify_factory_zone,
    enrich_with_similarity_and_layout,
)

DOC_EXTENSIONS = frozenset({".md", ".rst", ".adoc"})
CODE_EXTENSIONS = frozenset(
    {
        ".py",
        ".ts",
        ".tsx",
        ".js",
        ".jsx",
        ".mjs",
        ".cjs",
        ".sh",
        ".cs",
        ".go",
        ".rs",
        ".java",
        ".c",
        ".cpp",
        ".h",
        ".sql",
    }
)

MAX_SCAN_BYTES = 256 * 1024
MAX_EVIDENCE_PER_RULE_REPO = 5

TIER_LINE_RE = re.compile(
    r"Tier\s*:\**\s*`?\s*(T[0-3]|Superseded)(?:\s*\(\s*target\s*:\s*(T[0-3])\s*\))?",
    re.IGNORECASE,
)
CANONICAL_SLUG_RE = re.compile(r'["\']?canonical_slug["\']?\s*[:=]\s*["\'`]?([A-Za-z0-9._-]+)')
DISPLAY_NAME_RE = re.compile(r'["\']?display_name["\']?\s*[:=]\s*["\'`]?([^"\'`\n,}]+)')
LINEAGE_PARENT_RE = re.compile(r'["\']?lineage_parent["\']?\s*[:=]\s*["\'`]?([A-Za-z0-9._-]+)')
MILESTONE_MSG_RE = re.compile(
    r"^(?:M\d+\b|ADR-\d+\b|feat(?:\([^)]+\))?:|release(?:\([^)]+\))?:)", re.IGNORECASE
)


def _run_git_readonly(repo_dir: Path, args: list[str]) -> tuple[int, str]:
    env = {
        "PATH": os.environ.get("PATH", "/usr/bin:/bin"),
        "TZ": "UTC",
        "GIT_OPTIONAL_LOCKS": "0",
        "GIT_CONFIG_NOSYSTEM": "1",
        "GIT_CONFIG_GLOBAL": "/dev/null",
        "GIT_TERMINAL_PROMPT": "0",
    }
    proc = subprocess.run(
        ["git", *args],
        cwd=str(repo_dir),
        env=env,
        capture_output=True,
        text=True,
        check=False,
    )
    return proc.returncode, proc.stdout


def _matches_forbidden(rel_path: str, pattern: str) -> bool:
    posix = rel_path.replace("\\", "/")
    if pattern.endswith("/"):
        seg = pattern.strip("/")
        parts = posix.split("/")
        return seg in parts[:-1] or posix.startswith(pattern.lstrip("/"))
    if any(ch in pattern for ch in "*?["):
        return fnmatch.fnmatch(posix, pattern) or fnmatch.fnmatch(
            PurePosixPath(posix).name, pattern
        )
    return posix == pattern or PurePosixPath(posix).name == pattern


def _matches_glob(rel_path: str, glob_pattern: str) -> bool:
    posix = rel_path.replace("\\", "/")
    pure = PurePosixPath(posix)
    if pure.match(glob_pattern):
        return True
    if glob_pattern.startswith("**/"):
        stripped = glob_pattern[3:]
        if pure.match(stripped) or fnmatch.fnmatch(posix, stripped):
            return True
    return fnmatch.fnmatch(posix, glob_pattern)


def _is_vendor_path(rel_path: str) -> bool:
    parts = PurePosixPath(rel_path.replace("\\", "/")).parts
    return any(part in SKIP_SCAN_DIR_PARTS for part in parts)


def _read_text_safe(file_path: Path) -> str | None:
    try:
        if not file_path.is_file():
            return None
        if file_path.stat().st_size > MAX_SCAN_BYTES:
            return None
        raw = file_path.read_bytes()
        if b"\x00" in raw:
            return None
        return raw.decode("utf-8", errors="replace")
    except OSError:
        return None


def _parse_tier_info(readme_text: str, tier_pattern: str) -> tuple[str, str | None, str, bool]:
    """Return (tier, target_tier, tier_label, declared)."""
    if not readme_text:
        return "Undeclared", None, "Undeclared", False

    declared = bool(re.search(tier_pattern, readme_text))
    line_match = TIER_LINE_RE.search(readme_text)
    if line_match:
        tier_raw = line_match.group(1)
        tier = "Superseded" if tier_raw.lower() == "superseded" else tier_raw.upper()
        target = line_match.group(2).upper() if line_match.group(2) else None
        label = f"{tier} -> {target}" if target else tier
        return tier, target, label, True

    if declared:
        fallback = re.search(tier_pattern, readme_text)
        token = fallback.group(0) if fallback else "Declared"
        tier = "Superseded" if token.lower() == "superseded" else token.upper()
        return tier, None, tier, True

    return "Undeclared", None, "Undeclared", False


def _has_ci_or_tests(tracked_files: list[str]) -> tuple[bool, list[str]]:
    evidence: list[str] = []
    for rel in tracked_files:
        if _is_vendor_path(rel):
            continue
        posix = rel.replace("\\", "/")
        lower = posix.lower()
        name = PurePosixPath(lower).name
        if (
            (
                lower.startswith(".github/workflows/")
                and (lower.endswith(".yml") or lower.endswith(".yaml"))
            )
            or lower in (".gitlab-ci.yml", ".circleci/config.yml")
        ):
            evidence.append(posix)
        elif (
            lower.startswith("tests/")
            or lower.startswith("test/")
            or "/tests/" in lower
            or "/test/" in lower
            or name.startswith("test_")
            or name.endswith("_test.py")
            or ".test." in name
            or ".spec." in name
        ):
            if name != "__init__.py":
                evidence.append(posix)
    return len(evidence) > 0, evidence[:5]


def _extract_metadata(
    repo_dir: Path,
    repo_id: str,
    tracked_files: list[str],
    readme_text: str,
) -> tuple[str, str, list[str]]:
    canonical_slug = repo_id
    display_name = repo_id
    lineage_parents: list[str] = []

    if readme_text:
        for line in readme_text.splitlines():
            stripped = line.strip()
            if stripped.startswith("# "):
                display_name = stripped[2:].strip()
                break

    scan_candidates: list[str] = []
    for rel in tracked_files:
        if _is_vendor_path(rel):
            continue
        lower = rel.lower()
        if (
            lower == "readme.md"
            or lower.endswith(".json")
            or lower.endswith(".md")
            or "/" not in rel
        ):
            scan_candidates.append(rel)

    for rel in scan_candidates:
        text = readme_text if rel.lower() == "readme.md" else _read_text_safe(repo_dir / rel)
        if not text:
            continue
        slug_match = CANONICAL_SLUG_RE.search(text)
        if slug_match and canonical_slug == repo_id:
            canonical_slug = slug_match.group(1).strip()
        name_match = DISPLAY_NAME_RE.search(text)
        if name_match:
            candidate_name = name_match.group(1).strip().strip("`")
            if candidate_name:
                display_name = candidate_name
        for parent_match in LINEAGE_PARENT_RE.finditer(text):
            parent = parent_match.group(1).strip()
            if parent and parent != repo_id and parent not in lineage_parents:
                lineage_parents.append(parent)

    return canonical_slug, display_name, lineage_parents


def _scan_practice_rules(
    repo_dir: Path,
    tracked_files: list[str],
    rules: list[dict[str, Any]],
) -> list[dict[str, Any]]:
    matched_rules: list[dict[str, Any]] = []
    file_cache: dict[str, list[str] | None] = {}
    clean_files = [rel for rel in tracked_files if not _is_vendor_path(rel)]

    for rule in rules:
        globs = [str(g) for g in rule.get("fileGlobs", [])]
        raw_patterns = [str(p) for p in rule.get("patterns", [])]
        compiled = [(p, re.compile(p)) for p in raw_patterns]

        evidence: list[dict[str, Any]] = []
        seen_locations: set[tuple[str, int]] = set()

        for rel in clean_files:
            if not any(_matches_glob(rel, g) for g in globs):
                continue
            if rel not in file_cache:
                text = _read_text_safe(repo_dir / rel)
                file_cache[rel] = text.splitlines() if text is not None else None
            lines = file_cache[rel]
            if not lines:
                continue

            for idx, line in enumerate(lines, start=1):
                for pat_str, regex in compiled:
                    if regex.search(line):
                        loc = (rel, idx)
                        if loc not in seen_locations:
                            seen_locations.add(loc)
                            evidence.append(
                                {
                                    "file": rel,
                                    "line": idx,
                                    "snippet": line.strip()[:140],
                                    "pattern": pat_str,
                                }
                            )
                        break
                if len(evidence) >= MAX_EVIDENCE_PER_RULE_REPO:
                    break
            if len(evidence) >= MAX_EVIDENCE_PER_RULE_REPO:
                break

        if evidence:
            matched_rules.append(
                {
                    "ruleId": str(rule["id"]),
                    "intuitivePractice": str(rule.get("intuitivePractice", "")),
                    "ontologyAxis": str(rule.get("ontologyAxis", "")),
                    "formalTerm": str(rule.get("formalTerm", "")),
                    "nextAction": str(rule.get("nextAction", "")),
                    "evidence": evidence,
                }
            )

    return matched_rules


def _collect_single_repo(
    repo_dir: Path,
    config: ManifestConfig,
    now_ts: float,
    repo_faults: list[dict[str, Any]],
    repo_otel: dict[str, Any] | None = None,
    repo_crew: dict[str, Any] | None = None,
) -> tuple[dict[str, Any], list[str], list[str]]:
    repo_id = repo_dir.name

    rc_head, out_head = _run_git_readonly(repo_dir, ["rev-parse", "--abbrev-ref", "HEAD"])
    current_branch = out_head.strip() if rc_head == 0 and out_head.strip() else "HEAD"

    guardrail_by_id = {str(g["id"]): g for g in config.guardrails}
    branch_rule = guardrail_by_id.get("branch_cap", {})
    max_branches = int(branch_rule.get("maxBranches", 3))
    stale_days = int(branch_rule.get("staleDays", 14))

    rc_refs, out_refs = _run_git_readonly(
        repo_dir,
        ["for-each-ref", "--format=%(refname:short)|%(committerdate:unix)|%(HEAD)", "refs/heads"],
    )
    branches: list[dict[str, Any]] = []
    if rc_refs == 0:
        for line in out_refs.splitlines():
            if not line.strip():
                continue
            parts = line.split("|")
            if len(parts) < 3:
                continue
            b_name = parts[0].strip()
            try:
                c_ts = int(parts[1].strip())
            except ValueError:
                c_ts = int(now_ts)
            is_cur = parts[2].strip() == "*"
            age_days = round(max(0.0, (now_ts - c_ts) / 86400.0), 1)
            branches.append(
                {
                    "name": b_name,
                    "isCurrent": is_cur,
                    "isDefault": False,
                    "commitTimestamp": c_ts,
                    "lastCommitAt": datetime.fromtimestamp(c_ts, tz=timezone.utc).strftime(
                        "%Y-%m-%dT%H:%M:%SZ"
                    ),
                    "ageDays": age_days,
                    "isStale": age_days > stale_days,
                }
            )

    branch_names = {b["name"] for b in branches}
    non_standard_default = False
    if "main" in branch_names:
        default_branch = "main"
    elif "master" in branch_names:
        default_branch = "master"
    else:
        default_branch = current_branch
        non_standard_default = bool(branch_names)

    main_age_days: float | None = None
    for b in branches:
        if b["name"] == default_branch:
            b["isDefault"] = True
            main_age_days = b["ageDays"]

    branches.sort(
        key=lambda item: (not item["isCurrent"], not item["isDefault"], item["ageDays"], item["name"])
    )
    branch_count = len(branches)
    stale_branch_count = sum(1 for b in branches if b["isStale"] and not b["isDefault"])

    rc_wt, out_wt = _run_git_readonly(repo_dir, ["worktree", "list", "--porcelain"])
    total_worktrees = (
        sum(1 for line in out_wt.splitlines() if line.startswith("worktree "))
        if rc_wt == 0
        else 1
    )
    worktree_count = max(0, total_worktrees - 1)

    rc_cnt, out_cnt = _run_git_readonly(repo_dir, ["rev-list", "--count", "--all"])
    commit_count = int(out_cnt.strip()) if rc_cnt == 0 and out_cnt.strip().isdigit() else 0

    rc_log, out_log = _run_git_readonly(
        repo_dir,
        ["log", "--all", "--date-order", "--format=%h|%ct|%s"],
    )
    distinct_days: set[str] = set()
    recent_commits: list[dict[str, Any]] = []
    commits_last_24h = 0
    commits_last_7d = 0
    milestone_count = 0

    if rc_log == 0:
        for line in out_log.splitlines():
            if not line.strip():
                continue
            parts = line.split("|", 2)
            if len(parts) < 3:
                continue
            sha = parts[0].strip()
            try:
                ts = int(parts[1].strip())
            except ValueError:
                continue
            msg = parts[2].strip()
            dt = datetime.fromtimestamp(ts, tz=timezone.utc)
            distinct_days.add(dt.strftime("%Y-%m-%d"))
            age_hours = round(max(0.0, (now_ts - ts) / 3600.0), 1)
            is_ms = bool(MILESTONE_MSG_RE.search(msg))
            if is_ms:
                milestone_count += 1
            if age_hours <= 24.0:
                commits_last_24h += 1
            if age_hours <= 168.0:
                commits_last_7d += 1
            if len(recent_commits) < 12:
                recent_commits.append(
                    {
                        "sha": sha,
                        "timestamp": dt.strftime("%Y-%m-%dT%H:%M:%SZ"),
                        "ageHours": age_hours,
                        "message": msg[:140],
                        "isMilestone": is_ms,
                    }
                )
    session_count = len(distinct_days)

    staging_ahead_of_prod: int | None = None
    if "staging" in branch_names and "prod" in branch_names:
        rc_ahead, out_ahead = _run_git_readonly(repo_dir, ["rev-list", "--count", "prod..staging"])
        if rc_ahead == 0 and out_ahead.strip().isdigit():
            staging_ahead_of_prod = int(out_ahead.strip())

    unpushed_commits = 0
    rc_up, out_up = _run_git_readonly(repo_dir, ["rev-list", "--count", "@{u}..HEAD"])
    if rc_up == 0 and out_up.strip().isdigit():
        unpushed_commits = int(out_up.strip())
    elif current_branch != default_branch and default_branch in branch_names:
        rc_loc, out_loc = _run_git_readonly(
            repo_dir, ["rev-list", "--count", f"{default_branch}..HEAD"]
        )
        if rc_loc == 0 and out_loc.strip().isdigit():
            unpushed_commits = int(out_loc.strip())
    elif staging_ahead_of_prod is not None and staging_ahead_of_prod > 0:
        unpushed_commits = staging_ahead_of_prod

    rc_ls, out_ls = _run_git_readonly(repo_dir, ["ls-files"])
    tracked_files = (
        [line.strip() for line in out_ls.splitlines() if line.strip()] if rc_ls == 0 else []
    )

    rc_st, out_st = _run_git_readonly(repo_dir, ["status", "--porcelain"])
    dirty_lines = [line for line in out_st.splitlines() if line.strip()] if rc_st == 0 else []
    dirty_files = len(dirty_lines)
    untracked_files = sum(1 for line in dirty_lines if line.startswith("??"))
    staged_files = sum(1 for line in dirty_lines if len(line) >= 2 and line[0] not in (" ", "?"))

    non_vendor_files = [f for f in tracked_files if not _is_vendor_path(f)]
    doc_files = sum(1 for f in non_vendor_files if PurePosixPath(f).suffix.lower() in DOC_EXTENSIONS)
    code_files = sum(
        1 for f in non_vendor_files if PurePosixPath(f).suffix.lower() in CODE_EXTENSIONS
    )
    if code_files > 0:
        doc_to_code_ratio = round(doc_files / code_files, 2)
    else:
        doc_to_code_ratio = float(doc_files) if doc_files > 0 else 0.0

    readme_path = repo_dir / "README.md"
    if not readme_path.is_file():
        for candidate in repo_dir.iterdir():
            if candidate.is_file() and candidate.name.lower() == "readme.md":
                readme_path = candidate
                break
    readme_text = _read_text_safe(readme_path) or ""

    tier_rule = guardrail_by_id.get("tier_declared", {})
    tier_pattern = str(tier_rule.get("tierHeaderPattern", r"\bT[0-3]\b|Superseded"))
    tier, target_tier, tier_label, tier_declared = _parse_tier_info(readme_text, tier_pattern)
    canonical_slug, display_name, lineage_parents = _extract_metadata(
        repo_dir, repo_id, tracked_files, readme_text
    )

    guardrail_results: list[dict[str, Any]] = []
    hygiene_offenders: list[str] = []

    for rule in config.guardrails:
        gid = str(rule["id"])
        label = str(rule.get("label", gid))
        remediation = str(rule.get("remediationAction", ""))
        passed = False
        critical = gid in ("branch_cap", "hygiene_clean")
        detail = ""

        if gid == "branch_cap":
            rule_max = int(rule.get("maxBranches", max_branches))
            passed = branch_count <= rule_max
            detail = f"{branch_count}/{rule_max} branches ({stale_branch_count} stale >{stale_days}d)"
        elif gid == "hygiene_clean":
            forbidden = [str(p) for p in rule.get("forbiddenPatterns", [])]
            hygiene_offenders = [
                f for f in tracked_files if any(_matches_forbidden(f, pat) for pat in forbidden)
            ]
            passed = len(hygiene_offenders) == 0
            if passed:
                detail = "Zero forbidden tracked artifacts"
            else:
                preview = ", ".join(hygiene_offenders[:5])
                extra = (
                    f" (+{len(hygiene_offenders) - 5} more)"
                    if len(hygiene_offenders) > 5
                    else ""
                )
                detail = f"Tracked forbidden artifacts ({len(hygiene_offenders)}): {preview}{extra}"
        elif gid == "repo_essentials":
            req_files = [str(r) for r in rule.get("requiredFiles", [".gitignore", "LICENSE"])]
            missing = [r for r in req_files if not (repo_dir / r).is_file()]
            passed = len(missing) == 0
            detail = (
                f"Present: {', '.join(req_files)}"
                if passed
                else f"Missing: {', '.join(missing)}"
            )
        elif gid == "tier_declared":
            passed = tier_declared
            detail = (
                f"Declared {tier_label} in README.md"
                if passed
                else "No T0-T3 or Superseded tier header in README.md"
            )
        elif gid == "ci_or_tests":
            passed, ci_evidence = _has_ci_or_tests(tracked_files)
            detail = (
                f"Verified via {', '.join(ci_evidence[:2])}"
                if passed
                else "No CI workflow or test suite detected"
            )
        elif gid == "trunk_freshness":
            max_dormant = int(rule.get("maxDormantDays", 14))
            passed = main_age_days is not None and main_age_days <= max_dormant
            drift_note = (
                f" [non-standard default branch '{default_branch}']"
                if non_standard_default
                else ""
            )
            if main_age_days is None:
                detail = f"Trunk '{default_branch}' age unavailable{drift_note}"
            elif passed:
                detail = f"{default_branch} updated {main_age_days}d ago (<= {max_dormant}d){drift_note}"
            else:
                detail = f"{default_branch} dormant {main_age_days}d (> {max_dormant}d){drift_note}"
        else:
            passed = True
            detail = "Custom guardrail registered"

        status = "pass" if passed else ("breach" if critical else "warn")
        guardrail_results.append(
            {
                "id": gid,
                "label": label,
                "passed": passed,
                "status": status,
                "critical": critical,
                "remediationAction": remediation,
                "detail": detail,
                "description": str(rule.get("description", "")),
            }
        )

    passing_guardrails = sum(1 for g in guardrail_results if g["passed"])
    total_guardrails = len(guardrail_results)
    failed_guardrails = total_guardrails - passing_guardrails
    health_pct = round(100 * passing_guardrails / total_guardrails) if total_guardrails > 0 else 0

    critical_fails = sum(1 for g in guardrail_results if not g["passed"] and g["critical"])
    warn_fails = sum(1 for g in guardrail_results if not g["passed"] and not g["critical"])
    active_faults = [f for f in repo_faults if f.get("status") == "active"]

    otel_stats = dict(
        repo_otel
        or {
            "spanCount": 0,
            "errorCount": 0,
            "p95DurationMs": 0.0,
            "lastSpanAt": None,
            "latestTraceId": None,
        }
    )
    otel_error_count = int(otel_stats.get("errorCount", 0))

    has_critical_breach = (
        critical_fails > 0 or len(active_faults) > 0 or otel_error_count > 0
    )

    risk_score = min(
        100,
        len(active_faults) * 35
        + min(30, otel_error_count * 15)
        + critical_fails * 25
        + warn_fails * 12
        + (5 if dirty_files > 0 else 0),
    )

    practice_evidence = _scan_practice_rules(
        repo_dir, tracked_files, config.practice_ontology_rules
    )

    assessment = assess_repository(repo_dir)

    # Spatial Governance & Ontology Markers
    ontology_marker_defs = config.topography["ontologyMarkers"]
    file_markers = [m for m in ontology_marker_defs if (repo_dir / m).is_file()]
    governance_markers = list(file_markers)
    if (repo_dir / "LICENSE").is_file():
        governance_markers.append("LICENSE")
    for p in practice_evidence:
        governance_markers.append(f"practice:{p['ruleId']}")

    is_governed = (
        (tier in ("T1", "T2", "T3") and (len(file_markers) >= 1 or len(practice_evidence) >= 2))
        or tier in ("T2", "T3")
        or (len(file_markers) >= 1 and tier != "Superseded")
    )
    governance_side = "ontology" if is_governed else "rnd"

    crew_stats = dict(repo_crew or empty_repo_crew())
    crew_blocked_items = int(crew_stats.get("blockedItems", 0))

    raw_elevation = (
        0.22
        + min(0.50, dirty_files * 0.08)
        + min(0.45, worktree_count * 0.22)
        + min(0.35, max(0, branch_count - max_branches) * 0.14)
        + min(0.20, stale_branch_count * 0.06)
        + min(0.35, failed_guardrails * 0.09)
        + (0.30 if has_critical_breach else 0.0)
        + min(0.45, len(active_faults) * 0.45)
        + min(0.30, otel_error_count * 0.18)
        + min(0.18, crew_blocked_items * 0.04)
        + min(0.16, commits_last_7d * 0.025)
    )
    elevation = round(max(0.15, min(1.95, raw_elevation)), 3)

    # Sacred Red gate: ONLY critical breach, active fault, or OTel error pushes driftScore >= 90.
    if len(active_faults) > 0:
        drift_score = 98
    elif otel_error_count > 0:
        drift_score = min(97, 92 + min(5, otel_error_count))
    elif has_critical_breach:
        drift_score = min(97, max(91, 90 + critical_fails * 3 + warn_fails))
    else:
        drift_score = min(
            84,
            warn_fails * 18
            + min(24, dirty_files * 4)
            + min(16, worktree_count * 8)
            + min(12, stale_branch_count * 4),
        )

    entropy_score = round(
        min(
            1.0,
            worktree_count * 0.24
            + dirty_files * 0.09
            + unpushed_commits * 0.08
            + stale_branch_count * 0.09
            + (0.15 if has_critical_breach else 0.0),
        ),
        3,
    )

    tier_weight = {"T3": 0.30, "T2": 0.24, "T1": 0.15}.get(tier, 0.05)
    ontology_score = round(
        min(
            1.0,
            min(0.35, len(file_markers) * 0.22)
            + tier_weight
            + min(0.35, len(practice_evidence) * 0.10),
        ),
        3,
    )

    from .quarantine import inspect_quarantine_status

    quarantine_status = inspect_quarantine_status(config, repo_id)

    default_zone, default_zone_label = classify_factory_zone(
        {"id": repo_id, "governanceSide": governance_side, "resourceCluster": "rnd_frontier"}
    )

    repo_record = {
        "id": repo_id,
        "name": repo_id,
        "displayName": display_name,
        "canonicalSlug": canonical_slug,
        "tier": tier,
        "targetTier": target_tier,
        "tierLabel": tier_label,
        "isActive": tier != "Superseded",
        "healthPct": health_pct,
        "passingGuardrails": passing_guardrails,
        "totalGuardrails": total_guardrails,
        "riskScore": risk_score,
        "hasCriticalBreach": has_critical_breach,
        "activeFaultCount": len(active_faults),
        "activeFaults": active_faults,
        "currentBranch": current_branch,
        "defaultBranch": default_branch,
        "branchCount": branch_count,
        "staleBranchCount": stale_branch_count,
        "branches": branches,
        "commitCount": commit_count,
        "sessionCount": session_count,
        "mainAgeDays": main_age_days,
        "stagingAheadOfProd": staging_ahead_of_prod,
        "trackedFiles": len(tracked_files),
        "docFiles": doc_files,
        "codeFiles": code_files,
        "docToCodeRatio": doc_to_code_ratio,
        "dirtyCount": dirty_files,
        "dirtyFiles": dirty_files,
        "stagedFiles": staged_files,
        "untrackedFiles": untracked_files,
        "unpushedCommits": unpushed_commits,
        "worktreeCount": worktree_count,
        "milestoneCount": milestone_count,
        "recentCommits": recent_commits,
        "commitsLast24h": commits_last_24h,
        "commitsLast7d": commits_last_7d,
        "lineageParents": lineage_parents,
        "guardrails": guardrail_results,
        "failingGuardrails": [g for g in guardrail_results if not g["passed"]],
        "practices": practice_evidence,
        "practiceEvidence": practice_evidence,
        "governanceSide": governance_side,
        "governanceMarkers": governance_markers,
        "factoryZone": default_zone,
        "factoryZoneLabel": default_zone_label,
        "x": 0.0,
        "z": 0.0,
        "elevation": elevation,
        "driftScore": drift_score,
        "entropyScore": entropy_score,
        "ontologyScore": ontology_score,
        "resourceCluster": "rnd_frontier",
        "similarRepos": [],
        "quarantine": quarantine_status,
        "assessment": assessment,
        "otel": otel_stats,
        "crew": crew_stats,
    }
    return repo_record, tracked_files, hygiene_offenders


def _build_trace_hops(
    repos: list[dict[str, Any]],
    faults: list[dict[str, Any]],
    verdicts: list[dict[str, Any]],
) -> list[dict[str, Any]]:
    hops: list[dict[str, Any]] = []
    for repo in repos:
        rid = repo["id"]
        for c in repo.get("recentCommits", [])[:6]:
            hops.append(
                {
                    "id": f"commit-{rid}-{c['sha']}",
                    "timestamp": c["timestamp"],
                    "repoId": rid,
                    "kind": "milestone" if c["isMilestone"] else "commit",
                    "label": c["message"],
                    "sha": c["sha"],
                    "isMilestone": bool(c["isMilestone"]),
                    "severity": "milestone" if c["isMilestone"] else "info",
                }
            )

    for fault in faults:
        hops.append(
            {
                "id": f"fault-{fault['id']}",
                "timestamp": fault.get("resolvedAt") or fault.get("injectedAt") or "",
                "repoId": fault["repoId"],
                "kind": "fault",
                "label": f"{fault['faultType']} ({fault['status']})",
                "sha": "",
                "isMilestone": True,
                "severity": "critical" if fault["status"] == "active" else "resolved",
            }
        )

    for verdict in verdicts:
        hops.append(
            {
                "id": f"verdict-{verdict['id']}",
                "timestamp": verdict["createdAt"],
                "repoId": verdict["repoId"],
                "kind": "verdict",
                "label": f"Verdict #{verdict['id']}: {verdict['action']}",
                "sha": "",
                "isMilestone": True,
                "severity": "info",
            }
        )

    hops.sort(key=lambda item: (item["timestamp"], item["repoId"], item["id"]))
    return hops[-72:]


def discover_repo_ids(config: ManifestConfig) -> list[str]:
    """Quickly list sorted local git repository directory names under config.workspace_root."""
    max_peaks = int(config.topography.get("maxPeaks", 36))
    if not config.workspace_root.is_dir():
        return []
    found = [
        entry.name
        for entry in sorted(config.workspace_root.iterdir(), key=lambda p: p.name)
        if entry.is_dir() and (entry / ".git").exists()
    ]
    return found[:max_peaks]


def collect_portfolio(
    config: ManifestConfig,
    *,
    active_faults: list[dict[str, Any]] | None = None,
    verdicts: list[dict[str, Any]] | None = None,
    otel_by_repo: dict[str, dict[str, Any]] | None = None,
    crew_by_repo: dict[str, dict[str, Any]] | None = None,
    now_utc: datetime | None = None,
) -> dict[str, Any]:
    """Scan all local git repositories under config.workspace_root (read-only)."""
    now_dt = (now_utc or datetime.now(timezone.utc)).astimezone(timezone.utc)
    now_ts = now_dt.timestamp()
    faults_list = list(active_faults or [])
    verdicts_list = list(verdicts or [])
    otel_map = dict(otel_by_repo or {})
    crew_map = dict(crew_by_repo or {})

    faults_by_repo: dict[str, list[dict[str, Any]]] = {}
    for fault in faults_list:
        if fault.get("status") == "active":
            faults_by_repo.setdefault(str(fault.get("repoId", "")), []).append(fault)

    max_peaks = int(config.topography.get("maxPeaks", 36))
    repo_dirs_list: list[Path] = []
    if config.workspace_root.is_dir():
        for entry in sorted(config.workspace_root.iterdir(), key=lambda p: p.name):
            if entry.is_dir() and (entry / ".git").exists():
                repo_dirs_list.append(entry)
    repo_dirs_list = repo_dirs_list[:max_peaks]

    repos: list[dict[str, Any]] = []
    repo_dir_map: dict[str, Path] = {}
    tracked_by_repo: dict[str, list[str]] = {}
    hygiene_leaks_by_repo: dict[str, list[str]] = {}

    for repo_dir in repo_dirs_list:
        rid = repo_dir.name
        repo_data, tracked, hygiene_leaks = _collect_single_repo(
            repo_dir,
            config,
            now_ts,
            faults_by_repo.get(rid, []),
            repo_otel=otel_map.get(rid),
            repo_crew=crew_map.get(rid),
        )
        repos.append(repo_data)
        repo_dir_map[rid] = repo_dir
        tracked_by_repo[rid] = tracked
        if hygiene_leaks:
            hygiene_leaks_by_repo[rid] = hygiene_leaks

    similarity_threshold = float(config.topography.get("similarityThreshold", 0.14))
    copy_fork_threshold = float(config.topography.get("copyForkThreshold", 0.72))
    similarity_links, copy_fork_pairs = enrich_with_similarity_and_layout(
        repos,
        repo_dir_map,
        tracked_by_repo,
        similarity_threshold=similarity_threshold,
        copy_fork_threshold=copy_fork_threshold,
        compute_links=bool(config.modules.get("structural-similarity", True)),
    )

    assessment_summary = build_assessment_summary(
        repos, copy_fork_pairs, hygiene_leaks_by_repo
    )

    repos.sort(key=lambda r: (-r["riskScore"], r["healthPct"], r["id"]))
    repo_ids = {r["id"] for r in repos}

    lineage_links: list[dict[str, Any]] = []
    for repo in repos:
        for parent in repo["lineageParents"]:
            if repo["tier"] == "Superseded" or (
                repo["canonicalSlug"] == parent and repo["id"] != parent
            ):
                kind = "copy-fork"
                label = "copy-fork (superseded)"
            elif repo["tier"] == "Undeclared" or "experiment" in repo["id"] or "spike" in repo["id"]:
                kind = "spike-derived"
                label = "spike lineage"
            else:
                kind = "lineage-parent"
                label = "lineage parent"
            lineage_links.append(
                {
                    "source": repo["id"],
                    "target": parent,
                    "kind": kind,
                    "relation": label,
                    "label": label,
                    "targetExists": parent in repo_ids,
                }
            )

    total_repos = len(repos)
    ontology_coverage: list[dict[str, Any]] = []
    for rule in config.practice_ontology_rules:
        rid = str(rule["id"])
        matched_repos: list[str] = []
        evidence_count = 0
        sample_evidence: list[dict[str, Any]] = []
        for repo in repos:
            for item in repo["practiceEvidence"]:
                if item["ruleId"] == rid:
                    matched_repos.append(repo["id"])
                    ev = item["evidence"]
                    evidence_count += len(ev)
                    if ev and len(sample_evidence) < 4:
                        sample_evidence.append(
                            {
                                "repoId": repo["id"],
                                "file": ev[0]["file"],
                                "line": ev[0]["line"],
                                "snippet": ev[0]["snippet"],
                            }
                        )
                    break
        coverage_pct = round(100 * len(matched_repos) / total_repos) if total_repos > 0 else 0
        ontology_coverage.append(
            {
                "id": rid,
                "ruleId": rid,
                "intuitivePractice": str(rule.get("intuitivePractice", "")),
                "ontologyAxis": str(rule.get("ontologyAxis", "")),
                "formalTerm": str(rule.get("formalTerm", "")),
                "nextAction": str(rule.get("nextAction", "")),
                "matchedRepos": sorted(matched_repos),
                "matchedRepoCount": len(matched_repos),
                "totalRepos": total_repos,
                "coveragePct": coverage_pct,
                "evidenceCount": evidence_count,
                "sampleEvidence": sample_evidence,
            }
        )

    total_passing = sum(r["passingGuardrails"] for r in repos)
    total_guardrails = sum(r["totalGuardrails"] for r in repos)
    overall_health_pct = (
        round(100 * total_passing / total_guardrails) if total_guardrails > 0 else 0
    )
    critical_breach_count = sum(1 for r in repos if r["hasCriticalBreach"])
    active_fault_count = sum(r["activeFaultCount"] for r in repos)

    active_repos = [r for r in repos if r["isActive"]]
    superseded_repos = [r for r in repos if not r["isActive"]]
    max_active_total = int(config.wip_cap.get("maxActiveTotal", 16))

    guardrail_summary: list[dict[str, Any]] = []
    for rule in config.guardrails:
        gid = str(rule["id"])
        g_pass = sum(
            1
            for r in repos
            for g in r["guardrails"]
            if g["id"] == gid and g["passed"]
        )
        g_pct = round(100 * g_pass / total_repos) if total_repos > 0 else 0
        guardrail_summary.append(
            {
                "id": gid,
                "label": str(rule.get("label", gid)),
                "passingRepos": g_pass,
                "totalRepos": total_repos,
                "passPct": g_pct,
            }
        )

    west_count = sum(1 for r in repos if r["governanceSide"] == "ontology")
    east_count = sum(1 for r in repos if r["governanceSide"] != "ontology")
    zone_counts = {
        zone_id: sum(1 for r in repos if r.get("factoryZone") == zone_id)
        for zone_id in ("product_offering", "production_line", "rnd_lab", "creative_space")
    }
    topography = {
        "westCount": west_count,
        "eastCount": east_count,
        "westLabel": str(config.topography["westTerritoryLabel"]),
        "eastLabel": str(config.topography["eastTerritoryLabel"]),
        "zoneCounts": zone_counts,
        "totalDirtyFiles": sum(int(r["dirtyFiles"]) for r in repos),
        "totalWorktrees": sum(int(r["worktreeCount"]) for r in repos),
        "totalUnpushed": sum(int(r["unpushedCommits"]) for r in repos),
        "maxPeaks": max_peaks,
        "similarityThreshold": similarity_threshold,
        "copyForkThreshold": copy_fork_threshold,
    }

    from .quarantine import list_quarantine_repos

    quarantine_repos = list_quarantine_repos(config)
    trace_hops = _build_trace_hops(repos, faults_list, verdicts_list)

    portfolio = {
        "repoCount": total_repos,
        "overallHealthPct": overall_health_pct,
        "passingGuardrails": total_passing,
        "totalGuardrails": total_guardrails,
        "criticalBreachCount": critical_breach_count,
        "activeFaultCount": active_fault_count,
        "hasCriticalBreach": critical_breach_count > 0 or active_fault_count > 0,
        "highestRiskRepoId": repos[0]["id"] if repos else None,
        "wip": {
            "label": str(config.wip_cap.get("label", "1-2-1")),
            "active": len(active_repos),
            "max": max_active_total,
            "exceeded": len(active_repos) > max_active_total,
            "activeCount": len(active_repos),
            "supersededCount": len(superseded_repos),
            "maxActiveTotal": max_active_total,
            "withinCap": len(active_repos) <= max_active_total,
            "activePrimary": int(config.wip_cap.get("activePrimary", 1)),
            "supporting": int(config.wip_cap.get("supporting", 2)),
            "spike": int(config.wip_cap.get("spike", 1)),
        },
        "guardrailSummary": guardrail_summary,
    }

    return {
        "collectedAt": now_dt.strftime("%Y-%m-%dT%H:%M:%SZ"),
        "portfolio": portfolio,
        "repos": repos,
        "lineageLinks": lineage_links,
        "similarityLinks": similarity_links,
        "traceHops": trace_hops,
        "topography": topography,
        "quarantineRepos": quarantine_repos,
        "ontologyCoverage": ontology_coverage,
        "assessmentSummary": assessment_summary,
    }
