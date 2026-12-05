import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import ts from "typescript";

const loaded = new Map();
function load(specifier) {
  const path = specifier.startsWith("@/") ? specifier.slice(2) : specifier;
  if (loaded.has(path)) return loaded.get(path).exports;
  const module = { exports: {} };
  loaded.set(path, module);
  const file = path.endsWith(".ts") ? path : `${path}.ts`;
  const output = ts.transpileModule(readFileSync(file, "utf8"), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 } }).outputText;
  new Function("exports", "module", "require", output)(module.exports, module, load);
  return module.exports;
}

const { buildIssues } = load("features/findings/issue-model.ts");
const { numberIssues, issuesInView, buildIssuePins, pinLabel, pinKeysOf, issueTarget, stateLabel, isCurrentState } = load("features/findings/issue-pins.ts");
const { stepIssue, nextOpenIssue } = load("features/findings/review-queue.ts");
const { buildLayerIndex, describeLayer } = load("features/component-inspector/describe-layer.ts");
const { buildIssuePinBridgeSource } = load("features/preview-bridge/issue-pin-bridge.ts");
const { buildPreviewBridgeScript } = load("features/preview-bridge/preview-document.ts");

const SIZES = ["970x546", "300x600", "728x90"];
let sequence = 0;
const finding = overrides => ({
  id: `f${sequence += 1}`, ruleId: "consistency.copy-variant", severity: "warning", confidence: "high",
  title: "Wording differs", message: "m", category: "Consistency", suggestedFix: "fix", reason: "why", ...overrides,
});
const compare = (sizes = SIZES.map(size => size.toLowerCase()), tab = "tab1") => ({ mode: "compare", sizes, tab, slide: "" });

function fixture() {
  return buildIssues([
    finding({ severity: "error", title: "Dose differs", issueKey: "dose", artboard: "300x600", tab: "tab3", layerId: 11 }),
    finding({ severity: "error", title: "Dose differs", issueKey: "dose", artboard: "728x90", tab: "tab3", layerId: 21 }),
    finding({ title: "CTA colour differs", ruleId: "consistency.color", issueKey: "cta", artboard: "728x90", tab: "tab1", layerId: 21 }),
    finding({ title: "Font differs", ruleId: "consistency.font", issueKey: "font", artboard: "300x600", tab: "tab1", layerId: 12 }),
    finding({ title: "Video over 2.5 MB", ruleId: "assets.video-size", issueKey: "video" }),
    finding({ severity: "info", title: "Slide count", ruleId: "consistency.slide-count", issueKey: "slides", artboard: "970x546", layerId: 31 }),
  ], SIZES);
}

test("numbers only Must fix and Check issues, in list order", () => {
  const numbered = numberIssues(fixture());
  assert.deepEqual(numbered.map(issue => [issue.number, issue.title]), [
    [1, "Dose differs"], [2, "CTA colour differs"], [3, "Font differs"], [4, "Video over 2.5 MB"],
  ]);
});

test("Compare keeps package-level issues; Single view keeps only its size", () => {
  const numbered = numberIssues(fixture());
  assert.equal(issuesInView(numbered, compare()).length, 4);
  assert.equal(issuesInView(numbered, null).length, 4, "no view yet shows everything");
  const single = issuesInView(numbered, { mode: "single", sizes: ["300x600"], tab: "tab1", slide: "" });
  assert.deepEqual(single.map(issue => issue.title), ["Dose differs", "Font differs"]);
  const subset = issuesInView(numbered, compare(["970x546"]));
  assert.deepEqual(subset.map(issue => issue.title), ["Video over 2.5 MB"], "a Compare subset keeps package issues only when no size matches");
});

test("issues on one element share one pin with the most serious severity", () => {
  const numbered = numberIssues(fixture());
  const pins = buildIssuePins(numbered, compare(), {});
  const shared = pins.find(pin => pin.key === "728x90|21");
  assert.deepEqual(shared.numbers, [1, 2]);
  assert.equal(shared.severity, "error");
  assert.equal(pinLabel(shared), "1 +1");
  assert.equal(pinLabel(pins.find(pin => pin.key === "300x600|12")), "3");
  assert.ok(!pins.some(pin => pin.issueIds.includes(numbered[3].id)), "package-level issues have no pin");
  const reviewed = buildIssuePins(numbered, compare(), { [numbered[0].id]: "intentional", [numbered[1].id]: "to-designer" });
  assert.equal(reviewed.find(pin => pin.key === "728x90|21").reviewed, true);
  assert.equal(reviewed.find(pin => pin.key === "300x600|11").reviewed, true);
  assert.equal(reviewed.find(pin => pin.key === "300x600|12").reviewed, false);
});

test("Single view pins only the size on screen", () => {
  const numbered = numberIssues(fixture());
  const view = { mode: "single", sizes: ["728x90"], tab: "tab1", slide: "" };
  assert.deepEqual(buildIssuePins(numbered, view, {}).map(pin => pin.key), ["728x90|21"]);
  assert.deepEqual(pinKeysOf(numbered[0], view), ["728x90|21"]);
});

test("an issue's target prefers the current tab, and labels its state", () => {
  const issues = buildIssues([
    finding({ issueKey: "x", artboard: "300x600", tab: "tab2", slide: "slide2", layerId: 1 }),
    finding({ issueKey: "x", artboard: "728x90", tab: "tab1", layerId: 2 }),
  ], SIZES);
  const [issue] = numberIssues(issues);
  assert.equal(issueTarget(issue, compare(undefined, "tab1")).layerId, 2);
  assert.equal(issueTarget(issue, { mode: "single", sizes: ["300x600"], tab: "tab1", slide: "" }).layerId, 1);
  assert.equal(stateLabel({ tab: "tab2", slide: "slide2" }), "Tab 2 · Slide 2");
  assert.equal(stateLabel({}), "Show");
  const view = { mode: "compare", sizes: [], tab: "tab2", slide: "slide2" };
  assert.equal(isCurrentState({ tab: "Tab2", slide: "slide2" }, view), true);
  assert.equal(isCurrentState({ tab: "tab2" }, view), true, "no slide means any slide");
  assert.equal(isCurrentState({ tab: "tab2", slide: "slide1" }, view), false);
  assert.equal(isCurrentState({ tab: "tab1" }, view), false);
});

test("J/K steps through the list and a mark moves to the next open issue", () => {
  const list = [{ id: "a" }, { id: "b" }, { id: "c" }];
  assert.equal(stepIssue(list, null, 1), "a");
  assert.equal(stepIssue(list, null, -1), "c");
  assert.equal(stepIssue(list, "c", 1), "c");
  assert.equal(stepIssue(list, "b", -1), "a");
  assert.equal(stepIssue([], null, 1), null);
  assert.equal(nextOpenIssue(list, { a: "intentional", b: "intentional" }, "b"), "c");
  assert.equal(nextOpenIssue(list, { c: "to-designer", a: "intentional" }, "c"), "b", "wraps to the start");
  assert.equal(nextOpenIssue(list, { a: "intentional", b: "intentional", c: "intentional" }, "c"), null);
});

test("describes a text layer with its artboard-relative box, font and Turbo role", () => {
  const index = buildLayerIndex([
    { layerID: 1, name: "300x600", artboard: {}, bounds: { left: { _value: 1000 }, top: { _value: 200 }, width: { _value: 300 }, height: { _value: 600 } } },
    { layerID: 2, name: "button1", parentLayerID: 1, layerSection: { _value: "layerSectionStart" } },
    { layerID: 3, name: "Learn more", parentLayerID: 2, layerKind: 3, opacity: 128,
      boundsNoEffects: { left: { _value: 1040 }, top: { _value: 700 }, width: { _value: 120 }, height: { _value: 30 } },
      textKey: { textKey: "Learn more", textStyleRange: [{ from: 0, to: 10, textStyle: { fontPostScriptName: "Brand-Bold", impliedFontSize: { _value: 14.04 }, color: { red: 255, grain: 255, blue: 255 } } }] } },
  ]);
  const layer = describeLayer(index, 3);
  assert.equal(layer.kind, "Text");
  assert.equal(layer.role, "CTA button");
  assert.equal(layer.artboard, "300x600");
  assert.deepEqual(layer.path, ["300x600", "button1", "Learn more"]);
  assert.deepEqual(layer.box, { x: 40, y: 500, width: 120, height: 30 });
  assert.equal(layer.opacityPercent, 50);
  assert.deepEqual(layer.text, { copy: "Learn more", font: "Brand-Bold", sizePx: 14, color: "#FFFFFF", caps: "" });
  assert.equal(describeLayer(index, 2).kind, "Group");
  assert.equal(describeLayer(index, 99), null);
  assert.equal(buildLayerIndex(undefined).size, 0);
});

test("the pin bridge parses, finds layers by rendered id and never changes package data", () => {
  const source = buildIssuePinBridgeSource();
  assert.doesNotThrow(() => new Function(source.replace("startIssuePins();", "")));
  assert.match(source, /data-structure-layer-id/);
  assert.match(source, /tqa:view-state/);
  assert.match(source, /tqa:pin-select/);
  assert.match(source, /tqa:inspect-layer/);
  assert.match(source, /elementFromPoint/, "pins under preview chrome are hidden");
  assert.match(source, /if \(pinState\.visible\) targets\.forEach/, "hiding markers also removes the selected element's outline");
  assert.doesNotMatch(source, /fileInputZip|export\.json/);
  const script = buildPreviewBridgeScript("token-x");
  assert.match(script, /if \(handleIssuePinMessage\(event\.data\)\) return;/);
  assert.doesNotMatch(script, /__TQA_BRIDGE_TOKEN__/);
});
