import { spawn } from "node:child_process";
import { basename } from "node:path";
import { appendBoundedOutput } from "./process-output.mjs";
import { DEFAULT_KILL_GRACE_MS, terminateChild } from "./render-process-supervisor.mjs";

function abortError(signal, command) {
  return signal.reason instanceof Error ? signal.reason : new Error(`${basename(command)} was cancelled.`);
}

/**
 * Run a subprocess without a shell and settle only after it has exited.
 *
 * - `signal` aborts the child (SIGTERM, then SIGKILL after `killGraceMs`).
 * - `registry` tracks the child so renderer shutdown can stop it.
 * - `onStdout` streams stdout to a consumer instead of buffering it.
 */
export function runProcess(command, args, options = {}) {
  const { signal, registry, onStdout, killGraceMs = DEFAULT_KILL_GRACE_MS, ...spawnOptions } = options;
  return new Promise((resolveRun, rejectRun) => {
    if (signal?.aborted) {
      rejectRun(abortError(signal, command));
      return;
    }
    const child = spawn(command, args, { ...spawnOptions, shell: false });
    registry?.add(child);
    let stdout = "";
    let stderr = "";
    let settled = false;
    const onAbort = () => { terminateChild(child, { graceMs: killGraceMs }); };
    function settle(callback) {
      registry?.delete(child);
      signal?.removeEventListener("abort", onAbort);
      if (settled) return;
      settled = true;
      callback();
    }
    signal?.addEventListener("abort", onAbort, { once: true });
    child.stdout?.on("data", chunk => {
      if (onStdout) onStdout(chunk);
      else stdout += chunk;
    });
    child.stderr?.on("data", chunk => { stderr = appendBoundedOutput(stderr, chunk); });
    child.on("error", error => settle(() => rejectRun(signal?.aborted ? abortError(signal, command) : error)));
    child.on("close", code => settle(() => {
      if (signal?.aborted) rejectRun(abortError(signal, command));
      else if (code === 0) resolveRun({ stdout, stderr });
      else rejectRun(new Error(`${basename(command)} exited with code ${code}\n${stderr.slice(-8000)}`));
    }));
  });
}
