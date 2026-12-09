# 02 — Technical Specification — Turbo Export Preview

> **Current release: 7.17.1** — `preview/turbo-preview-7.17.1.html`. Child-derived group positioning retains the single mobile video-flow delta; CTV/OTT file discovery excludes macOS metadata and render operations have bounded deadlines (D139–D140).

> **Current CTV/OTT exception (7.11.16):** This reconstructed core spec primarily describes the banner/main-unit preview line and its historical baseline. The separate local FFmpeg CTV/OTT renderer, including package media rules, animation, glass, QR grouping, service API and output profile, is specified in [CTV/OTT Consolidated Spec](CTV-OTT-Consolidated-Spec.md). Excluding CTV/OTT artboards from the in-page banner renderer does not mean they are unavailable in QA Studio.

**Doc version:** 1.9.25
**Reflects build:** `preview/turbo-preview-7.17.1.html` @ **v7.17.1** (current); historical baselines are described below.
**Last updated:** 2026-12-01
**Status:** ⚠️ Reconstructed baseline — see `04-Decisions-Log.md` § D000.

**Historical screenshot release:** `preview/archive/turbo-preview-7.9.11.html`. The main sections below preserve the 7.7.0 baseline; the screenshot addenda and `08-Screenshot-Capture-Tool.md` describe that historical capture line.

---

## 1. What this tool is

An offline, in-browser QC preview renderer for **VDX Turbo export packages**: a PSD-derived `export.json` layer manifest plus rasterized layer PNGs (and optionally video/font/disclaimer assets). It reconstructs, at true 1:1 pixel scale, what a Photoshop-authored multi-size, multi-tab, multi-slide ad will look like in production — **without** running Photoshop, without a build step, and without a server.

The current workspace contains the QA Studio web app, its embedded self-contained preview artifact, and a companion local CTV/OTT service. Earlier standalone-source descriptions in this document are historical and are not active workspace entry points.

## 2. Distribution lines

### 2.1 QA Studio web app — `index.html` + `main.tsx`

- The Vite app shell starts from the root `index.html` and `main.tsx`.
- The host owns package review, QA sections, and the iframe integration; the current renderer is read through `preview/current-preview.ts`.
- ZIP analysis and CTV/OTT rendering use the app's browser modules and companion local service, as described in the README and CTV/OTT specification.

### 2.2 Turbo Preview Artifact — self-contained single-file HTML — **v7.17.1 current source**

- Built to run as a Claude artifact / any static host: everything (engine, UI, styling) is inlined in one `.html` file plus a CDN `<script>` for JSZip.
- Ingests a **`.zip`** of the whole export package (via drag-drop or file picker), unzips in-browser with JSZip, and resolves every asset filename to an in-memory `Blob` URL through `CSM_PREVIEW.setAssetResolver()` — nothing is uploaded anywhere.
- Dark/light theme toggle, sticky size/tab/slide control panel, Compare mode (all available sizes), Compare-card registration marks, always-on text-risk disclosure (§4.5), and a focused mobile-instream Fit/1× control (§4.7).
- `preview/turbo-preview-7.17.1.html` is the **current source** and declares `PREVIEW_BUILD = "7.17.1"`. It carries 7.17.0 forward with the mobile group-positioning correction and CTV/OTT macOS-sidecar exclusion (D139); Compare playback and Single-view behavior remain unchanged.
- QA Studio imports only `preview/current-preview.ts`. That pointer statically imports the confirmed current HTML and owns its version/path metadata. Superseded builds remain directly under `preview/` or in `preview/archive/`, as recorded in `18-Preview-Build-Inventory.md`; neither location is imported by the app.
- v7.7.0 combines PATCH-level regression corrections (D041/D042) with the backward-compatible mobile-instream scale capability (D043), so the release uses a MINOR increment per `05-Docs-Maintenance.md` §2.

## 3. Data model

### QA Studio overview summary (7.16.18)

The host derives overview data from the analyzed `export.json` and ZIP inventory: CTA instances, tab labels, recognized component group counts, font-family metadata, frequently repeated RGB colors, and video file sizes. Video sizes use each ZIP entry's uncompressed byte count; displayed sizes use base-1000 decimal units to align with file managers. The video warning uses plain-language copy, while its details retain exact measured and maximum byte counts. The existing threshold remains 2.5 × 1024² bytes (2,621,440 bytes). **CTAs** counts recognized CTA/button groups across tabs and slides in the Desktop Expandable (`970x546`) reference size. Repeated groups in other ad sizes are excluded, so the number represents designer-facing CTA touchpoints rather than a package-wide total. If the reference size is absent, the card explicitly reports that CTAs cannot be calculated. The Overview presents creative destinations first, followed by a grouped review summary for Errors, Warnings, CTAs, and Package Size. Package size uses the uploaded ZIP byte length when available, displays file count below it, and opens Assets. Teaser preview and CTV/OTT view are separate quick actions. Video warning badges appear only when the corresponding asset has validation findings and open Findings with the matching asset path pre-filtered. The dedicated `video_ctvott.mp4` is excluded from the individual video-size rule but retains duration validation; package loading reads duration metadata from each packaged video, and the 30-second warning threshold allows 0.05 seconds for timestamp/frame rounding. These are descriptive summaries; the video badge does not change analyzer findings.

### QA Studio first-view summary (7.16.21)

The Assets view groups first-view candidates by supported artboard/ad size. The total is selected first-view images plus applicable teaser-logo files; primary and secondary video, posters, fonts, CSS/JS candidates, and peel logos are excluded. Font and CSS/JS candidate sizes are reported separately. For Desktop Expandable sizes, a resolved `970x546` first-tab image set is reused across the known desktop-size artboards; other formats retain their own selection, and missing reference images preserve per-artboard fallback behavior. Duplicate package paths are counted once. The limit is strictly below 500,000 bytes (500 KB), displayed in decimal KB with one decimal place and exact bytes. A poster is matched to the primary video declared by `v1` (or `video1.mp4` when no marker exists), preferring a same-directory JPG/JPEG; missing or ambiguous package posters are not assigned invented bytes. See `doc/first-view-rulebook.md` for evidence and assumptions.

The total is a static estimate from ZIP entries and exported layer structure, not a measured network waterfall. Because archive analysis cannot prove which layers/assets are actually preloaded, totals that reach the threshold remain warnings pending production loading review; an under-limit result is also not a compliance pass. An individual teaser-logo size violation is an error unless at least one applicable per-size first-view total exists and every total, including the logo, is below 500,000 bytes; only then is it a warning. Peel logos are excluded and do not receive the teaser-logo size finding. CSS/JS candidates are reported separately and may contain framework bytes, but they are excluded from the displayed total.

`CSM_PREVIEW.parseExport(data)` turns raw `export.json` into:

```
{
  artboards: [
    {
      model: {
        name, width, height, originTop, originLeft, rootLayerId,
        tabs: { tab1: { layerId, gallery: { layerId, componentName, componentFamily, slides: {slide1:{layerId}, ...}, slideOrder:[...] } | null }, ... },
        tabOrder: [...],
        tabButtonsPlaceholder: { top, left, width, height, itemIndex } | null,
        navigationBottomBorder: { top, left, width, height, itemIndex } | null,
        isiPlaceholder: { top, left, width, height, itemIndex } | null,   // Artifact line only
        tabButtons: { placement, style } | undefined                      // derived per-tab nav styling
      },
      byId, childrenOf, assetMap, fontLookup, masterNav, videoPlaylist
    }, ...
  ],
  fonts, assetMap, fontLookup, masterNav, videoPlaylist
}
```

Key derived structures:
- **`byId` / `childrenOf`** — flat layer lookup and parent→children adjacency built once from `data.rawLayers`.
- **`masterNav`** — the master artboard's `tabButtons/frame` folder, reconstructed once and reused across all per-size artboards (see §4.3).
- **`videoPlaylist`** — master's `videoPlaylist` folder, mapping `videoId → {fileName, posterSecondOffset}`.
- **`assetMap`** — `data.customAssets` mapped by `layerID → fileName`, for layers whose rasterized filename doesn't follow the default `{name}-{layerID}.png` convention.

### QA Studio cross-size consistency (7.19.0)

`lib/qa-engine/consistency-analysis.ts` compares each tab across the interactive artboards (`\d+x\d+`, `mobile-instream`; CTV/OTT is out of scope). `consistency-units.ts` turns each non-excluded text layer into a unit: visible text, comparison key (`copy-compare.ts`: NFKC, lowercase, legal marks and punctuation removed), dominant style range (font PostScript name, colour, caps, raised ® ™), slide number and whether it sits in a `button` group. Units are clustered by key; clusters on at least half the compared sizes are references. A smaller cluster on the reference's missing sizes with ≥0.8 character similarity is a variant (`consistency.copy-variant`, error when the digit sequences differ). Sizes sharing under 35% of their copy are reported once as `consistency.separate-design` and left out of that tab's comparison. Slide order is checked by pairwise inversion against the size with the most slide-placed references.

`image-distortion-analysis.ts` reads `smartObjectMore.transform` against `smartObjectMore.size` for placed layers (`layerKind` 5).

Findings carry `issueKey` (identical across sizes for one problem) and optional `comparison`. `PackageSummary.consistency` is `ConsistencyTab[]` (sizes compared, separate-design sizes, differing rows with per-size cells `match | differs | missing`, count of fully matching elements). `features/findings/issue-model.ts` merges findings into issues (by `issueKey`, else rule + message with size names removed) with a stable FNV-1a id; `review-marks.ts` stores marks under `tqa:review-marks:v1:<source file>:<zip bytes>` and adds `review` to the JSON report (D155). `saveReviewMarks` removes the entry when no marks remain; `useReviewMarks` exposes `clearMarks` for Reset marks (D159).

Review panel (D158): `features/findings/issue-pins.ts` numbers Must fix/Check issues, filters them by the preview view state and groups them into pins keyed `artboard|layerId`; `review-queue.ts` holds J/K stepping and next-open selection; `features/component-inspector/describe-layer.ts` describes a layer from `exportData.rawLayers`. `features/preview-bridge/issue-pin-bridge.ts` is injected after the map bridge and handles token-checked messages from the host: `tqa:set-pins` (pins, visibility, selected keys, inspect mode, inspected layer), `tqa:show-state` (Compare, tab, slide; drives the preview's own controls) and `tqa:request-view-state`. It posts `tqa:view-state` (mode, sizes, tab, slide), `tqa:pin-visibility` (keys actually drawn), `tqa:pin-select`, `tqa:inspect-layer` and `tqa:review-key`. Pins are fixed-position buttons in `#tqaPinLayer`, placed on elements found by `data-structure-layer-id` inside the matching `.cp-artboard-card`, drawn only when painted and hit-tested inside `#stageWrap`. `features/review-panel/` (`use-review-bridge.ts`, `use-review-panel.ts`, panes, CSS) composes it in Main Unit.

## 4. Rendering pipeline

> **Production parity reference (D164):** rendering must match the five production files listed in [25-Production-Parity-Reference.md](25-Production-Parity-Reference.md) (`vdx-container-turbo.js`, `vdx-components-turbo.js`, `creative.css`, `creative.js` and the TRYNGOLZA ad response). Check any change to this pipeline against them; doc 25 §3 lists the known differences.

1. **`parseExport(data)`** — one-time structural parse (§3).
2. **`collectRenderablesWithSelection(model, ..., activeTab, activeSlide, ...)`** — re-walks the layer tree on *every* tab/slide selection change, overriding ancestor visibility for the selected tab/slide rather than trusting `export.json`'s snapshot `visible` flags (which reflect whatever was active at export time, not the user's current UI selection). Produces a flat list of renderable items tagged `isShape` / `isText` / `isVideo` / `isIsi` (7.4.1) / plain-image.
3. Also synthesizes, appended to that list:
   - The nav bar (tab pills + labels + bottom border), remapped from `masterNav` onto this artboard's `tabButtonsPlaceholder` — horizontal or vertical orientation (7.4.1) depending on placeholder aspect ratio (D017).
   - The ISI/disclaimer panel (Artifact line only), from `isiPlaceholder` + the package's own `disclaimer.html` (D016).
4. **`paintArtboard(entry, activeTab, activeSlide)`** — clears previous `.cp-layer` DOM nodes from the stage and creates new absolutely-positioned `div`/`img`/`video` elements from the renderable list, at scale `1` (D028). From 7.23.2 a gallery slide change passes `{ galleryScope }`, which repaints only that gallery's subtree in the live stage, reuses its wrappers and keeps the slide items the caller passes (D166).

### 4.1 Layer classification (in walk order)

| Check | Result |
|---|---|
| `slideProgress` group or its direct `progressBar` / `circularBar` group | Requires `visible === true`; its dot marker is ignored. Hidden/missing visibility disables the subtree (D083). |
| Name starts with `.` | Skipped entirely elsewhere (D023) |
| Name matches never-rasterized patterns | Skipped (D026), except `playIcon`, `muteIcon`, or `unmuteIcon` within a visible `circularBar`, reconstructed from recovered production SVG paths (D034) |
| Name starts with `button-jump` | Painted from its PNG; `[tabComponent-N]` in the name makes it a button that selects `tabN` (D160) |
| Is a group layer (`layerSection === layerSectionStart`) | Recursed into, not rendered itself |
| Name matches `video [id, ...]` and resolves via `videoPlaylist` | Rendered as `<video>` (D027) |
| `layerKind === 4` (shape) | Rendered as a filled/bordered/shadowed `<div>` using exported per-corner radii through `getShapeBorderRadius()` (D066), or skipped if no fill data; a fill-less `circularBar/indicator` uses its exported path bounds and stroke width, colour, opacity and alignment (D084; legacy fallback D033) |
| Has a `textKey` descriptor | Rendered as live HTML text, never an image (per PSD guidelines §7.4 — confirmed no PNG ever exists for text layers) |
| Otherwise | Rendered as `<img>` against `{name}-{layerID}.png` or a custom asset name, with one `-2x.png` retry on 404 (D024) |

### 4.2 Text rendering specifics

- Content newlines normalized from Photoshop's `\r`/`\r\n` to `\n` (D008); trailing paragraph return stripped.
- An explicit empty paragraph created by adjacent normalized separators receives a `<br>` line box. This preserves one authored line-height without adding visible glyph content or changing production glyph measurements (D036).
- Per-character-range style runs (`textStyleRange`) preserved individually — this is what carries superscript/subscript, underline/strikethrough, and mid-string bold/size changes. Adjacent runs with identical computed style are merged.
- Superscript/subscript approximated at ~58% font size (Photoshop doesn't expose this as a literal size reduction in the descriptor).
- Per-run baseline shift applied as a *delta* from the layer's own base shift, since layer bounds already account for the first run's shift.
- Transformed text leading is corrected onto the same implied-size basis as font size: `sizeCorrection = impliedFontSize / raw size`, then raw character- or paragraph-style leading is multiplied by that ratio (D040). In TR-001, `26.9647 × (30 / 26.0949) ≈ 31`, matching the exported `impliedLeading`.
- Corrected build 7.9.8 restores D002/D031's tight `bounds` host for all live text, with `boundingBox` used only if `bounds` is absent. The initial 7.9.8 paragraph-frame substitution was withdrawn after visible cross-package regressions. Agreement between `boundingBox` and transformed `textShape.bounds` does not establish the production host geometry (D065/TR-009).
- v7.5.1 builds production-style `<p>` elements containing lexical `<span>` runs, then runs `syncTextWithProductionPsd()` after the node connects and package fonts settle. It clones the fixed PSD wrapper, measures DOM/canvas glyph bounds, conditionally scores the native width plus up to five bounded width candidates, applies the selected width, and sets each paragraph's `top`/`left` offset. The path applies to single-line, wrapped, explicit-break, and CTA text alike; it deliberately has no preview-only line-count search, height compression, or CTA-frame substitution (D031). **Unchanged in v7.6.0** — see §4.5 for the new reporting layer built on top of this same function.
- Single-line detection (`isSingleLineText`) compares box height against a reference line height — **priority differs between files**, see D006.
- Text color: `rgbChannels()` (7.4.1 only) handles both int (`red`/`grain`/`blue`) and float (`redFloat`/`greenFloat`/`blueFloat`) descriptor shapes (D005). `artifact_5` and `index.html`/`preview.js` read int channels only.

### 4.3 Nav bar reconstruction

The complete production behavior is documented in [`11-Tab-Navigation-Production-Spec.md`](11-Tab-Navigation-Production-Spec.md). The key invariant is that the horizontal wrapper is centered inside each per-size menu frame; it must not be globally right-aligned or assigned a universal campaign width. The two-tab, three-tab, 300×250, 300×600, vertical, and no-tab cases all follow the rules in that specification.

Master's `tabButtons/frame` folder is parsed once (`buildMasterNav`) into per-child geometry *relative to the frame's own origin*, so it can be remapped onto any differently-positioned/sized per-size placeholder. Per size:

- **Horizontal** (default): pill positions computed from a production-accurate flex-style title track (24px gap, 20px shape overhang per side), centered on the placeholder. The wrapper is 22px high with 18px horizontal content-box padding and visible overflow; its natural width is allowed to overhang the frame symmetrically. Active tab's pill/shadow is painted last so it visually overlaps neighbors.
- **Vertical / rotated** (7.4.1 only, triggered when `placeholder.height > placeholder.width`, e.g. 160×600): same geometry, computed pre-rotation via `naturalBox()` then rotated `-90deg` via CSS `transform` (D017).
- Label text is always sourced by tab number (D013); visual style (fill/color/shape) is borrowed from whichever active/normal template exists anywhere in the folder, with `runs` explicitly nulled when the label is overridden so the wrong borrowed glyphs don't leak through (D014, 7.4.1 only — **known gap in artifact_5**).
- Tab label font size scales with the pill's own scale factor in 7.4.1 (`scaleTextStyle`, D018) — **known gap in artifact_5**, where labels can overflow into neighboring tabs at scale < 1.
- When a nav shape's `keyOriginType[]` reports `keyShapeInvalidated: true` and exported path points are absent, `getShapeClipPath()` reconstructs the confirmed production 106×28 pill silhouette. Its curved shoulders retain their source dimensions while the flat center stretches to the rendered label width; other shapes fall back to their ordinary rectangular/rounded rendering (D044).

### 4.4 ISI / disclaimer panel (7.4.1 only)

`parseDisclaimerHtml()` extracts `<style>` rules, a Google Fonts `<link>` if present, title text, and body content from the package's own `disclaimer.html`. Rendered scoped to the artboard's `isi` marker bounds, matched against whichever `.notice.size_XXX` class the package's own CSS actually defines, falling back to `.notice.mainunit`. See D016 for the background-color and margin-reset rationale.

The renderer currently places the ISI title above the content only for `970x546` and `mobile-instream`; other named sizes, including `970x250`, use bottom placement. The set and the `970x250` exclusion are code-confirmed, but a production-reference capture proving this complete per-size policy was not available in this pass, so it remains an evidence gap rather than a new decision (see §8).

### 4.5 Kerning / text-sync QC layer (Artifact line only — D037/D042)

This is a reporting layer built entirely on top of the existing, unchanged §4.2 rendering pipeline — it does not alter what gets painted on any artboard.

- **Package-wide static scan.** `scanPackageKerningRisks(parsedArtboards)` walks every artboard's full layer tree once at load time (independent of the current tab/slide selection — this is the same "comprehensive, selection-independent scan" pattern as `collectRenderables`, not `collectRenderablesWithSelection`), and for every text layer calls `classifyKerningRisk(layer, style)`. A layer is flagged only if its resolved `kerningMode` (per-run, from `getKerningMode()`) is `optical` or `mixed` — Photoshop's Optical-kerning algorithm has no CSS/canvas equivalent, so these layers can render with different letter-spacing than production regardless of anything else the tool does. Severity:
  - `layout-risk` — the text is not single-line (`isSingleLineText` false). A kerning-mode difference here can change the actual line count, which cascades into any layer positioned below it.
  - `cosmetic` — the text is single-line. A kerning-mode difference here is a few px of letter-spacing only; it never re-wraps.
- **Always-on visible-state failure disclosure.** `syncTextWithProductionPsd()` writes `data-text-qa-metrics` and `data-text-qa-failure` after each visible text node is measured, then dispatches `csm:text-measured`. The stage listener rebuilds the current rendered-state result list directly from connected nodes; no `MutationObserver` is used. Only `measurement-failed` receives the dashed red in-canvas marker and baseline panel entry. Candidate non-convergence (`unresolved`), line correction, and edge-crop observations are calibration data reserved for the full audit rather than design-defect markers.
- **Always-on UI surface.** Without any query parameter, a "Review text (N)" control appears whenever the package-wide static scan finds Optical kerning or the current rendered state reports a genuine measurement failure. The panel lists both categories. `[data-kerning-risk="layout-risk"|"cosmetic"]` receives a dotted amber outline; `[data-text-qa-failure="true"]` receives a dashed red outline. These styles are not gated by `body.text-qa-mode` (D042).
- **Opt-in full audit.** `?textQA=1` adds `body.text-qa-mode`, shows the "Full Text QA audit" badge, and enables `runTextQaAudit()`. That routine eagerly builds and measures every valid artboard × tab × slide state in an off-stage scan host. It reports render failures, non-converged candidate searches, line-count corrections, and stage-edge crop observations, and exposes **Copy case** Markdown scaffolding for `06-Text-Render-Issue-Catalog.md`. The query flag gates only this comprehensive developer/QA audit, never baseline disclosure.

### 4.6 Control panel & compare-layout redesign (Artifact line only, v7.6.0 — D038)

Chrome-only change; no effect on §3/§4.1–§4.4. See `03-UI-UX-Guidelines.md` §4–§5 for the full description of the new controls. Summary of what changed structurally:
- Size selection moved from an always-visible chip row to a dropdown popover, single-select (radio) in Preview mode and multi-select (checkbox) in Compare mode.
- The single stateful "Compare: Off/On" toggle (pre-7.6.0) is replaced by two mutually-exclusive segmented buttons, Compare and Preview.
- Compare mode selects all available sizes and changes the artboard layout from a flat wrapping grid to a fixed hero/wide/banner/tall/square "bento" arrangement, with a wide (two-column) variant at viewport ≥1988px (`WIDE_BENTO_MIN_WIDTH` is the single breakpoint source; CSS responds to the class selected by JS).
- Package load now defaults to exactly one size selected (`preferredEntries(1)`), rather than the prior default.

### 4.7 Mobile-instream presentation scale (Artifact line only, v7.7.0 — D043)

`computeScale()` remains `1` for source geometry. In focused Preview mode only, a `mobile-instream` card defaults to `MOBILE_INSTREAM_DISPLAY_SCALE = 0.5`: the 970×546 stage is placed inside a 485×273 `.cp-stage-viewport-mobile-instream` and visually transformed from the top-left. The card label exposes a Fit/1× segmented control. Selecting 1× removes the presentation viewport/transform; entering Compare mode removes the control and renders the artboard at 1:1 with every other size. Text synchronization continues against the full-resolution stage in both presentations.

### 4.8 Mobile-expandable 375×622 responsive rendering (Artifact line only, v7.9.11 — D067/D068)

Focused Preview renders the authored `428x622` mobile-expandable stage through a `375×622` clipped host. Ordinary design leaves remain center-pinned and shift by half the 53px width delta. Circular controls select a left, center or right anchor from their authored position, so a centered indicator stays aligned with a centered contained video while edge controls retain their authored edge gaps. Full-width video contracts proportionally to 375px; contained video keeps its authored size and remains center-pinned.

The ISI frame is a responsive exception: it fills the 375px host at x=0 and its inner content retains vertical scrolling. Full-width video also changes the vertical flow of its owning production tab. After the video is resized, the renderer computes `round(responsiveVideoHeight - authoredVideoHeight)` and applies that delta once to every direct sibling branch of the video. Descendants retain their coordinates relative to the shifted branch, so copy, CTA, disclosure, background and control clusters move together. A group whose top is replaced by child-derived background bounds must apply the same delta to that replacement top before rebasing it to its parent; do not offset the child asset separately. The video branch itself and unrelated structures are not shifted. The renderer must never select individual leaves by comparing their tops with the shortened video boundary.

Preview-mode tab and slide controls are derived only from the selected artboard, preventing controls for unavailable states. Compare mode deliberately aggregates the included artboards. Text synchronization matches the supplied production `vdx-container-turbo.js` 3.13.12-0 candidate basis: paragraph padding-left plus padding-right plus text-indent, with the most-negative text-indent retained.

### 4.9 QA-only outbound CTA click test (Artifact line, v7.13.0 — D077)

After each artboard render, the host marks numbered `buttonN` groups with one direct frame (`.cp-cta`) and the documented `button-clientLogo` role as keyboard-focusable links. A `buttonN` group's direct frame defines its hit area; its optional image/Smart Object background is named `background` per the authoring contract. For `button-clientLogo`, the renderer promotes the existing background-image group to a pointer hit target. A delegated stage handler opens the fixed `https://www.vdx.tv/` destination in a new tab on click or Enter. This is a default interaction target for preview QA, not an inferred campaign URL. It does not change `export.json`, package files, production actions, or tracking configuration. Decorative logos, reconstructed canvas tabs, gallery arrows, map Smart Object buttons, and layout-audit selection retain their existing behavior.

## 5. Historical feature / fix matrix (7.9.11 comparison)

The matrix below records the older comparison between a legacy standalone source, two historical artifacts, and the 7.9.11 renderer. Those legacy source files are not current workspace entry points. Use §§2 and 7 for the current architecture.

| Capability | `index.html`+`preview.js` (v1.0.0) | `artifact_5` (deprecated) | `preview/archive/turbo-preview-7.9.11.html` (v7.9.11, historical source) |
|---|:---:|:---:|:---:|
| Package input | Single `export.json`, same-folder assets | `.zip` via JSZip, blob URLs | `.zip` via bundled JSZip, blob URLs |
| Theming | None | Dark/Light | Dark/Light |
| Compare mode | No | Yes (max 4) | Yes (all available sizes; redesigned layout, D038/D039) |
| Precise vector shape bounds | No | Yes (D004) | Yes |
| Post-font PSD text synchronization | No (different heuristic) | Fixed 6px buffer (D003) | **Yes — recovered production glyph-geometry algorithm (D031), unchanged since 7.5.1** |
| Transformed-text leading correction (`sizeCorrection`) | No | No | **Yes (D040); tight text-host geometry restored per D002/D065** |
| Authored blank PSD paragraphs (`\u0003\u0003`) | No | No | **Yes — explicit blank line box retained without changing glyph metrics (D036)** |
| Static circular gallery progress/control glyphs | No | No | **Yes — PSD visibility plus recovered SVG ring/play/mute geometry (D034)** |
| Float-channel RGB color parsing | No | No | **Yes (D005)** |
| `isSingleLineText` sizePx priority fix | No | No | **Yes (D006)** |
| Master lookup without `master`-named artboard | No | No | **Yes (D012)** |
| Nav label `runs` nulling fix | No | No | **Yes (D014)** |
| Duplicate `slideN`-by-name detection | No | No | **Yes (D015)** |
| ISI / disclaimer.html rendering | No | No | **Yes (D016)** |
| Vertical/rotated sidebar nav | No | No | **Yes (D017)** |
| Tab label scaling with pill width | No | No | **Yes (D018)** |
| CTA "Learn More" button-frame centering | No | No | **Yes (D019)** |
| Per-card overflow scroll (mobile fix) | No | No | **Yes (D020)** |
| `.cp-stage` explicit stacking context | No | No | **Yes (D021)** |
| Sticky offset via `ResizeObserver` | N/A (no sticky panel) | No (resize-event only) | **Yes (D022)** |
| Explicit `document.fonts.load()` | No | Yes (D010) | Yes |
| `\r`→`\n` text normalization | Yes | Yes | Yes |
| 1:1 source geometry | Yes | Yes | **Yes; mobile-instream focused Preview has a 0.5× presentation viewport with a 1× toggle (D043)** |
| Package-wide optical-kerning QC scan | No | No | **Yes (D037)** |
| Always-on kerning/failure markers + review panel | No | No | **Yes (D042)** |
| Full every-state Text QA audit (`?textQA=1`) | No | No | **Yes; opt-in (D042)** |
| Nav compound-path pill fallback | No | No | **Yes — `keyShapeInvalidated` signal + 106×28 production path (D044)** |
| Per-size ISI title placement | No | No | **Implemented; production evidence for the complete size set remains open** |
| Mobile-instream Fit/1× control | No | No | **Yes; Preview-only (D043)** |
| Dropdown size-popover / segmented Compare-Preview mode | No | No | **Yes (D038)** |
| Bento-style Compare layout (hero/wide/banner/tall/square) | No | No | **Yes (D038)** |
| Mobile-expandable responsive ISI, anchored controls, scoped state controls, video sibling-flow delta | No | No | **Yes (D067/D068, v7.9.11)** |
| CTA text metadata alignment validation | No | No | **Validation required: flag measured CTA-label shifts and provide the Photoshop text round-trip repair (TR-012)** |
| Photoshop paragraph spacing (`spaceBefore` / `spaceAfter`) | No | No | **Yes — inherited and implied paragraph spacing is mapped per rendered paragraph across sizes (TR-003, v7.15.5)** |
| QA-only outbound click test for `buttonN` CTA groups and `button-clientLogo` | No | No | **Yes — opens `https://www.vdx.tv/` in a new tab; no package mutation or tracking event (D077/D091, v7.13.0/7.13.10)** |

## 6. Engine constants (stable across all files unless noted)

```js
TAB_LAYER_REGEX          = /^tab\d+$/i
TAB_BUTTON_HEIGHT        = 28
TAB_BUTTON_VISIBLE_TOP   = 5
SLIDE_LAYER_REGEX        = /^slide(\d+)/i
TAB_COMPONENT_PREFIX     = "tabcomponent"
GALLERY_FAMILY_SUBSTRINGS = [rmgallery, colorpickergallery, hotspotgallery, staticproductgallery]
GALLERY_ARROW_COMPONENTS = {rmgallery, colorpickergallery, hotspotgallery, staticproductgallery}
IGNORED_ARTBOARD_PATTERN = /^(master|ctv|ott|ctvott)/i
NO_EXPORT_PREFIX         = "."
NEVER_RASTERIZED_NAME_PATTERNS = [tabbuttons, navigation_bottom_border,
                                   navigation_preview*, playicon,
                                   muteicon, unmuteicon
                                   (+ isi — 7.4.1 only)]
                                   // button-jump* removed in 7.21.0 (D160)
PSD_SYNC_MAX_CANDIDATES   = 5     // recovered production limit (D031)
PSD_SYNC_MAX_WIDTH_STEP_PX = 10   // recovered production cap (D031)
// circularBar indicator is an SVG 1px source-bounds stroke (D033)
UNDERLINE_EPSILON_PX     = 4 (index.html) / 2 (artifact_5 and current Artifact source)
WIDE_BENTO_MIN_WIDTH     = 1988   // v7.6.0, single compare-layout breakpoint source (D038/D039)
MOBILE_INSTREAM_DISPLAY_SCALE = 0.5 // v7.7.0, focused Preview presentation only (D043)
MOBILE_EXPANDABLE_DEVICE_SKINS = {375: 433x850, 428: 486x850; screen at 29,115} // v7.22.0, Single view only (D161)
TAB_STACK_SNAP_DELAY_MS  = 250   // v7.23.0, production stack snap delay (D162)
TAB_STACK_DURATION_MS    = 500   // v7.23.0, per viewport height of travel (D162)
model.tabStackFrame      = tabComponent's direct `frame` child, artboard-relative; null = no stack (D162)
stack card height        = frame height + mobileExpandableTabFlowDelta(tab) // 375 only: tab's direct full-width video delta (D162)
TEXT_QA_ENABLED          = (?textQA=1) // gates full audit/badge, not baseline markers or panel (D042)
```

Current Artifact QA/UI markers: `scanPackageKerningRisks` supplies the package-wide static list; `data-kerning-risk` drives dotted amber in-canvas disclosure; `data-text-qa-failure` drives dashed red failure disclosure; `text-qa-mode` identifies the opt-in full audit; `sizeCorrection` keeps transformed leading on the implied-size basis; and `.reg-corner` nodes are created only for Compare cards.

## 7. Current architecture and remaining findings

The root `index.html` loads the QA Studio app. The app imports one preview artifact through `preview/current-preview.ts`; that single-file HTML is also retained as a versioned release source. Historical artifacts are snapshots, not active application imports. The current source tree has no root `preview.js`, so the old three-copy synchronization recommendation is not applicable to this workspace.

Remaining maintainability work includes `app/page.tsx`, which still coordinates package workflows and remaining UI composition, and `lib/qa-engine.ts`, which coordinates package-summary construction from version-variable Photoshop descriptors. Build 7.16.5 separated analyzer domains; 7.16.6 extracted review view-model calculations; 7.16.7 separates map-specific bridge generation from general iframe document and message handling; 7.16.9 separates Notion and Box feedback handling from the renderer service; 7.16.11 extracts Overview, Findings, and Assets presentation into typed feature components; 7.16.12 moves teaser-specific lazy loading and media lifecycle state into a Teasers hook; 7.16.13 moves CTV/OTT preview state, retry behavior, and temporary video URL cleanup into its feature hook.

### 7.1 QA Studio host package ingestion (7.16.13)

The browser host reads and prepares uploaded ZIP packages through `features/package-loading/read-package.ts`. This module owns ZIP expansion, `export.json` parsing, package asset and video-duration inventory, and map-preview configuration. Video entries are extracted one at a time for browser media metadata inspection; unreadable or unsupported durations remain explicitly unavailable for analyzer findings. Map assets are selectively extracted from the same ZIP byte buffer already read during initial ingestion, avoiding another full-file read; feature-specific extractions remain on demand. `features/package-workflow/prepare-package-review.ts` coordinates package analysis, CTV/OTT format detection, and teaser media/layout preparation through the feature modules. `features/teasers/use-teaser-workflow.ts` owns lazy teaser asset extraction, teaser-specific state, generated mobile-instream frame coordination, and teaser media/layout URL cleanup; `features/teasers/select-assets.ts` selects the package assets required by that workflow. `components/teaser-preview.tsx` owns Teaser rendering, while `features/teasers/package-preparation.ts` assembles package-derived media and layout data. The iframe bridge and preview-document assembly belong to `features/preview-bridge/preview-document.ts`; `features/preview-bridge/use-preview-messages.ts` owns host-side message subscription and dispatch. CTV/OTT renderer health checks, format requests, response handling, and video URL creation belong to `features/ctv-ott/render-package.ts`; package artboard format detection belongs to `features/ctv-ott/detect-package-formats.ts`; `features/ctv-ott/use-ctv-ott-workflow.ts` owns render status, stale-request handling, retry behavior, and temporary video URL cleanup. The page retains upload checks, React state updates, map messaging, UI composition, and preview/render handoffs. Feedback case definitions and pure parsing/file-selection helpers live in `features/feedback/catalog.ts` and `features/feedback/feedback-utils.ts`; `features/feedback/use-feedback-form.ts` owns feedback form state, evidence selection, validation, and submission actions; `features/feedback/feedback-dialog.tsx` owns the dialog UI; and `features/feedback/capture-preview.ts` owns the feedback screenshot message exchange. Feedback bundle assembly and the typed submission client remain in `features/feedback/create-feedback-bundle.ts` and `features/feedback/submit-feedback.ts`. The page supplies package and preview context to the feedback feature. These extracted boundaries are intended to preserve existing package and preview behavior; see D107–D115 and D128–D129.

### 7.2 Spell check (D153)

Spell check runs in the browser with Hunspell compiled to WebAssembly (`hunspell-wasm`) and the dictionaries in `vendor/dictionaries/<id>`: en-US, en-GB, fr, es, es-MX, ca, nl and ar. German is not checked for now (D153); German copy gets the `copy.spelling-language` note. `config/spell-check.ts` maps the copy languages to dictionaries; `config/spell-terms.ts` holds brand terms and one list per vertical.

**Loading.** `preparePackageReview` reads every text layer, and `detectPackageLanguages` (`lib/qa-engine/spell-language.ts`) counts language marker words; Arabic is found by script. A language with at least two markers is loaded, and English always is. `lib/qa-engine/load-speller.ts` downloads only those dictionaries (one lazy chunk each), keeps them for later packages, and leaves out any that fail, so the review never blocks. `analyzePackage` receives them as `options.spellers`; without them it makes no spelling findings.

**Checking.** Each text layer is checked in the loaded language whose dictionaries accept most of its words. Arabic-script words always use the Arabic dictionary. A word passes when the layer's language accepts it, when English accepts it (English words are common in other-language creatives), or when a custom term list contains it. English accepts US and British spelling; Spanish accepts Spain and Mexico spelling. Skipped tokens: whitespace-delimited chunks with a digit, `@` or `#`, URLs and domains; single letters; acronyms (all caps up to five letters, plus an optional plural s); words with an internal capital. Possessive `'s`, curly apostrophes, elisions and the Catalan middle dot are handled, and a hyphenated word passes when every part is known.

**Findings.**
- `copy.spelling`: one per distinct unknown word at its first occurrence, with up to three suggestions and the layers and sizes in the evidence. It is a warning when a suggestion is within two edits, otherwise an info note, because such words are usually names (Spiriva only gets "Spiritual").
- `copy.spelling-variant`: English layers that mix US-only and British-only words. The less frequent convention is reported.
- `copy.spelling-language`: when more than 30% of at least 20 distinct words are unknown, one note replaces the per-word findings, since the copy is most likely in a language without a dictionary.

### 7.3 Punctuation and grammar (D153)

**Punctuation** (`lib/qa-engine/punctuation-check.ts`) runs in every checked language whenever the dictionaries are loaded, because each layer's language comes from them (`textLanguage`). URLs, domains, handles and tokens with digits are masked first. Rules: `copy.punctuation-space-before` (a space before , . ; : ! ?; in French only before , and .), `copy.punctuation-space-after` (a mark followed directly by a letter, or "now.Shop"), `copy.punctuation-repeated` (!!, ??, ,,, two or four+ dots), `copy.punctuation-unbalanced` (( ), [ ], “ ”, « », odd straight quotes), `copy.punctuation-spanish-opening` (Spanish ? or ! without ¿ or ¡ in the sentence) and `copy.punctuation-french-spacing` (info: no space before ; : ! ? in French). The same issue in the same copy is reported once across sizes.

**Grammar** is English only, with Harper (`harper.js`, Apache-2.0) compiled to WebAssembly and run in a Web Worker (`lib/qa-engine/load-grammar.ts`). It is about 20 MB (8.5 MB compressed), so it never delays the first review: `features/package-workflow/grammar-review.ts` lints each distinct English text after the review is on screen and re-runs `analyzePackage` with `options.grammar`; the page swaps in the new summary only if the same package is still open. Harper's spelling, spacing, sentence capitalization and long-sentence rules are off (`config/grammar-check.ts`), and only error-like kinds are reported (`copy.grammar`, or `copy.punctuation-grammar` for its punctuation kind). An issue at a position a punctuation rule already reports is skipped. A failure leaves the first review unchanged.

## 8. Open issues

1. The current host page remains responsible for package/workspace state and remaining CTV/OTT and Preview composition. Overview, Findings, Assets, teaser lifecycle, and CTV/OTT lifecycle concerns now have feature boundaries (D127–D129); later extraction should target a cohesive responsibility and preserve shared navigation contracts.
2. `lib/qa-engine.ts` still coordinates package-summary construction with version-variable Photoshop descriptors; future type narrowing must preserve its stable public API and existing findings.
3. The preview bridge now has separate map-specific and general document modules; future changes must preserve cross-frame ordering and map lifecycle. Since 7.24.0 (D168) each location map runs production's map page in its own `iframe.map-iframe`, given as `srcdoc` because the preview is sandboxed: `map-preview-bridge.ts` mounts the frames, `map-profile-source.ts` applies production's size rules, `map-controller-source.ts` and `map-autoplay-source.ts` run inside the frame, `map-frame-boot-source.ts` connects it through `tqa-map:*` messages, and `map-capture-source.ts` lets captures draw the frame. Map settings come from `config/map-turbo-template.ts`.
4. The product's historical standalone/archive sources and their feature matrix remain reference material only; do not restore them as current application paths without confirming a supported standalone product requirement.


## Screenshot capture addendum — 7.8.0

The delivered standalone source is `preview/archive/turbo-preview-7.8.0.html`; the confirmed input is preserved as `preview/archive/turbo-preview-7_7_1_3.html` (internal tag 7.7.1). The baseline feature matrix above has not been asserted to describe every intervening, undocumented source change. D046 records that drift explicitly.

Capture reuses `auditStatesForEntry`, creates unique planned paths, embeds package font CSS once, builds temporary original-size stages, settles PNG retries/fonts/text measurements, converts through embedded html-to-image 1.11.13, verifies PNG dimensions, and packages through embedded JSZip 3.10.1. Nested package assets and disclaimer images resolve through the package map. Unknown raster references use local missing-data markers rather than filesystem-relative fallback.

`_capture-manifest.json` always records job outcomes. Ordinary job errors continue; cancellation, conversion timeout, setup failure, and PNG memory limits stop scheduling with explicit remaining-job accounting. `csm:capture-state` and `data-capture-busy` coordinate the parent QA Studio replacement control. Limits and schema are specified in [08 — Screenshot Capture Tool](08-Screenshot-Capture-Tool.md); code-level evidence and remaining fidelity gaps are recorded in [09 — Screenshot Capture Analysis](09-Screenshot-Capture-Analysis.md). No Playwright capture backend is implemented by this change.

## CSM review PDF addendum — 7.8.4

The capture orchestrator retains successful PNG blobs as review inputs while adding them to JSZip. It builds 1600×900 white canvas pages with a light-gray section bar, places creative directly using reference-specific grids, converts each page to JPEG, and writes a self-contained PDF 1.7 byte stream with an image XObject and content stream per page. The PDF page box remains 960×540 points. The generated PDF is added to the ZIP and retained behind a separate **Review PDF** download button. `_capture-manifest.json.reviewPdf` records status, filename, page count, included sections, limitations, nonfatal review warnings, and template identifier `USA-938-80400-style-v1`.

The package video is decoded at 5, 12, and 15 seconds, clamped inside shorter videos. Starting at 5 seconds avoids an empty intro sample and follows the requested screenshot policy. `video1.mp4` is preferred; the first package MP4 is the fallback. Matching `preQual_<size>.png` files supply teaser evidence. Main-unit pages are created only from successful preview captures. Size-specific grids reproduce the reference density; phone, player, browser, and OTT shells are drawn as document presentation around source evidence. Full ISI is dynamically typeset into one dense page from the parsed disclaimer; it is not a screenshot of a production scroll container. PDF creation is optional and a PDF-specific failure does not discard valid PNGs or prevent the diagnostic ZIP.
# Feedback/debug bundle addendum — 7.11.0-feedback

QA Studio uses its existing same-origin iframe bridge to request one active-stage PNG and structured preview state. The host conditionally validates a `showcase.vdx.tv` CCRV/Showcase URL, combines `feedback.json`, screenshot evidence, automatically selected package evidence, and user attachments with `fflate`, then downloads the ZIP through a temporary object URL. The confirmation state links to the approved Box File Request page; the app performs no remote upload. See `19-Feedback-Debug-Bundle.md` for the schema and boundaries.

From 7.13.12, the host retains the unpacked `export.json` and package file table after analysis. Bundle assembly adds diagnostics for ordinary feedback, associated package files for asset-validation feedback, and the original ZIP for package-loading feedback. Archive paths are sanitized segment by segment.

### Circular control geometry — 7.13.6 (D084)

Within circularBar, use the indicator's AGMStrokeStyleInfo for width, enabled state, colour, opacity and inside/centre/outside alignment, with ellipse axes derived from path bounds. The 1px fallback applies only to legacy manifests without a stroke descriptor. Reconstructed play/mute/unmute glyphs use boundsNoEffects at full size when valid; older manifests retain the production sizing fallback. Apply the authored solid-colour overlay and layer opacity to glyph fill. The recovered production glyph paths remain the fallback artwork; arbitrary embedded Smart Object contents, unsupported effects and animation are not proven pixel-identical by this change.


## Main Unit playback lifecycle — 7.13.6 (D087 supersedes D085/D086 playback rules)

`lib/preview-media.js` is the authoritative media lifecycle. Embed its source into the standalone current HTML with `node scripts/structure/embed-media-lifecycle.mjs`; the regression suite verifies byte-for-byte source parity. The host relays workspace activity and browser focus through token-checked `postMessage` events. The preview bridge records workspace activity in `documentElement.dataset.tqaWorkspaceActive` and calls the renderer API. The host derives browser focus from its own focus, blur, and visibility events; the renderer no longer reads the top document. The iframe delegates autoplay permission with `allow="autoplay"`.

Playback is allowed only for a currently presented video while Main Unit is active, its browser document is visible, and browser focus is active. The host relays browser focus through `tqa:browser-focus`; it combines its own focus/blur state with document visibility, deferring blur checks so focus moving into the preview iframe or another app control does not count as leaving the browser. When the document becomes visible, the host defers its focus check until browser focus restoration has settled; this prevents a transient false focus reading from leaving playback gated off. If the user returns to the browser while another app section is selected, the video remains paused until Main Unit is selected.

Compare mode adds a renderer-owned forced mute gate. It applies to existing, restored, and newly painted video surfaces before playback proceeds; its sound button cannot override the gate. Returning to Single view releases the gate and restores the reviewer's prior sound preference.

Compare circular playback is separately size-exclusive. Every size starts paused; activating one size's circular control selects its progress clock and autoplay, and activating another size transfers that owner. The active Compare owner may advance the shared slide selection, while other sizes' clocks and circular-control-associated videos remain paused. Videos without a matching circular control retain their existing behavior. Playback ownership does not change D103's independent audio-size selection. Entering Single view restores each controlled video's pre-Compare play intent and the existing automatic image-timer behavior.

Compare state belongs to the workspace renderer, while asset painting belongs to the shared renderer API. The paint function must not read workspace-local state directly; `renderStage()` applies the mute gate before it paints or activates video surfaces.

Videos attempt audible playback by default. Browser `NotAllowedError` is handled with an explicit **Play with sound** action over the video. This is a browser-permission fallback, not a silent-muted default or a guarantee that policy can be bypassed. A later interaction retries pending playback without restarting manually paused media.

The painter caches live video nodes by artboard entry and authored video-layer/source key. Leaving a creative tab pauses its video before detachment. Returning reattaches that node and resumes at its retained time. Painting happens in detached layout rows, so activation schedules a synchronization after the synchronous row mount. Scan/capture stages use separate muted, non-autoplay video nodes and do not enter the live playback cache. Package replacement/dropzone reset silences and clears all cached media.

Leaving Main Unit pauses presented media without removing it. Browser focus/visibility loss also pauses media and marks its native video surface for restoration. On browser return, clone the video from the same source, load metadata and seek to its saved time before replacing the old paused node and resuming. Keep source, authored style/geometry, audio state and rate; update the creative cache to the replacement. If the user leaves again while restoration is pending, the replacement must remain paused. Manually paused videos restore their picture without starting sound. This explicitly addresses the recording's white/black video picture while the old audio clock continued.

Hidden and visible iframes retain identical fixed viewport dimensions, including responsive offsets. Hide the inactive frame with visibility:hidden rather than shrinking it to 1x1. Video layers retain a zero-distance 3D transform; outgoing media is always paused before artboard/stage removal. D085/D086 in the decisions log describe earlier attempts and are not the final contract.

### Circular slide-progress variants — 7.13.7 (D088)

`selectCircularControlVariants` resolves one glyph per enabled circularBar after the PSD visibility walker collects the selected content. Exported playIcon/muteIcon/unmuteIcon layers are runtime alternatives and must not be painted simultaneously. Resolve the owning component from circularBar -> slideProgress -> owner; search only the selected renderables inside that owner for video. Image content prefers playIcon. Video content prefers the authored unmuteIcon or muteIcon for the preview audio preference, then an available authored audio variant. If the preferred artwork is absent or hidden, retain one available exported variant; do not synthesize missing layers. Independent galleries cannot borrow each other's video state. Category galleries use the same rule instead of hiding play for every selected category slide.

The chosen renderable keeps its original layer, boundsNoEffects, position, size, color, opacity and source paint order. Frame/indicator/linear progress artwork and D083 group visibility are unchanged. This correction concerns the static glyph presented during painting; it does not add gallery autoplay, animated progress or new click behavior. Text rendering is unchanged.


### Gallery playback/audio separation — 7.13.8 (D089 supersedes D088 icon choice)

Circular bars select one play template for image and video content. On live video slides, the glyph becomes pause while playing and play while paused, and controls playback using the shared lifecycle record. Preserve the authored glyph geometry/color and ring; if only an audio template exists, reuse its geometry for the standard playback glyph. Hidden progress groups remain hidden under D083. Match controls to their nearest supported owning gallery inside the current artboard; video elsewhere must not bind an unrelated gallery's circular control.

Every live video gets its own white sound toggle, inset 5 source pixels from its bottom-right corner (24×18 source pixels), matching the observed Signatera production player placement. It changes audio independently of playback. The explicit audio choice is retained across cached and newly visited videos and native-surface restoration. Generic pointer/keyboard interactions retry pending playback without forcing audio on. Scan/capture stages remain free of interactive overlays.

Before a manual gallery transition, deactivate/pause the source video without changing muted/defaultMuted/volume. Only the disposable outgoing clone is muted. This prevents revisited cached slides losing sound after a wrap. Controls follow native-surface replacements through the lifecycle record, and already-paused video stays paused when navigating away and back. Package reset clears the audio preference. This release adds video play/pause controls; image-slide timing, automatic gallery advance and animated ring progress still require authored timing configuration and are unchanged.


### Circular progress and centering — 7.13.9 (D090)

`centerCircularControlIcon` centers the play/pause wrapper on the owning indicator rectangle rather than inheriting the authored play triangle's optical offset. Wrapper size, fill, ring bounds and Photoshop stroke geometry remain unchanged. Circular progress uses a normalized two-arc SVG path starting at 12 o'clock, preserving non-square axes, with dash offset `1 - fraction`.

The shared `lib/preview-progress.js` clock is embedded by `node scripts/structure/embed-progress-clock.mjs`; tests enforce source parity. Video fraction is `currentTime / duration` from the current lifecycle video, including restored native surfaces, seeks, and buffers. Non-video clocks count only connected, active, unpaused time. The production component bundle's gallery default is 3000ms (`X_.timer.duration`), with enabled progress providing the preview's autoplay opt-in. Internal `gallery.timer.duration` overrides the duration when supplied; timer.enabled=false disables timed auto advance. No campaign-specific timing table or network configuration fetch occurs in the preview. ZIPs lacking production configuration use the verified 3000ms default; this does not establish parity with unseen campaign-specific overrides.

Only selected live supported gallery slides with a visible enabled circular indicator acquire clocks. Hotspot popups, category home states and scan/capture stages do not. Image clocks require multiple slides; video progress can run for a single slide. Circular controls toggle the image timer or the actual video independently of audio. Main Unit/browser inactivity suspends progress via the existing shared media activity gate, without counting hidden time. Creative-tab/app suspension retains image elapsed time and pause intent; manual slide navigation resets gallery progress. Video position continues to use the video cache.

Completion advances to the next slide and wraps through existing gallery navigation. Videos in multi-slide galleries use native ended events (loop=false); videos without automatic gallery advance keep looping. In Single view, the first selected artboard that presents circular progress advances the shared slide selection. In Compare, the currently selected playback owner can advance it; all other sizes remain paused. Pending animation clocks are retired before a render, preventing duplicate completion/navigation or detached background timers.
