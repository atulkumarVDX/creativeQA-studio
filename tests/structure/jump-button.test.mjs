import test from "node:test";
import assert from "node:assert/strict";
import { currentPreviewHtml } from "../helpers/current-preview.mjs";

// D160: "button-jump" layers are exported as PNGs and open the tab named in
// their "[tabComponent-N]" reference.
const html = currentPreviewHtml();

function extractFunction(name) {
  const start = html.indexOf(`function ${name}(`);
  assert.ok(start >= 0, `${name} must exist in the current preview`);
  let depth = 0;
  for (let i = html.indexOf("{", start); i < html.length; i += 1) {
    if (html[i] === "{") depth += 1;
    if (html[i] === "}" && --depth === 0) return html.slice(start, i + 1);
  }
  throw new Error(`${name} has no closing brace`);
}

const jumpTabFromLayerName = new Function(`${extractFunction("jumpTabFromLayerName")}; return jumpTabFromLayerName;`)();

test("jump targets resolve to the referenced tab", () => {
  assert.equal(jumpTabFromLayerName("button-jump1 [tabComponent-2]"), "tab2");
  assert.equal(jumpTabFromLayerName("button-jump1 [tabComponent-3]"), "tab3");
  assert.equal(jumpTabFromLayerName("  Button-Jump2 [ tabComponent-12 ] 2x"), "tab12");
  assert.equal(jumpTabFromLayerName("button-jump [tabComponent-1]"), "tab1");
});

test("names without a tabComponent target are not jump buttons", () => {
  for (const name of ["button-jump1", "button-jump1 [staticProductGallery-2]", "button-jump1 [tabComponent-0]", "button1", "arrow [tabComponent-2]", "", null, undefined]) {
    assert.equal(jumpTabFromLayerName(name), null, String(name));
  }
});

test("button-jump layers are no longer excluded from painting", () => {
  const list = html.match(/const NEVER_RASTERIZED_NAME_PATTERNS = \[([\s\S]*?)\];/)?.[1];
  assert.ok(list, "never-rasterized list must exist");
  assert.doesNotMatch(list, /button-jump/);
  for (const kept of ["tabbuttons", "navigation_bottom_border", "navigation_preview", "playicon", "muteicon", "unmuteicon", "isi"]) {
    assert.match(list, new RegExp(kept));
  }
});

test("mounted jump buttons are focusable and handled by the stage tab delegate", () => {
  const mark = extractFunction("markJumpButton");
  assert.match(mark, /element\.dataset\.jumpTab = jumpTab;[\s\S]*element\.tabIndex = 0;/);
  // Both image and shape paint paths mark the element before mounting it.
  assert.match(html, /markJumpButton\(img, r\.name\);\s*structuralMount\.mount\(img, r\);/);
  assert.match(html, /markJumpButton\(div, r\.name\);\s*structuralMount\.mount\(div, r\);/);
  const delegate = extractFunction("canvasTabNameFromTarget");
  assert.match(delegate, /closest\("\[data-jump-tab\]"\)/);
  assert.match(delegate, /btn\.textContent === tabName/);
});
