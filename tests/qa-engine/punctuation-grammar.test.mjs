import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createHunspellFromStrings } from "hunspell-wasm";
import { LocalLinter, Dialect } from "harper.js";
import { binary } from "harper.js/binary";
import ts from "typescript";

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
const { punctuationIssues } = loadModule("@/lib/qa-engine/punctuation-check");
const { DISABLED_HARPER_RULES } = loadModule("@/config/grammar-check");

const spellers = Object.fromEntries(await Promise.all(["en-US", "en-GB", "fr", "es", "es-MX"].map(async id => {
  const read = file => readFileSync(`vendor/dictionaries/${id}/${file}`, "utf8");
  const hunspell = await createHunspellFromStrings(read("index.aff"), read("index.dic"));
  return [id, { correct: word => hunspell.testSpelling(word), suggest: word => hunspell.getSpellingSuggestions(word) }];
})));

// The same Harper engine and settings the browser uses (load-grammar.ts),
// run in-process because Node has no Web Worker for WorkerLinter.
const harper = new LocalLinter({ binary, dialect: Dialect.American });
const config = await harper.getLintConfig();
for (const rule of DISABLED_HARPER_RULES) config[rule] = false;
await harper.setLintConfig(config);
async function grammarFor(texts) {
  const results = new Map();
  for (const text of texts) {
    const lints = await harper.lint(text, { language: "plaintext" });
    results.set(text, lints.map(lint => ({ start: lint.span().start, end: lint.span().end, kind: lint.lint_kind(), message: lint.message(), suggestions: lint.suggestions().map(item => item.get_replacement_text()) })));
  }
  return results;
}

let nextId = 100;
function analyze(copies, grammar) {
  const rawLayers = [{ layerID: 1, name: "300x250", parentLayerID: -1, artboard: {} }, { layerID: 2, name: "728x90", parentLayerID: -1, artboard: {} }];
  copies.forEach(copy => [1, 2].forEach(parentLayerID => rawLayers.push({ layerID: nextId++, name: "copy", parentLayerID, textKey: { textKey: copy } })));
  return analyzePackage({ rawLayers }, [], "fixture.zip", undefined, { spellers, grammar })
    .findings.filter(finding => /^copy\.(punctuation|grammar)/.test(finding.ruleId));
}
const rules = (text, language = "en") => punctuationIssues(text, language).map(item => item.ruleId);

test("flags spaces before punctuation, missing spaces after it, and repeated marks", () => {
  assert.deepEqual(rules("Save today , only online"), ["copy.punctuation-space-before"]);
  assert.deepEqual(rules("Shop now,save more"), ["copy.punctuation-space-after"]);
  assert.deepEqual(rules("Shop now.Save more"), ["copy.punctuation-space-after"]);
  assert.deepEqual(rules("Don't miss out!!"), ["copy.punctuation-repeated"]);
  assert.deepEqual(rules("Wait for it.."), ["copy.punctuation-repeated"]);
});

test("leaves numbers, URLs, times, ellipses and normal copy alone", () => {
  assert.deepEqual(rules("Save $1,000 at 10:30 on www.example.com... Learn more, today! Really?! Yes."), []);
  assert.deepEqual(rules("Ask your doctor (or pharmacist) about “Brand” today."), []);
});

test("flags unmatched brackets and quotation marks", () => {
  assert.deepEqual(rules("Results may vary (see terms"), ["copy.punctuation-unbalanced"]);
  assert.deepEqual(rules("“The best deal of the year"), ["copy.punctuation-unbalanced"]);
  assert.deepEqual(rules("He said \"save now"), ["copy.punctuation-unbalanced"]);
});

test("applies the Spanish and French conventions only to those languages", () => {
  assert.deepEqual(rules("Listo para ahorrar? ¡Compra ya!", "es"), ["copy.punctuation-spanish-opening"]);
  assert.deepEqual(rules("¿Listo para ahorrar? ¡Compra ya!", "es"), []);
  assert.deepEqual(rules("Listo para ahorrar?", "en"), []);
  assert.deepEqual(rules("Découvrez nos offres : profitez-en !", "fr"), []);
  assert.deepEqual(rules("Découvrez nos offres: profitez-en!", "fr"), ["copy.punctuation-french-spacing", "copy.punctuation-french-spacing"]);
});

test("each punctuation problem is reported once across sizes, in the copy's own language", () => {
  const findings = analyze(["Save today , only online", "¿Listo? Compra ahora y ahorra en tus pedidos!"]);
  assert.deepEqual(findings.map(finding => finding.ruleId).sort(), ["copy.punctuation-space-before", "copy.punctuation-spanish-opening"]);
  assert.match(findings[0].evidence, /2 text layers across 300x250, 728x90/);
  assert.equal(findings[0].category, "Punctuation");
});

test("English grammar findings come from Harper and skip spelling, style and covered punctuation", async () => {
  const copies = ["Their going to love it. Shop now!", "The the best deal of the year", "Get 50% off today , only at our store", "Find a dealer near you", "Recieve exclusive savings"];
  const findings = analyze(copies, await grammarFor(copies));
  const grammar = findings.filter(finding => finding.ruleId === "copy.grammar");
  assert.deepEqual(grammar.map(finding => finding.highlight.value).sort(), ["The the", "Their"]);
  const their = grammar.find(finding => finding.highlight.value === "Their");
  assert.match(their.message, /Suggested: “They're”\. Found/);
  assert.equal(their.category, "Grammar");
  // The space before the comma is reported once, by the punctuation rule.
  assert.deepEqual(findings.filter(finding => finding.ruleId.startsWith("copy.punctuation")).map(finding => finding.ruleId), ["copy.punctuation-space-before"]);
});

test("without grammar results only the punctuation rules run", () => {
  assert.deepEqual(analyze(["Their going to love it"]).map(finding => finding.ruleId), []);
});
