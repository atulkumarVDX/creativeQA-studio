import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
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

const { componentTypeOf, DYNAMIC_COMPONENTS, COMPONENT_LABEL } = load("lib/qa-engine/component-names.ts");
const { buildLayerIndex } = load("features/component-inspector/describe-layer.ts");
const { describeComponent, componentsInView } = load("features/component-inspector/describe-component.ts");
const { buildPreviewControlsBridge } = load("features/ux-prototype/preview-controls-bridge.ts");
const read = file => readFileSync(file, "utf8");

test("component names resolve to one canonical type, with or without a suffix", () => {
  assert.equal(componentTypeOf("dotterGallery"), "dotterGallery");
  assert.equal(componentTypeOf("DotterGallery_2"), "dotterGallery");
  assert.equal(componentTypeOf("locationMap 1"), "locationMap");
  assert.equal(componentTypeOf("button1"), null);
  for (const type of DYNAMIC_COMPONENTS) assert.ok(COMPONENT_LABEL[type], `${type} has a label`);
});

function layers() {
  return buildLayerIndex([
    { layerID: 1, name: "970x546", artboard: {} },
    { layerID: 2, name: "dotterGallery", parentLayerID: 1 },
    { layerID: 3, name: "slide1", parentLayerID: 2 },
    { layerID: 4, name: "slide2", parentLayerID: 2 },
    { layerID: 5, name: "arrows", parentLayerID: 2 },
    { layerID: 6, name: "left", parentLayerID: 5 },
    { layerID: 7, name: "headline", parentLayerID: 3 },
    { layerID: 10, name: "300x600", artboard: {} },
    { layerID: 11, name: "dotterGallery", parentLayerID: 10 },
    { layerID: 20, name: "logo", parentLayerID: 1 },
  ]);
}

test("describeComponent finds the nearest component and where else it appears", () => {
  const component = describeComponent(layers(), 7);
  assert.equal(component.layerId, 2);
  assert.equal(component.type, "dotterGallery");
  assert.equal(component.dynamic, true);
  assert.equal(component.artboard, "970x546");
  assert.deepEqual(component.sizes, ["300x600", "970x546"]);
  assert.equal(component.stateCount, 2);
  assert.deepEqual(component.controls, ["arrows", "left"]);
  assert.deepEqual(component.path, ["dotterGallery"]);
  assert.equal(component.dataSource, "dotter");
  assert.deepEqual(component.layerIds.sort((a, b) => a - b), [2, 3, 4, 5, 6, 7]);
});

test("an rmGallery with a Dotter product template takes Dotter data; a plain one does not", () => {
  const index = buildLayerIndex([
    { layerID: 1, name: "970x546", artboard: {} },
    { layerID: 2, name: "rmGallery1", parentLayerID: 1 },
    { layerID: 3, name: "slide1", parentLayerID: 2 },
    { layerID: 4, name: "productTemplate", parentLayerID: 3 },
    { layerID: 5, name: "rmGallery2", parentLayerID: 1 },
    { layerID: 6, name: "slide1", parentLayerID: 5 },
  ]);
  assert.equal(describeComponent(index, 4).dataSource, "dotter");
  assert.equal(describeComponent(index, 4).dynamic, true);
  assert.equal(describeComponent(index, 6).dataSource, null);
  assert.equal(describeComponent(index, 6).dynamic, false);
});

test("describeComponent returns null outside a component or for unknown layers", () => {
  assert.equal(describeComponent(layers(), 20), null);
  assert.equal(describeComponent(layers(), 999), null);
});

test("componentsInView lists the components of one size and tab, dynamic ones first", () => {
  const index = buildLayerIndex([
    { layerID: 1, name: "970x546", artboard: {} },
    { layerID: 2, name: "tabComponent", parentLayerID: 1 },
    { layerID: 3, name: "tab1", parentLayerID: 2 },
    { layerID: 4, name: "videoComponent", parentLayerID: 3 },
    { layerID: 5, name: "tab3", parentLayerID: 2 },
    { layerID: 6, name: "rmGallery1", parentLayerID: 5 },
    { layerID: 7, name: "locationMap", parentLayerID: 5 },
    { layerID: 8, name: "countdown", parentLayerID: 1 },
    { layerID: 10, name: "300x600", artboard: {} },
    { layerID: 11, name: "locationMap", parentLayerID: 10 },
  ]);
  assert.deepEqual(componentsInView(index, "970x546", "tab3").map(item => item.name), ["locationMap", "rmGallery1", "countdown"]);
  assert.deepEqual(componentsInView(index, "970x546", "tab1").map(item => item.name), ["videoComponent", "countdown"]);
  assert.deepEqual(componentsInView(index, "300x600", "tab1").map(item => item.layerId), [11]);
  assert.equal(componentsInView(index, "728x90", "tab1").length, 0);
});

test("the controls bridge parses and keeps the structure QA rows visible", () => {
  const source = buildPreviewControlsBridge("turbo-qa-preview-test");
  const script = source.slice(source.indexOf("<script>") + 8, source.lastIndexOf("</script>"));
  assert.doesNotThrow(() => new Function(script));
  assert.match(source, /turbo-qa-preview-test/);
  const hidden = source.match(/<style[^>]*>([^<]*)<\/style>/)[1];
  assert.match(hidden, /#controlPanel/);
  assert.doesNotMatch(hidden, /structureQA|kerningRow|stageWrap/);
  assert.match(source, /\.cp-artboard-label/, "names the state next to each ad's size label");
  assert.doesNotMatch(read("features/ux-prototype/main-unit-toolbar.tsx"), /className="p-muted" aria-live/, "no visible state text on the toolbar");
  assert.match(source, /tqa-proto-hint/, "writes the hint under the ad");
  for (const action of ["set-mode", "select-size", "toggle-size", "all-sizes", "select-tab", "select-slide", "set-hint", "run-audit", "dotter-upload", "dotter-reset"]) {
    assert.match(source, new RegExp(`"${action}"`), `handles ${action}`);
  }
});

test("the prototype is a separate page and the app shell is unchanged", () => {
  assert.match(read("prototype.html"), /prototype-main\.tsx/);
  assert.match(read("index.html"), /\.\/main\.tsx/);
  assert.match(read("vite.config.ts"), /prototype\.html/);
  assert.doesNotMatch(read("app/page.tsx"), /ux-prototype/);
  const app = read("features/ux-prototype/prototype-app.tsx");
  assert.match(app, /useStudioSession\(\{ extraBridgeSource: CONTROLS_BRIDGE \}\)/);
});

test("the prototype app menu holds the package-wide actions", () => {
  const header = read("features/ux-prototype/prototype-header.tsx");
  for (const label of ["Download report", "Screenshots and review PDF", "Run layout audit", "Replace ZIP…", "Report feedback"]) {
    assert.ok(header.includes(label), `menu has ${label}`);
  }
});

test("dynamic data upload sits in the Component tab for Dotter-fed components", () => {
  const pane = read("features/ux-prototype/component-info-pane.tsx");
  assert.match(pane, /component\.dataSource === "dotter"/);
  assert.match(pane, /dotter-upload/);
  assert.match(pane, /componentsInView\(/, "selects the component on the current tab automatically");
  assert.match(pane, /not available in the preview yet/);
});

test("the review panel collapses, labels its buttons, and shows shortcuts only on Issues", () => {
  const panel = read("features/ux-prototype/prototype-side-panel.tsx");
  assert.match(panel, /Collapse review panel/);
  assert.match(panel, /Pins: \{state\.showPins \? "On" : "Off"\}/);
  assert.match(panel, /trigger="label"/);
  assert.match(panel, /tab === "issues" && <p className="p-side-foot">/);
});

test("the package summary counts unique components, not every size's copy", async () => {
  const engine = read("lib/qa-engine.ts");
  assert.match(engine, /unique: componentNames\.get\(name\)\?\.size/);
  // The Overview card lists components in the Package at a glance rows.
  assert.match(read("features/ux-prototype/package-glance.tsx"), /item\.unique/);
});

test("Overview cards show each creative's own output (option A)", () => {
  const bridge = read("features/ux-prototype/preview-controls-bridge.ts");
  assert.match(bridge, /action === "snapshot"/);
  assert.match(bridge, /type: "tqa:proto-snapshot"/);
  // The renderer's scale is lifted on html-to-image's copy only; the ad on screen never moves.
  assert.match(bridge, /style: \{ transform: "none" \}/);
  assert.doesNotMatch(bridge.slice(bridge.indexOf("async function snapshot")), /stage\.style\.transform =/);

  // The still is taken from a second preview shown in the card, so it is ready on Overview.
  const hook = read("features/ux-prototype/use-main-unit-thumbnail.ts");
  assert.match(hook, /MAX_ATTEMPTS = 3/);
  assert.match(hook, /createPreviewPackageDelivery/);
  assert.match(hook, /type: "tqa:set-playback-active", active: false/);
  assert.match(hook, /type: "tqa:select-size"/);
  assert.match(hook, /action: "snapshot"/);
  assert.match(hook, /result && result\.key === key \? result\.snapshot : null/);
  assert.ok(!existsSync("features/ux-prototype/use-main-unit-snapshot.ts"), "the capture-on-first-visit hook is gone");

  const app = read("features/ux-prototype/prototype-app.tsx");
  assert.match(app, /toLowerCase\(\) === "970x546"/);

  const thumbs = read("features/ux-prototype/overview-thumbnails.tsx");
  assert.match(thumbs, /<iframe key=\{frameKey\} ref=\{frameRef\}/);
  assert.match(thumbs, /className="p-thumb-backdrop"/);
  assert.match(thumbs, /<TeaserStill size=\{size\}/);
  const css = read("features/ux-prototype/prototype.css");
  assert.match(css, /\.p-thumb-backdrop \{[^}]*filter: blur\(24px\); transform: scale\(1\.14\)/);

  const teaser = read("components/teaser-preview.tsx");
  assert.match(teaser, /autoPlay=\{!still\}/);
  assert.match(teaser, /export function TeaserStill/);

  const overview = read("features/ux-prototype/prototype-overview.tsx");
  assert.match(overview, /<MainUnitThumb thumbnail=\{thumbnail\}/);
  assert.match(overview, /<TeaserThumb artboards=/);
  assert.match(overview, /<BlurredStill src=\{snapshot\.dataUrl\} dim \/>/);
  assert.match(overview, /src=\{`\$\{video\}#t=0\.1`\}/);
});
