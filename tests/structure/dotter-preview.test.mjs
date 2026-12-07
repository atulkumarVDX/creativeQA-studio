import assert from "node:assert/strict";
import fs, { existsSync } from "node:fs";
import path from "node:path";
import test from "node:test";
import vm from "node:vm";
import { unzipSync } from "fflate";

const projectRoot = process.cwd();
const pointer = fs.readFileSync(path.join(projectRoot, "preview/current-preview.ts"), "utf8");
const currentPreviewPath = pointer.match(/path: "([^"]+\.html)"/)?.[1];
assert.ok(currentPreviewPath, "The current preview pointer must declare its source path");
const previewPath = path.join(projectRoot, currentPreviewPath);
const preview = fs.readFileSync(previewPath, "utf8");
const sampleDirectory = path.resolve(projectRoot, "../sample/creative");
const tokenPath = path.resolve(projectRoot, "../sample/token/dotter/vivarin_en_us.json");
const dotterPackagePath = path.join(sampleDirectory, "dotter-Vivarin.zip");
const mapPackagePath = path.join(sampleDirectory, "vivarian_map.zip");
const thirdPackagePath = path.join(sampleDirectory, "navigation_prototype_demo.zip");

function makeTextNode(textRuns) {
  const spans = textRuns.map(textContent => ({
    textContent,
    dataset: {},
  }));
  const node = {
    dataset: {},
    style: {},
    attributes: {},
    textContent: "",
    querySelectorAll(selector) { return selector === "span" ? spans : []; },
    setAttribute(name, value) { this.attributes[name] = value; },
  };
  return { node, spans };
}

function applyDotterText(node, value) {
  const helper = functionSource("setDotterText", "setDotterRating");
  const layerNodes = (_root, id) => id === 101623 ? [node] : [];
  return new Function("dotterLayerNodes", `${helper}; return setDotterText;`)(layerNodes)(null, [101623], value);
}

function functionSource(name, nextName) {
  const start = preview.indexOf(`  function ${name}(`);
  const end = preview.indexOf(`  function ${nextName}(`, start);
  assert.notEqual(start, -1, `Expected ${name} in the preview source`);
  assert.notEqual(end, -1, `Expected ${nextName} after ${name} in the preview source`);
  return preview.slice(start, end).trim();
}

const stripHtml = new Function("DOMParser", `return (${functionSource("dotterPlainText", "dotterHttpsUrl")})`)(
  class TestDOMParser {
    parseFromString(value) {
      return { body: { textContent: value.replace(/<[^>]*>/g, "") } };
    }
  },
);
const safeHttpsUrl = new Function("URL", `return (${functionSource("dotterHttpsUrl", "normalizeDotterFeed")})`)(URL);
const normalizeDotterFeed = new Function(
  "dotterPlainText",
  "dotterHttpsUrl",
  `return (${functionSource("normalizeDotterFeed", "dotterLayerNodes")})`,
)(stripHtml, safeHttpsUrl);

function readZipJson(zipPath, entry) {
  const archive = unzipSync(fs.readFileSync(zipPath));
  assert.ok(archive[entry], `Expected ${entry} in ${path.basename(zipPath)}`);
  return JSON.parse(new TextDecoder().decode(archive[entry]));
}

function detectTargets(data) {
  const helpers = [
    functionSource("dotterLayerId", "dotterText"),
    functionSource("dotterText", "dotterAssetName"),
    functionSource("dotterAssetName", "dotterDescendants"),
    functionSource("dotterDescendants", "detectDotterTemplates"),
    functionSource("detectDotterTemplates", "dotterPlainText"),
  ].join("\n");
  return new Function(`${helpers}; return detectDotterTemplates;`)()(data);
}

test("the provided Vivarin token maps all offers and preserves missing values", t => {
  if (!existsSync(tokenPath)) {
    t.skip("The local Vivarin token fixture is unavailable.");
    return;
  }
  const token = JSON.parse(fs.readFileSync(tokenPath, "utf8"));
  const feed = normalizeDotterFeed(token);

  assert.equal(feed.products.length, 1);
  assert.equal(feed.products[0].offers.length, 6);
  const unavailablePrice = feed.products[0].offers.find(offer => offer.retailerId === "instacart.com");
  assert.equal(unavailablePrice.price, "");
  assert.equal(unavailablePrice.wasPrice, "");
  const missingRating = feed.products[0].offers.find(offer => offer.retailerId === "cvs.com");
  assert.equal(missingRating.ratingValue, "");
  assert.equal(missingRating.rating, "");
});

test("the documented legacy product image URL and nullable offer fields normalize safely", () => {
  const feed = normalizeDotterFeed({
    version: 2,
    currency: "USD",
    retailers: { "example.test": { id: "example.test", name: "Example" } },
    products: [{
      id: "legacy-product",
      name: "Legacy product",
      imageUrl: "https://cdn.example.test/product.png",
      skus: [{
        retailerId: "example.test",
        formattedPrice: null,
        formattedWasPrice: "$5.00",
        rating: null,
        reviewCount: null,
      }],
    }],
  });

  assert.equal(feed.products[0].imageUrl, "https://cdn.example.test/product.png");
  assert.equal(feed.products[0].offers[0].price, "");
  assert.equal(feed.products[0].offers[0].wasPrice, "$5.00");
  assert.equal(feed.products[0].offers[0].ratingValue, "");
  assert.equal(feed.products[0].offers[0].rating, "");
  assert.equal(feed.products[0].offers[0].reviewCount, null);
});

test("retailer detection resolves the desktop Expandable frame as its clipping viewport", t => {
  if (![dotterPackagePath, mapPackagePath, thirdPackagePath].every(existsSync)) {
    t.skip("One or more local creative package fixtures are unavailable.");
    return;
  }
  const dotterPackage = readZipJson(dotterPackagePath, "export.json");
  const mapPackage = readZipJson(mapPackagePath, "export.json");
  const thirdPackage = readZipJson(thirdPackagePath, "export.json");

  const dotterTargets = detectTargets(dotterPackage);
  const desktopTarget = dotterTargets.find(target => target.type === "retailers" && /970\s*[x×]\s*546/i.test(target.sizeName));
  assert.ok(desktopTarget);
  assert.equal(desktopTarget.retailerSlotParentLayerId, 101594);
  assert.equal(desktopTarget.viewportLayerId, 101596);
  assert.equal(desktopTarget.retailerSlots[0].cardFrameLayerId, 101599);
  const frame = dotterPackage.rawLayers.find(layer => layer.layerID === desktopTarget.viewportLayerId);
  const frameBounds = frame.boundsNoEffects;
  const px = value => Number(value?._value ?? value);
  assert.equal(px(frameBounds.width), 294);
  assert.equal(px(frameBounds.height), 405);
  assert.ok(detectTargets(mapPackage).some(target => target.type === "retailers"));
  assert.ok(Array.isArray(detectTargets(thirdPackage)));
});

test("retailer list fills the authored frame at every size instead of clipping to whole rows", () => {
  const source = functionSource("createDotterFeedList", "dotterAttachScrollRail");
  assert.doesNotMatch(preview, /fitWholeRows|visibleRows/);
  assert.match(source, /height: viewport\.style\.height \|\| "100%"/);
  assert.match(source, /dotterAttachScrollRail\(wrapper\)/);
});

test("retailer list hides the native scrollbar and draws the production scroll rail", () => {
  assert.match(preview, /\.cp-stage \.vdx-scrollable \{ scrollbar-width: none;/);
  assert.match(preview, /\.cp-stage \.vdx-scrollable::-webkit-scrollbar \{ display: none; \}/);
  assert.match(preview, /\.vdx-scroll-rail:not\(\[data-valid\]\) \{ display: none; \}/);
  assert.match(preview, /\.vdx-scroll-bar \{[^}]*width: 4px; min-height: 10px;[^}]*background-color: #7777;/);
  assert.match(preview, /\.vdx-scroll-rail\[data-blurred\] \.vdx-scroll-bar \{ width: 2px;[^}]*background-color: #7772;/);
  assert.match(preview, /const DOTTER_SCROLL_RAIL = \{ width: 4, offset: 2, padding: 1, right: -7, fadeTime: 1000 \};/);
  const rail = functionSource("dotterAttachScrollRail", "dotterHideSingleItemNavigation");
  // The rail is generated feed UI, so clearing the feed removes it.
  assert.match(rail, /rail\.className = "vdx-scroll-rail tqa-dotter-feed-list"/);
  assert.match(rail, /if \(!clientHeight \|\| overflow <= 0\) \{ rail\.removeAttribute\("data-valid"\)/);
});

function runScrollRail({ offsetLeft, offsetWidth, clientHeight, scrollHeight }) {
  const makeNode = () => {
    const attributes = new Map();
    return {
      style: {}, dataset: {}, children: [], isConnected: true, clientHeight: 0, offsetHeight: 0,
      appendChild(child) { this.children.push(child); },
      setAttribute(key, value) { attributes.set(key, value); },
      removeAttribute(key) { attributes.delete(key); },
      hasAttribute(key) { return attributes.has(key); },
    };
  };
  const wrapper = { offsetLeft, offsetTop: 0, offsetWidth, clientHeight, scrollHeight, scrollTop: 0,
    style: { zIndex: "5" }, firstElementChild: null, listeners: {},
    addEventListener(type, handler) { this.listeners[type] = handler; },
    after(node) { this.rail = node; } };
  const timers = [];
  const context = vm.createContext({
    document: { createElement: makeNode },
    ResizeObserver: class { constructor(callback) { this.callback = callback; } observe() { this.callback(); } disconnect() {} },
    setTimeout: callback => { timers.push(callback); return timers.length; },
    clearTimeout: () => {},
  });
  vm.runInContext(`${preview.match(/const DOTTER_SCROLL_RAIL = [^;]+;/)[0]}\n${functionSource("dotterAttachScrollRail", "dotterHideSingleItemNavigation")}\nthis.attach = dotterAttachScrollRail;`, context);
  context.attach(wrapper);
  return { wrapper, rail: wrapper.rail, timers };
}

test("Dotter scroll rail sits 7px outside the list's right edge and fades after scrolling", () => {
  // Production 970x250 retailers box is 565px wide; its rail computes to right:-7px.
  const { wrapper, rail, timers } = runScrollRail({ offsetLeft: 0, offsetWidth: 565, clientHeight: 142, scrollHeight: 224 });
  assert.equal(rail.style.left, "568px");
  assert.equal(rail.style.top, "2px");
  assert.equal(rail.style.height, "138px");
  assert.equal(rail.hasAttribute("data-valid"), true);
  assert.equal(rail.hasAttribute("data-blurred"), false);
  timers.at(-1)();
  assert.equal(rail.hasAttribute("data-blurred"), true);
  wrapper.listeners.scroll();
  assert.equal(rail.hasAttribute("data-blurred"), false);
});

test("Dotter scroll rail stays hidden when the list does not overflow", () => {
  const { rail } = runScrollRail({ offsetLeft: 10, offsetWidth: 256, clientHeight: 256, scrollHeight: 256 });
  assert.equal(rail.style.left, "269px");
  assert.equal(rail.hasAttribute("data-valid"), false);
});

function makeGallery(names) {
  const children = names.map(name => ({ style: { display: "" }, dataset: {}, getAttribute: key => key === "name" ? name : null }));
  return { children };
}

function hideNavigation(gallery, productCount) {
  const source = functionSource("dotterHideSingleItemNavigation", "clearDotterFeedList");
  const names = preview.match(/const DOTTER_GALLERY_NAVIGATION = new Set\(\[[^\]]+\]\);/)[0];
  const run = new Function("dotterTargets", "dotterGroup", `${names} ${source}; return dotterHideSingleItemNavigation;`);
  run([{ galleryLayerId: 7 }, { galleryLayerId: null }], (_stage, id) => id === 7 ? gallery : null)({}, productCount);
}

test("a Dotter gallery with fewer than two products hides arrows, dots and slide progress", () => {
  for (const count of [0, 1]) {
    const gallery = makeGallery(["arrows", "dots", "slideProgress", "productTemplate", "background"]);
    hideNavigation(gallery, count);
    const hidden = gallery.children.filter(child => child.style.display === "none").map(child => child.getAttribute("name"));
    assert.deepEqual(hidden, ["arrows", "dots", "slideProgress"]);
    // clearDotterFeedList restores every node marked with tqaDotterHidden.
    assert.ok(gallery.children.slice(0, 3).every(child => child.dataset.tqaDotterHidden === ""));
  }
});

test("a Dotter gallery with two or more products keeps its authored navigation", () => {
  const gallery = makeGallery(["arrows", "dots", "slideProgress"]);
  hideNavigation(gallery, 2);
  assert.ok(gallery.children.every(child => child.style.display === "" && child.dataset.tqaDotterHidden == null));
  const apply = functionSource("applyDotterPreviewToEntry", "updateDotterDataControls");
  // Package artwork without a feed is never altered.
  assert.match(apply, /if \(!dotterActiveFeed\) return;\n\s*dotterHideSingleItemNavigation\(entry\.stageEl, dotterActiveFeed\.products\.length\);/);
});

test("products without usable retailer offers hide authored placeholder cards", () => {
  const applyStart = preview.indexOf("function applyDotterPreviewToEntry(entry)");
  const offersStart = preview.indexOf("const offers = product.offers || [];", applyStart);
  const expandStart = preview.indexOf("const expand = offers.length", offersStart);
  const emptyOffersBranch = preview.slice(offersStart, expandStart);

  assert.match(emptyOffersBranch, /if \(!offers\.length\)[\s\S]*node\.style\.visibility = "hidden"/);
  assert.match(emptyOffersBranch, /node\.style\.pointerEvents = "none"/);
  assert.match(emptyOffersBranch, /node\.setAttribute\("aria-hidden", "true"\)/);
});

test("Dotter token updates preserve styled spans and literal suffix text", () => {
  assert.equal(currentPreviewPath, "preview/turbo-preview-7.23.2.html");
  const { node, spans } = makeTextNode(["$reviewCount$", " reviews"]);

  applyDotterText(node, "121");
  assert.deepEqual(spans.map(span => span.textContent), ["121", " reviews"]);
  assert.equal(node.style.visibility, "visible");

  applyDotterText(node, "");
  assert.deepEqual(spans.map(span => span.textContent), ["", " reviews"]);
  assert.equal(node.style.visibility, "hidden");
  assert.equal(node.attributes["aria-hidden"], "true");

  applyDotterText(node, "2");
  assert.deepEqual(spans.map(span => span.textContent), ["2", " reviews"]);
  assert.equal(node.style.visibility, "visible");
});

test("desktop Expandable rating SVG matches production dimensions and mask structure", () => {
  assert.match(preview, /ratingStarLayerIds = inside\.filter\(layer => \/\^star\\s\*\[1-5\]\$\/i/);
  assert.match(preview, /function setDotterRating\(root, mapping, value\)/);
  assert.match(preview, /calc\(2px \+ \(var\(--rating\) \/ 5\) \* 500px\)/);
  assert.match(preview, /50 4\.61 64\.44 33\.82 96\.71 38\.58/);
  assert.match(preview, /svg\.style\.height = "100%"/);
  assert.match(preview, /setDotterRating\(root, mapping, offer\.ratingValue\)/);
});

test("dynamic retailer list overlays the authored frame without moving or removing artwork", () => {
  const source = functionSource("createDotterFeedList", "applyDotterPreviewToEntry");
  assert.match(source, /vdx-size-full vdx-scrollable dotter-retailers-wrapper/);
  assert.match(source, /list\.className = "dotter-retailers"/);
  assert.match(source, /list\.style\.display = "flex"/);
  assert.match(source, /list\.style\.flexWrap = "wrap"/);
  assert.match(source, /list\.style\.gap = "10px"/);
  assert.match(source, /function clearDotterFeedList\(stage\)/);
  // A card layout without a retailers group must never delete its slide.
  assert.doesNotMatch(source, /panel\.remove\(\)|insertBefore\(container, panel\)|stage\.appendChild\(wrapper\)|display = "grid"|2147483647/);
  // Artboards are painted detached, so card positions cannot come from page measurement.
  assert.match(source, /const inset = target\.cardInset;/);
  assert.match(source, /slot\.node\.style\.display = "none"/);
  assert.match(source, /node\.style\.display = node\.dataset\.tqaDotterHidden/);
  assert.match(preview, /target\.allowRepeatSlots \|\|/);
  assert.match(preview, /button\.setAttribute\("data-event", "onRetailerCtaClick"\)/);
  assert.match(preview, /function dotterMatchProductionRetailerCard\(root, mapping\)/);
  assert.match(preview, /frame\.remove\(\)/);
});

test("both packages expose authored paragraph boxes and card insets for dynamic layers", t => {
  if (![dotterPackagePath, mapPackagePath].every(existsSync)) {
    t.skip("One or more local creative package fixtures are unavailable.");
    return;
  }
  for (const packagePath of [dotterPackagePath, mapPackagePath]) {
    const targets = detectTargets(readZipJson(packagePath, "export.json"));
    assert.ok(targets.some(target => target.textBoxes.length));
    for (const target of targets.filter(item => item.type === "retailers")) {
      assert.ok(target.cardInset.left >= 0 && target.cardInset.top >= 0);
    }
  }
  const title = detectTargets(readZipJson(dotterPackagePath, "export.json"))
    .find(target => target.type === "product" && /970\s*[x×]\s*250/i.test(target.sizeName))
    .textBoxes[0];
  assert.equal(Math.round(title.width), 514);
  assert.equal(Math.round(title.height), 50);
});

test("product naming follows the production data mapping", () => {
  const [product] = normalizeDotterFeed({
    retailers: {},
    products: [{ name: "Full name, 40 Tablets", attributes: { name: { value: "Short name" }, packsize: { value: "40 Tablets" } } }],
  }).products;
  assert.equal(product.name, "Full name, 40 Tablets");
  assert.equal(product.description, "");
  assert.equal(product.packsize, "40 Tablets");
});

test("a missing rating draws no stars and dynamic text skips placeholder alignment", () => {
  assert.match(preview, /const rating = value === "" \|\| value == null \? NaN : Number\(value\);/);
  assert.match(preview, /if \(!div\.isConnected \|\| r\.isTabLabel \|\| div\.dataset\.tqaDotterBox\) return;/);
});
