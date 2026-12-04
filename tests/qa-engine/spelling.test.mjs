import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createHunspellFromStrings } from "hunspell-wasm";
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
const { extractWords } = loadModule("@/lib/qa-engine/spell-check");
const { detectPackageLanguages, dictionariesFor } = loadModule("@/lib/qa-engine/spell-language");

// The same Hunspell engine and dictionary files the browser loads.
const ALL = ["en-US", "en-GB", "fr", "es", "es-MX", "ca", "nl", "ar"];
const spellers = Object.fromEntries(await Promise.all(ALL.map(async id => {
  const read = file => readFileSync(`vendor/dictionaries/${id}/${file}`, "utf8");
  const hunspell = await createHunspellFromStrings(read("index.aff"), read("index.dic"));
  return [id, { correct: word => hunspell.testSpelling(word), suggest: word => hunspell.getSpellingSuggestions(word) }];
})));

let nextId = 100;
const artboard = (layerID, name) => ({ layerID, name, parentLayerID: -1, artboard: {} });
const textLayer = (parentLayerID, copy, name = "copy") => ({ layerID: nextId++, name, parentLayerID, textKey: { textKey: copy } });

/** Runs the package flow: detect languages, take those dictionaries, analyze. */
function spelling(copies, options) {
  const rawLayers = [artboard(1, "300x250"), artboard(2, "728x90")];
  copies.forEach(copy => rawLayers.push(textLayer(1, copy), textLayer(2, copy)));
  const ids = dictionariesFor(detectPackageLanguages(copies));
  const loaded = options ?? { spellers: Object.fromEntries(ids.map(id => [id, spellers[id]])) };
  return analyzePackage({ rawLayers }, [], "fixture.zip", undefined, loaded)
    .findings.filter(finding => finding.ruleId.startsWith("copy.spelling"));
}
const words = findings => findings.map(finding => finding.highlight?.value ?? finding.ruleId);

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
  assert.deepEqual(words(spelling([
    "Learn more about your co-pay options",
    "Ask your doctor. FDA approved. Visit www.example-brand.com or call 1-800-555-0100",
    "Watch on YouTube and iPhone · 24/7 support · 5mg dose · COVID-19 · for HCPs",
    "DON’T MISS OUT · It’s the patient’s choice",
  ])), []);
});

test("brand and vertical term lists are accepted regardless of case", () => {
  assert.deepEqual(words(spelling(["Built by VDX for Instream units", "A biosimilar for HEPATOTOXICITY risk", "Book a staycation with free Wi-Fi"])), []);
});

test("unknown words without suggestions are low-confidence notes, since they are usually names", () => {
  const [finding] = spelling(["Ask about Tryngolza"]);
  assert.equal(finding.severity, "info");
  assert.equal(finding.confidence, "low");
  assert.match(finding.message, /custom dictionary/);
});

test("British spelling is accepted on its own", () => {
  assert.deepEqual(words(spelling(["Discover our colour range and personalise your favourite look", "Visit the centre today"])), []);
});

test("copy that mixes US and British spelling gets one variant finding for the minority words", () => {
  const findings = spelling(["Find your favorite color and organize your closet", "Visit the centre today"]);
  assert.deepEqual(findings.map(finding => finding.ruleId), ["copy.spelling-variant"]);
  assert.match(findings[0].title, /“centre”/);
  assert.match(findings[0].message, /Most of the copy uses US spelling/);
});

test("French, Spanish, Catalan, Dutch and Arabic copy is checked in its own language", () => {
  const cases = {
    fr: ["Découvrez notre nouvelle collection d'été avec des réductions incroyables", "colection"],
    es: ["Descubre nuestra nueva colección de verano con descuentos increíbles para ti", "descuetos"],
    ca: ["Descobreix la nostra nova col·lecció d'estiu amb descomptes increïbles", "descomtes"],
    nl: ["Ontdek nu onze nieuwe zomercollectie met ongelooflijke kortingen en gratis verzending", "kortigen"],
    ar: ["اكتشف مجموعتنا الجديدة مع خصومات مذهلة وشحن مجاني", "مجموعتنتا"],
  };
  for (const [language, [copy, typo]] of Object.entries(cases)) {
    assert.ok(detectPackageLanguages([copy]).includes(language), `${language} is detected`);
    assert.deepEqual(words(spelling([copy])), [], `${language} copy is accepted`);
    assert.deepEqual(words(spelling([`${copy} ${typo}`])), [typo], `${language} typo is flagged`);
  }
});

test("English words inside foreign-language copy are accepted", () => {
  assert.deepEqual(words(spelling(["Découvrez notre nouvelle collection pour vous. Shop now"])), []);
});

test("German copy is not spell checked for now and gets one note", () => {
  const findings = spelling([
    "Entdecken Sie jetzt unsere neue Sommerkollektion mit unglaublichen Rabatten",
    "Bestellen Sie heute und sparen Sie bei allen Lieferungen nach Hause",
    "Kostenloser Versand für alle Bestellungen über fünfzig Euro",
  ]);
  assert.deepEqual(findings.map(finding => finding.ruleId), ["copy.spelling-language"]);
});

test("copy in a language without a dictionary produces one note instead of a flood of findings", () => {
  const findings = spelling([
    "Descubra a nossa nova coleção de verão com descontos incríveis",
    "Encontre os melhores produtos para toda a sua família e amigos próximos",
    "Compre agora e receba frete grátis em todos os pedidos hoje mesmo",
  ]);
  assert.deepEqual(findings.map(finding => finding.ruleId), ["copy.spelling-language"]);
});

test("hidden layers starting with a dot and runs without dictionaries are skipped", () => {
  const rawLayers = [artboard(1, "300x250"), { layerID: 2, name: ".notes", parentLayerID: 1, layerSection: { _value: "layerSectionStart" } }, textLayer(2, "Teh draft")];
  const summary = analyzePackage({ rawLayers }, [], "fixture.zip", undefined, { spellers: { "en-US": spellers["en-US"] } });
  assert.equal(summary.findings.some(finding => finding.ruleId.startsWith("copy.spelling")), false);
  assert.deepEqual(spelling(["Teh typo"], {}), []);
});

test("language detection loads only what the copy needs", () => {
  assert.deepEqual(dictionariesFor(detectPackageLanguages(["Shop the new range today"])), ["en-US", "en-GB"]);
  assert.deepEqual(detectPackageLanguages(["Découvrez nos offres pour vous", "Shop now"]), ["fr", "en"]);
});

test("word extraction keeps positions and skips non-prose chunks", () => {
  assert.deepEqual(extractWords("Shop now at shop.example.com @brand #sale 50% off"), [
    { word: "Shop", index: 0 },
    { word: "now", index: 5 },
    { word: "at", index: 9 },
    { word: "off", index: 46 },
  ]);
});
