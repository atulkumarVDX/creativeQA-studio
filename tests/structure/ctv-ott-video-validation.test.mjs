import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import { mkdtemp, mkdir, readdir, rm, stat, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { basename, join } from "node:path";
import { readFileSync } from "node:fs";
import test from "node:test";
import vm from "node:vm";
import { appendBoundedOutput } from "../../scripts/process-output.mjs";

const renderer = readFileSync("scripts/ctv-ott-renderer.mjs", "utf8");

function extractFunction(name) {
  const asyncStart = renderer.indexOf(`async function ${name}(`);
  const start = asyncStart >= 0 ? asyncStart : renderer.indexOf(`function ${name}(`);
  const end = renderer.indexOf("\n}", start);
  assert.ok(start >= 0 && end > start, `${name} must be present in the renderer`);
  return renderer.slice(start, end + 2);
}

function run(command, args) {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, { shell: false });
    let stdout = "";
    let stderr = "";
    child.stdout.on("data", chunk => { stdout += chunk; });
    child.stderr.on("data", chunk => { stderr += chunk; });
    child.on("error", reject);
    child.on("close", code => {
      if (code === 0) resolve({ stdout, stderr });
      else reject(new Error(`${basename(command)} exited with code ${code}\n${stderr}`));
    });
  });
}

const context = vm.createContext({ basename, join, readdir, run, stat });
vm.runInContext(extractFunction("isMacOSMetadataFile"), context);
vm.runInContext(extractFunction("walkFiles"), context);
vm.runInContext(extractFunction("isPackageVideoFile"), context);
vm.runInContext(extractFunction("probeDuration"), context);

const rendererRunContext = vm.createContext({ appendBoundedOutput, basename, spawn });
vm.runInContext(extractFunction("run"), rendererRunContext);

function hasCommand(command) {
  return spawnSync(command, ["-version"], { stdio: "ignore" }).status === 0;
}

test("package asset discovery ignores AppleDouble files and __MACOSX directories", async t => {
  const directory = await mkdtemp(join(tmpdir(), "turbo-package-file-discovery-test-"));
  t.after(() => rm(directory, { recursive: true, force: true }));
  const metadataDirectory = join(directory, "__MACOSX");
  await mkdir(metadataDirectory);

  const artwork = join(directory, "background-10.png");
  const video = join(directory, "video1.mp4");
  await writeFile(artwork, "PNG data");
  await writeFile(video, "MP4 data");
  await writeFile(join(directory, "._background-10.png"), "AppleDouble metadata");
  await writeFile(join(metadataDirectory, "background-10.png"), "AppleDouble directory content");
  await writeFile(join(metadataDirectory, "._video1.mp4"), "AppleDouble metadata");

  const files = [...await context.walkFiles(directory)].sort();
  assert.deepEqual(files, [artwork, video].sort());
  assert.deepEqual(files.filter(file => context.isPackageVideoFile(file)), [video]);
});

test("valid package video is probed while AppleDouble and __MACOSX sidecars are ignored", async t => {
  if (!hasCommand("ffmpeg") || !hasCommand("ffprobe")) {
    t.skip("FFmpeg and ffprobe are required for real-media validation");
    return;
  }

  const directory = await mkdtemp(join(tmpdir(), "turbo-ctv-video-test-"));
  t.after(() => rm(directory, { recursive: true, force: true }));
  const actualVideo = join(directory, "video1.mp4");
  const metadataDirectory = join(directory, "__MACOSX");
  const standaloneSidecar = join(directory, "metadata", "._backup.mp4");
  await mkdir(metadataDirectory);
  await mkdir(join(directory, "metadata"));
  await writeFile(join(metadataDirectory, "._video1.mp4"), "not a media file");
  await writeFile(standaloneSidecar, "not a media file");

  const generated = spawnSync("ffmpeg", [
    "-hide_banner", "-loglevel", "error", "-f", "lavfi",
    "-i", "color=c=black:s=64x64:r=10:d=0.2",
    "-frames:v", "2", "-c:v", "libx264", "-preset", "ultrafast",
    "-pix_fmt", "yuv420p", "-movflags", "+faststart", "-y", actualVideo,
  ], { encoding: "utf8" });
  assert.equal(generated.status, 0, generated.stderr);

  const packageFiles = [actualVideo, join(metadataDirectory, "._video1.mp4"), standaloneSidecar];
  const videoFiles = packageFiles.filter(file => context.isPackageVideoFile(file));
  assert.deepEqual(videoFiles, [actualVideo]);

  const videoSizes = await Promise.all(videoFiles.map(file => stat(file)));
  assert.ok(videoSizes[0].size > 0);
  const duration = await context.probeDuration(videoFiles[0]);
  assert.ok(Number.isFinite(duration) && duration > 0);

  assert.match(renderer, /const videoFiles = files\.filter\(isPackageVideoFile\)/);
  assert.match(renderer, /const videoSizes = await Promise\.all\(videoFiles\.map\(file => stat\(file\)\)\)/);
  assert.match(renderer, /for \(const videoFile of videoFiles\) \{\s*const videoDuration = await probeDuration\(videoFile, signal\)/);
});

test("malformed real video remains discoverable and fails ffprobe validation", async t => {
  if (!hasCommand("ffprobe")) {
    t.skip("ffprobe is required to validate malformed real-media input");
    return;
  }

  const directory = await mkdtemp(join(tmpdir(), "turbo-ctv-malformed-video-test-"));
  t.after(() => rm(directory, { recursive: true, force: true }));
  const malformedVideo = join(directory, "video1.mp4");
  await writeFile(malformedVideo, "not an MP4 container");

  const videoFiles = [malformedVideo].filter(file => context.isPackageVideoFile(file));
  assert.deepEqual(videoFiles, [malformedVideo]);
  await assert.rejects(context.probeDuration(videoFiles[0]), /ffprobe exited with code/);
  assert.match(renderer, /const duration = await probeDuration\(model\.videoFile, signal\)/);
  assert.match(renderer, /if \(!Number\.isFinite\(duration\) \|\| duration <= 0\) throw new Error\("The CTV\/OTT source video has no readable duration\."\)/);
});

test("renderer child processes stop when the render request is aborted", async () => {
  const controller = new AbortController();
  const reason = vm.runInContext('new Error("CTV/OTT render client disconnected.")', rendererRunContext);
  const child = rendererRunContext.run(process.execPath, ["-e", "setInterval(() => {}, 1000)"], {
    signal: controller.signal,
  });
  const timer = setTimeout(() => controller.abort(reason), 25);

  try {
    await assert.rejects(child, /CTV\/OTT render client disconnected\./);
  } finally {
    clearTimeout(timer);
  }
});

test("renderer enforces a ten-minute deadline across its subprocesses", () => {
  const renderPackage = extractFunction("renderPackage");
  assert.match(renderer, /const RENDER_TIMEOUT_MS = 10 \* 60 \* 1000/);
  assert.match(renderPackage, /AbortSignal\.any\(\[requestSignal, timeoutController\.signal\]\)/);
  assert.match(renderPackage, /run\("ffmpeg", args, \{ signal \}\)/);
});
