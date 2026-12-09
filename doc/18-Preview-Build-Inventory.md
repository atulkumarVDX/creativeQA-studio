# Preview Build Inventory

**Runtime pointer:** `preview/current-preview.ts`
**Inventory date:** 2026-12-09

The current CTV/OTT design and technical contract is [CTV/OTT Consolidated Spec](CTV-OTT-Consolidated-Spec.md). Version numbers below identify both the embedded HTML and companion renderer; an HTML-only comparison cannot establish motion parity.

## Runtime and archive policy

QA Studio imports only the source named by `preview/current-preview.ts`. The active folder retains the current release (`7.24.3`) and the comparison builds `7.24.2`, `7.24.1`, `7.24.0` and `7.23.2`. 7.16.14 through 7.17.9 and 7.19.0 through 7.23.1 are stored under `preview/archive/`; older HTML builds were removed in commit `42d40d4` and remain in Git history. Regression tests read the current build through `tests/helpers/current-preview.mjs`, not archived files (D156); archived builds are kept for manual comparison only.

“Unique” below means the complete HTML has a content hash not shared by another inventoried build after normalizing only the `const PREVIEW_BUILD = "…"` declaration. It is a byte-level implementation distinction, not a claim that every difference is behaviorally meaningful.

## Current release and archived CTV/OTT patch series

| Filename | Bytes | Declared build | Location | Role |
|---|---:|---:|---|---|
| `turbo-preview-7.24.3.html` | 916,408 | 7.24.3 | `preview/` | Current PATCH. Carries 7.24.2 forward with only `PREVIEW_BUILD` updated. Production psd.service rules (15–270.5 s video duration, missing-disclaimer error) and one first-view issue with the heavy-assets panel (thumbnails, downloads, Optimize shown for the next release), all in the QA Studio host (D170). |
| `turbo-preview-7.24.2.html` | 916,408 | 7.24.2 | `preview/` | Retained PATCH. Carries 7.24.1 forward with only `PREVIEW_BUILD` updated. Package validation follows VDX Studio Turbo's `psd-validate`: first-view image sets per Studio product, 1 MB limit on images + poster + teaser logo, 1 MB font total and the `zipFiles` manifest check, all in the QA Studio host (D169). |
| `turbo-preview-7.24.1.html` | 916,408 | 7.24.1 | `preview/` | Retained PATCH of 7.24.0 (location-map follow-up; its record is kept with that task). |
| `turbo-preview-7.24.0.html` | 916,408 | 7.24.0 | `preview/` | Retained MINOR. Carries 7.23.2 forward with only `PREVIEW_BUILD` updated. Location maps follow production's map component in the QA Studio bridge: production's map page in `iframe.map-iframe` at 1x, Turbo template settings from the Vivarin ad response, 728x90/160x600 rules and autoplay (D168). |
| `turbo-preview-7.23.2.html` | 916,408 | 7.23.2 | `preview/` | Retained PATCH. Carries 7.23.1 forward; a gallery slide change repaints only that gallery and moves the real slides with production timing (1000 ms quadratic ease-out, timer held during the move), with no stage rebuild (D166). |
| `turbo-preview-7.23.1.html` | 906,465 | 7.23.1 | `preview/archive/` | Archived PATCH. Carries 7.23.0 forward with only `PREVIEW_BUILD` updated; the host keeps the open package's preview delivery for the whole session, so Main Unit no longer goes blank after a window switch (D165). |
| `turbo-preview-7.23.0.html` | 906,465 | 7.23.0 | `preview/archive/` | Archived MINOR. Carries 7.22.0 forward; focused `428x622` Preview scrolls the tabs as a production-style stack inside the tab frame (wheel, 250ms snap, animated tab/arrow navigation) at Fit and 1×; at 375 a tab with a full-width video gets a shorter card, so the next tab's title bar shows. Compare keeps tab selection (D162). |
| `turbo-preview-7.22.0.html` | 894,282 | 7.22.0 | `preview/archive/` | Archived MINOR. Carries 7.21.0 forward; focused `428x622` Preview draws the production Showcase device skin (embedded PNG) at Fit/375 and a widened copy at 1×/428. Compare, layout audit and capture are unframed (D161). |
| `turbo-preview-7.21.0.html` | 746,859 | 7.21.0 | `preview/archive/` | Archived MINOR. Carries 7.20.1 forward; `button-jump*` layers (for example the mobile-expandable tab-1 down arrow) are painted from their PNG and select the tab named by `[tabComponent-N]` on click or Enter (D160). |
| `turbo-preview-7.20.1.html` | 745,359 | 7.20.1 | `preview/archive/` | Archived PATCH on `fix/reset-marks`. Carries 7.20.0 forward with only `PREVIEW_BUILD` updated; the host adds Reset marks for the open package in the review panel (D159). |
| `turbo-preview-7.20.0.html` | 745,359 | 7.20.0 | `preview/archive/` | Archived MINOR from `feature/review-panel` (merged to `main`). Carries 7.19.0 forward with only `PREVIEW_BUILD` updated; the host adds the Main Unit review panel (Findings and read-only Component tabs), numbered issue pins over the ad injected through the preview bridge, J/K/I/D triage, and turns the Findings page into a summary (D158). |
| `turbo-preview-7.19.0.html` | 745,359 | 7.19.0 | `preview/archive/` | Archived MINOR on `feature/findings-v2`. Carries 7.17.9 forward with `PREVIEW_BUILD` updated and the embedded structure-rule registry refreshed from `doc/layer-structure/rules.json` (D156); the host adds cross-size consistency checks, merged Findings issues with Must fix / Check / FYI, a size matrix and review marks (D155). To be rebased onto 7.18.0. |
| `turbo-preview-7.17.9.html` | 745,294 | 7.17.9 | `preview/archive/` | Archived PATCH. Carries 7.17.8 forward with only `PREVIEW_BUILD` updated; the companion renderer decodes still artwork once instead of every frame (frame-identical output), caps FFmpeg threads per stage (`TURBO_RENDER_THREADS`, default a quarter of the CPU threads), runs its subprocesses at lower priority (`TURBO_RENDER_NICENESS`, default 10), and encodes with libx264 preset `faster` instead of `medium` (D150). The app renders a package's CTV and OTT formats one after the other and cancels a replaced package's render, fixing the HTTP 429 failure of two-format packages introduced with the 7.17.8 render limit (D151). Cancelled renders stop their subprocesses immediately (SIGKILL) instead of after a 3 s grace that FFmpeg spent encoding (D150). |
| `turbo-preview-7.17.8.html` | 745,294 | 7.17.8 | `preview/archive/` | Archived PATCH. Carries 7.17.7 forward with only `PREVIEW_BUILD` updated; the companion renderer stops its subprocesses on every shutdown path, sweeps orphaned renders at startup, decodes artwork before encoding, stops stalled encodes and bounds concurrent renders (D149). |
| `turbo-preview-7.17.7.html` | 745,294 | 7.17.7 | `preview/archive/` | Archived PATCH. Carries 7.17.6 forward; the Dotter scroll rail sits 7px outside the retailer list and fades after scrolling, per the standard Dotter publish config (D147). |
| `turbo-preview-7.17.6.html` | 744,434 | 7.17.6 | `preview/archive/` | Archived PATCH. Carries 7.17.5 forward; single-product Dotter galleries hide navigation, retailer lists fill their frame, and the production scroll rail replaces the native scrollbar (D146). |
| `turbo-preview-7.17.5.html` | 741,340 | 7.17.5 | `preview/archive/` | Archived PATCH. Carries 7.17.4 forward; Dotter layout stays stable before and after feed data (D145). |
| `turbo-preview-7.17.4.html` | 748,809 | 7.17.4 | `preview/archive/` | Archived PATCH. Carries 7.17.3 forward; Dotter retailer data uses the authored frame, nested scroll wrapper, flex rows, production card attributes, and matching rating SVG structure (D144). |
| `turbo-preview-7.17.3.html` | 743,436 | 7.17.3 | `preview/archive/` | Archived PATCH. Carries 7.17.2 forward; Dotter token updates preserve authored inline text runs and dynamic ratings render from offer data, including empty-field handling (D143). |
| `turbo-preview-7.17.2.html` | 738,285 | 7.17.2 | `preview/archive/` | Archived patch. Carries 7.17.1 forward; Dotter feed normalization handles null ratings, missing current prices, legacy product images, and empty retailer offers, while compact Fit sizing follows rendered stage width (D142). |
| `turbo-preview-7.17.1.html` | 737,730 | 7.17.1 | `preview/archive/` | Archived patch. Child-derived group tops retain the mobile sibling video-flow delta; CTV/OTT sidecars under `__MACOSX` and filenames prefixed `._` are excluded from video checks (D139). Generic Dotter data overlays match retailer logo scale and CTA/card spacing across detected sizes (D141). |
| `turbo-preview-7.17.0.html` | 691,254 | 7.17.0 | `preview/archive/` | Archived minor. Compare circular progress and autoplay start paused and transfer to the selected ad size; Single view and D103 audio selection remain unchanged (D138). |
| `turbo-preview-7.16.21.html` | 685,968 | 7.16.21 | `preview/archive/` | Archived patch. Carries 7.16.20 forward with only `PREVIEW_BUILD` updated; host downgrades oversized teaser-logo findings only when every applicable first-view total is below 500,000 bytes and excludes peel logos from that rule (D137). |
| `turbo-preview-7.16.20.html` | 685,968 | 7.16.20 | `preview/archive/` | Archived patch. Carries 7.16.19 forward with only `PREVIEW_BUILD` updated; host first-view totals include selected images plus teaser logos and exclude video, poster, fonts, and CSS/JS (D136). |
| `turbo-preview-7.16.19.html` | 685,968 | 7.16.19 | `preview/archive/` | Archived patch. Adds per-size first-view summaries and direct inventory filter; the original poster-inclusive calculation is superseded by D136. |
| `turbo-preview-7.16.18.html` | 685,968 | 7.16.18 | `preview/archive/` | Archived patch. Package videos receive duration metadata; displayed sizes use decimal units and findings retain exact threshold bytes (D134). |
| `turbo-preview-7.16.17.html` | 685,968 | 7.16.17 | `preview/archive/` | Archived patch. Reuses initial ZIP bytes for map-asset extraction, avoiding a second full read during package loading (D133). |
| `turbo-preview-7.16.16.html` | 685,968 | 7.16.16 | `preview/archive/` | Archived patch. Defers visible-tab focus checks until browser focus restoration settles, preventing playback from remaining gated off (D132). |
| `turbo-preview-7.16.15.html` | 685,968 | 7.16.15 | `preview/archive/` | Archived patch. Replaces direct host playback access and top-document focus inspection with token-checked playback/focus messages; carries the renderer forward with the shared lifecycle change (D131). |
| `turbo-preview-7.16.14.html` | 686,959 | 7.16.14 | `preview/archive/` | Archived patch. Removes wildcard renderer CORS headers and validates render request origins; carries 7.16.13 forward with only the build identity updated (D130). |
| `turbo-preview-7.16.13.html` | 686,959 | 7.16.13 | Removed in `42d40d4` | Archived patch. Carries 7.16.12 forward; host CTV/OTT workflow state is isolated in `features/ctv-ott/use-ctv-ott-workflow.ts` (D129). |
| `turbo-preview-7.16.12.html` | 686,959 | 7.16.12 | Removed in `42d40d4` | Archived patch. Carries 7.16.11 forward; host teaser lifecycle is isolated in `features/teasers/use-teaser-workflow.ts` (D128). |
| `turbo-preview-7.16.11.html` | 686,959 | 7.16.11 | Removed in `42d40d4` | Historical patch. Carries 7.16.10 forward with only the build identity updated; host Overview, Findings, and Assets presentation is extracted into typed feature components (D127). |
| `turbo-preview-7.16.10.html` | 686,959 | 7.16.10 | Removed in `42d40d4` | Historical patch. Carries 7.16.9 forward with only the build identity updated; renderer startup now loads project `.env.local` settings even when launched directly. |
| `turbo-preview-7.16.9.html` | 686,958 | 7.16.9 | Removed in `42d40d4` | Historical patch. Carries 7.16.8 forward with only the build identity updated; feedback endpoints are separated into `scripts/feedback-service.mjs`, with behavior unchanged. |
| `turbo-preview-7.16.8.html` | 686,958 | 7.16.8 | Removed in `42d40d4` | Historical patch. Carries 7.16.7 forward with only the build identity updated; the companion renderer now bounds captured subprocess stderr. |
| `turbo-preview-7.16.7.html` | 686,958 | 7.16.7 | Removed in `42d40d4` | Historical patch. Carries the 7.16.6 renderer forward with only the build identity updated; host map bridge generation is separated from general document assembly. |
| `turbo-preview-7.16.6.html` | 686,958 | 7.16.6 | Removed in `42d40d4` | Historical patch. Carries the 7.16.5 renderer forward with only the build identity updated; host findings and asset review calculations are in a pure view-model module. |
| `turbo-preview-7.16.5.html` | 686,958 | 7.16.5 | Removed in `42d40d4` | Historical patch. Carries the 7.16.4 renderer forward with only the build identity updated; host analyzer logic is split into text, consistency, asset, and finding modules. |
| `turbo-preview-7.16.4.html` | 686,958 | 7.16.4 | Removed in `42d40d4` | Historical patch. Carries 7.16.3 renderer forward with only the build identity updated; host package types and the 600 MB limit are shared. |
| `turbo-preview-7.16.3.html` | 686,958 | 7.16.3 | Removed in `42d40d4` | Historical patch. Carries the 7.16.2 embedded renderer forward; host map popup placement accounts for popup width and rendered pin height. |
| `turbo-preview-7.16.2.html` | 686,958 | 7.16.2 | Removed in `42d40d4` | Historical patch. Teaser assets are extracted only after Teasers is opened (D117). |
| `turbo-preview-7.16.1.html` | 686,958 | 7.16.1 | Removed in `42d40d4` | Historical patch. QA Studio retains ZIP metadata and `export.json`; Preview owns expanded package assets (D116). |
| `turbo-preview-7.16.0.html` | 686,958 | 7.16.0 | Removed in `42d40d4` | Historical Set 2 minor baseline; see D107–D115. |
| `turbo-preview-7.15.10.html` | 686,959 | 7.15.10 | Removed in `42d40d4` | Retained patch. Carries the 7.15.9 renderer forward with updated build identity; host map setup uses `L.mapbox.styleLayer` for Streets v11 and resolves each location map's data feed (D106). |
| `turbo-preview-7.15.9.html` | 686,958 | 7.15.9 | Removed in `42d40d4` | Retained predecessor. Carries the 7.15.8 renderer forward with updated build identity; Mapbox tile failure handling is implemented in the QA Studio host. |
| `turbo-preview-7.15.8.html` | 686,958 | 7.15.8 | Removed in `42d40d4` | Retained patch. Carries 7.15.7 renderer forward with updated build identity; duration tolerance is implemented in the QA Studio host (D105). |
| `turbo-preview-7.15.7.html` | 686,958 | 7.15.7 | Removed in `42d40d4` | Retained patch. Centers all teaser cards in one parent and places lower sizes in D104 order. |
| `turbo-preview-7.15.6.html` | 686,958 | 7.15.6 | Removed in `42d40d4` | Retained patch. Compare audio is available for one selected ad size; all other sizes remain muted. |
| `turbo-preview-7.15.5.html` | 681,401 | 7.15.5 | Removed in `42d40d4` | Retained patch. Adds creative-wide video/package limits and AdEx escalation guidance. |
| `turbo-preview-7.15.4.html` | 681,401 | 7.15.4 | Removed in `42d40d4` | Retained patch. Inherits 7.15.3 renderer; Teasers follow Main Unit artboard order in a responsive bento layout. |
| `turbo-preview-7.15.3.html` | 681,401 | 7.15.3 | Removed in `42d40d4` | Current patch. Promotes creative destinations, groups review metrics, and exempts `video_ctvott.mp4` from the 2.5 MB rule (D101). |
| `turbo-preview-7.15.2.html` | 681,401 | 7.15.2 | Removed in `42d40d4` | Retained patch. Hides the technical workspace completion label while retaining package checks and Findings (D100). |
| `turbo-preview-7.15.1.html` | 681,401 | 7.15.1 | Removed in `42d40d4` | Retained patch. CTAs counts Desktop Expandable (`970x546`) CTA instances across tabs and slides; repeated groups in other sizes are excluded (D099). |
| `turbo-preview-7.15.0.html` | 681,401 | 7.15.0 | Removed in `42d40d4` | Retained MINOR release. Starts Main Unit in muted Compare with all sizes selected and names focused mode Single view (D098). |
| `turbo-preview-7.14.3.html` | 681,424 | 7.14.3 | Removed in `42d40d4` | Retained predecessor. Keeps Compare mute at workspace scope so Main Unit packages load normally (D097). |
| `turbo-preview-7.14.2.html` | 681,424 | 7.14.2 | Removed in `42d40d4` | Retained predecessor. Forces Compare-mode videos to mute while preserving the reviewer’s focused-Preview audio preference (D096). |
| `turbo-preview-7.14.1.html` | 680,777 | 7.14.1 | Removed in `42d40d4` | Retained predecessor. Keeps Teasers and CTV/OTT as distinct overview routes, makes Package Size open Assets, and validates documented CTV/OTT videos (D095). |
| `turbo-preview-7.14.0.html` | 680,779 | 7.14.0 | Removed in `42d40d4` | Retained predecessor. Based on confirmed 7.13.12; embedded renderer behavior is unchanged (D094). |
| `turbo-preview-7.13.12.html` | 680,780 | 7.13.12 | Removed in `42d40d4` | Retained previous release. Automatically selects feedback evidence, downloads the bundle locally, and links to manual Box upload; embedded renderer differs from 7.13.11 only by build identity (D093). |
| `turbo-preview-7.13.11.html` | 680,780 | 7.13.11 | Removed in `42d40d4` | Retained prior release. Adds progressive package-evidence levels in the QA Studio feedback host; embedded renderer differs from 7.13.10 only by build identity (D092). |
| `turbo-preview-7.13.10.html` | 679,914 | 7.13.10 | Removed in `42d40d4` | Retained prior release. Honors numbered `buttonN` CTA groups with one direct frame and documented `button-clientLogo` groups; generic decorative logos and map image buttons remain static (D091). |
| `turbo-preview-7.13.9.html` | 678,828 | 7.13.9 | Removed in `42d40d4` | Retained prior release. Centered playback glyphs, video-duration circular progress and 3-second default image autoplay (D090). |
| `turbo-preview-7.13.8.html` | 670,940 | 7.13.8 | Removed in `42d40d4` | Retained unchanged. Circular video play/pause, bottom-right sound overlay and sound retention on gallery wrap (D089). |
| `turbo-preview-7.13.7.html` | 665,498 | 7.13.7 | Removed in `42d40d4` | Retained unchanged. One authored circular progress glyph per selected content/component, preventing overlapping play/audio templates (D088). Inherits media lifecycle D087. |
| `turbo-preview-7.13.6.html` | 663,549 | 7.13.6 | Removed in `42d40d4` | Retained unchanged. Includes explicit progress visibility, authored circular control geometry and media lifecycle work (D083–D087). |
| `turbo-preview-7.13.5.html` | 644,031 | 7.13.5 | Removed in `42d40d4` | Previous release retained. CategoryGallery opens on its authored home cover and normalizes controller/render state to hide home tiles when a category slide is selected (D082). |
| `turbo-preview-7.13.4.html` | 642,319 | 7.13.4 | Removed in `42d40d4` | Retained predecessor. CategoryGallery uses separate category and nested slide navigation (D081); retains export-derived gallery dot radii. |
| `turbo-preview-7.13.3.html` | 632,725 | 7.13.3 | Removed in `42d40d4` | Retained predecessor. Dot radii derive from exported path bounds and corner radii, including the active 50% circle geometry (D080); retains QA-only CTA click behavior. |
| `turbo-preview-7.13.2.html` | 631,615 | 7.13.2 | Removed in `42d40d4` | Retained predecessor. Uses export-driven active/normal shapes and sizes; superseded for circle geometry by 7.13.3 (D079). |
| `turbo-preview-7.13.1.html` | 631,875 | 7.13.1 | Removed in `42d40d4` | Retained patch. Added CSS circle overrides for active/normal indicators; superseded by export-driven geometry in 7.13.2. |
| `turbo-preview-7.13.0.html` | 631,536 | 7.13.0 | Removed in `42d40d4` | Retained predecessor. Adds QA-only click/Enter behavior on recognized text CTAs; no package mutation or tracking (D077). |
| `turbo-preview-7.12.6.html` | 629,844 | 7.12.6 | Removed in `42d40d4` | Retained predecessor source for 7.13.0, including component-support updates. |
| `turbo-preview-7.12.5.html` | 620,409 | 7.12.5 | Removed in `42d40d4` | Retained prior build. Adds manual previous/next gallery arrow controls and directional slide-in transitions; no autoplay or circular progress interaction. |
| `turbo-preview-7.12.4.html` | 611,740 | 7.12.4 | Removed in `42d40d4` | Retained prior build and local-service health baseline. Production-aligned Leaflet/Mapbox location-map rendering is provided by the QA Studio host. |
| `turbo-preview-7.12.3.html` | 611,740 | 7.12.3 | Removed in `42d40d4` | Retained prior build. Direct Box feedback submission is provided by the QA Studio host and service. |
| `turbo-preview-7.11.2.html` through `turbo-preview-7.11.15.html` | Varies | Matching filename/build | Removed in `42d40d4` | Retained patch history, not app imports. The companion renderer changed across patches; do not infer behavior from HTML hashes alone. |

## Historical inventory snapshot (originally recorded through 7.11.2)

| Filename | Bytes | Declared build | Location | Unique implementation | Tests / scripts / documentation references |
|---|---:|---:|---|---|---|
| `turbo-preview-7.11.2.html` | 609,425 | 7.11.2 | Removed in `42d40d4` | Same embedded preview as 7.11.1 after normalizing build identity; historical CTV/OTT companion renderer | Historical build, no longer the current pointer |
| `turbo-preview-7.11.1.html` | 609,425 | 7.11.1 | Removed in `42d40d4` | Same embedded preview as 7.11.0-feedback after normalizing build identity; prior CTV renderer baseline | Historical build |
| `turbo-preview-7.11.0-feedback.html` | 609,434 | 7.11.0-feedback | Removed in `42d40d4` | Same renderer implementation as 7.11.1 after normalizing build identity; feedback capability is provided by QA Studio host | Historical feedback release; doc 19 |
| `turbo-preview-7.7.0.html` | 312,353 | 7.7.0 | Removed in `42d40d4` | Yes | Historical 7.7.0 baseline described by core docs; no direct path reader |
| `turbo-preview-7.7.1.html` | 319,627 | 7.7.1 | Removed in `42d40d4` | Yes | Preserved release; no direct path reader |
| `turbo-preview-7_7_1_3.html` | 350,344 | 7.7.1 | Removed in `42d40d4` | Yes | `doc/02-Technical-Spec.md`, `04-Decisions-Log.md`, `05-Docs-Maintenance.md`, `08-Screenshot-Capture-Tool.md`, `09-Screenshot-Capture-Analysis.md` |
| `turbo-preview-7.8.0.html` | 457,044 | 7.8.0 | Removed in `42d40d4` | Yes | Docs 02, 07, 09, 10, 11; `scripts/structure/embed*.mjs`; render-tree and validator tests |
| `turbo-preview-7.8.1.html` | 463,693 | 7.8.1 | Removed in `42d40d4` | No; same as 7.8.2 except `PREVIEW_BUILD` | Docs 11, 12; `scripts/structure/smoke-render-fix.mjs`; `tests/structure/render-tree-fix.test.mjs` |
| `turbo-preview-7.8.2.html` | 463,693 | 7.8.2 | Removed in `42d40d4` | No; same as 7.8.1 except `PREVIEW_BUILD` | `doc/04-Decisions-Log.md` |
| `turbo-preview-7.8.3.html` | 480,931 | 7.8.3 | Removed in `42d40d4` | Yes | `doc/04-Decisions-Log.md`, `doc/08-Screenshot-Capture-Tool.md` |
| `turbo-preview-7.8.4.html` | 494,921 | 7.8.4 | Removed in `42d40d4` | No; same as 7.8.5 except `PREVIEW_BUILD` | Docs 04, 05, 08, 14 |
| `turbo-preview-7.8.5.html` | 494,921 | 7.8.5 | Removed in `42d40d4` | No; same as 7.8.4 except `PREVIEW_BUILD` | No direct references |
| `turbo-preview-7.8.6.html` | 495,701 | 7.8.6 | Removed in `42d40d4` | Yes | `tests/structure/render-tree-fix.test.mjs` |
| `turbo-preview-7.8.14.html` | 501,992 | 7.8.14 | Removed in `42d40d4` | Yes | No direct filename/path reference |
| `turbo-preview-7.8.15.html` | 501,880 | 7.8.15 | Removed in `42d40d4` | No; same as 7.8.16 except `PREVIEW_BUILD` | `doc/04-Decisions-Log.md`, `doc/16-CTA-Warning-Investigation.md` |
| `turbo-preview-7.8.16.html` | 501,880 | 7.8.16 | Removed in `42d40d4` | No; same as 7.8.15 except `PREVIEW_BUILD` | `doc/17-CTA-QA-Correction-Plan.md` |
| `turbo-preview-7.8.17.html` | 503,845 | 7.8.17 | Removed in `42d40d4` | No; same as 7.8.18 except `PREVIEW_BUILD` | No direct filename/path reference |
| `turbo-preview-7.8.18.html` | 503,845 | 7.8.18 | Removed in `42d40d4` | No; same as 7.8.17 except `PREVIEW_BUILD` | No direct references |
| `turbo-preview-7.8.19.html` | 507,066 | 7.8.19 | Removed in `42d40d4` | Yes | Doc 17; `tests/screenshot/*`; render-tree-fix and superscript tests |
| `turbo-preview-7.9.0.html` | 584,202 | 7.9.0 | Removed in `42d40d4` | Yes | Preserved release; no direct references |
| `turbo-preview-7.9.1.html` | 599,842 | 7.9.1 | Removed in `42d40d4` | Yes | Preserved release; no direct references |
| `turbo-preview-7.9.2.html` | 600,672 | 7.9.1 | Removed in `42d40d4` | Yes | Preserved filename/tag mismatch; no direct references |
| `turbo-preview-7.9.3.html` | 600,691 | 7.9.1 | Removed in `42d40d4` | Yes | Preserved filename/tag mismatch; no direct references |
| `turbo-preview-7.9.4.html` | 605,698 | 7.9.1 | Removed in `42d40d4` | Yes | Preserved filename/tag mismatch; no direct references |
| `turbo-preview-7.9.5.html` | 607,239 | 7.9.1 | Removed in `42d40d4` | Yes | Preserved filename/tag mismatch; no direct references |
| `turbo-preview-7.9.6.html` | 607,268 | 7.9.1 | Removed in `42d40d4` | Yes | `tests/layout/layout-audit.test.mjs`; preserved filename/tag mismatch |
| `turbo-preview-7.9.7.html` | 607,576 | 7.9.7 | Removed in `42d40d4` | No; same as 7.9.8 except `PREVIEW_BUILD` | Paragraph-bounds and render-tree-fix tests |
| `turbo-preview-7.9.8.html` | 607,576 | 7.9.8 | Removed in `42d40d4` | No; same as 7.9.7 except `PREVIEW_BUILD` | Paragraph-bounds and ordinary-radius tests |
| `turbo-preview-7.9.9.html` | 607,566 | 7.9.9 | Removed in `42d40d4` | Yes | `doc/05-Docs-Maintenance.md`, ordinary-radius test, `scripts/verify-shape-radius-parity.mjs` |
| `turbo-preview-7.9.10.html` | 607,596 | 7.9.10 | Removed in `42d40d4` | Yes | `doc/05-Docs-Maintenance.md` |
| `turbo-preview-7.9.11.html` | 608,896 | 7.9.11 | Removed in `42d40d4` | Yes | `preview/current-preview.ts`; core docs; fixed-viewport, responsive and text-presentation tests |

## Exact `PREVIEW_BUILD`-only duplicate groups

- `7.8.1` and `7.8.2`
- `7.8.4` and `7.8.5`
- `7.8.15` and `7.8.16`
- `7.8.17` and `7.8.18`
- `7.9.7` and `7.9.8`
- `7.11.0-feedback` and `7.11.1`
- `7.11.1` and `7.11.2` (embedded HTML only; FFmpeg renderer differs)

The groups above were compared across the full file after normalizing only the build declaration.

## Cleanup disposition

- **Runtime and quick-comparison retained:** `preview/turbo-preview-7.24.2.html`, `preview/turbo-preview-7.24.1.html`, `preview/turbo-preview-7.24.0.html`, `preview/turbo-preview-7.23.2.html`, and `preview/current-preview.ts`. The pointer selects 7.24.3.
- **Archived after cleanup review (2026-12-09, after 7.24.3):** Builds 7.20.1, 7.21.0, 7.22.0, 7.23.0 and 7.23.1 were moved to `preview/archive/` with user approval, not deleted. None had runtime or test imports. 7.23.0 and 7.23.1 have identical HTML after normalizing `PREVIEW_BUILD`. 7.24.0 and 7.24.1 stay, because they belong to the uncommitted location-map work (D168).
- **Archived after cleanup review (2026-12-06, after 7.23.0):** Builds 7.17.9, 7.19.0 and 7.20.0 were moved to `preview/archive/` with user approval, not deleted. 7.19.0 and 7.20.0 are identical to 7.20.1 after normalizing `PREVIEW_BUILD`; none of the three had runtime or test imports.
- **Archived after cleanup review (2026-12-05, after 7.20.1):** Builds 7.17.7 and 7.17.8 were moved to `preview/archive/` with user approval, not deleted. Their HTML is identical to 7.17.9 after normalizing `PREVIEW_BUILD`, and they had no runtime or test imports.
- **Archived after cleanup review (2026-12-04, after 7.17.9):** Builds 7.17.5 and 7.17.6 were moved to `preview/archive/` with user approval, not deleted. They were outside the comparison window and had no runtime or test imports.
- **Archived after cleanup review (2026-12-03, after 7.17.7):** Builds 7.17.3 and 7.17.4 were moved to `preview/archive/` with user approval, not deleted. They were outside the comparison window and had no runtime or test imports.
- **Archived after cleanup review (2026-12-03):** Builds (7.16.19, 7.16.20, 7.16.21, 7.17.0, 7.17.1, 7.17.2) were moved to `preview/archive/` with user approval, not deleted. They had no runtime or test imports. 7.16.19–7.16.21 have identical HTML to 7.16.15–7.16.18 after normalizing `PREVIEW_BUILD`.
- **Archived after cleanup review:** `preview/turbo-preview-7.16.14.html` through `preview/turbo-preview-7.16.18.html` are now under `preview/archive/`.
- **Cleanup review (2026-11-29):** `preview/archive/turbo-preview-7.16.13.html` and `preview/archive/turbo-preview-7.16.12.html` are outside the current two-predecessor window and have no direct code or test imports. Builds 7.16.12, 7.16.13, and 7.16.14 have identical HTML after normalizing `PREVIEW_BUILD`; 7.16.12/13 were archived with approval and later removed in `42d40d4`; 7.16.14 was archived in a later review. Their version history remains documented.
- **Older patch files:** 7.16.14–7.17.6 are stored under `preview/archive/` and are not runtime imports; earlier builds were removed in `42d40d4`.
- **Archived:** 7.16.14 through 7.17.6 under `preview/archive/`.
- **Removed (2026-12-01, commit `42d40d4` "Cleanup of Archive and recent preview builds"):** every HTML build older than 7.16.14 was deleted from `preview/` and `preview/archive/`, including the 7.11.1 baseline, the duplicate baselines and the deletion candidates listed below. Rows marked "Removed in `42d40d4`" in the tables above are kept as version history; the files can be restored from Git history if needed. The same commit moved 7.16.14–7.16.18 to `preview/archive/`.
- **Duplicate baselines (removed in `42d40d4`):** 7.8.1/7.8.2, 7.8.15/7.8.16 and 7.9.7/7.9.8 were previously retained to distinguish release identities. Current regression tests read only the current build (D156).
- **Former deletion candidates:** `turbo-preview-7.8.5.html` and `turbo-preview-7.8.18.html` were removed in `42d40d4`. No deletion candidates are pending.

## Historical production bundle comparison (7.9.11 pointer change)

| Artifact | Before eager-glob cleanup | After explicit pointer | Reduction |
|---|---:|---:|---:|
| Main JavaScript (minified) | 15,016.96 kB | 1,002.60 kB | 14,014.36 kB (93.32%) |
| Main JavaScript (Vite gzip report) | 4,015.68 kB | 282.16 kB | 3,733.52 kB (92.97%) |

The post-change JavaScript contains one `preview.js loaded:` renderer marker. It contains 7.9.11 and none of the sampled historical identifiers 7.7.0, 7.8.0, 7.8.19, or 7.9.10.

## Historical validation record (7.9.11 pointer change)

- Live QA Studio iframe: `preview.js loaded: 7.9.11`; visible `#buildVersionTag`: `build 7.9.11`; bridge state: `ready`.
- Automated tests: 118 passed, 0 failed.
- TypeScript: passed.
- Lint: 0 errors, 11 warnings (existing image-optimization and unused-function findings; no new loader error).
- Production build: passed. Vite retained its standard chunk-size warning because the current 7.9.11 single-file renderer is still embedded.
- Runtime isolation: application code has no `import.meta.glob` and no `preview/archive` import.
- Historical renderer integrity: `preview/archive/turbo-preview-7.9.11.html` was not edited; SHA-256 after validation is `b49541bfc3c8beb0ae6f0dca438128453d3e3da63c90be543438f3a5292b0c3c`.

## Maintenance checklist

1. Ask the user to confirm the latest source; never infer it from filenames or an open browser.
2. Place the confirmed HTML directly in `preview/` and keep its declared build identity aligned.
3. Update `preview/current-preview.ts` and, for CTV/OTT patches, renderer health/version and structural tests.
4. Retain previous builds. Archive or delete only after the specific cleanup is approved; update direct historical readers and this inventory if locations change.
5. Verify pointer version, HTML `PREVIEW_BUILD`, QA Studio badge, renderer health build, tests, production build, and bundle size. Update the [consolidated CTV/OTT spec](CTV-OTT-Consolidated-Spec.md) when rendering behavior changes.

## 7.12.2

The 7.12.2 preview keeps reconstructed canvas tabs interactive and exposes the pointer cursor on the full tab target. Renderer behavior otherwise inherits 7.12.1. It is the user-confirmed source for 7.12.3.

## 7.12.3

Current QA Studio pointer and companion local service use 7.12.3. The embedded preview differs from 7.12.2 only by `PREVIEW_BUILD`. The host action now reads **Submit Feedback** and sends the in-memory debug ZIP to the local service, which performs authenticated upload to the configured Box folder. Prior builds are retained pending user review.


## 7.12.4

Current QA Studio pointer and companion local service use 7.12.4. The embedded preview inherits 7.12.3; the host map adapter uses Mapbox.js 3.3.1 (Leaflet), Mapbox Streets v11 512px raster tiles with `zoomOffset: -1` at map zoom 12 (tile URL zoom 11), production-sized popup geometry and popup-pane stacking above markers. The requested visible popup pointer attaches flush to the bottom-left corner and aligns above the pin using its rendered height. Previous builds are retained.

## 7.12.5

Adds manual gallery navigation through authored left/right or previous/next arrow groups within the selected tab gallery. Arrow activation changes the selected slide across included artboards, wraps at either end, and animates the incoming slide with a brief directional offset. The transition respects reduced-motion preferences. Autoplay and circular progress behavior remain outside this change. The 7.12.4 build is retained as the rollback point.

The current build's transition follow-up uses a 500ms ease-out motion to match the production gallery's short horizontal slide feel. The change remains in 7.12.5 as requested; no new build number was created.

The arrow contract is shared across the supported direct-slide gallery families (`rmGallery`, `colorPickerGallery`, `hotspotGallery`, and `staticProductGallery`). Other arrow-bearing component families remain static until their component-specific state models are verified; they are not routed through the global gallery slide state.

## 7.13.6

Historical source: `preview/archive/turbo-preview-7.13.6.html`. slideProgress and its progressBar/circularBar groups require explicit enabled visibility, overriding their dot marker (D083). Other controls retain existing visibility rules.

7.13.6 follow-up (D084): circularBar rendering now reads authored stroke styling and no-effects icon bounds. Validated against 19 sample archives and the live loaded artboard; no creative-specific runtime overrides.

## 7.15.5

Based on 7.15.4; adds creative-wide combined video budget (500 MB), ZIP upload limit (600 MB), all-video duration validation and AdEx escalation guidance. Embedded rendering behavior is unchanged. Companion CTV/OTT renderer validation updated; its historical HTML profile is retained.

## 7.15.6

Based on 7.15.5; scopes audio selection to an ad-size group. Compare starts muted. Unmuting one size makes only that size audible; muting it silences all sizes. The selection persists across video surface replacement and Compare/Single mode changes.

## 7.15.7

Based on user-confirmed 7.15.6. QA Studio wraps every available teaser card in one max-width parent centered in the window. The two 970×250 cards stay centered; the lower mosaic contains 160×600, 300×600, 300×250, and mobile instream in that order when present. 728×90 follows the mosaic and 320×50 follows 728×90; both align to the parent's left edge. Missing formats and empty groups are omitted. Same-build follow-ups preserve stage dimensions, scroll the gallery horizontally on narrower windows, and keep one generation-status banner below Mobile In-stream as it changes from rendering to ready. Mobile instream keeps its established 0.5× presentation viewport. The embedded renderer is carried forward with only `PREVIEW_BUILD` updated because these layout changes are in the QA Studio host.

## 7.15.8

Based on user-confirmed 7.15.7. Adds a 0.05-second allowance to the shared 30-second warning and 270-second error thresholds to absorb normal container timestamp/frame rounding. The embedded renderer is carried forward with only `PREVIEW_BUILD` updated; duration validation is implemented in the QA Studio host.


## 7.15.9

Patch based on user-confirmed 7.15.8. Preserves the original Streets v11 tile URL. The QA Studio host now registers Leaflet tile-error handling before requests start and shows the map fallback when all tiles fail, including when Leaflet's layer-level `load` event fires after failed requests. A diagnostic request from the active localhost origin received HTTP 401 `Not Authorized - Invalid Token` for both the original v11 URL and the attempted v12 URL; rendering tiles therefore also requires a valid configured `VITE_MAPBOX_ACCESS_TOKEN`. The embedded renderer is carried forward with only `PREVIEW_BUILD` updated.

## 7.15.10

Patch based on 7.15.9. The host map adapter loads Streets v11 through Mapbox.js `L.mapbox.styleLayer` using the production style URL, with 512px tiles and the existing `zoomOffset: -1`. Each map receives the feed referenced by its data marker when multiple `data.json` files are present. A single-feed package remains supported; an ambiguous multi-feed package renders its no-data state rather than using an unrelated first feed. The embedded renderer is carried forward with only `PREVIEW_BUILD` updated. See D106 for evidence and validation status.

## 7.16.0

Minor release approved by the user as an explicit exception to capability-based semver criteria. QA Studio's ZIP reader lives in `features/package-loading/read-package.ts`; package review preparation lives in `features/package-workflow/`; teaser disclaimer, layout, and media preparation live in `features/teasers/`; iframe document assembly and host message handling live in `features/preview-bridge/`; CTV/OTT format detection and renderer requests live in `features/ctv-ott/`; feedback catalog, form state, dialog UI, bundle assembly, and submission logic live in `features/feedback/`. Package UI state and workflow handoffs remain in `app/page.tsx`. Package and preview behavior are intended to remain unchanged. The embedded renderer is carried forward from 7.15.10 with only `PREVIEW_BUILD` updated. See D107–D115.

## 7.16.9

Patch based on confirmed 7.16.8. The companion service moves feedback request parsing, validation, Notion operations, and Box uploads into `scripts/feedback-service.mjs`; the renderer retains its health and FFmpeg render routes. Endpoint contracts and preview behavior are preserved. The HTML is copied forward with only `PREVIEW_BUILD` changed. See D125.

## 7.16.10

Patch based on confirmed 7.16.9. A shared environment loader is called by both `scripts/preview-stack.mjs` and `scripts/ctv-ott-renderer.mjs`, so the renderer gets `.env.local` values when launched directly as well as through the app stack. Existing process environment values keep precedence. Preview behavior is unchanged. See D126.

## 7.16.11

Patch based on confirmed 7.16.10. Overview, Findings, and Assets presentation is extracted from `app/page.tsx` into typed feature components. Shared host state and navigation remain in the page; existing interactions are preserved. The embedded renderer differs from 7.16.10 only by its build identity. See D127.

## 7.16.13

Patch based on confirmed 7.16.12. The CTV/OTT feature hook owns preview render state, retry behavior, stale-request rejection, and generated video URL cleanup. The page retains UI composition and package workflow handoffs. The embedded renderer differs from 7.16.12 only by its build identity. See D129.

## 7.16.14

Patch based on confirmed 7.16.13. The renderer removes wildcard CORS response headers and validates `/render` request origins against the configured app origin or explicit local development origins. The embedded HTML is carried forward with only `PREVIEW_BUILD` updated.

## 7.16.16

Patch based on confirmed 7.16.15. Visible-tab focus checks are deferred until browser focus restoration settles; focus loss when the document becomes hidden is still reported immediately. The existing playback lifecycle and pause/restore behavior are unchanged. See D132.

## 7.16.18

Patch based on confirmed 7.16.17. Package loading extracts videos one at a time to read browser media duration metadata; unsupported or unreadable durations remain surfaced as unavailable. The existing 2.5 MiB uncompressed-size threshold and CTV/OTT exemption are unchanged; displayed file sizes use decimal units to align with Finder, and exact byte counts remain in findings. The embedded renderer differs from 7.16.17 only by its `PREVIEW_BUILD` identity. See D134.

## 7.16.19

Patch based on confirmed 7.16.18. The QA Studio host adds a per-ad-size first-view estimate summary and a direct inventory filter. Poster images and teaser logos count toward the strict 500,000-byte budget; video is separate. Generated posters are checked for JPG/JPEG format and a 30,000-byte maximum. CSS/JS may include framework bytes, so totals remain estimates and potential overages request production loading review. The embedded renderer differs from 7.16.18 only by its `PREVIEW_BUILD` identity. See D135.

## 7.16.20

Patch based on confirmed 7.16.19. The Assets host first-view total is corrected to selected images plus teaser-logo files; video, poster, fonts, CSS/JS, and peel logos are excluded. Font and CSS/JS candidates are reported separately. Desktop Expandable sizes reuse the resolved `970x546` first-tab image set when available; other artboards retain their own selection. The embedded renderer differs from 7.16.19 only by its `PREVIEW_BUILD` identity. See D136.

## 7.16.17

Patch based on confirmed 7.16.16. Initial map-asset extraction reuses the ZIP byte view already loaded during package ingestion, avoiding another full-file read. Teaser and feedback extractions remain on-demand. The embedded renderer differs from 7.16.16 only by its `PREVIEW_BUILD` identity. See D133.

## 7.16.15

Patch based on confirmed 7.16.14. The host and embedded preview relay workspace playback and browser-focus state through token-checked messages, removing direct host document/API access and top-document focus inspection. No iframe sandbox is added.

## 7.16.12

Patch based on confirmed 7.16.11. The Teasers hook owns lazy extraction of teaser assets, object-URL lifecycle, and generated mobile-instream preview coordination. The page retains package loading and workspace navigation. The embedded renderer differs from 7.16.11 only by its build identity. See D128.
