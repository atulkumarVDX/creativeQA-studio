# Linux deployment package

The release archive is built for the current preview version in `preview/current-preview.ts`. It contains the built app (`dist/`), the CTV/OTT renderer and every script module it imports, the matching preview HTML, and the Docker Compose, Nginx and systemd files under `deploy/`.

Build it from the source workspace with Node.js **22.13 or newer**:

```sh
node deploy/build-static-server.mjs
```

This runs `npm run build` and writes `outputs/turbo-qa-studio-<version>-static-server.tar.gz`. The renderer reads `preview/current-preview.ts` at startup, so it always reports and serves the promoted preview version. Do not upload the source workspace, `node_modules`, sample packages or historical preview files to a server.

## Recommended: whole app on one VM with Docker Compose (D157)

`deploy/docker/compose.yaml` runs two containers:

| Container | Role | Network |
|---|---|---|
| `turbo-qa-web` (Nginx, unprivileged) | Serves `dist/` over HTTPS and proxies `/api/ctv-ott/*` to the renderer | Host ports 80 (redirect) and 443 |
| `turbo-qa-renderer` (Node 22 + FFmpeg) | CTV/OTT rendering and Notion/Box feedback | Internal; published only on `127.0.0.1:4177` for health checks |

Access is limited to the company network/VPN. There is no login in front of the app: reviewers must be able to review without signing in. Sign-in will be optional and will only unlock account features (history, versions, tracking) in a later phase.

### What the VM needs

- Docker Engine with the Compose plugin. Nothing else: Node.js, FFmpeg and unzip are inside the renderer image.
- A hostname and an HTTPS certificate from the infrastructure team, placed at `/srv/turbo-qa-studio/certs/tls.crt` and `tls.key` (outside release folders, so upgrades keep them). Override the folder with `TURBO_CERT_DIR`.
- Inbound 443 (and 80 for the redirect) open to the company network/VPN. Keep 4177 closed.
- A `.env.local` in the release folder (mode 600) with `TURBO_APP_ORIGIN=https://<hostname>` and the Notion feedback values (`NOTION_API_TOKEN`, `NOTION_FEEDBACK_DATABASE_ID`). Add Box values only if feedback upload is enabled. Notion feedback is refused when `TURBO_APP_ORIGIN` does not match the address users open. Never commit or archive this file.

### Install or upgrade

```sh
sudo mkdir -p /srv/turbo-qa-studio/releases /srv/turbo-qa-studio/certs
sudo tar -xzf turbo-qa-studio-<version>-static-server.tar.gz -C /srv/turbo-qa-studio/releases
cd /srv/turbo-qa-studio/releases/turbo-qa-studio-<version>
# copy .env.local here, then:
sudo chmod 600 .env.local
sudo docker compose -f deploy/docker/compose.yaml up -d --build
```

The certificate key must be readable by the Nginx container user (uid 101): `sudo chown 101 /srv/turbo-qa-studio/certs/tls.key && sudo chmod 600 /srv/turbo-qa-studio/certs/tls.key`.

The container names are fixed, so starting a new release replaces the containers of the previous one. Keep earlier release folders. To roll back, run the same `up -d --build` command from the previous release folder.

### Verify

```sh
sudo docker compose -f deploy/docker/compose.yaml ps
curl --fail http://127.0.0.1:4177/health
curl --fail -k https://127.0.0.1/api/ctv-ott/health
curl -sk -o /dev/null -D - -H 'Accept-Encoding: gzip' "https://127.0.0.1/$(grep -o 'assets/[^"]*\.js' dist/index.html | head -1)" | grep -i content-encoding
sudo docker logs --tail=100 turbo-qa-renderer
sudo docker logs --tail=100 turbo-qa-web
```

Both health responses must report the release's version. The `content-encoding` line must say `gzip` (run it from the release folder). Then open `https://<hostname>/` from a company machine and render a CTV and an OTT package.

### Limits

The renderer accepts packages up to 600 MiB and source videos up to 270 seconds. Nginx allows 1 GiB request bodies, two concurrent renders (`limit_conn`) and a 20-minute render timeout. Compose sets `TURBO_MAX_CONCURRENT_RENDERS=2` to match; keep the two values equal. The app renders a package's formats one at a time (D151), so one user holds one slot. The renderer buffers each package in memory; load-test before raising concurrency. `TURBO_RENDER_THREADS` (default: a quarter of the CPU threads) and `TURBO_RENDER_NICENESS` (default 10) bound each render's CPU use (D150). The renderer removes its temporary files after each render and sweeps orphaned render processes and stale temp folders at startup (D149). Nginx gzips the app's static files; the spell-check dictionaries are the largest (up to 7 MB each, loaded only for the copy's language). Leave enough free disk for Docker images, render temp files and Nginx request buffering.

## Alternative: app on another host, renderer-only VM

If the app stays on an existing static host, run only the renderer (`sudo docker compose -f deploy/docker/compose.yaml up -d --build ctv-ott-renderer`) and have that host or the company gateway proxy `/api/ctv-ott/health`, `/render`, `/feedback/upload` and `/notion/feedback-submission` (plus `/notion/pilot-session` only when pilot tracking is enabled) to the VM, with the same body-size, concurrency and timeout limits. The app calls `/api/ctv-ott/...` at the domain root. `deploy/nginx/turbo-qa-site.conf` and `turbo-qa-limits.conf` are examples for a host-installed Nginx.

## Alternative: without Docker

On a host with Node.js 22.13+, FFmpeg, ffprobe and unzip installed, create an unprivileged `turboqa` account, point `/srv/turbo-qa-studio/current` at the release folder, and install `deploy/turbo-qa-renderer.service` together with the host Nginx examples.
