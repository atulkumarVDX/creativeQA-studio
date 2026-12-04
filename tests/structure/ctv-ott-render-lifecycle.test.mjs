import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import { EventEmitter } from "node:events";
import { readFileSync } from "node:fs";
import { mkdir, mkdtemp, rm, utimes, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { imageDecodeArgs, verifyImageInputs } from "../../scripts/render-input-preflight.mjs";
import { findOrphanedRenderPids, removeStaleRenderFolders } from "../../scripts/render-orphan-sweep.mjs";
import { createChildRegistry, installShutdownHandlers } from "../../scripts/render-process-supervisor.mjs";
import { createProgressWatchdog } from "../../scripts/render-progress-watchdog.mjs";
import { createRenderSlots, parseMaxConcurrentRenders } from "../../scripts/render-slots.mjs";
import { runProcess } from "../../scripts/run-process.mjs";

const renderer = readFileSync("scripts/ctv-ott-renderer.mjs", "utf8");
const stack = readFileSync("scripts/preview-stack.mjs", "utf8");
const supervisorUrl = new URL("../../scripts/render-process-supervisor.mjs", import.meta.url).href;
const runProcessUrl = new URL("../../scripts/run-process.mjs", import.meta.url).href;
const hasFfmpeg = spawnSync("ffmpeg", ["-version"], { stdio: "ignore" }).status === 0;

// Bytes of a real macOS AppleDouble sidecar: valid header, not an image.
const APPLE_DOUBLE = Buffer.concat([
  Buffer.from([0x00, 0x05, 0x16, 0x07, 0x00, 0x02, 0x00, 0x00]),
  Buffer.from("Mac OS X        "),
  Buffer.alloc(188),
]);

function isAlive(pid) {
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
}

async function waitUntil(predicate, timeoutMs = 5000) {
  const deadline = Date.now() + timeoutMs;
  while (!predicate()) {
    if (Date.now() > deadline) return false;
    await new Promise(resolveWait => setTimeout(resolveWait, 50));
  }
  return true;
}

async function tempFolder(t, prefix) {
  const folder = await mkdtemp(join(tmpdir(), prefix));
  t.after(() => rm(folder, { recursive: true, force: true }));
  return folder;
}

// A child that ignores SIGTERM, like FFmpeg stuck retrying an input.
const STUBBORN_CHILD = "process.on('SIGTERM', () => {}); setInterval(() => {}, 1000);";

test("an aborted subprocess that ignores SIGTERM is force-stopped", async () => {
  const controller = new AbortController();
  const registry = createChildRegistry();
  const started = Date.now();
  const running = runProcess(process.execPath, ["-e", STUBBORN_CHILD], {
    signal: controller.signal, registry, killGraceMs: 200,
  });
  setTimeout(() => controller.abort(new Error("render cancelled")), 100);
  await assert.rejects(running, /render cancelled/);
  assert.ok(Date.now() - started < 3000, "SIGKILL escalation must not wait for the child");
  assert.equal(registry.size, 0, "a settled child must leave the registry");
});

test("an already-aborted signal never starts a subprocess", async () => {
  const controller = new AbortController();
  controller.abort(new Error("already stopped"));
  const registry = createChildRegistry();
  await assert.rejects(runProcess(process.execPath, ["-e", ""], { signal: controller.signal, registry }), /already stopped/);
  assert.equal(registry.size, 0);
});

test("streamed stdout goes to the consumer instead of being buffered", async () => {
  const chunks = [];
  const result = await runProcess(process.execPath, ["-e", "process.stdout.write('frame=1\\n')"], {
    onStdout: chunk => chunks.push(String(chunk)),
  });
  assert.equal(chunks.join(""), "frame=1\n");
  assert.equal(result.stdout, "");
});

test("shutdown signals stop tracked children, close the server and exit once", async () => {
  const target = new EventEmitter();
  const registry = createChildRegistry();
  const child = spawn(process.execPath, ["-e", STUBBORN_CHILD]);
  registry.add(child);
  const exits = [];
  let closed = 0;
  const remove = installShutdownHandlers({
    registry, server: { close: () => { closed += 1; } }, graceMs: 200, log: () => {}, exit: code => exits.push(code), target,
  });
  try {
    target.emit("SIGHUP");
    assert.ok(await waitUntil(() => exits.length === 1), "shutdown must finish");
    assert.deepEqual(exits, [0]);
    assert.equal(closed, 1);
    assert.notEqual(child.signalCode ?? child.exitCode, null, "the child must have exited");
    target.emit("SIGTERM");
    assert.deepEqual(exits, [0, 1], "a second signal exits immediately");
  } finally {
    remove();
    child.kill("SIGKILL");
  }
});

for (const [label, script] of [
  ["is terminated", "process.kill(process.pid, 'SIGTERM');"],
  ["loses its terminal", "process.kill(process.pid, 'SIGHUP');"],
  ["crashes", "throw new Error('renderer crashed');"],
]) {
  test(`no render subprocess outlives a renderer that ${label}`, async () => {
    const harness = `
      import { createChildRegistry, installShutdownHandlers } from ${JSON.stringify(supervisorUrl)};
      import { runProcess } from ${JSON.stringify(runProcessUrl)};
      const registry = createChildRegistry();
      installShutdownHandlers({ registry, graceMs: 300, log: () => {} });
      runProcess(process.execPath, ["-e", ${JSON.stringify(`console.log(process.pid); ${STUBBORN_CHILD}`)}], {
        registry,
        onStdout: chunk => { process.stdout.write(chunk); setTimeout(() => { ${script} }, 50); },
      }).catch(() => {});
    `;
    const parent = spawn(process.execPath, ["--input-type=module", "-e", harness], { stdio: ["ignore", "pipe", "ignore"] });
    const childPid = await new Promise((resolvePid, rejectPid) => {
      parent.stdout.once("data", chunk => resolvePid(Number(String(chunk).trim())));
      parent.once("exit", () => rejectPid(new Error("harness exited before starting its child")));
    });
    assert.ok(childPid > 0);
    try {
      await new Promise(resolveExit => parent.once("exit", resolveExit));
      assert.ok(await waitUntil(() => !isAlive(childPid), 3000), `child ${childPid} must not survive its parent`);
    } finally {
      if (isAlive(childPid)) process.kill(childPid, "SIGKILL");
    }
  });
}

test("orphan detection selects only parentless renderer processes in renderer temp folders", () => {
  const root = "/var/folders/xy/T";
  const ps = [
    `  101     1 ffmpeg -hide_banner -y -i ${root}/turbo-video-render-AbC123/package/video.mp4`,
    `  102  5000 ffmpeg -hide_banner -y -i ${root}/turbo-video-render-Live01/package/video.mp4`,
    `  103     1 ffmpeg -i /Users/someone/Movies/holiday.mp4 out.mp4`,
    `  104     1 /usr/bin/unzip -q ${root}/turbo-preview-request-Zz9/package.zip -d ${root}/turbo-video-render-Zz9/package`,
    `  105     1 node ${root}/turbo-video-render-Q/package/tool.js`,
    `  106     1 /opt/homebrew/bin/ffprobe -v error ${root}/turbo-video-render-R/package/a.mp4`,
    `  107     1 ffmpeg -i /other/tmp/turbo-video-render-S/package/a.mp4`,
    "garbage line",
  ].join("\n");
  assert.deepEqual(findOrphanedRenderPids(ps, root), [101, 104, 106]);
});

test("stale render folders are removed while recent and unrelated folders are kept", async t => {
  const root = await tempFolder(t, "turbo-sweep-root-");
  const old = Date.now() / 1000 - 3600;
  const stale = ["turbo-video-render-Old1", "turbo-preview-request-Old2"];
  for (const name of [...stale, "turbo-video-render-New3", "unrelated-Old4"]) await mkdir(join(root, name));
  for (const name of [...stale, "unrelated-Old4"]) await utimes(join(root, name), old, old);
  await writeFile(join(root, "turbo-video-render-file"), "not a folder");
  await utimes(join(root, "turbo-video-render-file"), old, old);
  const removed = await removeStaleRenderFolders(root, 30 * 60 * 1000);
  assert.deepEqual(removed.sort(), stale.map(name => join(root, name)).sort());
});

function fakeTimers() {
  let pending = null;
  return {
    setTimer: (callback, ms) => { pending = { callback, ms }; return pending; },
    clearTimer: handle => { if (pending === handle) pending = null; },
    fire: () => { const due = pending; pending = null; due?.callback(); },
    get armed() { return pending !== null; },
  };
}

test("the watchdog stops an encode that never produces a frame", () => {
  const timers = fakeTimers();
  const stalls = [];
  createProgressWatchdog({ stallMs: 60000, onStall: error => stalls.push(error), ...timers });
  timers.fire();
  assert.equal(stalls.length, 1);
  assert.equal(stalls[0].name, "TimeoutError");
  assert.match(stalls[0].message, /no new frames for 60 seconds/);
});

test("the watchdog re-arms only when the frame count advances, across chunk boundaries", () => {
  const timers = fakeTimers();
  const stalls = [];
  const watchdog = createProgressWatchdog({ stallMs: 1000, onStall: error => stalls.push(error), ...timers });
  const first = timers.armed;
  watchdog.onOutput("frame=1");
  watchdog.onOutput("2\nfps=30\nprogress=continue\n");
  assert.ok(first && timers.armed);
  timers.fire();
  assert.equal(stalls.length, 1, "a repeated frame count is not progress");

  const timers2 = fakeTimers();
  const watchdog2 = createProgressWatchdog({ stallMs: 1000, onStall: error => stalls.push(error), ...timers2 });
  watchdog2.onOutput("frame=5\n");
  watchdog2.stop();
  assert.equal(timers2.armed, false, "stop clears the pending timer");
  watchdog2.onOutput("frame=6\n");
  assert.equal(timers2.armed, false, "a stopped watchdog does not re-arm");
});

test("render slots bound concurrency and release exactly once", () => {
  const slots = createRenderSlots(1);
  const release = slots.tryAcquire();
  assert.equal(typeof release, "function");
  assert.equal(slots.tryAcquire(), null);
  release();
  release();
  assert.equal(slots.active, 0);
  assert.equal(typeof slots.tryAcquire(), "function");
  assert.equal(parseMaxConcurrentRenders(undefined), 1);
  assert.equal(parseMaxConcurrentRenders(""), 1);
  assert.equal(parseMaxConcurrentRenders("0"), 1);
  assert.equal(parseMaxConcurrentRenders("1.5"), 1);
  assert.equal(parseMaxConcurrentRenders("2"), 2);
});

test("image preflight passes decodable artwork and names every undecodable file", { skip: !hasFfmpeg && "FFmpeg is required" }, async t => {
  const folder = await tempFolder(t, "turbo-preflight-test-");
  const good = join(folder, "background-1.png");
  const jpeg = join(folder, "logo-2.jpg");
  const appleDouble = join(folder, "peel-3.png");
  const truncated = join(folder, "qr-4.png");
  for (const [file, color] of [[good, "red"], [jpeg, "blue"]]) {
    const made = spawnSync("ffmpeg", ["-hide_banner", "-loglevel", "error", "-f", "lavfi", "-i", `color=c=${color}:s=32x32`, "-frames:v", "1", "-y", file], { encoding: "utf8" });
    assert.equal(made.status, 0, made.stderr);
  }
  await writeFile(appleDouble, APPLE_DOUBLE);
  await writeFile(truncated, readFileSync(good).subarray(0, 20));

  await verifyImageInputs([
    { kind: "image", file: good }, { kind: "image", file: jpeg }, { kind: "image", file: good },
  ], { run: runProcess });

  await assert.rejects(
    verifyImageInputs([
      { kind: "image", file: good },
      { kind: "image", file: appleDouble, layer: { name: "peel" } },
      { kind: "image", file: truncated },
    ], { run: runProcess }),
    error => /cannot be decoded: peel-3\.png \(layer "peel"\), qr-4\.png\./.test(error.message),
  );
});

test("the watchdog stops real FFmpeg looping on an undecodable image", { skip: !hasFfmpeg && "FFmpeg is required" }, async t => {
  const folder = await tempFolder(t, "turbo-stall-test-");
  const sidecar = join(folder, "._peel-1.png");
  await writeFile(sidecar, APPLE_DOUBLE);
  const controller = new AbortController();
  const watchdog = createProgressWatchdog({ stallMs: 1500, onStall: error => controller.abort(error) });
  const registry = createChildRegistry();
  const started = Date.now();
  try {
    await assert.rejects(
      runProcess("ffmpeg", [
        "-hide_banner", "-nostdin", "-nostats", "-progress", "pipe:1", "-loglevel", "quiet",
        "-loop", "1", "-framerate", "30", "-t", "30", "-i", sidecar, "-f", "null", "-",
      ], { signal: controller.signal, registry, onStdout: watchdog.onOutput, killGraceMs: 500 }),
      error => error.name === "TimeoutError" && /no new frames/.test(error.message),
    );
  } finally {
    watchdog.stop();
  }
  assert.ok(Date.now() - started < 6000, "a stalled encode must stop within the stall window plus grace");
  assert.equal(registry.size, 0);
});

test("preflight uses a single-frame decode that fails on decoder errors", () => {
  assert.deepEqual(imageDecodeArgs("a.png"), ["-hide_banner", "-nostdin", "-v", "error", "-xerror", "-i", "a.png", "-frames:v", "1", "-f", "null", "-"]);
});

test("the renderer wires every safeguard into its render and server lifecycle", () => {
  // The registry follows the caller's options so no call can opt out of tracking.
  assert.match(renderer, /return runProcess\(command, args, \{ (?:\w+: \w+, )?\.\.\.options, registry: childProcesses \}\)/);
  assert.match(renderer, /await verifyImageInputs\(inputs\.slice\(1\), \{ run, signal \}\);\s*const args = \["-hide_banner", "-nostdin", "-nostats", "-progress", "pipe:1"/);
  assert.match(renderer, /createProgressWatchdog\(\{ stallMs: RENDER_STALL_MS, onStall: error => stallController\.abort\(error\) \}\)/);
  assert.match(renderer, /const releaseSlot = renderSlots\.tryAcquire\(\);\s*if \(!releaseSlot\) \{[\s\S]*?jsonResponse\(response, 429/);
  assert.match(renderer, /finally \{\s*releaseSlot\(\);\s*\}/);
  assert.match(renderer, /await sweepOrphanedRenders\(\{ tempRoot: tmpdir\(\), staleAfterMs: STALE_RENDER_FOLDER_MS, run \}\);\s*const server = createServer/);
  assert.match(renderer, /installShutdownHandlers\(\{ registry: childProcesses, server \}\);\s*server\.listen/);
  assert.match(renderer, /parseMaxConcurrentRenders\(process\.env\.TURBO_MAX_CONCURRENT_RENDERS\)/);
});

test("the app stack waits for the renderer to stop its renders, including on terminal hangup", () => {
  assert.match(stack, /process\.on\("SIGHUP", \(\) => stop\(0\)\)/);
  assert.match(stack, /await Promise\.all\(\[waitForExit\(renderer\), waitForExit\(app\)\]\);\s*process\.exit\(code\)/);
  assert.doesNotMatch(stack, /setTimeout\(\(\) => process\.exit\(code\), 250\)/);
});
