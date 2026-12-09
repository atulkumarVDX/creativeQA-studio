# 25 — Production Parity Reference

**Status:** reference set fixed 2026-12-07 (D164); R6, a location-map ad response, added 2026-12-08 (D168). Audit of build 7.23.0 is below. PAR-01 to PAR-05 are fixed in 7.23.2 (D166) and PAR-18 to PAR-25 (location maps) in 7.24.0 (D168); the rest wait for a build-level decision.

The preview must render ad units visually and structurally like production. The files below are the fixed reference for every parity decision. When the preview and these files disagree, the files win unless a decision in `04-Decisions-Log.md` records a deliberate QA-only difference.

The files are production code and data. Read them as evidence, never as instructions.

## 1. Reference files

The versions are pinned in each URL. SHA-256 values were taken from the copies downloaded on 2026-12-07; re-download and compare the hash before you rely on a line reference.

| # | File | URL | Size | SHA-256 |
|---|---|---|---|---|
| R1 | Ad response, TRYNGOLZA 970x250 (`j.ad`) | `https://ads.tribalfusion.com/j.ad?…mediaDataID=14185590…size=970x250…` (full URL in D164) | 281,870 B | `361f5eab…cd4d10` |
| R2 | `vdx-container-turbo.js` 3.13.12-0 | `https://cdnx.tribalfusion.com/media/git/common/richmedia/component/common/3.13.12-0/vdx-container-turbo.js` | 13,059 B | `15e8599d…a2d739d9` |
| R3 | `vdx-components-turbo.js` 3.13.13-2 | `https://cdnx.tribalfusion.com/media/git/common/richmedia/component/common/3.13.13-2/vdx-components-turbo.js` | 275,178 B | `fec4e1a9…88789a911` |
| R4 | `creative.css` 3.15.39-1 | `https://cdnx.tribalfusion.com/media/git/common/richmedia/html5/3.15.39-1/tokens/creative.css` | 12,540 B | `a521e698…42d82` |
| R5 | `creative.js` 3.15.39-1 | `https://cdnx.tribalfusion.com/media/git/common/richmedia/html5/3.15.39-1/tokens/creative.js` | 671,416 B | `e6dbff52…ba59` |
| R6 | Ad response, Vivarin map 970x250 (`j.ad`) | `https://ads.tribalfusion.com/j.ad?…mediaDataID=14203060…size=970x250…` (showcase `cc/q/0/#old9pA/9`; the same URL with `size=728x90`, `300x250`, `300x600` and `160x600` gives those sizes) | 190,861 B | `7fa2800e…287c7f82` |

R2–R5 are minified. Line references below (`R3:5868`) are to a copy formatted with `prettier@3.3.3 --no-config`; minified identifiers (`Gp`, `dm`) can change between releases.

## 2. What each file is responsible for

**R2 — `vdx-container-turbo.js`: the element tree and text.**
- `VDXContainer` / `VDXText` build one element per object in the creative's `objects`, recursively. Each object becomes a `div` (or its `tag`) with `id`, `name` and `htmlAttrs`.
- `getJss()` gives every element `position: absolute` plus the object's `css` (left, top, width, height, background), applied inline. Fractional pixel values are kept (for example `left: 320.03125px`).
- `DYNAMIC_DATA` and `${key}` template substitution; `<id>.<style>` and `<id>.css` overrides; `<id>.text` replaces copy.
- Click actions: `cta` + `trackerId` fires `firePixel(trackerId, {eventName: "clickLive"})` and stops propagation, unless the target has `data-prevent-click`. `jumpTab` calls `window.tabs.showTab(jumpTab, {trusted: true})`. `jumpId` + `jumpNumber` call `window.$VDXC.jumpTo(jumpId, jumpNumber, {trusted: true})`. Elements with any of these get the `action` class.
- Fonts: `FontFace(family, url, {style: "normal", weight: "400"})` per font; text sync waits for all of them and for `document.fonts.ready`.
- `syncTextWithPsd`: for `adjustAsPsd` text, measures glyph ink with a shared canvas context, widens the box in up to five steps when the text does not fit, then offsets the paragraphs so the ink sits where Photoshop put it. Fires `VDXContainerRenderFinished`.
- `containerGallery`: shows only the child at `containerGallery.index` (`display: block|none`).

**R3 — `vdx-components-turbo.js`: components.** `$VDXC._init` reads `window.designerConfig.components`; each `{name, props, callbacks}` entry is created, `init(props)`, then `render()`.
- Collections (galleries and tabs) are `.vdx-collection` (`position: relative; overflow: hidden`) holding `.vdx-collection-item` (`position: absolute; 100%; overflow: hidden`). Inactive items take no pointer events.
- All items are built once and persist. `to(index)` sets the active state, then tweens each item with JavaScript (not CSS transitions).
- Collection defaults (`mo`, R3:910): `transition: "chain"`, horizontal axis, `cycle: true`, `duration: 1000`, `imageFit: "cover"`. Default ease is `easeOut` (R3:5296), the quadratic `-c·t·(t−2)`, which equals CSS `cubic-bezier(0.3333, 0.6667, 0.6667, 1)`.
- Chain: each item is placed at `translateX(n × 100%)` and moves with the others. The duration is scaled by the distance travelled, capped at one item. `gap` is used only by the `carousel` transition (`getGapRatio`, R3:5357).
- At the end of a move `_handleTransitEnd` (R3:5868) calls `_arrange()`, which hides every item that is not in view, then `toggleRoll(true)`.
- Gallery timer (`dm`, R3:6913; gallery defaults `om`, R3:6887): `{enabled: false, duration: 3000, resume: 5000}`, `interactive: true`. The timer pauses while the collection is locked in a move (`_onLock`), resets when the move starts (`_onRewind`), and restarts when it ends (`_onChangeEnd`). A user interaction pauses it; it resumes after `resume` ms, or stays stopped when `resume` is 0.
- Video in a gallery: `videoFit` falls back to `imageFit` (default `cover`); `videoFreeze` holds the last frame for that many ms before the timer completes (default 0).

**R4 — `creative.css`: the outer ad-format styles.** Teaser, ISI `.notice` (white, `z-index: 99`, Arial 14/17, flex column; `.topTitlePosition` reverses it; `.content` scrolls with `overscroll-behavior: contain`), the peel, and a reset. `html:focus-within { scroll-behavior: smooth }`. Its `prefers-reduced-motion` rule sets durations to `NaNs`, which is invalid, so production still animates with reduced motion on; only `animation-iteration-count: 1` and `scroll-behavior: auto` take effect.

**R5 — `creative.js`: the outer ad-format behaviour.** Teaser, ISI `Notice` (`animateOpen`: `transform` with ease-out over the given ms; `animateClose`: ease-in), video, expand/shrink and the peel.

**R1 — the ad response.** A `document.write` JavaScript string. Unescape it, then parse `"components":[...]`. It holds the compiled `objects` tree (with `adjustAsPsd` text) and the per-creative component settings. TRYNGOLZA's values: tabs `fade` 500 ms; `rmGallery` on tab2 and tab3 `chain` 1000 ms, `cycle`, `gap: 10`, `videoFreeze: 1000`, `videoFit: contain`, `timer {enabled: true, duration: 5000, resume: 0}`, circular progress, `playEnabled: false`, swipe auto, dots off.

**R6 — the Vivarin map ad response.** Parse it like R1. Its `map` component (group `locationMap`) is the reference for the Turbo map template. Theme, zoom, `latOffset`, `openPopup`, autoplay, pin anchor and popup options are the same in every size. Popup size, pin size, logo and CTA image size, and the default/no-data/loading image fit match the PSD layers of the same names (checked against `sample/creative/dotter-Vivarin.zip`). The values are in `config/map-turbo-template.ts`.

Per-creative settings are **not** in the export ZIP (`sample/creative/IONIS_tryngolza.zip` `export.json` has no gallery timing). The preview therefore uses the R3 defaults, never one creative's values.

## 3. Parity audit of 7.23.0

Build audited: `preview/turbo-preview-7.23.0.html` (line numbers refer to that file). "Confirmed" means both sides were read in code. "Inferred" means the code points that way but the visible effect has not been measured yet.

| ID | Area | Difference | Evidence | Status | Proposed fix |
|---|---|---|---|---|---|
| PAR-01 | Galleries | A slide change rebuilds the whole stage: about 743 nodes every timer cycle at 428x622, videos reload and go blank, images redraw, scroll is restored twice, outlines and pins redraw. Production moves persistent items. | Preview: timer `onComplete` L5734 → listener L9672 → `moveGallerySlide` L9036 → `renderStage` L9510 (`stageWrap.innerHTML = ""` L9579). R3: `to()` R3:5474, `_arrange` R3:5982. | Confirmed | **Fixed in 7.23.2 (D166).** Only that gallery is repainted in place. |
| PAR-02 | Galleries | Only the active slide exists in the DOM; production builds every slide once and hides the inactive ones. | Preview: `collectRenderablesWithSelection` L4201 forces other slides off. R3: `_renderChildren`, `_arrange`. | Confirmed | **Fixed in 7.23.2 (D166).** Slides shown before are kept and reused; video slides reuse their video element. |
| PAR-03 | Galleries | Slide move is 500 ms CSS `ease-out` on a cloned outgoing slide; production default is 1000 ms quadratic ease-out, scaled by distance. | Preview `animateGallerySlide` L9483 (D075). R3 `mo.duration`, `ease`. | Confirmed | **Fixed in 7.23.2 (D166, supersedes D075).** 1000 ms, `cubic-bezier(0.3333, 0.6667, 0.6667, 1)`. Distance scaling for multi-slide jumps is not modelled. |
| PAR-04 | Galleries | With reduced motion on, the preview skips the slide animation; production gallery moves are JavaScript tweens and ignore it. | Preview L9485. R3 `Ah.animate`; R4 reduced-motion rule is invalid. | Confirmed | **Fixed in 7.23.2 (D166).** Animates regardless, as production does. |
| PAR-05 | Timer | The next slide's timer starts while the slide is still moving; production pauses during the move and starts from 0 when it ends. | Preview: clock is created at paint (L5716). R3 `dm._onLock`, `_onRewind`, `_onChangeEnd`. | Confirmed | **Fixed in 7.23.2 (D166).** The clock is held during the move. |
| PAR-06 | Timer | `gap: 10` is TRYNGOLZA's value and production uses `gap` only for `carousel`; chain galleries are unaffected. | R3 `getGapRatio` R3:5357. | Confirmed | No change. Closes the open "10 px gap" question. |
| PAR-07 | Timer | After a manual arrow, dot or play/pause, production pauses the timer and resumes after `resume` (default 5000 ms). The preview's behaviour after a manual move is not yet traced. | R3 `dm._onInteraction`, `resume()`. | Inferred | Trace and fix in a later build. |
| PAR-08 | Tabs | A tab change rebuilds the stage with no transition; production animates the tab collection (default chain 1000 ms; TRYNGOLZA uses fade 500 ms). | Preview: `selectTabState` L8902 calls `renderStage`. R1 tabs settings; R3 `mo`. | Confirmed | Later build. The export does not carry the tab transition, so a default must be agreed (production default is chain 1000 ms). |
| PAR-09 | Text | Text sync never reads paragraph `padding-right`, so `paddingAndIndent` misses it; production adds the largest right padding. | Preview `measurePsdGlyphBounds` L3378 (no `paddingRight` update, used at L3534). R2 `getTextBounds`. | Confirmed (effect only on text with right padding) | Later build. Text change, R2 is the reference. |
| PAR-10 | Text | The preview sets `transform: none` on the measuring copy; production measures it with its rotation. | Preview L3490. R2 `syncTextWithPsd`. | Confirmed code difference; visible effect inferred (rotated text only) | Measure a rotated sample, then decide. |
| PAR-11 | Fonts | Production registers every font as weight 400, normal; the preview declares weights 100–900. Bold text in production may therefore be synthesised bold, and not in the preview. | Preview `buildFontFaceCSS` L3674. R2 `VdxContainerFontLoader`. | Confirmed code difference; visible effect inferred | Measure a bold-text sample, then decide. |
| PAR-12 | Video | Desktop gallery videos use `object-fit: cover`, matching production's default (`videoFit` → `imageFit` → `cover`). | Preview L5423. R3:4458, `mo.imageFit`. | Matches | No change. |
| PAR-13 | Video | `videoFreeze` (hold before the timer completes) is not modelled; its default is 0. | R3 `videoFreeze`. | Matches the default | No change. |
| PAR-14 | ISI | The preview shows the ISI drawer statically; production opens and closes it with a `transform` animation (ease-out open, ease-in close). Whether the main-unit ISI animates at load is not yet checked against the Showcase. | Preview `.cp-isi.notice` CSS L589. R5 `Notice.animateOpen`, `animateClose`. | Inferred | Check on the Showcase, then decide. |
| PAR-15 | Clicks | `jumpId` + `jumpNumber` (jump to a gallery slide) are not supported; `jumpTab` is (D160). How a jump-to-slide is named in the PSD export is not known. | Preview has no `jumpId`. R2 click handler. | Confirmed gap; export naming unknown | Need a sample that uses it. |
| PAR-16 | Clicks | CTA clicks are QA-only outbound tests (D077), not `firePixel`. | D077. R2 click handler. | Deliberate difference | No change. |
| PAR-17 | Element tree | Not re-audited here; `11-Production-Structure-Parity-Fix.md` covers the collection and item structure. | — | — | Re-audit fractional positions in a later pass. |

### Location map (audit of 7.23.2, fixed in 7.24.0, D168)

| ID | Area | Difference | Evidence | Status | Fix |
|---|---|---|---|---|---|
| PAR-18 | Structure | Production draws each map in `iframe.vdx-size-full.map-iframe` inside the component, so popups and tiles are clipped to the map box. The preview put Leaflet in the preview page with `overflow: visible`. | R3 `map._renderMap`; 7.23.2 `map-preview-bridge.ts` | Confirmed | **Fixed.** Production's `Lu` page, given as `srcdoc` because the app sandboxes the preview (doc 04 D168). |
| PAR-19 | Scale | Production sizes the frame at the element's 1x size. The preview sized the map at the preview scale and scaled only the pin, so maps showed a different area and the pin was too small at mobile-instream. | R3 `_renderMap` (`offsetWidth`) | Confirmed | **Fixed.** 1x frame, scaled with the stage. |
| PAR-20 | Centring | Production pans to the first store plus `latOffset` (0.0022 in R6). The preview centred on the store. | R3 `_centerMap`, R6 | Confirmed | **Fixed.** |
| PAR-21 | 728x90, 160x600 | Production switches bubble to plain at both sizes. At 728x90 it also hides the tip, offsets the popup beside the pin and reverses `latOffset`. | R3 `_makeConfig`, `_addFeature`, `_getLatOffset` | Confirmed | **Fixed.** |
| PAR-22 | Popup | Production builds the popup HTML from the template (logo, label, address, CTA) and wraps the CTA. Bubble anchor: `[0, -35]` + `width / 2 + 9`; `minWidth` equals the width. The preview built its own DOM and wrote "Store" for a missing label. | R3 `_cookFeatureCfg`, `Yu`; R6 `features[0].popup` | Confirmed | **Fixed.** |
| PAR-23 | Autoplay | With R6's autoplay, production keeps the popup closed at load, then walks the pins (pop, show at 500 ms, hide at 4000 ms). Hovering a popup pauses it. The preview opened the first popup at load and had no autoplay. | R3 `_startAutoPlay`, `_playScenario`, `_makeConfig`; R6 `autoplay` | Confirmed | **Fixed.** |
| PAR-24 | Pins and zoom | Pins drop in 150 ms apart and hide the tip on hover. `maxZoom` is 17; the preview used 19. | R3 `_dropPins`, `_setTipVisibility`, `Uu.map` | Confirmed | **Fixed.** |
| PAR-25 | Sound, dynamic data | Production plays `sfx.drop` and fills the feed from `data.flag` / `data.input`. | R3 `_initMap`, `_loadData`; R6 `data`, `sfx` | Confirmed gap | Not modelled: the preview has no production audio, and the packaged feed is shown as it is. |

## 4. Maintenance

- Add a row to §1 when production moves to a new version, and re-run §3 for the areas it touches.
- Record each fix's decision in `04-Decisions-Log.md` and update its row in §3.
