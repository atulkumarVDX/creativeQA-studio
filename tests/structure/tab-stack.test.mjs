import test from "node:test";
import assert from "node:assert/strict";
import { currentPreviewHtml } from "../helpers/current-preview.mjs";

// D162: Single view stacks the 428x622 mobile expandable tabs vertically in
// the tab component's frame and scrolls between them, as production does.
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

const { tabStackVisibility, tabStackLayout, tabStackMostVisible, tabStackOpeningState } = new Function(`
  ${extractFunction("tabStackVisibility")}
  ${extractFunction("tabStackLayout")}
  ${extractFunction("tabStackMostVisible")}
  ${extractFunction("tabStackOpeningState")}
  return { tabStackVisibility, tabStackLayout, tabStackMostVisible, tabStackOpeningState };
`)();

const tabFlowDelta = new Function("boundsOf", "MOBILE_EXPANDABLE_SOURCE_WIDTH", "MOBILE_EXPANDABLE_VIEWPORT_WIDTH", `
  ${extractFunction("isMobileExpandableFullWidthVideo")}
  ${extractFunction("mobileExpandableVideoHeightDelta")}
  ${extractFunction("mobileExpandableTabFlowDelta")}
  return mobileExpandableTabFlowDelta;
`)(layer => layer?.bounds || null, 428, 375);

// Cosentyx-style geometry: 186px of header, a 436px frame, 622px viewport.
const FRAME = { top: 186, height: 436 };

test("visibility ratio matches the production stack formula", () => {
  assert.equal(tabStackVisibility(186, 622, 186, 622), 1);          // fully inside
  assert.equal(tabStackVisibility(622, 1058, 186, 622), 0);         // below
  assert.equal(tabStackVisibility(-250, 186, 186, 622), 0);         // above
  assert.equal(tabStackVisibility(100, 700, 186, 622), 1);          // covers region
  assert.equal(tabStackVisibility(-32, 404, 186, 622), 0.5);        // top half out
  assert.equal(tabStackVisibility(404, 840, 186, 622), 0.5);        // bottom half out
});

test("cards stack at the frame height plus each tab's flow delta", () => {
  assert.deepEqual(tabStackLayout(436, [0, 0, 0]), [
    { offset: 0, height: 436 }, { offset: 436, height: 436 }, { offset: 872, height: 436 }]);
  // Vivarin/Natera at 375: a 241px full-width video shrinks by 30px, so tab 2
  // starts at 61 + 531 = 592 and its title bar shows (measured ~588-591).
  assert.deepEqual(tabStackLayout(561, [-30, 0, 0]), [
    { offset: 0, height: 531 }, { offset: 531, height: 561 }, { offset: 1092, height: 561 }]);
});

test("the most visible tab follows the scroll position", () => {
  const cards = tabStackLayout(FRAME.height, [0, 0, 0]);
  assert.equal(tabStackMostVisible(FRAME, 622, cards, 0), 0);
  assert.equal(tabStackMostVisible(FRAME, 622, cards, 200), 0);
  assert.equal(tabStackMostVisible(FRAME, 622, cards, 240), 1);
  assert.equal(tabStackMostVisible(FRAME, 622, cards, 436), 1);
  assert.equal(tabStackMostVisible(FRAME, 622, cards, 872), 2);
  // IONIS-style shorter frame.
  assert.equal(tabStackMostVisible({ top: 266, height: 356 }, 622, tabStackLayout(356, [0, 0, 0]), 190), 1);
  // A shortened first card: resting at 0 keeps tab 1, docking tab 2 selects it.
  const shortFirst = tabStackLayout(561, [-30, 0, 0]);
  assert.equal(tabStackMostVisible({ top: 61, height: 561 }, 622, shortFirst, 0), 0);
  assert.equal(tabStackMostVisible({ top: 61, height: 561 }, 622, shortFirst, 531), 1);
});

test("only a tab's direct full-width video shortens its card, and only at 375", () => {
  const video = { layerID: 2, name: "video [v1]", bounds: { left: 0, width: 428, height: 241 } };
  const contained = { layerID: 3, name: "video [v2]", bounds: { left: 40, width: 348, height: 196 } };
  const entry = responsive => ({
    mobileExpandableResponsive: responsive,
    model: { width: 428, originLeft: 0, tabs: { tab1: { layerId: 10 }, tab2: { layerId: 20 }, tab3: { layerId: 30 } } },
    childrenOf: new Map([[10, [video]], [20, [contained]], [30, []]])
  });
  assert.equal(tabFlowDelta(entry(true), "tab1"), -30);
  assert.equal(tabFlowDelta(entry(true), "tab2"), 0);
  assert.equal(tabFlowDelta(entry(true), "tab3"), 0);
  assert.equal(tabFlowDelta(entry(false), "tab1"), 0);
  assert.equal(tabFlowDelta(entry(true), "missing"), 0);
});

test("stacked tabs open in the state a tab switch would show", () => {
  assert.deepEqual(tabStackOpeningState(null), { slide: null, category: null });
  assert.deepEqual(tabStackOpeningState({ slideOrder: ["slide1", "slide2"] }), { slide: "slide1", category: null });
  assert.deepEqual(tabStackOpeningState({ slideOrder: [] }), { slide: null, category: null });
  assert.deepEqual(tabStackOpeningState({ categoryMode: true, homeLayerId: 7, categoryOrder: ["a"], categories: {} }), { slide: null, category: "home" });
  assert.deepEqual(
    tabStackOpeningState({ categoryMode: true, homeLayerId: null, categoryOrder: ["a"], categories: { a: { slideOrder: ["s1"] } } }),
    { slide: "s1", category: "a" });
});

test("the parser reads the stack window from the tab component's own frame", () => {
  assert.match(html, /tabStackFrame: null/);
  assert.match(html, /\(childrenOf\.get\(tabComponentLayer\.layerID\) \|\| \[\]\)\s*\.find\(layer => \/\^frame\$\/i\.test/);
  assert.match(html, /model\.tabStackFrame = stackFrameBounds && stackFrameBounds\.height > 0 \?/);
});

test("the stack applies to 428x622 in Single view only", () => {
  const applies = extractFunction("tabStackApplies");
  assert.match(applies, /if \(compareEnabled \|\| entry\.model\.name\.toLowerCase\(\) !== "428x622"\) return false;/);
  assert.match(applies, /entry\.model\.tabOrder\.length > 1/);
  assert.match(html, /if \(tabStackApplies\(entry\)\) tabStackJobs\.push\(\{ entry, cardOptions \}\);/);
});

test("tab navigation animates through the stack when it is mounted", () => {
  assert.match(extractFunction("selectCanvasTab"), /^function selectCanvasTab\(tabName\) \{\s*if \(tabName && tabStack\?\.animateToTab\(tabName\)\) return;/);
  assert.match(html, /btn\.addEventListener\("click", \(\) => \{\s*if \(tabStack\?\.animateToTab\(tabName\)\) return;/);
  assert.match(html, /if \(tabStack\?\.animateToTab\(tabs\[\(currentIndex \+ 1\) % tabs\.length\]\)\) return;/);
});

test("each render disposes the old stack and mounts after the stage is attached", () => {
  assert.match(html, /tabStack\?\.dispose\(\);\s*tabStack = null;\s*const tabStackJobs = \[\];/);
  assert.match(html, /stageWrap\.appendChild\(section\);\s*for \(const job of tabStackJobs\) \{\s*try \{\s*tabStack = mountTabStack\(job\.entry, job\.cardOptions\) \|\| tabStack;/);
});

test("inactive stacked tabs are inert, paused and not clickable", () => {
  assert.match(html, /\.cp-tab-stack-item\.inactive \* \{ pointer-events: none !important; \}/);
  const mount = extractFunction("mountTabStack");
  assert.match(mount, /if \(index !== activeIndex\) item\.inert = true;/);
  assert.match(mount, /P\.pauseMediaInTree\(item\)/);
  assert.match(mount, /stage\.addEventListener\("wheel", onWheel, \{ passive: false \}\)/);
  assert.match(mount, /stage\.removeEventListener\("wheel", onWheel\)/);
  assert.match(mount, /tabStackLayout\(frame\.height, tabs\.map\(tab => P\.mobileExpandableTabFlowDelta\(entry, tab\)\)\)/);
});
