import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import ts from "typescript";

const require = createRequire(import.meta.url);
const nspell = require("nspell");
const speller = nspell(
  readFileSync("vendor/dictionary-en-4.0.0/en.aff", "utf8"),
  readFileSync("vendor/dictionary-en-4.0.0/en.dic", "utf8"),
);

const loadedModules = new Map();
function loadModule(specifier) {
  if (loadedModules.has(specifier)) return loadedModules.get(specifier).exports;
  const loaded = { exports: {} };
  loadedModules.set(specifier, loaded);
  const output = ts.transpileModule(readFileSync(`${specifier.slice(2)}.ts`, "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
  }).outputText;
  new Function("exports", "module", "require", output)(loaded.exports, loaded, loadModule);
  return loaded.exports;
}
const { analyzePackage } = loadModule("@/lib/qa-engine");
const { extractWords } = loadModule("@/lib/qa-engine/spell-check");

let nextId = 100;
const artboard = (layerID, name) => ({ layerID, name, parentLayerID: -1, artboard: {} });
const textLayer = (parentLayerID, copy, name = "copy") => ({ layerID: nextId++, name, parentLayerID, textKey: { textKey: copy } });

function spelling(copies, options = { speller }) {
  const rawLayers = [artboard(1, "300x250"), artboard(2, "728x90")];
  copies.forEach(copy => rawLayers.push(textLayer(1, copy), textLayer(2, copy)));
  return analyzePackage({ rawLayers }, [], "fixture.zip", undefined, options)
    .findings.filter(finding => finding.ruleId.startsWith("copy.spelling"));
}

test("flags a misspelled word once with suggestions and every place it appears", () => {
  const findings = spelling(["Recieve your free sample today"]);
  assert.equal(findings.length, 1);
  const [finding] = findings;
  assert.equal(finding.ruleId, "copy.spelling");
  assert.equal(finding.severity, "warning");
  assert.equal(finding.category, "Spelling");
  assert.match(finding.message, /“Receive”/);
  assert.match(finding.evidence, /2 text layers across 300x250, 728x90/);
  assert.equal(finding.artboard, "300x250");
  assert.deepEqual(finding.highlight, { prefix: "", value: "Recieve", suffix: " your free sample today" });
});

test("does not flag correct copy, acronyms, brand casing, URLs, numbers, or hyphenated compounds", () => {
  const findings = spelling([
    "Learn more about your co-pay options",
    "Ask your doctor. FDA approved. Visit www.example-brand.com or call 1-800-555-0100",
    "Watch on YouTube and iPhone · 24/7 support · 5mg dose · COVID-19",
    "DON’T MISS OUT · It’s the patient’s choice",
  ]);
  assert.deepEqual(findings.map(finding => finding.title), []);
});

test("custom brand terms are accepted regardless of case", () => {
  assert.deepEqual(spelling(["Built by VDX for Instream units", "VDX showcase"]), []);
});

test("unknown words without suggestions are low-confidence notes, since they are usually names", () => {
  const [finding] = spelling(["Ask about Tryngolza"]);
  assert.equal(finding.severity, "info");
  assert.equal(finding.confidence, "low");
  assert.match(finding.message, /custom dictionary/);
});

test("copy in another language produces one note instead of a flood of findings", () => {
  const findings = spelling([
    "Descubre nuestra nueva colección de verano con descuentos increíbles",
    "Encuentra los mejores productos para toda tu familia y amigos cercanos",
    "Compra ahora y recibe envío gratuito en todos los pedidos",
  ]);
  assert.equal(findings.length, 1);
  assert.equal(findings[0].ruleId, "copy.spelling-language");
});

test("hidden layers starting with a dot and runs without a speller are skipped", () => {
  const rawLayers = [artboard(1, "300x250"), { layerID: 2, name: ".notes", parentLayerID: 1, layerSection: { _value: "layerSectionStart" } }, textLayer(2, "Teh draft")];
  const withSpeller = analyzePackage({ rawLayers }, [], "fixture.zip", undefined, { speller });
  assert.equal(withSpeller.findings.some(finding => finding.ruleId.startsWith("copy.spelling")), false);
  assert.deepEqual(spelling(["Teh typo"], {}), []);
});

test("word extraction keeps positions and skips non-prose chunks", () => {
  assert.deepEqual(extractWords("Shop now at shop.example.com @brand #sale 50% off"), [
    { word: "Shop", index: 0 },
    { word: "now", index: 5 },
    { word: "at", index: 9 },
    { word: "off", index: 46 },
  ]);
});
