"""Generic read-only architectural contract, tool registry, and app-registry assessor."""

from __future__ import annotations

import json
from pathlib import Path
from typing import Any

MAX_ASSESSMENT_BYTES = 512 * 1024
GOVERNANCE_DOC_NAMES = (
    "BOARD.md",
    "ESCALATIONS.md",
    "AGENTS.md",
    "DECISIONS.md",
    "CHARTER.md",
    "SPEC.md",
    "CONTRACT.md",
)


def _read_json_safe(path: Path) -> dict[str, Any] | None:
    try:
        if not path.is_file() or path.stat().st_size > MAX_ASSESSMENT_BYTES:
            return None
        parsed = json.loads(path.read_text(encoding="utf-8"))
        return parsed if isinstance(parsed, dict) else None
    except (OSError, json.JSONDecodeError, UnicodeDecodeError):
        return None


def _parse_contracts(repo_dir: Path) -> list[dict[str, Any]]:
    active_dir = repo_dir / "contracts" / "active"
    if not active_dir.is_dir():
        return []
    resolved_repo = repo_dir.resolve()
    contracts: list[dict[str, Any]] = []
    for path in sorted(active_dir.glob("*.contract.json"), key=lambda p: p.name):
        data = _read_json_safe(path)
        if data is None:
            continue
        allowed_raw = data.get("allowed_files") or data.get("allowedFiles") or []
        allowed_files = [str(f) for f in allowed_raw if isinstance(f, str)]
        existing_allowed = 0
        for rel in allowed_files:
            if not rel or Path(rel).is_absolute() or ".." in Path(rel).parts:
                continue
            candidate = (resolved_repo / rel).resolve()
            if candidate.is_relative_to(resolved_repo) and candidate.exists():
                existing_allowed += 1

        forbidden_raw = data.get("forbidden_actions") or data.get("forbiddenActions") or []
        criteria_raw = data.get("acceptance_criteria") or data.get("acceptanceCriteria") or []
        validation_raw = data.get("validation_commands") or data.get("validationCommands") or []

        contracts.append(
            {
                "file": path.relative_to(repo_dir).as_posix(),
                "taskId": str(data.get("task_id") or data.get("taskId") or path.stem),
                "taskName": str(
                    data.get("task_name") or data.get("taskName") or data.get("name") or path.stem
                ),
                "priority": str(data.get("priority") or "normal"),
                "owner": str(data.get("owner") or "unassigned"),
                "brandScope": str(data.get("brand_scope") or data.get("brandScope") or ""),
                "allowedFiles": allowed_files,
                "existingAllowedFiles": existing_allowed,
                "totalAllowedFiles": len(allowed_files),
                "forbiddenActions": [str(a) for a in forbidden_raw if a],
                "acceptanceCriteria": [str(c) for c in criteria_raw if c],
                "validationCommands": [str(v) for v in validation_raw if v],
            }
        )
    return contracts


def _parse_registry(repo_dir: Path) -> dict[str, Any] | None:
    data = _read_json_safe(repo_dir / "registry.json")
    if data is None:
        return None
    deps = data.get("dependencies")
    if isinstance(deps, dict):
        dep_count = len(deps)
    elif isinstance(deps, list):
        dep_count = len(deps)
    else:
        dep_count = 0

    raw_tools = data.get("tools") or []
    tools_list: list[dict[str, Any]] = []
    if isinstance(raw_tools, dict):
        for tid, item in raw_tools.items():
            if isinstance(item, dict):
                tools_list.append(
                    {
                        "id": str(item.get("id") or tid),
                        "type": str(item.get("type") or "tool"),
                        "runtime": str(item.get("runtime") or ""),
                        "endpoint": str(item.get("endpoint") or ""),
                        "status": str(item.get("status") or "unknown"),
                        "verifiedAt": item.get("verified_at") or item.get("verifiedAt"),
                    }
                )
    elif isinstance(raw_tools, list):
        for item in raw_tools:
            if isinstance(item, dict):
                tools_list.append(
                    {
                        "id": str(item.get("id") or item.get("name") or "tool"),
                        "type": str(item.get("type") or "tool"),
                        "runtime": str(item.get("runtime") or ""),
                        "endpoint": str(item.get("endpoint") or ""),
                        "status": str(item.get("status") or "unknown"),
                        "verifiedAt": item.get("verified_at") or item.get("verifiedAt"),
                    }
                )

    return {
        "schemaVersion": str(data.get("schema_version") or data.get("schemaVersion") or "1.0"),
        "scope": str(data.get("scope") or ""),
        "secretPolicy": str(data.get("secret_policy") or data.get("secretPolicy") or ""),
        "dependencyCount": dep_count,
        "toolCount": len(tools_list),
        "tools": tools_list,
    }


def _parse_app_registry(repo_dir: Path) -> dict[str, Any] | None:
    data = _read_json_safe(repo_dir / "app-registry.json")
    if data is None:
        return None
    raw_apps = data.get("apps") or []
    apps_list: list[dict[str, Any]] = []
    if isinstance(raw_apps, dict):
        iter_apps = [
            {"id": aid, **(item if isinstance(item, dict) else {})}
            for aid, item in raw_apps.items()
        ]
    elif isinstance(raw_apps, list):
        iter_apps = [item for item in raw_apps if isinstance(item, dict)]
    else:
        iter_apps = []

    for item in iter_apps:
        caps = item.get("capabilities") or []
        state_events = item.get("state_events") or item.get("stateEvents") or []
        routes = item.get("routes")
        if isinstance(routes, (list, dict)):
            route_count = len(routes)
        else:
            route_count = int(item.get("route_count") or item.get("routeCount") or 0)
        apps_list.append(
            {
                "id": str(item.get("id") or item.get("name") or "app"),
                "name": str(item.get("name") or item.get("id") or "app"),
                "status": str(item.get("status") or "unknown"),
                "capabilities": [str(c) for c in caps if c],
                "stateEvents": [str(e) for e in state_events if e],
                "routeCount": route_count,
            }
        )

    return {
        "version": str(data.get("version") or "1.0"),
        "appCount": len(apps_list),
        "apps": apps_list,
    }


def assess_repository(repo_dir: Path) -> dict[str, Any]:
    """Read-only scan of contracts, tool registry, app registry, and governance docs."""
    contracts = _parse_contracts(repo_dir)
    registry = _parse_registry(repo_dir)
    app_registry = _parse_app_registry(repo_dir)

    review_dir = repo_dir / "reports" / "review"
    review_report_count = (
        sum(1 for p in review_dir.glob("*.md") if p.is_file()) if review_dir.is_dir() else 0
    )
    governance_docs = [name for name in GOVERNANCE_DOC_NAMES if (repo_dir / name).is_file()]

    return {
        "contracts": contracts,
        "contractCount": len(contracts),
        "registry": registry,
        "appRegistry": app_registry,
        "reviewReportCount": review_report_count,
        "governanceDocs": governance_docs,
        "copyForkOf": [],
    }


def build_assessment_summary(
    repos: list[dict[str, Any]],
    copy_fork_pairs: list[dict[str, Any]],
    hygiene_leaks_by_repo: dict[str, list[str]],
) -> dict[str, Any]:
    """Build portfolio-level assessmentSummary and attach copyForkOf links onto each repo."""
    forks_by_repo: dict[str, list[dict[str, Any]]] = {}
    for pair in copy_fork_pairs:
        src = str(pair["source"])
        tgt = str(pair["target"])
        score = float(pair["score"])
        forks_by_repo.setdefault(src, []).append({"repoId": tgt, "score": score})
        forks_by_repo.setdefault(tgt, []).append({"repoId": src, "score": score})

    total_contracts = 0
    total_tools = 0
    total_apps = 0
    total_reviews = 0

    for repo in repos:
        assessment = repo.get("assessment")
        if not isinstance(assessment, dict):
            continue
        rid = repo["id"]
        fork_refs = sorted(
            forks_by_repo.get(rid, []),
            key=lambda item: (-item["score"], item["repoId"]),
        )
        assessment["copyForkOf"] = fork_refs
        total_contracts += int(assessment.get("contractCount", 0))
        reg = assessment.get("registry")
        if isinstance(reg, dict):
            total_tools += int(reg.get("toolCount", 0))
        app_reg = assessment.get("appRegistry")
        if isinstance(app_reg, dict):
            total_apps += int(app_reg.get("appCount", 0))
        total_reviews += int(assessment.get("reviewReportCount", 0))

    repos_with_hygiene_leaks = [
        {
            "repoId": rid,
            "leakCount": len(paths),
            "samplePaths": paths[:5],
        }
        for rid, paths in sorted(hygiene_leaks_by_repo.items())
        if paths
    ]

    return {
        "totalContracts": total_contracts,
        "totalRegisteredTools": total_tools,
        "totalRegisteredApps": total_apps,
        "totalReviewReports": total_reviews,
        "copyForkPairs": copy_fork_pairs,
        "reposWithHygieneLeaks": repos_with_hygiene_leaks,
    }
