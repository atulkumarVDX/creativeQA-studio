# 03 — UI/UX Guidelines — Turbo Export Preview

> **Current release: 7.17.1** — `preview/turbo-preview-7.17.1.html`. Mobile-expandable logo backgrounds retain their shifted branch position; CTV/OTT render timeouts transition to an actionable error instead of an indefinite loading state (D139–D140).

**Doc version:** 1.9.25
**Reflects build:** `preview/turbo-preview-7.17.1.html` @ **v7.17.1** (current); historical baselines are described below.
**Last updated:** 2026-12-01
**Status:** ⚠️ Reconstructed baseline — see `04-Decisions-Log.md` § D000.

**Historical screenshot release:** `preview/archive/turbo-preview-7.9.11.html`. The main sections below preserve the 7.7.0 baseline; the screenshot addenda and `08-Screenshot-Capture-Tool.md` describe that historical capture line.

---

## 1. Design tokens (Turbo Preview Artifact — `:root` / `[data-theme]`)

```css
/* Dark (default) */
--table:         #0c0d10   /* page background */
--table-line:    #252830   /* section rule lines */
--surface:       #14161b   /* cards, top bar, control panel */
--surface-raised:#1b1e25   /* popovers, active segmented-button fill (new in v7.6.0) */
--ink:           #f7f7f8   /* primary text */
--ink-soft:      #a9adb7   /* secondary text */
--ink-faint:     #737986   /* tertiary / eyebrow labels */
--line:          #2a2e37   /* borders */
--accent:        #4f6cf7   /* primary action / active state */
--accent-hover:  #657ef8
--accent-soft:   rgba(79,108,247,.16)   /* selection highlight, checked-chip dot bg */
--shadow-lg:     0 24px 70px rgba(0,0,0,.34)   /* popovers, drop-card, artboard cards (new in v7.6.0) */

/* Light (html[data-theme="light"] override) */
--table:          #f2f3f5
--table-line:     #dddfe4
--surface:        #ffffff
--surface-raised: #ffffff
--ink:            #17191e
--ink-soft:       #666b76
--ink-faint:      #9297a1
--line:           #e3e5e9
--accent-soft:    rgba(79,108,247,.10)
--shadow-lg:      0 24px 70px rgba(29,35,48,.13)
```

Dark is the default on load (`setTheme("dark")` runs unconditionally at startup — there is no persisted preference across sessions, and no localStorage is used).

## QA Studio package overview (7.15.3)

The Overview is the action-first landing page after package analysis. Lead with top-row cards for Main Unit, available Teaser preview, available CTV/OTT view, and Review findings; each opens its matching workspace. Below the package details, use **Package review** / **Review summary** for clickable Errors and Warnings counts, **CTAs**, and ZIP package size with file count below. CTAs counts CTA instances in Desktop Expandable (`970x546`) across tabs and slides; the tooltip states this reference and that repeats in other sizes count once. When that size is absent, show an unavailable state instead of a package-wide substitute. Package Size opens Assets.

The package snapshot can include video filenames and sizes, tab labels, recognized component counts, font families, and a small palette of frequent colors. Show a video warning badge only when its asset has a validation finding; selecting it opens matching asset findings. File sizes use decimal units (KB/MB/GB) to align with file-manager displays. Use plain-language video warning copy; keep exact byte counts in finding details. `video_ctvott.mp4` is intentionally excluded from the video-size warning. Omit unavailable values, and label extracted counts clearly as package totals. Main Unit starts in **Compare**; **Single view** is the explicit focused alternative.

## 2. Typography

| Role | Stack | Used for |
|---|---|---|
| Display | `"Space Grotesk", -apple-system, "Segoe UI", sans-serif` (500/600/700) | Package name in top bar, drop-zone title |
| Body | `"Inter", -apple-system, "Segoe UI", sans-serif` (400/500/600) | Everything else UI-chrome |
| Mono | `"IBM Plex Mono", "SF Mono", Menlo, Consolas, monospace` (400/500) | Eyebrow labels, control-row labels, error banner, package meta, build tag, kerning-panel rows. |

Loaded via Google Fonts `<link>` with `preconnect` hints.

**Studio app and UX prototype shell (D167, 2026-12-07):** Inter only, for every role: headings, body, buttons, counts, the build tag, keyboard hints and the size/state line the prototype writes above each ad. Digits that change in place use `font-variant-numeric: tabular-nums` instead of a monospace font. Inter is bundled with the app (`@fontsource-variable/inter`, SIL Open Font License), so every reviewer sees the same type; no system-font names (Avenir Next, Segoe UI, Arial) are used. The table above still describes the preview document's own chrome when it is opened on its own. **Note:** this is the tool's own *UI chrome* font — unrelated to the creative's own authored fonts, which come from the package's `export.json` `fonts` array and are injected separately (see Tech Spec §4.2, D009/D010).

## 3. Signature visual motif: registration marks

Corner "printer's registration mark" brackets (`.reg-corner.tl/tr/bl/br`, 9×9px, 1.5px border) decorate the drop-zone card and each artboard card in Compare view — a deliberate nod to the print/production-QC domain. **Do not** apply this to arbitrary UI chrome; it's reserved for content-bearing cards (the drop-zone and artboard cards), not buttons or panels.

## 4. Core layout regions

1. **Drop-zone** (pre-load state) — centered card, brand mark, icon, title, sub-copy, primary button, and a hint line explicitly reassuring "Processed locally in your browser. Nothing is uploaded." **This privacy copy is a product requirement (see PRD §5.7), not optional boilerplate** — keep it if this screen is ever redesigned. As of v7.6.0 the hint line leads with a small green "privacy dot" indicator rather than being plain text — the requirement is the message, not this specific visual treatment.
2. **Loading state** — spinner + a single dynamic label (`"Unzipping X…"` → `"Reading export.json…"` → `"Preparing N asset file(s)…"` → `"Parsing artboards…"`). Always communicate *which step* is running, not a generic "Loading…" — packages can be large and users need to know it hasn't hung.
3. **Error banner** — soft red (`#FBEAE8` bg / `#8A2E22` text), shown inline above the drop-zone on failure, not a modal/alert(). Always includes the actual error message (e.g. "No export.json found inside this zip.").
4. **Top bar** — sticky, `z-index: 20`. As of v7.6.0: brand mark + name/kicker, a divider, package name (truncated with ellipsis, max-width 340px) + asset-count meta, a subdued build badge, theme toggle, and "Open package" reset. Actions remain pinned right via `.top-actions`; the build badge remains visible for QA traceability (D039).
5. **Control panel** — sticky (`z-index: 19`, positioned below top bar via a CSS custom property `--top-bar-height` kept live by a `ResizeObserver`, D022). As of v7.6.0 this is redesigned from three always-visible rows into a single `.workspace-nav` row — see §5 for the new controls, replacing the previous chip-row / segmented-button-row / segmented-button-row structure.
6. **Stage** — the artboard cards themselves, each individually horizontally scrollable (D020) so an oversized artboard never grows the whole document past the viewport. As of v7.6.0, Compare mode arranges cards into a fixed hero/wide/banner/tall/square "bento" layout rather than a flat wrapping grid — see §5.

### 4.1 Build tag visibility

The build tag (`#buildVersionTag`, e.g. "build 7.7.0") is always visible as a subdued mono badge so QA screenshots and defect reports retain build traceability. It is populated from `PREVIEW_BUILD`; do not hard-code its text separately.

### 4.2 Teaser gallery layout (7.15.7)

Keep every available teaser card inside one max-width gallery parent centered in the window. Center the 970×250 Desktop Expandable and Desktop in-frame cards within that parent. In the lower mosaic, place 160×600, 300×600, 300×250, and Mobile instream cards in that order when present. Place 728×90 in a left-aligned row below the mosaic, then 320×50 in a left-aligned row below 728×90. Render only available sizes; omit empty groups so missing artboards do not leave reserved gaps. At narrow widths, stack the mosaic cards while keeping every row inside the centered parent. Preserve each stage's authored dimensions and aspect ratio as the window narrows; scroll the gallery horizontally instead of shrinking the stages. Mobile instream retains its existing 0.5× presentation viewport. Show one generation-status banner directly beneath the Mobile In-stream card: display the rendering message while generating and switch to the existing ready message after generation completes.

## 5. Controls (redesigned in v7.6.0)

- **View mode** (`.view-mode`): a segmented pair of buttons, **Compare** and **Single view**, replacing the pre-7.6.0 single stateful "Compare: Off" / "Compare: On" toggle. Each button is one-directional (click Compare to enter Compare mode, click Single view to leave it); `aria-pressed` is kept in sync on both.
- **Circular playback in Compare** (v7.17.0): every ad-size control starts paused. Playing one size gives it exclusive progress/autoplay ownership; playing another transfers ownership and pauses the former size. This selection is independent of the Compare audio selection. Single view retains its prior playback behavior (D138).
- **Size selector** (`.selector-trigger` / `.size-popover`): size selection moved from an always-visible chip row into a dropdown popover, opened via a trigger button showing a live summary (`"Choose size"` / a single size name in Preview mode / an `N sizes` count in Compare mode). Inside the popover: **Preview mode** — radio-style single-select chips, selecting one closes the popover and re-renders immediately. **Compare mode** — checkbox-style multi-select chips (same `.chip`/`.chip-dot` visual language as before, D-series unchanged), plus an **"All sizes" / "Clear all"** segmented button at the bottom of the popover (this is the same reversible action described for the pre-7.6.0 "all sizes toggle" — see the note below).
- **All sizes toggle**: an `aria-pressed` segmented button, not passive status text. Selecting all sizes from a partial state, or clearing to none from a fully-selected state, remains the two supported actions; selecting all from Preview mode switches into Compare mode and includes every available size. Its container is inside the size popover.
- **Content nav** (`.content-nav`): tab buttons (`#tabButtons`) and slide buttons (`#slideButtons`) remain segmented-button rows, now grouped together with a **next-tab arrow control** (`#nextTabBtn`) that cycles to the following tab without opening any menu — new in v7.6.0, hidden automatically when fewer than two tabs exist.
- **Kerning/text-sync review** (`#kerningRow` / `#kerningDetailsBtn` / `#kerningPanel`): an always-available baseline disclosure, shown whenever the package has at least one Optical-kerning risk or the rendered state has a genuine measurement failure. The visible "Review text (N)" count includes both categories and opens a labeled region listing them. `?textQA=1` adds the separately labeled full every-state audit; it is not required for the baseline control, panel, or in-canvas markers (D042).
- **Mobile-instream scale** (v7.7.0): focused Preview mode adds a Fit/1× segmented pair inside the `mobile-instream` card label. Fit is the default and shows the full-resolution 970×546 source through a production-matched 485×273 presentation viewport; 1× removes that presentation scale. The control never appears in Compare mode (D043).
- **Mobile-expandable scale** (v7.9.10+): focused `428x622` Preview adds a Fit/1× segmented pair inside the card label. Fit is the default and presents the authored stage through the production 375×622 responsive host; 1× shows the original 428px source view. This control changes presentation geometry only—the selected tab/slide remains the same. In Fit, qualifying full-width-video sibling branches follow D068's single branch-level vertical delta, including groups positioned from child-derived background bounds (D139).
- **Mobile-expandable device skin** (v7.22.0): focused `428x622` Preview draws the creative inside the production Showcase phone frame (status bar, `creative.vdx.tv` URL bar, Safari toolbar). Fit uses the production 375 frame; 1× uses the same frame widened to 428. Compare shows no frame (D161).
- **Mobile-expandable tab stack** (v7.23.0): focused `428x622` Preview scrolls all tabs as one vertical stack inside the tab frame under the fixed header, as production does. A short wheel scroll rests between tabs; once another tab is the most visible, the stack settles on it after 250ms and the tab buttons follow. Tab buttons, the next-tab arrow and the creative's down arrow animate the stack to their tab. Off-screen tabs are inert and their media is paused. In Fit (375), a tab that opens with a full-width video is shorter by the video's resize, so the next tab's title bar shows at the bottom of the first screen, as in production. Compare keeps tab selection (D162).
- **Segmented buttons** (view mode, tab/slide/theme, all-sizes): flat rectangular buttons, `--surface-raised` fill + shadow when active (previously flat `--accent` fill) — reused identically across every control row; keep this one component rather than inventing new button styles per control.

### QA outbound CTA click test (7.13.0; `buttonN`/logo roles in 7.13.10)

Groups named `buttonN` with a positive integer suffix and one direct frame, plus the documented `button-clientLogo` role, show a pointer affordance and a tooltip that identifies `https://www.vdx.tv/` as the **QA click-out destination**. The optional CTA image/Smart Object background is named `background` per the authoring contract. Clicking or pressing Enter opens that destination in a new tab. Keep layout-audit mode's crosshair/selection behavior intact. Decorative logos, internal canvas tabs, gallery arrows, and map image buttons retain their existing behavior. Do not present this action as a production URL or tracking test.

## 6. States that must always be handled explicitly

| State | Treatment |
|---|---|
| No sizes selected | `#emptyState`: centered, muted "No sizes selected." — never an empty blank stage |
| Tab/slide combination not available for the current artboard | `.cp-unavailable` diagonal-stripe overlay + "Not available for this size" — a legitimate, informative result, not an error (see `index.html` comment: switching to a tab/slide unlisted for a given size is intentionally shown, not hidden) |
| Missing image asset | Diagonal red-stripe placeholder + dashed red outline + `title` tooltip naming every filename actually tried (including the `-2x` retry) |
| Missing video asset | Same red-stripe treatment, applied to the `<video>` element itself via `onerror` |
| No `disclaimer.html` in package (Artifact line only) | `.cp-isi-unavailable`: soft-red diagonal stripe, "No disclaimer.html found in package" — same visual family as the missing-asset state, so users learn one pattern for "something's missing" |
| Production text geometry cannot be measured | Leave the text visible and mark the layer with an always-on dashed red outline plus a production-reference tooltip; never crop or silently replace it. A `csm:text-measured` event refreshes the rendered-state panel entry from `data-text-qa-failure="true"`. Candidate non-convergence alone is a full-audit calibration note, not a red defect marker. |
| Photoshop Optical-kerning text | Not an error state — the tool cannot reproduce Photoshop's optical-kerning shaping at all (hard platform ceiling, no CSS/canvas equivalent). Always flagged via a dotted amber outline on the layer itself (`data-kerning-risk="layout-risk"|"cosmetic"`) and listed package-wide in the review panel. Do not visually conflate this with the red "something's missing/broken" family above — it is an inherent tool limitation being disclosed, not a package defect. |
| ISI title placement | `970x546` and `mobile-instream` place the title above content; other named sizes, including `970x250`, place it below. This documents current behavior, not a fully production-verified universal policy; see Tech Spec §4.4/§8. |

Gallery dots, arrows, and progress controls inherit their visibility from the selected PSD layer tree. When the `dots` control is visible, clone its active and normal exported layers as the visual templates, preserving exported shape geometry, dimensions, and fills. Distribute the indicators across the authored dot track and mark the selected slide with the active layer. Derive percentage radii when the exported square path has equal radii of half its side (the PSD CSS `border-radius: 50%` case); otherwise preserve the exported numeric corner radii. Do not impose a circle without matching export geometry. A visible `circularBar` uses the PSD's authored green frame plus a source-bounds SVG indicator with exported stroke styling and a production SVG play glyph positioned in its exported boundsNoEffects, and static muted-state SVG when a `muteIcon` is authored; a hidden `dots`, `arrows`, `progressBar`, or parent `slideProgress` must leave no preview-only substitute behind.

### Gallery arrow interaction contract (7.12.5)

The preview applies one shared arrow contract to the supported direct-slide gallery families: `rmGallery`, `colorPickerGallery`, `hotspotGallery`, and `staticProductGallery`. The contract is component-local: an arrow can navigate only the `slideN` states owned by its nearest supported gallery, never the outer gallery or a slide/nested component.

- Recognize authored left/right, previous/next, back/forward, and equivalent arrow names.
- Give each valid arrow the same pointer affordance, focus ring, `role="button"`, accessible direction label, and Enter/Space activation.
- Wrap from the first state to the last and from the last state to the first, using the owning gallery's slide list.
- Keep the gallery frame and persistent controls fixed; animate only the incoming/outgoing slide collection items with the current 500ms horizontal `ease-out` transition. Respect `prefers-reduced-motion`.
- Ignore dot-prefixed export exclusions, arrows inside a slide, and arrows owned by nested components. Do not infer interaction from the word `arrow` alone.

Other arrow-bearing component families (`view360`, `imageGallery`, `dotterGallery`, `productGallery`, and `videoComponent`) use different state models or require production verification. Their controls remain authored/static until a component-specific state mapping is confirmed; they must never be attached to the global gallery slide state as a shortcut.

Category galleries use a separate two-level state flow. When an authored `home` group exists, it is the initial cover and entry state even if Photoshop saved it hidden. Its category cards open matching `categoryN` groups; each category's nested `slideN` groups are selected by that category's authored slide arrows and dots. The nav bar's Home control returns to the category list, while its Prev/Next controls switch categories. State changes stay within the owning category gallery and do not borrow the generic active slide from another component. Autoplay and progress timing are only enabled when their Turbo configuration is available to the preview; do not infer values from layer names or substitute arbitrary defaults.

An explicit blank PSD paragraph must remain visible as exactly one authored line-height. Do not simulate it with a global paragraph margin: that would alter normal paragraph spacing and production text geometry (D036).

**Design principle:** every one of these is deliberately *visible and labeled* in-canvas where applicable, and text findings are cross-referenced in the review panel; never leave a silent gap or console-only warning. If you add a new failure mode, follow this pattern — don't introduce a new visual language for "missing."

## 7. Accessibility notes (current state, not fully audited)

- `:focus-visible` gets a 2px `--accent` outline globally — preserve this if restyling any interactive element.
- The baseline text-review button includes the current finding count in both visible text and its accessible label. Full-audit progress/status replaces the count while an opt-in scan is running.
- The mobile-instream Fit/1× pair uses `aria-pressed` and an explicit group label; it is absent from Compare mode rather than disabled there.
- View-mode segmented buttons (Compare/Preview) use `aria-pressed`, kept in sync on both buttons.
- **Gap:** chip checkboxes are visually hidden (`.chip input { display: none }`) with a custom dot indicator — verify this remains keyboard-operable and has an accessible name before shipping further changes here; not verified as part of this reconstruction.
- **Gap, new in v7.6.0:** the size selector is now a popover triggered by a button with `aria-expanded`/`aria-controls`; keyboard operability of opening the popover, moving focus into it, and closing it on Escape or outside-click has code present (`document.addEventListener("keydown", ...)` closes on Escape) but has not been independently verified as part of this reconstruction.
- **Gap:** no skip-link, no explicit heading hierarchy (`h1`–`h6`) found in any of the three files — flagged, not fixed, by this reconstruction.

## 8. Responsive behavior (mobile ≤720px, with v7.6.0 refinements down to ≤620px)

- Top bar / control panel / stage padding reduced (28px → 16px horizontal) at ≤720px, tightening further at ≤620px (brand copy and theme toggle hidden, reset button collapses to an icon-only "Open" affordance).
- Size chip group and artboard cards switch to `flex-direction: column`; artboard cards go full-width (`width: 100% !important`).
- At ≤900px, the content-nav (tab/slide controls) wraps to its own full-width row below the size/view-mode controls rather than staying inline.
- Per-card `overflow-x: auto` (D020) is what actually prevents document-level horizontal bleed at these breakpoints — this is load-bearing, not cosmetic; don't remove it when touching mobile styles.
- The mobile-instream Fit viewport is content-specific, not CSS-breakpoint-driven: it remains 485×273 at every browser width and relies on the card's existing per-card horizontal overflow behavior when necessary. The 1× option similarly remains explicit rather than changing automatically at a breakpoint.
- In focused `428x622` mobile-expandable Preview, the card exposes a clipped 375×622 host: ISI fills the host and scrolls internally, left/center/right controls retain their intended anchors, contained video and its centered circular control share a center line, and tab/slide controls list only states available on the selected artboard. Compare mode may aggregate states across its included artboards.

## 9. What NOT to change without checking the Decisions Log first

A few pixel-level values look arbitrary but encode confirmed production measurements — don't "clean them up":

- `TAB_BUTTON_HEIGHT = 28`, `TAB_BUTTON_VISIBLE_TOP = 5` — authored pill dimensions.
- `UNDERLINE_EPSILON_PX` (2 in v7.4.1+) — sub-pixel rasterization correction (D007).
- `PSD_SYNC_MAX_CANDIDATES = 5` and `PSD_SYNC_MAX_WIDTH_STEP_PX = 10` — recovered production limits; do not tune them without new production evidence (D031).
- The circular-control indicator is a 1px source-bounds SVG stroke and its play glyph is centered at 30% of the PSD control wrapper — do not turn either into an unverified generic icon or animation (D033).
- Superscript/subscript `0.58` size multiplier — standard typographic approximation, not arbitrary.
- The 24px nav-label gap / 20px shape-overhang constants in the horizontal/vertical nav track math — production-matched values (D017/D018 area).
- `WIDE_BENTO_MIN_WIDTH = 1988` (v7.6.0) — the single source that selects `wide-bento` versus `compact-bento`; CSS styles those classes without duplicating the numeric breakpoint.

If a real production package ever needs a different value here, that's a new Decisions Log entry with evidence, not a silent constant tweak.


## Screenshot capture addendum — 7.8.0

The preview toolbar offers output resolution (default 2×) and Screenshots. Screenshots opens a native modal with size scope, missing-asset policy, and planned frame count. All package sizes and capture-with-warnings are the defaults. Capture ZIP shows a polite live progress region and Cancel capture. Package replacement is disabled during preparation, capture, and ZIP generation.

The result shows explicit captured/incomplete/failed/not-captured counts, an expandable Capture report, Download ZIP, and Retry affected frames when applicable. Cancelled archives require an explicit download. Retry outputs are separate subset archives. Full user journeys, accessibility behavior, and result semantics are documented in [08 — Screenshot Capture Tool](08-Screenshot-Capture-Tool.md).

## Review PDF controls — 7.8.4

The capture dialog includes one checked option, **Include CSM review PDF**, with a concise description of the reference-style sections. The summary panel changes to “PNG ZIP + landscape review PDF” when selected. The primary action reads **Create package**, reflecting both deliverables. The option, summary panel, hint, and buttons use the preview's existing surface, border, accent, typography, and light/dark theme tokens.

After a successful run, **Download ZIP** remains the primary retained artifact and **Review PDF** provides direct access to the PDF. A PDF-only generation error is stated without hiding the valid PNG ZIP. Every PDF page uses a white background and compact gray section header, independent of the preview theme. The review begins with content rather than a generated cover so its flow matches the supplied CSM reference.
# Feedback/debug bundle addendum — 7.11.0-feedback

**Report feedback** belongs in the existing app menu beside **Generate report** and **Screenshots**. The modal keeps the common path short: category first, optional multiline Description with pasted-image support, optional reproduction steps, and a visible evidence review. Actual/Expected fields appear only for Visual mismatch; a valid CCRV or Showcase reference is required only when the selected category needs a production comparison. The primary action is **Download feedback bundle**. After download, replace the ordinary footer state with a visually prominent **One final step** panel containing the filename and a primary-styled **Upload bundle to Box** action. Label the final dialog action **Done** and use the standard primary button treatment.

Package evidence is selected automatically from the feedback type. Show one compact summary of what will be included rather than asking the user to choose among technical evidence levels.

### slideProgress visibility — 7.13.6 (D083)

The `slideProgress` group and its direct `progressBar` and `circularBar` groups render only when explicitly enabled (`visible: true`) in the export. Saved visibility overrides the dot naming rule for these groups, including a leading dot when the exporter retains the group. Both enabled styles may coexist; neither enabled means neither renders. Hidden ancestors and dot exclusions elsewhere still apply. Missing export artwork cannot be recovered by this rule.

Circular controls now preserve the exported ring thickness and placement rather than imposing a 1px ring. Icon geometry uses boundsNoEffects rather than shrinking inside the effect-padded bounds. These rules apply to every circularBar instance; no creative-specific identifiers select the behavior (D084).


### Video playback across navigation — 7.13.6 (D087)

- Opening Main Unit starts the current video with sound when browser policy permits. If audible autoplay is blocked, show **Play with sound** over that video; never silently treat muted autoplay as the requested sound behavior.
- Leaving a creative tab pauses its video. Returning to that tab resumes the saved video/time; a different video tab keeps its own position.
- Leaving Main Unit for another app section pauses video. Returning preserves the selected artboard, creative tab and playback position.
- Opening a browser click-out, switching browser tabs, or leaving browser focus pauses video. Return restores the video picture and resumes only when Main Unit is selected. Restore a manually paused picture without starting its sound.
- Maintain a full-sized hidden iframe, and stop all outgoing media before a creative rebuild so removed nodes cannot keep playing sound.

### One circular progress glyph — 7.13.7 (D088)

Visible PSD play/mute/unmute templates describe alternative control states. Display only one at a time within each circularBar: play for selected image content, an available audio glyph for video content. Preserve authored visibility, geometry and color, including the ring and frame. Tonmya's single-play template must remain unchanged. VONJO and other packages with multiple exported templates must not show a combined play/speaker symbol. Do not select a control's state from a video in another component.

## QA Studio Assets — first-view summary (7.16.21)

Place a compact per-ad-size first-view summary above the detailed asset inventory. Each size card shows image bytes, teaser-logo bytes, CSS/JS candidate bytes, font bytes, primary-poster information, primary-video size/duration, and the estimated total against the strict `< 500 KB` (500,000-byte) target. State clearly that only selected images and teaser logos are in the total; fonts/CSS/JS are separate, and video/poster are excluded. For Desktop Expandable sizes, use the resolved `970x546` first-tab image set across known desktop artboards; other formats retain their own selection.

Use plain labels and a visible status for potential overages. Do not present an under-limit static estimate as a pass: archive analysis does not prove which assets the browser requests. An oversized teaser logo should be shown as a warning only when at least one applicable per-size first-view total exists and every total, including the logo, is below 500,000 bytes; otherwise preserve its error status. Peel logos are excluded and should not receive the teaser-logo size finding. Explain that the poster may be absent from the ZIP and its size may be unavailable; report a missing teaser logo as absent and add zero bytes rather than inventing a value. Give each size a direct action to filter the detailed inventory to that size. Keep other packaged videos separate from the first-view total.

## QA Studio Findings — summary page and review panel (7.20.0)

Findings list each problem once, with the sizes it affects, instead of one row per size. Three counters lead the page: **Must fix** (errors; blocks handoff), **Check** (warnings; needs a decision) and **FYI** (information). FYI is folded under the list by default so it never competes with the other two. A progress bar counts Must fix and Check issues that carry a review mark.

The Findings page is a summary: counts, progress, filters, the size matrix and the report download. Must fix and Check issues are one-line numbered rows (number, title, meta, mark); selecting a row, or **Review in Main Unit**, opens Main Unit with that issue (or the first open one) selected. FYI rows expand inline. Issue numbers are fixed per package so a number means the same issue on the page, in the panel and on the ad.

**Review panel (Main Unit, right side).** One panel serves several purposes through tabs: **Findings** and **Component**. It collapses to a 44 px rail with icon buttons and the open count; the preview narrows rather than being covered.
- **View filter:** Compare lists issues on the sizes on screen plus package-level issues; Single view lists only issues on its one size. The header names the scope and shows "N open · M reviewed".
- **Issue detail:** a list row opens the detail (title with number, why flagged, message or word-level diff, affected sizes, size detail, suggested fix, **Intentional** / **To designer**). A location line states where the issue is: *Marked on the ad* (with Scroll to it), *Not on screen* (with a jump button naming the tab and slide), *No element to mark* (for example missing copy; with Show size), *Not drawn in the preview right now* (correct tab and slide, but the element is hidden or data-driven), or *Package-level issue*.
- **Pins on the ad:** each Must fix (red) or Check (amber) issue on a rendered element gets a numbered pin. Several issues on one element share one count pin ("1 +2"); selecting it filters the list to that element. A pin counts as reviewed (grey) only when all its issues are marked. Pins are drawn only where the element is actually visible (not under preview controls, off-stage, or outside a container that clips it, such as the mobile tab stack under its header or the ISI scroll box; the pin and the selected outline are trimmed to that container). A pin is centred on the top-right corner of the element's visible part, so at a clipping edge half of it overlaps the edge (accepted, D162) and can be hidden with the eye toggle, which also removes the selected element's outline (Component picking boxes and text-QA outlines stay). The selected issue's element gets an outline with a white ring so it shows on any background.
- **Keyboard:** J / K next and previous, I intentional, D to designer, Esc back (detail → element filter → picking). I and D set the mark (never toggle) and move to the next open issue. Keys work while focus is in the preview, but not in text fields, dialogs or menus, and not with modifier keys.
- **Reviewed issues** are greyed (rows and pins), not hidden.
- **Reset marks** (7.20.1): an icon button in the panel header, next to the marker toggle, clears every Intentional and To designer mark of the open package after a confirmation dialog ("Reset N review marks?", Cancel / Reset marks). It is disabled when the package has no marks. Other packages keep their marks; findings are not changed; it cannot be undone. Review keys are ignored while the dialog is open. There is no app-wide clear-history action and no automatic cleanup (D159).
- **Component tab** (read-only): **Select element** picks a layer in the preview (the click is not passed to the ad). It shows name, kind, Turbo role, artboard, layer path, visibility, opacity, artboard-relative box, text copy/font/size/colour/caps and smart-object source, plus the issues on that element.

The **Size matrix** view lists, per tab, only the elements that differ: ✓ matches most sizes, ≠ differs, — missing. A size with its own design is named in the tab header instead of filling the matrix. Selecting a ≠ or — cell opens that size in Main Unit.

Overview counts follow the buckets: Errors and Warnings are labelled **Must fix** and **Check** and count merged issues (D155).

## Studio shell redesign — proposed, under UX test (D163)

Not live. The QA team tests this layout on `prototype.html` before any of it reaches the app. Until D163 is accepted, the sections above describe the app.

- **Header:** app name, build chip, app menu (Download report; Screenshots and review PDF; Run layout audit (Beta); Replace ZIP…; Report feedback; Theme).
- **Navigation:** Overview · Main Unit · Teasers · CTV/OTT. No Findings or Assets tabs; both open in place with a Back link.
- **Main Unit:** segmented Single view / Compare, size chips (radio in Single, checkbox in Compare, All chip, "+N more"); the tab and slide are named next to the ad's size label above the ad. No tab or slide buttons; a focus-revealed tab/slide picker keeps them reachable by keyboard.
- **Right panel:** Issues / Element / Component, collapsible to a rail. Scope, **Reset marks**, **Pins: On/Off** (labelled buttons) and package progress at the top of Issues; the shortcut legend is fixed at the bottom and shows only on Issues.
- **Component tab:** selects the component on the current size and tab automatically (dynamic first); component facts, plus Dynamic data for dynamic components; Dotter's **Upload data token (JSON)** lives here, also for an `rmGallery` with a Dotter template.
- **Overview:** component counts are unique per layer name across sizes, not summed.
- **Tokens:** `features/ux-prototype/prototype.css` (`--p-*`, light and dark).
