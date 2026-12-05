import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import ts from "typescript";

const source = readFileSync("features/findings/finding-view-model.ts", "utf8");
const compiled = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
}).outputText;
const featureModule = { exports: {} };
new Function("exports", "module", compiled)(featureModule.exports, featureModule);
const { countFindings, filterAssets, formatFindingContextLabel } = featureModule.exports;

function finding(overrides = {}) {
  return {
    id: "f-1", ruleId: "copy.spacing", severity: "warning", confidence: "high",
    title: "Extra spacing", message: "Review copy", category: "Copy",
    suggestedFix: "Check the spacing", reason: "Repeated spaces", ...overrides,
  };
}

function asset(overrides = {}) {
  return {
    name: "images/hero.png", compressedSize: 100, uncompressedSize: 200,
    extension: "PNG", status: "referenced", referenceCount: 1,
    firstViewScopes: ["300x250"], firstViewReason: "Artwork",
    validationErrors: [], validationWarnings: [], firstViewBudgetExcluded: false,
    ...overrides,
  };
}

test("asset filtering preserves all, first-view, and named-scope behavior", () => {
  const assets = [asset(), asset({ name: "fonts/brand.woff2", extension: "WOFF2", firstViewScopes: [] })];
  assert.deepEqual(filterAssets(assets, " ", "all").map(item => item.name), ["images/hero.png", "fonts/brand.woff2"]);
  assert.deepEqual(filterAssets(assets, "PNG", "first-view").map(item => item.name), ["images/hero.png"]);
  assert.deepEqual(filterAssets(assets, "brand", "300x250").map(item => item.name), []);
});

test("severity counts and context labels keep their existing presentation", () => {
  const findings = [finding({ severity: "error" }), finding({ id: "f-2", severity: "warning" }), finding({ id: "f-3", severity: "error" })];
  assert.equal(countFindings(findings, "error"), 2);
  assert.equal(formatFindingContextLabel("tabComponent-3"), "Tab 3");
  assert.equal(formatFindingContextLabel("slide_2"), "Slide 2");
  assert.equal(formatFindingContextLabel("300x250"), "300x250");
});
