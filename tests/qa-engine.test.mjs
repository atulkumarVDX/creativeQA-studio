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
  const finding = summary.findings.find(item => item.ruleId === "assets.declared-missing");
  assert.match(finding?.message || "", /disclaimer\.html/);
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

test("first-view budgets deduplicate artwork, include rollover states and teaser logo, and separate video and posters", () => {
  const data = { rawLayers: [group(1, "master", -1, true), group(2, "300x250", -1, true), group(3, "tab1", 2), group(4, "tab2", 2),
    { layerID: 5, parentLayerID: 3, name: "normal" }, { layerID: 6, parentLayerID: 3, name: "hover", visible: false },
    { layerID: 7, parentLayerID: 4, name: "later" }], customAssets: [{ layerID: 5, fileName: "shared.png" }, { layerID: 6, fileName: "shared.png" }] };
  const assets = [{ name: "shared.png", uncompressedSize: 500 * 1024 }, { name: "later-7.png", uncompressedSize: 100000 },
    { name: "video1.mp4", uncompressedSize: 3000000 }, { name: "video1.jpg", uncompressedSize: 90000 },
    { name: "teaserLogo.png", uncompressedSize: 7000 }];
  const summary = analyzePackage(data, assets, "test.zip");
  assert.equal(summary.firstViews[0].totalBytes, 519000);
  assert.equal(summary.firstViews[0].status, "over-limit");
  assert.equal(summary.assets.find(a => a.name === "later-7.png").firstViewScopes.length, 0);
  assert.deepEqual(summary.assets.find(a => a.name === "video1.jpg").firstViewScopes, ["300x250"]);
  assert.equal(summary.assets.find(a => a.name === "video1.jpg").firstViewReason, "Primary video poster");
  assert.equal(summary.assets.find(a => a.name === "video1.jpg").firstViewBudgetExcluded, true);
  assert.deepEqual(summary.assets.find(a => a.name === "video1.mp4").firstViewScopes, ["300x250"]);
  assert.equal(summary.assets.find(a => a.name === "video1.mp4").firstViewBudgetExcluded, true);
  assert.equal(summary.assets.find(a => a.name === "teaserLogo.png").firstViewBudgetExcluded, false);
  assert.ok(summary.assets.find(a => a.name === "video1.mp4").validationWarnings.length);
  assert.ok(summary.assets.find(a => a.name === "shared.png").validationWarnings.length);
  assert.ok(summary.findings.filter(f => f.ruleId === "assets.first-view-budget").every(f => f.severity === "warning"));
  assert.ok(summary.findings.some(f => f.ruleId === "assets.primary-video-size"));
  assert.ok(summary.findings.some(f => f.ruleId === "assets.first-view-budget"));
  assert.ok(summary.findings.some(f => f.ruleId === "assets.poster-size"));
});

test("first-view budget uses a strict decimal 500 KB boundary", () => {
  const data = { rawLayers: [group(1, "master", -1, true), group(2, "300x250", -1, true), { layerID: 3, parentLayerID: 2, name: "hero" }] };
  const below = analyzePackage(data, [{ name: "hero-3.png", uncompressedSize: 499999 }], "test.zip");
  const atLimit = analyzePackage(data, [{ name: "hero-3.png", uncompressedSize: 500000 }], "test.zip");
  assert.equal(below.firstViews[0].status, "review");
  assert.equal(atLimit.firstViews[0].status, "over-limit");
  assert.ok(atLimit.findings.some(f => f.ruleId === "assets.first-view-budget" && f.message.includes("500000 bytes")));
});

test("posters are separate from first-view totals and enforce JPG/JPEG format and a 30 KB maximum", () => {
  const data = { rawLayers: [group(1, "master", -1, true), group(2, "300x250", -1, true)] };
  const valid = analyzePackage(data, [{ name: "video1.jpg", uncompressedSize: 30000 }], "test.zip");
  const oversized = analyzePackage(data, [{ name: "video1.jpeg", uncompressedSize: 30001 }], "test.zip");
  const wrongFormat = analyzePackage(data, [{ name: "video1.png", uncompressedSize: 100 }], "test.zip");
  assert.equal(valid.firstViews[0].totalBytes, 0);
  assert.deepEqual(valid.assets.find(asset => asset.name === "video1.jpg").firstViewScopes, ["300x250"]);
  assert.equal(valid.assets.find(asset => asset.name === "video1.jpg").firstViewBudgetExcluded, true);
  assert.equal(valid.findings.some(f => f.ruleId === "assets.poster-size" || f.ruleId === "assets.poster-format"), false);
  assert.ok(oversized.findings.some(f => f.ruleId === "assets.poster-size"));
  assert.ok(wrongFormat.findings.some(f => f.ruleId === "assets.poster-format"));
});

test("teaser logos count per size while shared dependencies and fonts stay separate", () => {
  const data = { rawLayers: [group(1, "master", -1, true), group(2, "300x250", -1, true), group(3, "970x250", -1, true)] };
  const summary = analyzePackage(data, [
    { name: "teaserLogo.png", uncompressedSize: 10240 },
    { name: "assets/style.css", uncompressedSize: 100 },
    { name: "fonts/brand.woff2", uncompressedSize: 200 },
    { name: "peelLogo.png", uncompressedSize: 300 },
  ], "test.zip");
  assert.deepEqual(summary.firstViews.map(v => v.totalBytes), [10240, 10240]);
  assert.ok(summary.firstViews.every(v => v.status === "review"));
  assert.equal(summary.assets.find(asset => asset.name === "assets/style.css").firstViewBudgetExcluded, true);
  assert.equal(summary.assets.find(asset => asset.name === "fonts/brand.woff2").firstViewBudgetExcluded, true);
  assert.equal(summary.assets.find(asset => asset.name === "peelLogo.png").firstViewScopes.length, 0);
  assert.equal(summary.findings.some(f => f.ruleId === "assets.teaser-logo-size"), false);
  const oversize = analyzePackage(data, [{ name: "teaserLogo.png", uncompressedSize: 10241 }], "test.zip");
  assert.ok(oversize.findings.some(f => f.ruleId === "assets.teaser-logo-size"));
  const oversizePeel = analyzePackage(data, [{ name: "peelLogo.png", uncompressedSize: 15151 }], "test.zip");
  assert.equal(oversizePeel.findings.some(f => f.ruleId === "assets.teaser-logo-size"), false);
});

test("oversized teaser logos are warnings only when every first-view total is below 500 KB", () => {
  const data = { rawLayers: [
    group(1, "master", -1, true),
    group(2, "300x250", -1, true),
    { layerID: 3, parentLayerID: 2, name: "hero" },
  ] };
  const belowLimit = analyzePackage(data, [
    { name: "hero-3.png", uncompressedSize: 1000 },
    { name: "teaserLogo.png", uncompressedSize: 15151 },
  ], "test.zip");
  const warning = belowLimit.findings.find(f => f.ruleId === "assets.teaser-logo-size");
  assert.equal(belowLimit.firstViews[0].totalBytes, 16151);
  assert.equal(warning?.severity, "warning");
  assert.ok(belowLimit.assets.find(asset => asset.name === "teaserLogo.png").validationWarnings.includes("Teaser logo exceeds 10 KiB."));
  assert.equal(belowLimit.assets.find(asset => asset.name === "teaserLogo.png").validationErrors.length, 0);

  const atLimit = analyzePackage(data, [
    { name: "hero-3.png", uncompressedSize: 489759 },
    { name: "teaserLogo.png", uncompressedSize: 10241 },
  ], "test.zip");
  const error = atLimit.findings.find(f => f.ruleId === "assets.teaser-logo-size");
  assert.equal(atLimit.firstViews[0].totalBytes, 500000);
  assert.equal(error?.severity, "error");
  assert.ok(atLimit.assets.find(asset => asset.name === "teaserLogo.png").validationErrors.includes("Teaser logo exceeds 10 KiB."));

  const oneSizeOver = analyzePackage({ rawLayers: [
    group(1, "master", -1, true),
    group(2, "300x250", -1, true),
    { layerID: 3, parentLayerID: 2, name: "small" },
    group(4, "970x250", -1, true),
    { layerID: 5, parentLayerID: 4, name: "large" },
  ] }, [
    { name: "small-3.png", uncompressedSize: 1000 },
    { name: "large-5.png", uncompressedSize: 489760 },
    { name: "teaserLogo.png", uncompressedSize: 10241 },
  ], "test.zip");
  assert.deepEqual(oneSizeOver.firstViews.map(view => view.status), ["review", "over-limit"]);
  assert.equal(oneSizeOver.findings.find(f => f.ruleId === "assets.teaser-logo-size")?.severity, "error");

  const noScope = analyzePackage({ rawLayers: [] }, [
    { name: "teaserLogo.png", uncompressedSize: 15151 },
  ], "test.zip");
  assert.equal(noScope.findings.find(f => f.ruleId === "assets.teaser-logo-size")?.severity, "error");
});

test("Desktop Expandable sizes reuse the 970x546 first-view image set without changing mobile or unknown sizes", () => {
  const data = { rawLayers: [
    group(1, "master", -1, true),
    group(2, "970x546", -1, true), group(3, "tab1", 2), { layerID: 4, parentLayerID: 3, name: "canonical" },
    group(5, "970x250", -1, true), group(6, "tab1", 5), { layerID: 7, parentLayerID: 6, name: "desktopOnly" },
    group(8, "300x250", -1, true), group(9, "tab1", 8), { layerID: 10, parentLayerID: 9, name: "anotherDesktopOnly" },
    group(11, "428x622", -1, true), group(12, "tab1", 11), { layerID: 13, parentLayerID: 12, name: "mobile" },
    group(14, "999x999", -1, true), group(15, "tab1", 14), { layerID: 16, parentLayerID: 15, name: "unknown" },
  ] };
  const summary = analyzePackage(data, [
    { name: "canonical-4.png", uncompressedSize: 1000 },
    { name: "desktopOnly-7.png", uncompressedSize: 2000 },
    { name: "anotherDesktopOnly-10.png", uncompressedSize: 3000 },
    { name: "mobile-13.png", uncompressedSize: 4000 },
    { name: "unknown-16.png", uncompressedSize: 5000 },
    { name: "teaserLogo.png", uncompressedSize: 100 },
  ], "test.zip");
  assert.deepEqual(summary.firstViews.map(view => view.totalBytes), [1100, 1100, 1100, 4100, 5100]);
  assert.deepEqual(summary.assets.find(asset => asset.name === "canonical-4.png").firstViewScopes,
    ["970x546", "970x250", "300x250"]);
  assert.equal(summary.assets.find(asset => asset.name === "desktopOnly-7.png").firstViewScopes.length, 0);
  assert.equal(summary.assets.find(asset => asset.name === "anotherDesktopOnly-10.png").firstViewScopes.length, 0);
  assert.deepEqual(summary.assets.find(asset => asset.name === "mobile-13.png").firstViewScopes, ["428x622"]);
  assert.deepEqual(summary.assets.find(asset => asset.name === "unknown-16.png").firstViewScopes, ["999x999"]);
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
  assert.equal(summary.firstViews[0].totalBytes, 0);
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

test("primary video size follows the v1 marker without a 30-second duration failure", () => {
  const summary = analyzePackage({rawLayers: [group(1, "master", -1, true), group(2, "300x250", -1, true),
    { layerID: 3, parentLayerID: 1, name: "v1 : media/long-form.mp4 [0]", duration: 60 }]},
    [{ name: "media/long-form.mp4", uncompressedSize: 2621441 }], "test.zip");
  assert.ok(summary.findings.some(f => f.ruleId === "assets.primary-video-size"));
  assert.ok(summary.findings.some(f => f.ruleId === "assets.primary-video-duration-unavailable"));
});

test("video size findings state exact ZIP-uncompressed bytes at the 2.5 MiB boundary", () => {
  const atLimit = analyzePackage({ rawLayers: [] },
    [{ name: "video1.mp4", uncompressedSize: 2_621_440, durationSeconds: 15 }], "test.zip");
  assert.equal(atLimit.findings.some(item => item.ruleId === "assets.primary-video-size"), false);
  assert.equal(atLimit.findings.some(item => item.ruleId === "assets.primary-video-duration-unavailable"), false);

  const overLimit = analyzePackage({ rawLayers: [] },
    [{ name: "video1.mp4", uncompressedSize: 2_621_441, durationSeconds: 15 }], "test.zip");
  const finding = overLimit.findings.find(item => item.ruleId === "assets.primary-video-size");
  assert.equal(finding.title, "Video exceeds the 2.5 MB limit. Please choose a smaller file.");
  assert.equal(finding.message, "video1.mp4: 2621441 bytes; maximum 2621440 bytes.");

  const reportedVideo = analyzePackage({ rawLayers: [] },
    [{ name: "video1.mp4", uncompressedSize: 3_102_742, durationSeconds: 38.471771 }], "test.zip");
  assert.equal(reportedVideo.findings.find(item => item.ruleId === "assets.primary-video-size").message,
    "video1.mp4: 3102742 bytes; maximum 2621440 bytes.");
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

test("video duration boundaries tolerate 30-second timestamp rounding and keep 270-second escalation strict", () => {
  for (const [durationSeconds, expected] of [[30, null], [30.03, null], [30.05, null], [30.051, "warning"], [270, "warning"], [270.01, "error"]]) {
    const summary = analyzePackage({rawLayers: []}, [{name: "video1.mp4", uncompressedSize: 2621441, durationSeconds}], "test.zip");
    assert.equal(summary.findings.find(f => f.ruleId === "assets.primary-video-duration")?.severity || null, expected);
    assert.equal(summary.findings.find(f => f.ruleId === "assets.primary-video-size").severity, "warning");
    const asset = summary.assets[0];
    assert.equal(asset.validationErrors.length, expected === "error" ? 1 : 0);
    assert.ok(asset.validationWarnings.length);
  }
});

test("the dedicated CTV/OTT video is excluded from the 2.5 MiB limit but keeps duration validation", () => {
  const summary = analyzePackage({ rawLayers: [] }, [{ name: "media/video_ctvott.mp4", uncompressedSize: 2621441, durationSeconds: 30.06 }], "test.zip");
  const asset = summary.assets[0];
  assert.equal(asset.validationWarnings.includes("Video exceeds the 2.5 MB limit. Please choose a smaller file."), false);
  assert.ok(asset.validationWarnings.includes("CTV/OTT video exceeds 30 seconds; confirm long-form handling."));
  assert.equal(summary.findings.some(finding => finding.ruleId === "assets.ctv-ott-video-size"), false);
  assert.equal(summary.findings.find(finding => finding.ruleId === "assets.ctv-ott-video-duration")?.severity, "warning");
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

test("secondary video duration over 4:30 requires AdEx escalation in Findings and Assets", () => {
  const summary = analyzePackage({rawLayers: []}, [{name: "nested/playlist.mov", uncompressedSize: 100, durationSeconds: 270.001}], "test.zip");
  const finding = summary.findings.find(f => f.ruleId === "assets.video-duration");
  assert.equal(finding.severity, "error");
  assert.match(finding.suggestedFix, /AdEx/);
  assert.ok(summary.assets[0].validationErrors.some(e => /AdEx/.test(e)));
});
