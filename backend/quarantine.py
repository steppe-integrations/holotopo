"""Tier-B Local Quarantine Clones and Tier-C Reviewable Patch Export.

All quarantine writes are strictly jailed to QUARANTINE_ROOT (`sandbox/quarantine/`).
Source repositories (including real external workspaces) are strictly READ-ONLY (0 bytes written).
All git commands run with GIT_OPTIONAL_LOCKS=0.
"""

from __future__ import annotations

import os
import shutil
import subprocess
from pathlib import Path
from typing import Any

from .actions import PathJailError, run_selfcap_fix_in_repo
from .manifest import QUARANTINE_ROOT, SANDBOX_ROOT, ManifestConfig
from .seed_sandbox import AUTHOR_EMAIL, AUTHOR_NAME

BASE_SHA_MARKER = "holotopo-quarantine-base"


def _run_git(cwd: Path, args: list[str], *, check: bool = True) -> subprocess.CompletedProcess[str]:
    env = {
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
    proc = subprocess.run(
        ["git", *args],
        cwd=str(cwd),
        env=env,
        capture_output=True,
        text=True,
        check=False,
    )
    if check and proc.returncode != 0:
        raise RuntimeError(f"git {' '.join(args)} failed: {proc.stderr.strip()}")
    return proc


def _validate_repo_id(repo_id: str) -> str:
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
    return repo_id.strip()


def enforce_quarantine_path(
    repo_id: str,
    *,
    quarantine_root: Path = QUARANTINE_ROOT,
    target_path: str | None = None,
) -> Path:
    """Strictly verify repo_id (and optional target_path) stay inside QUARANTINE_ROOT."""
    clean_id = _validate_repo_id(repo_id)
    resolved_root = quarantine_root.resolve()
    if not resolved_root.is_relative_to(QUARANTINE_ROOT) or not resolved_root.is_relative_to(
        SANDBOX_ROOT
    ):
        raise PathJailError("Quarantine root escapes sandbox/quarantine jail.")

    candidate = (resolved_root / clean_id).resolve()
    if not candidate.is_relative_to(QUARANTINE_ROOT) or candidate == QUARANTINE_ROOT:
        raise PathJailError(f"Quarantine path escapes jail: '{clean_id}'.")

    if target_path is not None and str(target_path).strip() != "":
        raw_target = str(target_path)
        if "\x00" in raw_target or "\\" in raw_target or Path(raw_target).is_absolute():
            raise PathJailError(f"Absolute or invalid targetPath refused: '{raw_target}'.")
        if ".." in Path(raw_target).parts:
            raise PathJailError(f"Path traversal refused in targetPath: '{raw_target}'.")
        resolved_target = (candidate / raw_target).resolve()
        if not resolved_target.is_relative_to(candidate) or not resolved_target.is_relative_to(
            QUARANTINE_ROOT
        ):
            raise PathJailError(f"targetPath escapes quarantine jail: '{raw_target}'.")

    return candidate


def _resolve_readonly_source_repo(config: ManifestConfig, repo_id: str) -> Path:
    clean_id = _validate_repo_id(repo_id)
    ws_root = config.workspace_root.resolve()
    source = (ws_root / clean_id).resolve()
    if not source.is_relative_to(ws_root) or source == ws_root:
        raise PathJailError(f"Source repository escapes configured workspaceRoot: '{clean_id}'.")
    if not source.is_dir() or not (source / ".git").exists():
        raise ValueError(f"Source repository '{clean_id}' not found in workspace.")
    return source


def _copy_dirty_working_tree(source_repo: Path, q_dir: Path) -> list[str]:
    """Read-only copy of uncommitted modified/untracked files from source_repo into q_dir."""
    st = _run_git(source_repo, ["status", "--porcelain", "-uall"], check=False)
    if st.returncode != 0:
        return []

    copied: list[str] = []
    for line in st.stdout.splitlines():
        if len(line) < 4:
            continue
        code = line[:2]
        rel = line[3:].strip()
        if " -> " in rel:
            rel = rel.split(" -> ", 1)[1].strip()
        rel = rel.strip('"')
        if not rel or rel.startswith(".git"):
            continue
        src_file = (source_repo / rel).resolve()
        if not src_file.is_relative_to(source_repo.resolve()):
            continue
        dest_file = (q_dir / rel).resolve()
        if not dest_file.is_relative_to(q_dir.resolve()) or not dest_file.is_relative_to(
            QUARANTINE_ROOT
        ):
            continue
        if "D" in code and not src_file.exists():
            if dest_file.is_file():
                dest_file.unlink()
            copied.append(rel)
            continue
        if src_file.is_file() and not src_file.is_symlink():
            dest_file.parent.mkdir(parents=True, exist_ok=True)
            shutil.copy2(src_file, dest_file)
            copied.append(rel)
    return copied


def clone_to_quarantine(config: ManifestConfig, repo_id: str) -> dict[str, Any]:
    """Tier-B: Clone a sandbox or external repo into sandbox/quarantine/<repo_id> with zero source writes."""
    source_repo = _resolve_readonly_source_repo(config, repo_id)
    q_root = config.quarantine_dir.resolve()
    q_dir = enforce_quarantine_path(repo_id, quarantine_root=q_root)
    q_root.mkdir(parents=True, exist_ok=True)

    if q_dir.exists():
        shutil.rmtree(q_dir)

    _run_git(q_root, ["clone", "--no-hardlinks", "--", str(source_repo), str(q_dir)])
    _run_git(q_dir, ["config", "user.name", AUTHOR_NAME])
    _run_git(q_dir, ["config", "user.email", AUTHOR_EMAIL])

    cur_branch = _run_git(q_dir, ["rev-parse", "--abbrev-ref", "HEAD"], check=False).stdout.strip()
    refs = _run_git(
        q_dir, ["for-each-ref", "--format=%(refname:short)", "refs/remotes/origin"], check=False
    )
    for ref in refs.stdout.splitlines():
        ref = ref.strip()
        if not ref or ref == "origin/HEAD" or not ref.startswith("origin/"):
            continue
        local_name = ref[len("origin/") :]
        if local_name == cur_branch:
            continue
        _run_git(q_dir, ["branch", "--track", local_name, ref], check=False)

    base_sha = _run_git(q_dir, ["rev-parse", "HEAD"]).stdout.strip()
    marker_file = q_dir / ".git" / BASE_SHA_MARKER
    marker_file.write_text(base_sha + "\n", encoding="utf-8")

    copied_dirty = _copy_dirty_working_tree(source_repo, q_dir)

    return {
        "repoId": repo_id,
        "cloned": True,
        "pathLabel": f"./sandbox/quarantine/{repo_id}",
        "baseSha": base_sha[:12],
        "copiedDirtyFiles": copied_dirty,
    }


def apply_quarantine_fix(
    config: ManifestConfig,
    *,
    repo_id: str,
    action: str,
    target_path: str | None = None,
) -> dict[str, Any]:
    """Run a bounded selfcap-fix handler strictly inside sandbox/quarantine/<repo_id>."""
    q_root = config.quarantine_dir.resolve()
    q_dir = enforce_quarantine_path(repo_id, quarantine_root=q_root, target_path=target_path)
    if not q_dir.is_dir() or not (q_dir / ".git").exists():
        raise ValueError(
            f"Repository '{repo_id}' has no active quarantine clone. Clone it first via /api/quarantine/clone."
        )
    effect = run_selfcap_fix_in_repo(
        q_dir,
        config,
        action=action,
        jail_root=QUARANTINE_ROOT,
    )
    effect["quarantine"] = True
    effect["pathLabel"] = f"./sandbox/quarantine/{repo_id}"
    return effect


def export_quarantine_patch(config: ManifestConfig, repo_id: str) -> dict[str, Any]:
    """Tier-C (Read-Only): Export git diff, commit log, and explicit review commands from quarantine."""
    q_root = config.quarantine_dir.resolve()
    q_dir = enforce_quarantine_path(repo_id, quarantine_root=q_root)
    if not q_dir.is_dir() or not (q_dir / ".git").exists():
        raise ValueError(f"Repository '{repo_id}' is not currently cloned in quarantine.")

    marker_file = q_dir / ".git" / BASE_SHA_MARKER
    if marker_file.is_file():
        base_sha = marker_file.read_text(encoding="utf-8").strip()
    else:
        base_sha = _run_git(q_dir, ["rev-parse", "HEAD"]).stdout.strip()

    committed_diff = _run_git(q_dir, ["diff", f"{base_sha}..HEAD"], check=False).stdout
    working_diff = _run_git(q_dir, ["diff", "HEAD"], check=False).stdout
    stat_out = _run_git(q_dir, ["diff", "--stat", f"{base_sha}..HEAD"], check=False).stdout.strip()

    log_proc = _run_git(
        q_dir,
        ["log", f"{base_sha}..HEAD", "--format=%h|%cI|%s"],
        check=False,
    )
    commits: list[str] = []
    commit_details: list[dict[str, str]] = []
    for line in log_proc.stdout.splitlines():
        if not line.strip():
            continue
        parts = line.split("|", 2)
        if len(parts) == 3:
            commits.append(f"{parts[0]} {parts[2]}")
            commit_details.append({"sha": parts[0], "timestamp": parts[1], "message": parts[2]})

    remote_refs = _run_git(
        q_dir, ["for-each-ref", "--format=%(refname:short)", "refs/remotes/origin"], check=False
    ).stdout.splitlines()
    local_refs = set(
        b.strip()
        for b in _run_git(
            q_dir, ["for-each-ref", "--format=%(refname:short)", "refs/heads"], check=False
        ).stdout.splitlines()
        if b.strip()
    )
    pruned_branches: list[str] = []
    for ref in remote_refs:
        ref = ref.strip()
        if ref.startswith("origin/") and ref != "origin/HEAD":
            name = ref[len("origin/") :]
            if name not in local_refs:
                pruned_branches.append(name)

    dirty_proc = _run_git(q_dir, ["status", "--porcelain"], check=False)
    dirty_files = len([line for line in dirty_proc.stdout.splitlines() if line.strip()])

    combined_patch = committed_diff
    if working_diff.strip():
        combined_patch = (combined_patch + "\n" + working_diff).strip() + "\n"

    recipe_commands = [
        f"# 1. Review the exported Tier-C patch before touching your real '{repo_id}' repository:",
        f"cd /path/to/{repo_id}",
        "git status --short",
    ]
    if combined_patch.strip():
        recipe_commands.extend(
            [
                f"# 2. Save the patch below to {repo_id}-quarantine.patch and dry-run apply:",
                f"git apply --check {repo_id}-quarantine.patch",
                "# 3. Apply intentionally and inspect diff before committing:",
                f"git apply {repo_id}-quarantine.patch && git diff --stat",
            ]
        )
    for branch_name in pruned_branches:
        recipe_commands.append(f"# Optional pruned branch review: git branch -d {branch_name}")
    if not combined_patch.strip() and not pruned_branches:
        recipe_commands.append(
            "# No changes committed in quarantine yet; run a Quarantine Fix first."
        )

    summary_text = (
        f"{len(commits)} quarantine commit(s), {len(pruned_branches)} pruned branch(es), "
        f"{dirty_files} uncommitted file(s)."
    )
    return {
        "status": "ok",
        "repoId": repo_id,
        "pathLabel": f"./sandbox/quarantine/{repo_id}",
        "baseSha": base_sha[:12],
        "aheadCommits": len(commits),
        "dirtyFiles": dirty_files,
        "prunedBranches": pruned_branches,
        "stat": stat_out,
        "summary": summary_text,
        "patch": combined_patch,
        "commits": commits,
        "commitDetails": commit_details,
        "recipeCommands": recipe_commands,
    }


def discard_quarantine(config: ManifestConfig, repo_id: str) -> dict[str, Any]:
    """Delete sandbox/quarantine/<repo_id> safely without touching any source repository."""
    q_root = config.quarantine_dir.resolve()
    q_dir = enforce_quarantine_path(repo_id, quarantine_root=q_root)
    existed = q_dir.exists()
    if existed:
        shutil.rmtree(q_dir)
    return {
        "repoId": repo_id,
        "discarded": True,
        "existed": existed,
    }


def inspect_quarantine_status(config: ManifestConfig, repo_id: str) -> dict[str, Any]:
    """Read-only summary of a repository's quarantine clone status."""
    q_root = config.quarantine_dir.resolve()
    try:
        q_dir = enforce_quarantine_path(repo_id, quarantine_root=q_root)
    except (PathJailError, ValueError):
        return {"cloned": False, "pathLabel": None, "aheadCommits": 0, "dirtyFiles": 0}

    if not q_dir.is_dir() or not (q_dir / ".git").exists():
        return {"cloned": False, "pathLabel": None, "aheadCommits": 0, "dirtyFiles": 0}

    marker_file = q_dir / ".git" / BASE_SHA_MARKER
    ahead = 0
    if marker_file.is_file():
        base_sha = marker_file.read_text(encoding="utf-8").strip()
        cnt = _run_git(q_dir, ["rev-list", "--count", f"{base_sha}..HEAD"], check=False)
        if cnt.returncode == 0 and cnt.stdout.strip().isdigit():
            ahead = int(cnt.stdout.strip())

    st = _run_git(q_dir, ["status", "--porcelain"], check=False)
    dirty = len([line for line in st.stdout.splitlines() if line.strip()]) if st.returncode == 0 else 0

    return {
        "cloned": True,
        "pathLabel": f"./sandbox/quarantine/{repo_id}",
        "aheadCommits": ahead,
        "dirtyFiles": dirty,
    }


def list_quarantine_repos(config: ManifestConfig) -> list[str]:
    """Return sorted list of repo IDs currently cloned inside sandbox/quarantine/."""
    q_root = config.quarantine_dir.resolve()
    if not q_root.is_dir() or not q_root.is_relative_to(QUARANTINE_ROOT):
        return []
    return sorted(
        entry.name
        for entry in q_root.iterdir()
        if entry.is_dir() and (entry / ".git").exists()
    )
