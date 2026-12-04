// Startup safety net for renders that outlived a renderer which could not
// clean up (SIGKILL, crash, power loss). In-process shutdown handling covers
// every other exit path; see render-process-supervisor.mjs.
import { readdir, rm, stat } from "node:fs/promises";
import { basename, join } from "node:path";

export const RENDER_TEMP_PREFIXES = ["turbo-video-render-", "turbo-preview-request-"];
const RENDER_COMMANDS = new Set(["ffmpeg", "ffprobe", "unzip"]);
const INIT_PID = 1;

/**
 * Pure selection over `ps x -o pid=,ppid=,command=` output. A process is an
 * orphaned render only when all of these hold:
 * - it has been re-parented to PID 1 (its renderer is gone), so renders owned
 *   by another live renderer instance are never selected;
 * - its executable is one the renderer launches;
 * - its arguments reference a renderer temp folder under `tempRoot`.
 */
export function findOrphanedRenderPids(psOutput, tempRoot) {
  const markers = RENDER_TEMP_PREFIXES.map(prefix => join(tempRoot, prefix));
  const pids = [];
  for (const line of String(psOutput).split("\n")) {
    const match = line.trim().match(/^(\d+)\s+(\d+)\s+(\S+)(.*)$/);
    if (!match) continue;
    const [, pid, ppid, executable, rest] = match;
    if (Number(ppid) !== INIT_PID) continue;
    if (!RENDER_COMMANDS.has(basename(executable))) continue;
    if (!markers.some(marker => rest.includes(marker))) continue;
    pids.push(Number(pid));
  }
  return pids;
}

function isAlive(pid) {
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
}

async function stopPids(pids, graceMs) {
  for (const pid of pids) {
    try { process.kill(pid, "SIGTERM"); } catch { /* already gone */ }
  }
  const deadline = Date.now() + graceMs;
  while (pids.some(isAlive) && Date.now() < deadline) {
    await new Promise(resolveWait => setTimeout(resolveWait, 100));
  }
  for (const pid of pids.filter(isAlive)) {
    try { process.kill(pid, "SIGKILL"); } catch { /* already gone */ }
  }
}

/** Remove renderer temp folders that are older than any live render can be. */
export async function removeStaleRenderFolders(tempRoot, staleAfterMs, now = Date.now()) {
  const removed = [];
  for (const name of await readdir(tempRoot)) {
    if (!RENDER_TEMP_PREFIXES.some(prefix => name.startsWith(prefix))) continue;
    const folder = join(tempRoot, name);
    try {
      const info = await stat(folder);
      if (!info.isDirectory() || now - info.mtimeMs < staleAfterMs) continue;
      await rm(folder, { recursive: true, force: true });
      removed.push(folder);
    } catch {
      // A concurrent cleanup may have removed it first.
    }
  }
  return removed;
}

/**
 * Stop orphaned renders and remove stale temp folders. Never throws: a missing
 * `ps` (for example in slim containers, where the service manager already
 * stops children) only skips the process step.
 */
export async function sweepOrphanedRenders({ tempRoot, staleAfterMs, run, graceMs = 2000, log = console.log }) {
  let stopped = [];
  try {
    const { stdout } = await run("ps", ["x", "-o", "pid=,ppid=,command="]);
    stopped = findOrphanedRenderPids(stdout, tempRoot).filter(pid => pid !== process.pid);
    if (stopped.length) {
      log(`Stopping ${stopped.length} orphaned CTV/OTT render process(es) from an earlier session: ${stopped.join(", ")}`);
      await stopPids(stopped, graceMs);
    }
  } catch (error) {
    log(`Skipped orphaned-render check: ${error?.message || error}`);
  }
  let removed = [];
  try {
    removed = await removeStaleRenderFolders(tempRoot, staleAfterMs);
    if (removed.length) log(`Removed ${removed.length} stale CTV/OTT render folder(s).`);
  } catch (error) {
    log(`Skipped stale render-folder cleanup: ${error?.message || error}`);
  }
  return { stopped, removed };
}
