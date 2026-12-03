// Detects an FFmpeg encode that is alive but no longer producing frames, for
// example when an input cannot be decoded and FFmpeg retries it forever.
// Consumes the key=value stream written by `-progress pipe:1`.

export const DEFAULT_STALL_MS = 60 * 1000;

export function stallError(stallMs) {
  const error = new Error(`CTV/OTT rendering stopped: FFmpeg produced no new frames for ${Math.round(stallMs / 1000)} seconds.`);
  error.name = "TimeoutError";
  return error;
}

export function createProgressWatchdog({
  stallMs = DEFAULT_STALL_MS,
  onStall,
  setTimer = setTimeout,
  clearTimer = clearTimeout,
}) {
  let lastFrame = -1;
  let pending = "";
  let timer = null;
  let stopped = false;

  function arm() {
    if (timer !== null) clearTimer(timer);
    timer = setTimer(() => {
      timer = null;
      if (stopped) return;
      stopped = true;
      onStall(stallError(stallMs));
    }, stallMs);
    timer?.unref?.();
  }

  arm();
  return {
    /** Feed raw progress output; partial lines are carried to the next chunk. */
    onOutput(chunk) {
      if (stopped) return;
      const lines = (pending + chunk).split("\n");
      pending = lines.pop() ?? "";
      for (const line of lines) {
        const match = line.trim().match(/^frame=(\d+)$/);
        if (!match) continue;
        const frame = Number(match[1]);
        if (frame > lastFrame) {
          lastFrame = frame;
          arm();
        }
      }
    },
    stop() {
      stopped = true;
      if (timer !== null) clearTimer(timer);
      timer = null;
    },
  };
}
