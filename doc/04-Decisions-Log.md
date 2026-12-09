# 04 — Decisions Log — Turbo Export Preview

> **Current release: 7.17.7** — `preview/turbo-preview-7.17.7.html`. The Dotter scroll rail uses the standard Dotter publish config: 7px outside the list, fading after scrolling (D147). Location-map pin, logo and CTA artwork keep their PSD layer size (D148). Dotter galleries with one product hide navigation, retailer lists fill their frame, and the native scrollbar is replaced by the production scroll rail (D146). Dotter layout stays stable before and after a feed (D145). Mobile sibling-flow positioning, CTV/OTT video discovery, and Dotter feed normalization, production retailer structure, token text, and rating rendering corrections (D139–D144).

**Doc version:** 1.9.31
**Reflects build:** `preview/turbo-preview-7.17.7.html` @ **v7.17.7** (current); historical baselines are described below.
**Last updated:** 2026-12-03
**Status:** ⚠️ Reconstructed from source-code comments and diffing three source files. No prior doc set was found in this workspace or project folder. This is a new baseline, not a recovered history — see the note at the bottom.

**Historical screenshot release:** `preview/archive/turbo-preview-7.9.11.html`. The main sections below preserve the 7.7.0 baseline; historical capture decisions are recorded below and in `08-Screenshot-Capture-Tool.md`.

---

## How to read this log

Entries are grouped by the file(s) they apply to. Each entry is a real, code-confirmed decision extracted from an inline comment in the source (the codebase already documents its own "confirmed against real data" rationale unusually well — this log is that rationale pulled into one place, going forward it should be updated *at the time of the change*, not reconstructed after the fact).

Format: **[Component] Decision — Rationale — Evidence**

---

## D000 — Documentation baseline reconstructed (2026-08-26)

No `01-PRD.md` / `02-Technical-Spec.md` / `03-UI-UX-Guidelines.md` / `04-Decisions-Log.md` / `05-Docs-Maintenance.md` existed in `/mnt/project` or anywhere else in the environment. All five docs were reconstructed from the current state of `index.html`, `preview.js`, `turbo_preview_artifact_5.html`, and `turbo_preview_artifact_7_4_1.html`, including their inline comments. Historical decisions made *between* artifact_5 and artifact_7_4_1 that aren't evident from a code diff (e.g. exact dates, who/why beyond what's commented) are **not recoverable** and are not fabricated here.

## D001 — Version/build tag drift found and normalized (2026-08-26)

- `turbo_preview_artifact_7_4_1.html`'s filename encodes **v7.4.1**, but its own `PREVIEW_BUILD` constant read `"1.0.1"` — inconsistent with the filename and with no semver relationship to `turbo_preview_artifact_5.html`'s date-based tag (`2026.08.15-text-render-fix.4`).
- `index.html` and `preview.js` use a matching date-based tag (`2026.08.14-nav-label-fix.3`) and are internally consistent with each other, but use a different scheme than the artifact line.
- **Decision:** adopt filename-driven semver as ground truth for the Turbo Preview Artifact line going forward. `turbo_preview_artifact_7_4_1.html` is now the canonical **v7.4.1**; its internal `PREVIEW_BUILD` should be corrected to `"7.4.1"` to match (flagged as an open fix — see 02-Technical-Spec.md open issues). `turbo_preview_artifact_5.html` is retroactively labeled **superseded / pre-7.x** — we do **not** assign it a fabricated precise predecessor number (e.g. "7.3.0") without evidence; treat it as deprecated.
- The Standalone line (`index.html` + `preview.js`) is versioned independently as **v1.0.0**, this being its first formally-tracked version.
- See `05-Docs-Maintenance.md` for the semver policy going forward.

## D002 — [Text bounds] Use tight `bounds`, not authored `boundingBox`, for wrap width (artifact_5 → 7.4.1)

Photoshop's `bounds` is the layer's actual rendered/wrapped box; `boundingBox` is the authored design-time frame and can be legitimately wider. Since the browser re-wraps text itself, only `bounds` is guaranteed to reproduce Photoshop's own line breaks. Confirmed against a real package: a 300×250 paragraph's production CSS width (223px) matched `bounds` almost exactly, not `boundingBox` (233px).
**Superseded index.html behavior:** used a mixed tight/frame heuristic keyed off paired-underline detection and multi-line content — replaced by the simpler, more accurate `bounds`-only approach in later builds.

## D003 — [Text bounds] Add a fixed 6px kerning buffer to text width (artifact_5)

`bounds.width` is a zero-slack measurement matching Photoshop's own widest rendered line exactly. But multi-run text (bold lead-ins, superscript footnotes, mixed weights) is reconstructed here as sibling `<span>`/`<sup>` elements, and browsers don't kern across inline-element boundaries the way Photoshop's single continuous run does. Confirmed directly across multiple packages that this under-measures by several px (worst case so far: 6px, on a 5-run headline), causing unwanted extra wraps. A fixed `TEXT_WIDTH_KERNING_BUFFER_PX = 6` absorbs the worst confirmed case without being large enough to admit a whole extra word (verified against the paragraph that originally established `bounds` as correct).

## D004 — [Shape bounds] Use precise vector bbox (`keyOriginShapeBBox`), not raster `bounds`, for shapes (artifact_5)

Photoshop's `bounds` for a vector shape is pixel-snapped outward for rasterization and is consistently ~1.5–2px wider/taller than the true vector geometry on rounded shapes (confirmed: one CTA pill measured 112×29 in `bounds` vs. 110.45×28.02 actual). Production renders from the vector path directly. `preciseShapeBoundsOf()` reads `keyOriginType[].keyOriginShapeBBox` when present, falling back to `bounds` for straight-edged shapes (e.g. underlines) where the two already agree.

## D005 — [Color parsing] Handle float-channel RGB descriptors, not just int (7.4.1)

Some text/stroke styles carry `redFloat`/`greenFloat`/`blueFloat` (0–1) instead of the usual int `red`/`grain`/`blue` (0–255) keys. Reading only the int keys on a float-shaped descriptor silently returns 0 for every channel — solid black — which caused a cyan stat number and its label to render fully invisible against a dark hero image with no error signal. `rgbChannels()` detects which shape is present and clamps to 0–255 (float channels have been observed drifting slightly negative or over 1.0 from color-space conversion).
**Note:** `turbo_preview_artifact_5.html` still has the old int-only reader — this is a known, unfixed regression risk in that file (see 02-Technical-Spec.md open issues).

## D006 — [Layout] `isSingleLineText` reference height: prefer font size over leading (7.4.1)

Leading controls inter-line gap in wrapped paragraphs and has no fixed relationship to a single line's own ink height. Large display numerals are sometimes authored with leading deliberately tighter than font size (confirmed: 55pt "73%" with ~21px implied leading). Using leading as the single-line-detection yardstick misclassified such text as wrapped, feeding the too-small leading into the renderer's line-height and pulling the glyph up over content above it. Swapped priority to `sizePx || lineHeightPx`.
**Note:** `turbo_preview_artifact_5.html` still uses the old `lineHeightPx || sizePx` priority.

## D007 — [Layout] Underline vertical epsilon reduced 4px → 2px (artifact_5 → 7.4.1)

Small fixed clearance absorbing the sub-pixel gap between Photoshop's text rasterization and browser font rendering at compressed line-height. Value tuned down between artifact_5 and 7.4.1; both versions apply it only to authored `Underline*` shapes, never runtime-measured (a prior runtime-measurement approach compounded errors from text that had already fallen back to frame origin).

## D008 — [Line breaks] Photoshop `\r` line breaks must be normalized to `\n` (all versions)

Photoshop's `textKey` content uses `\r`/`\r\n` for in-layer line breaks (e.g. `"Prescribing Information\rClinical Trial Info\r"` is one layer meant to render as two lines). CSS `white-space: pre-wrap` only treats `\n` as a forced break — a lone `\r` renders as nothing, silently collapsing lines together. This was the actual root cause of early "duplicate/overlapping copy" QC reports, not a duplicate layer. `normalizeTextNewlines()` / `normalizeTextContent()` fix this in all three files.

## D009 — [Fonts] `@font-face` injection required before measuring text (all versions)

A fallback font's different metrics can force extra line-wraps the design's text boxes weren't sized for, cascading into visible text-over-text overlap. Confirmed as the actual root cause of widespread "text overlapping" reports, not isolated per-layer bounds bugs. `buildFontFaceCSS()` generates `@font-face` rules from `export.json`'s `fonts` array before the stage is first painted.

## D010 — [Fonts] `document.fonts.ready` does not trigger a fetch — must call `.load()` explicitly (artifact_5 → 7.4.1)

`document.fonts.ready` only resolves once fonts that have *already started* loading finish; injecting `@font-face` rules alone doesn't start a fetch until something renders with that family. Confirmed directly: every font's `.status` was still `"unloaded"` even after awaiting `document.fonts.ready` in this flow. Result: the stage was measured/painted against fallback-font metrics, and any snapshot taken before the later background reflow froze the wrong, over-wrapped layout. Fix: explicitly call `document.fonts.load(...)` per declared family and await those promises (backstopped by `document.fonts.ready`) before `buildSizePicker`/`renderStage` ever measures text. **Not present in `index.html`/`preview.js`** — that file awaits `document.fonts.ready` only, so it may be subject to this same bug; flagged as an open issue for the Standalone line.

## D011 — [Nav] Per-size `tabButtons` layer has no PNG; nav is reconstructed from master (all versions)

The per-size `tabButtons` smart-object placeholder is confirmed to have zero rasterized files under any layer ID. The real content (per-tab title text, active/normal pill backgrounds, bottom border) lives once in the master artboard's own `tabButtons` folder. All three files reconstruct the nav bar at render time by remapping master's geometry onto each artboard's own placeholder region rather than attempting to load an image.

## D012 — [Nav] Master lookup must not depend on an artboard literally named "master" (7.4.1)

Some packages omit or rename the master artboard. Since a per-size placeholder has no children but the real nav folder always owns a `frame` child, `buildMasterNav()` falls back to scanning all raw layers for any `tabButtons` folder containing a `frame` child, rather than requiring a `master`-named artboard. **Not present in `index.html`/`preview.js` or `artifact_5`** — both require an artboard named `master`.

## D013 — [Nav] Tab label styling borrowed by state, but label text fixed by tab number (all versions)

Master often authors only one state variant per tab number (e.g. `title1_active` + `title2_normal` + `title3_normal`, no `title1_normal`). Position and label *text* always come from that tab number's own layer (labels genuinely differ per tab). Visual *style* (fill, text color/weight, pill shape) for active/normal is borrowed from whichever template of the right state exists anywhere in the folder, independent of which tab number authored it.

## D014 — [Nav] Borrowed style templates carry the wrong glyphs in `runs` — must drop to plain content (7.4.1)

When a title's visual style is borrowed from another tab's template (D013), that template's `getTextStyle()` result still carries its own `runs` (e.g. tab 3's "Coverage" glyphs). The renderer paints from `runs` when present and **ignores** `content` in that case — so a content-only label fix silently no-ops on screen. Fix: when the label is overridden by the fixed per-tab text, also null out `runs` so the plain-content path is used. Tab titles are always single-uniform-style with no bold/italic/superscript mixing, so this loses nothing.
**Not present in `turbo_preview_artifact_5.html`** — that file has the D013 borrowing logic but not this `runs`-nulling fix, meaning it can display the wrong label text if a template is borrowed cross-tab. Flagged as an open issue for that file.

## D015 — [Nav] Duplicate same-named `slideN` siblings must be caught by name, not just layerId (7.4.1)

A real `export.json` has shipped with two sibling groups both literally named `slide4` under the same gallery. Building the slide map by name only registers one; the orphaned duplicate has no known `layerId` in the slides map and inherits its own `visible:true`, rendering on every slide instead of none. Fix: check the layer's own name against the slide pattern (`isSlideSibling`) in addition to `layerId` map membership. **Not present in `turbo_preview_artifact_5.html`.**

## D016 — [ISI/Disclaimer] Reconstruct the ISI panel from the package's own `disclaimer.html` (7.4.1, new capability)

The `isi` marker layer is a plain shape with no rasterized PNG (its live copy is runtime-injected by a separate widget in production). `parseDisclaimerHtml()` extracts the package's own `<style>` rules, Google Fonts link, title text (from `#titleHtml`/`.title`, re-rendered as our own title bar rather than trusting its inline `display:none`), and body content, then renders it scoped to each artboard's `isi` placeholder bounds with a `.notice.size_XXX` class matched against what the package's own CSS actually defines (falling back to `.notice.mainunit`).
- Background is supplied by the tool's own CSS (`#fff`), not by `disclaimer.html`, because the package's CSS only colors `.title`, never the content/notice background, and the PSD's own `isi` fill is a non-visual placeholder — without an opaque background, dark disclaimer text was unreadable over dark hero imagery on compact sizes.
- The tool's global `* { margin:0; padding:0 }` reset strips UA default paragraph margins that `disclaimer.html`'s own negative-margin rules (e.g. `margin-bottom: -10px !important`) are authored against, pulling lines up over each other. Fixed by reverting to `margin/padding: revert` scoped to `.cp-isi.notice .content *` only.

## D017 — [Nav] Vertical/rotated sidebar nav for narrow-tall artboards, e.g. 160×600 (7.4.1, new capability)

Confirmed against real data (a 160×600 SPIRIVA package): the `tabButtons` placeholder can be **taller than wide** (26w × 290h), sitting flush against the artboard's right edge. Master only ever authors the horizontal pill bar — this is the same geometry and styling rotated 90°, not a separately authored design. `naturalBox()` computes the pre-rotation box such that rotating it -90° about its own center lands it in the correct final position (solved algebraically from the desired final center, not approximated). The PSD's own Free Transform on this sidebar was confirmed at exactly **-90.00°** (CCW) — using +90° mirrored every pill/label end-to-end.

## D018 — [Nav] Tab label font must scale with pill width, or it overflows into neighboring tabs (7.4.1)

Tab label font size is authored to just fit its pill at 1:1 scale (zero slack, see D003). If the pill's box shrinks (`scaleX < 1`) while the font stays at master's raw point size, glyphs bleed into the neighboring tab. Confirmed as the actual cause of real label-overlap reports across every affected size, including 970×546 where the scale factor is close to but still under 1. `scaleTextStyle()` scales font size (and, via existing sizePt-derived fields, line-height/tracking) by the same factor applied to the box.

## D019 — [CTA] "Learn More" button label must be centered in its authored button frame, not its own text bounds (7.4.1)

Button label text layers are detected by name (`/^learn\s+more$/i`) and, when a sibling shape literally named `frame` exists in the same parent, the label is positioned/sized to that frame's precise vector bounds instead of its own tight text bounds — so the label centers correctly inside the actual button shape.

## D020 — [Layout, mobile] Per-card horizontal scroll instead of unbounded document growth (7.4.1)

`.cp-stage` is sized to the artboard's true pixel width via inline style (e.g. 970px), which on a narrow viewport is wider than its card. Without a scroll boundary, that overflow still contributes to every ancestor's scrollable area up to `<body>`, silently growing the whole document past the viewport width. Confirmed directly: a single 970px artboard on a 390px mobile viewport pushed `document.body.scrollWidth` to 986px, which broke the sticky control panel's positioning (the actual cause of "artboard bleeding over the header," not a z-index/sticky bug on its own). Fix: `overflow-x: auto` scoped to each `.cp-artboard-card`, keeping the document itself exactly viewport-width. **Not present in `turbo_preview_artifact_5.html`.**

## D021 — [Layout] `.cp-stage` needs an explicit stacking context (7.4.1)

`position: relative` alone (with `z-index: auto`) does not establish a stacking context — it only does so once both `position` and an explicit `z-index` are set. Without this, a layer's `z-index` (sourced directly from the PSD's `itemIndex`, confirmed to run into the 900s+ in real packages) escaped its own card and competed in the ancestor stacking context containing the sticky `#topBar`/`#controlPanel` (z-index 19/20) — any artboard layer with itemIndex > ~20 painted on top of the sticky panel once scrolled. Fix: `z-index: 0` on `.cp-stage` (the exact value doesn't matter, only that it's an integer). **Not present in `turbo_preview_artifact_5.html`.**

## D022 — [Layout] Sticky offset must be watched continuously, not measured once (7.4.1)

A single `syncStickyOffset()` call after load is insufficient: the tool's own UI font (Space Grotesk/Inter) swaps in asynchronously via Google Fonts and can change how `#topBar` wraps/sizes relative to its fallback-font layout. If that swap happens after the one-time measurement, `--top-bar-height` goes stale and the sticky panel misplaces. Fixed with a `ResizeObserver` on `#topBar` instead of event-driven re-measurement. **Not present in `turbo_preview_artifact_5.html`** (which only re-syncs on window `resize`).

## D023 — [Export scope] Dot-prefixed layers are never rasterized (all versions)

`NO_EXPORT_PREFIX = "."` — dot-prefixed layer names are skipped entirely during tree walks. Long-standing convention referenced by ID (`D023`) directly in code comments, predating this reconstruction.

## D024 — [Rasterization] Some layers export as `-2x` with no signal in `export.json` (all versions)

Confirmed against a real package: a layer with a plain name, `visible:true`, and no distinguishing flag was nonetheless exported as a `-2x`-suffixed file. The exporter decides this at rasterize time on a signal not present in `export.json`. Rather than guess which layers get this treatment, the image renderer retries once with a `-2x.png` variant on load failure before marking the asset missing.

## D025 — [Shapes] Fill color is data-driven (`fillEnabled` + adjustment color), never name-based (all versions)

Explicitly tried excluding shapes by name (e.g. "frame", "isi") twice; both times a real counter-example turned up — an "isi" instance with genuine fill data, and separately a "frame" whose fill was the actual intended white background behind "No design available" copy. The data itself is more reliable than guessing intent from a name. Trade-off accepted: structural marker layers that happen to carry leftover fill data will render as a plain color swatch rather than nothing — considered acceptable for a QC tool (an approximate colored box beats invisibility).

## D026 — [UI-chrome layers] Exclusion by name/role, not by layer type (all versions)

`NEVER_RASTERIZED_NAME_PATTERNS` (`tabbuttons`, `navigation_bottom_border`, `navigation_preview*`, `button-jump*`, `playicon`, and `isi` as of 7.4.1) are interactive UI-chrome components that stay live/clickable in the real exported ad rather than being flattened to an image — confirmed against a real package that no PNG exists for these under any layer ID. These are legitimate smart objects (layerKind 5), so the exclusion must be by name, unlike the layerKind===4 shape skip.

**Revised in 7.21.0 (D160):** `button-jump*` is no longer excluded. Every sample package checked ships a PNG for it, so the original "no PNG exists" evidence does not hold for that pattern. The other patterns are unchanged.

## D027 — [Video] Video source resolved via master's `videoPlaylist` folder naming convention (all versions)

Each `videoPlaylist` entry is a layer literally named `"{videoId} : {videoFileName} [{posterSecondOffset}]"` (confirmed real example: `"v1 : video1.mp4 [0]"`). A `video [v1]` (or `video [v1, v2]`) marker layer resolves its first videoId against this map rather than guessing a filename from its own name.

## D028 — [Rendering philosophy] Always render at true 1:1 pixel scale (all versions)

`computeScale()` always returns `1`. The page scrolls if artboards don't fit the viewport rather than auto-fitting/shrinking — the point of a QC preview tool is seeing true size, not a scaled approximation.

**Scoped exception (D043, v7.7.0):** `mobile-instream` in focused Preview mode may present the full-resolution stage through a production-matched 0.5× viewport, with an explicit 1× reviewer toggle. This does not alter source geometry or apply in Compare mode.

## D029 — [Underline pairing] Scope underline detection per-instance, not per-group (all versions)

A naive "this group contains an Underline-named shape somewhere" check wrongly forces every text layer in that group onto tight bounds, even headline/body copy sharing a parent with an unrelated footer-link underline (confirmed in real packages). `findPairedUnderlines()` requires the candidate to sit just below (or within, for multi-line) the specific text layer's own tight bounds **and** overlap it horizontally — falling back from direct siblings to "avuncular" (parent's-siblings) layers when one real package nests footer-link text an extra grouping level deeper than its underlines.

## D030 — [Text parity] v7.5.0 introduced an interim adaptive resolver without a corresponding documentation update

`turbo_preview_artifact_7_5_0_8.html` declares `PREVIEW_BUILD = "7.5.0"` and replaces the prior fixed kerning-buffer path with an adaptive post-font width resolver. It infers a Photoshop target line count, searches widths, excludes explicit-break text, and may compress line height to fit an authored frame. This source revision was not reflected in any project document, and the file name's fourth numeric component is not a valid SemVer form.

**Decision:** treat v7.5.0 as the reconciled baseline, not as the verified production-parity implementation. Direct production source and a COSENTYX layer-185637 input/output capture have now shown that production uses glyph geometry, paragraph/span DOM, a five-candidate width search, and alignment offsets instead. The next PATCH release must replace this interim path and normalize the artifact filename; its evidence and final behavior are recorded in the follow-up decision.

## D031 — [Text parity] Port recovered production PSD text synchronization (v7.5.1)

Recovered `vdx-container-turbo.js` exposes production's `syncTextWithPsd()` implementation, and the COSENTYX layer-185637 capture supplies an input/output reference: a fixed 260px × 88px wrapper becomes 260.711px wide and its three paragraphs receive `top: -3px` / `left: -0.210938px`. Production creates paragraph/lexical-span DOM, measures the clone's canvas/DOM glyph bounds, only searches when rounded glyph dimensions exceed the authored wrapper, evaluates the native width plus at most five candidates using `min(10, minSpanWidth)`, selects by total error (then height, width, delta), and applies paragraph offsets. It does this for every `adjustAsPsd` text layer; explicit returns, single-line text, and CTA labels are not exceptions.

**Decision:** `turbo_preview_artifact_7_5_1.html` replaces the v7.5.0 line-count resolver, height compression, explicit-break exclusion, intrinsic single-line widening, and CTA-frame substitution with a modular port of that production algorithm. It preserves the text layer's fixed PSD bounds, production font-family identity (including `Flama-Medium`), lexical paragraph/span topology, candidate limits, and final paragraph offsets. Syntax checks passed, and the parser successfully loaded all supplied COSENTYX DTC/HCP, SPIRIVA, Natrelle, and Ipsen packages. A rendered visual diff against the live production URL remains the final release-approval check because this environment blocks local `file://` browser rendering.

---

## D032 — [Gallery controls] Preserve PSD visibility and render circular progress geometry (v7.5.2)

The renderer already walks `dots`, `arrows`, `slideProgress`, `progressBar`, and `circularBar` through the selected PSD tree, so their group and ancestor `visible:false` flags are the authoritative static visibility source. The supplied exports show that this is not a global rule: COSENTYX/SPIRIVA commonly author arrows and `circularBar` visible while dots/progressBar are hidden, while Ipsen has both visible and hidden arrow/progress instances. In particular, SPIRIVA 728×90's supplied `export.json` marks `arrows: true`, `slideProgress: true`, `progressBar: false`, and `circularBar: true`; a contrary PSD/production capture must be treated as newer evidence, not generalized into a global arrow-hide heuristic.

The generic renderer lost two visible elements inside `circularBar`: `indicator` is a fill-less vector with a white authored colour, and `playIcon` is a non-rasterized smart object. Recovered production component CSS confirms that the real control uses a circular progress stroke and play glyph. **Decision:** v7.5.2 keeps all control visibility data-driven, renders only `circularBar/indicator` as a 1px colour-derived ring, and recreates only the `circularBar/playIcon` bounds as a white CSS triangle. It leaves dynamic progress timing, hover/disabled behavior, and any production-only visibility policy out of scope until package-specific production configuration is captured. Syntax validation passed; all five supplied packages contain the expected circular indicator/play pair where authored.

---

## D033 — [Gallery controls] Use recovered SVG geometry for circular progress primitives (v7.5.3)

The refreshed SPIRIVA package is valid and changes every `arrows` group to `visible:false`, resolving the prior stale-export conflict without any renderer override. Its visible `circularBar` contains a 21px filled green `frame`, a 17px fill-less white vector `indicator`, and a 20×22 non-rasterized `playIcon` smart-object wrapper. The v7.5.2 CSS triangle mistakenly filled the wrapper, making the play glyph much too large.

Recovered production `vdx-components-turbo.js` supplies the exact play path (`M0,0L30,20L0,40Z`) and styles its control glyph at 30% of the wrapper, centred. **Decision:** v7.5.3 uses inline SVG for both elements: an SVG circle over the indicator's precise PSD bounds with its exported 1px white stroke, and the recovered play SVG path centred at 30% of the `playIcon` wrapper. This is static QC geometry only; live progress fraction/animation remains out of scope until verified production state is supplied.

---

## D034 — [Gallery controls] Reconstruct non-rasterized mute/unmute SVG controls (v7.5.4)

In the refreshed SPIRIVA export, eight visible `circularBar` instances include `muteIcon` as a `layerKind:5` Smart Object without a matching PNG or custom asset. The generic image path therefore requested a nonexistent `muteIcon-{id}.png` and visibly exposed the missing-asset placeholder. The production `j.ad.html` corroborates that mute is supplied by separate player assets, while `vdx-components-turbo.js` supplies the exact inline SVG mute/unmute paths, default white colour, and 24×18 control geometry.

**Decision:** add `muteIcon`/`unmuteIcon` to the non-rasterized component list and reconstruct them only under a visible `circularBar`, using those production SVG paths. The static QC renderer uses the exported `muteIcon` state; it does not simulate click/video state transitions. The helper caps a mute glyph at the production 24×18 dimensions and centres it in the exported PSD wrapper, while preserving authored visibility and avoiding a replacement for controls outside `circularBar`.

---

## D035 — [Size selection] Make “All sizes” an explicit, reversible action (v7.5.5)

The Size row previously displayed “All sizes” as a passive status span even though the preview already maintained a multi-select `includedNames` set. That made clearing or restoring all sizes require individual chip clicks. **Decision:** replace the status span with an `aria-pressed` segmented button. It selects all available size entries from any partial state, clears the set when already fully selected, and turns Compare mode off before selecting all so the comparison cap cannot yield an incomplete result.

---

## D036 — [Text layout] Preserve explicit blank PSD paragraphs (v7.5.6)

The Ipsen 300×250 reference layer `221946` contains `\u0003\u0003` between the second reference and the copyright line. After normalization, that is an intentional empty third paragraph. The HTML renderer correctly created that `<p>`, but its reset `margin: 0` and lack of content produced no line box, collapsing the authored gap.

**Decision:** when a normalized paragraph separator closes a genuinely empty paragraph, place a `<br>` in that paragraph before starting the next one. The element reserves exactly one authored line-height but contributes no glyph span, so the recovered production glyph measurement and per-paragraph offsets remain unchanged. Do not add generic paragraph margins or spacing heuristics.

---

## D037 — [QC tooling] Package-wide optical-kerning scan + live sync-failure tracking (v7.6.0, new capability)

`syncTextWithProductionPsd()` itself is unchanged from D031 — this adds a reporting layer around
it, not a change to the algorithm. `scanPackageKerningRisks()` walks every artboard once at load
time and flags any text layer using Photoshop's `opticalKern` mode (undetectable by browsers,
D029/D031 area), classified by `classifyKerningRisk()` as `layout-risk` (wrapped text — kerning
mode change can shift the line count) or `cosmetic` (single-line text — kerning mode change is a
few px of letter-spacing only, never re-wraps).

Separately, a `MutationObserver` watches every rendered `.cp-text` node's `data-wrap-unresolved`
attribute live, surfacing any layer where `syncTextWithProductionPsd()` could not resolve a
candidate width — this is a genuine synchronization failure (not an optical-kerning cosmetic
note) and is deliberately kept as a separate, more severe list in the panel.

**Known limitation, not yet addressed:** `unresolvedWrapLayers` is only cleared on a fresh
package load. A layer that fails sync once and later succeeds (e.g. after a font finishes
loading on a re-visited tab) is not removed from the panel — the entry can outlive its cause
within a session. Flagged here per this reconstruction; not fixed in v7.6.0.

**Current-source note:** D042 supersedes this historical MutationObserver/session model with event-driven visible-state failure refresh plus a separately gated every-state audit.

## D038 — [UI] Control panel and comparison-layout redesign (v7.6.0)

Replaces the checkbox/segmented-button control row (03-UI-UX-Guidelines §4–§5, pre-7.6.0) with:
a dropdown size-popover (single-select radio in Preview mode, multi-select checkbox in Compare
mode), a segmented Compare/Preview view-mode switch (replacing the single stateful "Compare:
Off/On" toggle), a next-tab arrow control, and a package-load default of exactly one size
selected (`preferredEntries(1)`) rather than the previous default.

Compare mode's artboard layout is reworked from a flat wrapping grid into a fixed hero/wide/
banner/tall/square bento arrangement, with a `wide-bento` (two-column) variant active at
viewport ≥1988px and `compact-bento` (stacked) below it.

**Underlying engine unaffected** — `parseExport`, `collectRenderablesWithSelection`, and
`paintArtboard` are unchanged; this is a chrome-only revision. See 03-UI-UX-Guidelines.md for
the updated control descriptions and token values.

**Open issue flagged during this reconstruction (not yet fixed):** the file's `<style>` block
defines `:root` design tokens and several component rules (`#topBar`, `#controlPanel`, `.chip`,
`.drop-card`, etc.) **twice** — an original block matching pre-7.6.0 tokens, followed by a
"simplified UX prototype shell" block with different values that wins on cascade order alone.
This is not a styling choice, it's leftover superseded CSS that happens to still parse; see
Tech Spec §8 open issues. Do not treat the first block as intentional fallback styling in future
edits — it should be deleted, not built around.

## D039 — [Stabilization] Resolve v7.6.0 review findings before release

The v7.6.0 stabilization pass keeps the rendered workspace design while consolidating the
base and prototype CSS declarations into one canonical selector/token set. The earlier block
could not safely be deleted wholesale because the later shell was only a partial override;
the merge preserves base-only structural properties and later values where they conflicted.
Dead registration-mark and obsolete compare-limit selectors were removed.

Text-sync QC now has a real unresolved outcome for non-finite measurement or candidate-search
non-convergence. Findings use stable artboard + layer-ID keys, remain distinct when two layers
contain identical copy, and are removed when the same layer later synchronizes successfully.
Legitimate empty text is not reported as a sync failure. The visible "Review text (N)" button
now surfaces the count previously computed into a hidden summary element.

Compare mode is confirmed as all-available-sizes behavior for the redesigned bento workspace;
the stale four-size documentation applied only to the earlier Artifact UI. The 1987px CSS
mirror of `WIDE_BENTO_MIN_WIDTH = 1988` was removed: JS selects a layout class and CSS styles
that class without repeating the number. The build tag is restored as a subdued QA-traceability
badge. JSZip 3.10.1 is embedded in the artifact so ZIP loading works without the CDN.

## D040 — [Text layout] Scale leading onto transformed text's implied-size basis (reconciled in v7.7.0)

`getTextStyle()` already used `impliedFontSize` when present but raw `leading` has no guaranteed implied counterpart in the renderer path. The code computes `sizeCorrection = sizePt / rawSize` and multiplies character- or paragraph-style leading by that ratio. This behavior is present in the preserved v7.6.0 source but had no decision trail.

The original TR-001 fixture confirms the arithmetic: layer 194671 stores raw size `26.0948906`, implied size `30`, and raw leading `26.9647198`; the correction produces approximately `31`, matching the descriptor's `impliedLeading`. This resolves the leading-basis half of TR-001. It does **not** change wrapping width: `textBoundsOf()` still uses the tight `bounds` route from D002, so the `BONE-BUILDING` hyphen-break symptom is not claimed resolved. The fresh-layer comparison ZIP referenced by TR-001 was not present for an A/B render in this pass.

## D041 — [UI regression] Render registration marks only on Compare artboard cards (v7.7.0)

The v7.6.2 source created four `.reg-corner` nodes for every artboard card on every render while `.cp-artboard-card .reg-corner { display:none }` suppressed them unconditionally. This contradicted the Compare-card motif documented in UI/UX §3 and wasted per-render DOM work.

**Decision:** remove the suppressing CSS and create/add the `reg-mark` class and corner nodes only when `compareEnabled`. Focused Preview creates none; Compare creates four visible corners per card. Browser verification with a six-artboard package produced 24 visible corners in Compare and zero in Preview.

## D042 — [Text QA regression] Baseline disclosure must not depend on `?textQA=1` (v7.7.0)

In the reviewed v7.6.2 source, `TEXT_QA_ENABLED` controlled `body.text-qa-mode`, the only dashed failure-outline selector, `buildKerningQC()`'s early return, `runTextQaAudit()`, and the top-bar badge. No CSS targeted `data-kerning-risk`, so the documented amber marker never rendered. This made the D037/D039 disclosure path silent unless a reviewer knew the query parameter. The point at which that gating entered the unlogged 7.6.1/7.6.2 interval is not reconstructed.

**Decision:** baseline disclosure is always on. Optical-kerning layers use dotted amber `[data-kerning-risk]` outlines and the package-wide static findings list. Genuine visible-state `measurement-failed` results use dashed red `[data-text-qa-failure="true"]` outlines. The existing `csm:text-measured` event refreshes the current-state failure list directly from connected stage nodes, without restoring the stale `MutationObserver` design described by the old spec. `buildKerningQC()` shows **Review text (N)** whenever either baseline category exists.

`?textQA=1` remains an additional developer/QA mode: it adds `body.text-qa-mode`, shows the reworded **Full Text QA audit** badge, runs `runTextQaAudit()` across every valid artboard × tab × slide, includes calibration/edge-crop observations, and retains **Copy case** Markdown export. The query flag gates only that eager scan, never baseline markers or discovery.

## D043 — [Mobile instream] Add a focused Preview Fit/1× presentation toggle (v7.7.0, new capability)

The preserved v7.6.2 source contains a previously undocumented mobile-instream presentation path. `computeScale()` remains `1`, but focused Preview defaults the 970×546 `mobile-instream` stage to `MOBILE_INSTREAM_DISPLAY_SCALE = 0.5` inside a 485×273 viewport. A Fit/1× segmented control switches presentation without changing PSD geometry or text synchronization. Compare mode deliberately provides neither the overlay nor the 0.5× presentation.

This is the sole scoped exception to D028 and is formally released/documented as a MINOR capability in v7.7.0. Browser verification confirmed Fit at 485×273 with a 0.5 transform, 1× with no viewport transform, and no scale overlay in Compare.

## D044 — [Nav] Reconstruct missing compound-path tab-pill geometry (reconciled in v7.7.0)

`getShapeClipPath()` contains an undocumented fallback already present in the preserved v7.6.0 source. It triggers only when a shape's `keyOriginType[]` includes `keyShapeInvalidated: true` and rendered width/height are nonzero. In that descriptor state, exported path points are absent, so the renderer reconstructs the production-supplied 106×28 pill path: curved shoulders remain constant while the flat center stretches or contracts with label width.

This is confirmed against real package data: the COSENTYX DTC export marks `tab1_active`, `tab2_normal`, and `tab3_normal` with repeated `keyShapeInvalidated: true` entries and supplies no authored point list. The fallback remains signal-driven rather than name-driven; ordinary shapes still use their exported radius/rectangular treatment.

---

## D046 — Reconcile supplied capture source with the documentation baseline

The confirmed latest input is `turbo-preview-7_7_1_3.html` from Downloads. It declares `PREVIEW_BUILD = "7.7.1"`; the existing documentation described a 7.7.0 baseline. The supplied conversation describes later tolerant capture that is absent from this input. Neither the filename suffix nor conversation is sufficient to reconstruct a release history.

**Decision:** preserve the exact input at `preview/archive/turbo-preview-7_7_1_3.html`, retain existing 7.7.0/7.7.1 files, and identify the new user-facing capture capability as 7.8.0. Historical document sections remain labeled as baselines, with explicit screenshot addenda and a dedicated current specification. Do not retrospectively label all intervening changes. D045 remains unassigned.

## D047 — Harden preview screenshots and separate completeness from fidelity (7.8.0)

**Decision:** keep local capture with embedded html-to-image and JSZip; add all/selected-size planning, safe unique paths, tolerant/complete-asset policies, package resource handling, used-font/text readiness, PNG dimension checks, complete outcome manifests, memory/wait budgets, cancellation, affected-state retry, retained download, and a visible issue report. Keep live font links attached. QA Studio imports 7.8.0 and follows its capture busy state. Package buffers construct their File and input event inside the iframe, and a ping/ready handshake covers early srcdoc loading.

A missing shared disclaimer image must not erase every PNG in tolerant mode; every omission remains an incomplete capture rather than an inferred decorative exception. Conversion timeouts end scheduling because the embedded converter cannot be aborted. Video snapshots force a zero-time seek and presentation waits; transparent or unreadable decoded frames are warnings or policy failures, never unqualified success.

**Validation:** twelve production-function and iframe-bridge tests pass. Generated browser fixtures verify modeled-state coverage, original mobile-expandable dimensions, PNG retry/nested assets, tolerant and complete-asset outcomes, selected scope, subset retry, cancellation accounting, and ZIP CRC/dimension/pixel roundtrip. Broader browser/font/production parity remains a release gate, documented in `08-Screenshot-Capture-Tool.md` and `09-Screenshot-Capture-Analysis.md`. A production Playwright service is specified as proposed work and is not implemented.

---

## D048 — Correct capture diagnostics, defaults and video timing (7.8.0 follow-up)

**Evidence:** the user's manifest had 53 exported PNGs, all degraded, with zero failed jobs. Repeated template-path, inherited-font and Text QA warnings obscured actual capture coverage.

**Decision:** restore default 2×; seek videos at 5 seconds or just inside the end of short clips and record seek metadata; resolve `$LOC$assets/` against canonical export-root assets with exact/unique fallbacks; inspect fonts only on direct text nodes; keep Text QA notices separate from capture completeness. Only jobs without PNGs enter the failures file; warnings and notices use a separate file. Simplify and theme the capture dialog. Latest source remains 7.8.0, corrected in place.

**Validation:** the related SPIRIVA sample exported 52/52 states at 2× in tolerant and strict modes with zero capture failures or asset warnings, all PNG dimensions and ZIP CRCs verified; 135 Text QA notices were preserved. The supplied 53-state revision itself was not available as an exact matching ZIP.

---

## D049 — Generate an honest CSM review PDF from modeled evidence (7.8.3)

**Evidence:** the supplied 47-page CSM reference PDF combines video checkpoints, desktop and mobile main-unit states, expandable teaser/engaged examples, instream presentations, device/player casing, OTT, and full ISI. Turbo QA Studio models main-unit states and now exposes package teaser assets, but it does not model the VPM hover transition, mobile instream in every package, or presentation casing.

**Decision:** create an optional landscape review PDF in the browser from successful 2× capture PNGs, package-video checkpoints, available teaser assets, and full-ISI text. Put the PDF inside the ZIP and retain a direct PDF download. State the unsupported production layers on the cover rather than fabricating casing or transition frames. Record PDF status and coverage in the capture manifest. A PDF failure remains isolated from valid PNG output.

**Versioning:** the user explicitly requested a patch build from the confirmed latest source `preview/archive/turbo-preview-7.8.2.html`; the delivered source is `preview/archive/turbo-preview-7.8.3.html` with matching app import, bridge token, and build tag.

---

## D050 — Rebuild the review PDF against the supplied CSM reference (7.8.4)

**Evidence:** direct comparison found that the 7.8.3 output had 28 generic card-based pages, a generated cover, gray content surfaces, sparse layouts, no presentation casing, and a four-page full-ISI appendix. The 47-page `USA-938-80400.pdf` reference uses a white 16:9 page, compact gray section bar, direct creative placement, fixed section sequence, size-specific page densities, phone/player/OTT presentation frames, and one dense full-ISI page.

**Decision:** replace the generic composer with a reference-specific document template. Preserve successful 2× PNGs as evidence, group supported sizes using the reference order and density, add review-only phone/player/OTT frames, place teaser assets directly, and typeset full ISI on one page. Omit unavailable sections rather than creating false evidence. Keep the VPM hover transition explicitly unsupported and describe presentation frames as approximations. Use 5-, 12-, and 15-second video checkpoints so the first review image follows the requested 5-second policy and avoids the blank intro sample.

**Validation:** the representative eight-size package generated 41 pages with all 16 reference section categories, a 960×540-point page box, zero capture failures, and a CRC-valid ZIP. The reference has 47 pages; the remaining difference comes from package-specific state counts and unavailable production-only states rather than the page template.

**Versioning:** the user confirmed `preview/archive/turbo-preview-7.8.3.html` as the latest source. The patch is `preview/archive/turbo-preview-7.8.4.html`, with matching app import, bridge token, tests, and build tag.

---

## D051 — [Nav] Center the natural tab wrapper inside every horizontal placeholder (7.8.12)

**Evidence:** live production DOM inspection of Ipsen 300×600 showed a 300×28 outer menu with a centered, naturally sized wrapper: the wrapper's computed content width was 275.289px plus 36px horizontal padding, giving an outer width of 311.289px and an x-position of -5.640625px. The production menu uses `justify-content:center`; the local preview had been forcing `flex-end`, shifting the tab row in both Ipsen 300×250 and 300×600. The Ipsen export confirms 300px horizontal `tabButtons` placeholders at top 219 (300×250) and top 849 (300×600), each 28px high.

**Decision:** keep the per-size placeholder width as the menu frame, center the horizontal wrapper, and preserve its natural intrinsic width, 24px gaps, 18px content-box padding, 22px height, and visible overflow. Do not replace this with a universal width or right alignment. Two-tab and three-tab menus share the layout rules but retain campaign-specific font metrics and resolved widths.

**Validation:** the production specification is recorded in `doc/11-Tab-Navigation-Production-Spec.md`; the 7.8.12 patch build and test suite pass.

**Versioning:** `preview/turbo-preview-7.8.12.html` is the current patch source imported by `app/page.tsx`.

## D052 — [Nav] Exported tab title typography is authoritative (7.8.12)

**Evidence:** a Vonjo-specific `13px` title-size override had been introduced from a live DOM measurement. That made the preview correct only for one observed campaign while violating the package contract: each creative's active and normal tab title styles are authored in `export.json`, and those values must remain the source of truth.

**Decision:** remove all campaign-specific navigation font-size overrides. For every creative and every tab state, use the exported title font family, size, weight, color, tracking, and state style. Live production measurements remain validation evidence, not replacement styling data.

**Versioning:** the correction is included in `preview/turbo-preview-7.8.12.html`, which remains the current app source.

## D053 — [Nav] Per-size exported placeholder owns menu placement and frame width (7.8.12)

**Evidence:** Ipsen `export.json` defines separate `tabButtons` bounds for each artboard, including right-pinned 970×250 and 728×90 menus and full-width 300×250/300×600 menus. The renderer still contained measured Vonjo/Pure widths as campaign-specific substitutions, which could make placement diverge from a package's exported bounds.

**Decision:** use the current artboard's exported `tabButtons.left`, `top`, `width`, and `height` for the outer menu frame on every creative. Use master navigation data only for tab labels and active/normal visual styles. Do not hard-code menu widths by label sequence or campaign.

## D054 — [Nav] Derive horizontal wrapper alignment from exported anchoring (7.8.14)

**Evidence:** live Ipsen production measurement shows `970x250` uses `justify-content:flex-end` for its right-pinned 300px placeholder, while `300x250` and `300x600` use `justify-content:center` for left-pinned 300px placeholders. The same right-pinned behavior applies to the 728×90 layout. A single global alignment cannot match all sizes.

**Decision:** compute `rightPinned = (tabButtons.left + tabButtons.width) ≈ artboard.width` from `export.json`. Use `flex-end` for right-pinned horizontal menus and `center` otherwise. Keep the menu frame position and width directly sourced from the same exported placeholder.

## D056 — [Findings] Replace the broad CTA disappearance warning (7.8.16)

**Evidence:** Ipsen's two 160×600 paragraph-text CTA labels exist in production.
The original Tryptry Mobile Instream label is omitted, with a user-reported
point-text repair; the later export instead contains an unsupported `copy_new`
image. Page 6 of the export guide says other button children are ignored.

**Decision:** Remove the universal, high-confidence paragraph-text warning.
Keep an informational production review scoped to Mobile Instream, explicitly
disclosing that omission is unconfirmed for the current label. Add a documented
ignored-image finding with a Photoshop repair. Match CTA profiles and account
for background generator/retina names, excluded subtrees, and unrelated action
roles. Do not infer a missing label when valid background artwork can contain it.

**Validation:** Authentic descriptor fixtures cover both Tryptry revisions and
the working Ipsen labels. The 7.8.16 preview is byte-identical to 7.8.15 except
for its build identifier; this release changes QA classification, not rendering.
See `16-CTA-Warning-Investigation.md` and `17-CTA-QA-Correction-Plan.md`.

## D057 — [Findings] Distinguish internal spacing from line-end padding and show the affected layer (7.8.17)

**Evidence:** the Ipsen export contains seven values such as `Impact of Fatigue  ` and `PBC=primary biliary cholangitis.  \r`. The repeated whitespace is at the end of the Photoshop text value, not between visible words. The existing broad spacing check therefore reported layout padding as a copy issue.

**Decision:** keep internal repeated spacing as a Copy note. Report whitespace before a line ending as a separate low-priority informational note that explains it may be intentional padding. Add a `Show in preview` action that selects the matching artboard, tab, and slide and temporarily outlines the exported layer by its layer ID. If the layer has no renderable element, keep the location and explain that the layer can only be reviewed in Photoshop.

**Validation:** regression coverage distinguishes internal spacing from trailing line-end padding. The preview bridge accepts finding context without changing text-rendering behavior.

## D058 — [Findings] Use a compact play icon for preview pinpointing (7.8.19)

**Evidence:** the first icon-only action still sat on its own row and was larger than the compact play affordance used in the production showcase.

**Decision:** place a smaller blue play icon inline with the size/tab/slide location chips. Keep the accessible label and tooltip, and preserve the same artboard, tab, slide, and layer highlight behavior.

**Validation:** the application build and full automated suite pass with the icon-only action.

## D059 — [Findings] Mark detected whitespace in the affected copy (7.8.19)

**Evidence:** spacing findings identified the layer but left the exact extra characters implicit, making it hard to tell whether the note referred to a visible gap or exported padding.

**Decision:** show an Affected copy line for spacing findings. Render spaces as `·`, tabs as `⇥`, line endings as `↵`, and apply a yellow marker to the characters that triggered the finding.

**Validation:** QA regression tests assert the highlighted range for both internal spacing and trailing line-end padding.

## D060 — [Preview] Retire legacy Review Text and Structure QA panels (7.8.19)

**Evidence:** the Findings workspace now provides the user-facing QA results and canvas pinpointing; the preview’s older diagnostics panels duplicated that work and exposed internal calibration details.

**Decision:** hide the legacy panels, disable their eager scans, and remove their text outlines from the preview surface. Keep production text measurement active because it is part of rendering parity, and keep the Findings bridge active.

**Validation:** the full automated suite, type check, and application build pass with the panels disabled.

## D061 — [Preview] Make spacing pinpoint highlights visibly blink (7.8.19)

**Evidence:** the spacing pinpoint correctly received the existing highlight class, but the prior soft opacity/color animation was too subtle on one- or two-space spans to be perceived as an active marker.

**Decision:** keep the existing yellow highlighter and its current 3.5-second cleanup, but alternate clearly between a yellow highlight with a short glow and no highlight using a stepped animation. This keeps the marker visible without adding a rectangle outline or changing rendered copy.

**Validation:** the full automated suite, type check, application build, and whitespace pinpoint bridge remain passing.

## D062 — [Preview] Blink dotted pinpoint outlines (7.8.19)

**Evidence:** non-spacing findings use the dotted canvas outline, which remained static even after spacing highlights were made visibly animated.

**Decision:** animate the dotted outline with the same stepped on/off rhythm as the whitespace marker. The outline continues to be removed by the existing finding timeout, and the rendered copy remains unchanged.

**Validation:** regression coverage asserts the outline animation and the full suite, type check, and application build pass.

## D063 — [Preview] Keep size state consistent when opening findings (7.8.19)

**Evidence:** opening a size from a finding could retain the preview's previous comparison mode or gallery slide. The same artboard could therefore render with a different state than when the user selected that size directly.

**Decision:** finding navigation always switches to single-size mode, resolves the finding's tab and slide when supplied, and resets to the selected size's first slide when no slide is part of the finding. Direct size selection also resets the slide before rebuilding its controls.

**Validation:** the preview regression checks cover the state reset hooks; the full suite, type check, application build, and diff check pass.

## D064 — [Preview] Preserve the authored canvas origin while pinpointing (7.8.19)

**Evidence:** reproducing a 970×250 spacing finding showed the stage's hidden scroll container at `scrollTop: 19`, while direct size selection stayed at `scrollTop: 0`. `Element.scrollIntoView()` was scrolling the internal stage instead of only revealing the artboard card, which shifted the creative upward.

**Decision:** reveal the outer artboard card and reset the stage scroll offsets to zero before and after the reveal. Pinpointing can move the page to the finding without changing the authored canvas geometry.

**Validation:** the reproduction path was measured in the running app, and the full suite, type check, application build, and diff check pass.

## D065 — [Text parity] Withdraw paragraph-frame substitution and restore tight hosts (7.9.8)

**Status:** Initial implementation withdrawn after visual regressions. The original Tryngolza diagnosis is superseded by the live-production shape evidence in D066.

**Confirmed evidence:** Tryngolza layer 243085 exports tight `bounds` of 192×109px and `boundingBox` of 196×120px. The transformed `textShape.bounds` approximately matches the latter. This establishes what Photoshop's design-time frame is; it does not establish which rectangle production passes to its synchronizer. The supplied `vdx-container-turbo.js` reads existing inline CSS and contains no export-to-host conversion. Catalog section 12 already records a live production example using tight bounds despite a larger, corroborated paragraph frame.

**Rejected decision:** the initial 7.9.8 implementation replaced tight hosts with matching design-time frames. The descriptor audit accepted 311 Tryngolza, 196 SPIRIVA, and 134 COSENTYX DTC text layers. That was a broad geometry change, not a narrowly validated correction. Larger frames change wrapping, alignment and the synchronizer's vertical-centering offsets. User screenshots subsequently confirmed overlapping text in SPIRIVA, COSENTYX DTC and Ipsen.

**Correction:** restore D002/D031 and the exact 7.9.7 renderer, retaining only the 7.9.8 build identifier. Do not infer production host geometry from agreement between two Photoshop descriptors. Any future change requires the affected production element's actual input CSS and paragraph/run topology, followed by rendered comparison.

**Validation correction:** the initial cross-package checks parsed exports and counted descriptor matches; they did not render or compare screenshots. The initial passing tests encoded the proposed frame-selection policy, so they could not establish production parity. The replacement regression asserts tight-host preservation and exact source equivalence to 7.9.7. The available browser tool rejects `file://` pages, so local visual acceptance must not be claimed.

**Versioning:** corrected in the existing 7.9.8 build to remove the regression introduced by this task. Earlier builds and unrelated workspace changes are preserved.

## D066 — [Shape parity] Use authored corner radii for ordinary shape layers (7.9.9)

**Evidence:** the supplied [Tryngolza production showcase](https://showcase.vdx.tv/cc/n/0/#FgjxqA/10) was inspected in Desktop Inframe 300×600, Why Lower?, slide 2, with gallery playback paused. Production layer 243083 is 217×218px with `border-radius: 14px`. The latest ZIP independently exports shape origin type 2 and four 14px corner radii. The original local screenshot instead shows an ellipse. The ordinary shape collector used `isRoundShape(layer) ? "9999px" : null`; `isRoundShape()` includes origin type 2, so it discarded the authored rounded-rectangle radii. The existing `getShapeBorderRadius()` helper already handles those radii but was only wired into other shape paths.

The production text layer 243085 has a synchronized width of 194.625px and a 109px host height, 13px Poppins type, line-height 1.2 and paragraph offsets of -0.25px/0px. Its seven displayed lines match the original local screenshot's breaks. The visible difference explaining the apparent escape is the background silhouette. Production does not substitute the 120px design-time text-frame height.

**Decision:** ordinary shapes now call `getShapeBorderRadius(layer)`. This preserves asymmetric and zero-valued corners, reuses existing scaling at paint time and retains the existing ellipse/plain-rectangle fallback. No text geometry, font, paragraph or synchronization code is changed. The implementation delta from corrected 7.9.8 is one radius-wiring line plus the version identifier.

**Validation:** functional tests evaluate the complete engine, collect ordinary shapes and paint their CSS; they cover the live production fixture, asymmetric corners, half-scale output and ellipse/plain-rectangle behavior. `scripts/verify-shape-radius-parity.mjs` traverses all 229 selectable states across Tryngolza, SPIRIVA, COSENTYX DTC and Ipsen. It verifies 30 authored-radius corrections and no other render-model changes, including all 852 collected text instances. These are model/CSS checks, not pixel comparisons. The production screenshot and DOM were observed directly; local browser pixel validation remains blocked by the browser tool's `file://` policy.

**Versioning:** new patch build 7.9.9 from corrected 7.9.8, under the user's existing authorization for a new patch build. The app automatically selects the highest semantic preview version.

**User acceptance — 2026-10-14:** the user confirmed that the 7.9.9 fix works correctly in the local preview. This closes the reported Tryngolza rounded-panel/apparent-text-overflow issue. This confirmation applies to 7.9.9; it does not establish acceptance of subsequent builds or replace the recorded limits of automated validation.

## D067 — [Mobile expandable] Apply one global 375×622 responsive contract (7.9.10)

**Evidence:** live 375×622 testing of build 7.9.9 covered six supplied packages (Tryngolza, Ipsen, TRYPTYR, Alprolix, SPIRIVA and COSENTYX DTC) and 77 UI-exposed states. The ISI remained 428px wide at x=-26.5 and was cropped without a usable internal content width; at least 12 states contained visible text collisions; circular/video controls retained 428px coordinates and were clipped or offset by 26.5px; and the global tab/slide union exposed 33 selections unavailable on the focused artboard. The old responsive vertical helper shortened full-width video and then shifted individual leaves whose top crossed the new video bottom, splitting related copy, CTA and disclosure siblings. The supplied production container source, `vdx-container-turbo.js` 3.13.8-0, also confirmed that text width candidates use padding-left plus text-indent and retain the most-negative text-indent; padding-right is not part of that basis.

**Decision:** use one package-independent responsive policy. ISI fills the 375px host at x=0 and scrolls its content vertically. Full-width video contracts proportionally; contained video remains center-pinned; circular controls select a left, center or right anchor from their authored position. Preserve authored vertical coordinates rather than shifting individual leaves at the shortened video boundary. In Preview mode, derive tab/slide controls from the selected artboard only; Compare mode may aggregate included artboards. Align text candidate scoring with the supplied 3.13.8-0 source. No campaign, layer ID, copy string or package-name exception is introduced.

**Validation:** a live 375×622 pass over the same six packages covered all 42 valid focused states after control scoping. It found zero unavailable selections and zero detected text/content overlaps. Every checked ISI measured 375px wide at x=0 with internal vertical scrolling; centered TRYPTYR video and its circular indicator shared x-center 187.5; right-edge controls in Alprolix and SPIRIVA preserved their right gaps inside the 375px host. Structure regressions cover ISI width, full/contained video, circular left/center/right anchoring, authored vertical positions, control scoping and the production text-candidate formula.

**Versioning:** new patch build 7.9.10 from 7.9.9. Earlier builds and unrelated workspace changes remain preserved; the app selects the highest semantic preview version.

**Superseded clause:** D067's instruction to preserve every authored vertical coordinate was based on rejecting the earlier per-leaf boundary heuristic. Production inspection later established a third behavior: shift each direct sibling branch of the resized video once. D068 replaces only that vertical-flow clause; D067's ISI, horizontal pinning, control scoping and text-candidate decisions remain active.

## D068 — [Mobile expandable] Reflow direct sibling branches after responsive full-width video (7.9.11)

**Evidence:** the supplied live mobile-expandable ad (`mediaDataID=14185590`) loaded production component bundle 3.13.11-8. Its `_modifyVideoTab()` measures the active tab's resized video, computes the rounded difference between rendered and authored video height, adjusts the owning tab panel, and applies that single delta to the video's direct sibling elements. In the measured 375×622 Tryngolza state, the authored 428×241 video rendered at 375×211.16; the following `CanvasDesign` branch moved from authored y=241 to production y=211. Descendants followed through their parent branch rather than receiving independent boundary-based offsets. The separately supplied `vdx-container-turbo.js` 3.13.8-0 remains the text-conversion reference; it is not the source of this tab-flow behavior.

**Decision:** when a responsive 428×622 tab contains a left-aligned, full-width video as a direct child, compute `delta = round(authoredVideoHeight × 375 / 428 − authoredVideoHeight)`. Apply that delta once to every direct sibling branch of the video. Descendants preserve their local coordinates inside the shifted branch; the video branch receives no vertical delta. Do not shift leaves individually according to whether their top is above or below the resized video's bottom. Do not apply the rule to contained video, unrelated branches, or structures without the qualifying direct-sibling relationship. The rule is structural and package-independent; it must not depend on campaign names, layer IDs, copy strings or observed pixel values from one creative.

**Validation:** live 375×622 DOM measurements covered Tryngolza, Ipsen, TRYPTYR and Alprolix. Tryngolza, Ipsen and TRYPTYR each closed the full-width-video/content seam to `-0.156px`, the expected browser subpixel rounding overlap. Alprolix did not have the qualifying following sibling branch and retained its authored approximately `16.8px` internal content spacing, confirming the exclusion. The full automated suite passes 116/116 tests; TypeScript checks, production build and lint complete with zero errors. Regression coverage asserts one branch-level delta, unchanged descendant spacing and no movement for unrelated branches.

**Versioning:** new patch-version build 7.9.11 from 7.9.10. Earlier builds remain preserved and the app selects the highest semantic preview version.

**User acceptance — 2026-10-14:** the user confirmed the four-package test was successful and authorized rewriting the production-behavior rules around the verified sibling-flow contract.

## D069 — [Build hygiene] Use one explicit QA Studio preview pointer and archive historical HTML

**Evidence:** `app/page.tsx` used `import.meta.glob("../preview/turbo-preview-*.html", { eager: true })` and selected the highest semantic filename at runtime. Vite therefore bundled every matching historical HTML source into the production JavaScript. The pre-change production JavaScript was 15,016.96 kB (4,015.68 kB gzip). The user explicitly confirmed 7.9.11 as current; filename ordering and browser state were not used as authority.

**Decision:** QA Studio statically imports `preview/current-preview.ts`, the one documented release pointer. Only confirmed 7.9.11 remains in the runtime source directory. All 27 historical HTML files move unchanged to `preview/archive/`, and tests/scripts that intentionally use a baseline read it there. The archive is not imported by application code. No renderer source or creative-layout logic changes.

**Historical comparison:** after normalizing only `PREVIEW_BUILD`, five pairs are exact implementation duplicates: 7.8.1/7.8.2, 7.8.4/7.8.5, 7.8.15/7.8.16, 7.8.17/7.8.18, and 7.9.7/7.9.8. The complete byte-size, declared-version, reference and uniqueness register is `18-Preview-Build-Inventory.md`.

**Deletion policy:** no build is deleted in this change. Unreferenced duplicates 7.8.5 and 7.8.18 are documented as deletion candidates, but require separate explicit approval.

**Validation:** the live QA Studio iframe logged `preview.js loaded: 7.9.11`, exposed bridge state `ready`, and displayed `build 7.9.11`. All 118 automated tests and TypeScript checks passed. Lint completed with zero errors and 11 pre-existing warnings. The production build completed with the existing large-chunk warning. Main JavaScript fell from 15,016.96 kB (4,015.68 kB gzip) to 1,002.60 kB (282.16 kB gzip), a 93.32% raw and 92.97% gzip reduction. The production bundle contains one renderer marker and no sampled historical build identifiers. The current 7.9.11 HTML was not edited.

## D055 — [Text parity] Match production Shift+Enter paragraphs and narrow the finding (7.8.15)

**Evidence:** the supplied `production_v9/design.psd.zip` export has layer `221946` at `300x250 > tabComponent > tab3 > rmGallery > slide3`. Its raw `textKey` contains U+0003 between the first and second references; the two applicable paragraph-style ranges have `spaceAfter` and `impliedSpaceAfter` equal to zero. The production DOM supplied for this layer contains two paragraph elements, and the retrieved VDX Container 3.13.8-0 source confirms its text synchronization operates on existing paragraph and lexical-span DOM.

**Decision:** preserve U+0003 in raw source text while rendering it as a separate paragraph, and select its paragraph style from the source-offset range following the break. Do not treat every U+0003 as a defect. Emit a warning only when nonzero paragraph spacing follows a soft return; show the finding as a typography spacing risk with a Photoshop check.

**Validation:** regression coverage confirms zero-spacing soft returns produce no finding, nonzero spacing produces a warning, and preview paragraph structure/style selection preserves the U+0003 source character. All 86 tests pass, TypeScript checks pass, and the production build completes.

**Versioning:** `preview/archive/turbo-preview-7.8.15.html` is the current patch source imported by `app/page.tsx`; 7.8.14 remains preserved.

## Open issues carried forward (as of this reconstruction)

These are carried-forward gaps across the deprecated/baseline files, the current Artifact source, and the Standalone line:

1. **`turbo_preview_artifact_7_4_1.html`**: `PREVIEW_BUILD` constant still reads `"1.0.1"` — should be `"7.4.1"` to match filename and this doc set (D001).
2. **`index.html` / `preview.js`** (Standalone line) has not received: float-channel RGB parsing (D005), the `sizePx`-priority single-line fix (D006), master-lookup-without-a-`master`-artboard fallback (D012), the `runs`-nulling label fix (D014), duplicate-`slideN`-by-name detection (D015), ISI/disclaimer rendering (D016), vertical nav rotation (D017), tab-label scaling (D018), CTA button-frame centering (D019), per-card overflow scroll (D020), `.cp-stage` stacking context (D021), or the `ResizeObserver` sticky-offset fix (D022) — nor the explicit `document.fonts.load()` fix (D010), and its precise-shape-bounds / kerning-buffer text logic predates D002–D004 entirely.
3. **`turbo_preview_artifact_5.html`** (deprecated) is missing everything introduced in 7.4.1 (D005, D006, D012, D014–D022) but does have D002–D004, D010.
4. **ISI title placement evidence:** current code uses top placement only for `970x546` and `mobile-instream`, excluding `970x250`. Available packages confirm those sizes and current rendering, but no served-production reference captured the complete per-size policy in this pass. D045 is intentionally not assigned until that evidence exists.

See `02-Technical-Spec.md` for the full feature/fix matrix per file.
# D070 — [Feedback] Export a local, production-linked debug bundle (7.11.0-feedback)

**Evidence:** free-form bug messages do not reliably identify the affected preview state, source package, application environment, or production output. The user requires the feedback entry point in the existing app menu and requires either a CCRV URL or a Showcase URL for comparison.

**Decision:** add **Report feedback** beside report and screenshot actions. Require a valid `showcase.vdx.tv` CCRV/Showcase reference only for Visual mismatch; keep it optional but validated when supplied for every other type. Preselect a feedback type from categories covering the app's common failure areas; keep Description and reproduction steps optional; show optional Actual and Expected fields only for Visual mismatch. Description, Actual, and Expected accept clipboard images directly, show removable in-field previews, and store them in separate context folders. Default to including the active-stage screenshot and source ZIP when available; allow additional attachments; disclose the evidence before export. Generate a local ZIP only and preserve the existing “nothing is uploaded” privacy contract. The user explicitly selected the release label `7.11.0-feedback`; this is a named feature build based on confirmed source 7.10.3.

**Validation:** static regression coverage checks menu placement, URL gating, local bundle contents, privacy copy, build identity, and the current-preview pointer. TypeScript, automated tests, lint, production build, and browser interaction are the completion gates.

## D071 — [Navigation] Keep reconstructed canvas tabs interactive (7.12.1)

**Evidence:** the preview already reconstructs production-style navigation inside each artboard as `.vdx-menu-trigger`, `.vdx-menu-title` and `.vdx-menu-shape` elements, with `data-index` values and existing `activeTab`/`activeSlide` state controls. The first implementation delegated clicks from `stageWrap`, but the reconstructed menu itself was assigned `pointer-events: none`; only a child shape opted back into hit testing, which made canvas clicks unreliable through the structural wrappers.

**Decision:** promote the reconstructed menu and tab triggers into the pointer hit-testing tree. Canvas clicks and Enter/Space activation resolve the tab index to the existing global tab name, reset the active slide, synchronize the external controls and rerender the selected artboards. Layout-audit mode retains priority over normal navigation clicks. The behavior is package-independent and does not key off campaign names, layer IDs or copy.

**Validation:** regression tests verify the 7.12.1 pointer, build identity and delegated canvas interaction contract. The full project test suite and TypeScript check pass; production bundling remains dependent on the repository's supported Node/Vite runtime.

**Versioning:** new patch build 7.12.1 from 7.12.0. Earlier builds remain preserved and the app selects the explicit 7.12.1 pointer.

## D072 — [Navigation] Show pointer affordance on interactive canvas tabs (7.12.2)

Evidence: 7.12.1 canvas tabs switched correctly, but reconstructed tab triggers had no cursor styling, so the interaction was not visually discoverable.

Decision: set `cursor: pointer` on the delegated tab trigger and rendered title elements. The complete tab target communicates clickability while preserving the existing delegated state transition.

Validation: focused regression coverage verifies the pointer styles, 7.12.2 pointer/build identity, and existing canvas-tab interaction contract.

Versioning: new patch build 7.12.2 from 7.12.1; earlier builds remain preserved.

## D073 — [Feedback] Submit debug bundles directly to Box (7.12.3)

Evidence: downloading a feedback ZIP still required a manual handoff and did not meet the requested one-step reporting flow. A Box File Request page identifies the intended destination, while direct API submission requires separate application credentials and the destination folder ID.

Decision: rename the primary action to **Submit Feedback**, create the same structured ZIP in memory, and post it through the existing same-origin proxy to the local service. The service uses Box Client Credentials Grant and uploads to the configured `BOX_FEEDBACK_FOLDER_ID`. Secrets remain server-side, configuration fails closed, and browser requests from non-loopback origins are rejected. The user-confirmed 7.12.2 preview is copied to 7.12.3 with only its build identity changed.

Validation: unit coverage verifies credential handling, Box token and multipart upload requests, destination-folder targeting, secret-safe errors, conditional production-reference validation, button copy, and the local-origin guard. TypeScript, full tests, lint, production build, and live browser checks are release gates.

Versioning: new patch build 7.12.3 from user-confirmed 7.12.2; earlier builds remain preserved.


## D074 — [Map preview] Match production Leaflet and popup behavior (7.12.4)
> **Superseded in part by D168 (7.24.0):** the map now runs inside its own iframe with production's page template, the bubble popup uses production's stylesheet and anchor (D118 note), and the popup opens through production's autoplay rather than on load. The Leaflet/Mapbox.js 3.3.1 choice stands.


Evidence: the production showcase uses Leaflet with Mapbox Streets v11 raster tiles at z11, 512px tile images, 22×33 pin assets, and a popup pane above the marker pane. Its popup measures approximately 253×113px with an 8px radius, 12px Helvetica Neue text, and a 100px CTA image. The local adapter used Mapbox GL JS and different popup geometry. The production popup tip is hidden; the local preview keeps a visible tip as specifically requested, with the popup pane above every pin.

Decision: globally replace the local map adapter with Leaflet/Mapbox.js and the same Streets v11 raster endpoint, match the measured popup wrapper/content sizing, typography and CTA scale, retain one open popup, and provide the production Mapbox logo. This applies to every valid location map; it does not use campaign or asset names to select behavior. The initial implementation incorrectly interpreted the tile URL's z11 as Leaflet map zoom 11; see the correction below.

Follow-up repair: Mapbox.js 3.3.1 uses Leaflet's icon API, so passing a constructed marker DOM node to `L.divIcon` did not reliably render pins. Use `L.icon` with the package image URL and an HTML string only for the fallback pin. Bind popup content through the marker API and offset the popup so the requested bottom-left pointer aligns with the pin. `Run Turbo QA Studio.command` starts the stack on the normal local ports in a persistent Terminal session.

Coordinate/zoom correction: the package feed contains the correct New York store coordinates. The ocean placement came from requesting the wrong geographic tiles: Leaflet's 256px world projection needs `tileSize: 512, zoomOffset: -1` for this endpoint. Restore the requested map zoom 12, which requests tile zoom 11; tile URL zoom and map zoom are different here. Keep the store coordinates unchanged. The visible popup tail now joins a square bottom-left corner with its entire base inside the wrapper, and its anchor is calculated from the actual pin height with zero additional Leaflet popup offset. This keeps it attached at different preview scales and above the pin pane.

Validation: map configuration unit tests, current-preview identity checks, TypeScript, full test/lint/build gates, and representative packages including the Vivarin map package. Coordinate repair checked against the actual Mapbox.js 3.3.1 bundled Leaflet 1.4.0 projection and tile URL methods at map zooms 2, 8, 12 and 19, and popup positioning at preview scales 0.5, 1 and 1.5. Vivarin reads three stores across five map components; navigation and IONIS samples return no map configuration. A geographic regression test covers New York, the equator and Sydney. In-app browser access returned no tabs, and separate headless browsers could not start, so visual verification remains pending.

Versioning: new patch build 7.12.4 from current 7.12.3; earlier builds remain preserved.

## D075 — [Gallery] Add manual arrow navigation and slide transitions (7.12.5)

Evidence: gallery slide visibility is already reconstructed from the selected tab's `slideN` layers, while arrow artwork remains static. The VDX runtime bundle provides generic gallery behavior, but its campaign configuration is not present in PSD layer exports.

Decision: for galleries with at least two authored slides, make recognized left/right, previous/next, back/forward arrow groups clickable with transparent keyboard-accessible hit areas. Arrow activation updates the existing global slide state, wraps at either end, and animates the incoming artboard layers in the travel direction. Respect reduced-motion preferences. Do not add autoplay or circular progress interaction.

Validation: all 150 project tests, TypeScript, lint and the production build pass; lint reports 12 warnings in unrelated files. Gallery arrow hierarchy and bounds were checked in four sample exports: Navigation Prototype Demo, La Roche, Ipsen and Natrelle. Live click behavior still needs a loaded creative in the preview.

> **Superseded in part by D166 (7.23.2):** slide moves now use production's 1000 ms quadratic ease-out and run with reduced motion on.

Transition follow-up: retain the current 7.12.5 build and align its manual slide motion with production's short horizontal ease-out transition. The preview uses a 500ms `ease-out` animation and keeps the transition scoped to incoming/outgoing slide collection items; autoplay and circular progress remain unchanged.

## D076 — [Gallery] Standardize the supported arrow contract across slide-gallery components (7.12.5)

The original 7.12.5 implementation described arrow behavior generically as "gallery" behavior, although the renderer's state model is only verified for direct `slideN` galleries. Applying the global `activeSlide` state to a component with a different state model could navigate the wrong owner or hide unrelated content.

**Decision:** make the arrow contract explicit and shared for `rmGallery`, `colorPickerGallery`, `hotspotGallery`, and `staticProductGallery`. Each valid arrow is resolved against its owning component, receives identical pointer/keyboard/ARIA behavior, wraps within that component's ordered slide list, and uses the same 500ms horizontal `ease-out` transition with reduced-motion support. Dot-prefixed layers, slide-owned arrows, and nested-component arrows are excluded. Components such as `view360`, `imageGallery`, `categoryGallery`, `dotterGallery`, `productGallery`, and `videoComponent` remain static until their distinct production state mapping is verified; they must not be attached to the global gallery state by name alone.

This is a current-build contract clarification and consistency guard in 7.12.5; it does not create a new build number or add autoplay/circular-progress behavior.

## D077 — [CTA] Add a QA-only default outbound click test (7.13.0)

**Evidence:** the inspected package export has no embedded click-through or tracking details. The renderer identifies text CTA groups as `.cp-cta`; map buttons are Smart Objects and canvas tabs/gallery arrows have separate interaction handling. A QA reviewer still needs a way to confirm that a CTA responds to a user click.

**Decision:** make rendered `.cp-cta` targets keyboard-focusable and open `https://www.vdx.tv/` in a new tab on click or Enter. Identify the target as a QA default in the tooltip. Keep this behavior preview-only: do not write a URL or tracker ID into `export.json`, modify package files, claim a production destination, or send tracking events. Preserve layout-audit selection and all internal interactions.

**Versioning:** this is a backward-compatible user-visible capability, so create minor build 7.13.0 from the current 7.12.6 source and promote the explicit `current-preview.ts` pointer. Keep prior builds unchanged as history.


## D078 — [Gallery] Render active and normal dots as circles (7.13.1)

**Evidence:** the supplied comparison-slider template exports square active and normal dot layers with rounded-rectangle corners, while the preview interaction presents them as gallery indicators. The user reported that the active indicator still appeared as a rounded rectangle.

**Decision:** clip generated active and normal gallery indicators to circles while preserving their exported dimensions, fills, and slide selection behavior. Keep dot rendering scoped to visible authored `dots` controls; do not create substitutes when that control is hidden.

**Versioning:** make this a patch release from 7.13.0 and update the explicit preview pointer.


## D079 — [Gallery] Source dot geometry from export.json (7.13.2)

**Evidence:** the supplied `cg_template6_v1.psd.zip` exports `active` as a 16×16 rounded rectangle with 6 px radii and `normal` as a 12×12 ellipse. The 7.13.1 CSS circle override fabricated a shape that did not match the exported active layer.

**Decision:** clone the active and normal rendered layers as templates for generated slide indicators, preserving each layer's exported shape, dimensions, fill, and export-derived slide order. Remove hard-coded circle styling and size fallbacks. If the active state must be a true circle, author it as an ellipse in Photoshop and re-export; the preview must not invent that geometry.

**Versioning:** create patch build 7.13.2 from 7.13.1 and update the explicit current-preview pointer.


## D080 — [Gallery] Derive circular dot radius from exported geometry (7.13.3)

**Evidence:** the supplied PSD CSS specifies `.active` as 12×12 with `border-radius: 50%` and a 2 px border, producing a 16×16 outer circle. Its export records a 12×12 key-origin shape box, uniform 6 px radii, and a 16×16 outer path box. The previous renderer applied the 6 px inner radius directly to the 16×16 outer box, making the active dot look too square.

**Decision:** when export data shows a square source path, equal corner radii at half the path side, and a square outer path, derive the CSS percentage radius from those values. Otherwise keep the exported numeric radii. This matches the PSD geometry without hard-coding a package-specific style.

**Versioning:** create patch build 7.13.3 from 7.13.2 and update the explicit preview pointer.


## D081 — [CategoryGallery] Implement nested category and slide navigation (7.13.4)

**Evidence:** the supplied `auto_template11_v1.psd.zip` has a `categoryGallery1` in Tab 2. Each instance contains a `home` group with `categoryN` cards, direct `categoryN` groups with nested `slideN` groups, a persistent `navBar` with Home/Prev/Next controls, and separate slide arrows. The prior renderer only recognized direct `slideN` children, so it neither collected nested slide states nor provided category transitions.

**Decision:** keep category navigation distinct from generic gallery slides. Open the default first category because the exported `home` layer is saved hidden; category cards open their matching category, the nav-bar Home control returns to the category list, and nav-bar Prev/Next changes categories. The gallery's separate arrows and any dots change slides only within the selected category. Preserve export visibility for unrelated layers and scope every transition to its owning categoryGallery instance.

**Validation:** nested-state unit tests confirm category/slide visibility selection. The supplied package parses as 8 artboards with category-gallery state on all 8 Tab 2 instances. Parser regression checks also pass for Cosentyx HCP (6 artboards), Ipsen (8), and Vivarian Map (5); none is reclassified as a category gallery.

**Versioning:** create patch build 7.13.4 from 7.13.3 and update the explicit preview pointer. The user selected a patch release and confirmed the two-level navigation model.

## D082 — [CategoryGallery] Start at the authored home cover (7.13.5)

**Evidence:** the production description defines a home category-tile grid as the entry point. The live DE unit exposes a CategoryGallery within Tab 2. The supplied PSD export includes a `home` group saved hidden, and 7.13.4 consequently defaulted to the first category, bypassing the documented cover.

**Decision:** when a CategoryGallery has a `home` group, render it as the initial state regardless of saved visibility. Keep category and nested-slide navigation scoped to the gallery. If no home group is authored, retain the first category fallback. Do not infer autoplay/progress timing: the supplied ZIP has no Turbo designer configuration, so those behaviors need the actual config source before they can be matched accurately.

**Follow-up:** normalize the shared controller state to the same resolved category the painter renders before drawing and binding controls. This prevents an implicit home fallback from leaving the state unset, which caused clicks to select slide controls while continuing to render the home tiles. Regression coverage asserts that home-card layers are absent in category slides.

**Versioning:** create patch build 7.13.5 from 7.13.4 and update the current preview pointer.

## D083 — slideProgress uses explicit group visibility (7.13.6)

**User-confirmed:** create 7.13.6 from 7.13.5. Render `slideProgress` and its direct `progressBar` / `circularBar` groups only when their saved group visibility is explicitly true, overriding the dot marker in this hierarchy. Missing visibility does not opt a control in. Both enabled styles render; no arbitrary preference is imposed. Ordinary dot exclusions, ancestor visibility, selected tabs/slides and other controls retain their existing behavior. The prior renderer already respected explicit false values; its permissive missing-value default did not enforce this opt-in contract. The reported package has not been supplied for this task, so its exact failure mechanism remains unconfirmed.

Update the current preview pointer and regression tests. Preserve 7.13.5 unchanged.

**Validation:** 36 focused checks passed, including all enabled/disabled/missing visibility combinations, dot overrides, hidden parents, category navigation, release identity, feedback integration, and COSENTYX DTC/SPIRIVA/Ipsen sample manifests. All four inline scripts compile; TypeScript passes. Full suite before the final added missing-visibility check: 176 passed, 1 failed. The failure is the pre-existing archived 7.8.0 registry parity assertion (Hotspot registry wording differs from current rules). Production bundling was attempted but blocked by Node 20.11.0; installed Vite requires Node 20.19+ or 22.12+. Browser visual validation of the reported creative was not performed because that package was not supplied for this task.

## D084 — Circular controls preserve authored stroke and icon bounds (7.13.6 follow-up)

**Scope:** user requests a reusable component correction and supplies the sample/creative directory. Continue in the already selected 7.13.6 build. This refines D033/D034: production glyph paths remain, while authored export geometry takes priority over fixed 1px/30% presentation assumptions. No creative names, layer IDs, package names or client-specific dimensions control the implementation.

**Evidence:** 19 sample archives contain circularBar groups. Most specify a 2px indicator stroke; Natrelle includes both 1px and 2px variants. Sanofi exports a playIcon boundsNoEffects of 14×18 while its effect-padded bounds are 28×32. Natrelle uses 11×15 versus 25×29. The old renderer scaled a glyph to 30% of the effect-padded wrapper, producing an undersized icon, and replaced the authored stroke with 1px. The currently loaded creative's circular group ID was not found in these archives; its live DOM was separately verified after the update.

**Decision:** use exported stroke width, enabled state, colour/opacity, path bounds and alignment; paint the ring as an ellipse so rectangular path bounds are preserved. Use valid boundsNoEffects as each known circular glyph's full-size wrapper. Respect enabled solid-fill overlays and layer opacity. Keep the previous production fallback only for missing descriptor/bounds data. Do not claim arbitrary Smart Object artwork or all Photoshop effects are reproduced exactly. Visibility remains governed by D083.

**Validation:** 24 circular-control checks pass, including three committed source-derived regression fixtures and checks against all 19 sample archives. Full suite: 182 passed, 1 failed (the same existing archived 7.8.0 registry wording mismatch). TypeScript passes. Live 970×546 tab3 DOM now has a 40×40 indicator with 2px stroke and inside radii 19, plus a full-size 14×18 play wrapper; browser screenshot inspected. Production bundling remains blocked by the previously established Node 20.11.0/Vite incompatibility.


## D085 — Suspend Main Unit media outside its active view (7.13.6 follow-up)

**User-confirmed:** update 7.13.6 in place. Pause video when leaving Main Unit; resume on return rather than leaving it paused.

**Cause:** the host only switches the iframe CSS class when changing sections, so its media continues playing in the hidden analysis frame.

**Decision:** add a package-independent host playback controller. Track only media suspended by navigation/document visibility; resume connected, unfinished elements without seeking or changing audio settings. Guard delayed autoplay and initialize after iframe loads. Keep manually paused media paused and handle browser play rejection. Release identity remains 7.13.6; the embedded HTML renderer is unchanged.

**Validation:** five playback regressions pass; TypeScript and production build pass (Node 22.22.2). Sample-derived media lifecycle simulations pass for IONIS Tryngolza, Cosentyx DTC and Cosentyx HCP (two media assets each); these use simulated media elements, not browser decoding. Full suite: 187 pass, one pre-existing failure in archived 7.8.0 registry parity (Hotspot wording). Live browser playback was not verified.

**D085 regression follow-up:** user reported video no longer played. A new regression reproduces an inactive controller stranded by module reload: the module-local WeakMap loses the paused-media state, while its document listener stays active. Store the controller on the document using a stable Symbol; resume synchronously in section navigation and retry rejected play requests on preview gestures. Revise the bridge source to recreate frames retaining the original listener. Six playback tests and TypeScript pass. Browser checks using real Tryngolza/Cosentyx DTC/Cosentyx HCP video assets confirm audible pause/resume; the Tryngolza check also reloads the controller module while suspended. Manually paused media stays paused. These checks use an isolated test page with the actual controller, not full imported ad-unit packages. Temporary media/test pages are removed after testing.

**D085 browser-tab follow-up:** user reported the video disappearing after a browser-tab switch. Removed the extra browser-document visibility coupling, restricting playback suspension to workspace section navigation. Also changed the Main Unit nav button to activate the section directly; its former size-selection action rebuilt the stage on every return. Explicit size selection from Teasers remains available. Live inspection initially found no video node and tab1 controls alongside tab3 content, so the exact disappearance mechanism is not proven to be the playback controller (which never removes nodes). The loaded package changed during inspection. After correction, the loaded VONJO creative retained the same video source/node through Findings and resumed at 14.645s from its suspended 14.397s, with tab1 retained. No package upload or replacement was performed by the assistant. Browser-tab visibility changes no longer trigger host playback actions.

**D085 full-creative verification:** reconnected browser inspection after resetting its stale session. The loaded VONJO 970x546/tab1 video is present (501x282, readyState 4) and visibly playing. Creative tab2 -> tab1 and Findings -> Main Unit retain working video. Opened a second visible in-app browser tab and closed it to return: the same video source remains, playback advances, and the screenshot shows the video in its authored left-side frame. The in-app browser reports document.hidden=false even while its other tab is shown; OS backgrounding/true hidden-document behavior was not simulated. No additional renderer changes were made: the prior removal of visibility coupling and forced size reselection remains the current fix.

## D086 — Preserve video surfaces and stop outgoing media (7.13.6 follow-up)

**Evidence:** user still reports sound without a visible video. Before navigating, live DOM inspection showed VONJO video paused=false, readyState=4, time=42.122s and a 501x282 rectangle, while the screenshot showed its region blank. The next inspection found the user page had reloaded to no package. This is a picture/compositing failure, not proof of a successful play-state fix. Earlier successful screenshots did not establish resolution of the intermittent failure.

**Code findings and correction:** `.analysis-frame` previously collapsed the retained iframe to 1x1; isolated-video tests did not include this host behavior. Give visible and hidden frames identical fixed viewport geometry, including responsive offsets, and hide with visibility:hidden. Keep each video on its own translateZ(0) composited surface. Independently, both stage clearing and artboard repaint removed media without pausing it; pause video/audio in those outgoing trees before removal to prevent orphan sound. No creative-specific conditions, altered source bounds, seeks, or asset replacement.

**Validation:** eight lifecycle regressions pass, TypeScript passes, production build passes under Node 22.22.2. Full suite: 190 pass, one existing archived registry wording mismatch fails. Updated the older Main Unit nav assertion to expect section activation rather than forced 970x546 reselection. Browser integration used complete IONIS Tryngolza, Cosentyx DTC and Cosentyx HCP archives, the current embedded renderer, real host CSS and the playback controller. The iframe retained 1280x616 in Main Unit/Findings; sameVideo stayed true through workspace navigation, playback resumed and screenshots showed video content. Creative-tab rebuilds reported zero detached playing videos. Temporary test pages/archives removed. The exact VONJO failure has not been rechecked after the correction because the user's page currently has no package loaded; keep user acceptance pending.

## D087 — One lifecycle for creative, workspace and browser navigation (7.13.6)

**Clarified user contract:** start video with sound; pause/resume on creative-tab changes, app-section changes, and actual browser tab/focus changes including click-outs. Preserve both picture and time. Removing browser visibility handling in D085 was contrary to this clarified contract and is superseded.

**Recording reviewed:** `video issue.mp4` (52.708s) shows VONJO's picture white/black after browser-tab return while its audio is reported as continuing. Prior tests showing successful play flags or a separate video harness did not establish resolution of that native rendering failure.

**Implementation:** renderer-owned `createPreviewMediaLifecycle` in `lib/preview-media.js`, embedded self-contained into 7.13.6. Cache live nodes by artboard/video layer so creative navigation preserves time, rather than creating a new video each paint. Keep workspace activity, browser focus and document visibility as separate gates. Observe child/parent focus and true document visibility, with top-document focus checks to exclude ordinary iframe/app control focus changes. Attempt sound by default and delegate autoplay permission; handle a real NotAllowedError with Play with sound. On browser return load a fresh native video surface from the same URL and seek before swap/play. Preserve audio settings/rate/manual pauses and suppress playback if the user leaves during restoration. Pause all outgoing media, clear caches on package reset, and exclude capture stages. Discovered and tested an additional mount-order issue: painting activates a video before its layout row is connected, so synchronize after the row mounts. Host no longer installs its own media pause listener.

**Scope:** package-independent, no brand/filename special cases. Build identity remains 7.13.6 as requested. `scripts/structure/embed-media-lifecycle.mjs` updates the standalone copy; tests enforce source parity.

**D087 validation:** 13 lifecycle regressions cover sound-policy fallback, cached creative-video time, detached row mounting, app sections, true hidden-document events, focus/click-out signals, parent/iframe focus exclusion, restore races, manually paused clips and clips cached on inactive creative tabs. TypeScript passes. Browser integration used the shared `design.psd(5).zip` VONJO revision (111 assets), IONIS Tryngolza and Cosentyx DTC with full current renderer/host CSS. VONJO retained ~6.39s -> 7.04s over creative-tab switching; app suspension retained 12.55s; browser-focus suspension paused at 12.81s then loaded a fresh video surface and continued with a visible picture. Unmuted/playing state and zero detached playing videos were checked. A fresh automated VONJO load encountered the browser's real NotAllowedError; Play with sound worked. Later package loads played unmuted automatically. Focus loss/return was driven through the same lifecycle browser-activity API because opening automated in-app tabs leaves document.hidden=false and top-document focus=true. Thus native browser-tab switching itself still requires acceptance in the user's browser. This limitation must not be described as a native-browser pass. Temporary test pages/archives removed before the final production build.

**D087 final checks:** all 13 lifecycle tests pass; full suite 195 pass, one pre-existing archived registry parity test fails. Four inline scripts compile. TypeScript and production bundling pass with Node 22.22.2; final dist excludes temporary test pages and client ZIP fixtures.

## D088 — Circular slide-progress glyph alternatives (7.13.7)

**User-confirmed:** the reported mismatch is slide progress, not text. Create a new patch release from 7.13.6. The text investigation was abandoned without any text-rendering modifications.

**Confirmed root cause:** live VONJO 970x546/tab2/slide1 circularBar contained both playIcon and muteIcon SVGs at overlapping coordinates. The export marks both visible. The supplied Tonmya archive contains only a playIcon in its circularBar templates, explaining why it looked correct under the same renderer. Group visibility and ring stroke were not the cause.

**Decision:** create 7.13.7 and preserve 7.13.6 byte-for-byte. Add a shared content-scoped selector for one visible authored glyph per circularBar. Image slides prefer play; video slides prefer the available audio state. A missing preferred template falls back to one available authored variant, without enabling hidden layers. Keep source geometry/color objects and frame/indicator artwork unchanged. Scope video lookup to the control's own component, and replace the older category-wide play-hide heuristic with the same content rule. No client/package IDs select behavior; no text or autoplay/control-interaction changes.

**Evidence and validation:** 39 initial focused checks passed, including all selected gallery states from VONJO, Tonmya and Cosentyx HCP manifests. Live user preview now displays 7.13.7 with only cp-control-playicon in the reported circularBar; screenshot inspected and the overlapping speaker glyph is gone. Add a retained-source hash regression for 7.13.6. Full checks/build are recorded below.

**D088 final checks:** TypeScript passes; all four inline scripts compile; production bundle passes under Node 22.22.2. Full suite: 203 pass, one pre-existing archived registry parity failure. 7.13.6 checksum still matches the pre-task source. The final image capture was unavailable after the page returned to the no-package analysis frame; the earlier live visual inspection of 7.13.7 did show the single play glyph in the reported VONJO control. User acceptance remains pending.


## D089 — [Gallery] Separate playback from audio and preserve sound on wrap (7.13.8)

**Authorization:** user requested a new 7.13.8 release to match Signatera production Tab 2 controls and correct mute after a three-video next-arrow wrap. 7.13.7 is retained unchanged.

**Production evidence:** `https://showcase.vdx.tv/Signatera/#uoHcBg`, expanded 970×546 Patient Perspectives tab: circular control contains pause while the video plays; sound is a separate white speaker over the video's bottom-right corner. Observed player markup specifies bottom/right 5px.

**Root cause:** manual transition code muted/defaultMuted/zeroed the outgoing original before copying it for animation. That original belongs to the live video cache, and the painter only initialized sound on first use, so revisiting the slide retained those unintended audio values. A broad user-gesture listener unmuted only the currently presented clip before rendering the next one, masking the fault on initial visits and overriding explicit mute choices.

**Decision:** use shared playback state for circular play/pause, with sound toggles positioned over video frames; suspend outgoing originals without audio mutation, and mute only animation copies. Preserve explicit sound preferences for all cached/new videos, including pending native-surface replacements. Retry permission-blocked playback on gestures without changing sound preferences. No package/client identifiers control this behavior. No text-rendering changes or new image-slide autoplay/timing guesses.


**Validation:** 34 focused checks pass, including all selected circular-control states in Signatera, Cosentyx HCP and IONIS Tryngolza; the prior 7.13.7 source hash remains unchanged. Real-browser full-preview checks verified Signatera next→next→next retains audible video state, circular mouse pause and Enter resume, independent sound toggle, explicit mute retained on next slide, and 5px bottom/right audio overlay alignment. Cosentyx HCP retains muted video after creative-tab return and its image gallery keeps the play template. Tryngolza resumes unmuted at the saved position after a creative-tab return. Tests cover native-surface replacement/control bindings and audio changes during pending restoration; native browser-focus acceptance is not newly claimed by this task. TypeScript, production build and diff whitespace checks pass. Full suite: 215 pass / 1 pre-existing archived 7.8.0 registry wording failure. Temporary full-package test pages/ZIP copies were removed before production build.


## D090 — [Gallery] Center playback states and animate circular progress (7.13.9)

**Authorization:** user requested 7.13.9 after reporting an off-center pause icon and requesting full-circle progress over video length or non-video autoplay duration. Retain 7.13.8 unchanged.

**Evidence:** Signatera's exported 970×546 Tab 2 play wrapper is x=38,y=502,w=14,h=18, centered at (45,511); its indicator is x=22,y=491,w=40,h=40, centered at (42,511). Reusing the play wrapper for pause therefore shifts pause 3px right. Live production `.vdx-progress-ctrl` centers playback states at top/left 50% with translate(-50%,-50%). The production component source `https://cdnx.tribalfusion.com/media/git/common/richmedia/component/common/3.13.11-12/vdx-components-turbo.js` defines gallery defaults `X_={timer:{enabled:!1,duration:3e3,resume:5e3},...}`; its gallery class merges X_. The same source maps video media time/duration to progress and CSS starts the progress arc at the top. Local Signatera ZIP has no runtime configuration; the designer-config response did not provide timing overrides.

**Decision:** center runtime glyphs using their own indicator geometry; preserve dimensions and source styling. Animate normalized SVG stroke progress using media time for video and active elapsed time for images. Use the verified 3000ms gallery default when no duration override is supplied, enabling preview autoplay only through existing visible circular progress on a supported multi-slide gallery. Preserve explicit pause and audio settings; suspend with the existing Main Unit/browser lifecycle. Completion uses shared next-slide navigation with one controlling artboard, while per-state clock disposal prevents stale completion events. Exclude hotspot popups, category home and scan/capture stages. This extends earlier static-progress scope at the user's explicit request and supersedes D089's deferred progress/timing limitation. No text rendering changes.


**Validation:** 42 focused checks pass (clock/media lifecycle, current release pointer, all visible circular controls across Signatera, Cosentyx HCP and IONIS Tryngolza, retained 7.13.8 source hash). Browser integration verifies Signatera glyph/ring center deltas dx=0,dy=0, video fraction derived from a 35.135104s clip, native video completion advancing exactly to slide2 without muting, and mouse/Enter play/pause. Cosentyx HCP image progress stayed at 0.4177666667 across workspace suspension and resumed afterwards; image completion advances through its slides. Tryngolza image progress stayed at 0.1069666667 while manually paused. Source clock tests cover explicit durations, inactive intervals, remount snapshots, seeks, buffering, unknown media duration and synchronous disposal at completion. TypeScript, production build and whitespace checks pass. Full suite: 223 pass / 1 pre-existing archived 7.8.0 registry wording failure. Native browser-focus behavior was exercised through the shared lifecycle regression tests rather than newly claimed as native browser-tab acceptance. Temporary full-package test pages and ZIP copies were removed. Full-page screenshot `/tmp/tqa-7139-progress.png` records the final centered pause glyph and partial video arc.


## D091 — [CTA] Honor numbered CTA and client-logo click roles (7.13.10)

**Evidence:** in 7.13.9 the QA click-out setup marks only `.cp-cta` nodes and the stage handler only recognizes `.cp-cta.qa-clickout`. The renderer paints the documented `button-clientLogo` role as a Smart Object background on its structural group, but retained groups default to `pointer-events: none`. Thus the artwork is visible but cannot reach the click handler. The same `button-clientLogo` plus direct `background` structure appears in IONIS Tryngolza, Cosentyx DTC, and Cosentyx HCP packages. The project's user-confirmed CTA authoring contract also defines numbered `buttonN` groups with a direct frame as CTA objects; the optional direct image/Smart Object background is named `background`.

**Decision:** honor both explicit interaction roles. Promote numbered `buttonN` groups with exactly one direct frame to `.cp-cta` targets, regardless of whether their artwork is text or a named `background` image/Smart Object. Promote documented `button-clientLogo` structural groups through their existing image bounds. Expose link semantics and Enter activation, and use the existing default `https://www.vdx.tv/` QA destination. Generic logo-named artwork and map image buttons are not CTA targets. Keep layout-audit selection and all internal controls intact. Do not mutate package data or add tracking fields.

**Versioning:** create patch build 7.13.10 from 7.13.9, and retain 7.13.9 unchanged.

## D092 — [Feedback] Escalate package evidence only when needed (7.13.11)

**Evidence:** sending every complete source package makes feedback slower and increases storage and privacy cost even when structured export data is sufficient. `export.json` can explain most finding, structure, and preview-state problems, while actual asset bytes remain necessary for corrupt or visually incorrect assets and the original ZIP remains necessary for archive loading, path, casing, and compression failures.

**Decision:** replace the default full-package checkbox with three explicit evidence levels. Select **Package diagnostics** by default and include `export.json` plus a path/size inventory. **Diagnostics + affected assets** adds package files connected to current findings or validation warnings. **Complete package** adds the original ZIP and is described as the last-resort option. Keep screenshot and user attachment controls independent. Record the chosen level and included assets in `feedback.json`.

**Versioning:** create patch build 7.13.11 from user-confirmed 7.13.10 and promote the current-preview pointer. The embedded renderer changes only its build identity; the feedback UI and bundle assembly are host capabilities.

## D093 — [Feedback] Download locally and hand off through Box File Request (7.13.12)

**Evidence:** direct Box API submission was not approved and required credentials unavailable to the static app. Asking users to choose among diagnostics, affected assets, and a complete package also added technical cognitive load.

**Decision:** choose package evidence automatically from the feedback type. Ordinary reports include diagnostics, asset-validation reports add flagged assets, and package-loading reports include the original ZIP. Replace remote submission with a browser download. After download, show the generated filename and a single link to the approved Box File Request page for manual upload. Do not detect Box Drive, store credentials, or call the local Box upload endpoint.

**Versioning:** create patch build 7.13.12 from user-confirmed 7.13.11 and promote the current-preview pointer. The embedded renderer changes only its build identity.

**Completion-state follow-up:** keep the 7.13.12 identity and download/manual-upload flow. Promote the Box handoff into a high-contrast **One final step** panel with a primary-styled upload action so it cannot blend into the evidence UI. Replace the inconsistent outlined **Close** control with the standard primary **Done** button after download.

## D094 — [QA Studio] Make the package overview action-first (7.14.0)

**Authorization:** user approved implementing the reviewed overview design in a new minor build and confirmed `turbo-preview-7.13.12` as the latest source.

**Decision:** create 7.14.0 from 7.13.12, retaining 7.13.12 unchanged. Replace the overview's low-action coverage blocks with Errors, Warnings, Total CTA count, and Package size cards; keep **See all findings** and provide quick access to Main Unit and available teaser previews. Add a designer snapshot for video names/sizes, tabs, recognized components, fonts, and frequent colors. Show the asset-validation warning badge for any video over 2.5 MB. These counts and metadata are extracted from the loaded package; unavailable metadata is described as unavailable rather than inferred.

**Versioning:** this is a backward-compatible MINOR capability release. The renderer source is copied from 7.13.12 and changes only `PREVIEW_BUILD`; the overview is implemented in the QA Studio host. Promote `preview/current-preview.ts` to 7.14.0. The five core docs advance together to 1.8.3.

## D095 — [QA Studio] Keep overview routes distinct and validate CTV/OTT video assets (7.14.1)

**Evidence:** the Overview's Teaser preview action opened the CTV/OTT workspace whenever CTV/OTT media existed, which made the named Teaser destination unreachable from that action. Package Size was presented as an overview metric but did not lead to the Assets workspace. The documented CTV/OTT media asset `video_ctvott.mp4` was listed in the overview but did not receive the primary-video size and duration validation already used elsewhere.

**Decision:** make Teaser preview always open Teasers. Add a separate CTV/OTT view quick action whenever CTV/OTT formats are available. Make Package Size open Assets. Apply the established 2.5 MB size warning and 30-second / 4 minute 30 second duration warnings/errors to documented `video_ctv.mp4`, `video_ott.mp4`, and `video_ctvott.mp4` assets, using CTV/OTT-specific finding IDs so reports remain clear.

**Versioning:** create patch build 7.14.1 from user-confirmed 7.14.0 and promote `preview/current-preview.ts`. The embedded renderer changes only its build identity; the route and analyzer fixes are QA Studio host changes.

## D096 — [Main Unit] Force Compare-mode video playback to mute (7.14.2)

**Evidence:** Compare is a simultaneous multi-size review surface. More than one video may play at once, so audible playback is distracting and does not provide a usable review experience. Focused Preview is the intended context for reviewing sound.

**Decision:** add a renderer-owned Compare mute gate to the shared media lifecycle. It forces all existing, restoring, and subsequently painted video surfaces to muted with zero volume while Compare is active. The gate takes precedence over sound-button interaction. Returning to focused Preview releases the gate and restores the reviewer's existing sound preference; a reviewer-selected mute remains muted.

**Versioning:** create patch build 7.14.2 from user-confirmed 7.14.1 and promote `preview/current-preview.ts`. Keep the standalone renderer synchronized from `lib/preview-media.js` through the documented embedding script.

## D097 — [Main Unit] Keep Compare mute in workspace scope (7.14.3)

**Evidence:** after D096, Main Unit showed its package picker after a package had already been analyzed. Browser diagnostics identified `ReferenceError: compareEnabled is not defined` during artboard painting. The shared `paintArtboard` API is defined outside the workspace scope that owns `compareEnabled`, so reading that local variable inside the painter aborted package loading.

**Decision:** restore asset-painter independence from workspace-local state. `renderStage()` applies the shared lifecycle's Compare mute gate before cards are built and videos are activated; the painter keeps its existing default audio initialization. This preserves the D096 mute policy while allowing any package to load normally.

**Versioning:** create patch build 7.14.3 from user-confirmed 7.14.2 and promote `preview/current-preview.ts`.

## D098 — [QA Studio] Make package-review intent explicit (7.15.0)

**Evidence:** the Overview's CTA total did not state what was counted, Package Size presented file count as its primary value, video warning badges did not lead to their validation results, and Main Unit opened in a focused mode despite compare being the primary multi-size review task.

**Decision:** label the CTA metric as recognized CTA/button groups; lead the Package Size card with uploaded ZIP size and show file count beneath it; make oversize-video warning badges open Findings filtered to the exact asset path; and start Main Unit in Compare with all available artboards selected. Rename the focused alternative from **Preview** to **Single view**. At 7.15.0, Compare retained the D096/D097 forced-mute policy; D103 supersedes that audio behavior.

**Versioning:** create backward-compatible MINOR build 7.15.0 from user-confirmed 7.14.3 and promote `preview/current-preview.ts`. The Overview host keeps full asset paths in its video summary solely for exact findings navigation.

## D099 — [QA Studio] Count CTA instances from Desktop Expandable (7.15.1)

**Evidence:** a package-wide count inflated the metric when identical CTA groups were repeated across ad sizes. Designers need the number of CTA touchpoints to review across tabs and slides in the campaign's key Desktop Expandable state, rather than the number of repeated group instances across every size.

**Decision:** label the Overview metric **CTAs**. Count recognized `buttonN`/legacy `button` groups only within the `970x546` Desktop Expandable artboard, retaining a distinct count for each tab/slide CTA instance. Do not add matching groups from other artboards. Use a tooltip to state the reference and calculation. If the package lacks `970x546`, show the metric as unavailable rather than substituting a different size.

**Versioning:** create patch build 7.15.1 from user-confirmed 7.15.0 and promote `preview/current-preview.ts`.

## D100 — [QA Studio] Hide technical completion status (7.15.2)

**Evidence:** “Static analysis complete” confirmed that initial package checks had run, but its technical phrasing did not help creative reviewers and could be interpreted as a full creative approval.

**Decision:** remove the completion label from the workspace navigation. Findings, assets, package analysis, and layout-audit controls remain available and unchanged; the UI no longer presents an unnecessary technical status claim.

**Versioning:** create patch build 7.15.2 from user-confirmed 7.15.1 and promote `preview/current-preview.ts`.

## D101 — [QA Studio] Prioritize destinations and package-review summary (7.15.3)

**Evidence:** creative reviewers use Main Unit, Teaser preview, CTV/OTT view, and Findings as their primary entry points. The prior Overview placed those destinations in a lower panel while Errors, Warnings, CTAs, and Package Size occupied the leading row. The snapshot also showed a generic size warning for `video_ctvott.mp4` despite the dedicated video being exempt from the 2.5 MB limit.

**Decision:** move the creative destinations to top-row action cards. Move Errors, Warnings, CTAs, and Package Size into a lower **Package review** / **Review summary** panel. Display a video warning in the snapshot only when its asset has a real validation finding. Restrict CTV/OTT recognition to the supplied `video_ctvott.mp4` convention; exempt it from the 2.5 MB size limit while retaining duration validation.

**Versioning:** create patch build 7.15.3 from user-confirmed 7.15.2 and promote `preview/current-preview.ts`.

## D102 — [Teasers] Match Main Unit order and horizontal layout (7.15.4)

**Evidence:** the teaser gallery stacked every size in a single centered column, while Main Unit compare uses its available horizontal space and a deliberate size sequence.

**Decision:** retain the existing ordering by matching teaser destinations to the package's Main Unit artboard sequence. Group wide cards across the full row, pair the banner and adhesion formats, then place tall and square formats together in a responsive bento layout. Stack the groups on narrow screens.

**Versioning:** create patch build 7.15.4 from user-confirmed 7.15.3 and promote `preview/current-preview.ts`.

## D103 — [Main Unit] Scope Compare audio to one ad size (7.15.6)

**Evidence:** Compare is the default review mode. Its visible sound button called Unmute, but the D096/D097 gate overrode the action, so reviewers could not enable sound. Reviewers need to listen to one size while keeping the remaining sizes quiet.

**Decision:** Compare starts muted. Explicitly unmuting a video selects its ad-size group as the only audible group; videos on other sizes stay muted. Muting the selected group silences all sizes. The selection survives native video-surface replacement and Compare/Single mode changes.

**Versioning:** create patch build 7.15.6 from user-confirmed 7.15.5 and promote `preview/current-preview.ts`. Keep the shared lifecycle in `lib/preview-media.js` and embed it in the current standalone HTML.

## D104 — [Teasers] Center the responsive mosaic and place compact sizes below (7.15.7)

**Evidence:** the gallery's centered flex rows left uneven whitespace and scattered the compact formats. The user approved one centered parent, the main mosaic, then 728×90 and 320×50 left-aligned beneath it in sequence.

**Decision:** wrap every available teaser card in one max-width parent centered in the window. Keep the two 970×250 cards centered; place 160×600, 300×600, 300×250, and mobile instream together in that order when present; place 728×90 below the mosaic and 320×50 below 728×90, both left-aligned inside the parent. Omit absent sizes and empty groups so packages with missing artboards do not leave blank slots. Stack the mosaic at narrow widths.

**Versioning:** create patch build 7.15.7 from user-confirmed 7.15.6 and promote `preview/current-preview.ts`. The change is in the QA Studio host gallery; the standalone renderer is carried forward with its build identity updated.

**7.15.7 follow-up:** teaser stages previously shrank because of host CSS `max-width: 100%`. Keep the gallery content-sized up to its 1318px maximum and center it when it fits; preserve each stage's intrinsic size and aspect ratio, and horizontally scroll the gallery viewport when the window is narrower. Mobile instream remains at its established 0.5× presentation viewport. This follow-up is applied to current build 7.15.7 per the user's selection; it does not create a new build number.

**7.15.7 placement follow-up:** show one generation-status banner in a stack immediately below the Mobile In-stream card. It displays the existing rendering message while generating, then switches to the existing “Generated from export.json” content when ready. Preserve both states' content and styling; the error notice retains its existing placement.

## D105 — [Assets] Allow nominal video duration rounding (7.15.8)

**Evidence:** feedback AV-07 reports that a nominal 30-second primary video is still flagged as long-form. Both supplied videos contain 720 frames at 24000/1001 fps and report 30.03 seconds; the duration comparison used a strict `>30` check.

**Decision:** apply a 0.05-second allowance to the shared 30-second long-form warning threshold to account for container timestamp/frame rounding. This keeps nominal boundary clips clear while preserving warnings for real overages. The rule applies globally to supported video assets; the 270-second escalation threshold remains unchanged.

**Versioning:** create patch build 7.15.8 from user-confirmed 7.15.7 and promote `preview/current-preview.ts`. The embedded renderer behavior is unchanged apart from its build identity.

## D106 — [Map preview] Use the Streets style layer and bind feeds to their maps (7.15.10)
> **Revised by D168 (7.24.0):** the style layer is created exactly as production does, with no `tileSize`/`zoomOffset` options (Mapbox.js sets them). Feed binding is unchanged.


**Evidence:** the user-provided Popeyes archive contains two `locationMap` components, two `data.json` layer markers, and one packaged feed with three Miami locations. The previous host code selected the first file whose basename was `data.json` for every map and constructed the Streets v11 raster URL itself. Production references include the Mapbox.js 3.3.1 assets and Streets v11 Styles API resource.

**Decision:** globally render Streets v11 through Mapbox.js `L.mapbox.styleLayer` using the style URL, preserving the 512px tile sizing and zoom offset already used to align markers with basemap geography. Resolve each location map's feed from its declared custom asset reference when multiple feeds exist; use an unambiguous single feed for packages with one file, and show the no-data state rather than guessing when several files are ambiguous. Keep the change independent of brand, package name, and store coordinates.

The supplied archive's feed coordinates are all in Miami, so an Oakland basemap is not explained by the package data. The package is a regression reference; other location-map packages still need browser comparison.

Validation and remaining limitations are recorded with the 7.15.10 build inventory entry.

**Versioning:** create patch build 7.15.10 from current 7.15.9 and promote `preview/current-preview.ts`. The embedded renderer is carried forward with its build identity updated.

## D107 — [QA Studio architecture] Extract ZIP package reader (7.16.0)

**Decision:** move ZIP expansion, `export.json` parsing, asset/video metadata collection, teaser asset selection, and map-preview configuration into `features/package-loading/read-package.ts`. Keep UI state, QA analysis invocation, and preview/renderer handoffs in `app/page.tsx`. Pass the configured Mapbox token into the reader rather than coupling the module to Vite environment state. Preserve the existing package-size threshold and user-facing error.

**Versioning exception:** the user selected 7.16.0 for this behavior-preserving architecture refactor. This does not meet the documented capability-based MINOR criteria; the policy itself remains unchanged, and this release is recorded as an explicit exception. The embedded HTML is carried forward from 7.15.10 with only `PREVIEW_BUILD` updated.

**Validation:** typecheck and production build results are recorded at completion. Package fixture testing is not included in this slice.

## D108 — [QA Studio architecture] Extract teaser package preparation (7.16.0)

**Decision:** move teaser disclaimer assembly, package-derived teaser layouts, media object-URL creation, and their shared types into `features/teasers/`. Keep React rendering in `components/teaser-preview.tsx` and package-workflow state in `app/page.tsx`. Reuse the package reader's `PackageFile` type and the existing teaser geometry helper. Preserve the current URL cleanup ownership and rendered output.

**Versioning:** this is a follow-up slice within the user-approved 7.16.0 refactor; it does not create another build tag. See D107 for the explicit MINOR-version exception.

**Validation:** typecheck, production build, and regression-suite results are recorded at completion.

## D109 — [QA Studio architecture] Extract preview iframe bridge (7.16.0)

**Decision:** move the iframe bridge script and preview-document assembly into `features/preview-bridge/preview-document.ts`. Keep React message handling and app state in `app/page.tsx`. Pass the current embedded HTML and bridge token into the module so it does not select a build or read UI state itself. Preserve the injected script, token substitution, JSZip realm workaround, and host message contract.

**Versioning:** this is another behavior-preserving slice within the user-approved 7.16.0 refactor; no additional build tag is created. See D107 for the explicit MINOR-version exception.

**Validation:** typecheck, production build, and bridge/map regression results are recorded at completion.

## D110 — [QA Studio architecture] Extract host preview message handling (7.16.0)

**Decision:** move host-side iframe message subscription, protocol dispatch, and initial readiness ping into `features/preview-bridge/use-preview-messages.ts`. Keep React state ownership in `app/page.tsx` and supply refs, state setters, and stable preview callbacks to the hook. Preserve token checks, request guards, theme/map synchronization, pending package loading, and generated teaser frame handling.

**Versioning:** follow-up behavior-preserving slice within the user-approved 7.16.0 refactor; no additional build tag is created. See D107 for the explicit MINOR-version exception.

**Validation:** `npm run typecheck`, `npm run build`, and `npm run lint` passed (lint reports existing warnings). `npm test` reports 238 passed and 8 failed; failures are in existing feedback markup, CTV/OTT renderer profile, preview playback source assertions, validator registry, and Mapbox popup layering expectations. The new host-message hook contract test passes. The build retains the existing 500 kB chunk-size warning.

## D111 — [QA Studio architecture] Extract CTV/OTT renderer client (7.16.0)

**Decision:** move same-origin renderer health checks, CTV/OTT render requests, response parsing, object-URL creation, and connection/API error formatting into `features/ctv-ott/render-package.ts`. Keep package format detection, render status state, stale-request checks, and object-URL cleanup in `app/page.tsx`. Preserve the existing endpoints, request headers, concurrent format rendering, and user-facing messages.

**Versioning:** follow-up behavior-preserving slice within the user-approved 7.16.0 refactor; no additional build tag is created. See D107 for the explicit MINOR-version exception.

**Validation:** `npm run typecheck`, `npm run build`, and `npm run lint` passed (lint reports existing warnings). CTV/OTT host and renderer tests passed 15/15. `npm test` reports 241 passed and 7 failed; failures remain in feedback markup, preview playback source assertions, validator registry, and Mapbox popup layering expectations. The stale hard-coded FFmpeg preview profile assertion was updated to follow the current preview pointer. No failure targets the extracted service. The build retains the existing 500 kB chunk-size warning.

## D112 — [QA Studio architecture] Extract feedback bundle assembly (7.16.0)

**Decision:** move feedback metadata generation, evidence file assembly, filename/path sanitization, duplicate attachment naming, ZIP compression, and archive filename generation into `features/feedback/create-feedback-bundle.ts`. Keep form validation, preview capture, browser download initiation, and submission state in `app/page.tsx`. Preserve the documented feedback archive schema and evidence selection. Reject `.` and `..` archive path segments so user-supplied filenames cannot create traversal paths inside the downloaded ZIP.

**Versioning:** follow-up behavior-preserving slice within the user-approved 7.16.0 refactor; no additional build tag is created. See D107 for the explicit MINOR-version exception.

**Validation:** `npm run typecheck`, `npm run build`, and `npm run lint` passed (lint reports existing warnings). Focused feedback tests passed 12/12. `npm test` reports 246 passed and 4 failed; remaining failures are in preview playback source assertions, validator registry, and Mapbox popup layering expectations. Feedback flow assertions now follow the current preview pointer and UI contract. The build retains the existing 500 kB chunk-size warning.

## D113 — [QA Studio architecture] Extract feedback submission client (7.16.0)

**Decision:** move the existing Notion metadata POST request, typed payload contract, and API error parsing into `features/feedback/submit-feedback.ts`. Keep Box URL validation, form field preparation, loading/error/success state, and dialog rendering in `app/page.tsx`. Preserve the endpoint, request payload, and server response behavior. Update the feedback guide to distinguish the manual Box ZIP upload from the optional Notion metadata submission; the ZIP and evidence bytes remain in Box and are not posted to Notion.

**Versioning:** follow-up behavior-preserving slice within the user-approved 7.16.0 refactor; no additional build tag is created. See D107 for the explicit MINOR-version exception.

**Validation:** `npm run typecheck`, `npm run build`, and `npm run lint` passed (lint reports existing warnings). Focused feedback tests passed 15/15. `npm test` reports 249 passed and 4 failed; remaining failures are in preview playback source assertions, validator registry, and Mapbox popup layering expectations. The build retains the existing 500 kB chunk-size warning.

## D114 — [QA Studio architecture] Extract package review preparation (7.16.0)

**Decision:** move package analysis, CTV/OTT format detection, and teaser media/layout preparation into `features/package-workflow/prepare-package-review.ts`, with artboard format detection in `features/ctv-ott/detect-package-formats.ts`. Keep upload guards, package reading, state reset/update, iframe map messaging, URL cleanup, and render handoff in `app/page.tsx`. Preserve package results and user-visible workflow.

**Versioning:** follow-up behavior-preserving slice within the user-approved 7.16.0 refactor; no additional build tag is created. See D107 for the explicit MINOR-version exception.

**Validation:** `npm run typecheck`, `npm run build`, and `npm run lint` passed; lint reports the existing 17 warnings. Focused package/CTV tests passed 19/19. The preparation workflow was exercised against the `navigation_prototype_demo.zip`, `Natera_Signatera.psd.zip`, and `Natrelle_creative_psd.zip` project samples; the browser-only teaser layout functions were stubbed in this Node sample run and remain covered by the existing teaser tests. `npm test` reports 253 passed and 4 failed; remaining failures are in preview playback source assertions, offline renderer validation, and Mapbox popup layering. The build retains the existing 500 kB chunk-size warning.

## D115 — [QA Studio architecture] Extract feedback form and state (7.16.0)

**Decision:** move feedback case definitions, reference and affected-file helpers, feedback form state/actions, dialog UI, and screenshot message exchange out of `app/page.tsx` into the `features/feedback/` feature. The page continues to own the menu entry and supplies current package, preview, theme, build, frame, and bridge token context. Preserve the existing feedback flow and user-visible behavior.

**Versioning:** behavior-preserving continuation of the user-approved 7.16.0 architecture refactor; no additional build tag is created.

**Validation:** `npm run typecheck`, `npm run build`, and `npm run lint` passed; lint reports 14 existing warnings outside the changed files, and the build retains the existing 500 kB chunk warning. Focused feedback tests passed 19/19. Feedback package-evidence selection was exercised with `navigation_prototype_demo.zip` (0 files selected), `Natera_Signatera.psd.zip` (47 files selected), and `Natrelle_creative_psd.zip` (2 files selected). The full suite reports 257 passed and 4 failed: current standalone lifecycle/cache assertion, Compare mute policy assertion, offline renderer registry/engine assertion, and Mapbox Streets popup layering assertion. No feedback test failed.

## D116 — [Package loading] Keep expanded package assets in Preview (7.16.1)

**Evidence:** Large packages made the workspace unresponsive and then crashed the browser after loading. The host expanded the whole ZIP for review, retained every extracted file in feedback state, and sent another full ZIP copy to the Preview iframe. Preview then expanded all assets into Blob URLs.

**Decision:** QA Studio now reads only ZIP-directory metadata and `export.json`. It transfers the same source buffer to Preview after review preparation; Preview remains the owner of expanded image and video bytes. The host preserves asset inventory, analysis, and CTV/OTT detection without retaining a second expanded asset set.

**Versioning:** Patch build 7.16.1. The embedded renderer is carried forward from 7.16.0 with its build identity updated.

**Validation:** `npm run typecheck` and `npm run build` pass. Full tests report 257 passed and 4 known baseline failures: standalone lifecycle/cache, Compare mute policy, offline renderer registry/engine, and Mapbox popup layering. The build retains the existing 500 kB chunk warning.

## D117 — [Teasers] Load media on demand (7.16.2)

**Evidence:** D116 correctly removed the duplicate expanded package from the host, but Teasers still read its media from the initial host package state. The Teasers workspace therefore reported valid video files as missing.

**Decision:** when Teasers is opened, QA Studio extracts only the package's teaser video, poster, branding, peel, pre-qualifier, and disclaimer files. This restores the Teaser preview without retaining those files while the reviewer is in Overview, Findings, Assets, or Main Unit.

**Versioning:** Patch build 7.16.2. The embedded renderer is carried forward from 7.16.1 with its build identity updated.

## D118 — [Map preview] Load map assets and anchor popups (7.16.3)
> **Revised by D168 (7.24.0):** the bubble anchor is production's `[0, -35]` plus `width / 2 + 9`, not the pin height; 728x90 and 160x600 use production's plain popup.


**Evidence:** The package reader extracted `export.json` only and passed that single file into map configuration. A map package therefore produced map components with no store feed or pin artwork, leaving the location maps without the data and image assets needed to render. The Mapbox popup anchor had also drifted from the documented placement and added a fixed horizontal offset. After the bridge extraction, the old source test additionally expected popup CSS no longer used by the bridge.

**Decision:** Extract only the `data.json` feeds and role artwork referenced by detected location maps, then pass those files to the existing map config builder. Keep unrelated package assets lazy. Use the production popup anchor `[popupWidth / 2 + 9, -iconHeight]`, with zero Leaflet popup offset, so the bubble tail follows the rendered pin height. Keep the `theme-bubble` class, whole-popup shadow, and custom production tip. Cover selective archive extraction, standard and scaled pin heights, and the bridge's current popup styling.

**Validation:** Focused map, current-preview, and package-workflow tests pass (21/21); typecheck and production build pass. Archive inspection confirmed the Vivarin sample now yields five maps, 15 stores, and five pin artworks; two non-map samples correctly yield no map assets. In the browser, all five artboards rendered Mapbox tiles, store pins, and the default Walgreens popup. Full suite: 260 passed, 3 failed in the known standalone lifecycle assertion, Compare mute source assertion, and archived offline registry assertion.

**Versioning:** Patch build 7.16.3. The embedded HTML is carried forward from 7.16.2 with only its `PREVIEW_BUILD` identity updated; the map correction is in the QA Studio host bridge.

## D119 — [Playback tests] Follow the current preview pointer (7.16.3 maintenance)

**Evidence:** Two playback source tests were described as checking the current renderer but hard-coded historical `turbo-preview-7.15.3.html`. They failed because that old artifact no longer contains the current lifecycle source. The failure did not demonstrate a standalone-preview or Compare-mode playback defect; the current 7.16.3 artifact contains the tested lifecycle, and the user confirmed Compare behavior works.

**Decision:** Resolve the artifact path from `preview/current-preview.ts` in the playback tests, and name the checks for the current preview artifact. Keep historical 7.15.3 unchanged. No application code or runtime version change is needed.

**Validation:** Playback tests pass 18/18. Full suite: 262 passed, 1 failed in the remaining archived offline-registry parity test.

## D120 — [Package contracts] Share package types and size limit (7.16.4)

**Evidence:** the 600 MB package limit was repeated in the ZIP reader and QA analyzer. Shared package types were owned by `features/package-loading/` but imported by unrelated teaser, feedback, and CTV/OTT features; the reader also depended on teaser-owned byte types. The technical spec still described an active `preview.js` standalone line and three duplicated renderer files, although those files are not current workspace entry points and the root `index.html` loads QA Studio.

**Decision:** place shared package contracts in `types/package.ts`, put the single 600 MB limit in `config/package.ts`, and consume both from the reader, analyzer, and app. Keep raw nested Photoshop descriptors unknown at the external boundary. Correct the current architecture docs while retaining the old feature matrix as historical reference. Preserve package acceptance and QA findings.

**Versioning:** patch build 7.16.4. Keep `preview/archive/turbo-preview-7.16.3.html` unchanged; the 7.16.4 artifact carries its renderer forward with only `PREVIEW_BUILD` updated.

**Validation:** `npm run typecheck` passes. Package-analysis, format-detection, map, and teaser checks pass 50/50; the full suite passes 263/263. `npm run build` passes with the existing 500 kB chunk warning. Direct read/analyze smoke checks pass for `navigation_prototype_demo.zip`, `Natrelle_creative_psd.zip`, and `vivarian_map.zip`. The normalized artifact comparison confirms 7.16.4 differs from 7.16.3 only in `PREVIEW_BUILD`; `git diff --check` passes.

## D121 — [Analyzer boundaries] Extract text and consistency analysis (7.16.5)

**Evidence:** `lib/qa-engine.ts` mixed text-risk diagnostics, cross-size comparison, finding explanations, asset validation, and package summary construction in one module. Its tests exercise the analyzer as a stable public function, so internal separation can reduce coupling without changing the result contract.

**Decision:** Extract text diagnostics, cross-size consistency checks, asset-reference and budget analysis, byte formatting, and finding guidance into `lib/qa-engine/` modules. Keep `analyzePackage`, `formatBytes`, and public result types available from `lib/qa-engine.ts`. Preserve finding content, ordering, IDs, and package summary behavior. Keep the existing 7.16.4 preview artifact unchanged and advance only the pointer to a new 7.16.5 copy after validation.

**Versioning:** Patch build 7.16.5. The embedded renderer is copied from 7.16.4 with only `PREVIEW_BUILD` changed; this host-side refactor does not alter preview behavior.

**Validation:** Focused analyzer tests pass 34/34, including new coverage for tab-wide element and copy consistency. The project test command passes 263/263; typecheck and production build pass. Lint reports 0 errors and 15 existing warnings. The current artifact is 686,958 bytes and matches 7.16.4 after normalizing only `PREVIEW_BUILD`; pointer and declared build agree. Direct read/analyze smoke checks complete for `ipsen_new.psd.zip` (8 artboards), `Cosentyx_DTC.zip` (8), and `IONIS_tryngolza.zip` (8). `git diff --check` passes.

## D122 — [Review view model] Separate finding and asset selectors from page UI (7.16.6)

**Evidence:** `app/page.tsx` contained findings search and facet filtering, grouping, facet construction, asset filtering, severity counts, and context-label formatting alongside React state and rendering. These calculations are pure and can be tested independently without changing page-owned state or UI.

**Decision:** Move those calculations into `features/findings/finding-view-model.ts`. Keep React state, event handling, and rendering in `app/page.tsx`. Preserve filtering order, group keys and labels, facet ordering, and asset scope semantics.

**Versioning:** Patch build 7.16.6. Keep the 7.16.5 preview artifact unchanged; the 7.16.6 artifact carries it forward with only `PREVIEW_BUILD` updated.

**Validation:** Focused view-model tests pass 5/5. The project test suite passes 268/268; typecheck and production build pass. Lint reports 0 errors and 15 warnings in other files. The 7.16.6 artifact is 686,958 bytes and matches 7.16.5 after normalizing only `PREVIEW_BUILD`; the runtime pointer matches. Smoke checks combine package analysis with the new selectors for `ipsen_new.psd.zip` (8 sizes), `Cosentyx_DTC.zip` (8), and `IONIS_tryngolza.zip` (8). `git diff --check` passes.

## D123 — [Preview bridge boundaries] Extract map bridge source (7.16.7)
> **Extended by D168 (7.24.0):** the map bridge is now split into profile, controller, autoplay, frame bootstrap, frame template and capture modules under `features/preview-bridge/`.


**Evidence:** `features/preview-bridge/preview-document.ts` combined general iframe message and capture handling with Leaflet loading, popup styling, and map overlay generation. The map behavior is independently testable and should not be interleaved with unrelated host-to-preview messages.

**Decision:** Move map setup, rendering, lifecycle, and map-config handling into `features/preview-bridge/map-preview-bridge.ts`. Keep general message dispatch and document assembly in `preview-document.ts`. Preserve generated JavaScript behavior, map lifecycle, CSS, anchor calculations, and message ordering.

**Versioning:** Patch build 7.16.7. Keep the 7.16.6 artifact unchanged; copy it forward with only `PREVIEW_BUILD` updated.

**Validation:** The project test suite passes 268/268; TypeScript checking and the production build pass. Lint reports 0 errors and 15 warnings in unrelated files. Focused map bridge and screenshot capture tests pass within the full suite. The 7.16.7 preview artifact carries forward 7.16.6 with only `PREVIEW_BUILD` changed, and the runtime pointer selects 7.16.7. In the approved `vivarian_map.zip` sample, Main Unit loads and the tab3 map and location popup render in the browser. Visual smoke coverage was limited to this one package; remaining sample archive checks were not repeated for this extraction-only change. `git diff --check` passes.

## D124 — [CTV/OTT renderer] Bound captured subprocess diagnostics (7.16.8)

**Evidence:** The local renderer crashed at `scripts/ctv-ott-renderer.mjs` while appending FFmpeg stderr to an unbounded string. Node raised `RangeError: Invalid string length`, after which the Vite proxy reported `ECONNREFUSED` for the renderer on port 4177. The QA Studio app itself remained available.

**Decision:** Retain only the most recent 64 KiB of subprocess stderr. This preserves useful failure diagnostics while preventing verbose FFmpeg output from exhausting the process string limit. A renderer failure remains isolated to CTV/OTT; the app and other review features stay usable.

**Versioning:** Patch build 7.16.8. Keep the 7.16.7 preview artifact unchanged; carry it forward with only `PREVIEW_BUILD` updated. Renderer logic is updated in the current service source.

**Validation:** Focused bounded-output tests pass 2/2 and the full suite passes 270/270. TypeScript checking and production build pass; lint reports 0 errors and 15 warnings already present in unrelated code (including an unused renderer binding outside this change). CTV renders pass for `IONIS_tryngolza.zip` (CTV), `tryptryDTC.psd.zip` (OTT), and `label-notVisible.zip` (CTV). The 7.16.8 preview HTML is 686,958 bytes and matches 7.16.7 after normalizing only `PREVIEW_BUILD`; the runtime pointer and inventory agree. `git diff --check` passes. The production build retains the existing large-chunk warning.


## D125 — [Renderer service boundaries] Extract feedback service (7.16.9)

**Evidence:** `scripts/ctv-ott-renderer.mjs` combined FFmpeg rendering and HTTP lifecycle with Notion pilot-session, Notion feedback-submission, and Box bundle-upload handling. These feedback integrations have independent payload validation, origin checks, and external API calls.

**Decision:** Move feedback request parsing, validation, Notion API operations, and Box upload handling into `scripts/feedback-service.mjs`. Keep the renderer's health and render endpoints and shared JSON response format in `scripts/ctv-ott-renderer.mjs`; route the same three feedback paths through the extracted service. Preserve their URLs, origin policies, request/response contracts, size limits, and status mapping.

**Versioning:** Patch build 7.16.9. Keep 7.16.8 as the previous release and carry its embedded preview forward with only `PREVIEW_BUILD` updated. The change is in the local host service, so the preview artifact has no intended behavior change.

**Validation:** Focused feedback and CTV/OTT tests pass 29/29; the full suite passes 273/273. TypeScript checking and production build pass; lint reports 0 errors and 15 existing warnings. The renderer completes CTV renders for `IONIS_tryngolza.zip` (30.03 seconds) and `label-notVisible.zip` (75.776 seconds), plus an OTT render for `tryptryDTC.psd.zip` (60.127 seconds). The 7.16.9 artifact is 686,958 bytes and differs from 7.16.8 only by the `PREVIEW_BUILD` value; pointer and declared version agree. `git diff --check` passes. The build retains the existing large-chunk warning.

## D126 — [Renderer startup] Load project settings on direct launch (7.16.10)

**Evidence:** The feedback service returned `Notion feedback submissions are not configured.` while both `NOTION_API_TOKEN` and `NOTION_FEEDBACK_DATABASE_ID` were present in the project's `.env.local`. `scripts/preview-stack.mjs` loaded that file before spawning the app and renderer, but `scripts/ctv-ott-renderer.mjs` did not load it when started directly. The handler correctly returned 503 because its process environment lacked one or both settings.

**Decision:** Add one shared `loadProjectEnv` helper and call it from the app stack launcher and the renderer itself. The renderer resolves `.env.local` from its project root, so direct launches receive the same local configuration. Preserve the standard process environment's precedence, server routes, feedback payload behavior, and user interface.

**Versioning:** Patch build 7.16.10 based on confirmed 7.16.9. The embedded preview changes only its `PREVIEW_BUILD` identity.

**Validation:** Focused environment, feedback, and CTV/OTT tests pass 16/16; the full suite passes 275/275. TypeScript checking and production build pass; lint reports 0 errors and 15 existing warnings. A direct renderer-start integration check removed inherited Notion variables, started the renderer as build 7.16.10, and received HTTP 403 for an untrusted-origin feedback request, confirming `.env.local` was loaded before the handler checked configuration. The running renderer on port 4177 was the stale 7.16.8 process; it was replaced with 7.16.10. The existing app proxy at port 5174 now reports renderer build 7.16.10, and its feedback endpoint returns the expected origin rejection instead of the configuration error. CTV renders pass for `IONIS_tryngolza.zip` (30.03 seconds) and `label-notVisible.zip` (75.776 seconds); OTT render passes for `tryptryDTC.psd.zip` (60.127 seconds). The 7.16.10 artifact is 686,959 bytes and matches 7.16.9 after normalizing only `PREVIEW_BUILD`; pointer and declared build agree. `git diff --check` passes. The production build retains its existing large-chunk warning.


## D127 — [Workspace UI boundaries] Extract Overview, Findings, and Assets sections (7.16.11)

**Evidence:** `app/page.tsx` mixed app-wide package workflows and navigation with the full markup for the Overview, Findings, and Assets workspaces. Those sections have independent typed data and action interfaces, while filtering, package state, and preview navigation are shared host concerns.

**Decision:** Move the three screen presentations into `features/overview/overview-section.tsx`, `features/findings/findings-section.tsx`, and `features/assets/assets-section.tsx`. Keep shared package state, filtering calculations, and navigation callbacks in `app/page.tsx`, and pass explicit typed props into each section. Preserve visible controls and behavior. This is a structural refactor only.

**Versioning:** Patch build 7.16.11 based on confirmed 7.16.10. The embedded renderer is carried forward with only `PREVIEW_BUILD` updated.

**Validation:** Focused section-boundary checks pass 3/3; full suite passes 278/278. TypeScript checking and production build pass. Lint reports 0 errors and 15 warnings (existing app hook, image, and unused-code warnings; no warnings originate in the new section modules). The production build retains the large JavaScript chunk warning. `git diff --check` passes. Sample ZIP package analysis plus Findings grouping and Assets filtering pass for navigation_prototype_demo.zip (0 sizes, 2 findings, 30 assets), Natera_Signatera.psd.zip (8 sizes, 73 findings, 125 assets), and vivarian_map.zip (5 sizes, 71 findings, 137 assets). These are data-flow smoke checks; package ingestion, preview rendering, and embedded renderer behavior are unchanged by this view-only extraction.

## D128 — [Teaser lifecycle boundary] Extract lazy media workflow (7.16.12)

**Evidence:** `app/page.tsx` still contained Teaser-only ZIP asset selection and extraction, teaser media/layout state, generated mobile-instream frame coordination, retry/error state updates, and teaser object-URL cleanup. Package analysis, the Teaser presentation, and base package preparation were already separated in D108, D112, and D117.

**Decision:** Move Teaser-specific state, lazy extraction, media/layout URL cleanup, and generated mobile-instream coordination into `features/teasers/use-teaser-workflow.ts`. Put the reusable package asset-name selection rule in `features/teasers/select-assets.ts`. Keep package replacement, overall package state, and workspace navigation in `app/page.tsx`; keep cross-frame message subscription in `features/preview-bridge/use-preview-messages.ts`. Preserve the rule that teaser assets are extracted only after Teasers is opened.

**Versioning:** Patch build 7.16.12 based on confirmed 7.16.11. The embedded renderer is carried forward with only `PREVIEW_BUILD` updated.

**Validation:** Focused teaser workflow, message-bridge, and asset-selection checks pass 7/7; full suite passes 281/281. TypeScript checking and production build pass. Lint reports 0 errors and 15 existing warnings; the new Teasers hook and asset selector introduce no lint warnings. Three sample ZIPs exercised the actual selector: navigation prototype (0 teaser assets), Natera Signatera (4), and Vivarian Map (6). The production build retains the large JavaScript chunk warning. `git diff --check` passes.

## D129 — [CTV/OTT lifecycle boundary] Extract host preview workflow (7.16.13)

**Evidence:** `app/page.tsx` owned CTV/OTT format, video, status, and error state; render orchestration; stale-request checks; retry behavior; and temporary object-URL cleanup. Those responsibilities mixed the CTV/OTT workflow with application composition even though the renderer client and format detector already lived in the feature folder.

**Decision:** Move CTV/OTT workflow state and operations into `features/ctv-ott/use-ctv-ott-workflow.ts`. The hook owns reset on package change, missing/rendering/ready/error states, stale-response rejection, retry-on-open, and cleanup of generated video URLs. Keep UI composition and user-facing messages in the app and keep renderer requests in `render-package.ts`. Preserve existing behavior.

**Versioning:** Patch build 7.16.13 based on confirmed 7.16.12. The embedded HTML is carried forward with only `PREVIEW_BUILD` updated; all code changes are in the QA Studio host.

**Validation:** Focused CTV/OTT and current-preview checks pass 22/22; the full suite passes 281/281. TypeScript checking and production build pass. Lint reports 0 errors and 15 existing warnings; neither the CTV/OTT hook nor its workflow test adds a warning. Three sample ZIPs exercise CTV/OTT detection: navigation prototype (no CTV/OTT formats), Natera Signatera (OTT), and Vivarian Map (CTV and OTT). The 7.16.13 artifact is 686,959 bytes and matches 7.16.12 after normalizing only `PREVIEW_BUILD`; pointer and declared version agree. The production build retains the large JavaScript chunk warning. `git diff --check` passes.

## D130 — [Renderer security] Remove wildcard CORS and validate render origins (7.16.14)

**Evidence:** The local renderer returned `Access-Control-Allow-Origin: *` on JSON and MP4 responses and advertised wildcard preflight permissions. The browser already uses same-origin `/api/ctv-ott/...` requests through the Vite proxy, so the wildcard headers were unnecessary. The `/render` route had no server-side origin check.

**Decision:** Remove the renderer's wildcard CORS headers and return a bare `204` for `OPTIONS`. Validate `/render` requests against the exact configured `TURBO_APP_ORIGIN` or the explicit local development origins used by QA Studio. Preserve no-origin command-line access and the existing render contract.

**Versioning:** Patch build 7.16.14 based on confirmed 7.16.13. The embedded HTML is carried forward with only `PREVIEW_BUILD` updated; the current pointer, renderer health version, inventory, and CTV/OTT specification are synchronized.

**Validation:** Focused renderer, current-pointer, feedback, and route tests pass 37/37. TypeScript checking and production build pass; the production build retains the existing large-chunk warning. The full suite passes 281 tests with one unrelated pre-existing cancellation in `capture-preview.test.mjs` caused by the separate iframe-source change already present in the worktree. CTV smoke renders pass for IONIS Tryngolza, label-notVisible and tryptryDTC packages. Direct HTTP checks report renderer build 7.16.14, no `Access-Control-*` headers, HTTP 403 for an untrusted origin, and normal validation for the trusted local origin.

## D131 — [Preview bridge] Relay playback and browser focus without direct document access (7.16.15)

**Decision:** Replace the host's direct preview-document dataset/API access with token-checked `tqa:set-playback-active` messages. Re-send current workspace activity on `tqa:preview-ready`. The host reports browser focus through `tqa:browser-focus`, based on host-window focus/blur and document visibility; the preview lifecycle consumes that state rather than accessing `window.top.document`. Package replacement relies on the existing `tqa:capture-state` reference only. The iframe remains unsandboxed, and visible playback behavior is intended to remain unchanged.

**Versioning:** Patch build 7.16.15 based on confirmed 7.16.14. Embed the updated shared playback lifecycle into the new artifact; retain prior artifacts unchanged.

**Validation:** Focused preview, iframe-message, artifact, screenshot-bridge, and map-preview tests pass 58/58. TypeScript checking and production build pass; the build retains the existing large-chunk warning. Focused ESLint reports 0 errors and one existing `setActiveTab` dependency warning in `app/page.tsx`. The 7.16.15 artifact embeds `lib/preview-media.js` exactly, and the pointer/build badge agree.

## D132 — [Preview playback] Recheck focus after visible-tab restoration (7.16.16)

**Evidence:** The host's immediate `visibilitychange` check could observe `document.hasFocus()` before the browser restored focus to a newly visible tab. That transient false value was relayed to the preview and could leave its playback gate closed when no later focus event corrected it.

**Decision:** Continue reporting focus loss immediately when the host document becomes hidden. When it becomes visible, defer the focus check to the next task so browser focus restoration can settle, then relay the current visible-and-focused state through the existing token-checked message bridge. Existing pause, restore, and resume behavior remains unchanged.

**Versioning:** Patch build 7.16.16 based on confirmed 7.16.15. Retain all earlier preview artifacts unchanged.

**Validation:** Focused current-preview and playback tests pass 32/32; TypeScript checking, production build, and targeted ESLint pass. Browser smoke checks with `Natera_Signatera.psd.zip` and `vivarian_map.zip` confirm that hidden state pauses video and the deferred visible-state check resumes it; Natera continues playing after tab-arrow navigation. The full suite reports 283 passing tests and one pre-existing cancellation in `tests/feedback/capture-preview.test.mjs` caused by an unresolved mocked promise.

## D133 — [Package loading] Reuse ZIP bytes for map-asset extraction (7.16.17)

**Evidence:** Initial package loading reads the uploaded ZIP into an `ArrayBuffer` for preview transfer, then map-preview preparation called the public file extraction helper, which read the complete ZIP again. This created a second full-size buffer during ingestion even though the required map assets could be selected from the existing bytes.

**Decision:** Reuse the initial ZIP byte view to selectively extract map assets. Keep the public file-based extraction path for on-demand feature workflows, including lazy Teaser and feedback extraction, unchanged in behavior.

**Versioning:** Patch build 7.16.17 based on confirmed 7.16.16. The embedded renderer is carried forward with only `PREVIEW_BUILD` updated; retain all earlier artifacts unchanged.

**Validation:** Package-reader/map-preview tests pass 13/13; the full suite passes 285/285. TypeScript checking, focused ESLint, production build, artifact parity/pointer checks, and `git diff --check` pass. The production build retains its existing large-chunk warning. Real ZIP smoke tests through `readPackage` pass for `vivarian_map.zip` (one `arrayBuffer()` read, 138 assets, five map components) and `navigation_prototype_demo.zip` (one read, 31 assets, no map components). Additional Node smoke attempts on Natera and Cosentyx ZIPs hit `ReferenceError: u8 is not defined` in the fflate callback extraction path; system `unzip -t` validates both archives, but those packages were not counted as passing smoke tests.

## D134 — [Assets] Measure video durations and clarify size thresholds (7.16.18)

**Evidence:** The package reader populated ZIP entry names and sizes but left `durationSeconds` unset, so the analyzer emitted “Video duration could not be verified” for every packaged video even when the clip was within the documented duration limit. In 7.16.18 feedback, `video4.mp4` is 2,637,387 bytes in both the package inventory and affected asset; its earlier 2.52 MiB display represented the same size as Finder's 2.6 MB. A later screenshot also showed `video3.mp4` as 3.17 MB in the app versus Finder's 3.2 MB, a precision difference. The report for `video1.mp4` named the limit but omitted its human-readable measured size.

**Decision:** During package loading, extract videos one at a time and read browser media metadata; preserve the existing unavailable-duration warning when media metadata cannot be read. Keep size validation based on ZIP uncompressed bytes and preserve the `video_ctvott.mp4` exemption. Display inventory sizes in base-1000 decimal units with Finder-matching one-decimal precision while preserving all existing byte thresholds. Use the plain-language warning “Video exceeds the 2.5 MB limit. Please choose a smaller file.” without changing the existing 2,621,440-byte cutoff; finding details retain the exact bytes.

**Versioning:** Patch build 7.16.18 based on confirmed 7.16.17. The embedded renderer is carried forward with only `PREVIEW_BUILD` updated; all behavior changes are in the QA Studio host.

**Validation:** Focused video/package tests pass 43/43; the full suite passes 289/289. TypeScript checking, focused ESLint, production build, and `git diff --check` pass. ESLint retains two unrelated existing warnings (`app/page.tsx:147` and `scripts/ctv-ott-renderer.mjs:376`); the build retains its existing large-chunk warning. The 7.16.18 artifact is 685,968 bytes and matches 7.16.17 after normalizing only `PREVIEW_BUILD`; the current pointer and declared build agree. Real ZIP smoke checks confirm size inventory and measured durations for `Cosentyx_HCP.zip`, `Natrelle_creative_psd.zip`, and `vivarian_map.zip`: below-limit Vivarian `video1.mp4` is 2,378,834 bytes / 15.015 seconds, while the HCP and Natrelle primary videos exceed the documented 2.5 MiB and 30-second thresholds. `video_ctvott.mp4` remains exempt from the individual size rule. An additional `IONIS_tryngolza.zip` Node smoke attempt hit the existing fflate callback error `u8 is not defined` during package extraction; the same limitation is recorded in D133.

## D135 — [Assets] Clarify first-view validation by size (7.16.19)

**Evidence:** The asset inventory showed first-view validation as individual file rows with repeated combined-budget messages, making it difficult to scan per-size totals or understand the separate video and poster checks. The production Turbo reference groups assets by ad size and displays first-view categories alongside separate primary-video information.

**Decision:** Add a per-artboard summary above the detailed inventory with image/logo count and bytes, CSS/JS candidate bytes, fonts, posters and an estimated total; provide a direct action to filter the inventory to a size. Show primary video separately and other packaged videos outside the first-view total. Count poster images and teaser logos in the strict `< 500 KB` (500,000-byte) total, exclude video, and separately require generated posters to be JPG/JPEG and no larger than 30,000 bytes. Since ZIP metadata cannot reliably distinguish framework files or confirm actual requests, include CSS/JS as candidates, mark totals as estimates, and surface potential overages as warnings rather than confirmed violations.

**Versioning:** Patch build 7.16.19 based on 7.16.18. The embedded renderer is carried forward with only `PREVIEW_BUILD` updated; the Assets UI and analysis changes are in the QA Studio host.

**Validation:** The focused first-view/asset/release-pointer suites pass 53/53; the full project suite passes 290/290. TypeScript, production build, ESLint on changed TS/TSX, `git diff --check`, and the 7.16.19 artifact/pointer identity check pass. ESLint reports one pre-existing warning in `app/page.tsx:147`; the production build retains the existing large-chunk warning. Real-package smoke validation was not run because the prescribed `sample/creative` directory is absent from this workspace.

## D136 — [Assets] Align first-view totals and desktop image selection with production (7.16.20)

**Evidence:** The Natera production payload identifies the same four first-view images for each Desktop Expandable size. Their measured ZIP-uncompressed sum is 919,726 bytes; the teaser logo is 7,048 bytes. The separately supplied production arithmetic adds a 3,102,742-byte primary video and an 8,443-byte poster to that, but the user's clarified displayed total excludes both. The Natera ZIP contains no poster file; production confirms the poster is backend-generated for this fixture.

**Decision:** Define the displayed total as selected first-view images plus applicable teaser-logo files, strictly below 500,000 bytes. Exclude primary/secondary video, posters, fonts, CSS/JS candidates, and peel logos; report fonts and CSS/JS separately. For documented Desktop Expandable artboards, reuse the resolved first-tab image set from `970x546` when available. Other artboards retain their own selection, and if the reference set is unavailable, preserve per-artboard fallback behavior. Deduplicate selected images by package-relative path within each size. Match the primary video from the `v1` marker (or `video1.mp4` fallback) and associate its JPG/JPEG poster by basename, preferring a same-directory candidate. Missing/ambiguous posters are not assigned invented bytes; a missing teaser logo contributes zero bytes and is reported as absent.

**Evidence limits:** The shared four-image set and 926,774-byte total are confirmed for Natera Desktop Expandable sizes. The generic `970x546` image-set reuse rule is an explicit reusable implementation extrapolation, not direct production evidence for every creative. Other ad types, network waterfall behavior, and whether absent posters are backend-generated beyond this fixture remain unverified.

**Versioning:** Patch build 7.16.20 based on 7.16.19, as required by the patch-release policy and previously approved. The embedded renderer is carried forward with only `PREVIEW_BUILD` updated; the calculation and Assets UI are in the QA Studio host.

**Validation:** Full suite passes 292/292; TypeScript check, production build, ESLint, and `git diff --check` pass. ESLint reports 13 warnings in existing files outside the first-view changes; the build retains its large-chunk advisory. Direct analyzer runs on Natera, Ipsen, and Cosentyx HCP confirm the Natera desktop totals of 926,774 bytes across six sizes, Ipsen at 514,488 bytes, and Cosentyx HCP at 173,616 bytes. The Natera image set and supplied production payload match the clarified calculation; its packaged ZIP has no poster. The 7.16.20 artifact is 685,968 bytes and differs from 7.16.19 only by `PREVIEW_BUILD`; the current pointer and artifact identity agree.

## D137 — [Assets] Downgrade teaser-logo size findings under the first-view budget (7.16.21)

**Evidence:** A teaser logo can exceed its 10 KiB individual guideline while the selected first-view images and teaser logo together remain below the strict 500,000-byte per-size budget. Treating that case as an error overstates the measured first-view impact.

**Decision:** Keep the existing 10 KiB teaser-logo guideline and first-view total definition. Report an oversized teaser logo as a warning only when every applicable artboard's combined first-view total, including that logo, is below 500,000 bytes. Keep it as an error when any applicable total reaches or exceeds 500,000 bytes, or when no applicable first-view scope can be established. Apply this rule only to teaser-logo files; peel logos are excluded from the first-view total and do not produce teaser-logo-size findings. The first-view budget remains a static estimate, and all other asset validation severities remain unchanged.

**Versioning:** Patch build 7.16.21 based on 7.16.20. The embedded renderer is carried forward with only `PREVIEW_BUILD` updated; the severity adjustment is in the QA Studio host.

**Validation:** All 292 tests pass, including regression coverage that oversized peel logos do not generate teaser-logo-size findings; typecheck, production build, focused ESLint, and `git diff --check` pass. Three prescribed sample ZIPs were analyzed; the under-budget teaser-logo violation in one is a warning. The 7.16.21 artifact is 685,968 bytes and matches 7.16.20 after normalizing only `PREVIEW_BUILD`; the current pointer and artifact identity agree.

## D138 — [Main Unit] Make Compare circular playback size-exclusive (7.17.0)

**Evidence:** Compare-mode circular controls currently start each size's gallery progress and autoplay independently. Only the first size is allowed to advance the synchronized slide selection, leaving other visible progress clocks running without ownership of autoplay.

**Decision:** In Compare, every size's circular playback starts paused. Activating a size assigns progress and autoplay to that size; activating another size transfers the owner and pauses the previous size's clocks and associated videos. The selected owner may advance the existing shared slide selection. Videos without a matching circular control retain their existing behavior. This playback owner is independent of D103's one-size audio selection. Switching to Single view restores the prior controlled-video play intent and the established image-timer behavior. Package replacement resets the Compare playback owner.

**Versioning:** MINOR build 7.17.0 based on user-confirmed 7.16.21, as required for a backward-compatible capability by the release policy. Promote the standalone HTML and `preview/current-preview.ts`.

**Validation:** The focused playback/progress/pointer suite passes 48/48. Circular-control regression checks pass for Natera Signatera, Cosentyx DTC, and Cosentyx HCP. TypeScript check and production build pass; inline scripts parse. ESLint exits successfully with 13 pre-existing warnings, and the production build retains its large-chunk advisory. The full suite reports 180/200 passing; its 20 failures are `ENOENT` errors for historical preview HTML fixtures absent from `preview/archive/`. The 7.17.0 artifact is 691,254 bytes and the pointer/build identity agree; 7.16.21 remains unchanged.

## D139 — [Preview/CTV-OTT] Preserve mobile branch flow and ignore macOS video sidecars (7.17.1)

**Evidence:** The Academy export's 428×622 `button-clientLogo` is under a `CanvasDesign` sibling branch of its full-width video. At 375px, the branch receives the documented `-30px` flow delta, but the logo group's child-background geometry override restored its authored top. CTV/OTT ZIP discovery also treated `__MACOSX/._video1.mp4` as media and passed it to ffprobe, although it is an AppleDouble metadata sidecar rather than the referenced video.

**Decision:** When a retained group replaces its regular top with a child-derived background top, apply the existing responsive sibling delta to that replacement top once, before parent-relative rebasing. Keep authored 428px positions and unrelated branches unchanged. Exclude video paths under `__MACOSX` and filenames prefixed `._` from aggregate size and duration validation; preserve probing of real package videos and the export-referenced source. Do not key either rule to the package, asset name, layer ID, or coordinates.

**Versioning:** Patch build 7.17.1 based on 7.17.0. Promote the standalone preview and `preview/current-preview.ts`; the companion CTV/OTT renderer derives its health build from that pointer.

**Validation:** Focused mobile/video/pointer tests pass 13/13, including real FFmpeg/ffprobe coverage for valid video plus sidecars and malformed video. TypeScript, production build, ESLint, and `git diff --check` pass; ESLint reports 13 existing warnings and the build retains its existing large-chunk advisory. The full suite reports 184/204 passing; all 20 failures are missing historical preview fixtures under `preview/archive/`. The independent IONIS CTV package rendered successfully and its 30.03-second output passed ffprobe. Academy and Cosentyx renders were denied and not retried. The 7.17.1 artifact is 691,301 bytes, and the current pointer and build identity agree.

## D140 — [CTV/OTT] Exclude macOS artwork sidecars and bound render time

**Evidence:** The Academy package's actual 30.03-second, 1920×1080 CTV video probes successfully, but its ZIP also contains 212-byte AppleDouble PNG files under `__MACOSX`. A render reproduction showed FFmpeg opening these files as artwork inputs through the layer-ID suffix lookup and producing no output for more than five minutes. Package discovery had excluded metadata only from video validation, not from raster asset resolution. Neither the browser requests nor renderer subprocesses had a deadline, so this state could persist indefinitely.

**Decision:** Exclude every `__MACOSX` path and `._` file from recursive package discovery before resolving any raster or video asset. Keep valid package videos and malformed-video validation unchanged. Bound renderer health checks to 15 seconds and each CTV/OTT render to 10 minutes; propagate cancellation to subprocesses on timeout or client disconnect. Return HTTP 504 and a visible UI error on render timeout rather than leaving the loading state active. This remains a global package rule, not an Academy-specific workaround.

**Versioning:** Apply the host and renderer behavior to the user-confirmed current build 7.17.1. The standalone preview artifact and `preview/current-preview.ts` remain unchanged.

**Validation:** Focused CTV/OTT tests pass 22/22, including AppleDouble asset discovery, valid video plus sidecars, malformed real video, timeout handling, and child-process cancellation. TypeScript, ESLint, production build, and `git diff --check` pass; ESLint reports 13 existing warnings and the build retains its large-chunk advisory. The full suite reports 188/208 passing; all 20 failures are `ENOENT` errors for historical preview fixtures absent from `preview/archive/`. The fixed renderer successfully produced Academy and IONIS CTV outputs; both passed ffprobe at 1920×1080 H.264, 29.97 fps, and 30.03 seconds.

## D141 — [Dotter] Match production card geometry across sizes and identify package-feed mismatches (2026-12-02)

- The current 7.17.1 preview applies normalized Dotter offers across detected artboards. Retailer logos are fitted to the production reference scale, cards retain a 10px minimum vertical gap, CTA text stays on one line with 1.2 line-height, and compact mobile Fit previews expose whole rows while keeping overflow scrollable. This is a generic component rule; it does not depend on a creative, package, or tab label.
- The production 970×546 expandable Buy Online tab was inspected directly. Its retailer logo images render at 90×30px. The corresponding local preview renders them at 89.6×29.9px. Production cards use a 10px row gap, and the list viewport shows five full cards plus the beginning of the next card. Desktop preserves that partial next row; compact mobile Fit view clips to complete rows.
- The user-provided `dotter-Vivarin.zip` contains a bundled `dotterFeed.json` with six Reese’s products; its first product has ten retailer SKUs. The artwork and production showcase are Vivarin. The package’s separate `data.json` is map POI data. The preview selects the bundled feed as package data, so this content mismatch originates in the downloaded package feed; upload the matching Vivarin JSON to inspect live Vivarin offers. Do not add product-name-specific renderer behavior to compensate for package data.

**Versioning:** Apply to the user-confirmed current build 7.17.1. No build number or current-preview pointer change.

**Validation:** Compared the production showcase with the local preview at 970×546 and inspected all eight detected sizes in the local preview. Verified 89.6×29.9px local retailer logos against production’s 90×30px, whole-card rows in compact mobile Fit, and single-line CTA text. The current artifact’s production build and inline-script syntax check passed; no tests were run in this review.

## D142 — [Dotter] Correct token edge cases and compact preview sizing (2026-12-03)

**Evidence:** The user-provided `vivarin_en_us.json` follows the documented Dotter schema and contains one product with six retailer offers. The current normalizer converted a null rating to numeric zero, used `formattedWasPrice` as the current price when `formattedPrice` was absent, and ignored the documented legacy product `imageUrl` field. A product with no usable retailer offers also left the authored retailer placeholders visible. Compact Fit behavior was selected from the authored artboard width, so a full-width artboard displayed in a narrow preview pane did not receive compact row sizing.

**Decision:** Normalize null ratings/review counts as absent, use only `formattedPrice` for the current price, support legacy `imageUrl`, and hide retailer placeholders when a product has no usable offers. Base compact Fit sizing on the rendered stage width. Keep the behavior generic across feeds and artboards; do not special-case Vivarin or package identifiers.

**Versioning:** Generate patch build 7.17.2 from the user-confirmed 7.17.1 source and update `preview/current-preview.ts`.

**Validation:** Five focused Dotter regressions pass, including normalization of the supplied Vivarin JSON and layer-target detection in both supplied packages. Current-preview pointer checks, TypeScript, ESLint, production build, inline-script syntax, and `git diff --check` pass. ESLint reports 13 existing warnings; the build retains the existing large-chunk advisory. The full suite reports 193/213 passing; all 20 failures are `ENOENT` errors for historical preview fixtures missing under `preview/archive/`. Browser rendering with the supplied files remains unverified because the local browser file picker did not expose a usable file-selection action in this session.

## D143 — [Dotter] Preserve token text styling and render dynamic ratings (2026-12-03)

**Evidence:** In the user-provided production converter source, `VDXContainer.invalidate()` retains the authored HTML and `injectTemplateValues()` substitutes tokens within that markup. The two supplied production HTML captures use nested paragraph/span styling, a `$reviewCount$` token followed by literal suffix text, hidden styling for missing retailer values, and an SVG rating whose fill responds to the numeric `--rating`. The supplied desktop Expandable package has a 970×546 artboard, a 280×66 retailer card, a rating group, and five static star layers. In the 7.17.2 preview, `setDotterText()` replaced the entire text node and discarded those authored paragraph/span runs; the rating mapping did not include star layers and did not update a rating graphic.

**Decision:** Preserve and update token-bearing spans in place so authored typography and literal suffixes remain intact; hide empty dynamic fields. Detect the rating group’s star layers generically and overlay a five-star graphic whose filled width follows the offer rating, hiding both static stars and missing ratings. Source colors from the authored star styling with the demonstrated production gold as a fallback. Keep the renderer behavior generic across Dotter artboards and feeds.

**Versioning:** Patch build 7.17.3 based on 7.17.2. Promote the standalone preview and `preview/current-preview.ts`; retain 7.17.2 and 7.17.1 as immediate comparison builds.

**Validation:** Focused Dotter tests pass 7/7, verifying styled token spans and suffixes, missing-field visibility, five-star rating wiring, the 970×546 desktop Expandable target, and package detection across `dotter-Vivarin.zip`, `vivarian_map.zip`, and `navigation_prototype_demo.zip`. The full suite reports 195/215 passing; all 20 failures are `ENOENT` errors for historical preview fixtures absent from `preview/archive/`. TypeScript and production build pass; lint reports 0 errors and 13 existing warnings, and the build retains its existing large-chunk advisory. Inline-script syntax and `git diff --check` pass. The preview’s browser rendering with the supplied production package remains visually unverified because the session’s local browser file-selection flow did not load the provided files.

## D144 — [Dotter] Match production retailer container structure and clipping frame (2026-12-03)

**Evidence:** The user-provided production container HTML places the retailer list inside a named `retailers` root, then `.vdx-size-full.vdx-scrollable.dotter-retailers-wrapper`, then `.dotter-retailers` with `display:flex`, `flex-wrap:wrap`, and a 10px gap. Six 280×66 retailer cards use `left:7px;top:5.625px`; CTA nodes carry `data-event="onRetailerCtaClick"` and SKU detail metadata. The rating element is 80×14 and contains the production 500×100 SVG mask; its SVG height is 100%, preserving its 70×14 intrinsic ratio. In the supplied desktop Expandable export, `retailers` layer 101594 is 295×429, while its direct `frame` child 101596 is 294×405 and directly encloses the retailer template. The 7.17.3 implementation selected the larger parent group, mounted a grid at stage level with an extreme z-index, and stretched a different rating SVG to the full 80px container.

**Decision:** Prefer a direct `frame` child that tightly contains the retailer templates as the clipping viewport. Mount production-named scroll and flex wrappers inside that frame, derive card positions from the frame/template geometry, and remove source templates from the visible DOM while the data list is active (restoring them when the dynamic list is cleared). Match the production rating polygon, mask, sizing, text field names, and CTA event metadata. Do not hardcode package identifiers or stage coordinates.

**Versioning:** Patch build 7.17.4 based on 7.17.3. Promote the standalone preview and current pointer; retain 7.17.3 and 7.17.2 as immediate comparisons.

**Validation:** Focused Dotter and current-pointer tests pass 17/17. They check the 970×546 target, its direct 294×405 frame and 280×66 card frame, styled tokens, the production SVG contract, promoted retailer root, nested scroll/flex structure, source restoration, CTA event metadata, the supplied Vivarin token, and three sample archives. TypeScript and production build pass; lint has 0 errors and 13 existing warnings, and the build retains its large-chunk advisory. Four inline scripts parse and `git diff --check` passes. The full suite reports 196/216 passing; the 20 failures are missing historical preview files under `preview/archive/`. Browser-level visual parity remains unverified in this session.

## D145 — [Dotter] Keep layout stable before and after feed data (2026-12-03)

**Evidence:** `dotter-Vivarin.zip`, `vivarian_map.zip`, `vivarin_en_us.json`, and the user-provided production `j.ad`, `vdx-components2.js`, and `vdx-container-turbo.js`. In 7.17.4: a card grid without a `retailers` group caused the whole slide to be removed; card offsets were measured before the artboard was attached; token text was sized to the placeholder ink instead of the PSD paragraph box; each repeated card kept its own authored offset; an empty rating converted to zero.

**Decision:** Overlay the retailer list on the authored viewport frame and hide (not remove) source slots. Derive card inset and card layer positions from `export.json`. Render offers in feed order from the most complete authored slot. Size dynamic text to its PSD paragraph box and shrink to fit (minimum 6px), as the production templates do. Use product `name` before `attributes.name`, and keep `$description$` and `$packsize$` separate. Keep retailer logos in their authored image box. Show no stars when an offer has no rating. Compact Fit view still shows whole rows (D141, D142).

**Supersedes:** D144's moving of the frame and removal of the panel, and D141's computed logo sizing. The old test expectation was changed with user approval.

**Versioning:** Patch build 7.17.5 based on 7.17.4, as chosen by the user.

**Validation:** Rendered both Dotter packages before and after the feed on every detected size (Buy Online tab, first slide) in headless Chromium; remote logos and product images were replaced by placeholders because the network was unavailable. Scrolling, link targets, repeated upload and reset were checked. `navigation_prototype_demo.zip` rendered identically to 7.17.4. Not verified: live images, fonts from Google, other carousel slides, other tabs, screenshot capture.

## D146 — [Dotter] Match production navigation, list height and scroll rail (2026-12-03)

**Evidence:** Production showcase `Vivarin_Dotter_Q4 26`, Buy Online tab, mobile Expandable 300x250 main unit (375×812 mobile emulation) and desktop Expandable 970x250 main unit (970×546), compared with 7.17.5 and `dotter-Vivarin.zip` plus `vivarin_en_us.json`. Production shows no product arrows or circular progress for the single-product feed, fills the retailer frame (the next card is partly visible) and draws no native scrollbar. 7.17.5 showed the authored `arrows` and `slideProgress`, cut the mobile list to three whole cards (224 of 256px), and on desktop a 15px native scrollbar covered about 8px of each card. The user-provided production `vdx-components2.js` confirms: the arrows and swipe modules are enabled only when `owner.count > 1`, autoplay (and so the progress timer) requires `count > 1`, `.vdx-scrollable` sets `scrollbar-width:none` and hides `::-webkit-scrollbar`, and the Dotter retailer list attaches a `scrollbar` module with defaults width 4, offset 2, padding 1, minLength 10, colour `#7777`, shown only while the content overflows.

**Decision:** Once a feed is applied, hide the direct `arrows`, `dots` and `slideProgress` children of each Dotter gallery when the feed has fewer than two products; restore them when the feed is cleared, and leave package artwork without a feed unchanged. Size the retailer list to the authored frame at every size. Hide the native scrollbar on `.vdx-scrollable` and draw the production rail and bar 2px inside the list's right, top and bottom edges.

**Supersedes:** the "compact mobile Fit clips to complete rows" rule in D141, D142 and D145, with user approval (option A). The test expectation for compact Fit sizing was replaced.

**Versioning:** Patch build 7.17.6 based on 7.17.5, as chosen by the user. `preview/current-preview.ts` points to 7.17.6.

**Validation:** Focused Dotter tests pass 14/14. The full suite reports 202/222 passing; all 20 failures are the existing `ENOENT` errors for historical previews missing under `preview/archive/`. TypeScript and the production build pass; lint has 0 errors and 13 existing warnings; four inline scripts parse; `git diff --check` passes. In the in-app browser, mobile (428x622 at 375px, mobile emulation) and desktop 970x546 tab 2 with the Vivarin feed now match production on navigation, list height and card width; a two-product feed keeps the controls; clearing the feed restores them and removes the list and rail. `vivarian_map.zip` and `navigation_prototype_demo.zip` render with no layout differences from 7.17.5 on every tab. Not verified: production places its bar about 5px further right, outside the dark frame, which suggests its slot element is wider than the frame; this could not be inspected because the production ad frame is cross-origin.

## D147 — [Dotter] Standard Dotter scroll rail: 7px outside the list, fading (2026-12-03)

**Evidence:** The user-pasted production DOM of the Vivarin 970x250 Buy Online tab shows the `retailers` element at `width:565px` (exactly the authored frame), the `vdx-scroll-rail` with inline `right: -7px`, `data-solo` and `data-valid`, and its bar at `width: 2px; background-color: rgba(119,119,119,0.133)`. In the user's screenshot the bar covers artboard x 923–927, which is the same placement. `vdx-components2.js` defaults the `scrollbar` module to `visibility: "always"` with no rail style; with `visibility: "fade"` the bar is 4px `#7777` while focused and fades to `blurWidth` 2px `blurColor #7772` after `fadeTime` 1000ms. It applies `styles.rail` to the rail as inline style. Neither value appears in the components defaults, `export.json`, `data.json`, `dotterFeed.json`, `customconfig.json` or `vdx-container-turbo.js` (which only applies each element's published CSS). They come from the creative's published component config.

**Decision:** The user confirmed that `right: -7px` with fade is the standard Dotter publish setting. For every Dotter retailer list, place the rail 7px outside the list's right edge (2px inside top and bottom, 4px wide), focus the bar on render and on every scroll, and fade it to 2px `#7772` after 1s, with production's 0.5s width/colour transition. The values are defined once in `DOTTER_SCROLL_RAIL`.

**Supersedes:** D146's rail position (2px inside the list's right edge) and its always-visible bar.

**Versioning:** Patch build 7.17.7 based on 7.17.6, as chosen by the user. `preview/current-preview.ts` points to 7.17.7.

**Validation:** New behavioural tests run the rail code against a fake DOM (565px list → rail `left: 568px`, height 138px; fade after the timer; refocus on scroll; no rail when the list doesn't overflow). In the in-app browser with the Vivarin feed, every size's rail sits 7px outside its list (scaled mobile frames round to 8px and 4px on screen); ancestor clipping leaves it visible; focused and faded computed styles are 4px `#7777` and 2px `#7772`, centred in the rail. `vivarian_map.zip` and `navigation_prototype_demo.zip` match 7.17.6 on every tab (no rails, same layer counts, no errors). Not verified: transition timing in a visible browser window (the test pane reported `document.hidden`, which freezes transitions); a second Dotter creative's published config.

## D148 — [Map] Size location-map role artwork from PSD layer bounds (2026-12-03)

**Evidence:** In `dotter-Vivarin.zip` the map `pin`, `logo` and `button` PNGs are 2x exports without a `-2x` suffix (pin layer 22×32 exported 44×65; logo 44×20 as 88×40; button 100×22 as 200×44). `lib/map-preview.ts` sized role artwork from PNG pixels and halved them only for `-2x` names, so the Mapbox marker and popup images rendered at double size. `vivarian_map.zip` has the same problem with its button (98×21 layer, 196×42 PNG). This matches D024: the `-2x` suffix is not a reliable density signal. Production sizes the marker from the feature's configured `pin.size` (default `24x35`), not from image pixels.

**Decision:** Size pin, logo and button artwork from the role layer's PSD bounds, falling back to PNG pixels (halved for `-2x` names) only when bounds are absent.

**Versioning:** Host change in `lib/map-preview.ts`; no preview-build change. Shipped alongside 7.17.7.

**Validation:** A new map test covers 2x artwork without the suffix. Running the real config builder on the three sample map packages gives: Vivarin pins 22×32/22×33/24×33, buttons 100×22/140×30, logos 44×20/70×32; `vivarian_map.zip` pins 21×30 (unchanged), buttons 98×21; `academySports-retail.zip` (correct `-2x` names) pins 21×30 and logos at their layer sizes, a 0.5–3px change from the halved pixel size. Not verified: the live Mapbox render in the host, which needs a Mapbox token.

## D149 — [CTV/OTT] Renders never outlive the renderer, and cannot spin unbounded (2026-12-04)

**Evidence (confirmed):** On a reviewer's MacBook Air, five `ffmpeg` processes from this renderer had run for 1–2 days at about 60% CPU each, causing sustained heat. All had parent PID 1, came from `turbo-video-render-*` temp folders, and had written 0-byte outputs. Their inputs were `__MACOSX/._*.png` AppleDouble sidecars, so they predate D140 and its 10-minute deadline. A reproduction with an AppleDouble PNG under `-loop 1` produced no frame and about 92 MB of decoder errors in 8 seconds. `ffprobe` exits 0 for such a file (reporting 0×0); a single-frame decode with `-xerror` fails at once.

**Evidence (code, 7.17.7):** D140's cancellation relies on the renderer staying alive. The renderer had no signal handlers, so SIGTERM or SIGINT, the terminal closing, or a crash ended Node without stopping its subprocesses. `preview-stack.mjs` exited 250 ms after signalling its children, did not handle SIGHUP, and did not wait. Locally nothing bounded concurrency: Nginx's `limit_conn 2` applies only when hosted. D140 also filtered only macOS sidecars, so any other undecodable image would still spin for the full 10 minutes.

**Decision:** Make subprocess lifetime a renderer-wide invariant rather than a per-package rule.
- `scripts/run-process.mjs` runs and tracks every subprocess. Abort sends SIGTERM and escalates to SIGKILL after 3 s, and a call settles only after the child exits. *(Superseded in 7.17.9 by D150: stopping is immediate.)*
- `scripts/render-process-supervisor.mjs` stops tracked children on SIGINT, SIGTERM or SIGHUP, and force-stops them synchronously on any other exit.
- `scripts/render-orphan-sweep.mjs` runs at startup. It stops parentless FFmpeg/ffprobe/unzip processes that reference renderer temp folders, and removes those folders after 30 minutes.
- `scripts/render-input-preflight.mjs` decodes each distinct raster input once and returns HTTP 422 naming every unreadable file.
- `scripts/render-progress-watchdog.mjs` stops an encode whose frame count does not advance for 60 s (HTTP 504).
- `scripts/render-slots.mjs` admits `TURBO_MAX_CONCURRENT_RENDERS` renders, default 1. Further requests get HTTP 429 before their upload is buffered.
- `preview-stack.mjs` handles SIGHUP and waits up to 8 s for its children.
- Hosted Compose/systemd set the limit to 2, keeping Nginx's capacity.

No rule is keyed to a package, layer or filename; the AppleDouble case is a regression fixture only.

**Corrects:** The consolidated spec and `deploy/README.md` stated a 1 GiB package cap; the renderer and host enforce 600 MiB (shared limit since 7.16.4).

**Versioning:** Patch build 7.17.8 based on 7.17.7, as chosen by the user. The HTML changes only in `PREVIEW_BUILD`; `preview/current-preview.ts` points to 7.17.8.

**Validation:**
- `tests/structure/ctv-ott-render-lifecycle.test.mjs` adds 17 tests. Real subprocesses must not outlive a parent that is terminated, hangs up or crashes; with the handlers removed, the crash case leaves its child running, so the test can fail. A child that ignores SIGTERM is force-stopped. Real FFmpeg looping on an AppleDouble PNG is stopped by the watchdog. Preflight passes PNG and JPEG and names AppleDouble and truncated files. The tests also cover orphan selection, stale-folder removal and slot limits.
- `npm test`: 242 tests, 222 pass, 20 fail. The same 20 tests fail on an unmodified `HEAD` checkout (layout, gallery, text, screenshot and standalone-embed suites).
- `npm run typecheck` and `npm run build` pass. ESLint on the changed files reports only the existing `screen3TaglineIndex` warning.
- A live server on a spare port stopped a planted parentless FFmpeg at startup and removed stale temp folders. It answered a concurrent render with HTTP 429. On SIGTERM mid-render it exited in 2 s with no FFmpeg left.
- CLI renders: `academySports-retail.zip` CTV (139 `__MACOSX` entries; the package that previously hung) in 40 s, `IONIS_tryngolza.zip` CTV in 47 s, `Cosentyx_DTC.zip` OTT (`__MACOSX` entries) in 19 s, `Sanofi - Alprolix.zip` OTT in 33 s.
- Output parity: the IONIS render differs from the 7.17.7 renderer by 56.85 dB average PSNR. Two 7.17.7 runs differ from each other by 56.84 dB, so encoding is non-deterministic and output is unchanged within that variance.

**Not verified:** Docker/systemd deployment, and closing a real Terminal window (SIGHUP was exercised by signal, not by closing a window).

## D150 — [CTV/OTT] Bound each render's CPU use (2026-12-04)

**Evidence (confirmed):** A reviewer's Activity Monitor showed one `ffmpeg` at 655% CPU during a CTV/OTT render. After a first 7.17.9 iteration, a render of `ipsen_new.psd.zip` (OTT, 261 s source) still showed 829%. On a 10-thread Apple Silicon Mac (4 performance + 6 efficiency cores), the 7.17.8 renderer peaked at 529–926% across four sample packages.

**Root causes (measured):**
- FFmpeg was started with no thread options, so the decoder of every input, the filter graph and libx264 each sized themselves to all cores (88 threads mid-render).
- Still artwork was opened with `-loop 1`, which re-reads and re-decodes each PNG on every output frame (about 7,800 decodes per layer for a 261 s OTT render), followed by its per-frame conversions.
- libx264 `-preset medium` accounted for about 70% of the work on alphaD-bullets OTT (237 of 331 CPU-s).
- A thread budget is not a hard ceiling. FFmpeg 8 runs every stage in its own threads, so the real load is several times the per-stage budget. On ipsen OTT: 5 threads → ~870% peak, 2 → ~490%, 1 → ~320%.

**Decision:**
- `scripts/render-still-inputs.mjs` opens each still once and loops it in the filter graph (`loop=loop=-1:size=1,fps=<rate>,trim=duration=<length>`), rewriting every `[n:v]` reference (split when referenced more than once). The rest of the graph is unchanged.
- libx264 encodes with `-preset faster` instead of `medium`, approved by the user. Codec, bitrate, pixel format and audio are unchanged.
- `scripts/render-resource-limits.mjs`: `TURBO_RENDER_THREADS` (default **a quarter of the logical CPU threads**, minimum 1) is applied as `-filter_threads`, `-filter_complex_threads`, `-threads` before every input, and libx264 `-threads`. A first iteration used half the cores; it still peaked near 870% and was lowered.
- `scripts/run-process.mjs` accepts `niceness`. The renderer starts every subprocess at `TURBO_RENDER_NICENESS` (default 10, range 0–19), so the browser and desktop are scheduled first.
- While rendering, the CTV/OTT page says the render can take a few minutes and leaves the machine usable.

No rule is keyed to a package, layer or file. ipsen_new is a regression fixture only.

**Rejected (measured):**
- Overlaying the scaled peel video at its position instead of padding it to a transparent full frame saved CPU but changed the picture (14–37 dB vs current).
- Ending faded assets when they become invisible saved about 10% but needs per-role visibility rules; not adopted.
- macOS `taskpolicy -c utility`/`background` stretched renders to 2–4× without lowering mean load.
- `-preset veryfast` saved slightly more than `faster` but measurably lowered PSNR (56.9 vs 58.7 dB).

**Output parity:** With the encoder replaced by `framemd5`, the old and new graphs produce identical hashes for every frame of IONIS CTV (900), academySports CTV (900), ipsen_new OTT (7,811) and Cosentyx_DTC OTT (1,350). Preset `faster` vs `medium`, PSNR/SSIM against a lossless render: Cosentyx OTT 54.2 dB / 0.99806 vs 54.0 dB / 0.99801; academySports CTV 52.4 dB / 0.99718 vs 52.2 dB / 0.99707.

**Result (10-thread Mac, default budget of 2 threads):**

| Package (source length) | 7.17.8 time / CPU work / peak | 7.17.9 time / CPU work / mean / peak |
|---|---|---|
| ipsen_new OTT (261 s) | 81 s / 587 CPU-s / 891% ¹ | 105 s / 411 CPU-s / 392% / 474% |
| alphaD-bullets OTT (91 s) | 39 s / 305 CPU-s / 912% | 58 s / 207 CPU-s / 351% / 412% |
| IONIS_tryngolza CTV (30 s) | 44 s / 187 CPU-s / 529% | 70 s / 146 CPU-s / 207% / 254% |
| academySports-retail CTV (30 s) | 52 s / 230 CPU-s / 578% | 66 s / 150 CPU-s / 226% / 269% |

¹ Measured with the first 7.17.9 iteration (half-core budget and `faster`); it is a lower bound for 7.17.8.

Peaks fall by about half, total CPU work by 22–35%, and renders take 1.3–1.6× longer. The longest allowed source (270 s) is estimated at under 2 min on this Mac, inside the 10-minute deadline. Measurements on this machine vary by about ±10% between runs and rise when it is warm; an interleaved A/B on ipsen OTT gave −15% CPU work and −17% time for the still-loop change alone.

**Versioning:** Patch build 7.17.9 based on 7.17.8, as chosen by the user. The HTML changes only in `PREVIEW_BUILD`; `preview/current-preview.ts` points to 7.17.9.

**Validation:**
- `tests/structure/ctv-ott-render-resources.test.mjs` (8 tests) covers budget defaults and parsing, the FFmpeg arguments, priority errors, a real child that reports its own niceness, renderer wiring including the `faster` preset, and the installed FFmpeg accepting the arguments.
- `tests/structure/ctv-ott-still-inputs.test.mjs` (6 tests) covers the input arguments, the graph rewrite (split, `[1:v]` vs `[12:v]`, video untouched, unused stills), renderer wiring, and real FFmpeg producing identical frame hashes for `-loop 1` and the filter loop through a fade.
- `npm test`: 256 tests, 236 pass, 20 fail. The same 20 tests fail on 7.17.8 (layout, gallery, text, screenshot and standalone-embed suites).
- `npm run typecheck` and `npm run build` pass. ESLint on the changed files reports only the existing `screen3TaglineIndex` warning.

**Cancellation regression and fix (confirmed, approved by the user):** After the still-loop change, a cancelled render kept FFmpeg encoding until the D149 force-kill. On SIGTERM FFmpeg closes its inputs and drains the filter graph, and `loop=loop=-1` keeps producing frames until `trim` ends them. Measured on the live renderer with IONIS CTV, FFmpeg exited 3.07 s after the client disconnected, at about 210% CPU, and held the render slot meanwhile. In isolation the demuxer loop stopped 0.24 s after SIGTERM, and the filter loop was still running at 15 s. Completed renders left no process.
- `scripts/render-process-supervisor.mjs` now stops children immediately with SIGKILL (`DEFAULT_KILL_GRACE_MS = 0`) on cancellation, deadline, stall and renderer shutdown. Every renderer subprocess writes only to a temp folder that is deleted afterwards, so a graceful stop gains nothing. A positive grace period is still supported. This changes the D149 rule of SIGTERM followed by SIGKILL after 3 s.
- Rejected: reverting the still loop, which would lose the CPU saving, and repeating SIGTERM until FFmpeg's hard exit, which is fragile.
- `tests/structure/ctv-ott-still-inputs.test.mjs` adds a real FFmpeg test: a looped-still render must stop within 1 s of cancellation. With the D149 supervisor it fails ("FFmpeg ran 3006 ms after cancellation").

**Operational note:** The renderer loads its code once. A running instance keeps its old behaviour until restarted. `/health` reports the build, and the startup log prints the render budget.

**Not verified:** Docker/systemd deployment; the rendering message in a live browser session (the page needs a package upload); battery power draw (`powermetrics` needs administrator rights); laptops other than this Mac.

## D151 — [CTV/OTT] Render a package's formats one at a time (2026-12-04)

**Evidence (confirmed):** In 7.17.9 a package with both CTV and OTT artboards (`pharma_otc_template9`, "CTV + OTT ready") failed immediately with "OTT render failed: Another CTV/OTT preview is already rendering." No FFmpeg process was running and `/health` was healthy.

**Root cause (confirmed in code):** `features/ctv-ott/render-package.ts` posted every detected format at once (`Promise.all`). Since 7.17.8 (D149) the local renderer admits one render (`TURBO_MAX_CONCURRENT_RENDERS`, default 1), so the second request received HTTP 429 and the client then aborted the first. Every two-format package failed locally from 7.17.8 on; the D149/D150 samples each had a single format. A related gap: replacing a package did not cancel its render, so the next package could also be refused while the old render held the slot.

**Decision:**
- The client renders formats sequentially (CTV, then OTT). Each format has its own 10-minute deadline, as the spec already stated ("each render"). The first failure stops the remaining formats; the result stays all-or-nothing.
- `renderCtvOttVideos` accepts a cancellation signal. `useCtvOttWorkflow` cancels the in-flight render when a package is replaced, re-rendered or the view unmounts; the renderer already stops FFmpeg when the client disconnects (D149). A cancelled render shows no error.
- The renderer limit is unchanged. Raising the local default to 2 was rejected: two parallel encodes would double the load D150 bounds. On hosts (limit 2) one user no longer occupies both slots.

Trade-off: a two-format package takes roughly the sum of both render times instead of the longer one.

**Versioning:** Included in patch build 7.17.9, as chosen by the user. The preview HTML is unchanged.

**Validation:** `tests/structure/ctv-ott-host-service.test.mjs` adds three tests (the second format is not requested until the first completes; a failure skips the remaining formats; cancellation aborts the in-flight request and skips the rest). The first two fail against the previous parallel client; the cancellation test hangs on it and is bounded by a 5 s timeout. `tests/structure/ctv-ott.test.mjs` asserts the workflow passes the signal and cancels on package change.

## D153 — [QA engine] Spell check copy in the browser in every copy language (2026-12-04)

**Request:** Wishlist item 3 in `doc/creativeQA.txt` ("Proofread for spelling mistakes"). Spell check must run locally in the browser, accept brand terms, and cover the copy languages and markets the owner listed on 2026-12-04: English, French, Spanish (Spain, Mexico, Catalan), German, Dutch and Arabic; 73% of creatives are for the USA, about 16% for other English markets (UAE, NZ, ZA, AU, CA, UK, IN), and the rest for Spain, Austria, the Netherlands, Brazil, Saudi Arabia and France; 17 verticals.

**Evidence (measured in Node, same engine and files as the browser):**
- `nspell` (pure JavaScript Hunspell) was tried first. It could not load Catalan within 120 s, needed 3.6 s and 334 MB for French, and rejected German compounds such as "Sommerkollektion". It was replaced.
- `hunspell-wasm` 0.3.0 (Hunspell in WebAssembly) loads each dictionary in 48–135 ms (Arabic 445 ms), accepts German compounds, and suggests "collection", "descomptes", "kortingen" and "مجموعتنا" for typical typos. In the built app a package with English, French, German and Arabic copy was ready in 1.6 s with all four languages downloaded.

**Decision:**
- Dictionaries are vendored in `vendor/dictionaries` with their licenses, because `dictionary-*` packages only expose Node loaders and Arabic is not on npm (LibreOffice/Ayaspell). Each is a lazy chunk, so an English-only package downloads only en-US and en-GB (about 1.1 MB) plus the 0.8 MB engine, and the main bundle grows by about 7 KB.
- Languages are detected from the copy, not chosen by the reviewer, because the package does not record its market.
- English accepts US and British spelling, and a separate finding flags packages that mix the two. Strict checking against one market would need a market setting first.
- Vertical term lists are always on, because the package does not record its vertical. Each list holds only industry words the dictionaries reject; brand names belong in `BRAND_TERMS`.
- Details are in the Technical Spec, section 7.2.

**Versioning:** Part of minor build 7.18.0, as chosen by the owner, together with D152 (cropped and hanging copy). This change touches the QA engine only; the preview HTML and `preview/current-preview.ts` come from D152.

**Licenses:** engine MPL-1.1 option; en-US, en-GB MIT/BSD (SCOWL); fr MPL-2.0; es, es-MX MPL-1.1 option; ca LGPL-2.1 option; nl BSD-3-Clause; ar MPL-1.1 option. German (igerman98) is GPL-2.0 or GPL-3.0 only, like every usable German Hunspell dictionary. **The owner decided on 2026-12-04 to drop German for now**: the dictionary is not bundled, and German copy gets the `copy.spelling-language` note. Punctuation rules still run on it.

**Unconfirmed first guesses, to validate on real packages:** the marker word lists and the two-marker threshold; accepting English words in other-language copy; the two-edit typo threshold; the five-letter acronym rule; the 30% language guard; the seed vertical terms and brand terms; NZ, IN and UAE English treated as British; Canadian copy may mix US and British on purpose and will get the variant finding. Brazil (Portuguese) has no dictionary and gets the language note.

**Not done yet:** a market setting for strict US or British checking (en-AU, en-CA and en-ZA dictionaries exist but are not bundled); an "Add to dictionary" action in Findings; per-client brand lists; `dir="auto"` for Arabic text in finding cards.

**Validation:** `tests/qa-engine/spelling.test.mjs` (13 tests) runs the real engine and dictionaries: typos and suggestions, correct English copy with acronyms, brand casing, URLs, numbers and compounds, term lists, British spelling, mixed US and British, a correct sentence and a typo in each of French, Spanish, Catalan, Dutch and Arabic, German copy getting one note, English inside French copy, Portuguese copy, hidden layers, and dictionary selection. `tests/structure/package-workflow.test.mjs` covers loading the detected dictionaries and continuing when one fails. Not yet run on the sample packages on the owner's Mac.

**Addendum, grammar and punctuation (2026-12-04, requested by the owner):**
- No mature grammar checker runs in the browser for French, Spanish, Catalan, German, Dutch or Arabic; LanguageTool needs a Java server. Harper does English in the browser. Measured on typical ad copy it caught "Their going" (they're), "The the" and a space before a comma, and stayed quiet on "SHOP NOW", "Find a dealer near you" and "Free shipping on orders over $50".
- Decision: Harper for English grammar, loaded in the background; our own punctuation rules for all seven languages. The owner decided on 2026-12-04: punctuation rules only for the other languages for now, and a self-hosted LanguageTool server (next to the CTV/OTT renderer) goes on the backlog.
- Harper is 20 MB (8.5 MB compressed) and has one wasm file per page load; the first review appeared in 0.44 s and grammar findings followed at 1.2 s on a local server. Real networks will be slower, especially without compression.
- Guesses to validate: the reported Harper kinds and disabled rules; French spacing as an info note; the Spanish opening-mark rule.
- Validation: `tests/qa-engine/punctuation-grammar.test.mjs` (7 tests, real Harper and dictionaries). Full suite: 280 tests, the same 20 pre-existing failures.

## D155 — [Findings] Cross-size consistency engine, merged issues and review marks (2026-12-04)

> Recorded as provisional D152; renumbered to D155 when `main` (7.18.0, D152 cropped and hanging copy, D153 spell check) was merged into `fix/ui` (2026-12-05).

**Evidence (confirmed):** The 7.17.9 engine was run on seven sample packages (Cosentyx DTC, IONIS Tryngolza, Natera, Academy Sports, Dotter-Vivarin, AlphaD, SPIRIVA). Every package produced 3–5× more rows than distinct issues (Cosentyx 77 rows / 21 issues; IONIS 103 / 22) because findings were grouped by layer, so the same problem on eight sizes showed as eight rows. About 90% of rows were information notes. The cross-size check only tested exact copy presence and layer-name roles (`head`, `cta`, `bg`), so it could not report what differed. Layer names proved unreliable for matching: in IONIS a layer named "What are triglycerides? copy 3" holds different copy. In IONIS tab 3, three sizes read "50 mg" and "998 mg/dL" where five sizes read "80 mg" and "968 mg/dL"; 7.17.9 reported neither.

**Decision:**
- `lib/qa-engine/consistency-analysis.ts` replaces the element/copy-presence rules. Copy is matched across interactive sizes by its text (case, punctuation, legal marks and spacing ignored), never by layer name. Rules: `consistency.copy-variant` (similar copy with different words; **error when the numbers differ**, otherwise warning), `consistency.copy-format` (same words, different capitals, punctuation or symbols), `consistency.copy-missing`, `consistency.font`, `consistency.color` (ignores ≤8-unit export rounding), `consistency.caps`, `consistency.trademark`, `consistency.slide-order` (warning) and `consistency.slide-count` (information).
- False-alarm guards, generic and not keyed to any package: copy split over several text layers on a size counts as present (≥90% word coverage); splitting copy over more slides is not flagged, only a change in order; a size sharing under 35% of its copy with other sizes in a tab is treated as its own design and gets one `consistency.separate-design` note instead of line-by-line rows; a style difference is reported only when one value is a strict majority.
- `assets.image-stretched` (warning): a placed image whose width and height were scaled by different amounts (≥8% plus a whole-pixel rounding allowance). Template controls and rules thinner than 5 px are ignored. Solid shapes can stretch harmlessly, so it stays a review item.
- Each new finding is still emitted per affected size with its layer, so "Show in preview" keeps working, and carries an `issueKey` and an optional `comparison` (expected text, actual text, matching sizes). `PackageSummary.consistency` holds a per-tab size matrix with rows only for elements that differ.
- Findings screen: findings are merged into one issue per problem (`features/findings/issue-model.ts`) and sorted into **Must fix** (error), **Check** (warning) and **FYI** (information, folded by default). Each card shows affected sizes as preview buttons, the matching-size count, a word-level highlight of what differs, and **Intentional** / **To designer** marks. A **Size matrix** view shows ✓ / ≠ / — per element and size. Overview Errors/Warnings become Must fix/Check and count merged issues.
- Review marks are stored per package (source file name + ZIP size) in this browser's `localStorage`, nothing leaves the computer, and the JSON report gains a `review` section (progress and each issue's mark).

**Versioning:** Minor build 7.19.0 on its own branch (`feature/findings-v2`) from 7.17.9, as chosen by the user, so the parallel spellcheck 7.18.0 is not affected. The preview HTML carries 7.17.9 forward with only `PREVIEW_BUILD` updated. To be moved onto 7.18.0 and re-tested once 7.18.0 is merged.

**Validation:** `tests/qa-engine.test.mjs` replaces the old presence test with eight cross-size tests (number difference as error, wording, formatting, missing vs split copy, font/colour, rounding and separate design, slide order vs split, stretched image vs template control). `tests/structure/issue-model.test.mjs` adds seven tests (merging, keys, severity, stable ids, filters, marks and progress, word diff). Sample packages after the change (issues: Must fix / Check / FYI): Cosentyx 0/5/19, IONIS 2/12/27 (both dosage mismatches), Natera 0/18/10, Academy Sports 0/4/6, Dotter-Vivarin 0/6/4, AlphaD 0/10/9, SPIRIVA 8/14/20, vivarian_map 0/9/9.

## D156 — [Tests] Regression tests read the current preview build (2026-12-04)

> Recorded as provisional D153; renumbered to D156 in the same merge (2026-12-05).

**Evidence (confirmed):** Commit `42d40d4` (2026-12-01, "Cleanup of Archive and recent preview builds") deleted 105 files from `preview/archive/`, including the builds 17 test files opened by name (7.8.0–7.15.5). Those files failed before reaching most of their checks; at 7.17.9 the suite reported 264 tests, 21 failing. Even when they passed, they only proved each fix worked in a frozen old build, not in what ships.

**Decision (user-approved, 2026-12-04):** tests read the build named by `preview/current-preview.ts` through `tests/helpers/current-preview.mjs`. Version-identity and old-versus-new diff checks were removed, because they describe a past release rather than current behaviour: `paragraph-text-bounds` ("corrected 7.9.8 restores 7.9.7", "identifies itself as 7.9.8"), `ordinary-shape-radii` ("7.9.9 changes only…"), `slide-progress-variants` (7.13.6 hash), `render-tree-fix` (7.8.6 and 7.9.7 build-number checks). Where the current build intentionally differs, the test now states current behaviour:
- `slide-progress-variants`: the circular control is always play/pause, also on video slides; audio glyphs are never chosen; a gallery that exported only an audio glyph shows play/pause in that slot (D089).
- `photoshop-text-presentation`: paragraph styles include `spaceBefore`/`spaceAfter` (paragraph spacing, 7.15.5); text-sync candidates include `paddingLeft + paddingRight + textIndent`, matching production `vdx-container-turbo.js` 3.13.12-0 (Technical Spec §4).
- Test stand-ins updated for newer preview code only: `closest()` on the fake element (`ordinary-shape-radii`); `stageWrap`, `activeCategory` and `P.resetGalleryProgress` stubs (`gallery-interaction`; D077 click-out wiring); signature and loop-name drift in `mobile-expandable-responsive`.

**User review (2026-12-04):** all four expectation changes approved. The circular control stays play/pause on every slide, with sound as a separate speaker button (D089); the user confirmed in the browser that it works as expected. This is an app-specific behaviour of the Main Unit compare view, so it is not required to match production. Paragraph `spaceBefore`/`spaceAfter`, indent-inclusive text sync and removal of version-identity checks are approved as listed.

**Open (needs owner decision, tests left failing on purpose):**
- Resolved 2026-12-04 (user-approved): `validator.test.mjs` "offline HTML embeds the current registry". `doc/layer-structure/rules.json` changed on 2026-11-10 (`98e5db0`) but the preview still embedded the older wording of one component exception note. Only the `STRUCTURE_REGISTRY` line of `turbo-preview-7.19.0.html` was replaced from `rules.json`; the embedded checker code was already identical. `scripts/structure/embed.mjs` was not used: it targets the deleted 7.8.0 archive file and also rewrites the checker code.
- `render-tree.test.mjs` "embeds renderer implementation exactly" and `render-tree-fix.test.mjs` "fix version embeds its own engine": `scripts/structure/render-tree.js` (last changed `dfda803`, 2026-09-15) and the renderer inside the preview have diverged in both directions. Which copy is the source of truth needs deciding before either is synced.

**Validation:** full suite 355 tests, 350 pass, 2 fail (the open render-tree item above), 3 skipped. Before: 264 tests, 21 failing.

## D157 — [Deployment] Serve the whole app from the company VM with Docker Compose (2026-12-04)

> Recorded as provisional D154; renumbered to D157 in the same merge (2026-12-05).

**Evidence (confirmed):** The app was hosted as static files, which cannot run the CTV/OTT renderer, so server-side CTV/OTT rendering was unavailable there. The company VM `atulturboqavm` (Debian 12, 4 vCPU, 15 GB RAM, 50 GB disk, private address, Docker via `sudo docker`) was running only the renderer at 7.15.7. While packaging 7.19.0, `deploy/docker/renderer.Dockerfile` and `deploy/build-static-server.mjs` copied only `ctv-ott-renderer.mjs` and `box-feedback-upload.mjs`, but since 7.16.9/D149–D151 the renderer imports ten more sibling modules (`feedback-service.mjs`, `run-process.mjs`, `render-*.mjs`, …). A release built that way would fail at startup.

**Decision (user-approved, 2026-12-04):**
- Serve the app and the renderer from the VM as one HTTPS site: `deploy/docker/compose.yaml` adds an unprivileged Nginx container (`deploy/nginx/turbo-qa-docker.conf`) that serves `dist/` and proxies `/api/ctv-ott/*` to the renderer container. The renderer stays on host loopback. This replaces the previous recommendation that the app stay on its static host with only the renderer on the VM, which remains documented as an alternative.
- Access: company network/VPN only, with no login in front of the app, so reviewers are never blocked. Sign-in will later be optional and only unlock account features (history, versions, tracking).
- Enabled integrations: Notion feedback. Box upload and pilot-session tracking stay off (the pilot route returns 404).
- The Dockerfile and release builder copy every top-level `scripts/*.mjs`, so a new renderer import cannot be left out.
- The web container gzips static files (CSS, JS, JSON, SVG, WebAssembly). Added after the merge with 7.18.0 (D153), whose spell-check dictionaries and grammar engine grew `dist/` from about 2 MB to 38 MB; the Arabic dictionary chunk is 7.2 MB raw and 1.5 MB gzipped. API responses are not compressed (2026-12-05).

**Validation:** 7.19.0 release built; the renderer started from the extracted archive and `/health` reported `7.19.0`. Typecheck passes; test suite 356 tests, 354 pass, 2 fail (the open render-tree item in D156, unrelated).

**Not verified:** the Nginx container, HTTPS routing and gzip responses (Docker Desktop could not start on the build Mac; first run is on the VM), CTV/OTT renders through the VM, and Notion feedback from the new origin. The current 7.15.7 release folder stays on the VM for rollback.

## D158 — [Findings] Review panel with pins over the ad; Findings becomes a summary (2026-12-05)

**Evidence (confirmed):** With merged issues (D155) the Findings page still showed every issue as a full card (IONIS: 2 Must fix, 14 Check, 29 FYI), so a reviewer read a long page away from the ad and had to jump to Main Unit per card to see the element. Design review tools (Figma comments, Markup.io, Pastel, Linear triage) put numbered markers on the artwork and a detail panel beside it, with keyboard triage.

**Decision (user-approved mockup, 2026-12-05):** a mix of a detail panel with keyboard triage (concept A) and numbered pins on the ad (concept B).
- Main Unit gets a right-side **review panel** with **Findings** and **Component** tabs, collapsible to a rail. Findings follow the view: Compare shows issues on sizes on screen plus package-level issues; Single view shows only that size's issues.
- Must fix and Check issues are numbered once per package and pinned on their element in the preview; several issues on one element **merge into one count pin** ("1 +2"). Issues on a tab or slide not on screen get a **jump link** in the panel that switches the preview there. FYI is not pinned.
- Triage keys J/K/I/D/Esc. I and D set marks rather than toggle (`setMark` no longer toggles), so a repeated key cannot undo a mark; the Intentional / To designer buttons still toggle.
- The Findings page **stays as a summary** (counts, progress, filters, size matrix, report); rows open Main Unit with the issue selected. This replaces the full issue cards of D155 (marked cards dimmed → reviewed rows and pins grey).
- The **Component** tab is **read-only** first: picks a layer in the preview and shows its export properties and issues. Editing is out of scope.
- Generic: pins locate elements only by the rendered `data-structure-layer-id` and the finding's artboard; nothing is keyed to a package. The preview bridge (`features/preview-bridge/issue-pin-bridge.ts`) only draws an overlay and reads preview controls; it never changes package data.

**Versioning:** minor build 7.20.0 (user choice). The preview HTML carries 7.19.0 forward with only `PREVIEW_BUILD` updated; all changes are host-side plus the injected bridge.

**Validation:** `tests/structure/review-panel.test.mjs` (8 tests: numbering, view filter, count pins and reviewed state, Single-view pins, jump target and state label, J/K and next-open queue, layer description, bridge source). Browser-checked with IONIS Tryngolza, Natera Signatera and Dotter-Vivarin: summary → Main Unit selection, jump to tab/slide with scroll, pin outline, Single-view filtering, I/D marking from the panel and from inside the preview, reviewed pins grey, Component picking (CTA, client logo). Full suite 379 tests, 376 pass; failing: the two open render-tree items (D156) and `punctuation-grammar` (harper.js cannot load its wasm from a path containing a space; environment).

**Not verified:** a count pin in the browser (none of the three packages has two issues on one element; covered by unit test); dark theme by eye.

## D159 — [Findings] Reset marks for the open package (2026-12-05)

**Evidence (confirmed):** Review marks persist per package version in `localStorage` (D155). Natera showed 24 of 24 issues reviewed from marks left by earlier testing in the same browser, and the app offered no way to clear them except toggling each mark off. Storage size is not a concern: one package version is about 1–1.5 KB of marks; 6 creatives × 8 revisions is about 50–75 KB of a roughly 5 MB browser budget, and the app reads one entry per package open.

**Decision (user-approved, 2026-12-05):**
- The review panel header gets **Reset marks**, which clears all marks of the open package after a confirmation dialog. Other packages are untouched; findings are unchanged.
- Rejected: clearing history automatically once every issue is marked (a fully marked package is the state worth keeping, and a mark is a decision, not proof of a fix); capping history at two versions per creative with a prompt at upload (asks for a storage decision when review starts, for a problem reviewers do not feel).
- Not built for now: an app-wide **Clear review history** action, and automatic cleanup. If cleanup is added later it should run only when stored data passes about 70% of the browser budget, removing the least recently opened entries and never the open package.
- Saving an empty set of marks removes the package's entry (`saveReviewMarks`), so a reset or un-marking the last issue leaves no empty record.
- **Marker toggle fix (same build, user-approved 2026-12-05):** hiding issue markers with the eye toggle left the selected issue's element outline (`tqa-pin-target`) on the ad, because `drawPins()` placed it without checking `pinState.visible`. It now follows the toggle like the pins. Component picking boxes (`tqa-inspect-box`) and the always-on text-QA outlines (D042) are not issue markers and stay. Selecting an issue while markers are hidden still scrolls to its element, without an outline.

**Versioning:** patch build 7.20.1 (user choice). The preview HTML carries 7.20.0 forward with only `PREVIEW_BUILD` updated.

**Validation:** `tests/structure/issue-model.test.mjs` adds a test for `saveReviewMarks` (writes marks, removes the entry when empty, reports a full or blocked storage instead of throwing). Browser-checked with Natera Signatera and IONIS Tryngolza: the dialog lists the mark count ("Reset 1 review mark?" singular), review keys are ignored while it is open, Cancel keeps the marks, Reset removes the stored entry and shows 0 reviewed, the button is then disabled, and the other package's marks are kept. Full suite 380 tests, 377 pass; failing: the two open render-tree items (D156) and `punctuation-grammar` (environment, D158).

## D160 — [Rendering] Jump buttons render and open their target tab (2026-12-06)

**Evidence (confirmed):** The down arrow on tab 1 of mobile expandable (`428x622`) creatives did not show in any package. It is the layer `button-jump1 [tabComponent-2]` (layerKind 5). The preview skipped it because D026 listed `button-jump*` as never rasterized. All 8 sample packages checked ship its PNG: Cosentyx DTC (only the `-2x` file), Cosentyx HCP, Ipsen, ipsen_new, Sanofi Alprolix, TRYPTYR (also `[tabComponent-3]`), 51294 Tryngolza and IONIS Tryngolza. The preview also had no click behavior for it; in production a click opens the referenced tab.

**Decision (user-approved, 2026-12-06):**
- `button-jump*` is removed from `NEVER_RASTERIZED_NAME_PATTERNS` (D026 revised). The layer paints like any image layer, including the existing `-2x` retry (D024) and mobile-expandable positioning.
- `jumpTabFromLayerName()` reads `[tabComponent-N]` from the layer name. `markJumpButton()` runs in the image and shape paint paths (not inside `createStructuralMount`, which stays self-contained) and gives the element `data-jump-tab="tabN"`, `role="button"` and keyboard focus. The stage's existing click/Enter delegate selects that tab if the tab exists in the current controls. Other bracket targets render without a click.
- Generic: keyed only to the `button-jump` naming convention, never to a package; applies to every size and to gallery slides that use the same pattern.

**Versioning:** minor build 7.21.0 (user choice), from 7.20.1.

**Validation:** `tests/structure/jump-button.test.mjs` covers the target parser, the removed exclusion and the click delegate. Browser-checked at 428x622 in Single view (2026-12-06): Cosentyx HCP, IONIS Tryngolza and Cosentyx DTC (`-2x` file only) show the tab-1 arrow and open tab 2 on click; TRYPTYR's tab-1 arrow opens tab 2 and its `rmGallery` slide arrow `[tabComponent-3]` opens tab 3. Full suite 381 pass; the 3 failing tests also fail on 7.20.1.

## D161 — [UI] Production device skin for mobile expandable Single view (2026-12-06)

**Evidence (confirmed):** The production Showcase (`showcase.vdx.tv/cc/q/0/#old9pA/16`) shows the mobile expandable inside a device skin: `div.w-[433px].h-[850px]` with background `iphone_x_bezel-KEzGMXTU.png` (866×1706 PNG, 54,966 bytes, SHA-256 `bc15a482…c07316`) and the 375×622 creative iframe at left 29, top 115. The PNG already contains the status bar, URL bar and Safari toolbar. Production has no 428 skin. The same visit recorded the production scroll behavior (doc 15 §7).

**Decision (user-approved, 2026-12-06):**
- The production PNG is downloaded (user-approved) and embedded in the preview as a data URI, keeping the HTML self-contained.
- Focused Single view frames `428x622` in the skin: Fit (375) uses the production PNG unmodified; 1× (428) uses a 486×850 variant built from the same PNG by repeating uniform columns (doc 15 "Device skin"). The user asked for a frame on both views.
- `buildArtboardEl` takes `deviceSkin`, passed only from Single view's `paintCards`; `wrapInDeviceSkin()` places the existing screen element in the skin's screen window. Compare, layout audit and screenshot capture do not pass it, so their geometry is unchanged.
- Production scroll (continuous stack under a fixed header) is **not** implemented here; an opt-in Scroll mode is approved for a later build. Doc 15 §7 policy stands until then. **Superseded in 7.23.0 (D162):** the stack ships as the Single view default, with no opt-in mode.

**Versioning:** minor build 7.22.0 (user choice), from 7.21.0.

**Validation:** `tests/structure/device-skin.test.mjs` (5 tests: the 375 skin's hash and size, the 428 skin's size, screen window offset and scaling, unsupported sizes, Single-view-only use). Browser-checked with Cosentyx HCP (375 and 428, arrow still opens tab 2 inside the frame, Compare unframed), IONIS Tryngolza and Cosentyx DTC (375). Full suite 386 pass; the 3 failing tests also fail on 7.20.1.

## D162 — [Interaction] Mobile expandable tabs scroll as a stack in Single view (2026-12-06)

**Evidence (confirmed):** Showcase `#old9pA/16` scrolls all tabs as one vertical stack under a fixed header, and the tab-1 down arrow smooth-scrolls to tab 2 (doc 15 §7). The production stack component (`vdx-components2.js`) makes each tab an item the height of the tab component's frame, scrolls `to(i)` over `|Δ| / viewport height × 500ms`, and in portrait, 250ms after scrolling stops, moves to the most visible item only when it differs from the current one. Inactive items take no pointer events.

**Decision (user-approved, 2026-12-06):**
- Scroll is the **default** for focused Single view `428x622`, at Fit (375) and 1× (428); there is no opt-in toggle. This replaces doc 15 §7's "tab selection only" policy for Single view and the later Scroll mode planned in D161. Compare keeps tab selection.
- The window is `tabComponent`'s direct `frame` child (`model.tabStackFrame`). No frame, or one tab: no stack.
- The active tab stays the real render; the other tabs are painted from entry copies in their opening state (`tabStackOpeningState`: first slide, or a category gallery's home), `inert`, media paused.
- Wheel, snap and animation follow the production rules above (`TAB_STACK_SNAP_DELAY_MS = 250`, `TAB_STACK_DURATION_MS = 500`). Tab buttons, the next-tab arrow and jump buttons (D160) animate to the target, which then becomes the active tab. The wheel returns to the page at either end and to nested scrollers that can still move.
- **375 card height (user asked to measure first; measured 2026-12-06):** at 375, a tab whose direct child is a full-width video gets a card shorter by the video's rounded height delta (−30 for 241px), so the next tab's title bar shows at the bottom of the first screen, as in production. Showcase Vivarin measured tab 2 at y≈588–591 at 375 (doc 15 §7). This adds an explicit responsive height rule under doc 15 §4.1 for stack cards only; tab content geometry is unchanged. The resting position is stored relative to the active card so Fit/1× switches stay docked.
- **Issue markers (QA Studio bridge):** markers and the selected outline drew over the header while the stack scrolled, because `renderedBox()` in `features/preview-bridge/issue-pin-bridge.ts` clipped only to the stage. It now also clips to every ancestor whose overflow is not visible (user-applied, 2026-12-06). A marker at a clipping edge still overlaps it by half its height; keeping it fully below was judged not worth an extra placement rule (user decision).
- Generic: keyed to the `tabComponent` / `frame` structure, never to a package.

**Versioning:** minor build 7.23.0 (user choice), from 7.22.0.

**Validation:** `tests/structure/tab-stack.test.mjs` (8 tests: visibility and most-visible math, opening state, frame parsing, Single-view-only gating, navigation hooks, render lifecycle, inactive items). Browser-checked in the standalone 7.23.0 preview: Cosentyx HCP (wheel rests between tabs then snaps to tab 2; next-tab arrow, tab button and down arrow animate; tab-1 video paused off-screen; 1× works inside the 428 skin; Compare has no stack), IONIS Tryngolza (356px frame) and Cosentyx DTC (436px frame), no console errors. The 375 card rule was reported on Natera (blank strip below tab 1) and checked against the Showcase; after the change Cosentyx HCP and DTC show tab 2's title bar at the bottom at 375 (cards 406/436/436), IONIS shows it with a 356px frame (326/356/356), the down arrow docks tab 2 at 0 in both views, and 1× keeps every card at the frame height. During validation, gallery tabs first painted blank because `paintArtboard` paints nothing for a gallery tab without a slide; fixed with `tabStackOpeningState`.

## D163 — [UI] Studio shell redesign, proposed and under UX test (2026-12-06)

**Status: proposed.** The layout below was approved as a mockup and is being tested with the QA team on a separate prototype page. The live app (`index.html`, `app/page.tsx`) is unchanged until the test results are reviewed; the changes then ship in phases, one review each (user decision).

**Evidence (confirmed):** UX audit of 7.23.0 with three samples (`dotter-Vivarin`, `academySports-retail`, `Cosentyx_DTC`); the user's five structural points (intuitive first screen, informative header, creatives first in the toolbar, a less busy Main Unit top, one consistent style); mockup comments on the design canvas.

**Proposed decisions (user-approved mockup):**
- **Header:** app name, build chip next to it, and one app menu holding every package-wide action: Download report, Screenshots and review PDF, Run layout audit (Beta), Replace ZIP…, Report feedback, Theme. The creative name moves into the page body.
- **Navigation:** Overview · Main Unit · Teasers · CTV/OTT (with a generating status). The Findings and Assets tabs are removed: issues live in the Main Unit panel; the Findings summary and size matrix open from the panel ("Size matrix · FYI notes") or the Overview, and Assets open in place from the Overview's first-view card, each with a Back link.
- **First screen:** a benefit-led heading, one drop zone with **Choose ZIP**, three numbered steps and a privacy line with an info icon.
- **Main Unit toolbar:** Single view / Compare as a segmented control; sizes as chips on the same bar, radio buttons in Single view and checkboxes in Compare (with an **All** chip). Chips that do not fit go into "+N more"; the size shown in Single view always stays visible. The tab and slide are named next to each ad's size label above the ad ("970x546 · Showing tab2 · slide 1 of 2"), not on the toolbar.
- **Tab and slide buttons removed** from the toolbar: reviewers use the ad's own tabs, arrows and dots. A picker for tab and slide stays in the toolbar, hidden until it receives keyboard focus, so keyboard users still reach every state (user-confirmed condition for this change).
- **Right panel:** three tabs, **Issues / Element / Component**, and a collapse button that folds the panel to a rail (open button plus the three tabs) so the ad gets the full width. Issues shows the scope ("970x546 only · N open"), **Reset marks** and **Pins: On/Off** as labelled buttons, and the package progress ("N of M reviewed in package"). The shortcut legend is fixed at the bottom of the panel and shows **only on the Issues tab**: the shortcuts act on issues, so help appears where it applies (user asked for a UX call, 2026-12-07).
- **Component tab:** when nothing is picked, it **selects the Turbo component on the current size and tab automatically** (dynamic components first; a "Components on this tab" list when there are several), so it does not depend on clicking the ad. **Select element: On/Off** picks another one. It shows type, path, size, sizes and tab it is used on, states, controls and the issues inside it. Dynamic components (`dotterGallery`, `locationMap`, `plugShareMap`, `dynamicCopy`, and an `rmGallery` holding a Dotter template — `productTemplate`, `retailerTemplate` or `retailers`, the preview's own Dotter rule) get a Dynamic data section; **Upload data token (JSON)** moves here from the toolbar for Dotter. Other dynamic types say upload is not available in the preview yet. `tabComponent` is a container and is not selected.
- **Overview counts:** Package at a glance counts each component **once per distinct layer name across sizes** (`summary.components[].unique`), not the sum over sizes (user decision, 2026-12-07). The engine keeps `count` (instances) for other uses; the live Overview still shows `count` until this phase ships.
- **Copy:** start screen, Overview, menu and panel text follow the approved canvas word for word.
- **Overview thumbnails (option A, user pick 2026-12-07; canvas board 2b):** each creative card shows its own output. Main Unit: a still of the reference size (otherwise the first size on screen) on its current tab, labelled with size and tab. Teasers: the poster or generated first frame. CTV/OTT: the dimmed Main Unit still with progress and Cancel while rendering, Render again after a cancel or failure, then the video's first frame with format and length once ready. Option B (one package key visual on every card) was rejected.
  - **Revised (user request, 2026-12-07; trial, may be reverted):** the stills are ready on Overview without opening Main Unit. The browser only draws a frame that is on screen, so the Main Unit card shows a second copy of the same preview document, scaled into the card: Desktop Expandable 970x546 (else the reference size), first tab and slide, playback off. Its still replaces the frame, which is then removed. The Teaser card draws the 970×250 Desktop expandable teaser (else the first teaser size) with the Teasers page's own card, held on its first frame; teaser assets now load when the package opens. Where a still does not fill the card, the same still is drawn behind it with the teaser bokeh blur (24px, scale 1.14). The capture-on-first-Main-Unit-visit hook is removed.
- **Style:** one token set (light and dark), 8 px button radius, 40 px buttons, Avenir Next, primary #087e63 (dark #3ccf9f), pills for Must fix / Check / FYI.

**Prototype implementation (no renderer change):** `prototype.html` → `features/ux-prototype/`. It composes the same session hook as the app (`features/studio-session/use-studio-session.ts`, extracted from `app/page.tsx` with no behaviour change) and injects `preview-controls-bridge.ts`, which hides `#controlPanel` and `#layoutAuditPrompt` and drives the preview by operating those hidden controls. `#structureQA` (Review text, PRD §9) stays visible.

**Known limits found while building:** the preview's Dotter target list is internal, so the host repeats its detection rule (above) to decide when to offer upload; the two must stay in step. The Findings and Assets pages keep the current app styling. The browser does not draw the preview frame while it is hidden behind another section, so the Main Unit still is taken the first time Main Unit is on screen (the card says so until then), and the Teaser card shows text until the teaser frame exists. Media that draws nothing (an unloaded or zero-size video, an image with no source) is left out of the still, because html-to-image fails the whole capture on it.

**Validation:** `tests/structure/ux-prototype.test.mjs` (11 tests). Browser-checked at 1440×900 with the three samples above: start screen, Overview, Single/Compare and size chips, keyboard state picker, issue review with J and I, Component tab with location map and Dotter upload (gallery filled with retailer data), layout audit from the menu, Findings page and Back, Teasers, light and dark theme. Rechecked 2026-12-07 after canvas-alignment fixes: Component auto-select on Vivarin tab2 (`dotterGallery1`, upload offered) and tab3 (`locationMap`, not available), Cosentyx tab3 (`rmGallery`, no data section), panel collapse and reopen, Pins, Reset marks, unique component counts on all three.

## D164 — [Parity] Five production files are the fixed reference for preview parity (2026-12-07)

**Decision (user request):** the preview must render ad units visually and structurally like production. Every parity decision is checked against these five files, recorded in [25-Production-Parity-Reference.md](25-Production-Parity-Reference.md) with version, size and SHA-256:
1. The TRYNGOLZA 970x250 ad response: `https://ads.tribalfusion.com/j.ad?flashVer=0&ver=1.28&th=10947288758&tagKey=4034360765&site=adapp&adSpace=ads&center=1&noAd=1&clickTrackURL=https%3A%2F%2F&playTrackURL=https%3A%2F%2F&adApp=1&mediaType=8&mediaDataID=14185590&clientID=293233&env=display&flushMedia=1&productId=2&tagparams=%7B%22renderingenv%22%3A%22showcase%22%2C%22productControlConfig%22%3A%7B%22isBokehModeEnabled%22%3Atrue%2C%22productName%22%3A%22VdxDesktopInframe%22%7D%7D&ccRevision=aa&ccRevisionVariation=0&vdxFrameworkTemplateVersion=3.15.0&size=970x250&busted=1&url=https%3A%2F%2Fshowcase.vdx.tv%2FTRYNGOLZA%2F%23FgjxqARTdKZA%2F9&f=1&p=568762&tKey=a2mneMpd6sUtY90rQbYUBkVWeGSuYVZcF&a=1&adContainerId=richmedia_2&rnd=572564`
2. `vdx-container-turbo.js` 3.13.12-0
3. `vdx-components-turbo.js` 3.13.13-2
4. `creative.css` 3.15.39-1
5. `creative.js` 3.15.39-1

Per-creative component settings in the ad response (for example TRYNGOLZA's 5000 ms timer) are evidence of what production can do. They are not in the export ZIP, so the preview uses the component defaults from file 3.

**Audit:** doc 25 §3 lists the differences found in 7.23.0 (PAR-01 to PAR-17). Each fix is recorded as its own decision.

## D165 — [Preview] Main Unit keeps the open package after a window switch (2026-12-07)

**Evidence (confirmed):** after switching to another window and back, Main Unit showed an empty preview. The package delivery (`createPreviewPackageDelivery`), which remembers the open package and sends it to every new preview document, was held in `useMemo`. React may recompute a memo (hot updates do), so a new delivery with no package replaced it, and the next preview reload received nothing.

**Decision (user-approved, 2026-12-07):** the session keeps one delivery for its whole life, created once with `useState(() => createPreviewPackageDelivery(...))` in `features/studio-session/use-studio-session.ts`, shared by the live app and the UX prototype. `tests/structure/preview-package-delivery.test.mjs` rejects a `useMemo` delivery. Package handling, the preview engine and rendering are unchanged.

**Versioning:** patch build 7.23.1 (user choice). The preview HTML carries 7.23.0 forward with only `PREVIEW_BUILD` updated. The slide-change flicker fix moves to the next patch (7.23.2).

**Validation:** full suite 409 of 412 pass. The 3 failures predate this build: `render-tree` and `render-tree-fix` (7.22.0 and 7.23.0 also do not embed the current `scripts/structure/render-tree.js`), and `punctuation-grammar` (the `harper.js` wasm file is not found because the project path contains spaces). Type check and production build pass.

## D166 — [Galleries] A slide change moves only that gallery, with production timing (7.23.2, 2026-12-07)

**Evidence (confirmed, doc 25 PAR-01 to PAR-06):** each slide change, including every autoplay step, called `renderStage`, which emptied `#stageWrap` and rebuilt every card and the mobile tab stack (about 743 nodes at 428x622). Videos reloaded, images redrew late, scroll was restored twice and outlines and pins redrew: the reported flicker. Production `vdx-components-turbo.js` 3.13.13-2 builds every slide once and moves the items with a JavaScript tween. Its collection defaults are `chain`, 1000 ms, quadratic `easeOut`, with the duration scaled by distance. The gallery timer pauses while the collection is locked in a move and restarts from 0 when the move ends. The tween ignores reduced motion (`creative.css`'s reduced-motion rule uses the invalid `NaNs`). `gap` applies only to `carousel`.

**Decision (user-approved, 2026-12-07):**
- Arrows, dots, the slide buttons and autoplay all go through one function, `changeGallerySlide`. For a plain gallery it repaints only that gallery's own subtree in the live stage (`paintArtboard(..., { galleryScope })`; `createStructuralMount` reuses the gallery's existing wrappers). Cards, the tab stack, other content, the scroll position and other sizes are untouched. Applies to Single, Compare and the tab stack.
- Slides persist. The real outgoing slide moves out; each slide shown before is kept detached and reattached when it returns, so its artwork and text are not rebuilt. A slide that contains a video is repainted, but its video element is reused from the media cache. The cache is cleared on every full render (tab, size, view or Fit/1× change).
- Motion matches production: 1000 ms, `cubic-bezier(0.3333, 0.6667, 0.6667, 1)` (the exact form of `-c·t·(t−2)`), translating each item by 100%. It runs with reduced motion on too. New artwork waits up to 250 ms to decode before the move starts. A new slide change finishes the move in progress first.
- The progress clock has an `isHeld` option (`lib/preview-progress.js`). During a move the clock keeps its play/pause state but does not advance or complete, then counts from 0.
- Category and hotspot galleries keep the full render; their clone animation uses the same production timing. A size whose gallery lacks the target slide, or whose current slide is not on its stage, repaints only its own stage (`repaintGalleryStage`); the other sizes still move in place.
- QA Studio bridges that wrap `CSM_PREVIEW.paintArtboard` must forward every argument. The map bridge (`features/preview-bridge/map-preview-bridge.ts`) dropped the fifth one, so in the app every change fell back to a full render with no motion while the standalone build moved correctly (user report, 2026-12-07; confirmed in the app document).
- The 3000 ms timer default (D090) is unchanged; TRYNGOLZA's 5000 ms is creative-specific. D138's Compare ownership is unchanged.

**Supersedes:** D075's 500 ms `ease-out` and its "respect reduced-motion preferences" rule (user decision: match production).

**Versioning:** patch build 7.23.2 (user-approved) from 7.23.1.

**Validation:** `tests/structure/gallery-in-place.test.mjs` (5 tests: in-place repaint and real-slide move, slide reuse, an interrupted move, category and hotspot fallback, renderer contract), a held-clock test in `preview-progress.test.mjs`, and updated `gallery-interaction`, `current-preview`, `preview-playback`, `mobile-expandable-logo-flow` and `dotter-preview` expectations. Full suite 415 of 418 pass; the 3 failures are the pre-existing ones recorded in D165. Type check passes. Browser-checked on the standalone 7.23.2 build with IONIS Tryngolza (Compare with all 8 sizes; Single 970x546 tab2: exact timing, timer held at 0 during the move, slide nodes reused, autoplay advancing in place through three cycles), Cosentyx HCP (Single 970x546 tab2 and tab3; 428x622 tab stack: 9 moves including 7 rapid interrupting clicks, the stack never rebuilt, scroll unchanged) and Cosentyx DTC (Compare with 8 sizes, tab2 and tab3: every size moved in place, every stage kept). No console errors. The browser pane was in the background, so frame rate was throttled. Timing was checked from the animation settings, not measured visually.

**App follow-up (same build, 2026-12-07):** regression tests added for argument forwarding (`tests/teaser/map-preview.test.mjs`) and the per-size repaint (`gallery-in-place.test.mjs`, now 6 tests). Re-checked inside the QA Studio app document in Compare with IONIS Tryngolza (8 sizes, tab2 and tab3), Cosentyx HCP (6 sizes, tab2 and tab3) and Cosentyx DTC (8 sizes, tab2 and tab3): every stage kept on every change, sizes that have the slide animate, sizes that lack it repaint alone, no console errors; a paused mid-move frame shows both slides moving. The reported repro (Compare, autoplay started on 970x546, page scrolled to the last size, wait for an off-screen autoplay change) was run in the live app at `/` with Cosentyx DTC: the scroll position held, the visible sizes changed slide, and the preview frame did not reload. Before this fix that path ran `renderStage`, which rebuilt every card and restored scroll twice. Full suite 418 of 421; the same 3 pre-existing failures. Type check passes.

## D167 — [UI] Studio type is Inter only; Overview cards stack below 800px (2026-12-07)

**Evidence:** the Studio stacks named "Avenir Next", then "Segoe UI", then Arial, without shipping any of them, so reviewers on macOS, Windows and other systems saw different type and line breaks. Avenir Next is a commercial typeface that macOS includes; it cannot be bundled without a licence. In a half-width window the Overview creative cards squeezed their copy beside the picture.

**Decision (user-approved mocks, 2026-12-07):**
- Inter for the whole Studio app and the UX prototype shell, bundled through `@fontsource-variable/inter` (SIL OFL 1.1, licence file shipped in the package). Monospace is not used; changing digits use tabular figures. Space Grotesk was compared for headings and not chosen. Creative fonts are unaffected: each ad keeps its package's fonts, drawn as production draws them.
- Overview: the package name, summary line and counts use the larger type of the approved mock (headings 18px, counts 30px, body 14–16px). Replace ZIP sits beside Review in Main Unit. Creative cards show the picture on the left and copy on the right when the window is wider than 800px, and copy under the picture otherwise. All Overview cards sit in one grid in reading order (Main Unit, Teasers, CTV/OTT, Review summary, Package at a glance, First-view assets): two equal columns above 800px, one column otherwise (second approved mock, 2026-12-07). The app's `--font-mono` now resolves to Inter too, and the issue pins drawn on the ad use Inter. Package at a glance lists labelled rows: CTAs, Videos (name and size), Tabs, Components, Fonts and Colors (swatches).

## D168 — [Map preview] Location maps match production's map component (7.24.0, 2026-12-08)

**Evidence (confirmed):**
- User report (2026-12-08, dotter-Vivarin, Compare tab3): the 728x90 popup ran over the tabs, the 300x250 popup ran into the tab bar, and mobile-instream drew a smaller pin than the other sizes.
- Production `vdx-components-turbo.js` 3.13.13-2 (doc 25, R3), `map` class: each map is an `iframe.vdx-size-full.map-iframe` inside the component element, at the element's 1x size, with its page written from the `Lu` template (Mapbox.js 3.3.1 inside the frame). Popups and pins are therefore clipped to the map box.
- The preview put Leaflet straight in the preview page with `overflow: visible`, so popups and tiles ran outside the map box. It also sized the map box at the preview scale while multiplying only the pin by that scale.
- Production centres on the first store plus `latOffset` (`_centerMap`). At 728x90 it switches the bubble theme to plain, hides the tip, offsets the popup beside the pin (`-w/2 − pin/1.5, h`) and reverses `latOffset`; at 160x600 it switches to the plain theme. The bubble theme adds `width / 2 + 9` to the popup anchor, and `minWidth` equals the width. Pins drop in 150 ms apart, the tip hides while a pin is hovered, and autoplay walks the pins (pop, then show at 500 ms, hide at 4000 ms, cut at 4050 ms). Hovering a popup pauses autoplay; leaving it resumes after `hover`. Pressing the map pauses autoplay; releasing it resumes after `resume`.
- Vivarin map ad response (`j.ad` mediaDataID 14203060, fetched for 970x250, 728x90, 300x250, 300x600 and 160x600; doc 25, R6). These values are the same in every size: theme `bubble`, zoom 12, `latOffset` 0.0022, `openPopup` true, autoplay enabled (start 2000, resume 5000, hover 4000, pause on hover), pin anchor `[10.5, 31]`, popup anchor `[0, -35]`, `minWidth` 100, close button, tip and hideable tip. Values that differ by size come from PSD layers in dotter-Vivarin: popup width and height from `popup`, pin size from `pin`, the logo `<img>` size from `logo`, the CTA `<img>` size from `button`, and the `default`/`noData`/`loading` image fit from those layers. Because autoplay starts after 2000 ms and shows the popup itself, production's `_makeConfig` turns `openPopup` off.
- The app sandboxes the preview frame without `allow-same-origin`. In that frame Chrome gives a child `about:blank` frame its own origin, so production's `document.write` cannot be used (`contentDocument` is `null`; checked in the browser).

**Decision (user-approved build level and evidence, 2026-12-08):**
- Each `locationMap` mounts a host in its `frame` (or `default`) layer's place, holding `iframe.vdx-size-full.map-iframe`. The frame is laid out at the creative's 1x size and scaled with the stage (`transform: scale(entry.scale)`), so map, pins and popups keep production's proportions at every preview scale, mobile-instream included.
- The frame's page is production's `Lu` template, unchanged (`features/preview-bridge/map-frame-template.ts`, SHA-256 pinned in tests). It is given as `srcdoc`, with a bootstrap script added to its head that defines production's `$ready` and `$cta` hooks and runs the map (`map-frame-boot-source.ts`). This is the one structural difference from production. It is needed because of the sandbox.
- The controller and autoplay follow production's code step by step (`map-controller-source.ts`, `map-autoplay-source.ts`). The per-size rules and the popup HTML follow `_makeConfig`, `_cookFeatureCfg` and `Yu` (`map-profile-source.ts`). This includes production's unclosed CTA `<img>` tag, kept as production writes it.
- The Turbo template values are in `config/map-turbo-template.ts`. The per-size values are read from PSD layers in `lib/map-preview.ts`. A store with no `label` shows no label line; the preview no longer writes "Store".
- The popup CTA shows when the `button` artwork exists. Clicking it opens the store's https `cta`, or the QA destination otherwise (D077). The export does not carry production's `popupClickUrl` (inferred: the pipeline sets it together with the CTA artwork).
- A gallery-scoped repaint (D166) leaves mounted maps in place. Any other paint rebuilds them.
- Capture: html-to-image cannot read the map frame, so `window.TQA_MAP_CAPTURE.freeze(stage)` asks each visible map frame to draw itself (`tqa-map:snapshot`), passing the preview's own html-to-image source, and lays the image over the frame until `restore()`. The feedback screenshot, the mobile-instream teaser frame and the prototype thumbnail use it. During a snapshot the frame sets aside attributes whose names are not valid XML (the unclosed CTA tag creates one named `<`), then restores them.
- Not modelled: production's sound effects (`sfx.drop`), `data.flag` / `data.input` dynamic data (the preview shows the packaged feed as it is, so `$POI.address$` stays literal), and fit-to-bounds (`center: false`). Production tracking callbacks are not fired (D077).

**Supersedes:** in part D074 (map in the preview page, popup open on load) and the anchor rule in D118. Revises D106's style-layer options. See the notes on each.

**Versioning:** minor build 7.24.0 (user choice) from 7.23.2. The preview HTML carries 7.23.2 forward with only `PREVIEW_BUILD` updated. The map runs in the QA Studio bridge.

**Validation:**
- `tests/teaser/map-frame.test.mjs` (8 tests: template hash, embedding without `</script`, popup HTML, per-size rules, autoplay timing for several stores, a single store, hover pause and resume, gallery-scoped repaint) and updated `map-preview`, `capture` and `dotter-preview` tests. Full suite: 427 tests, 424 pass. The 3 failures are the pre-existing ones recorded in D165. Type check, lint on the changed files, and the production build pass.
- In the app (Compare), 2026-12-08: dotter-Vivarin tab3 (8 sizes, one store) shows the bubble popup inside the map box, the plain side popup without a tip at 728x90, the plain popup at 160x600, and a proportional map at mobile-instream. vivarian_map tab3 (5 sizes, three stores) has no popup at load, the first popup at about 2.5 s, then each store about 4 s apart. academySports-retail tab2 (8 sizes) renders in every size.
- The feedback capture of tab3 includes the map. It was checked with an image placeholder because of the pre-existing failure below.

**Known issue, pre-existing (not changed here):** on a map tab the feedback screenshot fails in 7.23.2 and 7.24.0 alike. The preview draws the map's `data/data.json` marker layer as a missing-asset `<img>` with an empty `src`, and html-to-image rejects it.


## D169 — [Assets] Package validation matches VDX Studio Turbo's psd-validate (7.24.2, 2026-12-09)

**Evidence (confirmed, captured read-only from Studio Turbo in the built-in browser, project `test`, one template):**
- `POST /api/projects/{id}/psd-validate` returns `{buildPass, buildError, adSizes, fonts, ctvottVideos, disclaimerAssets, errors, warnings, customFiles}`. Each `adSizes["<size> - <product>"]` has `firstViewSize`, `firstViewImages`, `videos` (video, poster, primary) and `peelLogo`, which is the `teaserLogo-*.png` file.
- `firstViewSize` = first-tab images + primary video + poster + teaser logo, in every entry of every upload. When the ZIP has no poster, Studio generates one (4,304 bytes for IONIS, 10,507 for Ipsen).
- Image sets: Expandable and Instream/Inread rows use the main-unit artboard (`970x546`, `428x622`, `mobile-instream`); Inframe rows use each banner artboard's own art. Studio lists all five Desktop Expandable sizes even when a banner artboard is absent (Rhapsido). QA Studio's per-artboard selection matched Studio exactly for IONIS and Ipsen, apart from the open item below.
- Blocking: IONIS (largest set without video 257,102 bytes) and Ipsen (524,995 bytes; `firstViewSize` 21,965,235) passed with `errors: []`. Rhapsido returned "First view assets size 2719KB exceeds 1MB limit!" (2,784,708 bytes = images + poster + teaser logo, ÷1,024, truncated); an unnamed package returned "1111KB" (1,138,433 bytes); a variant with 7 font files totalling 1,053,104 bytes returned "Font size (1.00MB) exceeds or equals the 1MB first view limit." `buildPass` stayed `true` in all three; the user confirmed Studio blocked each upload. validation-test-package1 returned `buildPass: false`, "Package files are missing: …" (6 files), with no sizes. Those 6 are exactly the `export.json` `zipFiles` entries absent from its ZIP; the same comparison is empty for IONIS, Ipsen, Natera and SPIRIVA.
- Studio emits one first-view error per upload. In both observed cases its number was the largest set other than Mobile Expandable, which was larger (inferred: Studio checks desktop products or skips Mobile Expandable; the data cannot tell these apart).

**Decision (user-confirmed rule set and build level, 2026-12-09):**
1. First-view cards are image sets: each artboard keeps its own first-tab selection and lists the Studio products it serves. The reuse of the `970x546` set for banner artboards (D136) is removed.
2. Checked total = first-tab images + packaged primary poster + teaser logo; error when it exceeds 1,048,576 bytes, shown as Studio KB (÷1,024, truncated). Every set over the limit is reported. Studio's `firstViewSize` (checked total + primary video) is shown as information. Replaces the 500,000-byte warning (D135–D137).
3. New error when all packaged font files together are ≥ 1,048,576 bytes.
4. New error when `zipFiles` entries are missing from the ZIP; folder entries skipped; exports without `zipFiles` not checked; such files are not reported again as declared-missing.
5. A teaser logo over 10 KiB is a warning when any image set is over 1 MB, and is not reported otherwise (user's revision of D137).
6. Held: Studio counted a raster named `background` directly inside hidden `tab2` for IONIS Desktop/Mobile Inframe 300x600 and 160x600 (139,603 and 77,522 bytes). Not modelled (one package, Inframe only; doc 12 §6).

**Supersedes:** D136's total definition and `970x546` reuse; D137's severity rule; the 500 KB figure in doc 20 and the rulebook. Video size/duration rules, poster format/size and the 500 MiB / 600 MiB package limits are unchanged; Studio raised nothing for a 21.4 MB, 260-second primary video.

**Not adopted:** Studio's `warnings` (outdated plugin version; per-artboard "required: tab2.categoryGallery / unnecessary: tab2.rmGallery"). Studio reported plugin "1.0.10" for Ipsen, whose export says 1.0.9, and the component list depends on the Studio template, which the package does not carry.

**Versioning:** patch build 7.24.2 (user choice) from 7.24.1; the preview HTML differs only in `PREVIEW_BUILD`. All changes are in the QA analysis layer (`lib/qa-engine/first-view.ts`, `lib/qa-engine/package-manifest.ts`, `asset-analysis.ts`) and the Assets/Overview UI; no renderer or text-rendering change.

**Validation:** see doc 20, 7.24.2 section, and the task report: focused suites 59/59; full suite 427 tests, 423 pass, 4 pre-existing failures (render-tree embedding ×2, Harper WASM path, dynamic-data Component tab test from the paused upload work); typecheck, lint on changed files, `git diff --check` and production build pass. Sample packages: IONIS, Ipsen, validation-test-package1, Natera, Cosentyx_HCP, dotter-Vivarin.

## D170 — [Assets] Production psd.service rules and the heavy-assets panel (7.24.3, 2026-12-09)

**Evidence (confirmed):** production `PsdService` source supplied by the user (`production-file/core-latest/psd.service.txt`), compared with the seven Studio responses behind D169.
- It confirms D169's manifest, first-view (images + primary video + poster + teaser logo; limit applied to the total minus the video) and font rules.
- The first-view error is the **first** offending ad size (`.find`), not the largest. D169's "largest except Mobile Expandable" was an inference from the captured key order and is corrected.
- Primary and CTV/OTT video duration must be 15–270.5 s (error; custom packages exempt). There is no video size rule.
- A main-unit ISI without disclaimer.html is an error.
- Disclaimer assets are added to an ISI first view when their uploaded URL appears in the disclaimer. Captured responses: none were added for IONIS (`disclaimerLogo.svg`, 4,070 bytes) or Rhapsido (7 fonts, 218,888 bytes).
- Template version mismatch is an error. The component-map check is an error, or a warning for the `tester` role. Sprout templates skip the size checks.

**Decision (user-confirmed, 2026-12-09):**
1. Video duration: adopt 15–270.5 s for the primary and CTV/OTT video as an error; remove QA Studio's 2.5 MiB, 30 s and other-video checks. Keep the unreadable-duration warning. Read `customfiles/customconfig.json` to exempt custom packages.
2. Keep reporting every image set over 1 MB (not Studio's first only).
3. Add the missing-disclaimer error (`assets.isi-disclaimer-missing`, production wording). Do not count disclaimer assets, following Studio's observed results; revisit if a response shows a non-empty `disclaimerAssets`.
4. Findings: all over-limit sets form one issue (`issueKey` `first-view-limit`) that opens in place with the heavy-assets panel. The panel shows thumbnails read locally from the ZIP. Every file starts selected, and "Download" and "Optimise" act on the selection (an "All" toggle; unticked files are skipped). "Optimise" stays visible but disabled, with a clock icon and a "Planned for the next release" tooltip; in-app optimisation is phase 2, to be tested before rollout, and must update the canvas live.

**Supersedes:** D169's "one error = largest set" inference; the video size and duration rules of 7.15.5 and 7.16.18 (doc 20); FV-006/FV-007 in the rulebook.

**Not modelled:** template version and component-map checks (they need the Studio template); Sprout and auto-optimise modes; Studio's container tab numbering (VdxDocument not provided).

**Versioning:** patch build 7.24.3 (user choice) from 7.24.2. The preview HTML differs only in `PREVIEW_BUILD`. The code is in `lib/qa-engine` (`video-rules.ts`, `isi-disclaimer.ts`, `first-view.ts`), package loading (custom flag), and `features/heavy-assets`, wired into `IssueDetail` and `FindingsSection`.

**Validation:** full suite 431 tests, 427 pass; the 4 failures are the pre-existing ones (render-tree embedding ×2, Harper WASM path, dynamic-data Component tab). Typecheck, lint on changed files, `git diff --check` and production build pass. Samples: IONIS, Ipsen, validation-test-package1 and SPIRIVA have unchanged first-view totals and the expected missing-files error. In the app (2026-12-09), the user's over-limit package shows one issue across 5 image sets, Mobile Expandable at 2,728 KB, which is Studio's 2,734 KB less the 6 KB poster Studio generates. Thumbnails render on the Findings page and in the Main Unit panel. The single-file and whole-set downloads produce the right file and ZIP (checked with the save intercepted).
