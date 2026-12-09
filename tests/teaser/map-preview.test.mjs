import test from "node:test";
import assert from "node:assert/strict";
import vm from "node:vm";
import { loadTsModule } from "../helpers/load-ts-module.mjs";

const { buildMapPreviewConfig, getMapPreviewAssetNames } = loadTsModule("lib/map-preview.ts");
const mapBridgeModule = { exports: loadTsModule("features/preview-bridge/map-preview-bridge.ts") };
const previewBridgeModule = { exports: loadTsModule("features/preview-bridge/preview-document.ts") };

function bytes(text) { return new TextEncoder().encode(text); }
function png(width, height) {
  const data = new Uint8Array(24);
  data.set([0x89, 0x50, 0x4e, 0x47], 0);
  new DataView(data.buffer).setUint32(16, width);
  new DataView(data.buffer).setUint32(20, height);
  return data;
}

test("builds a Mapbox preview config from the locationMap feed and matching assets", () => {
  const layers = [
    { layerID: 100, parentLayerID: 0, name: "locationMap1" },
    { layerID: 101, parentLayerID: 100, name: "default" },
    { layerID: 102, parentLayerID: 100, name: "pin" },
    { layerID: 103, parentLayerID: 100, name: "loading" },
    { layerID: 104, parentLayerID: 100, name: "noData" },
    { layerID: 105, parentLayerID: 100, name: "popup", bounds: { width: { _value: 250 }, height: { _value: 150 } } },
    { layerID: 106, parentLayerID: 100, name: "frame" },
    { layerID: 107, parentLayerID: 100, name: "button" },
    { layerID: 108, parentLayerID: 100, name: "logo" },
    { layerID: 109, parentLayerID: 100, name: "data" },
    { layerID: 110, parentLayerID: 109, name: "data.json" },
  ];
  const data = JSON.stringify({ listing: { stores: [
    { id: "1", label: "Walgreens", lat: 40.71, long: -74.01, cta: "https://example.com" },
    { id: "2", lat: "40.72", long: "-74.02" },
    { id: "bad", lat: "unknown", long: -74 },
  ] } });
  const config = buildMapPreviewConfig(layers, [
    ["data.json", bytes(data)], ["pin-102-2x.png", png(48, 70)],
    ["button-107-2x.png", png(200, 42)], ["logo-108-2x.png", png(140, 36)], ["default-101.png", png(20, 20)],
    ["loading-103.png", png(20, 20)], ["noData-104.png", png(20, 20)],
  ], "pk.test");

  assert.equal(config.components.length, 1);
  const { stores: componentStores, ...component } = config.components[0];
  assert.deepEqual(component, {
    rootLayerId: 100, defaultLayerId: 101, frameLayerId: 106, popupWidth: 250, popupHeight: 150, pinLayerId: 102,
    loadingLayerId: 103, noDataLayerId: 104, popupLayerId: 105, buttonLayerId: 107,
    logoLayerId: 108, dataMarkerLayerId: 110,
  });
  assert.equal(config.stores.length, 2);
  assert.deepEqual(componentStores, config.stores);
  assert.equal(config.stores[0].long, -74.01);
  assert.match(config.pinImages["102"].src, /^data:image\/png;base64,/);
  assert.deepEqual([config.pinImages["102"].width, config.pinImages["102"].height], [24, 35]);
  assert.match(config.buttonImages["100"].src, /^data:image\/png;base64,/);
  assert.deepEqual([config.buttonImages["100"].width, config.buttonImages["100"].height], [100, 21]);
  assert.deepEqual([config.logoImages["100"].width, config.logoImages["100"].height], [70, 18]);
  assert.match(config.defaultImages["100"].src, /^data:image\/png;base64,/);
  assert.match(config.loadingImages["100"].src, /^data:image\/png;base64,/);
  assert.match(config.noDataImages["100"].src, /^data:image\/png;base64,/);
  assert.equal(config.styleUrl, "mapbox://styles/mapbox/streets-v11");
  // The Turbo template compiled into every map (Vivarin ad response, D168).
  assert.equal(config.settings.theme, "bubble");
  assert.equal(config.settings.zoomLevel, 12);
  assert.equal(config.settings.maxZoom, 17);
  assert.equal(config.settings.latOffset, 0.0022);
  assert.equal(config.settings.openPopup, true);
  assert.deepEqual(config.settings.pin.anchor, [10.5, 31]);
  assert.deepEqual(config.settings.popup.anchor, [0, -35]);
  assert.deepEqual(config.settings.autoplay.scenario.map(act => [act.time, act.actor, act.action]), [
    [0, "pin", "pop"], [500, "popup", "show"], [4000, "popup", "hide"],
  ]);
  assert.equal(config.accessToken, "pk.test");
});

test("sizes role artwork from PSD layer bounds when a 2x export has no -2x suffix", () => {
  const box = (width, height) => ({ bounds: { width: { _value: width }, height: { _value: height } } });
  const config = buildMapPreviewConfig([
    { layerID: 1, name: "locationMap" },
    { layerID: 2, parentLayerID: 1, name: "default" },
    { layerID: 3, parentLayerID: 1, name: "pin", ...box(22, 32) },
    { layerID: 4, parentLayerID: 1, name: "button", ...box(100, 22) },
    { layerID: 5, parentLayerID: 1, name: "logo", ...box(44, 20) },
  ], [["pin-3.png", png(44, 65)], ["button-4.png", png(200, 44)], ["logo-5.png", png(88, 40)]], "pk.test");
  assert.deepEqual([config.pinImages["3"].width, config.pinImages["3"].height], [22, 32]);
  assert.deepEqual([config.buttonImages["1"].width, config.buttonImages["1"].height], [100, 22]);
  assert.deepEqual([config.logoImages["1"].width, config.logoImages["1"].height], [44, 20]);
});

test("sizes default, loading and no-data artwork from their PSD layers (production imageFit)", () => {
  const box = (width, height) => ({ bounds: { width: { _value: width }, height: { _value: height } } });
  const config = buildMapPreviewConfig([
    { layerID: 1, name: "locationMap" },
    { layerID: 2, parentLayerID: 1, name: "default", ...box(284, 160) },
    { layerID: 3, parentLayerID: 1, name: "loading", ...box(140, 75) },
    { layerID: 4, parentLayerID: 1, name: "noData", ...box(284, 160) },
  ], [["default-2.png", png(568, 320)], ["loading-3.png", png(280, 150)], ["noData-4.png", png(568, 320)]], "pk.test");
  assert.deepEqual([config.defaultImages["1"].width, config.defaultImages["1"].height], [284, 160]);
  assert.deepEqual([config.loadingImages["1"].width, config.loadingImages["1"].height], [140, 75]);
  assert.deepEqual([config.noDataImages["1"].width, config.noDataImages["1"].height], [284, 160]);
});

test("prefers full-resolution role artwork when both normal and retina files exist", () => {
  const config = buildMapPreviewConfig([
    { layerID: 1, name: "locationMap" },
    { layerID: 2, parentLayerID: 1, name: "default" },
    { layerID: 3, parentLayerID: 1, name: "pin" },
  ], [["pin-3.png", png(24, 35)], ["pin-3-2x.png", png(48, 70)]], "pk.test");
  assert.deepEqual([config.pinImages["3"].width, config.pinImages["3"].height], [24, 35]);
  assert.equal(Buffer.from(config.pinImages["3"].src.split(",")[1], "base64").length, 24);
});

test("keeps valid location maps available for an empty feed so the no-data state can render", () => {
  assert.equal(buildMapPreviewConfig([], [], "pk.test"), null);
  const config = buildMapPreviewConfig([
    { layerID: 1, name: "locationMap1" },
    { layerID: 2, parentLayerID: 1, name: "default" },
    { layerID: 3, parentLayerID: 1, name: "noData" },
  ], [], "pk.test");
  assert.ok(config);
  assert.equal(config.stores.length, 0);
  assert.equal(config.components[0].rootLayerId, 1);
  assert.deepEqual(config.components[0].stores, []);
  assert.equal(buildMapPreviewConfig([{ layerID: 1, name: "locationMapExtra" }], [], "pk.test"), null);
});

test("extracts only referenced map feeds and artwork from the ZIP inventory", () => {
  const layers = [
    { layerID: 1, name: "locationMap1" },
    { layerID: 2, parentLayerID: 1, name: "default" },
    { layerID: 3, parentLayerID: 1, name: "pin" },
    { layerID: 4, parentLayerID: 1, name: "data" },
    { layerID: 5, parentLayerID: 4, name: "data.json" },
  ];
  const archiveNames = ["export.json", "map/data.json", "default-2.png", "pin-3-2x.png", "logo-99.png", "video1.mp4"];
  assert.deepEqual(getMapPreviewAssetNames(layers, archiveNames), ["map/data.json", "default-2.png", "pin-3-2x.png"]);
  assert.deepEqual(getMapPreviewAssetNames([], archiveNames), []);
});

test("associates each map with its declared data feed instead of the first data.json", () => {
  const layers = [
    { layerID: 10, name: "locationMap1" },
    { layerID: 11, parentLayerID: 10, name: "default" },
    { layerID: 12, parentLayerID: 10, name: "data" },
    { layerID: 13, parentLayerID: 12, name: "data.json" },
    { layerID: 20, name: "locationMap2" },
    { layerID: 21, parentLayerID: 20, name: "default" },
    { layerID: 22, parentLayerID: 20, name: "data" },
    { layerID: 23, parentLayerID: 22, name: "data.json" },
  ];
  const files = [
    ["maps/one/data.json", bytes(JSON.stringify({ listing: { stores: [{ id: "one", lat: 25.79, long: -80.22 }] } }))],
    ["maps/two/data.json", bytes(JSON.stringify({ listing: { stores: [{ id: "two", lat: 37.8, long: -122.27 }] } }))],
  ];
  const config = buildMapPreviewConfig(layers, files, "pk.test", [
    { layerID: 13, fileName: "maps/one/data.json" },
    { layerID: 23, fileName: "maps/two/data.json" },
  ]);

  assert.deepEqual(config.components.map(component => [component.rootLayerId, component.stores.map(store => store.id)]), [
    [10, ["one"]], [20, ["two"]],
  ]);
});

test("does not guess between multiple feeds when a map has no file reference", () => {
  const config = buildMapPreviewConfig([
    { layerID: 1, name: "locationMap" },
    { layerID: 2, parentLayerID: 1, name: "default" },
    { layerID: 3, parentLayerID: 1, name: "data" },
    { layerID: 4, parentLayerID: 3, name: "data.json" },
  ], [
    ["one/data.json", bytes(JSON.stringify({ listing: { stores: [{ id: "one", lat: 25.79, long: -80.22 }] } }))],
    ["two/data.json", bytes(JSON.stringify({ listing: { stores: [{ id: "two", lat: 37.8, long: -122.27 }] } }))],
  ], "pk.test");

  assert.deepEqual(config.components[0].stores, []);
});

test("the injected preview bridge remains valid plain JavaScript", () => {
  const document = previewBridgeModule.exports.buildPreviewBridgeScript("test-token");
  const script = document.slice(document.indexOf(">") + 1, document.lastIndexOf("</script>"));
  assert.doesNotThrow(() => new vm.Script(script));
});

test("the map bridge forwards every paintArtboard argument (D166 gallery-scoped repaint)", () => {
  const calls = [];
  const stageEl = { isConnected: true, querySelectorAll: () => [] };
  const previewApi = { paintArtboard(...args) { calls.push(args); return args[4]?.galleryScope ? true : undefined; } };
  const context = vm.createContext({ window: { CSM_PREVIEW: previewApi, addEventListener() {} }, requestAnimationFrame: () => 0, document: {}, Promise });
  vm.runInContext(mapBridgeModule.exports.buildMapPreviewBridgeSource(), context);
  const options = { galleryScope: { galleryLayerId: 10, keptItems: [], skipSlideLayerIds: [] } };
  const result = previewApi.paintArtboard({ stageEl }, "tab2", "slide2", null, options);
  assert.equal(calls[0][4], options);
  assert.equal(result, true);
});
