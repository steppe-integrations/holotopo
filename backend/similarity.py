"""Pure-stdlib TF-IDF + structural Jaccard similarity, cluster classification, and West/East spatial layout.

Zero GPU VRAM, zero neural dependencies, zero pip packages.
"""

from __future__ import annotations

import json
import math
import re
import xml.etree.ElementTree as ET
from collections import Counter
from pathlib import Path, PurePosixPath
from typing import Any

MAX_TOKEN_FILE_BYTES = 128 * 1024
SKIP_SCAN_DIR_PARTS = frozenset(
    {
        "node_modules",
        ".git",
        ".venv",
        "venv",
        "__pycache__",
        "dist",
        "build",
        ".next",
        ".vite",
    }
)

STOPWORDS = frozenset(
    {
        "the",
        "and",
        "for",
        "with",
        "from",
        "that",
        "this",
        "into",
        "over",
        "only",
        "when",
        "all",
        "not",
        "are",
        "was",
        "has",
        "have",
        "must",
        "can",
        "use",
        "via",
        "true",
        "false",
        "none",
        "null",
        "self",
        "return",
        "def",
        "class",
        "import",
        "export",
        "const",
        "let",
        "var",
        "function",
        "interface",
        "type",
        "string",
        "number",
        "boolean",
        "void",
        "dict",
        "list",
        "str",
        "int",
        "bool",
        "float",
        "any",
        "src",
        "docs",
        "tests",
        "test",
        "main",
        "init",
        "index",
        "readme",
        "license",
        "gitignore",
        "json",
        "yaml",
        "yml",
        "toml",
        "txt",
        "file",
        "files",
        "path",
        "data",
        "name",
        "value",
        "status",
        "check",
        "run",
        "steps",
        "uses",
        "jobs",
        "runs",
        "ubuntu",
        "latest",
        "actions",
        "checkout",
        "pathlib",
        "typing",
        "unittest",
        "tempfile",
        "dataclasses",
        "annotations",
        "future",
        "stat",
        "pre",
        "root",
        "add",
        "assert",
        "conn",
        "execute",
        "close",
        "open",
        "line",
        "strip",
    }
)

PY_IMPORT_RE = re.compile(
    r"^\s*(?:from\s+([A-Za-z0-9_.]+)\s+import|import\s+([A-Za-z0-9_.,\s]+))",
    re.MULTILINE,
)
JS_IMPORT_RE = re.compile(r"""(?:import\s+.*?\s+from\s+|require\s*\(\s*)['"]([^'"]+)['"]""")
CS_USING_RE = re.compile(r"^\s*using\s+([A-Za-z0-9_.]+)\s*;", re.MULTILINE)
WORD_RE = re.compile(r"[A-Za-z][A-Za-z0-9_-]{2,}")

CLUSTER_ORDER = {
    "control_plane": 0,
    "orchestration": 1,
    "governed_app": 2,
    "tooling_harness": 3,
    "buildup_hotspot": 4,
    "rnd_frontier": 5,
}


def _split_identifier(token: str) -> list[str]:
    """Split camelCase, snake_case, kebab-case, and dot paths into normalized lowercase tokens."""
    expanded = re.sub(r"([a-z0-9])([A-Z])", r"\1_\2", token)
    parts = re.split(r"[^A-Za-z0-9]+", expanded.lower())
    return [p for p in parts if len(p) >= 3 and p not in STOPWORDS]


def _read_small_text(path: Path) -> str | None:
    try:
        if not path.is_file() or path.stat().st_size > MAX_TOKEN_FILE_BYTES:
            return None
        raw = path.read_bytes()
        if b"\x00" in raw:
            return None
        return raw.decode("utf-8", errors="replace")
    except OSError:
        return None


def _extract_manifest_deps(repo_dir: Path, tracked_files: list[str]) -> list[str]:
    deps: list[str] = []
    for rel in tracked_files:
        name = PurePosixPath(rel).name.lower()
        file_path = repo_dir / rel
        if name == "package.json":
            text = _read_small_text(file_path)
            if text:
                try:
                    data = json.loads(text)
                    for section in ("dependencies", "devDependencies", "peerDependencies"):
                        section_val = data.get(section)
                        if isinstance(section_val, dict):
                            deps.extend(str(k) for k in section_val.keys())
                except json.JSONDecodeError:
                    pass
        elif name == "pyproject.toml":
            text = _read_small_text(file_path)
            if text:
                for match in re.findall(r'"([A-Za-z0-9_.-]+)(?:[><=!~][^"]*)?"', text):
                    deps.append(match)
        elif name == "requirements.txt":
            text = _read_small_text(file_path)
            if text:
                for line in text.splitlines():
                    clean = line.split("#", 1)[0].strip()
                    if clean:
                        pkg = re.split(r"[><=!~\s\[]", clean, maxsplit=1)[0]
                        if pkg:
                            deps.append(pkg)
        elif name.endswith(".csproj"):
            text = _read_small_text(file_path)
            if text:
                try:
                    root = ET.fromstring(text)
                    for elem in root.iter():
                        if elem.tag.endswith("PackageReference") or elem.tag.endswith(
                            "ProjectReference"
                        ):
                            inc = elem.attrib.get("Include", "")
                            if inc:
                                deps.append(PurePosixPath(inc.replace("\\", "/")).stem)
                except ET.ParseError:
                    pass
    return deps


def extract_repo_profile(
    repo_dir: Path,
    repo_data: dict[str, Any],
    tracked_files: list[str],
) -> tuple[Counter[str], set[str]]:
    """Return (weighted TF token counts, structural token set for Jaccard)."""
    counts: Counter[str] = Counter()
    structural: set[str] = set()

    def add_token(tok: str, weight: int = 1, is_structural: bool = False) -> None:
        clean = tok.strip().lower()
        if len(clean) < 3 or clean in STOPWORDS:
            return
        counts[clean] += weight
        if is_structural:
            structural.add(clean)

    # 1. Practice-to-Ontology matches (strong architectural signal)
    for practice in repo_data.get("practices", []):
        rid = str(practice.get("ruleId", "")).strip().lower()
        if rid:
            add_token(rid, weight=4, is_structural=True)
            for sub in _split_identifier(rid):
                add_token(sub, weight=2, is_structural=True)
        for sub in _split_identifier(str(practice.get("ontologyAxis", ""))):
            add_token(sub, weight=1, is_structural=False)

    # 2. Lineage parents & canonical slug
    for parent in repo_data.get("lineageParents", []):
        norm_parent = str(parent).strip().lower().replace("-", "_")
        add_token(norm_parent, weight=3, is_structural=True)
        for sub in _split_identifier(norm_parent):
            add_token(sub, weight=2, is_structural=True)

    canonical = str(repo_data.get("canonicalSlug", "")).strip().lower().replace("-", "_")
    if canonical:
        add_token(canonical, weight=2, is_structural=True)

    # 3. Manifest dependencies
    for dep in _extract_manifest_deps(repo_dir, tracked_files):
        norm_dep = dep.lstrip("@").replace("/", "_").replace("-", "_").lower()
        add_token(norm_dep, weight=3, is_structural=True)
        for sub in _split_identifier(dep):
            add_token(sub, weight=2, is_structural=True)

    # 4. File paths, code imports, and README / source keywords (skip vendor/venv dirs for speed)
    for rel in tracked_files:
        pure = PurePosixPath(rel)
        if any(part in SKIP_SCAN_DIR_PARTS for part in pure.parts):
            continue
        for part in pure.parts:
            stem = PurePosixPath(part).stem
            for sub in _split_identifier(stem):
                add_token(sub, weight=2, is_structural=True)

        ext = pure.suffix.lower()
        if ext not in {".py", ".ts", ".tsx", ".js", ".jsx", ".cs", ".md", ".sh", ".json", ".sql"}:
            continue
        text = _read_small_text(repo_dir / rel)
        if not text:
            continue

        if ext == ".py":
            for m in PY_IMPORT_RE.finditer(text):
                raw_imp = m.group(1) or m.group(2) or ""
                for item in raw_imp.split(","):
                    mod = item.strip().split(" as ", 1)[0].strip()
                    if mod:
                        add_token(mod.replace(".", "_"), weight=3, is_structural=True)
                        for sub in _split_identifier(mod):
                            add_token(sub, weight=2, is_structural=True)
        elif ext in {".ts", ".tsx", ".js", ".jsx"}:
            for mod in JS_IMPORT_RE.findall(text):
                clean_mod = mod.lstrip("./").replace("/", "_").replace("-", "_")
                add_token(clean_mod, weight=3, is_structural=True)
                for sub in _split_identifier(mod):
                    add_token(sub, weight=2, is_structural=True)
        elif ext == ".cs":
            for ns in CS_USING_RE.findall(text):
                for sub in _split_identifier(ns):
                    add_token(sub, weight=2, is_structural=True)

        seen_in_file: Counter[str] = Counter()
        for raw_word in WORD_RE.findall(text):
            for sub in _split_identifier(raw_word):
                if seen_in_file[sub] < 4:
                    seen_in_file[sub] += 1
                    add_token(sub, weight=1, is_structural=False)

    return counts, structural


def classify_resource_cluster(repo: dict[str, Any], tokens: Counter[str]) -> str:
    """Deterministically classify each repo into one of 6 spatial terrain clusters."""
    side = str(repo.get("governanceSide", "rnd"))
    branch_count = int(repo.get("branchCount", 0))
    dirty_files = int(repo.get("dirtyFiles", 0))
    worktree_count = int(repo.get("worktreeCount", 0))
    has_breach = bool(repo.get("hasCriticalBreach", False))
    tier = str(repo.get("tier", "Undeclared"))
    repo_id_lower = str(repo.get("id", "")).lower()

    if worktree_count >= 1 or dirty_files >= 3 or branch_count > 3 or has_breach:
        return "buildup_hotspot"

    token_keys = set(tokens.keys()) | set(_split_identifier(repo_id_lower))

    if side == "rnd":
        return "rnd_frontier"

    id_tokens = set(_split_identifier(repo_id_lower))
    if id_tokens & {"client", "web", "frontend", "console", "hud", "ui", "policy"}:
        return "governed_app"

    if id_tokens & {"harness", "runner", "scheduler", "worker", "orchestrator", "router", "ingest"}:
        return "orchestration"

    if tier == "T3" or id_tokens & {
        "schema",
        "contracts",
        "contract",
        "ledger",
        "gateway",
        "audit",
        "platform",
        "kernel",
        "guard",
    }:
        return "control_plane"

    if token_keys & {"frontend", "console", "browser", "tsx"}:
        return "governed_app"

    if token_keys & {"schema", "contracts", "ledger", "gateway", "capability"}:
        return "control_plane"

    if token_keys & {"lease", "orchestration", "scheduler"}:
        return "orchestration"

    return "tooling_harness"


def _layout_territory(
    repos: list[dict[str, Any]],
    *,
    is_west: bool,
    sim_matrix: dict[tuple[str, str], float],
) -> dict[str, tuple[float, float]]:
    """Deterministic non-overlapping layout inside West [-4.85, -0.90] or East [+0.90, +4.85] x [-2.85, +2.85]."""
    n = len(repos)
    if n == 0:
        return {}

    def sort_key(r: dict[str, Any]) -> tuple[int, float, str]:
        rid = r["id"]
        sim_sum = sum(
            sim_matrix.get((min(rid, o["id"]), max(rid, o["id"])), 0.0)
            for o in repos
            if o["id"] != rid
        )
        return (CLUSTER_ORDER.get(r["resourceCluster"], 9), -round(sim_sum, 4), rid)

    ordered = sorted(repos, key=sort_key)

    x_min, x_max = (-4.65, -1.05) if is_west else (1.05, 4.65)
    z_min, z_max = (-2.65, 2.65)

    cols = max(1, min(4, math.ceil(math.sqrt(n * 0.85))))
    rows = max(1, math.ceil(n / cols))

    positions: dict[str, list[float]] = {}
    for idx, repo in enumerate(ordered):
        col = idx // rows
        row = idx % rows
        u = 0.5 if cols == 1 else col / (cols - 1)
        v = 0.5 if rows == 1 else row / (rows - 1)
        x = (x_max - u * (x_max - x_min)) if is_west else (x_min + u * (x_max - x_min))
        stagger = 0.28 if (col % 2 == 1 and rows > 1) else (-0.14 if rows > 1 else 0.0)
        z = z_min + v * (z_max - z_min) + stagger
        z = max(z_min, min(z_max, z))
        positions[repo["id"]] = [x, z]

    min_dist = 1.25 if n <= 10 else (1.02 if n <= 18 else 0.82)
    ids = [r["id"] for r in ordered]
    for _ in range(32):
        forces: dict[str, list[float]] = {rid: [0.0, 0.0] for rid in ids}
        for i in range(n):
            a = ids[i]
            ax, az = positions[a]
            for j in range(i + 1, n):
                b = ids[j]
                bx, bz = positions[b]
                dx = bx - ax
                dz = bz - az
                dist = math.hypot(dx, dz)
                if dist < 1e-4:
                    dx, dz, dist = 0.05, 0.05 * (1 if (i + j) % 2 == 0 else -1), 0.07
                ux, uz = dx / dist, dz / dist

                if dist < min_dist:
                    push = (min_dist - dist) * 0.45
                    forces[a][0] -= ux * push
                    forces[a][1] -= uz * push
                    forces[b][0] += ux * push
                    forces[b][1] += uz * push
                else:
                    sim = sim_matrix.get((min(a, b), max(a, b)), 0.0)
                    if sim > 0.22 and dist > min_dist * 1.15:
                        pull = (sim - 0.20) * 0.08
                        forces[a][0] += ux * pull
                        forces[a][1] += uz * pull
                        forces[b][0] -= ux * pull
                        forces[b][1] -= uz * pull

        for rid in ids:
            nx = max(x_min - 0.15, min(x_max + 0.15, positions[rid][0] + forces[rid][0]))
            nz = max(z_min - 0.20, min(z_max + 0.20, positions[rid][1] + forces[rid][1]))
            if is_west:
                nx = min(-0.85, max(-4.90, nx))
            else:
                nx = max(0.85, min(4.90, nx))
            nz = max(-2.95, min(2.95, nz))
            positions[rid] = [nx, nz]

    return {rid: (round(pos[0], 3), round(pos[1], 3)) for rid, pos in positions.items()}


def enrich_with_similarity_and_layout(
    repos: list[dict[str, Any]],
    repo_dirs: dict[str, Path],
    tracked_by_repo: dict[str, list[str]],
    *,
    similarity_threshold: float = 0.14,
    copy_fork_threshold: float = 0.72,
    compute_links: bool = True,
) -> tuple[list[dict[str, Any]], list[dict[str, Any]]]:
    """Compute TF-IDF + Jaccard similarity, clusters, copy-fork pairs, and West/East (x, z) coordinates.

    Returns (similarityLinks, copyForkPairs).
    """
    n = len(repos)
    if n == 0:
        return [], []

    profiles: dict[str, Counter[str]] = {}
    structural_sets: dict[str, set[str]] = {}
    df: Counter[str] = Counter()

    for repo in repos:
        rid = repo["id"]
        counts, struct = extract_repo_profile(
            repo_dirs[rid], repo, tracked_by_repo.get(rid, [])
        )
        profiles[rid] = counts
        structural_sets[rid] = struct
        for term in counts.keys():
            df[term] += 1

    idf: dict[str, float] = {
        term: math.log((n + 1.0) / (freq + 1.0)) + 1.0 for term, freq in df.items()
    }
    vectors: dict[str, dict[str, float]] = {}
    for rid, counts in profiles.items():
        raw_vec = {term: (1.0 + math.log(cnt)) * idf[term] for term, cnt in counts.items()}
        norm = math.sqrt(sum(val * val for val in raw_vec.values()))
        if norm > 0.0:
            vectors[rid] = {term: val / norm for term, val in raw_vec.items()}
        else:
            vectors[rid] = {}

    sim_matrix: dict[tuple[str, str], float] = {}
    neighbors: dict[str, list[dict[str, Any]]] = {r["id"]: [] for r in repos}
    similarity_links: list[dict[str, Any]] = []
    copy_fork_pairs: list[dict[str, Any]] = []

    if compute_links:
        repo_ids = sorted(r["id"] for r in repos)
        for i in range(len(repo_ids)):
            a = repo_ids[i]
            va = vectors[a]
            sa = structural_sets[a]
            for j in range(i + 1, len(repo_ids)):
                b = repo_ids[j]
                vb = vectors[b]
                sb = structural_sets[b]
                shared = set(va.keys()) & set(vb.keys())
                if not shared:
                    continue

                contributions = [(va[t] * vb[t], t) for t in shared]
                cosine = sum(c for c, _ in contributions)
                union_struct = sa | sb
                jaccard = (len(sa & sb) / len(union_struct)) if union_struct else 0.0
                score = round(min(1.0, max(0.0, 0.80 * cosine + 0.20 * jaccard)), 3)
                if score <= 0.0:
                    continue

                contributions.sort(key=lambda item: (-item[0], item[1]))
                shared_terms = [term for _, term in contributions[:4]]

                sim_matrix[(a, b)] = score
                if score >= 0.05:
                    neighbors[a].append(
                        {"repoId": b, "score": score, "sharedTerms": shared_terms}
                    )
                    neighbors[b].append(
                        {"repoId": a, "score": score, "sharedTerms": shared_terms}
                    )

                is_copy_fork = score >= copy_fork_threshold
                if is_copy_fork:
                    copy_fork_pairs.append(
                        {
                            "source": a,
                            "target": b,
                            "score": score,
                            "sharedTerms": shared_terms,
                        }
                    )

                if score >= similarity_threshold or is_copy_fork:
                    pct = round(score * 100)
                    similarity_links.append(
                        {
                            "source": a,
                            "target": b,
                            "kind": "similarity",
                            "isCopyFork": is_copy_fork,
                            "relation": f"copy-fork ({pct}%)"
                            if is_copy_fork
                            else f"similarity ({pct}%)",
                            "label": f"copy-fork {pct}%"
                            if is_copy_fork
                            else f"{pct}% similar",
                            "score": score,
                            "sharedTerms": shared_terms,
                        }
                    )

        similarity_links.sort(
            key=lambda item: (-item["score"], item["source"], item["target"])
        )
        copy_fork_pairs.sort(
            key=lambda item: (-item["score"], item["source"], item["target"])
        )

    for repo in repos:
        rid = repo["id"]
        repo["resourceCluster"] = classify_resource_cluster(repo, profiles[rid])
        top_neighbors = sorted(
            neighbors[rid], key=lambda item: (-item["score"], item["repoId"])
        )[:3]
        repo["similarRepos"] = top_neighbors

    west_repos = [r for r in repos if r["governanceSide"] == "ontology"]
    east_repos = [r for r in repos if r["governanceSide"] != "ontology"]

    west_coords = _layout_territory(west_repos, is_west=True, sim_matrix=sim_matrix)
    east_coords = _layout_territory(east_repos, is_west=False, sim_matrix=sim_matrix)

    for repo in repos:
        rid = repo["id"]
        if rid in west_coords:
            repo["x"], repo["z"] = west_coords[rid]
        else:
            repo["x"], repo["z"] = east_coords[rid]

    return similarity_links, copy_fork_pairs
