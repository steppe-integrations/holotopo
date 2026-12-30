"""Sandbox-jailed mutation actions with strict Path.resolve().is_relative_to() enforcement."""

from __future__ import annotations

import os
import re
import shutil
import subprocess
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

from .collector import _matches_forbidden
from .manifest import SANDBOX_REPOS_ROOT, ManifestConfig
from .seed_sandbox import AUTHOR_EMAIL, AUTHOR_NAME, MIT_LICENSE, STANDARD_GITIGNORE
from .store import StateStore

SUPPORTED_SELFCAP_ACTIONS = frozenset(
    {
        "clean_venv_leak",
        "prune_stale_branches",
        "add_repo_essentials",
        "declare_tier_header",
        "add_ci_workflow",
        "sync_main_branch",
    }
)


class PathJailError(PermissionError):
    """Raised when a mutation violates the sandbox or quarantine path jail or targets an external workspace."""


def _git_env() -> dict[str, str]:
    return {
        "PATH": os.environ.get("PATH", "/usr/bin:/bin"),
        "TZ": "UTC",
        "GIT_OPTIONAL_LOCKS": "0",
        "GIT_CONFIG_NOSYSTEM": "1",
        "GIT_CONFIG_GLOBAL": "/dev/null",
        "GIT_TERMINAL_PROMPT": "0",
        "GIT_AUTHOR_NAME": AUTHOR_NAME,
        "GIT_AUTHOR_EMAIL": AUTHOR_EMAIL,
        "GIT_COMMITTER_NAME": AUTHOR_NAME,
        "GIT_COMMITTER_EMAIL": AUTHOR_EMAIL,
    }


def _run_git_write(repo_dir: Path, args: list[str]) -> subprocess.CompletedProcess[str]:
    proc = subprocess.run(
        ["git", *args],
        cwd=str(repo_dir),
        env=_git_env(),
        capture_output=True,
        text=True,
        check=False,
    )
    if proc.returncode != 0:
        raise RuntimeError(f"git {' '.join(args)} failed: {proc.stderr.strip()}")
    return proc


def enforce_sandbox_repo(
    config: ManifestConfig,
    repo_id: str,
    target_path: str | None = None,
) -> Path:
    """Strictly validate that repo_id (and optional target_path) resolve inside SANDBOX_REPOS_ROOT."""
    if not config.is_sandbox_workspace:
        raise PathJailError(
            "External workspace is in read-only Observe mode; mutations are refused outside sandbox/repos."
        )

    workspace_root = config.workspace_root.resolve()
    if not workspace_root.is_relative_to(SANDBOX_REPOS_ROOT):
        raise PathJailError("Configured workspaceRoot escapes SANDBOX_REPOS_ROOT.")

    if not isinstance(repo_id, str) or not repo_id.strip():
        raise ValueError("repoId is required.")

    if (
        "/" in repo_id
        or "\\" in repo_id
        or ".." in repo_id
        or "\x00" in repo_id
        or repo_id.startswith(".")
    ):
        raise PathJailError(f"Path traversal refused in repoId: '{repo_id}'.")

    raw_repo_path = workspace_root / repo_id
    resolved_repo = raw_repo_path.resolve()
    if not resolved_repo.is_relative_to(SANDBOX_REPOS_ROOT) or not resolved_repo.is_relative_to(
        workspace_root
    ):
        raise PathJailError(f"Repository path escapes sandbox jail: '{repo_id}'.")
    if resolved_repo == SANDBOX_REPOS_ROOT or resolved_repo == workspace_root:
        raise PathJailError("Repository path must target a single repository inside sandbox/repos.")

    if target_path is not None and str(target_path).strip() != "":
        raw_target = str(target_path)
        if "\x00" in raw_target or "\\" in raw_target or Path(raw_target).is_absolute():
            raise PathJailError(f"Absolute or invalid targetPath refused: '{raw_target}'.")
        if ".." in Path(raw_target).parts:
            raise PathJailError(f"Path traversal refused in targetPath: '{raw_target}'.")
        resolved_target = (resolved_repo / raw_target).resolve()
        if not resolved_target.is_relative_to(resolved_repo) or not resolved_target.is_relative_to(
            SANDBOX_REPOS_ROOT
        ):
            raise PathJailError(f"targetPath escapes repository sandbox jail: '{raw_target}'.")

    if not resolved_repo.is_dir() or not (resolved_repo / ".git").exists():
        raise ValueError(f"Repository '{repo_id}' was not found in sandbox/repos.")

    return resolved_repo


def _commit_if_staged(repo_dir: Path, message: str) -> bool:
    diff_check = subprocess.run(
        ["git", "diff", "--cached", "--quiet"],
        cwd=str(repo_dir),
        env=_git_env(),
        capture_output=True,
        check=False,
    )
    if diff_check.returncode == 0:
        return False
    _run_git_write(repo_dir, ["commit", "-m", message])
    return True


def _action_clean_venv_leak(
    repo_dir: Path, config: ManifestConfig, jail_root: Path
) -> dict[str, Any]:
    hygiene_rule = next(
        (g for g in config.guardrails if g.get("id") == "hygiene_clean"), {}
    )
    forbidden = [
        str(p)
        for p in hygiene_rule.get(
            "forbiddenPatterns", [".venv/", "venv/", "__pycache__/", "*.sqlite3", ".env"]
        )
    ]

    ls_proc = _run_git_write(repo_dir, ["ls-files"])
    tracked = [line.strip() for line in ls_proc.stdout.splitlines() if line.strip()]
    offenders = [f for f in tracked if any(_matches_forbidden(f, pat) for pat in forbidden)]

    removed_paths: list[str] = []
    for rel in offenders:
        candidate = (repo_dir / rel).resolve()
        if not candidate.is_relative_to(repo_dir) or not candidate.is_relative_to(jail_root):
            raise PathJailError(f"Refusing to remove out-of-jail path: {rel}")
        _run_git_write(repo_dir, ["rm", "-f", "--cached", "--ignore-unmatch", "--", rel])
        if candidate.is_file() or candidate.is_symlink():
            candidate.unlink()
        removed_paths.append(rel)

    for dir_name in (".venv", "venv", "__pycache__"):
        dir_target = (repo_dir / dir_name).resolve()
        if (
            dir_target.exists()
            and dir_target.is_relative_to(repo_dir)
            and dir_target.is_relative_to(jail_root)
        ):
            shutil.rmtree(dir_target)

    gitignore = (repo_dir / ".gitignore").resolve()
    if not gitignore.is_relative_to(repo_dir) or not gitignore.is_relative_to(jail_root):
        raise PathJailError("Refusing to write .gitignore outside jail.")

    existing_lines = (
        gitignore.read_text(encoding="utf-8").splitlines() if gitignore.is_file() else []
    )
    required_entries = [".venv/", "venv/", "__pycache__/", "*.sqlite3", ".env"]
    updated_lines = list(existing_lines)
    for entry in required_entries:
        if entry not in updated_lines:
            updated_lines.append(entry)
    gitignore.write_text("\n".join(updated_lines).rstrip() + "\n", encoding="utf-8")

    _run_git_write(repo_dir, ["add", ".gitignore"])
    committed = _commit_if_staged(
        repo_dir, "fix(hygiene): untrack leaked virtualenv artifacts and ignore .venv/"
    )
    return {
        "action": "clean_venv_leak",
        "repoId": repo_dir.name,
        "removedTrackedFiles": removed_paths,
        "gitignoreUpdated": True,
        "committed": committed,
    }


def _action_prune_stale_branches(repo_dir: Path, config: ManifestConfig) -> dict[str, Any]:
    branch_rule = next(
        (g for g in config.guardrails if g.get("id") == "branch_cap"), {}
    )
    max_branches = int(branch_rule.get("maxBranches", 3))
    stale_days = int(branch_rule.get("staleDays", 14))

    refs_proc = _run_git_write(
        repo_dir,
        ["for-each-ref", "--format=%(refname:short)|%(committerdate:unix)|%(HEAD)", "refs/heads"],
    )
    now_ts = datetime.now(timezone.utc).timestamp()

    branches: list[dict[str, Any]] = []
    for line in refs_proc.stdout.splitlines():
        if not line.strip():
            continue
        name, ts_raw, head_flag = line.split("|", 2)
        age_days = max(0.0, (now_ts - int(ts_raw)) / 86400.0)
        branches.append(
            {
                "name": name.strip(),
                "ageDays": age_days,
                "isCurrent": head_flag.strip() == "*",
            }
        )

    protected = {"main", "master"} | {b["name"] for b in branches if b["isCurrent"]}
    stale_candidates = sorted(
        [b for b in branches if b["name"] not in protected and b["ageDays"] > stale_days],
        key=lambda item: (-item["ageDays"], item["name"]),
    )

    remaining_count = len(branches)
    pruned: list[str] = []
    for candidate in stale_candidates:
        if remaining_count <= max_branches:
            break
        _run_git_write(repo_dir, ["branch", "-D", candidate["name"]])
        pruned.append(candidate["name"])
        remaining_count -= 1

    return {
        "action": "prune_stale_branches",
        "repoId": repo_dir.name,
        "prunedBranches": pruned,
        "remainingBranchCount": remaining_count,
        "targetMaxBranches": max_branches,
    }


def _action_add_repo_essentials(repo_dir: Path, jail_root: Path) -> dict[str, Any]:
    created: list[str] = []
    gitignore = (repo_dir / ".gitignore").resolve()
    license_file = (repo_dir / "LICENSE").resolve()
    for target, content, name in (
        (gitignore, STANDARD_GITIGNORE, ".gitignore"),
        (license_file, MIT_LICENSE, "LICENSE"),
    ):
        if not target.is_relative_to(repo_dir) or not target.is_relative_to(jail_root):
            raise PathJailError(f"Refusing to write {name} outside jail.")
        if not target.is_file():
            target.write_text(content, encoding="utf-8")
            created.append(name)

    if created:
        _run_git_write(repo_dir, ["add", *created])
    committed = _commit_if_staged(
        repo_dir, f"chore(essentials): add {', '.join(created) or 'repo essentials'}"
    )
    return {
        "action": "add_repo_essentials",
        "repoId": repo_dir.name,
        "createdFiles": created,
        "committed": committed,
    }


def _action_declare_tier_header(
    repo_dir: Path, config: ManifestConfig, jail_root: Path
) -> dict[str, Any]:
    tier_rule = next(
        (g for g in config.guardrails if g.get("id") == "tier_declared"), {}
    )
    pattern = str(tier_rule.get("tierHeaderPattern", r"\bT[0-3]\b|Superseded"))
    readme = (repo_dir / "README.md").resolve()
    if not readme.is_relative_to(repo_dir) or not readme.is_relative_to(jail_root):
        raise PathJailError("Refusing to write README.md outside jail.")

    existing = readme.read_text(encoding="utf-8") if readme.is_file() else f"# {repo_dir.name}\n"
    updated = False
    if not re.search(pattern, existing):
        lines = existing.splitlines()
        if lines and lines[0].startswith("# "):
            new_lines = [lines[0], "", "- Tier: T0", *lines[1:]]
        else:
            new_lines = ["- Tier: T0", "", *lines]
        readme.write_text("\n".join(new_lines).rstrip() + "\n", encoding="utf-8")
        updated = True

    if updated:
        _run_git_write(repo_dir, ["add", "README.md"])
    committed = _commit_if_staged(repo_dir, "docs(tier): declare Tier: T0 header in README.md")
    return {
        "action": "declare_tier_header",
        "repoId": repo_dir.name,
        "declaredTier": "T0",
        "updated": updated,
        "committed": committed,
    }


def _action_add_ci_workflow(repo_dir: Path, jail_root: Path) -> dict[str, Any]:
    workflow_rel = Path(".github/workflows/ci.yml")
    workflow_path = (repo_dir / workflow_rel).resolve()
    if not workflow_path.is_relative_to(repo_dir) or not workflow_path.is_relative_to(jail_root):
        raise PathJailError("Refusing to write workflow outside jail.")

    created = False
    if not workflow_path.is_file():
        workflow_path.parent.mkdir(parents=True, exist_ok=True)
        workflow_path.write_text(
            "name: Repository Verification\n\n"
            "on: [push, pull_request]\n\n"
            "jobs:\n"
            "  verify:\n"
            "    runs-on: ubuntu-latest\n"
            "    steps:\n"
            "      - uses: actions/checkout@v4\n"
            "      - name: Verify clean tree\n"
            "        run: git status --short\n",
            encoding="utf-8",
        )
        created = True

    if created:
        _run_git_write(repo_dir, ["add", workflow_rel.as_posix()])
    committed = _commit_if_staged(repo_dir, "ci: add baseline verification workflow")
    return {
        "action": "add_ci_workflow",
        "repoId": repo_dir.name,
        "workflowFile": workflow_rel.as_posix(),
        "created": created,
        "committed": committed,
    }


def _action_sync_main_branch(repo_dir: Path) -> dict[str, Any]:
    head_branch = _run_git_write(repo_dir, ["rev-parse", "--abbrev-ref", "HEAD"]).stdout.strip()
    refs = _run_git_write(repo_dir, ["for-each-ref", "--format=%(refname:short)", "refs/heads"])
    branch_names = [line.strip() for line in refs.stdout.splitlines() if line.strip()]
    trunk = (
        "main"
        if "main" in branch_names
        else ("master" if "master" in branch_names else head_branch)
    )

    if head_branch != trunk:
        ancestor_check = subprocess.run(
            ["git", "merge-base", "--is-ancestor", trunk, "HEAD"],
            cwd=str(repo_dir),
            env=_git_env(),
            capture_output=True,
            check=False,
        )
        if ancestor_check.returncode == 0:
            _run_git_write(repo_dir, ["branch", "-f", trunk, "HEAD"])
            return {
                "action": "sync_main_branch",
                "repoId": repo_dir.name,
                "trunk": trunk,
                "strategy": "fast-forward",
                "sourceBranch": head_branch,
            }
        _run_git_write(repo_dir, ["checkout", trunk])
        try:
            _run_git_write(
                repo_dir,
                ["commit", "--allow-empty", "-m", "chore(trunk): sync trunk review heartbeat"],
            )
        finally:
            _run_git_write(repo_dir, ["checkout", head_branch])
        return {
            "action": "sync_main_branch",
            "repoId": repo_dir.name,
            "trunk": trunk,
            "strategy": "heartbeat-commit",
            "sourceBranch": trunk,
        }

    _run_git_write(
        repo_dir,
        ["commit", "--allow-empty", "-m", "chore(trunk): sync trunk review heartbeat"],
    )
    return {
        "action": "sync_main_branch",
        "repoId": repo_dir.name,
        "trunk": trunk,
        "strategy": "heartbeat-commit",
        "sourceBranch": trunk,
    }


def run_selfcap_fix_in_repo(
    repo_dir: Path,
    config: ManifestConfig,
    *,
    action: str,
    jail_root: Path = SANDBOX_REPOS_ROOT,
) -> dict[str, Any]:
    """Execute a bounded remediation inside an already-verified repo_dir under jail_root."""
    resolved_jail = jail_root.resolve()
    resolved_repo = repo_dir.resolve()
    if not resolved_repo.is_relative_to(resolved_jail) or resolved_repo == resolved_jail:
        raise PathJailError(f"Repository '{resolved_repo.name}' escapes jail root.")

    if action not in SUPPORTED_SELFCAP_ACTIONS:
        raise ValueError(
            f"Unsupported selfcap-fix action '{action}'. "
            f"Supported: {', '.join(sorted(SUPPORTED_SELFCAP_ACTIONS))}."
        )

    if action == "clean_venv_leak":
        return _action_clean_venv_leak(resolved_repo, config, resolved_jail)
    if action == "prune_stale_branches":
        return _action_prune_stale_branches(resolved_repo, config)
    if action == "add_repo_essentials":
        return _action_add_repo_essentials(resolved_repo, resolved_jail)
    if action == "declare_tier_header":
        return _action_declare_tier_header(resolved_repo, config, resolved_jail)
    if action == "add_ci_workflow":
        return _action_add_ci_workflow(resolved_repo, resolved_jail)
    if action == "sync_main_branch":
        return _action_sync_main_branch(resolved_repo)
    raise ValueError(f"Unhandled action: {action}")


def execute_selfcap_fix(
    config: ManifestConfig,
    *,
    repo_id: str,
    action: str,
    target_path: str | None = None,
) -> dict[str, Any]:
    """Run a bounded, sandbox-jailed Self-Cap remediation action on a sandbox git repo."""
    repo_dir = enforce_sandbox_repo(config, repo_id, target_path=target_path)
    return run_selfcap_fix_in_repo(repo_dir, config, action=action, jail_root=SANDBOX_REPOS_ROOT)


def execute_fault_action(
    config: ManifestConfig,
    store: StateStore,
    *,
    op: str,
    repo_id: str,
    fault_type: str,
    worker_stopped: bool = False,
    rationale: str = "",
) -> dict[str, Any]:
    """Inject or resolve a sandbox fault with explicit worker_stopped fencing on stale_lease."""
    enforce_sandbox_repo(config, repo_id)

    normalized_op = (op or "").strip().lower()
    if normalized_op == "inject":
        fault = store.inject_fault(
            repo_id=repo_id,
            fault_type=fault_type,
            rationale=rationale,
        )
        return {"op": "inject", "fault": fault}
    if normalized_op == "resolve":
        fault = store.resolve_fault(
            repo_id=repo_id,
            fault_type=fault_type,
            worker_stopped=bool(worker_stopped),
            rationale=rationale,
        )
        return {"op": "resolve", "fault": fault}
    raise ValueError(f"Unsupported fault op '{op}'. Expected 'inject' or 'resolve'.")


def execute_record_verdict(
    config: ManifestConfig,
    store: StateStore,
    *,
    repo_id: str,
    action: str,
    rationale: str,
    supersedes_id: int | None = None,
) -> dict[str, Any]:
    """Append an immutable verdict (optionally superseding a prior verdict by id)."""
    enforce_sandbox_repo(config, repo_id)
    verdict = store.append_verdict(
        repo_id=repo_id,
        action=action,
        rationale=rationale,
        supersedes_id=supersedes_id,
    )
    return {"verdict": verdict}
