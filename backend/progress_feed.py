"""Read-only, TTL-cached generic Progress Feed adapter.

Ingests a declarative external JSON status feed (workstreams, crew agents, scheduled shifts),
detects case-collision duplicate identities and orphan-blocked workstreams, maps agents and
workstreams onto local repository IDs, and builds Tripartite Crew <-> Workstream <-> Repo flow
and chronological check-in hops with honest offline/disabled degradation.
"""

from __future__ import annotations

import json
import re
import threading
import time
import urllib.error
import urllib.request
from datetime import datetime, timezone
from typing import Any, Iterable

from .manifest import ManifestConfig

_CACHE_LOCK = threading.Lock()
_CACHE: dict[
    tuple[str, tuple[tuple[str, str], ...], tuple[str, ...]], tuple[float, dict[str, Any]]
] = {}

GENERIC_ROLE_WORDS = frozenset(
    {"agent", "worker", "bot", "lead", "pilot", "crew", "member", "dev", "eng", "team", "ops", "ai"}
)
TOKEN_SPLIT_RE = re.compile(r"[^a-z0-9]+")


def clear_progress_cache() -> None:
    """Clear the in-memory progressFeed TTL cache (useful in tests or forced refresh)."""
    with _CACHE_LOCK:
        _CACHE.clear()


def empty_repo_crew() -> dict[str, Any]:
    """Return the canonical empty per-repo `crew` rollup."""
    return {
        "agents": [],
        "activeCount": 0,
        "recentCount": 0,
        "idleCount": 0,
        "workstreamCount": 0,
        "blockedItems": 0,
        "openItems": 0,
        "doneItems": 0,
        "workstreams": [],
    }


def _degraded_feed(*, enabled: bool, status: str, url: str | None, reason: str) -> dict[str, Any]:
    return {
        "enabled": enabled,
        "connected": False,
        "status": status,
        "url": url,
        "pct": None,
        "total": None,
        "done": None,
        "blocked": None,
        "open": None,
        "activeCount": None,
        "leader": None,
        "generatedAt": None,
        "sections": [],
        "agents": [],
        "jobs": [],
        "flow": {
            "agents": [],
            "workstreams": [],
            "repos": [],
            "agentToWorkstream": [],
            "workstreamToRepo": [],
            "orphanBlockerCount": 0,
            "identityCollisions": [],
        },
        "checkinHops": [],
        "byRepo": {},
        "reason": reason,
    }


def _epoch_to_iso(raw_ts: Any) -> tuple[float | None, str | None]:
    if isinstance(raw_ts, (int, float)) and raw_ts > 0:
        sec = float(raw_ts) / 1000.0 if raw_ts > 1e12 else float(raw_ts)
        dt = datetime.fromtimestamp(sec, tz=timezone.utc)
        return sec, dt.strftime("%Y-%m-%dT%H:%M:%SZ")
    if isinstance(raw_ts, str) and raw_ts.strip():
        txt = raw_ts.strip()
        try:
            num = float(txt)
            if num > 0:
                sec = num / 1000.0 if num > 1e12 else num
                dt = datetime.fromtimestamp(sec, tz=timezone.utc)
                return sec, dt.strftime("%Y-%m-%dT%H:%M:%SZ")
        except ValueError:
            pass
        iso_txt = txt[:-1] + "+00:00" if txt.endswith("Z") else txt
        try:
            dt = datetime.fromisoformat(iso_txt)
            if dt.tzinfo is None:
                dt = dt.replace(tzinfo=timezone.utc)
            dt_utc = dt.astimezone(timezone.utc)
            return dt_utc.timestamp(), dt_utc.strftime("%Y-%m-%dT%H:%M:%SZ")
        except ValueError:
            pass
    return None, None


def _format_age(age_seconds: int | None) -> str:
    if age_seconds is None:
        return "unknown"
    if age_seconds < 60:
        return "just now"
    if age_seconds < 3600:
        return f"{age_seconds // 60}m ago"
    if age_seconds < 86400:
        return f"{age_seconds // 3600}h {(age_seconds % 3600) // 60}m ago"
    return f"{age_seconds // 86400}d ago"


def _format_countdown(in_seconds: int | None, fallback_state: str) -> str:
    if in_seconds is None:
        return fallback_state or "scheduled"
    if in_seconds >= 0:
        if in_seconds < 60:
            return "in <1m"
        if in_seconds < 3600:
            return f"in {in_seconds // 60}m"
        if in_seconds < 86400:
            return f"in {in_seconds // 3600}h {(in_seconds % 3600) // 60}m"
        return f"in {in_seconds // 86400}d {(in_seconds % 86400) // 3600}h"
    abs_s = abs(in_seconds)
    if abs_s < 60:
        return "overdue <1m"
    if abs_s < 3600:
        return f"overdue {abs_s // 60}m"
    if abs_s < 86400:
        return f"overdue {abs_s // 3600}h {(abs_s % 3600) // 60}m"
    return f"overdue {abs_s // 86400}d"


def _norm_slug(text: str) -> str:
    return re.sub(r"[^a-z0-9]+", "-", text.strip().lower()).strip("-")


def _extract_words(text: str) -> set[str]:
    return {tok for tok in TOKEN_SPLIT_RE.split(text.lower()) if len(tok) >= 3}


def _map_text_to_repo(
    candidates: list[str],
    *,
    thread_repo_map: dict[str, str],
    known_repos_sorted: list[str],
    known_lower: dict[str, str],
) -> str | None:
    for raw in candidates:
        if not raw:
            continue
        low = raw.strip().lower()
        stripped = low.lstrip("#")
        for key in (low, stripped):
            mapped = thread_repo_map.get(key)
            if mapped and mapped.lower() in known_lower:
                return known_lower[mapped.lower()]

    map_keys_sorted = sorted(thread_repo_map.keys(), key=lambda k: (-len(k), k))
    for raw in candidates:
        if not raw:
            continue
        low = raw.strip().lower()
        low_norm = _norm_slug(low)
        for mk in map_keys_sorted:
            mk_clean = mk.lstrip("#")
            if not mk_clean:
                continue
            if mk_clean in low or _norm_slug(mk_clean) in low_norm:
                mapped = thread_repo_map[mk]
                if mapped.lower() in known_lower:
                    return known_lower[mapped.lower()]

    for raw in candidates:
        if not raw:
            continue
        low = raw.strip().lower()
        low_norm = _norm_slug(low)
        for rid in known_repos_sorted:
            rid_low = rid.lower()
            if rid_low in low or _norm_slug(rid_low) in low_norm:
                return rid

    return None


def _http_fetch_progress(url: str, timeout: float) -> tuple[dict[str, Any] | None, str | None]:
    req = urllib.request.Request(
        url,
        headers={
            "User-Agent": "HoloTopo/1.0",
            "Accept": "application/json",
        },
        method="GET",
    )
    try:
        with urllib.request.urlopen(req, timeout=timeout) as resp:
            raw = resp.read().decode("utf-8", errors="replace")
        parsed = json.loads(raw)
        if not isinstance(parsed, dict):
            return None, "Progress feed returned non-object JSON payload."
        return parsed, None
    except urllib.error.HTTPError as err:
        try:
            code = int(err.code)
        finally:
            err.close()
        return None, f"Progress feed HTTP {code}"
    except (urllib.error.URLError, TimeoutError, OSError) as exc:
        reason = getattr(exc, "reason", exc)
        return None, f"Progress feed unreachable: {type(reason).__name__}"
    except json.JSONDecodeError as exc:
        return None, f"Progress feed invalid JSON: {exc.msg}"


def _parse_and_enrich(
    raw: dict[str, Any],
    *,
    url: str,
    thread_repo_map: dict[str, str],
    known_repo_ids: list[str],
    now_utc: datetime,
) -> dict[str, Any]:
    now_ts = now_utc.timestamp()
    known_sorted = sorted({str(r) for r in known_repo_ids if r}, key=lambda s: (-len(s), s))
    known_lower = {r.lower(): r for r in known_sorted}

    _, generated_at = _epoch_to_iso(
        raw.get("generated") or raw.get("generatedAt") or raw.get("generated_at")
    )

    # --- 1. Parse raw agents + case-collision identity detection ---
    raw_agents = raw.get("agents") if isinstance(raw.get("agents"), list) else []
    variants_by_canon: dict[str, list[str]] = {}
    for a in raw_agents:
        if not isinstance(a, dict):
            continue
        raw_name = str(a.get("name") or "").strip()
        if not raw_name:
            continue
        canon = raw_name.lower()
        variants = variants_by_canon.setdefault(canon, [])
        if raw_name not in variants:
            variants.append(raw_name)

    identity_collisions = [
        {"canonical": canon, "variants": variants}
        for canon, variants in sorted(variants_by_canon.items())
        if len(variants) >= 2
    ]
    collision_canon_set = {c["canonical"] for c in identity_collisions}

    status_rank = {"active": 0, "recent": 1, "idle": 2}
    agents: list[dict[str, Any]] = []
    checkin_hops: list[dict[str, Any]] = []

    for idx, a in enumerate(raw_agents):
        if not isinstance(a, dict):
            continue
        name = str(a.get("name") or "").strip()
        if not name:
            continue
        canon = name.lower()
        role = str(a.get("role") or "crew").strip()
        raw_status = str(a.get("status") or "idle").strip().lower()
        status = raw_status if raw_status in ("active", "recent", "idle") else "idle"
        thread = str(a.get("thread") or "").strip()

        last_seen_epoch, last_seen_iso = _epoch_to_iso(
            a.get("last_seen") if "last_seen" in a else a.get("lastSeen")
        )
        age_sec = max(0, int(round(now_ts - last_seen_epoch))) if last_seen_epoch is not None else None

        repo_id = _map_text_to_repo(
            [thread, role],
            thread_repo_map=thread_repo_map,
            known_repos_sorted=known_sorted,
            known_lower=known_lower,
        )
        agent_id = f"agent:{name}:{idx}"
        agent_obj = {
            "id": agent_id,
            "name": name,
            "canonicalName": canon,
            "role": role,
            "status": status,
            "lastSeen": last_seen_epoch,
            "lastSeenAt": last_seen_iso,
            "lastSeenAgeSeconds": age_sec,
            "lastSeenLabel": _format_age(age_sec),
            "thread": thread,
            "repoId": repo_id,
            "duplicateIdentity": canon in collision_canon_set,
            "workstreamIds": [],
        }
        agents.append(agent_obj)

        if last_seen_epoch is not None and last_seen_iso is not None:
            thread_tag = f" on #{thread.lstrip('#')}" if thread else ""
            checkin_hops.append(
                {
                    "id": f"crew-checkin-{_norm_slug(name)}-{int(last_seen_epoch)}-{idx}",
                    "timestamp": last_seen_iso,
                    "repoId": repo_id or "",
                    "kind": "crew_checkin",
                    "agentName": name,
                    "agentStatus": status,
                    "role": role,
                    "thread": thread,
                    "label": f"{name} ({role}) {status}{thread_tag}",
                    "severity": "ok",
                }
            )

    agents.sort(
        key=lambda item: (
            status_rank.get(item["status"], 9),
            -(item["lastSeen"] or 0.0),
            item["name"].lower(),
            item["name"],
        )
    )
    checkin_hops.sort(key=lambda h: (h["timestamp"], h["agentName"], h["id"]))

    # --- 2. Parse sections (workstreams) + map to repos & link agents ---
    raw_sections = raw.get("sections") if isinstance(raw.get("sections"), list) else []
    sections: list[dict[str, Any]] = []
    agent_to_ws_edges: list[dict[str, Any]] = []
    ws_to_repo_edges: list[dict[str, Any]] = []

    computed_total = 0
    computed_done = 0
    computed_blocked = 0
    computed_open = 0

    for s_idx, sec in enumerate(raw_sections):
        if not isinstance(sec, dict):
            continue
        title = str(sec.get("title") or f"Workstream {s_idx + 1}").strip()
        raw_items = sec.get("items") if isinstance(sec.get("items"), list) else []
        items: list[dict[str, Any]] = []
        done_cnt = 0
        blocked_cnt = 0
        open_cnt = 0
        item_titles: list[str] = []

        for i_idx, item in enumerate(raw_items):
            if not isinstance(item, dict):
                continue
            it_title = str(item.get("title") or item.get("name") or f"Item {i_idx + 1}").strip()
            raw_state = str(item.get("state") or "open").strip().lower()
            state = raw_state if raw_state in ("done", "open", "blocked") else "open"
            if state == "done":
                done_cnt += 1
            elif state == "blocked":
                blocked_cnt += 1
            else:
                open_cnt += 1
            item_titles.append(it_title)
            items.append(
                {
                    "id": str(item.get("id") or f"{s_idx}-{i_idx}"),
                    "title": it_title,
                    "state": state,
                }
            )

        total_items = len(items)
        if total_items == 0 and isinstance(sec.get("done"), int):
            done_cnt = int(sec["done"])
            total_items = max(done_cnt, int(sec.get("total") or done_cnt))
            open_cnt = max(0, total_items - done_cnt)

        sec_pct = (
            int(round(float(sec["pct"])))
            if isinstance(sec.get("pct"), (int, float))
            else (round(100 * done_cnt / total_items) if total_items > 0 else 0)
        )

        computed_total += total_items
        computed_done += done_cnt
        computed_blocked += blocked_cnt
        computed_open += open_cnt

        sec_repo_id = _map_text_to_repo(
            [title, " ".join(item_titles)],
            thread_repo_map=thread_repo_map,
            known_repos_sorted=known_sorted,
            known_lower=known_lower,
        )
        ws_id = f"ws-{s_idx}"
        sec_blob = (title + " " + " ".join(item_titles)).lower()
        sec_words = _extract_words(sec_blob)

        assigned_agents: list[str] = []
        assigned_active_or_recent = 0

        for agent in agents:
            matched = False
            if sec_repo_id and agent["repoId"] == sec_repo_id:
                matched = True
            else:
                thread_clean = agent["thread"].lstrip("#").lower()
                if len(thread_clean) >= 2 and thread_clean in sec_blob:
                    matched = True
                else:
                    role_words = _extract_words(agent["role"]) - GENERIC_ROLE_WORDS
                    if role_words and (role_words & sec_words):
                        matched = True

            if matched:
                assigned_agents.append(agent["name"])
                agent["workstreamIds"].append(ws_id)
                if agent["status"] in ("active", "recent"):
                    assigned_active_or_recent += 1
                agent_to_ws_edges.append(
                    {
                        "source": agent["id"],
                        "target": ws_id,
                        "agentName": agent["name"],
                        "workstreamTitle": title,
                        "status": agent["status"],
                    }
                )

        is_orphan_blocked = blocked_cnt > 0 and assigned_active_or_recent == 0
        sections.append(
            {
                "id": ws_id,
                "title": title,
                "done": done_cnt,
                "total": total_items,
                "blockedCount": blocked_cnt,
                "openCount": open_cnt,
                "pct": sec_pct,
                "repoId": sec_repo_id,
                "assignedAgents": assigned_agents,
                "assignedActiveOrRecent": assigned_active_or_recent,
                "isOrphanBlocked": is_orphan_blocked,
                "items": items,
            }
        )

        if sec_repo_id:
            ws_to_repo_edges.append(
                {
                    "source": ws_id,
                    "target": sec_repo_id,
                    "workstreamTitle": title,
                    "repoId": sec_repo_id,
                    "isOrphanBlocked": is_orphan_blocked,
                }
            )

    # --- 3. Parse scheduled shifts (jobs[]) ---
    raw_jobs = raw.get("jobs") if isinstance(raw.get("jobs"), list) else []
    jobs: list[dict[str, Any]] = []
    for job in raw_jobs:
        if not isinstance(job, dict):
            continue
        j_name = str(job.get("name") or "").strip()
        if not j_name:
            continue
        j_state = str(job.get("state") or "scheduled").strip().lower()
        next_epoch, next_iso = _epoch_to_iso(
            job.get("next_run") if "next_run" in job else job.get("nextRun")
        )
        in_seconds = int(round(next_epoch - now_ts)) if next_epoch is not None else None
        jobs.append(
            {
                "name": j_name,
                "state": j_state,
                "nextRun": next_iso,
                "inSeconds": in_seconds,
                "countdownLabel": _format_countdown(in_seconds, j_state),
            }
        )
    jobs.sort(
        key=lambda j: (
            j["inSeconds"] is None,
            j["inSeconds"] if j["inSeconds"] is not None else 10**9,
            j["name"],
        )
    )

    # --- 4. Per-repo rollup (`byRepo`) & Tripartite `flow` ---
    by_repo: dict[str, dict[str, Any]] = {}
    for rid in known_sorted:
        r_agents = [a for a in agents if a["repoId"] == rid]
        r_sections = [s for s in sections if s["repoId"] == rid]
        if not r_agents and not r_sections:
            continue
        by_repo[rid] = {
            "agents": r_agents,
            "activeCount": sum(1 for a in r_agents if a["status"] == "active"),
            "recentCount": sum(1 for a in r_agents if a["status"] == "recent"),
            "idleCount": sum(1 for a in r_agents if a["status"] == "idle"),
            "workstreamCount": len(r_sections),
            "blockedItems": sum(int(s["blockedCount"]) for s in r_sections),
            "openItems": sum(int(s["openCount"]) for s in r_sections),
            "doneItems": sum(int(s["done"]) for s in r_sections),
            "workstreams": [
                {
                    "id": s["id"],
                    "title": s["title"],
                    "pct": s["pct"],
                    "done": s["done"],
                    "total": s["total"],
                    "blockedCount": s["blockedCount"],
                    "isOrphanBlocked": s["isOrphanBlocked"],
                }
                for s in r_sections
            ],
        }

    flow_repos = [
        {
            "id": rid,
            "label": rid,
            "agentCount": len(rollup["agents"]),
            "workstreamCount": rollup["workstreamCount"],
            "blockedItems": rollup["blockedItems"],
        }
        for rid, rollup in sorted(by_repo.items())
    ]

    orphan_blocker_count = sum(1 for s in sections if s["isOrphanBlocked"])
    flow = {
        "agents": [
            {
                "id": a["id"],
                "name": a["name"],
                "role": a["role"],
                "status": a["status"],
                "thread": a["thread"],
                "repoId": a["repoId"],
                "duplicateIdentity": a["duplicateIdentity"],
            }
            for a in agents
        ],
        "workstreams": [
            {
                "id": s["id"],
                "title": s["title"],
                "done": s["done"],
                "total": s["total"],
                "pct": s["pct"],
                "blockedCount": s["blockedCount"],
                "openCount": s["openCount"],
                "repoId": s["repoId"],
                "isOrphanBlocked": s["isOrphanBlocked"],
            }
            for s in sections
        ],
        "repos": flow_repos,
        "agentToWorkstream": agent_to_ws_edges,
        "workstreamToRepo": ws_to_repo_edges,
        "orphanBlockerCount": orphan_blocker_count,
        "identityCollisions": identity_collisions,
    }

    # --- 5. Top-level totals ---
    total = int(raw["total"]) if isinstance(raw.get("total"), int) else computed_total
    done = int(raw["done"]) if isinstance(raw.get("done"), int) else computed_done
    blocked = int(raw["blocked"]) if isinstance(raw.get("blocked"), int) else computed_blocked
    open_count = (
        int(raw["open"])
        if isinstance(raw.get("open"), int)
        else max(0, total - done - blocked)
    )
    pct = (
        int(round(float(raw["pct"])))
        if isinstance(raw.get("pct"), (int, float))
        else (round(100 * done / total) if total > 0 else 0)
    )
    active_count = (
        int(raw["active_count"])
        if isinstance(raw.get("active_count"), int)
        else (
            int(raw["activeCount"])
            if isinstance(raw.get("activeCount"), int)
            else sum(1 for a in agents if a["status"] == "active")
        )
    )
    leader = str(raw["leader"]).strip() if raw.get("leader") else None

    return {
        "enabled": True,
        "connected": True,
        "status": "connected",
        "url": url,
        "pct": pct,
        "total": total,
        "done": done,
        "blocked": blocked,
        "open": open_count,
        "activeCount": active_count,
        "leader": leader,
        "generatedAt": generated_at,
        "sections": sections,
        "agents": agents,
        "jobs": jobs,
        "flow": flow,
        "checkinHops": checkin_hops,
        "byRepo": by_repo,
        "reason": "Connected read-only to live progress feed.",
    }


def poll_progress_feed(
    config: ManifestConfig,
    known_repo_ids: Iterable[str],
    *,
    bypass_cache: bool = False,
    now_utc: datetime | None = None,
) -> dict[str, Any]:
    """Read-only TTL-cached poll of the configured progressFeed endpoint."""
    pf_cfg = config.progress_feed
    enabled = bool(pf_cfg["enabled"])
    url = pf_cfg.get("url")
    if not enabled or not url:
        return _degraded_feed(
            enabled=False,
            status="disabled",
            url=None,
            reason="Progress feed disabled in manifest.",
        )

    url_str = str(url)
    thread_repo_map = dict(pf_cfg.get("threadRepoMap", {}))
    known_list = sorted({str(r) for r in known_repo_ids if r})
    ttl_seconds = max(0.0, min(float(pf_cfg.get("pollSeconds", 30.0)), 15.0))
    timeout_seconds = max(0.2, float(pf_cfg.get("timeoutSeconds", 3.0)))

    cache_key = (url_str, tuple(sorted(thread_repo_map.items())), tuple(known_list))
    now_mono = time.monotonic()

    if not bypass_cache and ttl_seconds > 0.0:
        with _CACHE_LOCK:
            cached = _CACHE.get(cache_key)
            if cached is not None:
                expires_at, cached_payload = cached
                if now_mono < expires_at:
                    return cached_payload

    raw_payload, err = _http_fetch_progress(url_str, timeout=timeout_seconds)
    if raw_payload is None:
        return _degraded_feed(
            enabled=True,
            status="offline",
            url=url_str,
            reason=err or "Progress feed offline.",
        )

    now_dt = (now_utc or datetime.now(timezone.utc)).astimezone(timezone.utc)
    result = _parse_and_enrich(
        raw_payload,
        url=url_str,
        thread_repo_map=thread_repo_map,
        known_repo_ids=known_list,
        now_utc=now_dt,
    )
    if ttl_seconds > 0.0:
        with _CACHE_LOCK:
            _CACHE[cache_key] = (now_mono + ttl_seconds, result)
    return result
