import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import ts from "typescript";

const source = readFileSync("features/assets/first-view-summary.ts", "utf8");
const compiled = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
}).outputText;
const featureModule = { exports: {} };
new Function("exports", "module", compiled)(featureModule.exports, featureModule);
const { buildFirstViewBreakdowns, getOtherVideos } = featureModule.exports;

function asset(overrides = {}) {
  return {
    name: "images/hero.png", compressedSize: 100, uncompressedSize: 100,
    extension: "PNG", status: "referenced", referenceCount: 1,
    firstViewScopes: ["300x250"], firstViewReason: "First-tab artwork",
    validationErrors: [], validationWarnings: [], firstViewBudgetExcluded: false,
    ...overrides,
  };
}

function firstView(overrides = {}) {
  return { artboard: "300x250", products: [], totalBytes: 1450, studioTotalBytes: 1450, status: "within-limit", ...overrides };
}

test("first-view breakdown counts images, poster and teaser logo while separating other asset categories", () => {
  const assets = [
    asset({ name: "images/hero.png", uncompressedSize: 1200 }),
    asset({ name: "teaserLogo.png", extension: "PNG", uncompressedSize: 250, firstViewReason: "Shared dependency candidate" }),
    asset({ name: "video1.jpg", extension: "JPG", uncompressedSize: 800, firstViewReason: "Primary video poster" }),
    asset({ name: "css/main.css", extension: "CSS", uncompressedSize: 400 }),
    asset({ name: "framework.js", extension: "JS", uncompressedSize: 600 }),
    asset({ name: "fonts/brand.woff2", extension: "WOFF2", uncompressedSize: 300 }),
    asset({ name: "peelLogo.png", extension: "PNG", uncompressedSize: 50, firstViewScopes: [] }),
    asset({ name: "video1.mp4", extension: "MP4", uncompressedSize: 5000, firstViewReason: "Primary video", durationSeconds: 15, firstViewBudgetExcluded: true }),
    asset({ name: "video2.mp4", extension: "MP4", uncompressedSize: 9000, firstViewReason: "Other video", firstViewScopes: [] }),
  ];
  const [view] = buildFirstViewBreakdowns(assets, [firstView({ totalBytes: 2250, studioTotalBytes: 7250, products: ["Desktop Inframe 300x250"] })]);
  assert.equal(view.totalBytes, 2250);
  assert.equal(view.studioTotalBytes, 7250);
  assert.deepEqual(view.products, ["Desktop Inframe 300x250"]);
  assert.equal(view.imageCount, 1);
  assert.equal(view.imageBytes, 1200);
  assert.equal(view.teaserLogoCount, 1);
  assert.equal(view.teaserLogoBytes, 250);
  assert.equal(view.styleScriptBytes, 1000);
  assert.equal(view.fontBytes, 300);
  assert.equal(view.posterCount, 1);
  assert.equal(view.posterBytes, 800);
  assert.equal(view.posterStatus, "available");
  assert.deepEqual(view.primaryVideos.map(video => video.name), ["video1.mp4"]);
  assert.deepEqual(getOtherVideos(assets).map(video => video.name), ["video2.mp4"]);
});

test("first-view breakdown does not add the same asset path twice", () => {
  const duplicate = asset({ name: "images/hero.png", uncompressedSize: 1200 });
  const assets = [
    duplicate,
    { ...duplicate, uncompressedSize: 9000 },
    asset({ name: "teaserLogo.png", extension: "PNG", uncompressedSize: 250 }),
  ];
  const [view] = buildFirstViewBreakdowns(assets, [firstView()]);
  assert.equal(view.imageCount, 1);
  assert.equal(view.imageBytes, 1200);
  assert.equal(view.totalBytes, 1450);
});

test("reports a poster Studio generates and a missing teaser logo without inventing bytes", () => {
  const [view] = buildFirstViewBreakdowns([
    asset({ name: "images/hero.png", uncompressedSize: 1200 }),
    asset({ name: "video1.mp4", extension: "MP4", uncompressedSize: 5000, firstViewReason: "Primary video", firstViewBudgetExcluded: true }),
  ], [firstView({ totalBytes: 1200, studioTotalBytes: 6200 })]);
  assert.equal(view.posterCount, 0);
  assert.equal(view.posterBytes, 0);
  assert.equal(view.posterStatus, "not-in-package");
  assert.equal(view.teaserLogoCount, 0);
  assert.equal(view.teaserLogoBytes, 0);
  assert.equal(view.teaserLogoStatus, "missing");
  assert.equal(view.totalBytes, 1200);
});
