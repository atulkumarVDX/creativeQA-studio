import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import test from "node:test";
import ts from "typescript";

const require = createRequire(import.meta.url);
const root = new URL("../../", import.meta.url);
const loaded = new Map();
// Project modules by `@/` path; packages such as fflate from node_modules.
function load(specifier) {
  if (!specifier.startsWith("@/")) return require(specifier);
  if (loaded.has(specifier)) return loaded.get(specifier).exports;
  const record = { exports: {} };
  loaded.set(specifier, record);
  const path = specifier.slice(2);
  const source = [".ts", ".tsx"].map(ext => { try { return readFileSync(new URL(path + ext, root), "utf8"); } catch { return null; } }).find(Boolean);
  const output = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, jsx: ts.JsxEmit.ReactJSX } }).outputText;
  new Function("exports", "module", "require", output)(record.exports, record, load);
  return record.exports;
}

const { buildHeavyAssetSets, heavyAssetsArchiveName } = load("@/features/heavy-assets/heavy-asset-sets");
const { readPackageFiles } = load("@/features/heavy-assets/package-file-access");
const { zipSync, strToU8 } = require("fflate");

function asset(name, size, scopes, overrides = {}) {
  return { name, compressedSize: size, uncompressedSize: size, extension: name.split(".").pop().toUpperCase(), status: "referenced", referenceCount: 1,
    firstViewScopes: scopes, firstViewReason: "First-tab artwork", validationErrors: [], validationWarnings: [], firstViewBudgetExcluded: false, ...overrides };
}

test("heavy-asset sets list counted files biggest first with their share and how many sets use them", () => {
  const assets = [
    asset("hero.png", 900, ["970x546"]),
    asset("shared.png", 300, ["970x546", "428x622"]),
    asset("teaserLogo.png", 20, ["970x546", "428x622"], { firstViewReason: "Teaser logo" }),
    asset("video1.mp4", 5000, ["970x546", "428x622"], { firstViewBudgetExcluded: true, firstViewReason: "Primary video" }),
    asset("mobile.jpg", 100, ["428x622"]),
  ];
  const firstViews = [
    { artboard: "428x622", products: ["Mobile Expandable"], totalBytes: 420, studioTotalBytes: 5420, status: "within-limit" },
    { artboard: "970x546", products: ["Desktop Expandable"], totalBytes: 1220, studioTotalBytes: 6220, status: "over-limit" },
  ];
  const sets = buildHeavyAssetSets(assets, firstViews, 1000);
  assert.deepEqual(sets.map(set => set.artboard), ["970x546", "428x622"]);
  const [desktop, mobile] = sets;
  assert.equal(desktop.overBytes, 220);
  assert.equal(mobile.overBytes, 0);
  assert.deepEqual(desktop.assets.map(item => item.name), ["hero.png", "shared.png", "teaserLogo.png"]);
  assert.equal(desktop.assets[0].share, 900 / 1220);
  assert.equal(desktop.assets.find(item => item.name === "shared.png").setCount, 2);
  assert.equal(desktop.assets[0].setCount, 1);
  assert.equal(desktop.assets.some(item => item.name === "video1.mp4"), false, "video is not part of the limit");
  assert.equal(desktop.assets.every(item => item.isImage), true);
});

test("heavy-asset downloads get a safe archive name per set", () => {
  assert.equal(heavyAssetsArchiveName("Rhapsido Final.psd.zip", "970x546"), "Rhapsido-Final-970x546-first-view.zip");
  assert.equal(heavyAssetsArchiveName(".zip", "mobile-instream"), "package-mobile-instream-first-view.zip");
});

test("package files are read relative to export.json's folder before any other match", async () => {
  const zip = zipSync({
    "creative/export.json": strToU8("{}"),
    "creative/images/hero.png": strToU8("nested-hero"),
    "creative/logo.png": strToU8("nested-logo"),
    "logo.png": strToU8("root-logo"),
    "__MACOSX/creative/images/hero.png": strToU8("resource-fork"),
  });
  const files = await readPackageFiles(new Blob([zip]), ["images/hero.png", "logo.png", "missing.png"]);
  assert.equal(new TextDecoder().decode(files.get("images/hero.png")), "nested-hero");
  assert.equal(new TextDecoder().decode(files.get("logo.png")), "nested-logo");
  const flat = await readPackageFiles(new Blob([zipSync({ "export.json": strToU8("{}"), "logo.png": strToU8("root-logo"), "old/logo.png": strToU8("old") })]), ["logo.png"]);
  assert.equal(new TextDecoder().decode(flat.get("logo.png")), "root-logo");
  assert.equal(files.has("missing.png"), false);
});

test("every image set over 1 MB becomes one Findings issue", () => {
  const { analyzePackage } = load("@/lib/qa-engine");
  const { buildIssues } = load("@/features/findings/issue-model");
  const group = (layerID, name, parentLayerID = -1, artboard = false) => ({ layerID, parentLayerID, name, layerSection: { _value: "layerSectionStart" }, ...(artboard ? { artboard: {} } : {}) });
  const data = { rawLayers: [group(1, "master", -1, true), group(2, "970x546", -1, true), { layerID: 3, parentLayerID: 2, name: "hero" },
    group(4, "428x622", -1, true), { layerID: 5, parentLayerID: 4, name: "mobile" }] };
  const summary = analyzePackage(data, [{ name: "export.json" }, { name: "hero-3.png", uncompressedSize: 1_200_000 }, { name: "mobile-5.png", uncompressedSize: 1_100_000 }], "test.zip");
  const issues = buildIssues(summary.findings, summary.artboards).filter(issue => issue.ruleId === "assets.first-view-budget");
  assert.equal(issues.length, 1);
  assert.deepEqual([...issues[0].sizes].sort(), ["428x622", "970x546"]);
  assert.equal(issues[0].findings.length, 2);
});
