import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { currentPreviewHtml } from "../helpers/current-preview.mjs";

// D161: Single view frames mobile expandable in the production Showcase skin.
const html = currentPreviewHtml();
const PRODUCTION_SKIN_SHA256 = "bc15a4827bf12f6ef4b343b4c127a9279efe77b618f1fe3c2a59babe89c07316";

// Returns source from startToken through the bracket matching the first
// `openChar` after it (plus a trailing semicolon).
function extractBlock(startToken, openChar) {
  const start = html.indexOf(startToken);
  assert.ok(start >= 0, `${startToken} must exist in the current preview`);
  let depth = 0;
  const open = html.indexOf(openChar, start);
  for (let i = open; i < html.length; i += 1) {
    if (html[i] === "{" || html[i] === "(") depth += 1;
    if ((html[i] === "}" || html[i] === ")") && --depth === 0) {
      const end = html[i + 1] === ";" ? i + 2 : i + 1;
      return html.slice(start, end);
    }
  }
  throw new Error(`${startToken} has no end`);
}

const skinsSource = extractBlock("const MOBILE_EXPANDABLE_DEVICE_SKINS = Object.freeze(", "(");
const wrapSource = extractBlock("function wrapInDeviceSkin(", "{");

class FakeElement {
  constructor(tag) { this.tagName = tag; this.style = {}; this.dataset = {}; this.children = []; this.className = ""; }
  appendChild(child) { this.children.push(child); return child; }
}
const fakeDocument = { createElement: tag => new FakeElement(tag) };
const { skins, wrapInDeviceSkin } = new Function("document", `${skinsSource}\n${wrapSource}\nreturn { skins: MOBILE_EXPANDABLE_DEVICE_SKINS, wrapInDeviceSkin };`)(fakeDocument);

function pngInfo(dataUri) {
  const bytes = Buffer.from(dataUri.replace(/^data:image\/png;base64,/, ""), "base64");
  assert.equal(bytes.subarray(1, 4).toString("ascii"), "PNG");
  return { width: bytes.readUInt32BE(16), height: bytes.readUInt32BE(20), sha256: createHash("sha256").update(bytes).digest("hex") };
}

test("375 skin is the production Showcase bezel, unmodified", () => {
  const info = pngInfo(skins[375].src);
  assert.equal(info.sha256, PRODUCTION_SKIN_SHA256);
  assert.deepEqual([info.width, info.height], [866, 1706]);
  assert.deepEqual([skins[375].width, skins[375].height, skins[375].screenLeft, skins[375].screenTop], [433, 850, 29, 115]);
});

test("428 skin is the production bezel widened by exactly 53px", () => {
  const info = pngInfo(skins[428].src);
  assert.deepEqual([info.width, info.height], [972, 1706]);
  assert.equal(skins[428].width - skins[375].width, 428 - 375);
  assert.deepEqual([skins[428].screenLeft, skins[428].screenTop], [skins[375].screenLeft, skins[375].screenTop]);
});

test("the screen window holds the creative at the production offset and scale", () => {
  for (const width of [375, 428]) {
    const creative = new FakeElement("div");
    const frame = wrapInDeviceSkin(creative, width, 622, 1);
    assert.equal(frame.className, "cp-device-skin");
    assert.equal(frame.dataset.deviceSkin, String(width));
    assert.equal(frame.style.width, `${skins[width].width}px`);
    const screen = frame.children[0];
    assert.deepEqual([screen.style.left, screen.style.top, screen.style.width, screen.style.height], ["29px", "115px", `${width}px`, "622px"]);
    assert.equal(screen.children[0], creative);
  }
  const scaled = wrapInDeviceSkin(new FakeElement("div"), 375, 622, 0.5);
  assert.deepEqual([scaled.style.width, scaled.style.height, scaled.children[0].style.top], ["216.5px", "425px", "57.5px"]);
});

test("sizes without a matching skin are returned unwrapped", () => {
  const creative = new FakeElement("div");
  assert.equal(wrapInDeviceSkin(creative, 300, 600, 1), creative);
  assert.equal(wrapInDeviceSkin(creative, 375, 600, 1), creative);
});

test("only Single view requests the skin; Compare, audit and capture do not", () => {
  assert.match(html, /const cardOptions = \{[^}]*mobileExpandableOriginal: !compareEnabled && mobileExpandableOriginalScale,\s*deviceSkin: !compareEnabled\s*\};\s*const card = P\.buildArtboardEl\(entry, scale, cardOptions\);/);
  // Tab-stack copies (D162) reuse the options with the skin switched off.
  assert.match(html, /P\.buildArtboardEl\(copy, entry\.scale, \{ \.\.\.cardOptions, deviceSkin: false \}\)/);
  assert.equal((html.match(/deviceSkin: !compareEnabled/g) || []).length, 1);
  assert.doesNotMatch(html, /deviceSkin: true/);
  assert.match(html, /options\.deviceSkin === true\s*\? wrapInDeviceSkin\(viewport, MOBILE_EXPANDABLE_VIEWPORT_WIDTH, model\.height, scale\)/);
  assert.match(html, /else if \(isMobileExpandable && options\.deviceSkin === true\) \{\s*card\.appendChild\(wrapInDeviceSkin\(stage, model\.width, model\.height, scale\)\);/);
});
