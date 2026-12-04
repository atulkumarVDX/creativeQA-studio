// Bounds how much of the machine one render may use. Unbounded, FFmpeg's
// decoder, filter graph and libx264 each start a thread per core (x264 about
// 1.5 per core), so a single CTV/OTT render held every core of a reviewer's
// laptop for minutes. A thread budget caps the load; a lower scheduling
// priority keeps the browser and desktop responsive with the cores left.

import { availableParallelism, setPriority } from "node:os";

/** Unix niceness for render subprocesses: 0 is normal, 19 is lowest. */
export const DEFAULT_RENDER_NICENESS = 10;
const MAX_NICENESS = 19;

/**
 * A quarter of the logical cores, at least one. FFmpeg runs each pipeline
 * stage (every decoder, the filter graph, the encoder) with up to this many
 * threads, so the real load is several times the budget: at half the cores a
 * 10-thread Mac still peaked near 870%, at a quarter near 490% (D150).
 */
export function defaultRenderThreads(cores = availableParallelism()) {
  return Math.max(1, Math.floor(cores / 4));
}

function parseIntegerInRange(value, min, max) {
  if (value === undefined || value === null || String(value).trim() === "") return null;
  const parsed = Number(value);
  return Number.isInteger(parsed) && parsed >= min && parsed <= max ? parsed : null;
}

/** `TURBO_RENDER_THREADS`: an integer from 1 to the core count; otherwise the default. */
export function parseRenderThreads(value, cores = availableParallelism()) {
  return parseIntegerInRange(value, 1, cores) ?? defaultRenderThreads(cores);
}

/** `TURBO_RENDER_NICENESS`: an integer from 0 to 19; otherwise the default. */
export function parseRenderNiceness(value) {
  return parseIntegerInRange(value, 0, MAX_NICENESS) ?? DEFAULT_RENDER_NICENESS;
}

/**
 * FFmpeg arguments that apply the thread budget.
 * - `global` precedes the first `-i`: filter-graph threads.
 * - `decoder` precedes every `-i`: that input's decoder threads. Looped still
 *   images are decoded again on every frame, so each input needs the cap.
 * - `encoder` follows the output codec: libx264 threads.
 */
export function ffmpegThreadArgs(threads) {
  const count = String(threads);
  return {
    global: ["-filter_threads", count, "-filter_complex_threads", count],
    decoder: ["-threads", count],
    encoder: ["-threads", count],
  };
}

/**
 * Lower a running subprocess's scheduling priority. Never fails a render:
 * a child that already exited, or a platform that refuses, keeps its priority.
 */
export function lowerProcessPriority(pid, niceness, setPriorityImpl = setPriority) {
  if (!Number.isInteger(pid) || niceness <= 0) return false;
  try {
    setPriorityImpl(pid, niceness);
    return true;
  } catch {
    return false;
  }
}
