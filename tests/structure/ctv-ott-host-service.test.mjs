import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import * as ts from "typescript";

const serviceSource = readFileSync(new URL("../../features/ctv-ott/render-package.ts", import.meta.url), "utf8");
const serviceJavaScript = ts.transpileModule(serviceSource, { compilerOptions: { module: ts.ModuleKind.ES2022 } }).outputText;
const serviceModule = await import(`data:text/javascript;base64,${Buffer.from(serviceJavaScript).toString("base64")}`);
const { ctvOttRenderErrorMessage, renderCtvOttVideos } = serviceModule;

test("CTV/OTT host service checks health, posts each requested format, and returns video URLs", async () => {
  const originalFetch = globalThis.fetch;
  const originalCreateObjectURL = URL.createObjectURL;
  const calls = [];
  let nextUrl = 0;
  globalThis.fetch = async (input, init) => {
    calls.push({ url: String(input), init });
    if (String(input).endsWith("/health")) return new Response("{}", { status: 200 });
    return new Response(new Blob([String(input)]), { status: 200 });
  };
  URL.createObjectURL = () => `blob:ctv-ott-test-${++nextUrl}`;

  try {
    const file = new File(["zip"], "campaign.zip", { type: "application/zip" });
    const videos = await renderCtvOttVideos(file, ["ctv", "ott"]);
    assert.deepEqual(videos, { ctv: "blob:ctv-ott-test-1", ott: "blob:ctv-ott-test-2" });
    assert.equal(calls[0].url, "/api/ctv-ott/health");
    assert.equal(calls[1].url, "/api/ctv-ott/render?format=ctv");
    assert.equal(calls[2].url, "/api/ctv-ott/render?format=ott");
    assert.equal(calls[1].init.headers["X-Package-Name"], "campaign.zip");
    assert.equal(calls[1].init.body, file);
  } finally {
    globalThis.fetch = originalFetch;
    URL.createObjectURL = originalCreateObjectURL;
  }
});

test("CTV/OTT host service reports renderer API errors and connection guidance", async () => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async input => String(input).endsWith("/health")
    ? new Response("{}", { status: 200 })
    : Response.json({ error: "Unsupported package profile." }, { status: 422 });

  try {
    await assert.rejects(
      renderCtvOttVideos(new File(["zip"], "campaign.zip"), ["ctv"]),
      /CTV render failed: Unsupported package profile\./,
    );
    assert.match(ctvOttRenderErrorMessage(new TypeError("Failed to fetch")), /Start QA Studio with npm run dev/);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("CTV/OTT host service aborts a render that exceeds ten minutes", async () => {
  const originalFetch = globalThis.fetch;
  const originalSetTimeout = globalThis.setTimeout;
  globalThis.setTimeout = (callback, delay, ...args) => originalSetTimeout(
    callback,
    delay === 10 * 60 * 1000 ? 0 : delay,
    ...args,
  );
  globalThis.fetch = async (input, init) => {
    if (String(input).endsWith("/health")) return new Response("{}", { status: 200 });
    return new Promise((_, reject) => {
      const signal = init.signal;
      const rejectOnAbort = () => reject(signal.reason);
      if (signal.aborted) rejectOnAbort();
      else signal.addEventListener("abort", rejectOnAbort, { once: true });
    });
  };

  try {
    await assert.rejects(
      renderCtvOttVideos(new File(["zip"], "campaign.zip"), ["ctv"]),
      /did not finish within 10 minutes/,
    );
  } finally {
    globalThis.fetch = originalFetch;
    globalThis.setTimeout = originalSetTimeout;
  }
});

function deferred() {
  let resolve;
  const promise = new Promise(done => { resolve = done; });
  return { promise, resolve };
}

function abortable(signal, settle) {
  return new Promise((resolve, reject) => {
    if (signal.aborted) return reject(signal.reason);
    signal.addEventListener("abort", () => reject(signal.reason), { once: true });
    settle.then(resolve);
  });
}

const tick = () => new Promise(resolve => setTimeout(resolve, 0));

test("CTV/OTT host service renders formats one after the other, never in parallel", async () => {
  // The renderer admits one render at a time (D149); a parallel second request is refused with 429.
  const originalFetch = globalThis.fetch;
  const originalCreateObjectURL = URL.createObjectURL;
  const renders = [];
  globalThis.fetch = async (input, init) => {
    if (String(input).endsWith("/health")) return new Response("{}", { status: 200 });
    const gate = deferred();
    renders.push({ url: String(input), gate });
    return abortable(init.signal, gate.promise.then(() => new Response(new Blob(["mp4"]), { status: 200 })));
  };
  URL.createObjectURL = () => "blob:ctv-ott-test";

  try {
    const result = renderCtvOttVideos(new File(["zip"], "campaign.zip"), ["ctv", "ott"]);
    await tick();
    assert.deepEqual(renders.map(render => render.url), ["/api/ctv-ott/render?format=ctv"]);
    renders[0].gate.resolve();
    await tick();
    await tick();
    assert.deepEqual(renders.map(render => render.url), ["/api/ctv-ott/render?format=ctv", "/api/ctv-ott/render?format=ott"]);
    renders[1].gate.resolve();
    assert.deepEqual(Object.keys(await result), ["ctv", "ott"]);
  } finally {
    globalThis.fetch = originalFetch;
    URL.createObjectURL = originalCreateObjectURL;
  }
});

test("CTV/OTT host service stops the remaining formats after one fails", async () => {
  const originalFetch = globalThis.fetch;
  const requested = [];
  globalThis.fetch = async input => {
    if (String(input).endsWith("/health")) return new Response("{}", { status: 200 });
    requested.push(String(input));
    return Response.json({ error: "No visible CTV artboard." }, { status: 422 });
  };

  try {
    await assert.rejects(renderCtvOttVideos(new File(["zip"], "campaign.zip"), ["ctv", "ott"]), /CTV render failed/);
    assert.deepEqual(requested, ["/api/ctv-ott/render?format=ctv"]);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("cancelling a CTV/OTT render aborts the in-flight request and skips the remaining formats", { timeout: 5_000 }, async () => {
  const originalFetch = globalThis.fetch;
  const requests = [];
  globalThis.fetch = async (input, init) => {
    if (String(input).endsWith("/health")) return new Response("{}", { status: 200 });
    requests.push({ url: String(input), signal: init.signal });
    return abortable(init.signal, new Promise(() => {}));
  };

  try {
    const cancel = new AbortController();
    const result = renderCtvOttVideos(new File(["zip"], "campaign.zip"), ["ctv", "ott"], cancel.signal);
    await tick();
    cancel.abort(new Error("Package replaced."));
    await assert.rejects(result, /Package replaced\./);
    assert.equal(requests.length, 1);
    assert.equal(requests[0].signal.aborted, true);
  } finally {
    globalThis.fetch = originalFetch;
  }
});
