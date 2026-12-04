import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { loopStillInputs, stillInputArgs } from "../../scripts/render-still-inputs.mjs";
import { runProcess } from "../../scripts/run-process.mjs";

const renderer = readFileSync("scripts/ctv-ott-renderer.mjs", "utf8");
const hasFfmpeg = spawnSync("ffmpeg", ["-version"], { stdio: "ignore" }).status === 0;
const timing = { frameRate: "30000/1001", duration: 12.5 };

test("still inputs are opened for a single decode, without the demuxer loop", () => {
  assert.deepEqual(stillInputArgs("logo.png", ["-threads", "2"]), ["-threads", "2", "-i", "logo.png"]);
  assert.deepEqual(stillInputArgs("logo.png"), ["-i", "logo.png"]);
});

test("each still reference is fed from a looped copy with the render's rate and length", () => {
  const graph = "[0:v]scale=1920:1080[base];[1:v]format=rgba[a1];[base][a1]overlay[outv]";
  assert.equal(
    loopStillInputs(graph, [1], timing),
    "[1:v]loop=loop=-1:size=1,fps=30000/1001,trim=duration=12.5[loopedStill1_0];" +
      "[0:v]scale=1920:1080[base];[loopedStill1_0]format=rgba[a1];[base][a1]overlay[outv]",
  );
});

test("a still referenced several times is split, and the video input is never touched", () => {
  const graph = "[0:v]null[v];[2:v]crop=10:10[c];[2:v]scale=5:5[s];[1:v]null[one];[12:v]null[twelve]";
  const result = loopStillInputs(graph, [1, 2, 12], timing);
  assert.match(result, /^\[1:v\]loop=[^;]*\[loopedStill1_0\];/);
  assert.match(result, /\[2:v\]loop=loop=-1:size=1,fps=30000\/1001,trim=duration=12\.5,split=2\[loopedStill2_0\]\[loopedStill2_1\]/);
  assert.match(result, /\[loopedStill2_0\]crop=10:10\[c\];\[loopedStill2_1\]scale=5:5\[s\]/);
  // [1:v] must not match inside [12:v].
  assert.match(result, /\[12:v\]loop=[^;]*\[loopedStill12_0\]/);
  assert.match(result, /\[loopedStill12_0\]null\[twelve\]/);
  assert.match(result, /\[0:v\]null\[v\]/);
  assert.doesNotMatch(result, /\[0:v\]loop/);
});

test("stills the graph never reads are left alone", () => {
  assert.equal(loopStillInputs("[0:v]null[outv]", [1, 2], timing), "[0:v]null[outv]");
});

test("the renderer opens stills once and loops them in the graph", () => {
  assert.doesNotMatch(renderer, /"-loop", "1"/);
  assert.match(renderer, /args\.push\(\.\.\.stillInputArgs\(input\.file, FFMPEG_THREADS\.decoder\)\)/);
  assert.match(renderer, /loopStillInputs\(buildFilter\(model, inputs, duration\), stillIndexes, \{ frameRate: FPS, duration \}\)/);
});

async function frameHashes(args) {
  const { stdout } = await runProcess("ffmpeg", ["-hide_banner", "-nostdin", "-loglevel", "error", ...args, "-f", "framemd5", "-"]);
  return stdout.split("\n").filter(line => line && !line.startsWith("#"));
}

test("looped stills match the demuxer loop frame for frame, including a fade", { skip: !hasFfmpeg && "FFmpeg is required" }, async t => {
  const dir = await mkdtemp(join(tmpdir(), "turbo-still-loop-"));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const png = join(dir, "still.png");
  await runProcess("ffmpeg", ["-hide_banner", "-nostdin", "-loglevel", "error", "-f", "lavfi", "-i", "testsrc2=size=64x36:rate=1", "-frames:v", "1", png]);
  const fps = "30000/1001";
  const duration = 2;
  const graph = "[0:v]format=rgba,fade=t=out:st=0.5:d=0.8:alpha=1,format=yuv420p[outv]";
  const demuxerLoop = await frameHashes([
    "-loop", "1", "-framerate", fps, "-t", String(duration), "-i", png,
    "-filter_complex", graph, "-map", "[outv]", "-t", String(duration),
  ]);
  const filterLoop = await frameHashes([
    ...stillInputArgs(png),
    "-filter_complex", loopStillInputs(graph, [0], { frameRate: fps, duration }), "-map", "[outv]", "-t", String(duration),
  ]);
  assert.equal(demuxerLoop.length, 60);
  assert.deepEqual(filterLoop, demuxerLoop);
});

test("a cancelled render with a looped still stops promptly instead of draining the graph", { skip: !hasFfmpeg && "FFmpeg is required", timeout: 20_000 }, async t => {
  // On SIGTERM FFmpeg drains its filter graph, and `loop=loop=-1` keeps feeding
  // it until `trim` ends, so a graceful stop would encode the whole remaining
  // length. Cancellation must therefore stop the process outright (D150).
  const dir = await mkdtemp(join(tmpdir(), "turbo-still-cancel-"));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const png = join(dir, "still.png");
  await runProcess("ffmpeg", ["-hide_banner", "-nostdin", "-loglevel", "error", "-f", "lavfi", "-i", "testsrc2=size=1280x720:rate=1", "-frames:v", "1", png]);
  const graph = loopStillInputs("[0:v]gblur=sigma=20,format=yuv420p[outv]", [0], { frameRate: "30", duration: 600 });
  const controller = new AbortController();
  const render = runProcess("ffmpeg", [
    "-hide_banner", "-nostdin", "-loglevel", "error", ...stillInputArgs(png),
    "-filter_complex", graph, "-map", "[outv]", "-c:v", "libx264", "-preset", "faster", "-f", "null", "-",
  ], { signal: controller.signal });
  await new Promise(resolve => setTimeout(resolve, 1000));
  const cancelledAt = Date.now();
  controller.abort(new Error("cancelled"));
  await assert.rejects(render, /cancelled/);
  assert.ok(Date.now() - cancelledAt < 1000, `FFmpeg ran ${Date.now() - cancelledAt} ms after cancellation`);
});
