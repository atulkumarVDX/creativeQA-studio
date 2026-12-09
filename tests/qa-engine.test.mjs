import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import ts from "typescript";

const source = readFileSync("lib/qa-engine.ts", "utf8");
const compiled = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
}).outputText;
const configSource = readFileSync("config/package.ts", "utf8");
const compiledConfig = ts.transpileModule(configSource, {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
}).outputText;
const configModule = { exports: {} };
new Function("exports", "module", compiledConfig)(configModule.exports, configModule);
const loadedModules = new Map([["@/config/package", configModule]]);
function loadModule(specifier, sourceText) {
  if (loadedModules.has(specifier)) return loadedModules.get(specifier).exports;
  const loaded = { exports: {} };
  loadedModules.set(specifier, loaded);
  const output = ts.transpileModule(sourceText ?? readFileSync(`${specifier.slice(2)}.ts`, "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
  }).outputText;
  new Function("exports", "module", "require", output)(loaded.exports, loaded, imported => loadModule(imported));
  return loaded.exports;
}
const compiledModule = { exports: {} };
loadedModules.set("@/lib/qa-engine", compiledModule);
new Function("exports", "module", "require", compiled)(compiledModule.exports, compiledModule, imported => loadModule(imported));
const { analyzePackage, formatBytes } = compiledModule.exports;

const group = (layerID, name, parentLayerID = -1, artboard = false) => ({
  layerID,
  name,
  parentLayerID,
  ...(artboard ? { artboard: {} } : { layerSection: { _value: "layerSectionStart" } }),
});

const text = (layerID, name, parentLayerID, shape) => ({
  layerID,
  name,
  parentLayerID,
  textKey: {
    textKey: name,
    textShape: [{ char: { _value: shape } }],
  },
});

function analyze(rawLayers) {
  return analyzePackage({ rawLayers }, [], "fixture.psd.zip");
}

test("reports artboards in the same document order used by Main Unit preview", () => {
  const rawLayers = [
    group(30, "300x600", -1, true),
    group(10, "970x546", -1, true),
    group(20, "300x250", -1, true),
  ];
  const summary = analyzePackage({ rawLayers, document: { artboards: [20, 30, 10] } }, [], "fixture.psd.zip");
  assert.deepEqual(summary.artboards, ["300x250", "300x600", "970x546"]);
});

const styled = (layerID, copy, parentLayerID, style = {}) => ({
  layerID, name: copy, parentLayerID,
  textKey: { textKey: copy, textStyleRange: [{ from: 0, to: copy.length, textStyle: { fontPostScriptName: "Brand-Regular", color: { red: 10, grain: 20, blue: 30 }, ...style } }] },
});
const SIZES = ["970x250", "300x600", "300x250", "728x90"];
// One artboard per size with tab1; `copyFor(size, index)` returns that size's text layers.
function crossSizePackage(copyFor) {
  const rawLayers = [];
  SIZES.forEach((size, index) => {
    const base = (index + 1) * 100;
    rawLayers.push(group(base, size, -1, true), group(base + 1, "tab1", base));
    copyFor(size, index).forEach((layer, offset) => rawLayers.push({ ...layer, layerID: base + 10 + offset, parentLayerID: layer.parentLayerID ?? base + 1 }));
  });
  return analyzePackage({ rawLayers }, [], "fixture.psd.zip");
}

test("flags a number that differs from the other sizes as an error on the affected size only", () => {
  const summary = crossSizePackage(size => [styled(0, size === "728x90" ? "Take 50 mg once daily with food" : "Take 80 mg once daily with food")]);
  const variants = summary.findings.filter(item => item.ruleId === "consistency.copy-variant");
  assert.equal(variants.length, 1);
  assert.equal(variants[0].severity, "error");
  assert.equal(variants[0].artboard, "728x90");
  assert.ok(variants[0].layerId);
  assert.deepEqual(variants[0].comparison.expectedSizes.sort(), ["300x250", "300x600", "970x250"]);
  assert.ok(!summary.findings.some(item => item.ruleId === "consistency.copy-missing"));
  assert.equal(summary.consistency[0].rows[0].cells["728x90"], "differs");
});

test("reports a wording change without numbers as a review item", () => {
  const summary = crossSizePackage(size => [styled(0, size === "300x250" ? "Ask your doctor about treatment today" : "Ask your doctor about treatments today")]);
  const variant = summary.findings.find(item => item.ruleId === "consistency.copy-variant");
  assert.equal(variant.severity, "warning");
});

test("reports capitals and symbol differences separately from wording", () => {
  const summary = crossSizePackage(size => [styled(0, size === "300x600" ? "Soft mist inhaler" : "Soft Mist inhaler")]);
  const format = summary.findings.filter(item => item.ruleId === "consistency.copy-format");
  assert.deepEqual(format.map(item => item.artboard), ["300x600"]);
});

test("reports missing copy once per size, but not copy split across two text layers", () => {
  const summary = crossSizePackage(size => size === "300x250" ? [] : size === "728x90"
    ? [styled(0, "Talk to your doctor"), styled(0, "about your options")]
    : [styled(0, "Talk to your doctor about your options")]);
  const missing = summary.findings.filter(item => item.ruleId === "consistency.copy-missing");
  assert.deepEqual(missing.map(item => item.artboard), ["300x250"]);
  assert.equal(missing[0].layerId, undefined);
});

test("compares font and colour of the same copy across sizes", () => {
  const summary = crossSizePackage(size => [styled(0, "Learn more about the study", undefined, size === "970x250"
    ? { fontPostScriptName: "Other-Regular" } : size === "300x250" ? { color: { red: 200, grain: 20, blue: 30 } } : {})]);
  assert.deepEqual(summary.findings.filter(item => item.ruleId === "consistency.font").map(item => item.artboard), ["970x250"]);
  assert.deepEqual(summary.findings.filter(item => item.ruleId === "consistency.color").map(item => item.artboard), ["300x250"]);
});

test("ignores export rounding in colours and treats a size with its own design as one note", () => {
  const own = ["Completely different headline", "Unrelated body copy here", "Another separate message"];
  const shared = ["Shared headline for the tab", "Shared supporting copy line", "Shared call to action text"];
  const summary = crossSizePackage(size => (size === "728x90" ? own : shared)
    .map(copy => styled(0, copy, undefined, size === "300x600" ? { color: { red: 13, grain: 22, blue: 30 } } : {})));
  assert.ok(!summary.findings.some(item => item.ruleId === "consistency.color"));
  assert.deepEqual(summary.findings.filter(item => item.ruleId === "consistency.separate-design").map(item => item.artboard), ["728x90"]);
  assert.ok(!summary.findings.some(item => item.ruleId === "consistency.copy-missing"));
  assert.deepEqual(summary.consistency[0].separateDesignSizes, ["728x90"]);
});

test("accepts copy split over more slides but flags slides in a different order", () => {
  const first = "First message on slides", second = "Second message on slides";
  const plans = { "970x250": [first, second], "300x600": [first, second], "300x250": [second, first], "728x90": [first, "", second] };
  const rawLayers = [];
  SIZES.forEach((size, index) => {
    const base = (index + 1) * 100;
    rawLayers.push(group(base, size, -1, true), group(base + 1, "tab1", base));
    plans[size].forEach((copy, slideIndex) => {
      rawLayers.push(group(base + 10 + slideIndex * 2, `slide${slideIndex + 1}`, base + 1));
      if (copy) rawLayers.push(styled(base + 11 + slideIndex * 2, copy, base + 10 + slideIndex * 2));
    });
  });
  const summary = analyzePackage({ rawLayers }, [], "fixture.psd.zip");
  assert.deepEqual(summary.findings.filter(item => item.ruleId === "consistency.slide-order").map(item => item.artboard), ["300x250"]);
  assert.deepEqual(summary.findings.filter(item => item.ruleId === "consistency.slide-count").map(item => [item.artboard, item.severity]), [["728x90", "info"]]);
});

test("flags a placed image scaled out of proportion but not template controls", () => {
  const placed = (layerID, name, parentLayerID, transform) => ({ layerID, name, parentLayerID, layerKind: 5,
    smartObjectMore: { size: { width: 400, height: 200 }, transform } });
  const rawLayers = [
    group(1, "300x250", -1, true), group(2, "tab1", 1),
    placed(3, "hero", 2, [0, 0, 300, 0, 300, 250, 0, 250]),
    placed(4, "hero copy", 2, [0, 0, 200, 0, 200, 100, 0, 100]),
    placed(5, "playIcon", 2, [0, 0, 100, 0, 100, 100, 0, 100]),
  ];
  const stretched = analyze(rawLayers).findings.filter(item => item.ruleId === "assets.image-stretched");
  assert.equal(stretched.length, 1);
  assert.equal(stretched[0].layerId, 3);
  assert.equal(stretched[0].category, "Assets");
});

test("CTA total uses Desktop Expandable only and preserves tab and slide instances", () => {
  const rawLayers = [
    group(1, "970x546", -1, true),
    group(2, "tab1", 1), group(3, "button1", 2),
    group(4, "tab2", 1),
    group(5, "slide1", 4), group(6, "button1", 5),
    group(7, "slide2", 4), group(8, "button1", 7),
    group(9, "slide3", 4), group(10, "button1", 9),
    group(11, "slide4", 4), group(12, "button1", 11),
    group(13, "tab3", 1),
    group(14, "slide1", 13), group(15, "button1", 14),
    group(16, "slide2", 13), group(17, "button1", 16),
    group(20, "300x250", -1, true),
    group(21, "tab1", 20), group(22, "button1", 21),
  ];
  const summary = analyzePackage({ rawLayers, document: { artboards: [1, 20] } }, [], "fixture.psd.zip");
  assert.equal(summary.ctaReferenceArtboard, "970x546");
  assert.equal(summary.ctaCount, 7);
});

test("CTA total is unavailable when Desktop Expandable is absent", () => {
  const summary = analyze([group(1, "300x250", -1, true), group(2, "tab1", 1), group(3, "button1", 2)]);
  assert.equal(summary.ctaReferenceArtboard, null);
  assert.equal(summary.ctaCount, null);
});

test("requests a production review for Mobile Instream paragraph labels without claiming disappearance", () => {
  const summary = analyze([
    group(1, "master", -1, true),
    group(2, "mobile-instream", -1, true),
    group(3, "tab1", 2),
    group(4, "button1", 3),
    text(5, "DISCOVER THE DIFFERENCE", 4, "box"),
  ]);
  const finding = summary.findings.find(item => item.ruleId === "rendering.cta-mobile-label-review");
  assert.equal(finding?.severity, "info");
  assert.equal(finding?.confidence, "medium");
  assert.equal(finding?.artboard, "mobile-instream");
  assert.equal(finding?.tab, "tab1");
  assert.equal(finding?.layerId, 5);
  assert.match(finding?.evidence || "", /button1.*box/);
  assert.match(finding?.reason || "", /not proof of disappearance/);
  assert.match(finding?.suggestedFix || "", /If the label is missing in production/);
});

test("does not warn for point-text CTA labels or paragraph text outside a CTA", () => {
  const summary = analyze([
    group(1, "master", -1, true),
    group(2, "mobile-instream", -1, true),
    group(3, "tab1", 2),
    group(4, "button1", 3),
    text(5, "DISCOVER THE DIFFERENCE", 4, "paint"),
    group(6, "CanvasDesign", 3),
    text(7, "Paragraph body copy", 6, "box"),
  ]);
  assert.equal(summary.findings.some(item => item.ruleId.startsWith("rendering.cta-")), false);
});

const ctaCases = JSON.parse(readFileSync("tests/fixtures/cta-production-cases.json", "utf8")).cases;

test("working Ipsen 160x600 paragraph labels produce no CTA rendering finding", () => {
  const fixture = ctaCases.find(item => item.name === "ipsen-working-box-labels");
  assert.deepEqual(fixture.rawLayers.filter(layer => layer.textKey?.textShape?.[0]?.char?._value === "box").map(layer => layer.layerID).sort(), [215583, 224443]);
  const findings = analyze(fixture.rawLayers).findings;
  assert.equal(findings.some(finding => finding.ruleId.startsWith("rendering.cta-")), false);
  assert.equal(findings.some(finding => finding.ruleId.startsWith("structure.cta-")), false);
});

test("original Tryptry retains one scoped review and leaves the working labels clear", () => {
  const fixture = ctaCases.find(item => item.name === "tryptry-original-mobile");
  const findings = analyze(fixture.rawLayers).findings.filter(finding => finding.ruleId.startsWith("rendering.cta-") || finding.ruleId.startsWith("structure.cta-"));
  assert.equal(findings.length, 1);
  assert.equal(findings[0].ruleId, "rendering.cta-mobile-label-review");
  assert.equal(findings[0].layerId, 188168);
  assert.equal(findings[0].severity, "info");
});

test("later Tryptry reports its ignored image even when the same copy exists in another tab", () => {
  const fixture = ctaCases.find(item => item.name === "tryptry-later-mobile");
  const findings = analyze(fixture.rawLayers).findings.filter(finding => finding.ruleId.startsWith("structure.cta-") || finding.ruleId.startsWith("rendering.cta-"));
  assert.equal(findings.length, 1);
  assert.equal(findings[0].ruleId, "structure.cta-ignored-image");
  assert.equal(findings[0].layerId, 187831);
  assert.equal(findings[0].artboard, "mobile-instream");
  assert.equal(findings[0].tab, "tab1");
  assert.equal(findings[0].severity, "warning");
  assert.equal(findings[0].confidence, "high");
  assert.match(findings[0].title, /copy_new/);
  assert.match(findings[0].reason, /page 6/);
});

test("CTA image contracts preserve backgrounds, generator names and retina companions", () => {
  const valid = ["background", "background 2x", "background 2xl", "background + cta.svg", "background + cta.png8", "frame"];
  for (const name of valid) {
    const findings = analyze([group(1, "master", -1, true), group(2, "300x250", -1, true), group(3, "tab1", 2), group(4, "button1", 3), { layerID: 5, parentLayerID: 4, name, layerKind: 5 }]).findings;
    assert.equal(findings.some(finding => finding.ruleId === "structure.cta-ignored-image"), false, name);
  }
});

test("CTA checks exclude logo actions, JumpTo actions, unrelated names and excluded subtrees", () => {
  for (const name of ["button-clientLogo", "button-jump1 [tabComponent-2]", "cta", "btn1", "my button1", ".button1"]) {
    const findings = analyze([group(1, "master", -1, true), group(2, "mobile-instream", -1, true), group(3, "tab1", 2), group(4, name, 3), text(5, "Copy", 4, "box"), { layerID: 6, parentLayerID: 4, name: "artwork", layerKind: 5 }]).findings;
    assert.equal(findings.some(finding => /^(?:structure|rendering)\.cta-/.test(finding.ruleId)), false, name);
  }
  for (const owner of ["locationMap", "plugShareMap", ".excluded"]) {
    const findings = analyze([group(1, "master", -1, true), group(2, "mobile-instream", -1, true), group(3, owner, 2), group(4, "button1", 3), text(5, "Copy", 4, "box"), { layerID: 6, parentLayerID: 4, name: "pin", layerKind: 5 }]).findings;
    assert.equal(findings.some(finding => /^(?:structure|rendering)\.cta-/.test(finding.ruleId)), false, owner);
  }
});

test("text layers have arbitrary names and image-only backgrounds do not imply a missing label", () => {
  const findings = analyze([group(1, "master", -1, true), group(2, "300x250", -1, true), group(3, "tab1", 2), group(4, "button1", 3), text(5, "Arbitrary label", 4, "box"), { layerID: 6, parentLayerID: 4, name: "background", layerKind: 5 }, group(7, "button2", 3), { layerID: 8, parentLayerID: 7, name: "background", layerKind: 1 }]).findings;
  assert.equal(findings.some(finding => /^(?:structure|rendering)\.cta-/.test(finding.ruleId)), false);
});

test("does not flag a Shift+Enter break with no paragraph spacing", () => {
  const copy = text(5, "Results", 4, "box");
  copy.textKey.textKey = "First line\u0003second line\u0003third line";
  copy.textKey.paragraphStyleRange = [
    { from: 0, to: 11, paragraphStyle: { spaceAfter: { _unit: "pointsUnit", _value: 0 } } },
    { from: 11, to: 23, paragraphStyle: { impliedSpaceAfter: { _unit: "pointsUnit", _value: 0 } } },
    { from: 23, to: 34, paragraphStyle: { spaceAfter: { _unit: "pointsUnit", _value: 0 } } },
  ];
  const summary = analyze([
    group(1, "master", -1, true),
    group(2, "300x250", -1, true),
    group(3, "tab1", 2),
    group(4, "CanvasDesign", 3),
    copy,
  ]);
  assert.equal(summary.findings.some(item => item.ruleId === "rendering.shift-enter-soft-return"), false);
  assert.equal(summary.findings.some(item => item.ruleId === "copy.unsupported-control-character"), false);
});

test("warns when paragraph spacing follows a Photoshop Shift+Enter break", () => {
  const copy = text(5, "Results", 4, "box");
  copy.textKey.textKey = "First line\u0003second line";
  copy.textKey.paragraphStyleRange = [
    { from: 0, to: 11, paragraphStyle: { spaceAfter: { _value: 0 } } },
    { from: 11, to: 22, paragraphStyle: { spaceAfter: { _value: 4.5 } } },
  ];
  const summary = analyze([
    group(1, "master", -1, true),
    group(2, "300x250", -1, true),
    group(3, "tab1", 2),
    group(4, "CanvasDesign", 3),
    copy,
  ]);
  const finding = summary.findings.find(item => item.ruleId === "rendering.shift-enter-soft-return");
  assert.equal(finding?.severity, "warning");
  assert.equal(finding?.confidence, "medium");
  assert.equal(finding?.layerId, 5);
  assert.match(finding?.evidence || "", /1 Shift\+Enter break followed by nonzero paragraph spacing/);
});

test("ordinary paragraph breaks are allowed and other controls retain their generic error", () => {
  const normal = text(5, "Normal copy", 4, "box");
  normal.textKey.textKey = "First paragraph\rSecond paragraph\nThird paragraph";
  const otherControl = text(6, "Other control", 4, "box");
  otherControl.textKey.textKey = "First\u0004second";
  const summary = analyze([
    group(1, "master", -1, true),
    group(2, "300x250", -1, true),
    group(3, "tab1", 2),
    group(4, "CanvasDesign", 3),
    normal,
    otherControl,
  ]);
  assert.equal(summary.findings.some(item => item.ruleId === "rendering.shift-enter-soft-return"), false);
  assert.equal(summary.findings.filter(item => item.ruleId === "copy.unsupported-control-character").length, 1);
});

test("reports replacement characters with an exact Photoshop repair", () => {
  const layer = text(5, "Bullet copy", 3, "box");
  layer.textKey.textKey = "� Allow providers to consider available treatment options";
  const summary = analyze([
    group(1, "master", -1, true),
    group(2, "300x250", -1, true),
    group(3, "tab1", 2),
    layer,
  ]);
  const finding = summary.findings.find(item => item.ruleId === "copy.replacement-character");
  assert.equal(finding?.severity, "error");
  assert.equal(finding?.confidence, "high");
  assert.equal(finding?.layerId, 5);
  assert.match(finding?.evidence || "", /U\+FFFD/);
  assert.match(finding?.suggestedFix || "", /replace the black diamond\/question-mark symbol/);
  assert.deepEqual(finding?.highlight, { prefix: "", value: "�", suffix: "·Allow·providers·to·consider·available·tre" });
});

test("does not require disclaimer.html when the package has no ISI marker", () => {
  const summary = analyzePackage({ rawLayers: [
    group(1, "master", -1, true),
    group(2, "300x250", -1, true),
  ] }, [
    { name: "export.json" },
  ], "fixture.psd.zip");
  assert.equal(summary.findings.some(item => item.ruleId === "assets.declared-missing"), false);
});

test("requires disclaimer.html only when an ISI marker is declared", () => {
  const summary = analyzePackage({ rawLayers: [
    group(1, "master", -1, true),
    group(2, "300x250", -1, true),
    group(3, "isi", 2),
  ] }, [
    { name: "export.json" },
  ], "fixture.psd.zip");
  const finding = summary.findings.find(item => item.ruleId === "assets.isi-disclaimer-missing");
  assert.equal(finding?.severity, "error");
  assert.equal(finding.title, "Pharma package has main unit ISI, but no disclaimer.html found!");
  assert.equal(summary.findings.some(item => item.ruleId === "assets.declared-missing"), false);
});

test("preserves internal filename whitespace when matching generated assets", () => {
  const summary = analyzePackage({ rawLayers: [
    group(1, "master", -1, true),
    group(2, "300x250", -1, true),
    { layerID: 224139, parentLayerID: 2, name: "FOREHEAD  WRINKLES" },
  ] }, [
    { name: "export.json" },
    { name: "FOREHEAD  WRINKLES-224139.png", uncompressedSize: 100 },
  ], "fixture.psb.zip");
  assert.equal(summary.findings.some(item => item.ruleId === "assets.declared-missing"), false);
  assert.equal(summary.assets.find(item => item.name === "FOREHEAD  WRINKLES-224139.png")?.status, "referenced");
});

test("resolves declared PNG assets through the production -2x fallback", () => {
  const summary = analyzePackage({
    rawLayers: [group(1, "master", -1, true), group(2, "300x250", -1, true)],
    customAssets: [{ layerID: 3, fileName: "logo.png" }],
  }, [
    { name: "package/export.json" },
    { name: "package/logo-2x.png", uncompressedSize: 100 },
  ], "fixture.psd.zip");
  assert.equal(summary.findings.some(item => item.ruleId === "assets.declared-missing"), false);
  assert.equal(summary.assets.find(item => item.name === "logo-2x.png")?.status, "referenced");
});

test("matches trademark style ranges against raw Photoshop text indices", () => {
  const layer = text(5, "headline copy", 3, "box");
  layer.textKey.textKey = "FIRST LINE \rSECOND® ";
  layer.textKey.textStyleRange = [
    { from: 0, to: 18, textStyle: { baseline: { _value: "normal" } } },
    { from: 18, to: 19, textStyle: { baseline: { _value: "superScript" } } },
  ];
  const summary = analyze([
    group(1, "master", -1, true),
    group(2, "300x250", -1, true),
    group(3, "tab1", 2),
    layer,
  ]);
  assert.equal(summary.findings.some(item => item.ruleId === "typography.trademark-superscript"), false);
});

test("treats valid CTA copy as content rather than placeholder text", () => {
  const layer = text(5, "CTA label", 3, "paint");
  layer.textKey.textKey = "LEARN MORE";
  const summary = analyze([
    group(1, "master", -1, true),
    group(2, "300x250", -1, true),
    group(3, "tab1", 2),
    layer,
  ]);
  assert.equal(summary.findings.some(item => item.ruleId === "copy.default-placeholder"), false);
});

test("reports ambiguous spacing as a note rather than an issue", () => {
  const layer = text(5, "Body copy", 3, "box");
  layer.textKey.textKey = "Deliberately  spaced";
  const summary = analyze([
    group(1, "master", -1, true),
    group(2, "300x250", -1, true),
    group(3, "tab1", 2),
    layer,
  ]);
  const finding = summary.findings.find(item => item.ruleId === "copy.spacing");
  assert.equal(finding?.severity, "info");
  assert.deepEqual(finding?.highlight, { prefix: "Deliberately", value: "··", suffix: "spaced" });
});

test("treats trailing Photoshop padding as a low-priority line-end note", () => {
  const layer = text(5, "Reference copy", 3, "box");
  layer.textKey.textKey = "PBC=primary biliary cholangitis.  \r";
  const summary = analyze([
    group(1, "master", -1, true),
    group(2, "300x250", -1, true),
    group(3, "tab1", 2),
    layer,
  ]);
  const spacing = summary.findings.filter(item => item.ruleId.startsWith("copy."));
  assert.equal(spacing.length, 1);
  assert.equal(spacing[0].ruleId, "copy.line-end-spacing");
  assert.equal(spacing[0].severity, "info");
  assert.equal(spacing[0].confidence, "medium");
  assert.match(spacing[0].title, /may be intentional/);
  assert.deepEqual(spacing[0].highlight, { prefix: "PBC=primary·biliary·cholangitis.", value: "··", suffix: "↵" });
});

test("does not treat ordinary line-ending padding as an internal spacing issue", () => {
  const layer = text(5, "Title", 3, "paint");
  layer.textKey.textKey = "Impact of Fatigue  ";
  const summary = analyze([
    group(1, "master", -1, true),
    group(2, "300x250", -1, true),
    group(3, "tab1", 2),
    layer,
  ]);
  assert.equal(summary.findings.some(item => item.ruleId === "copy.spacing"), false);
  assert.equal(summary.findings.find(item => item.ruleId === "copy.line-end-spacing")?.severity, "info");
});

test("trims playlist marker syntax without normalizing asset filenames", () => {
  const summary = analyzePackage({ rawLayers: [
    group(1, "master", -1, true),
    group(2, "300x250", -1, true),
    { layerID: 3, parentLayerID: 1, name: "v1 : video1.mp4 [0]" },
  ] }, [
    { name: "export.json" },
    { name: "video1.mp4", uncompressedSize: 100 },
  ], "fixture.psd.zip");
  assert.equal(summary.findings.some(item => item.ruleId === "assets.declared-missing"), false);
  assert.equal(summary.assets.find(item => item.name === "video1.mp4")?.status, "referenced");
});

test("first views deduplicate artwork, include rollover states, poster and teaser logo, and leave video out of the limit", () => {
  const data = { rawLayers: [group(1, "master", -1, true), group(2, "300x250", -1, true), group(3, "tab1", 2), group(4, "tab2", 2),
    { layerID: 5, parentLayerID: 3, name: "normal" }, { layerID: 6, parentLayerID: 3, name: "hover", visible: false },
    { layerID: 7, parentLayerID: 4, name: "later" }], customAssets: [{ layerID: 5, fileName: "shared.png" }, { layerID: 6, fileName: "shared.png" }] };
  const assets = [{ name: "shared.png", uncompressedSize: 500 * 1024 }, { name: "later-7.png", uncompressedSize: 100000 },
    { name: "video1.mp4", uncompressedSize: 3000000 }, { name: "video1.jpg", uncompressedSize: 90000 },
    { name: "teaserLogo.png", uncompressedSize: 7000 }];
  const summary = analyzePackage(data, assets, "test.zip");
  assert.equal(summary.firstViews[0].totalBytes, 609000);
  assert.equal(summary.firstViews[0].studioTotalBytes, 3609000);
  assert.equal(summary.firstViews[0].status, "within-limit");
  assert.equal(summary.assets.find(a => a.name === "later-7.png").firstViewScopes.length, 0);
  assert.deepEqual(summary.assets.find(a => a.name === "video1.jpg").firstViewScopes, ["300x250"]);
  assert.equal(summary.assets.find(a => a.name === "video1.jpg").firstViewReason, "Primary video poster");
  assert.equal(summary.assets.find(a => a.name === "video1.jpg").firstViewBudgetExcluded, false);
  assert.deepEqual(summary.assets.find(a => a.name === "video1.mp4").firstViewScopes, ["300x250"]);
  assert.equal(summary.assets.find(a => a.name === "video1.mp4").firstViewBudgetExcluded, true);
  assert.equal(summary.assets.find(a => a.name === "teaserLogo.png").firstViewBudgetExcluded, false);
  assert.equal(summary.findings.some(f => f.ruleId === "assets.first-view-budget"), false);
  assert.equal(summary.findings.some(f => f.ruleId === "assets.primary-video-size"), false);
  assert.ok(summary.findings.some(f => f.ruleId === "assets.poster-size"));
});

test("first-view limit is Studio's 1 MB (1,048,576 bytes), reported in truncated KB as an error", () => {
  const data = { rawLayers: [group(1, "master", -1, true), group(2, "300x250", -1, true), { layerID: 3, parentLayerID: 2, name: "hero" }] };
  const atLimit = analyzePackage(data, [{ name: "hero-3.png", uncompressedSize: 1_048_576 }], "test.zip");
  const over = analyzePackage(data, [{ name: "hero-3.png", uncompressedSize: 1_048_577 }], "test.zip");
  assert.equal(atLimit.firstViews[0].status, "within-limit");
  assert.equal(atLimit.findings.some(f => f.ruleId === "assets.first-view-budget"), false);
  assert.equal(over.firstViews[0].status, "over-limit");
  const finding = over.findings.find(f => f.ruleId === "assets.first-view-budget");
  assert.equal(finding?.severity, "error");
  assert.match(finding.message, /first view assets size 1024KB exceeds 1MB limit/);
  assert.ok(over.assets.find(asset => asset.name === "hero-3.png").validationErrors.length);
});

test("reports every image set over the limit, with Studio's 1111KB arithmetic", () => {
  // Studio: images 1,107,467 + poster 7,015 + teaser logo 23,951 = 1,138,433 bytes → "1111KB".
  const summary = analyzePackage({ rawLayers: [
    group(1, "master", -1, true),
    group(2, "300x600", -1, true), group(3, "tab1", 2), { layerID: 4, parentLayerID: 3, name: "tall" },
    group(5, "428x622", -1, true), group(6, "tab1", 5), { layerID: 7, parentLayerID: 6, name: "mobile" },
    group(8, "300x250", -1, true), group(9, "tab1", 8), { layerID: 10, parentLayerID: 9, name: "small" },
  ] }, [
    { name: "tall-4.png", uncompressedSize: 1_107_467 },
    { name: "mobile-7.png", uncompressedSize: 2_024_607 },
    { name: "small-10.png", uncompressedSize: 25_707 },
    { name: "video1.mp4", uncompressedSize: 6_234_402, durationSeconds: 15 },
    { name: "video1.jpg", uncompressedSize: 7_015 },
    { name: "teaserLogo-196463.png", uncompressedSize: 23_951 },
  ], "test.zip");
  assert.deepEqual(summary.firstViews.map(view => [view.artboard, view.totalBytes, view.status]), [
    ["300x600", 1_138_433, "over-limit"], ["428x622", 2_055_573, "over-limit"], ["300x250", 56_673, "within-limit"],
  ]);
  assert.equal(summary.firstViews[0].studioTotalBytes, 7_372_835);
  const messages = summary.findings.filter(f => f.ruleId === "assets.first-view-budget").map(f => f.message);
  assert.equal(messages.length, 2);
  assert.match(messages[0], /300x600: first view assets size 1111KB exceeds 1MB limit/);
  assert.match(messages[1], /428x622: first view assets size 2007KB/);
});

test("posters count in first-view totals and enforce JPG/JPEG format and a 30 KB maximum", () => {
  const data = { rawLayers: [group(1, "master", -1, true), group(2, "300x250", -1, true)] };
  const valid = analyzePackage(data, [{ name: "video1.jpg", uncompressedSize: 30000 }], "test.zip");
  const oversized = analyzePackage(data, [{ name: "video1.jpeg", uncompressedSize: 30001 }], "test.zip");
  const wrongFormat = analyzePackage(data, [{ name: "video1.png", uncompressedSize: 100 }], "test.zip");
  assert.equal(valid.firstViews[0].totalBytes, 30000);
  assert.deepEqual(valid.assets.find(asset => asset.name === "video1.jpg").firstViewScopes, ["300x250"]);
  assert.equal(valid.assets.find(asset => asset.name === "video1.jpg").firstViewBudgetExcluded, false);
  assert.equal(valid.findings.some(f => f.ruleId === "assets.poster-size" || f.ruleId === "assets.poster-format"), false);
  assert.ok(oversized.findings.some(f => f.ruleId === "assets.poster-size"));
  assert.ok(wrongFormat.findings.some(f => f.ruleId === "assets.poster-format"));
});

test("teaser logos count per image set while shared dependencies, fonts and peel logos stay out", () => {
  const data = { rawLayers: [group(1, "master", -1, true), group(2, "300x250", -1, true), group(3, "970x250", -1, true)] };
  const summary = analyzePackage(data, [
    { name: "teaserLogo.png", uncompressedSize: 10240 },
    { name: "assets/style.css", uncompressedSize: 100 },
    { name: "fonts/brand.woff2", uncompressedSize: 200 },
    { name: "peelLogo.png", uncompressedSize: 300 },
  ], "test.zip");
  assert.deepEqual(summary.firstViews.map(v => v.totalBytes), [10240, 10240]);
  assert.ok(summary.firstViews.every(v => v.status === "within-limit"));
  assert.equal(summary.assets.find(asset => asset.name === "assets/style.css").firstViewBudgetExcluded, true);
  assert.equal(summary.assets.find(asset => asset.name === "fonts/brand.woff2").firstViewBudgetExcluded, true);
  assert.equal(summary.assets.find(asset => asset.name === "peelLogo.png").firstViewScopes.length, 0);
});

test("an oversized teaser logo is a warning only when some image set is over 1 MB", () => {
  const data = { rawLayers: [
    group(1, "master", -1, true),
    group(2, "300x250", -1, true), { layerID: 3, parentLayerID: 2, name: "small" },
    group(4, "970x250", -1, true), { layerID: 5, parentLayerID: 4, name: "large" },
  ] };
  const within = analyzePackage(data, [
    { name: "small-3.png", uncompressedSize: 1000 },
    { name: "large-5.png", uncompressedSize: 1_000_000 },
    { name: "teaserLogo.png", uncompressedSize: 15151 },
  ], "test.zip");
  assert.equal(within.findings.some(f => f.ruleId === "assets.teaser-logo-size"), false);
  assert.equal(within.assets.find(asset => asset.name === "teaserLogo.png").validationWarnings.length, 0);

  const oneSetOver = analyzePackage(data, [
    { name: "small-3.png", uncompressedSize: 1000 },
    { name: "large-5.png", uncompressedSize: 1_040_000 },
    { name: "teaserLogo.png", uncompressedSize: 15151 },
  ], "test.zip");
  assert.deepEqual(oneSetOver.firstViews.map(view => view.status), ["within-limit", "over-limit"]);
  assert.equal(oneSetOver.findings.find(f => f.ruleId === "assets.teaser-logo-size")?.severity, "warning");
  assert.ok(oneSetOver.assets.find(asset => asset.name === "teaserLogo.png").validationWarnings.includes("Teaser logo exceeds 10 KiB."));
  assert.equal(oneSetOver.assets.find(asset => asset.name === "teaserLogo.png").validationErrors.length, 1, "only the first-view error");

  const noScope = analyzePackage({ rawLayers: [] }, [{ name: "teaserLogo.png", uncompressedSize: 15151 }], "test.zip");
  assert.equal(noScope.findings.some(f => f.ruleId === "assets.teaser-logo-size"), false);
  const oversizePeel = analyzePackage(data, [{ name: "large-5.png", uncompressedSize: 1_100_000 }, { name: "peelLogo.png", uncompressedSize: 15151 }], "test.zip");
  assert.equal(oversizePeel.findings.some(f => f.ruleId === "assets.teaser-logo-size"), false);
});

test("each artboard keeps its own first-tab image set and names the Studio products that use it", () => {
  const data = { rawLayers: [
    group(1, "master", -1, true),
    group(2, "970x546", -1, true), group(3, "tab1", 2), { layerID: 4, parentLayerID: 3, name: "canonical" },
    group(5, "970x250", -1, true), group(6, "tab1", 5), { layerID: 7, parentLayerID: 6, name: "desktopOnly" },
    group(8, "300x250", -1, true), group(9, "tab1", 8), { layerID: 10, parentLayerID: 9, name: "anotherDesktopOnly" },
    group(11, "428x622", -1, true), group(12, "tab1", 11), { layerID: 13, parentLayerID: 12, name: "mobile" },
    group(14, "999x999", -1, true), group(15, "tab1", 14), { layerID: 16, parentLayerID: 15, name: "unknown" },
    group(17, "mobile-instream", -1, true), group(18, "tab1", 17), { layerID: 19, parentLayerID: 18, name: "stream" },
  ] };
  const summary = analyzePackage(data, [
    { name: "canonical-4.png", uncompressedSize: 1000 },
    { name: "desktopOnly-7.png", uncompressedSize: 2000 },
    { name: "anotherDesktopOnly-10.png", uncompressedSize: 3000 },
    { name: "mobile-13.png", uncompressedSize: 4000 },
    { name: "unknown-16.png", uncompressedSize: 5000 },
    { name: "stream-19.png", uncompressedSize: 6000 },
    { name: "teaserLogo.png", uncompressedSize: 100 },
  ], "test.zip");
  assert.deepEqual(summary.firstViews.map(view => view.totalBytes), [1100, 2100, 3100, 4100, 5100, 6100]);
  assert.deepEqual(summary.firstViews.map(view => view.products), [
    // Studio lists every Expandable size even without that banner artboard (Rhapsido: no 160x600/728x90 artboards).
    ["Desktop Expandable 970x250, 300x600, 300x250, 160x600, 728x90", "Desktop Instream", "Desktop Inread"],
    ["Desktop Inframe 970x250"],
    ["Desktop Inframe 300x250", "Mobile Inframe 300x250"],
    ["Mobile Expandable 300x250, 300x600, 320x50"],
    [],
    ["Mobile Instream", "Mobile Inread"],
  ]);
  assert.deepEqual(summary.assets.find(asset => asset.name === "canonical-4.png").firstViewScopes, ["970x546"]);
  assert.deepEqual(summary.assets.find(asset => asset.name === "desktopOnly-7.png").firstViewScopes, ["970x250"]);
  assert.deepEqual(summary.assets.find(asset => asset.name === "anotherDesktopOnly-10.png").firstViewScopes, ["300x250"]);
});

test("fonts together must stay below Studio's 1 MB font limit", () => {
  const data = { rawLayers: [group(1, "master", -1, true), group(2, "300x250", -1, true)] };
  const below = analyzePackage(data, [
    { name: "Brand-Regular.woff", uncompressedSize: 1_000_000 },
    { name: "Brand-Bold.ttf", uncompressedSize: 48_575 },
  ], "test.zip");
  assert.equal(below.findings.some(f => f.ruleId === "assets.font-total-size"), false);
  // Studio: 7 Montserrat files, 1,053,104 bytes → "Font size (1.00MB) exceeds or equals the 1MB first view limit."
  const atLimit = analyzePackage(data, [
    { name: "Brand-Regular.woff", uncompressedSize: 1_000_000 },
    { name: "fonts/Brand-Bold.otf", uncompressedSize: 48_576 },
  ], "test.zip");
  const finding = atLimit.findings.find(f => f.ruleId === "assets.font-total-size");
  assert.equal(finding?.severity, "error");
  assert.match(finding.message, /Font size \(1\.00MB\) exceeds or equals the 1MB first view limit/);
  assert.ok(atLimit.assets.find(asset => asset.name === "fonts/Brand-Bold.otf").validationErrors.length);
  assert.equal(atLimit.firstViews[0].totalBytes, 0, "fonts stay out of the first view");
});

test("files listed in the export manifest but absent from the ZIP are one blocking error", () => {
  const rawLayers = [group(1, "master", -1, true), group(2, "300x250", -1, true), group(3, "tab1", 2),
    { layerID: 4, parentLayerID: 3, name: "girl_v2", smartObject: { linked: false } }];
  const summary = analyzePackage({ rawLayers, zipFiles: ["export.log", "export.json", "girl_v2-4.png", "customfiles/", "background-31337.png", "hero.png"] }, [
    { name: "export.json" }, { name: "export.log", uncompressedSize: 10 }, { name: "hero.png", uncompressedSize: 100 },
  ], "test.zip");
  const missing = summary.findings.filter(f => f.ruleId === "assets.package-files-missing");
  assert.equal(missing.length, 1);
  assert.equal(missing[0].severity, "error");
  assert.equal(missing[0].message, "Package files are missing: girl_v2-4.png, background-31337.png");

  const inSubfolder = analyzePackage({ rawLayers, zipFiles: ["images/a.png"] }, [
    { name: "pkg/export.json" }, { name: "pkg/images/a.png", uncompressedSize: 1 },
  ], "test.zip");
  assert.equal(inSubfolder.findings.some(f => f.ruleId === "assets.package-files-missing"), false);
  const noManifest = analyzePackage({ rawLayers }, [{ name: "export.json" }], "test.zip");
  assert.equal(noManifest.findings.some(f => f.ruleId === "assets.package-files-missing"), false);
});

test("a manifest-missing file is not also reported as a missing declared asset", () => {
  const summary = analyzePackage({
    rawLayers: [group(1, "master", -1, true), group(2, "300x250", -1, true)],
    customAssets: [{ layerID: 9, fileName: "hero.png" }, { layerID: 10, fileName: "other.png" }],
    zipFiles: ["hero.png"],
  }, [{ name: "export.json" }], "test.zip");
  assert.equal(summary.findings.filter(f => f.ruleId === "assets.package-files-missing").length, 1);
  assert.deepEqual(summary.findings.filter(f => f.ruleId === "assets.declared-missing").map(f => f.message),
    ["other.png is used in the creative but is not included in this package."]);
});

test("keeps per-artboard image selection when the Desktop Expandable reference artboard is unavailable", () => {
  const data = { rawLayers: [
    group(1, "master", -1, true),
    group(2, "970x250", -1, true), group(3, "tab1", 2), { layerID: 4, parentLayerID: 3, name: "banner" },
    group(5, "300x600", -1, true), group(6, "tab1", 5), { layerID: 7, parentLayerID: 6, name: "skyscraper" },
  ] };
  const summary = analyzePackage(data, [
    { name: "banner-4.png", uncompressedSize: 1000 },
    { name: "skyscraper-7.png", uncompressedSize: 2000 },
  ], "test.zip");
  assert.deepEqual(summary.firstViews.map(view => view.totalBytes), [1000, 2000]);
  assert.deepEqual(summary.assets.find(asset => asset.name === "banner-4.png").firstViewScopes, ["970x250"]);
  assert.deepEqual(summary.assets.find(asset => asset.name === "skyscraper-7.png").firstViewScopes, ["300x600"]);
});

test("only the primary video's poster is associated with first view", () => {
  const summary = analyzePackage({ rawLayers: [
    group(1, "master", -1, true),
    group(2, "300x250", -1, true),
    { layerID: 3, parentLayerID: 1, name: "v1 : video1.mp4 [0]" },
    { layerID: 4, parentLayerID: 1, name: "v2 : video2.mp4 [0]" },
  ] }, [
    { name: "video1.mp4", uncompressedSize: 1000 },
    { name: "video1.jpg", uncompressedSize: 100 },
    { name: "video2.mp4", uncompressedSize: 2000 },
    { name: "video2.jpg", uncompressedSize: 200 },
  ], "test.zip");
  assert.deepEqual(summary.assets.find(asset => asset.name === "video1.jpg").firstViewScopes, ["300x250"]);
  assert.deepEqual(summary.assets.find(asset => asset.name === "video2.jpg").firstViewScopes, []);
  assert.equal(summary.firstViews[0].totalBytes, 100, "only the primary poster counts");
  assert.equal(summary.firstViews[0].studioTotalBytes, 1100);
});

test("resolves custom primary-video posters and excludes posters for other videos", () => {
  const summary = analyzePackage({ rawLayers: [
    group(1, "master", -1, true),
    group(2, "300x250", -1, true),
    { layerID: 3, parentLayerID: 1, name: "v1 : media/featured.mp4 [0]" },
    { layerID: 4, parentLayerID: 1, name: "v2 : media/secondary.mov [0]" },
  ] }, [
    { name: "media/featured.mp4", uncompressedSize: 1000 },
    { name: "media/featured.jpeg", uncompressedSize: 100 },
    { name: "media/secondary.mov", uncompressedSize: 2000 },
    { name: "media/secondary.jpg", uncompressedSize: 200 },
  ], "test.zip");
  assert.equal(summary.assets.find(asset => asset.name === "media/featured.jpeg").firstViewReason, "Primary video poster");
  assert.deepEqual(summary.assets.find(asset => asset.name === "media/featured.jpeg").firstViewScopes, ["300x250"]);
  assert.equal(summary.assets.find(asset => asset.name === "media/secondary.jpg").firstViewReason, "Poster for a non-primary video");
  assert.deepEqual(summary.assets.find(asset => asset.name === "media/secondary.jpg").firstViewScopes, []);
});

test("does not choose between ambiguous primary-poster files", () => {
  const summary = analyzePackage({ rawLayers: [
    group(1, "master", -1, true),
    group(2, "300x250", -1, true),
    { layerID: 3, parentLayerID: 1, name: "v1 : missing/clip.mp4 [0]" },
  ] }, [
    { name: "one/clip.jpg", uncompressedSize: 100 },
    { name: "one/clip.jpeg", uncompressedSize: 200 },
  ], "test.zip");
  assert.ok(summary.assets.filter(asset => asset.firstViewReason === "Ambiguous primary video poster")
    .every(asset => asset.firstViewScopes.includes("300x250") && asset.firstViewBudgetExcluded));
  assert.ok(summary.findings.some(finding => finding.ruleId === "assets.primary-poster-ambiguous"));
  assert.equal(summary.firstViews[0].totalBytes, 0);
});

test("duplicate ZIP paths are counted once and surfaced as a warning", () => {
  const data = { rawLayers: [
    group(1, "master", -1, true),
    group(2, "300x250", -1, true),
    group(3, "tab1", 2),
    { layerID: 4, parentLayerID: 3, name: "hero" },
  ] };
  const summary = analyzePackage(data, [
    { name: "hero-4.png", uncompressedSize: 1200 },
    { name: "hero-4.png", uncompressedSize: 9000 },
  ], "test.zip");
  assert.equal(summary.assets.filter(asset => asset.name === "hero-4.png").length, 1);
  assert.equal(summary.firstViews[0].totalBytes, 1200);
  assert.ok(summary.findings.some(finding => finding.ruleId === "assets.duplicate-path"));
});

test("primary video follows the v1 marker; no file-size rule and unreadable duration is a warning", () => {
  const summary = analyzePackage({rawLayers: [group(1, "master", -1, true), group(2, "300x250", -1, true),
    { layerID: 3, parentLayerID: 1, name: "v1 : media/long-form.mp4 [0]", duration: 60 }]},
    [{ name: "media/long-form.mp4", uncompressedSize: 30_000_000 }], "test.zip");
  assert.equal(summary.findings.some(f => /video-size$/.test(f.ruleId)), false);
  assert.equal(summary.findings.find(f => f.ruleId === "assets.primary-video-duration-unavailable")?.severity, "warning");
});

test("decimal file sizes match Finder rounding and findings can show extra precision", () => {
  assert.equal(formatBytes(2_621_440), "2.6 MB");
  assert.equal(formatBytes(2_637_387), "2.6 MB");
  assert.equal(formatBytes(2_637_387, 2), "2.64 MB");
  assert.equal(formatBytes(3_170_740), "3.2 MB");
  assert.equal(formatBytes(3_170_740, 2), "3.17 MB");
  assert.equal(formatBytes(73_409_662), "73.4 MB");
  assert.equal(formatBytes(999_999), "1 MB");
});

test("primary and CTV/OTT video duration follow Studio's 15–270.5 second rule as an error", () => {
  for (const name of ["video1.mp4", "media/video_ctvott.mp4"]) {
    for (const [durationSeconds, expected] of [[14.99, "error"], [15, null], [30.06, null], [270.5, null], [270.51, "error"]]) {
      const summary = analyzePackage({ rawLayers: [] }, [{ name, uncompressedSize: 50_000_000, durationSeconds }], "test.zip");
      const finding = summary.findings.find(f => /(?:primary|ctv-ott)-video-duration$/.test(f.ruleId));
      assert.equal(finding?.severity || null, expected, `${name} ${durationSeconds}`);
      assert.equal(summary.findings.some(f => /video-size$/.test(f.ruleId)), false);
      if (expected) assert.match(finding.title, /video duration does not match with specs!$/);
      assert.equal(summary.assets[0].validationWarnings.length, 0);
    }
  }
});

test("custom packages and other videos skip the Studio duration rule", () => {
  const custom = analyzePackage({ rawLayers: [] }, [{ name: "video1.mp4", uncompressedSize: 100, durationSeconds: 5 }], "test.zip", undefined, { isCustomPackage: true });
  assert.equal(custom.findings.some(f => f.ruleId.includes("video-duration")), false);
  const other = analyzePackage({ rawLayers: [] }, [{ name: "nested/playlist.mov", uncompressedSize: 100, durationSeconds: 400 }], "test.zip");
  assert.equal(other.findings.some(f => f.ruleId.includes("video")), false);
});

test("video summaries retain their full asset path for finding links", () => {
  const summary = analyzePackage({ rawLayers: [] }, [{ name: "media/video_ctvott.mp4", uncompressedSize: 1024 }], "test.zip");
  assert.deepEqual(summary.videos, [{ name: "video_ctvott.mp4", path: "media/video_ctvott.mp4", size: 1024 }]);
});

test("combined video budget counts all videos, including outside export folder, with inclusive maximum", () => {
  const mb = 1024 * 1024;
  const entries = [ {name: "creative/export.json"},
    {name: "creative/video1.mp4", uncompressedSize: 200 * mb, durationSeconds: 270},
    {name: "creative/video_ctvott.mp4", uncompressedSize: 200 * mb, durationSeconds: 270},
    {name: "extras/playlist.webm", uncompressedSize: 100 * mb, durationSeconds: 270},
    {name: "creative/background.png", uncompressedSize: 700 * mb} ];
  const atLimit = analyzePackage({rawLayers: []}, entries, "test.zip", 600 * mb);
  assert.equal(atLimit.findings.some(f => f.ruleId === "assets.total-video-size" || f.ruleId === "assets.package-size"), false);
  entries[3].uncompressedSize += 1;
  const over = analyzePackage({rawLayers: []}, entries, "test.zip", 600 * mb + 1);
  assert.equal(over.findings.find(f => f.ruleId === "assets.total-video-size").severity, "error");
  assert.equal(over.findings.find(f => f.ruleId === "assets.package-size").severity, "error");
  assert.equal(over.assets.filter(a => a.validationErrors.some(e => e.includes("All videos combined"))).length, 3);
});
