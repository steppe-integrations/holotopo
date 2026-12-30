# Self-Hosting & Broadcast Guide

HoloTopo runs cleanly in four hosting postures — from a zero-config local terminal to a public static GitHub Pages showcase or a 16:9 OBS Studio broadcast overlay.

---

## 1. Local Workstation (Default & Recommended)

Bind strictly to loopback (`127.0.0.1:8896`) with zero network exposure:

```bash
python3 holotopo.py setup --yes --workspace /path/to/your/repos --out holotopo.local.json
python3 holotopo.py --manifest ./holotopo.local.json
```

Environment variable overrides:

| Variable | Default | Purpose |
|---|---|---|
| `HOLOTOPO_MANIFEST` | `./holotopo.manifest.json` | Path to manifest (`holotopo.local.json` is auto-detected when passed or via CLI) |
| `HOLOTOPO_WORKSPACE_ROOT` | Manifest value | Override scanned workspace directory |
| `HOLOTOPO_API_PORT` | `8896` | HTTP API + static UI + OTLP port |
| `HOLOTOPO_PROGRESS_URL` | `null` | Optional read-only `progressFeed` JSON endpoint |

---

## 2. Read-Only LAN Team View (Reverse Proxy)

HoloTopo's built-in Python server is intentionally designed for loopback (`127.0.0.1`) without built-in multi-user auth. To share a live cockpit across a private LAN or engineering TV screen safely:

1. Keep `backend/server.py` bound to `127.0.0.1:8896`.
2. Enable **`3 AM Lock`** (`POST /api/mode` with `{"mode":"3am"}`) so all mutating endpoints enforce `HTTP 423 Locked` at the backend layer.
3. Place an authenticated TLS reverse proxy (Caddy or Nginx) in front, allowing only `GET`/`HEAD` (plus authenticated `POST /v1/traces` if remote services push OTLP spans).

Example **Caddyfile** snippet (read-only team dashboard):

```caddyfile
holotopo.internal.example.com {
  @blocked method POST PUT PATCH DELETE
  respond @blocked 403

  basic_auth {
    viewer $2a$14$REPLACE_WITH_BCRYPT_HASH
  }

  reverse_proxy 127.0.0.1:8896
}
```

---

## 3. GitHub Pages Static Showcase

The repository includes [`.github/workflows/pages.yml`](../.github/workflows/pages.yml) which builds `frontend/` and deploys `frontend/dist/` directly to GitHub Pages on pushes to `main` (and manual `workflow_dispatch`).

### How Static Hosting Works Without 404 Errors

1. `frontend/index.html` ships with `<meta name="holotopo-runtime" content="static" />`.
2. `frontend/vite.config.ts` uses `base: './'` so assets, `./media/*`, and `./demo-data/*` resolve properly under both root domains and repo subpaths (like `/holotopo/`).
3. `frontend/public/404.html` cleanly redirects direct path links (`/holotopo/demo`, `/holotopo/field-guide`, `/holotopo/handbook`, `/holotopo/otel`, `/holotopo/ontology`, `/holotopo/builder`, `/holotopo/guide`) to hash routes (`#/demo`, `#/field-guide`, `#/handbook`, `#/otel`, `#/ontology`, `#/builder`, `#/guide`) while preserving query parameters like `?obs=1`.
4. `frontend/src/api.ts` detects static mode and loads the 14-day replay from `./demo-data/timeline.json` with **zero `/api/*` network requests**.

### Enabling Pages on a Fork

1. In your GitHub repository: **Settings → Pages → Build and deployment → Source: GitHub Actions**.
2. Push to `main` (or trigger **Actions → Deploy GitHub Pages → Run workflow**).
3. Before publishing any custom `demo-data/`, run the hygiene gate:

```bash
python3 scripts/audit_zero_leak.py
```

---

## 4. 16:9 Broadcast & OBS Studio Overlay (`?obs=1`)

Append `?obs=1` to any local or hosted HoloTopo URL to strip all sidebars, toolbars, and navigation chrome into a crisp full-bleed 16:9 canvas:

| Use Case | URL |
|---|---|
| Local Weariness Drape | `http://127.0.0.1:8896/?obs=1&drape=1` |
| Local Similarity Links | `http://127.0.0.1:8896/?obs=1&drape=4&links=1` |
| Local Trace Theatre (2× speed) | `http://127.0.0.1:8896/?obs=1&trace=1&speed=2` |
| Hosted Public Demo Overlay | `https://steppe-integrations.github.io/holotopo/?obs=1&links=1&trace=1` |

In **OBS Studio**, add a **Browser Source** set to `1920×1080` (or `1280×720`), paste the URL, and check *Refresh browser when scene becomes active*.
