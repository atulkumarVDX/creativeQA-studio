// Bounds how many CTV/OTT renders run at once. Each render keeps several CPU
// cores busy, so unbounded retries can saturate a laptop.

export const DEFAULT_MAX_CONCURRENT_RENDERS = 1;

export function parseMaxConcurrentRenders(value, fallback = DEFAULT_MAX_CONCURRENT_RENDERS) {
  const parsed = Number(value);
  return Number.isInteger(parsed) && parsed >= 1 ? parsed : fallback;
}

export function createRenderSlots(limit) {
  let active = 0;
  return {
    get active() { return active; },
    limit,
    /** Returns a one-shot release function, or null when every slot is taken. */
    tryAcquire() {
      if (active >= limit) return null;
      active += 1;
      let released = false;
      return function release() {
        if (released) return;
        released = true;
        active -= 1;
      };
    },
  };
}
