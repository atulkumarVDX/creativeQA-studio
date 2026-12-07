import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import vm from "node:vm";

class Element {
  constructor() {
    this.style = {};
    this.dataset = {};
    this.children = [];
    this.attributes = {};
    this.className = "";
    this.classList = { add: (...names) => { this.className += ` ${names.join(" ")}`; } };
  }
  appendChild(child) {
    this.children.push(child);
    child.parentElement = this;
    return child;
  }
  insertBefore(child, before) {
    this.children.splice(this.children.indexOf(before), 0, child);
    child.parentElement = this;
    return child;
  }
  setAttribute(key, value) {
    this.attributes[key] = value;
  }
}

const pointer = readFileSync("preview/current-preview.ts", "utf8");
const previewPath = pointer.match(/path:\s*"([^"]+)"/)?.[1];
assert.ok(previewPath, "current preview pointer must declare its HTML path");
const preview = readFileSync(previewPath, "utf8");
const flowStart = preview.indexOf("  function mobileExpandableVideoFlowDelta(");
const flowEnd = preview.indexOf("\n  function buildArtboardEl", flowStart);
assert.ok(flowStart >= 0 && flowEnd > flowStart, "mobile video-flow helpers must be present");
const mountStart = preview.indexOf("function createStructuralMount(entry, options = {}) {");
const mountEnd = preview.indexOf("\n}\n", mountStart);
assert.ok(mountStart >= 0 && mountEnd > mountStart, "structural mount must be present");

const context = vm.createContext({
  document: { createElement: () => new Element() },
  MOBILE_EXPANDABLE_SOURCE_WIDTH: 428,
  MOBILE_EXPANDABLE_VIEWPORT_WIDTH: 375,
  boundsOf: layer => layer?.bounds || null,
  preciseShapeBoundsOf: layer => layer?.bounds || null,
  mobileExpandableHorizontalBox: (_entry, box) => ({ left: box.left, width: box.width }),
  resolveAssetUrl: file => file,
});
vm.runInContext(preview.slice(flowStart, flowEnd), context);
vm.runInContext(preview.slice(mountStart, mountEnd + 2), context);

function makeEntry(responsive) {
  const layers = [
    { layerID: 1, name: "428x622", parentLayerID: null, layerKind: 7, bounds: { left: 0, top: 0, width: 428, height: 622 } },
    { layerID: 2, name: "tabComponent", parentLayerID: 1, layerKind: 7, bounds: { left: 0, top: 0, width: 428, height: 622 } },
    { layerID: 3, name: "tab1", parentLayerID: 2, layerKind: 7, bounds: { left: 0, top: 0, width: 428, height: 622 } },
    { layerID: 4, name: "video [v1]", parentLayerID: 3, layerKind: 6, bounds: { left: 0, top: 266, width: 428, height: 241 } },
    { layerID: 5, name: "CanvasDesign", parentLayerID: 3, layerKind: 7, bounds: { left: 0, top: 507, width: 428, height: 115 } },
    { layerID: 6, name: "button-clientLogo", parentLayerID: 5, layerKind: 7, bounds: { left: 10, top: 520, width: 100, height: 24 } },
    { layerID: 7, name: "background", parentLayerID: 6, layerKind: 5, bounds: { left: 10, top: 520, width: 100, height: 24 } },
    { layerID: 8, name: "Unrelated structure", parentLayerID: 1, layerKind: 7, bounds: { left: 0, top: 80, width: 120, height: 40 } },
    { layerID: 9, name: "Unrelated artwork", parentLayerID: 8, layerKind: 5, bounds: { left: 5, top: 90, width: 30, height: 20 } },
  ];
  const sourceById = new Map(layers.map(layer => [layer.layerID, layer]));
  const sourceChildren = new Map();
  for (const layer of layers) {
    if (!sourceChildren.has(layer.parentLayerID)) sourceChildren.set(layer.parentLayerID, []);
    sourceChildren.get(layer.parentLayerID).push(layer);
  }
  const nodes = new Map(layers.map(layer => [layer.layerID, {
    artboardId: 1,
    path: layer.name,
    visible: true,
    order: layer.layerID,
    absoluteBounds: layer.bounds,
    contentBounds: layer.layerKind === 7 ? layer.bounds : null,
  }]));
  return {
    model: { rootLayerId: 1, originLeft: 0, originTop: 0, width: 428 },
    structureIndex: { sourceById, sourceChildren, nodes },
    byId: sourceById,
    childrenOf: sourceChildren,
    stageEl: new Element(),
    scale: 1,
    assetMap: new Map([["7", "logo.png"]]),
    mobileExpandableResponsive: responsive,
  };
}

function mountedGroups(responsive) {
  const entry = makeEntry(responsive);
  const mount = context.createStructuralMount(entry);
  const background = entry.structureIndex.sourceById.get(7);
  mount.mount(new Element(), { layer: background, fileName: "logo.png" });
  const unrelatedArtwork = entry.structureIndex.sourceById.get(9);
  mount.mount(new Element(), {
    layer: unrelatedArtwork,
    left: unrelatedArtwork.bounds.left,
    top: unrelatedArtwork.bounds.top,
  });
  return mount.groups;
}

function globalTop(element) {
  let top = 0;
  while (element) {
    top += Number.parseFloat(element.style.top) || 0;
    element = element.parentElement;
  }
  return top;
}

test("375px logo background follows its shifted parent by one video-flow delta", () => {
  const groups = mountedGroups(true);
  const canvas = groups.get(5).element;
  const logo = groups.get(6).element;

  assert.equal(globalTop(canvas), 477);
  assert.equal(globalTop(logo), 490);
  assert.equal(globalTop(logo), 520 - 30);
  assert.equal(globalTop(logo) - globalTop(canvas), 13, "the authored local gap remains unchanged");
  assert.equal(globalTop(groups.get(8).element), 80, "unrelated structures keep their authored position");
});

test("428px authored view keeps the logo background and unrelated structure unchanged", () => {
  const groups = mountedGroups(false);

  assert.equal(globalTop(groups.get(5).element), 507);
  assert.equal(globalTop(groups.get(6).element), 520);
  assert.equal(globalTop(groups.get(8).element), 80);
});
