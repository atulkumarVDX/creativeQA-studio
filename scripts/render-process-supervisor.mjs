// Owns the lifecycle of renderer subprocesses (FFmpeg, ffprobe, unzip).
// A child must never outlive the renderer: aborts stop it, and every shutdown
// path stops whatever is still tracked.
//
// Stopping is immediate (SIGKILL) by default. A cancelled render's output is
// always discarded, so a graceful stop gains nothing, and FFmpeg does not stop
// promptly on SIGTERM: it drains its filter graph first, and a looped still
// (`loop=loop=-1`, D150) keeps that graph producing frames until the render's
// full length (D150, 7.17.9). A positive grace period is still supported.

export const DEFAULT_KILL_GRACE_MS = 0;
const SHUTDOWN_SIGNALS = ["SIGINT", "SIGTERM", "SIGHUP"];

function isRunning(child) {
  return child.exitCode === null && child.signalCode === null;
}

/**
 * Stop a child and resolve once it has exited. With `graceMs` > 0 it is asked
 * to stop (SIGTERM) and forced after the grace period; otherwise it is killed.
 */
export function terminateChild(child, { graceMs = DEFAULT_KILL_GRACE_MS } = {}) {
  if (!isRunning(child)) return Promise.resolve();
  return new Promise(resolveExit => {
    if (graceMs <= 0) {
      child.once("exit", () => resolveExit());
      child.kill("SIGKILL");
      return;
    }
    const force = setTimeout(() => {
      if (isRunning(child)) child.kill("SIGKILL");
    }, graceMs);
    force.unref?.();
    child.once("exit", () => {
      clearTimeout(force);
      resolveExit();
    });
    child.kill("SIGTERM");
  });
}

export function createChildRegistry() {
  const children = new Set();
  return {
    add(child) { children.add(child); },
    delete(child) { children.delete(child); },
    get size() { return children.size; },
    terminateAll(options) {
      return Promise.all([...children].map(child => terminateChild(child, options)));
    },
    /** Synchronous last resort for `process.on("exit")`, where no async work can run. */
    killAllNow() {
      for (const child of children) if (isRunning(child)) child.kill("SIGKILL");
    },
  };
}

/**
 * Stop tracked children when the renderer is interrupted, terminated, loses
 * its terminal, or exits for any other reason (including an uncaught error).
 * A second signal skips the grace period.
 */
export function installShutdownHandlers({
  registry,
  server = null,
  graceMs = DEFAULT_KILL_GRACE_MS,
  log = console.log,
  exit = code => process.exit(code),
  target = process,
} = {}) {
  let shuttingDown = false;
  async function shutDown(signal) {
    if (shuttingDown) {
      registry.killAllNow();
      exit(1);
      return;
    }
    shuttingDown = true;
    if (registry.size) log(`Received ${signal}; stopping ${registry.size} running render process(es)…`);
    server?.close();
    await registry.terminateAll({ graceMs });
    exit(0);
  }
  const listeners = SHUTDOWN_SIGNALS.map(signal => [signal, () => { shutDown(signal); }]);
  const onExit = () => registry.killAllNow();
  for (const [signal, listener] of listeners) target.on(signal, listener);
  target.on("exit", onExit);
  return function removeShutdownHandlers() {
    for (const [signal, listener] of listeners) target.off(signal, listener);
    target.off("exit", onExit);
  };
}
