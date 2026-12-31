#!/usr/bin/env python3
"""Publish-gate zero-leak hygiene & privacy audit scanner for HoloTopo.

Generic, zero-pip Python 3 stdlib scanner suitable for public repositories and CI.
Verifies:
  1. Dynamic sibling repository name leak detection (via --work-dir).
  2. Built-in generic hygiene rules: local absolute paths, private LAN IPs,
     credentials/tokens/private keys, and non-placeholder email addresses.
  3. Optional private denylist files passed via --extra-denylist <json>
     (kept strictly outside the public repository!).
  4. Public attribution allowlist scoping (ensuring brand/author links appear
     only in permitted attribution/doc files and never inside demo datasets).
  5. Git commit history scan (author/committer names, emails, commit messages).
  6. Media metadata scan (PNG tEXt/iTXt/zTXt chunks + ffprobe/ffmpeg metadata
     and header/trailer ASCII strings on .webm/.mp4/.gif/.png assets).

Exit code 0 if and only if zero findings are detected; exit code 1 otherwise.
"""

from __future__ import annotations

import argparse
import json
import os
import re
import shutil
import struct
import subprocess
import sys
import zlib
from dataclasses import asdict, dataclass
from pathlib import Path
from typing import Any

SKIP_DIRS = frozenset(
    {
        ".git",
        "node_modules",
        "__pycache__",
        ".venv",
        "venv",
        "sandbox",
        ".vite",
        "test-results",
    }
)

TEXT_EXTENSIONS = frozenset(
    {
        ".py",
        ".ts",
        ".tsx",
        ".js",
        ".jsx",
        ".mjs",
        ".cjs",
        ".json",
        ".html",
        ".htm",
        ".css",
        ".scss",
        ".md",
        ".txt",
        ".yml",
        ".yaml",
        ".toml",
        ".ini",
        ".cfg",
        ".sh",
        ".bash",
        ".svg",
        ".xml",
        ".csv",
        ".sql",
        ".glsl",
        ".wgsl",
        ".env",
        ".gitignore",
        ".gitattributes",
        ".editorconfig",
    }
)

TEXT_FILENAMES = frozenset(
    {
        "LICENSE",
        "NOTICE",
        "Makefile",
        "Dockerfile",
        "Procfile",
        "README",
        "CHANGELOG",
        "CONTRIBUTING",
    }
)

MEDIA_EXTENSIONS = frozenset({".png", ".webm", ".mp4", ".gif", ".jpg", ".jpeg", ".webp"})

# Generic English / software-tooling words that may legitimately appear in docs/UI
# even if a sibling workspace directory shares that name. These are still audited
# in unambiguous repo/path/id contexts (e.g. work/<name>, github.com/*/<name>, "repoId": "<name>").
GENERIC_ENGLISH_DIRS = frozenset(
    {
        "art",
        "eval",
        "jobs",
        "lab",
        "lap1",
        "lap2",
        "lap3",
        "li",
        "link",
        "pm",
        "retro",
        "risk",
        "swarm",
        "temp",
        "trial",
        "architect",
        "baseline",
        "continuity",
        "design",
        "diagnostics",
        "glasses",
        "hermes",
        "homegrown",
        "listing",
        "outputs",
        "quality",
        "reports",
        "research",
        "researcher",
        "roundtable",
        "scheduling",
        "skeleton",
        "subtitles",
        "workspace",
        "worktrees",
    }
)

# Public CLI agent identifiers that legitimately appear as {"id": "<agent>"} in builder catalogs.
PUBLIC_AGENT_IDS = frozenset({"claude-code", "codex", "cursor", "hermes", "antigravity"})

PLACEHOLDER_EMAIL_DOMAINS = (
    "@example.invalid",
    "@example.com",
    "@example.org",
    "@example.net",
)

# Attribution strings and the ONLY paths where they are permitted to appear.
ATTRIBUTION_PATTERNS: list[tuple[str, re.Pattern[str]]] = [
    ("attribution:brand", re.compile(r"Steppe\s+Integrations", re.IGNORECASE)),
    ("attribution:author", re.compile(r"Derek\s+Ciula", re.IGNORECASE)),
    ("attribution:site_url", re.compile(r"https?://steppeintegrations\.com(?:/about/?)?", re.IGNORECASE)),
]

ATTRIBUTION_ALLOWED_EXACT = frozenset(
    {
        "LICENSE",
        "NOTICE",
        "README.md",
        "RECEIPTS.md",
        "frontend/index.html",
        "frontend/public/guide-offline.html",
        "frontend/src/components/site/SiteFooter.tsx",
        "frontend/src/pages/LandingPage.tsx",
        "frontend/src/pages/GuidePage.tsx",
        "scripts/audit_zero_leak.py",
        "scripts/capture_media.mjs",
    }
)

ATTRIBUTION_ALLOWED_PREFIXES = (
    "docs/",
    "frontend/dist/",
)


@dataclass
class Finding:
    check: str
    location: str
    rule: str
    excerpt: str


def _build_builtin_patterns() -> list[tuple[str, re.Pattern[str]]]:
    """Assemble generic leak regexes without embedding literal private/token prefixes in source."""
    p_home = "/" + "home" + "/"
    p_users = "/" + "Users" + "/"
    p_gho = "".join(["g", "h", "o", "_"])
    p_ghp = "".join(["g", "h", "p", "_"])
    p_ghpat = "".join(["github", "_pat", "_"])
    p_sk = "".join(["s", "k", "-"])
    p_gkey = "".join(["A", "I", "z", "a"])
    p_priv = "BEGIN " + "(?:RSA |EC |OPENSSH |PGP )?" + "PRIVATE" + " KEY"

    return [
        (
            "local_path:unix_home",
            re.compile(re.escape(p_home) + r"[A-Za-z0-9._-]+(?:/[^\s\"'`<>)]*)?"),
        ),
        (
            "local_path:macos_users",
            re.compile(re.escape(p_users) + r"[A-Za-z0-9._-]+(?:/[^\s\"'`<>)]*)?"),
        ),
        (
            "local_path:windows_drive",
            re.compile(r"(?<![A-Za-z0-9_])[A-Za-z]:\\(?:work|Users)\\[^\s\"'`<>)]*", re.IGNORECASE),
        ),
        (
            "lan_ip:rfc1918_192",
            re.compile(r"(?<![0-9.])192\.168\.\d{1,3}\.\d{1,3}(?![0-9.])"),
        ),
        (
            "lan_ip:rfc1918_10",
            re.compile(r"(?<![0-9.])10\.\d{1,3}\.\d{1,3}\.\d{1,3}(?![0-9.])"),
        ),
        (
            "lan_ip:rfc1918_172",
            re.compile(r"(?<![0-9.])172\.(?:1[6-9]|2\d|3[01])\.\d{1,3}\.\d{1,3}(?![0-9.])"),
        ),
        ("secret:oauth_token", re.compile(re.escape(p_gho) + r"[A-Za-z0-9_]{10,}")),
        ("secret:pat_token", re.compile(re.escape(p_ghp) + r"[A-Za-z0-9_]{10,}")),
        ("secret:fine_pat_token", re.compile(re.escape(p_ghpat) + r"[A-Za-z0-9_]{16,}")),
        ("secret:api_sk_token", re.compile(r"(?<![A-Za-z0-9_-])" + re.escape(p_sk) + r"[A-Za-z0-9_-]{18,}")),
        ("secret:google_api_key", re.compile(re.escape(p_gkey) + r"[0-9A-Za-z_-]{20,}")),
        ("secret:private_key_pem", re.compile(p_priv)),
    ]


EMAIL_RE = re.compile(r"(?<![A-Za-z0-9._%+-])([A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,})(?![A-Za-z0-9._%+-])")


def _clip(text: str, start: int, end: int, radius: int = 32) -> str:
    lo = max(0, start - radius)
    hi = min(len(text), end + radius)
    snippet = text[lo:hi].replace("\n", " ").replace("\r", " ")
    return snippet[:120]


def _is_text_file(path: Path) -> bool:
    if path.name in TEXT_FILENAMES or path.suffix.lower() in TEXT_EXTENSIONS:
        return True
    try:
        with path.open("rb") as fh:
            head = fh.read(2048)
        if not head:
            return False
        return b"\x00" not in head
    except OSError:
        return False


def _is_attribution_allowed(rel_posix: str) -> bool:
    if rel_posix in ATTRIBUTION_ALLOWED_EXACT:
        return True
    return any(rel_posix.startswith(pref) for pref in ATTRIBUTION_ALLOWED_PREFIXES)


def _compile_sibling_rules(
    work_dir: Path | None, self_name: str
) -> tuple[list[tuple[str, re.Pattern[str], bool]], int]:
    """Build fast batched dynamic sibling-repo leak patterns from --work-dir.

    Returns (rules, sibling_count), where each rule is (prefix, pattern, dynamic_match_label).
    """
    if not work_dir or not work_dir.is_dir():
        return [], 0

    strict_terms: list[str] = []
    dot_terms: list[str] = []
    ctx_std_terms: list[str] = []
    ctx_agent_terms: list[str] = []
    count = 0

    for entry in sorted(work_dir.iterdir(), key=lambda p: p.name):
        if not entry.is_dir():
            continue
        name = entry.name
        low = name.lower()
        if name == self_name or low == "holotopo":
            continue
        count += 1

        if name.startswith("."):
            dot_terms.append(name)
            continue

        is_generic = low in GENERIC_ENGLISH_DIRS or (len(name) < 6 and re.fullmatch(r"[a-z]+", low))
        if not is_generic:
            strict_terms.append(name)
        elif low in PUBLIC_AGENT_IDS:
            ctx_agent_terms.append(name)
        else:
            ctx_std_terms.append(name)

    rules: list[tuple[str, re.Pattern[str], bool]] = []
    if strict_terms:
        alt = "|".join(re.escape(t) for t in sorted(strict_terms, key=len, reverse=True))
        rules.append(
            (
                "sibling_repo",
                re.compile(rf"(?<![A-Za-z0-9_])({alt})(?![A-Za-z0-9_])", re.IGNORECASE),
                True,
            )
        )
    if dot_terms:
        alt = "|".join(re.escape(t) for t in sorted(dot_terms, key=len, reverse=True))
        rules.append(
            (
                "sibling_dotdir",
                re.compile(rf"(?:~|work)[/\\]({alt})(?:[/\\\"'\s]|$)", re.IGNORECASE),
                True,
            )
        )
    if ctx_std_terms:
        alt = "|".join(re.escape(t) for t in sorted(ctx_std_terms, key=len, reverse=True))
        rules.append(
            (
                "sibling_repo_ctx",
                re.compile(
                    rf"(?:(?:~\/work|\bwork)[/\\]({alt})(?=[/\\\s\"'),\]]|$)"
                    rf"|github\.com/[A-Za-z0-9_.-]+/({alt})(?=[/\s\"'),.\]]|$)"
                    rf"|\"(?:repoId|repo_id|canonicalSlug|canonical_slug|id)\"\s*:\s*\"({alt})\")",
                    re.IGNORECASE,
                ),
                True,
            )
        )
    if ctx_agent_terms:
        alt = "|".join(re.escape(t) for t in sorted(ctx_agent_terms, key=len, reverse=True))
        rules.append(
            (
                "sibling_repo_ctx",
                re.compile(
                    rf"(?:(?:~\/work|\bwork)[/\\]({alt})(?=[/\\\s\"'),\]]|$)"
                    rf"|github\.com/[A-Za-z0-9_.-]+/({alt})(?=[/\s\"'),.\]]|$)"
                    rf"|\"(?:repoId|repo_id|canonicalSlug|canonical_slug)\"\s*:\s*\"({alt})\")",
                    re.IGNORECASE,
                ),
                True,
            )
        )
    return rules, count


def _load_extra_denylists(
    paths: list[Path],
) -> tuple[list[tuple[str, re.Pattern[str], bool]], set[str]]:
    """Load external private denylist JSON files without storing them in this repo."""
    word_terms: list[str] = []
    substr_terms: list[str] = []
    port_terms: list[str] = []
    allowed_git_emails: set[str] = set()

    for path in paths:
        data = json.loads(path.read_text(encoding="utf-8"))
        for term in data.get("word_terms", []):
            t = str(term).strip()
            if t:
                word_terms.append(t)
        for term in data.get("substring_terms", []):
            t = str(term)
            if t:
                substr_terms.append(t)
        for port in data.get("port_terms", []):
            p = str(port).strip()
            if p:
                port_terms.append(p)
        for email in data.get("allowed_git_emails", []):
            e = str(email).strip().lower()
            if e:
                allowed_git_emails.add(e)

    rules: list[tuple[str, re.Pattern[str], bool]] = []
    if word_terms:
        alt = "|".join(re.escape(t) for t in sorted(set(word_terms), key=len, reverse=True))
        rules.append(
            (
                "extra_word",
                re.compile(rf"(?<![A-Za-z0-9_])({alt})(?![A-Za-z0-9_])", re.IGNORECASE),
                True,
            )
        )
    if substr_terms:
        alt = "|".join(re.escape(t) for t in sorted(set(substr_terms), key=len, reverse=True))
        rules.append(("extra_substr", re.compile(rf"({alt})", re.IGNORECASE), True))
    if port_terms:
        alt = "|".join(re.escape(p) for p in sorted(set(port_terms), key=len, reverse=True))
        rules.append(
            (
                "extra_port",
                re.compile(rf"(?<![A-Za-z0-9_])({alt})(?![A-Za-z0-9_])"),
                True,
            )
        )
    return rules, allowed_git_emails


def _scan_text_blob(
    text: str,
    location: str,
    check_name: str,
    *,
    all_rules: list[tuple[str, re.Pattern[str], bool]],
    allowed_emails: set[str] | None = None,
    allow_noreply_github: bool = False,
) -> list[Finding]:
    findings: list[Finding] = []
    seen_rules: set[str] = set()

    for rule_prefix, pattern, dynamic_label in all_rules:
        for m in pattern.finditer(text):
            if dynamic_label:
                matched = next((g for g in m.groups() if g), m.group(0))
                rule_name = f"{rule_prefix}:{matched.lower()}"
            else:
                rule_name = rule_prefix
            if rule_name in seen_rules:
                continue
            seen_rules.add(rule_name)
            findings.append(
                Finding(
                    check=check_name,
                    location=location,
                    rule=rule_name,
                    excerpt=_clip(text, m.start(), m.end()),
                )
            )
            if not dynamic_label:
                break

    for m in EMAIL_RE.finditer(text):
        email = m.group(1).lower()
        if any(email.endswith(dom) for dom in PLACEHOLDER_EMAIL_DOMAINS):
            continue
        if allowed_emails and email in allowed_emails:
            continue
        if allow_noreply_github and email.endswith("@users.noreply.github.com"):
            continue
        # Ignore benign scoped package or version strings like foo@1.2.3
        if re.search(r"@\d", email):
            continue
        findings.append(
            Finding(
                check=check_name,
                location=location,
                rule="email:non_placeholder",
                excerpt=_clip(text, m.start(), m.end()),
            )
        )
        break

    return findings


def _extract_png_text_chunks(path: Path) -> str:
    """Extract all tEXt, iTXt, and zTXt metadata chunks from a PNG file."""
    raw = path.read_bytes()
    if len(raw) < 8 or raw[:8] != b"\x89PNG\r\n\x1a\n":
        return ""
    pos = 8
    chunks: list[str] = []
    while pos + 12 <= len(raw):
        length = struct.unpack(">I", raw[pos : pos + 4])[0]
        ctype = raw[pos + 4 : pos + 8]
        data = raw[pos + 8 : pos + 8 + length]
        pos += 12 + length
        if ctype == b"tEXt":
            chunks.append(data.decode("latin-1", errors="replace"))
        elif ctype == b"iTXt":
            chunks.append(data.decode("utf-8", errors="replace"))
        elif ctype == b"zTXt":
            nul = data.find(b"\x00")
            if nul != -1 and nul + 2 <= len(data):
                key = data[:nul].decode("latin-1", errors="replace")
                try:
                    val = zlib.decompress(data[nul + 2 :]).decode("latin-1", errors="replace")
                except zlib.error:
                    val = ""
                chunks.append(f"{key}={val}")
        if ctype == b"IEND":
            break
    return "\n".join(chunks)


def _find_ffmpeg_tool() -> tuple[str | None, str | None]:
    """Locate ffprobe or ffmpeg dynamically (never hardcode user home paths)."""
    ffprobe = shutil.which("ffprobe")
    if ffprobe:
        return ("ffprobe", ffprobe)
    ffmpeg = shutil.which("ffmpeg")
    if ffmpeg:
        return ("ffmpeg", ffmpeg)
    pw_cache = Path.home() / ".cache" / "ms-playwright"
    if pw_cache.is_dir():
        for cand in sorted(pw_cache.glob("ffmpeg-*/ffmpeg-linux"), reverse=True):
            if cand.is_file() and os.access(cand, os.X_OK):
                return ("ffmpeg", str(cand))
    return (None, None)


def _extract_media_metadata(path: Path, media_tool: tuple[str | None, str | None]) -> str:
    parts: list[str] = []
    ext = path.suffix.lower()

    if ext == ".png":
        png_txt = _extract_png_text_chunks(path)
        if png_txt:
            parts.append(png_txt)

    tool_kind, tool_bin = media_tool
    if tool_kind == "ffprobe" and tool_bin and ext in {".webm", ".mp4", ".gif", ".png", ".jpg", ".jpeg", ".webp"}:
        proc = subprocess.run(
            [tool_bin, "-v", "quiet", "-show_format", "-show_streams", "-print_format", "json", str(path)],
            capture_output=True,
            text=True,
            timeout=10,
            check=False,
        )
        if proc.stdout:
            parts.append(proc.stdout)
    elif tool_kind == "ffmpeg" and tool_bin and ext in {".webm", ".mp4", ".gif"}:
        proc = subprocess.run(
            [tool_bin, "-v", "error", "-i", str(path), "-f", "ffmetadata", "-"],
            capture_output=True,
            text=True,
            timeout=10,
            check=False,
        )
        if proc.stdout:
            parts.append(proc.stdout)

    # Also inspect printable ASCII sequences in header & trailer (64 KB each) for raw path/string leaks
    try:
        size = path.stat().st_size
        with path.open("rb") as fh:
            head = fh.read(65536)
            tail = b""
            if size > 65536:
                fh.seek(max(0, size - 65536))
                tail = fh.read(65536)
        blob = head + b"\n" + tail
        ascii_runs = re.findall(rb"[\x20-\x7e]{6,}", blob)
        if ascii_runs:
            parts.append("\n".join(r.decode("ascii", errors="ignore") for r in ascii_runs[:2000]))
    except OSError:
        pass

    return "\n".join(parts)


def _scan_git_history(
    root: Path,
    all_rules: list[tuple[str, re.Pattern[str], bool]],
    allowed_git_emails: set[str],
) -> tuple[list[Finding], int]:
    if not (root / ".git").exists():
        return [], 0

    env = {**os.environ, "GIT_OPTIONAL_LOCKS": "0"}
    proc = subprocess.run(
        ["git", "-C", str(root), "log", "--all", "--format=%H%x1f%an%x1f%ae%x1f%cn%x1f%ce%x1f%s%x1f%b%x1e"],
        capture_output=True,
        text=True,
        env=env,
        timeout=15,
        check=False,
    )
    if proc.returncode != 0 or not proc.stdout.strip():
        return [], 0

    findings: list[Finding] = []
    commits_scanned = 0
    for rec in proc.stdout.split("\x1e"):
        rec = rec.strip()
        if not rec:
            continue
        fields = rec.split("\x1f")
        if len(fields) < 6:
            continue
        commits_scanned += 1
        sha = fields[0][:10]
        an, ae, cn, ce, subj = fields[1], fields[2], fields[3], fields[4], fields[5]
        body = fields[6] if len(fields) > 6 else ""
        combined = f"{an} {ae} {cn} {ce}\n{subj}\n{body}"
        findings.extend(
            _scan_text_blob(
                combined,
                f"git:{sha}",
                "git_history",
                all_rules=all_rules,
                allowed_emails=allowed_git_emails,
                allow_noreply_github=True,
            )
        )
    return findings, commits_scanned


def run_audit(
    root: Path,
    work_dir: Path | None,
    extra_denylists: list[Path],
) -> dict[str, Any]:
    builtin_rules = [(name, pat, False) for name, pat in _build_builtin_patterns()]
    sibling_rules, sibling_count = _compile_sibling_rules(work_dir, root.name)
    extra_rules, allowed_git_emails = _load_extra_denylists(extra_denylists)

    all_rules = builtin_rules + sibling_rules + extra_rules
    media_tool = _find_ffmpeg_tool()

    findings: list[Finding] = []
    text_files_scanned = 0
    media_files_scanned = 0

    for dirpath, dirnames, filenames in os.walk(root):
        dirnames[:] = sorted(d for d in dirnames if d not in SKIP_DIRS)
        for fname in sorted(filenames):
            fpath = Path(dirpath) / fname
            rel_posix = fpath.relative_to(root).as_posix()
            ext = fpath.suffix.lower()

            if ext in MEDIA_EXTENSIONS:
                if (
                    rel_posix.startswith("frontend/public/")
                    or rel_posix.startswith("docs/media/")
                    or rel_posix.startswith("frontend/dist/")
                ):
                    media_files_scanned += 1
                    meta_text = _extract_media_metadata(fpath, media_tool)
                    if meta_text:
                        findings.extend(
                            _scan_text_blob(
                                meta_text,
                                rel_posix,
                                "media_metadata",
                                all_rules=all_rules,
                            )
                        )
                continue

            if not _is_text_file(fpath):
                continue

            try:
                content = fpath.read_text(encoding="utf-8", errors="replace")
            except OSError:
                continue

            text_files_scanned += 1

            # 1-3: Builtin + dynamic sibling repos + extra denylist + email check
            findings.extend(
                _scan_text_blob(
                    content,
                    rel_posix,
                    "text_scan",
                    all_rules=all_rules,
                )
            )

            # 4: Attribution allowlist scoping check
            if not _is_attribution_allowed(rel_posix):
                for attr_rule, attr_pat in ATTRIBUTION_PATTERNS:
                    m = attr_pat.search(content)
                    if m:
                        findings.append(
                            Finding(
                                check="attribution_scope",
                                location=rel_posix,
                                rule=attr_rule,
                                excerpt=_clip(content, m.start(), m.end()),
                            )
                        )

    # 5: Git history scan
    git_findings, commits_scanned = _scan_git_history(root, all_rules, allowed_git_emails)
    findings.extend(git_findings)

    return {
        "passed": len(findings) == 0,
        "findingCount": len(findings),
        "root": str(root),
        "workDirScanned": str(work_dir) if work_dir and work_dir.is_dir() else None,
        "siblingDirsChecked": sibling_count,
        "extraDenylistCount": len(extra_denylists),
        "textFilesScanned": text_files_scanned,
        "mediaFilesScanned": media_files_scanned,
        "mediaInspector": media_tool[0] or "native-only",
        "gitCommitsScanned": commits_scanned,
        "findings": [asdict(f) for f in findings],
    }


def _resolve_default_work_dir(root: Path, explicit: str | None, disable: bool) -> Path | None:
    if disable:
        return None
    if explicit:
        return Path(explicit).resolve()
    parent = root.parent
    if not parent.is_dir() or parent == Path("/") or parent == Path("/tmp"):
        return None
    siblings = [p for p in parent.iterdir() if p.is_dir() and p.name != root.name]
    return parent if len(siblings) >= 2 else None


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(
        description="HoloTopo publish-gate zero-leak privacy & hygiene audit scanner."
    )
    parser.add_argument(
        "--root",
        default=str(Path(__file__).resolve().parent.parent),
        help="Repository root directory to audit (default: repo root).",
    )
    parser.add_argument(
        "--work-dir",
        default=None,
        help="Workspace directory containing sibling repos to check dynamically (default: parent dir if multi-repo).",
    )
    parser.add_argument(
        "--no-work-dir",
        action="store_true",
        help="Skip dynamic sibling workspace directory scanning.",
    )
    parser.add_argument(
        "--extra-denylist",
        action="append",
        default=[],
        help="Optional external JSON denylist file path (kept outside public repo). Repeatable.",
    )
    parser.add_argument(
        "--json",
        action="store_true",
        help="Emit full structured JSON report to stdout.",
    )
    args = parser.parse_args(argv)

    root = Path(args.root).resolve()
    work_dir = _resolve_default_work_dir(root, args.work_dir, args.no_work_dir)
    extra_paths = [Path(p).resolve() for p in args.extra_denylist]

    report = run_audit(root, work_dir, extra_paths)

    if args.json:
        print(json.dumps(report, indent=2))
    else:
        status = "PASS (0 leaks)" if report["passed"] else f"FAIL ({report['findingCount']} findings)"
        print(f"HoloTopo Zero-Leak Audit: {status}")
        print(
            f"  Scanned: {report['textFilesScanned']} text files, "
            f"{report['mediaFilesScanned']} media files ({report['mediaInspector']}), "
            f"{report['gitCommitsScanned']} git commits, "
            f"{report['siblingDirsChecked']} sibling workspace dirs, "
            f"{report['extraDenylistCount']} extra denylist(s)."
        )
        for item in report["findings"][:50]:
            print(f"  [LEAK] ({item['check']}) {item['location']} :: {item['rule']} -> {item['excerpt']}")
        if len(report["findings"]) > 50:
            print(f"  ... and {len(report['findings']) - 50} more findings (re-run with --json).")

    return 0 if report["passed"] else 1


if __name__ == "__main__":
    sys.exit(main())
