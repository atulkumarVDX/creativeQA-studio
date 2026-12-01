import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import ts from "typescript";

const source = readFileSync("features/package-loading/read-video-duration.ts", "utf8");
const javascript = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText;

function loadReader({ event, duration = 15.015 } = {}) {
  const video = {
    duration,
    listeners: new Map(),
    addEventListener(name, callback) { this.listeners.set(name, callback); },
    removeEventListener(name) { this.listeners.delete(name); },
    removeAttribute() {},
    load() {},
    set src(value) {
      this.source = value;
      if (event) queueMicrotask(() => this.listeners.get(event)?.());
    },
  };
  let timeoutCallback;
  const revokedUrls = [];
  const exports = {};
  new Function("exports", "document", "URL", "Blob", "window", javascript)(
    exports,
    { createElement: tag => {
      assert.equal(tag, "video");
      return video;
    } },
    {
      createObjectURL(blob) {
        assert.ok(blob instanceof Blob);
        assert.equal(blob.type, "video/mp4");
        return "blob:test-video";
      },
      revokeObjectURL(url) { revokedUrls.push(url); },
    },
    Blob,
    {
      setTimeout(callback) {
        timeoutCallback = callback;
        return 1;
      },
      clearTimeout() { timeoutCallback = undefined; },
    },
  );
  return { readVideoDuration: exports.readVideoDuration, video, revokedUrls, expire: () => timeoutCallback?.() };
}

test("video duration reader resolves metadata and releases its temporary URL", async () => {
  const reader = loadReader({ event: "loadedmetadata" });
  const duration = await reader.readVideoDuration(new Uint8Array([1, 2, 3]), "video1.mp4");

  assert.equal(duration, 15.015);
  assert.deepEqual(reader.revokedUrls, ["blob:test-video"]);
  assert.equal(reader.video.listeners.size, 0);
});

test("unreadable and zero-duration video metadata remains unavailable and cleans up", async () => {
  for (const options of [{ event: "error" }, { event: "loadedmetadata", duration: 0 }]) {
    const reader = loadReader(options);
    const duration = await reader.readVideoDuration(new Uint8Array([1]), "video1.mp4");
    assert.equal(duration, undefined);
    assert.deepEqual(reader.revokedUrls, ["blob:test-video"]);
  }
});

test("video duration reader times out when media metadata never arrives", async () => {
  const reader = loadReader();
  const result = reader.readVideoDuration(new Uint8Array([1]), "video1.mp4");
  reader.expire();

  assert.equal(await result, undefined);
  assert.deepEqual(reader.revokedUrls, ["blob:test-video"]);
});
