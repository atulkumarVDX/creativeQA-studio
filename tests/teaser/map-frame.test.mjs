import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import vm from "node:vm";
import { loadTsModule } from "../helpers/load-ts-module.mjs";

// D168: location maps follow production's map component
// (vdx-components-turbo.js 3.13.13-2) and the Turbo template from the
// Vivarin ad response.
const { MAP_FRAME_TEMPLATE } = loadTsModule("features/preview-bridge/map-frame-template.ts");
const { buildMapProfileSource } = loadTsModule("features/preview-bridge/map-profile-source.ts");
const { buildMapAutoplaySource } = loadTsModule("features/preview-bridge/map-autoplay-source.ts");
const { buildMapPreviewBridgeSource } = loadTsModule("features/preview-bridge/map-preview-bridge.ts");
const { MAP_TURBO_TEMPLATE } = loadTsModule("config/map-turbo-template.ts");

function runSource(source, names, extra = {}) {
  const context = vm.createContext({ ...extra });
  vm.runInContext(`${source}\n;globalThis.__exports = { ${names.join(", ")} };`, context);
  return context.__exports;
}
const profileApi = runSource(buildMapProfileSource(), ["tqaMapPopupTemplate", "tqaMapCookPopupHtml", "tqaMapStorePopup", "tqaMapPopupCss", "tqaMapProfile"]);
const settings = structuredClone(MAP_TURBO_TEMPLATE);

test("the map iframe page is production's template, unchanged", () => {
  // SHA-256 of the resolved `Lu` template in vdx-components-turbo.js 3.13.13-2.
  assert.equal(createHash("sha256").update(MAP_FRAME_TEMPLATE).digest("hex"), "85b2c7f39f7a716ce7a4cff5edaf6f8ebdce66eab8e3f3623a2af3666866936d");
  assert.match(MAP_FRAME_TEMPLATE, /<div id="map" class="theme-\{\{THEME\}\}"><\/div>/);
  assert.match(MAP_FRAME_TEMPLATE, /mapbox\.js\/v3\.3\.1\/mapbox\.js/);
});

test("the bridge embeds the template without ending its own script element", () => {
  const source = buildMapPreviewBridgeSource();
  assert.doesNotMatch(source, /<\/script/i);
  assert.doesNotThrow(() => new vm.Script(source));
  assert.match(source, /iframe\.className = 'vdx-size-full map-iframe'/);
  // The script given to each map frame parses on its own too.
  const context = vm.createContext({ window: { addEventListener() {} } });
  vm.runInContext(source.replace(/^[\s\S]*?(const TQA_MAP_FRAME_SCRIPT = )/, "globalThis.frameScript = ").replace(/;\n[\s\S]*$/, ";"), context);
  assert.doesNotMatch(context.frameScript, /<\/script/i);
  assert.doesNotThrow(() => new vm.Script(context.frameScript));
  assert.match(context.frameScript, /window\.\$ready = /);
});

test("builds and cooks the popup the way production does", () => {
  const template = profileApi.tqaMapPopupTemplate({ src: "L.png", width: 44, height: 20 }, { src: "B.png", width: 100, height: 22 });
  const cooked = profileApi.tqaMapCookPopupHtml(template, "B.png");
  const store = { label: "", address: "$POI.address$", city: "$POI.city$", state: "CA", zip: "94608", cta: "https://vdx.tv" };
  assert.equal(profileApi.tqaMapStorePopup(cooked, store, "", 0, 0, 1),
    '<div id="map-popup" style=""> <img alt="" style="margin-top:5px;" src="L.png" width="44" height="20"><br/> $POI.address$, $POI.city$,<br/>CA 94608<br/> '
    + '<div class="popup-cta-container"><img id="popup-cta" onclick="$cta(0, 0, 1)" style="margin-top:5px" src="B.png" width="100" height="22" </div></div>');
  // Without a store cta or popup click URL, production removes the CTA.
  assert.doesNotMatch(profileApi.tqaMapStorePopup(cooked, { ...store, cta: "" }, "", 0, 0, 1), /popup-cta/);
  assert.deepEqual([...profileApi.tqaMapPopupCss(template, false)], ["", "#map-popup {flex: 1 1 auto; width:100%; text-align:center; overflow-y:auto}"]);
});

test("applies production's size rules: bubble anchor, 728x90 and 160x600 overrides, autoplay closes the load popup", () => {
  const component = { popupWidth: 300, popupHeight: 130 };
  const desktop = profileApi.tqaMapProfile(settings, component, "970x250", [22, 33]);
  assert.equal(desktop.theme, "bubble");
  assert.deepEqual([...desktop.popup.anchor], [159, -35]);
  assert.equal(desktop.popup.minWidth, 300);
  assert.equal(desktop.latOffset, 0.0022);
  assert.equal(desktop.noTip, false);
  // Autoplay starts after 2000 ms and shows the popup itself (_makeConfig).
  assert.equal(desktop.openPopup, false);

  const leaderboard = profileApi.tqaMapProfile(settings, { popupWidth: 300, popupHeight: 80 }, "728x90", [22, 33]);
  assert.equal(leaderboard.theme, "default");
  assert.equal(leaderboard.noTip, true);
  assert.equal(leaderboard.latOffset, -0.0022);
  assert.deepEqual([...leaderboard.popup.anchor], [0, -35]);
  assert.equal(leaderboard.popup.minWidth, 100);
  assert.deepEqual([...leaderboard.popup.offset728x90], [-150 - 22 / 1.5, 80]);

  const skyscraper = profileApi.tqaMapProfile(settings, { popupWidth: 147, popupHeight: 180 }, "160x600", [22, 33]);
  assert.equal(skyscraper.theme, "default");
  assert.equal(skyscraper.noTip, false);
  assert.equal(skyscraper.latOffset, 0.0022);

  for (const name of ["428x622", "mobile-instream"]) assert.equal(profileApi.tqaMapProfile(settings, component, name, [22, 33]).theme, "bubble");
  const unsized = profileApi.tqaMapProfile(settings, { popupWidth: null, popupHeight: null }, "300x250", [22, 33]);
  assert.deepEqual([unsized.popup.width, unsized.popup.height], [100, 100]);
});

function fakeWindow() {
  let now = 0, nextId = 1;
  const timers = new Map();
  const win = {
    frameElement: { offsetWidth: 300, offsetHeight: 250, getClientRects: () => [1] },
    setTimeout(callback, delay = 0, ...args) { const id = nextId++; timers.set(id, { at: now + delay, callback, args }); return id; },
    clearTimeout(id) { timers.delete(id); },
    addEventListener() {}, removeEventListener() {},
    advance(ms) {
      const end = now + ms;
      for (;;) {
        const due = [...timers.entries()].filter(([, timer]) => timer.at <= end).sort((a, b) => a[1].at - b[1].at)[0];
        if (!due) break;
        timers.delete(due[0]);
        now = due[1].at;
        due[1].callback(...due[1].args);
      }
      now = end;
    },
    get now() { return now; },
  };
  return win;
}

function autoplayState(storeCount) {
  const win = fakeWindow();
  const log = [];
  const layers = Array.from({ length: storeCount }, (_, index) => ({ index, _latlng: { lat: index, lng: index }, _icon: { dataset: {} }, closePopup() { log.push([win.now, "close", index]); }, openPopup() { log.push([win.now, "open", index]); } }));
  const state = {
    win, settings, layers, features: layers.map(() => ({})), acts: [], timers: { autoplay: 0 }, index: null,
    profile: profileApi.tqaMapProfile(settings, { popupWidth: 300, popupHeight: 130 }, "970x250", [22, 33]),
    mapEl: { addEventListener() {}, removeEventListener() {} },
    map: { panTo(latlng) { log.push([win.now, "pan", latlng.lat]); } },
    latLng: latlng => ({ lat: latlng.lat + 0.0022, lng: latlng.lng }),
    setPinState(layer, value) { if (layer) { layer._icon.dataset.state = value; log.push([win.now, value, layer.index]); } },
    openPopup(target) {
      if (target == null) { layers[state.index]?.closePopup(); state.index = null; return undefined; }
      state.index = target; layers[target].openPopup(); return layers[target];
    },
  };
  runSource(buildMapAutoplaySource(), ["tqaAttachMapAutoplay"]).tqaAttachMapAutoplay(state);
  return { state, win, log };
}

test("autoplay walks the pins with production's scenario timing", () => {
  const { state, win, log } = autoplayState(2);
  state.startAutoPlay();
  win.advance(10500);
  assert.deepEqual(log, [
    // At the cut, the pin is set back to "shown", then the next scenario's
    // cleanup cancels the started pop, which sets it again (production order).
    [2000, "pan", 0.0022], [2000, "pop", 0], [2500, "open", 0], [6000, "close", 0], [6050, "shown", 0], [6050, "shown", 0],
    [6050, "pan", 1.0022], [6050, "pop", 1], [6550, "open", 1], [10050, "close", 1], [10100, "shown", 1], [10100, "shown", 1],
    [10100, "pan", 0.0022], [10100, "pop", 0],
  ]);
});

test("a single store opens its popup 500 ms after the map starts and keeps it open", () => {
  const { state, win, log } = autoplayState(1);
  state.startAutoPlay();
  win.advance(9000);
  assert.deepEqual(log, [[500, "open", 0], [500, "shown", 0]]);
});

test("hovering a popup pauses autoplay and leaving resumes it after the hover delay", () => {
  const { state, win, log } = autoplayState(2);
  state.startAutoPlay();
  win.advance(3000);
  state.onPopupEnter();
  win.advance(20000);
  const paused = log.length;
  assert.deepEqual(log.at(-1), [2500, "open", 0]);
  state.onPopupLeave();
  win.advance(4000 + 50 + 3500);
  assert.ok(log.length > paused, "autoplay resumes after leaving the popup");
  // Left at 23000; after the 4000 ms hover delay and the 50 ms restart, the
  // scenario continues from its next act (hide), not from the start.
  assert.deepEqual(log[paused], [27050, "close", 0]);
});

test("a gallery-scoped repaint keeps mounted maps instead of rebuilding them", () => {
  const removed = [];
  const host = { remove() { removed.push("host"); } };
  const stageEl = { isConnected: true, querySelectorAll: () => [host], querySelector: () => null };
  const previewApi = { paintArtboard() {} };
  const frames = [];
  const context = vm.createContext({ window: { CSM_PREVIEW: previewApi, addEventListener() {} }, requestAnimationFrame: callback => frames.push(callback), document: {}, Promise, console });
  vm.runInContext(buildMapPreviewBridgeSource(), context);
  previewApi.paintArtboard({ stageEl }, "tab2", "slide2", null, { galleryScope: { galleryLayerId: 1 } });
  assert.deepEqual(removed, []);
  previewApi.paintArtboard({ stageEl }, "tab3", null);
  assert.deepEqual(removed, ["host"]);
});
