// Owns the lifecycle of renderer subprocesses (FFmpeg, ffprobe, unzip).
// A child must never outlive the renderer: aborts escalate from SIGTERM to
// SIGKILL, and every shutdown path stops whatever is still tracked.

export const DEFAULT_KILL_GRACE_MS = 3000;
const SHUTDOWN_SIGNALS = ["SIGINT", "SIGTERM", "SIGHUP"];

function isRunning(child) {
  return child.exitCode === null && child.signalCode === null;
}

/** Ask a child to stop, then force it after `graceMs`. Resolves once it has exited. */
export function terminateChild(child, { graceMs = DEFAULT_KILL_GRACE_MS } = {}) {
  if (!isRunning(child)) return Promise.resolve();
  return new Promise(resolveExit => {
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
