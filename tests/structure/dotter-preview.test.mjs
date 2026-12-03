import assert from "node:assert/strict";
import fs, { existsSync } from "node:fs";
import path from "node:path";
import test from "node:test";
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

test("compact Fit sizing uses rendered stage width rather than authored artboard width", () => {
  assert.match(preview, /const fitWholeRows = expandsFeed && stageRect\.width <= 500;/);
  assert.doesNotMatch(preview, /const fitWholeRows = expandsFeed && stageWidth <= 500;/);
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
  assert.equal(currentPreviewPath, "preview/turbo-preview-7.17.4.html");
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

test("dynamic retailer markup stays inside the authored frame and uses production flex structure", () => {
  const source = functionSource("createDotterFeedList", "applyDotterPreviewToEntry");
  assert.match(source, /vdx-size-full vdx-scrollable dotter-retailers-wrapper/);
  assert.match(source, /list\.className = "dotter-retailers"/);
  assert.match(source, /list\.style\.display = "flex"/);
  assert.match(source, /list\.style\.flexWrap = "wrap"/);
  assert.match(source, /list\.style\.gap = "10px"/);
  assert.match(source, /container\.appendChild\(wrapper\)/);
  assert.match(source, /function clearDotterFeedList\(stage\)/);
  assert.match(source, /panelParent\.insertBefore\(container, panel\)/);
  assert.match(source, /item\.panelParent\.insertBefore\(item\.panel, panelNextSibling\)/);
  assert.doesNotMatch(source, /stage\.appendChild\(wrapper\)|display = "grid"|2147483647/);
  assert.match(preview, /target\.allowRepeatSlots \|\|/);
  assert.match(preview, /button\.setAttribute\("data-event", "onRetailerCtaClick"\)/);
  assert.match(preview, /function dotterMatchProductionRetailerCard\(root, mapping\)/);
  assert.match(preview, /frame\.remove\(\)/);
});
