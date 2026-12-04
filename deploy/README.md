# Linux deployment package

The release archive is built for the current preview version in `preview/current-preview.ts`. It includes the static `dist/` site, the matching CTV/OTT renderer and preview HTML, the renderer's Box helper, Nginx examples, and a Docker Compose deployment for the renderer. The Docker container needs no Node.js, FFmpeg, ffprobe, or unzip installation on the VM host; those runtime tools are inside the image.

Build the release from the source workspace with Node.js **22.13 or newer**:

```sh
npm run build
node deploy/build-static-server.mjs
```

The archive is written to `outputs/turbo-qa-studio-<current-version>-static-server.tar.gz`. The builder reads the version from `preview/current-preview.ts`, then includes that pointer with the matching preview HTML. The renderer reads the pointer when it starts, so it automatically uses the promoted preview version. Do not upload the source workspace, `node_modules`, sample packages, or historical preview files to a public web root.

## Docker renderer on a separate VM

This deployment suits the setup where the static app remains on its existing host and the VM provides only the rendering API. It requires Docker Engine and the Compose plugin on the VM. The app's HTTPS host or its approved gateway must route `/api/ctv-ott/health`, `/api/ctv-ott/render`, `/api/ctv-ott/feedback/upload`, and `/api/ctv-ott/notion/feedback-submission` to the VM. Route `/api/ctv-ott/notion/pilot-session` only when pilot-session tracking is enabled. The renderer itself listens inside the container, while Compose publishes it only on host loopback at `127.0.0.1:4177`. Do not expose port 4177 directly to the network.

1. Copy the release archive to the VM and extract it to a versioned directory, for example:

   ```sh
   sudo mkdir -p /srv/turbo-qa-studio/releases
   sudo tar -xzf turbo-qa-studio-<current-version>-static-server.tar.gz -C /srv/turbo-qa-studio/releases
   cd /srv/turbo-qa-studio/releases/turbo-qa-studio-<current-version>
   ```

2. Build and start the renderer using the engineer-approved Docker access:

   Copy your existing `.env.local` from the source workspace to this release directory using your approved secure transfer method, then restrict it to the administrator:

   ```sh
   sudo chmod 600 .env.local
   ```

   The file must contain `TURBO_APP_ORIGIN`, `NOTION_API_TOKEN`, and `NOTION_FEEDBACK_DATABASE_ID`. Include `NOTION_PILOT_DATABASE_ID` only when pilot-session tracking is enabled, and the Box values only when feedback-upload is enabled. Do not include `.env.local` in the release archive or commit it to Git.

   Then build and start the container:

   ```sh
   sudo docker compose -f deploy/docker/compose.yaml up -d --build
   sudo docker compose -f deploy/docker/compose.yaml ps
   ```

   The image uses Node.js 22, FFmpeg/ffprobe, and unzip on Debian. The renderer runs as the unprivileged `node` user. Keep `.env.local` readable only by the administrator and do not commit secrets to the release directory.

3. Verify on the VM:

   ```sh
   curl --fail http://127.0.0.1:4177/health
   sudo docker logs --tail=100 turbo-qa-renderer
   ```

   The health response must report the same current version as the release directory. Test CTV and OTT renders through the authenticated HTTPS app endpoint after the gateway route is configured.

4. For a later release, build and extract the new version into a new directory, then run `sudo docker compose -f deploy/docker/compose.yaml up -d --build` from that directory. Keep the prior release directory for rollback; use its Compose file to rebuild/restart that version if needed.

The renderer accepts packages up to 600 MiB and source videos up to 270 seconds. The Nginx example allows two concurrent renders and uses a 20-minute upstream timeout; the Compose and systemd files set `TURBO_MAX_CONCURRENT_RENDERS=2` so the renderer admits the same number (it defaults to 1 for local use and answers HTTP 429 beyond the limit). Keep the two values equal when changing either. The renderer buffers each package in memory, so retain bounded concurrency and load-test before increasing it. Ensure the VM has sufficient free disk for Docker images, temporary render files, and proxy request buffering. The application cleans temporary render files after completion or failure. On startup it also stops orphaned render processes and removes `turbo-video-render-*`/`turbo-preview-request-*` temp folders older than 30 minutes (D149); keep an operational check for leftovers after interrupted processes, because the slim container image has no `ps`. Each render uses `TURBO_RENDER_THREADS` FFmpeg threads per pipeline stage (default: a quarter of the CPU threads visible to the renderer) at niceness `TURBO_RENDER_NICENESS` (default 10) (D150). On a dedicated render VM the default leaves cores idle; raising threads shortens renders but should be load-tested together with `TURBO_MAX_CONCURRENT_RENDERS`.

## Nginx example

`nginx/turbo-qa-site.conf` is an example for a VM that also serves the static site. If the static site remains on another host, do not copy that site's `root`/`try_files` setup to the renderer VM. Instead, configure the existing HTTPS host or company gateway to proxy the listed API routes to the VM's private HTTPS endpoint. Preserve authentication, the 1 GiB request limit, bounded render concurrency, and the 20-minute render timeout. Protect the health endpoint behind the same approved access control.

The existing Nginx examples keep TCP 4177 private, require HTTPS, and show Basic authentication as a placeholder; replace it with the company-approved authentication gateway. The app calls `/api/ctv-ott/...` at the domain root, so that route must work on the app's domain even when static files are served from a subdirectory.

## Non-Docker alternative

For a server where Node.js 22.13+, FFmpeg, ffprobe, and unzip are installed directly on the host, the archive also includes `turbo-qa-renderer.service` and the example Nginx files. Create a dedicated unprivileged `turboqa` account, point `/srv/turbo-qa-studio/current` at the selected release directory, then install and enable the systemd service as described in the service file and Nginx examples.
