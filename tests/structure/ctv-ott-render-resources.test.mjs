import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { getPriority } from "node:os";
import test from "node:test";
import {
  DEFAULT_RENDER_NICENESS,
  defaultRenderThreads,
  ffmpegThreadArgs,
  lowerProcessPriority,
  parseRenderNiceness,
  parseRenderThreads,
} from "../../scripts/render-resource-limits.mjs";
import { runProcess } from "../../scripts/run-process.mjs";

const renderer = readFileSync("scripts/ctv-ott-renderer.mjs", "utf8");
const isPosix = process.platform !== "win32";

test("the default thread budget is a quarter of the CPU threads, never below one", () => {
  assert.equal(defaultRenderThreads(16), 4);
  assert.equal(defaultRenderThreads(10), 2);
  assert.equal(defaultRenderThreads(8), 2);
  assert.equal(defaultRenderThreads(7), 1);
  assert.equal(defaultRenderThreads(1), 1);
});

test("TURBO_RENDER_THREADS accepts 1..cores and falls back to the default otherwise", () => {
  assert.equal(parseRenderThreads("3", 8), 3);
  assert.equal(parseRenderThreads("8", 8), 8);
  for (const invalid of [undefined, "", " ", "0", "-2", "1.5", "nine", "9"]) {
    assert.equal(parseRenderThreads(invalid, 8), 2, `value ${JSON.stringify(invalid)}`);
  }
});

test("TURBO_RENDER_NICENESS accepts 0..19 and falls back to the default otherwise", () => {
  assert.equal(parseRenderNiceness("0"), 0);
  assert.equal(parseRenderNiceness("19"), 19);
  for (const invalid of [undefined, "", "20", "-1", "5.5", "low"]) {
    assert.equal(parseRenderNiceness(invalid), DEFAULT_RENDER_NICENESS, `value ${JSON.stringify(invalid)}`);
  }
});

test("FFmpeg thread arguments cap filters, decoding and encoding at the same budget", () => {
  assert.deepEqual(ffmpegThreadArgs(4), {
    global: ["-filter_threads", "4", "-filter_complex_threads", "4"],
    decoder: ["-threads", "4"],
    encoder: ["-threads", "4"],
  });
});

test("lowering priority never throws and skips no-op requests", () => {
  const calls = [];
  const record = (pid, value) => calls.push([pid, value]);
  assert.equal(lowerProcessPriority(123, 10, record), true);
  assert.equal(lowerProcessPriority(undefined, 10, record), false);
  assert.equal(lowerProcessPriority(123, 0, record), false);
  assert.deepEqual(calls, [[123, 10]]);
  assert.equal(lowerProcessPriority(123, 10, () => { throw new Error("ESRCH"); }), false);
});

test("runProcess starts the child at the requested niceness", { skip: !isPosix && "POSIX niceness only" }, async () => {
  // The child reports its own niceness, so the change is observed, not assumed.
  const script = "setTimeout(() => process.stdout.write(String(require('node:os').getPriority())), 200)";
  const base = getPriority();
  const target = Math.min(base + 7, 19);
  const { stdout } = await runProcess(process.execPath, ["-e", script], { niceness: target });
  assert.equal(Number(stdout), target);
  const { stdout: unchanged } = await runProcess(process.execPath, ["-e", script]);
  assert.equal(Number(unchanged), base);
});

test("the renderer applies the thread budget to every FFmpeg stage and lowers subprocess priority", () => {
  assert.match(renderer, /parseRenderThreads\(process\.env\.TURBO_RENDER_THREADS\)/);
  assert.match(renderer, /parseRenderNiceness\(process\.env\.TURBO_RENDER_NICENESS\)/);
  assert.match(renderer, /runProcess\(command, args, \{ niceness: RENDER_NICENESS, \.\.\.options, registry: childProcesses \}\)/);
  assert.match(renderer, /\.\.\.FFMPEG_THREADS\.global, \.\.\.FFMPEG_THREADS\.decoder, "-i", inputs\[0\]\.file/);
  assert.match(renderer, /stillInputArgs\(input\.file, FFMPEG_THREADS\.decoder\)/);
  assert.match(renderer, /"-c:v", "libx264",\s*\.\.\.FFMPEG_THREADS\.encoder,\s*"-preset", ENCODER_PRESET,/);
  assert.match(renderer, /const ENCODER_PRESET = "faster";/);
});

const hasFfmpeg = spawnSync("ffmpeg", ["-version"], { stdio: "ignore" }).status === 0;

test("the installed FFmpeg accepts the thread-budget arguments", { skip: !hasFfmpeg && "FFmpeg is required" }, async () => {
  const threads = ffmpegThreadArgs(2);
  await runProcess("ffmpeg", [
    "-hide_banner", "-nostdin", ...threads.global, ...threads.decoder,
    "-f", "lavfi", "-i", "testsrc2=size=320x180:rate=30:duration=1",
    "-filter_complex", "[0:v]gblur=sigma=4,format=yuv420p[outv]", "-map", "[outv]",
    "-c:v", "libx264", ...threads.encoder, "-preset", "faster", "-f", "null", "-",
  ]);
});
