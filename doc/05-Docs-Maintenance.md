# 05 — Docs Maintenance — Turbo Export Preview

> **Current release: 7.17.1** — `preview/turbo-preview-7.17.1.html`. Mobile sibling-flow positioning, CTV/OTT macOS metadata filtering, and bounded render deadlines are recorded in D139–D140.

> **Current release note:** QA Studio points to PATCH 7.17.1, based on 7.17.0. Child-derived mobile group positions keep the single sibling video-flow delta. CTV/OTT discovery ignores `__MACOSX` entries and `._` sidecars across assets, preserves real-video validation, and terminates stalled render operations after 10 minutes (D139–D140).

> **7.11.0-feedback note:** the user explicitly selected this named feature-build label and confirmed 7.10.3 as its source. QA Studio's host-level feedback bundle contract is documented in `19-Feedback-Debug-Bundle.md`; the embedded renderer is otherwise unchanged from that confirmed source.

**Doc version:** 1.9.25
**Reflects build:** `preview/turbo-preview-7.17.1.html` @ **v7.17.1** (current); historical baselines are described below.
**Last updated:** 2026-12-01
**Status:** ⚠️ Reconstructed baseline — see `04-Decisions-Log.md` § D000. This doc defines the maintenance process going forward; it did not exist previously in a recoverable form.

**Historical screenshot release:** `preview/archive/turbo-preview-7.9.11.html`. The main sections below preserve the 7.7.0 baseline; the screenshot addenda and dedicated capture documents describe that historical release.

---

## 1. Purpose

This is the process doc. It defines:
1. How the current QA Studio build and its embedded preview artifact are versioned together; the legacy standalone source record is historical.
2. Which of `01-PRD.md` / `02-Technical-Spec.md` / `03-UI-UX-Guidelines.md` / `04-Decisions-Log.md` must be touched for a given change, so docs don't drift from code the way they had (silently, with no doc trail at all) before this reconstruction.
3. The drift-check procedure to run **before** making any change to the tool.

## 2. Versioning policy (Semantic Versioning)

The active QA Studio release uses `MAJOR.MINOR.PATCH` for the versioned preview artifact selected by the host pointer. The root app shell and preview source travel together as one release; the historical standalone source record is not a separate active line.

- **MAJOR** — breaking change to the input format expected (e.g. a new required `export.json` shape), removal of a previously-supported artboard/tab/gallery convention, or a rewrite of the rendering pipeline that changes visual output for existing packages in a way QA must re-baseline against.
- **MINOR** — new capability, backward compatible (e.g. ISI panel rendering, vertical nav support, Compare mode, the v7.6.0 kerning QC layer and control-panel redesign). Every "new capability" row in the Tech Spec §5 matrix is a MINOR bump at minimum.
- **PATCH** — bug fix with no new capability (e.g. D005's float-color fix, D006's single-line heuristic fix, D020–D022's layout fixes).

When one release bundles more than one change type, use the highest required increment: a backward-compatible capability plus bug fixes is a **MINOR** release, not a PATCH release.

**Note on v7.6.0:** this build was initially drafted and tagged as a MAJOR jump (`8.0.0`), on the reasoning that it combined a new QC subsystem with a full UI redesign. On review against the MAJOR criteria above, neither qualified — the kerning QC layer is new tooling around the existing, unchanged D031 text-sync algorithm, and the UI redesign is chrome-only; the per-artboard creative-rendering engine (`parseExport` / `collectRenderablesWithSelection` / `paintArtboard`) is untouched. The file was renamed and re-tagged to `7.6.0` (MINOR) before this update. See `04-Decisions-Log.md` D037/D038.

### 2.1 The `PREVIEW_BUILD` constant

`PREVIEW_BUILD` in the code **must always equal the current semver of that file**, e.g. `"7.7.0"`. No date-stamps, no free-text suffixes (the pre-baseline tags `2026.08.14-nav-label-fix.3` and `2026.08.15-text-render-fix.4` are the pattern being retired — see D001). If you need to record *what* a build fixed and *when*, that's what the Decisions Log is for — don't encode it into the version string.

- The root `index.html` is the Vite QA Studio shell and does not reference `preview.js`. The active preview artifact is selected only through `preview/current-preview.ts`.

### 2.2 QA Studio current-preview pointer

`preview/current-preview.ts` is the only runtime release pointer. Promoting a build requires changing only that file's static import, `version`, and `path` fields together, after the user confirms the latest source. The imported HTML must remain directly under `preview/`. Superseded HTML may remain there or in `preview/archive/` as recorded in the inventory; do not move or delete it without approval. Never replace the pointer with a wildcard or eager glob. Update `18-Preview-Build-Inventory.md` whenever a build changes location or status.

### 2.3 Current versions (as of this baseline)

| File | Line | Version | Notes |
|---|---|---|---|
| `preview/turbo-preview-7.17.1.html` | Turbo Preview Artifact | **7.17.1** | Current PATCH: child-derived mobile group tops retain the sibling video-flow delta, and CTV/OTT video discovery excludes macOS metadata sidecars (D139). |
| `preview/turbo-preview-7.17.0.html` | Turbo Preview Artifact | **7.17.0** | Retained MINOR: Compare circular progress and autoplay are paused by default and owned by one selected ad size; Single view remains unchanged (D138). |
| `preview/turbo-preview-7.16.21.html` | Turbo Preview Artifact | **7.16.21** | Retained patch: oversized teaser-logo findings are warnings only when every applicable first-view total is below 500,000 bytes (D137). |
| `preview/turbo-preview-7.16.20.html` | Turbo Preview Artifact | **7.16.20** | Retained patch: first-view totals include selected images plus teaser logos; video, poster, fonts, and CSS/JS are excluded (D136). |
| `preview/turbo-preview-7.16.19.html` | Turbo Preview Artifact | **7.16.19** | Retained patch: per-size first-view summaries and direct inventory filter; original poster-inclusive calculation is superseded by D136. |
| `preview/turbo-preview-7.16.18.html` | Turbo Preview Artifact | **7.16.18** | Retained patch: package videos receive duration metadata and size findings report exact byte limits (D134). |
| `preview/turbo-preview-7.16.17.html` | Turbo Preview Artifact | **7.16.17** | Retained patch: map assets are selectively extracted from the ZIP buffer already loaded during ingestion (D133). |
| `preview/turbo-preview-7.16.16.html` | Turbo Preview Artifact | **7.16.16** | Retained patch: visible-tab focus restoration is rechecked before resuming the existing playback lifecycle (D132). |
| `preview/turbo-preview-7.16.15.html` | Turbo Preview Artifact | **7.16.15** | Retained patch: playback and browser-focus state are relayed through the token-checked preview bridge (D131). |
| `preview/turbo-preview-7.16.14.html` | Turbo Preview Artifact | **7.16.14** | Retained patch: renderer origin validation (D130). |
| `preview/archive/turbo-preview-7.16.13.html` | Turbo Preview Artifact | **7.16.13** | Archived patch: CTV/OTT render state, retry, stale-request handling, and object-URL cleanup are in `features/ctv-ott/use-ctv-ott-workflow.ts`; embedded renderer is unchanged. |
| `preview/archive/turbo-preview-7.16.12.html` | Turbo Preview Artifact | **7.16.12** | Archived patch: teaser loading, generated-frame coordination, and object-URL cleanup are in `features/teasers/use-teaser-workflow.ts`; embedded renderer is unchanged. |
| `preview/archive/turbo-preview-7.16.11.html` | Turbo Preview Artifact | **7.16.11** | Historical patch: Overview, Findings, and Assets presentation is extracted into typed feature components; embedded renderer is unchanged. |
| `preview/archive/turbo-preview-7.16.10.html` | Turbo Preview Artifact | **7.16.10** | Historical patch: renderer startup loads the project's `.env.local` even when launched without the app stack wrapper. |
| `preview/archive/turbo-preview-7.16.9.html` | Turbo Preview Artifact | **7.16.9** | Historical patch: feedback route parsing and Notion/Box integrations are isolated in `scripts/feedback-service.mjs`; endpoint behavior is preserved. |
| `preview/archive/turbo-preview-7.16.8.html` | Turbo Preview Artifact | **7.16.8** | Historical patch: local CTV/OTT renderer bounds captured stderr so verbose FFmpeg output cannot exhaust the process string limit. |
| `preview/archive/turbo-preview-7.16.0.html` | Turbo Preview Artifact | **7.16.0** | Historical stable minor baseline for the host architecture refactor (D107–D115). |
| `preview/archive/turbo-preview-7.16.7.html` | Turbo Preview Artifact | **7.16.7** | Historical patch: map bridge generation separated from general document assembly; no intended workflow change. |
| `preview/archive/turbo-preview-7.16.6.html` | Turbo Preview Artifact | **7.16.6** | Historical patch: findings and asset review calculations extracted behind the existing UI state contract. |
| `preview/archive/turbo-preview-7.16.5.html` | Turbo Preview Artifact | **7.16.5** | Historical patch: analyzer text, consistency, and asset domains extracted behind the stable analyzer contract. |
| `preview/archive/turbo-preview-7.16.3.html` | Turbo Preview Artifact | **7.16.3** | Historical patch: host map popup position accounts for popup width and rendered pin height. |
| `preview/archive/turbo-preview-7.16.2.html` | Turbo Preview Artifact | **7.16.2** | Historical patch: Teaser media is extracted on demand (D117). |
| `preview/archive/turbo-preview-7.16.1.html` | Turbo Preview Artifact | **7.16.1** | Historical patch: package assets are expanded only in Preview (D116). |
| `preview/archive/turbo-preview-7.15.10.html` | Turbo Preview Artifact | **7.15.10** | Retained patch: host map setup uses Mapbox.js Streets styleLayer and resolves location feeds per map (D106). |
| `preview/archive/turbo-preview-7.15.9.html` | Turbo Preview Artifact | **7.15.9** | Retained patch: host map tile failure handling. |
| `preview/archive/turbo-preview-7.15.8.html` | Turbo Preview Artifact | **7.15.8** | Retained patch: nominal video durations allow timestamp/frame rounding (D105). |
| `preview/archive/turbo-preview-7.15.7.html` | Turbo Preview Artifact | **7.15.7** | Retained patch: teaser cards share a centered parent and follow D104. |
| `preview/archive/turbo-preview-7.15.6.html` | Turbo Preview Artifact | **7.15.6** | Retained patch: Compare audio can be explicitly enabled for one ad size at a time (D103). |
| `preview/archive/turbo-preview-7.15.5.html` | Turbo Preview Artifact | **7.15.5** | Retained patch: creative-wide video/package limits and AdEx escalation guidance. |
| `preview/turbo-preview-7.15.3.html` | Turbo Preview Artifact | **7.15.3** | Retained patch: promotes creative destinations, groups review metrics, and exempts `video_ctvott.mp4` from the 2.5 MB rule (D101). |
| `preview/turbo-preview-7.15.2.html` | Turbo Preview Artifact | **7.15.2** | Retained patch: hides the technical analysis-complete label while retaining all package checks and findings (D100). |
| `preview/turbo-preview-7.15.1.html` | Turbo Preview Artifact | **7.15.1** | Retained patch: CTAs are counted across Desktop Expandable tabs and slides only, excluding repeated groups in other ad sizes (D099). |
| `preview/turbo-preview-7.15.0.html` | Turbo Preview Artifact | **7.15.0** | Retained MINOR release: Compare is the Main Unit default, focused mode is called Single view, and Overview metrics route clearly into package review (D098). |
| `preview/turbo-preview-7.13.4.html` | Turbo Preview Artifact | **7.13.4** | Current patch: categoryGallery home, category, and nested slide navigation follows the authored state hierarchy and controls (D081). |
| `preview/turbo-preview-7.13.3.html` | Turbo Preview Artifact | **7.13.3** | Retained predecessor: derives gallery dot radius from exported shape bounds and corner radii, including the active 50% circle geometry (D080); retains the QA-only CTA click test. |
| `preview/turbo-preview-7.13.2.html` | Turbo Preview Artifact | **7.13.2** | Retained predecessor. Uses export-driven active/normal shapes and sizes, but did not interpret the PSD CSS 50% circle geometry (D079). |
| `preview/turbo-preview-7.13.1.html` | Turbo Preview Artifact | **7.13.1** | Retained predecessor. Added a CSS circle override for gallery indicators (D078); superseded by export-driven geometry in 7.13.2. |
| `preview/turbo-preview-7.13.0.html` | Turbo Preview Artifact | **7.13.0** | Retained minor: QA-only click/Enter behavior for recognized text CTAs opens the default VDX destination in a new tab; no package mutation or tracking (D077). |
| `preview/turbo-preview-7.9.11.html` | Turbo Preview Artifact | **7.9.11** | Historical patch: production-parity branch-level vertical reflow after responsive full-width video. Applies one rounded video-height delta to qualifying direct sibling branches while preserving descendant spacing and unrelated structures (D068/TR-011). |
| `preview/archive/turbo-preview-7.9.10.html` | Turbo Preview Artifact | **7.9.10** | Previous patch: global 375×622 correction for responsive ISI, anchored video/circular controls, selected-artboard state controls, and production 3.13.8-0 text-candidate parity. Its preserve-all-y vertical clause is superseded by D068. |
| `preview/archive/turbo-preview-7.9.9.html` | Turbo Preview Artifact | **7.9.9** | Current patch: ordinary shape collection uses the existing authored-corner-radius helper. Live Tryngolza production confirms a 14px rounded rectangle where the preview incorrectly painted a circle. Text rendering is identical to restored 7.9.8. |
| Legacy standalone source (`index.html` + `preview.js`) | Standalone | **1.0.0** | Historical baseline only; `preview.js` is not present in this workspace and the root `index.html` is now the QA Studio shell. |
| `turbo_preview_artifact_5.html` | Turbo Preview Artifact | **superseded / deprecated** | Do not assign a fabricated precise predecessor number — see D001 |
| `turbo_preview_artifact_7_7_0.html` | Turbo Preview Artifact | **7.7.0** | Historical baseline. Reconciles always-on text disclosure and registration marks, and formally releases the mobile-instream Fit/1× capability (D040–D044; D045 withheld pending evidence). |
| `turbo_preview_artifact_7_6_2.html` | Turbo Preview Artifact | **7.6.2 baseline** | Preserved review input. Its unlogged changes are not retroactively assigned to 7.6.1 or reconstructed without evidence. |
| `turbo_preview_artifact_7_6_1.html` | Turbo Preview Artifact | **7.6.1 baseline** | Preserved source only; its release contents and rationale are unrecoverable and must not be fabricated (same evidence rule as D001). |
| `turbo_preview_artifact_7_6_0.html` | Turbo Preview Artifact | **7.6.0 baseline** | Preserved kerning-QC and control-panel/compare-layout baseline (D037, D038). |
| `turbo_preview_artifact_7_5_6.html` | Turbo Preview Artifact | **7.5.6 baseline** | Preserved blank-paragraph-preservation baseline (D036). |
| `turbo_preview_artifact_7_5_5.html` | Turbo Preview Artifact | **7.5.5 baseline** | Preserved all-sizes-toggle baseline (D035). |
| `turbo_preview_artifact_7_5_4.html` | Turbo Preview Artifact | **7.5.4 baseline** | Preserved mute-control baseline (D034). |
| `turbo_preview_artifact_7_5_3.html` | Turbo Preview Artifact | **7.5.3 baseline** | Preserved SVG progress-control baseline (D033). |
| `turbo_preview_artifact_7_5_2.html` | Turbo Preview Artifact | **7.5.2 baseline** | Preserved circular-control baseline (D032). |
| `turbo_preview_artifact_7_5_1.html` | Turbo Preview Artifact | **7.5.1 baseline** | Preserved text-parity baseline (D031). |
| `turbo_preview_artifact_7_5_0_8.html` | Turbo Preview Artifact | **7.5.0 baseline** | Preserved pre-fix baseline with a non-canonical filename; do not treat it as the current release. |

### 2.4 This doc set's own version

The five docs are versioned together as a bundle, independent of the code's version: currently **1.9.22**. Bump the bundle's `Doc version` header on every doc that changes in a given update, even if only one doc's content actually changed — keeps all five headers auditable against the same timeline.

## 3. Change-type → doc-update table

Run this **every time** before merging a change to the current preview artifact or its host integration:

| Change type | 04 Decisions Log | 01 PRD | 02 Technical Spec | 03 UI/UX Guidelines |
|---|:---:|:---:|:---:|:---:|
| Bug fix (no behavior/capability change visible to the user) | **Always** — new `D0XX` entry with rationale + evidence | No | Update §5 matrix if it closes a "known gap" cell; update §8 open issues | No |
| New feature / capability | **Always** | Yes — update §6 parity table, and §3/§4 if it changes a product line's description | Yes — new §4.x subsection if it's pipeline-level, update §5 matrix, update §6 constants if new ones introduced | Yes — new state/control needs a §4–§6 entry |
| Visual/UI-only change (styling, layout, copy) | **Always** (short entry acceptable) | No, unless it changes a stated requirement (e.g. touching the "nothing is uploaded" copy) | No, unless it's structural (e.g. D020/D021-style layout/stacking fixes belong here) | **Always** |
| Version/build tag correction only (like D001) | **Always** | No | Update §2 current-versions table | No |
| New engine-shared-vs-duplicated architecture decision | **Always** | Update §4/§6 if it changes which line has which capability | **Always** — this is what §7 is for | No |
| Docs-only correction (typo, drift found during a check) | Optional (only if it reveals a real prior gap) | Update the header `Reflects build:` line | Update the header `Reflects build:` line | Update the header `Reflects build:` line |

**Rule of thumb:** if you're not sure, update the Decisions Log — it's cheap, append-only, and it's what makes the next drift-check possible. The PRD/Spec/Guidelines only need touching when the change actually alters user-facing capability, architecture, or design system, not for every fix.

## 4. Drift-check procedure (run before starting any new change)

1. **Compare build tags.** For the artifact being changed, check `PREVIEW_BUILD` and compare it against `preview/current-preview.ts`, this inventory, and each current doc's `Reflects build:` header. If they don't match, stop and reconcile before proceeding.
2. **Spot-check structural drift.** Grep for the feature markers in `02-Technical-Spec.md` §5/§6 (e.g. `rgbChannels`, `isVerticalNav`, `cp-isi`, `scaleTextStyle`, `ResizeObserver`, `scanPackageKerningRisks`) against the actual file. If a marker's presence/absence doesn't match the matrix, the Tech Spec is stale — fix the matrix as part of your change, not as a separate cleanup later.
3. **Only then** make the code change.
4. **Before merging**, apply the §3 table for what you just did.

## 5. Known standing debt (tracked here so it isn't lost again)

- The previous three-file renderer-duplication finding described historical source files that are not active in this workspace. Current architecture follow-ups are listed in Technical Spec §7 and should be handled as versioned, tested patch sets.
- Current application tests live under `tests/`; retain and extend them when extracting package, analyzer, or preview-bridge responsibilities.


## Historical screenshot source maintenance addendum — 7.8.4

The 7.8.4 capture implementation was `preview/archive/turbo-preview-7.8.4.html`, embedded by `app/page.tsx` at that time. The original imported `preview/archive/turbo-preview-7_7_1_3.html` remains preserved. The historical table above is not evidence of a reconstructed intervening release history. The current source is listed in the release table above.

Maintain `08-Screenshot-Capture-Tool.md` for requirements, UI flow, output schema, implementation boundaries, and capture limits; maintain `09-Screenshot-Capture-Analysis.md` for source evidence, technology assessment, and validation limitations; maintain `14-CSM-Review-PDF.md` for review-PDF coverage and CSM workflow. Capture changes must also update the corresponding PRD/spec/UI addenda and Decisions Log. Before switching the app import, verify the source tag, bridge token, visible engine label, and exported report version together.

### Media lifecycle maintenance — D087

Edit `lib/preview-media.js`, then run `node scripts/structure/embed-media-lifecycle.mjs` to synchronize the standalone current HTML. Run `tests/structure/preview-playback.test.mjs`; it verifies the embedded copy and lifecycle behaviors. Native picture checks must include browser focus/visibility loss and screenshots, not only play-state flags. Report when automation simulates lifecycle signals instead of switching native browser tabs. Audible autoplay remains subject to browser permission and must have an explicit user recovery.

### 7.13.7 promotion — D088

Current pointer, badge assertions and relevant current-build media/gallery/control tests follow 7.13.7. Preserve 7.13.6 as retained history. Circular progress tests must exercise multiple enabled icon templates, a single-template control, image/video content, separate component scopes and missing/hidden alternatives. Real-package checks should include Tonmya and packages with both play and audio templates.
