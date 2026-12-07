import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import ts from "typescript";
import { workspaceSource } from "../helpers/workspace-source.mjs";

const hookSource = readFileSync(new URL("../../features/preview-bridge/use-preview-messages.ts", import.meta.url), "utf8");
const playbackSource = readFileSync(new URL("../../lib/preview-playback.ts", import.meta.url), "utf8");
const documentBridgeSource = readFileSync(new URL("../../features/preview-bridge/preview-document.ts", import.meta.url), "utf8");
const pageSource = workspaceSource();
const teaserSource = readFileSync(new URL("../../features/teasers/use-teaser-workflow.ts", import.meta.url), "utf8");
test("host preview message handling stays in the preview bridge hook", () => {
  assert.match(hookSource, /window\.addEventListener\("message", listener\)/);
  assert.match(hookSource, /window\.removeEventListener\("message", listener\)/);
  assert.match(hookSource, /event\.data\?\.token !== bridgeToken/);
  for (const messageType of [
    "tqa:capture-state",
    "tqa:package-meta",
    "tqa:mobile-instream-frame",
    "tqa:mobile-instream-frame-error",
    "tqa:preview-ready",
    "tqa:preview-error",
    "tqa:browser-focus",
  ]) {
    assert.ok(hookSource.includes(messageType), `missing host handling for ${messageType}`);
  }
  assert.match(playbackSource, /type: "tqa:set-playback-active"/);
  assert.match(hookSource, /setPreviewPlaybackActive\(iframeRef\.current, previewPlaybackActiveRef\.current, bridgeToken\)/);
  assert.match(documentBridgeSource, /dataset\.tqaWorkspaceActive = String\(active\)/);
  assert.match(documentBridgeSource, /CSM_PREVIEW\?\.setPlaybackActive\(active\)/);
  assert.match(documentBridgeSource, /dataset\.tqaBrowserFocused = String\(focused\)/);
  assert.match(documentBridgeSource, /CSM_PREVIEW\?\.setBrowserActive\(focused\)/);
  assert.match(hookSource, /window\.addEventListener\("focus", sendBrowserFocus\)/);
  assert.match(hookSource, /window\.addEventListener\("blur", deferBrowserFocus\)/);
  assert.match(hookSource, /document\.addEventListener\("visibilitychange", handleVisibilityChange\)/);
  assert.match(hookSource, /!document\.hidden && document\.hasFocus\(\)/);
  assert.match(pageSource, /if \(captureBusyRef\.current\)/);
  assert.doesNotMatch(pageSource, /contentDocument/);
  assert.match(pageSource, /usePreviewMessages\(\{/);
});

test("host reports focus and replays current playback state after preview readiness", () => {
  const compiled = ts.transpileModule(hookSource, { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText;
  const windowListeners = new Map();
  const documentListeners = new Map();
  const messages = [];
  const deferred = [];
  const contentWindow = { postMessage: (message, origin) => messages.push({ message, origin }) };
  const iframeRef = { current: { contentWindow } };
  const browserWindow = {
    addEventListener: (type, listener) => windowListeners.set(type, listener),
    removeEventListener: type => windowListeners.delete(type),
    setTimeout: callback => deferred.push(callback),
  };
  let hidden = false;
  let focused = true;
  const browserDocument = {
    get hidden() { return hidden; },
    hasFocus: () => focused,
    addEventListener: (type, listener) => documentListeners.set(type, listener),
    removeEventListener: type => documentListeners.delete(type),
  };
  const api = {};
  const mockRequire = name => {
    if (name === "react") return { useEffect: effect => { api.cleanup = effect(); } };
    if (name === "@/lib/preview-playback") {
      return { setPreviewPlaybackActive: (frame, active, token) => frame.contentWindow.postMessage({ type: "tqa:set-playback-active", token, active }, "*") };
    }
    throw new Error(`Unexpected dependency: ${name}`);
  };
  new Function("exports", "require", "window", "document", compiled)(api, mockRequire, browserWindow, browserDocument);
  api.usePreviewMessages({
    bridgeToken: "test-token",
    iframeRef,
    previewPlaybackActiveRef: { current: true },
    mapPreviewConfigRef: { current: null },
    captureBusyRef: { current: false },
    themeRef: { current: "dark" },
    generationRequestRef: { current: "" },
    generationNeededRef: { current: false },
    pendingGeneratedFrameRef: { current: null },
    teaserMediaRef: { current: null },
    setCaptureBusy() {},
    setPreviewSizeCount() {},
    setTeaserMedia() {},
    setTeaserGenerationStatus() {},
    setError() {},
    setPreviewTheme() {},
    onPreviewReady() {},
  });

  assert.deepEqual(messages.map(({ message }) => message.type), ["tqa:browser-focus", "tqa:ping"]);
  const receive = windowListeners.get("message");
  receive({ source: contentWindow, data: { type: "tqa:preview-ready", token: "test-token" } });
  assert.deepEqual(messages.slice(2).map(({ message }) => message.type), [
    "tqa:set-playback-active",
    "tqa:browser-focus",
    "tqa:map-config",
  ]);
  assert.equal(messages[2].message.active, true);

  focused = false;
  windowListeners.get("blur")();
  deferred.shift()();
  assert.equal(messages.at(-1).message.focused, false);
  hidden = true;
  documentListeners.get("visibilitychange")();
  assert.equal(messages.at(-1).message.focused, false);
  hidden = false;
  focused = false;
  const messageCount = messages.length;
  documentListeners.get("visibilitychange")();
  assert.equal(messages.length, messageCount, "visible-state focus checks should wait for focus restoration");
  focused = true;
  deferred.shift()();
  assert.equal(messages.at(-1).message.focused, true);
  api.cleanup();
  assert.equal(windowListeners.size, 0);
  assert.equal(documentListeners.size, 0);
});

test("teaser bytes are extracted only after Teasers is selected", () => {
  assert.match(pageSource, /if \(section === "teasers"\) void teaserWorkflow\.loadTeaserAssets\(\)/);
  assert.match(teaserSource, /await extractPackageFiles\(source\.file,/);
  assert.match(teaserSource, /selectTeaserAssetNames\(source\.assets\)/);
  assert.doesNotMatch(pageSource, /extractPackageFiles|isTeaserAsset|function loadTeaserAssets/);
});

test("teaser workflow owns blob cleanup and generated mobile instream coordination", () => {
  assert.match(teaserSource, /function revokeMediaUrls\(media: TeaserMedia \| null\)/);
  assert.match(teaserSource, /URL\.revokeObjectURL\(url\)/);
  assert.match(teaserSource, /teaserLayoutUrlsRef\.current\.forEach\(url => URL\.revokeObjectURL\(url\)\)/);
  assert.match(teaserSource, /generationNeededRef\.current = Boolean\(needsGeneration && hasVideo\)/);
  assert.match(teaserSource, /pendingFrame\?\.requestId === generationRequestRef\.current/);
  assert.match(teaserSource, /type: "tqa:capture-mobile-instream"/);
  assert.match(pageSource, /teaserWorkflow\.applyPreparedPackage\(/);
  assert.match(pageSource, /teaserWorkflow\.beginPackage\(\)/);
});
