# First-View Validation Rule Book

**Version:** 1.0  
**Source:** [Google Chrome Heavy Ad](https://wiki.exponential.com/spaces/VDXStudioTurbo/pages/395007698/Google+Chrome+Heavy+Ad)  
**Source last updated:** 2026-05-29  
**Scope:** First-view validation for VDX/Chrome-heavy-ad creatives

## 1. Purpose

This rule book defines the checks required to validate a creative's first-view experience before release. It covers initial asset weight, video, poster and teaser-logo limits, loading behavior, rollover states, mobile Appsnack teaser assets, and related implementation requirements.

## 2. Validation scope and counting boundary

### 2.1 QA Studio first-view total

The displayed first-view total must be **strictly less than 500,000 bytes (500 KB)**:

- Include selected first-view images and the teaser logo.
- Exclude primary and secondary video, the video poster, fonts, CSS/JS candidates, and the peel logo.
- Report fonts and CSS/JS candidates separately from the total.
- A poster may be absent from the ZIP; report it as unavailable and validate it separately only when a packaged file is available. Production confirms backend generation for the Natera fixture.
- Do not infer a poster's byte size when it is absent from the ZIP.

### 2.2 Ad-size/package interpretation

- Calculate each supported artboard/ad size independently; never add different sizes together.
- For the documented Desktop Expandable sizes (`970x546`, `970x250`, `300x600`, `300x250`, `160x600`, `728x90`), use the `970x546` first-tab image set for every size when that reference artboard has resolved first-tab images. This reproduces the supplied Natera production report's shared four-image selection.
- If `970x546` is absent or has no resolved first-tab images, retain the existing per-artboard first-tab image selection instead of substituting an empty set.
- Other artboards, including `428x622` and `mobile-instream`, retain their own per-artboard first-tab selection.
- If an image or teaser logo is shared by sizes, count it once in each size where it is selected.
- The Natera payload directly confirms the same four images per Desktop Expandable size. Applying the reference-artboard selection to other packages with these sizes is the reusable implementation rule; behavior for other ad types is not inferred from that evidence.

## 3. Required validation rules

| ID | Rule | Pass condition | Severity |
|---|---|---|---|
| FV-001 | First-view total | Selected first-view images plus teaser logo are `< 500,000 bytes` | Blocker |
| FV-002 | Video and poster accounting | Video and poster are excluded from FV-001 and reported separately; do not infer poster origin from ZIP absence | Required |
| FV-003 | Teaser-logo inclusion | Teaser logo is included once in each applicable size's FV-001 total | Blocker |
| FV-004 | Separate categories | Fonts and CSS/JS candidates are reported separately and excluded from FV-001 | Required |
| FV-005 | Peel-logo exclusion | Peel logo is not counted as a MainUnit first-view asset | Required |
| FV-006 | Primary video duration | Primary video is no longer than 30 seconds unless the approved Click to Continue behavior is implemented | Blocker |
| FV-007 | Primary video file size | Primary video is no larger than 2.5 MB | Blocker |
| FV-008 | Poster format and size | A packaged poster is JPG/JPEG and no larger than 30 KB; absent or ambiguous posters have no invented bytes | Required when packaged |
| FV-009 | Teaser logo size | Teaser logo is no larger than 10 KiB; if oversized, it is a warning only when at least one applicable first-view total exists and every such total is `< 500,000 bytes` | Blocker; conditional warning below budget |
| FV-010 | Priority container | Priority container is used according to the previous guidelines | Blocker |
| FV-011 | Image loading method | Images are loaded as CSS background images, not through image containers | Blocker |
| FV-012 | Secondary-container images | An image intended for a secondary container is implemented in a child container rather than added to the MainUnit container | Required |
| FV-013 | Custom fonts | Heavy custom fonts are replaced with text-images for static creative text, where appropriate | Advisory / optimize |
| FV-014 | Rollover effects | Rollover effects are avoided where possible | Advisory |
| FV-015 | Rollover asset accounting | If rollover effects are used, Normal, Hover, MouseDown, and Active images are all included in the `< 500 KB` first-view budget | Blocker |
| FV-016 | Mobile Appsnack teaser budget | Mobile Appsnack teaser assets are `< 2.5 MB` | Blocker |
| FV-017 | Blank composition resize | For the Blank composition widget, Resize is set to `None` | Required |
| FV-018 | Mobile Expandable exception | FV-017 is not applied to Mobile Expandable | Informational |
| FV-019 | Offload monitoring | The `offload` debugging pixel is available/monitored for heavy-ad or CPU-related offload events | Required for diagnostics |

## 4. Asset accounting procedure

1. Identify each artboard/ad-size variant.
2. Select the first numeric tab's images, including persistent artboard artwork and preloaded interaction states. For Desktop Expandable sizes, use the resolved `970x546` first-tab image set across those sizes when available; otherwise preserve per-artboard selection.
3. Add each applicable teaser-logo package path once; exclude peel logos.
4. Report fonts and CSS/JS candidates separately; exclude both from FV-001.
5. Identify the primary video from the `v1` marker (falling back to `video1.mp4` when there is no marker). Match its poster by basename (`.jpg`/`.jpeg`), preferring a same-directory match. Report video and poster separately and exclude both from FV-001.
6. Deduplicate selected artwork by package-relative path within each size. Duplicate ZIP entries at the same path produce a warning and are counted once.
7. Sum ZIP-uncompressed bytes and display decimal KB with one decimal place; retain exact byte totals.
8. Confirm the estimate is strictly below 500,000 bytes. An oversized teaser logo is a warning only when at least one applicable per-size total exists and every such total, including the logo, is strictly below 500,000 bytes; otherwise it remains an error.
9. Record asset categories, sizes, and any missing or ambiguous poster/logo information.

### 4.1 First-view asset calculation

```text
First-view total =
  selected first-view images (including preloaded interaction states)
+ applicable teaser logo file(s), once per package path

Pass when:
  First-view total < 500,000 bytes

Excluded from this calculation:
  primary/secondary video and their posters
  fonts
  CSS/JS candidates
  peel logo
```

## 5. Video validation

### 5.1 Standard primary-video rules

- Maximum duration: **30 seconds**.
- Maximum file size: **2.5 MB**.
- Poster image: **30 KB maximum**, JPG/JPEG, checked separately from the first-view total.
- Do not treat the video file size as part of the 500 KB first-view asset budget; validate it separately against the video limit.
- A poster may be generated outside the ZIP. If absent, report that its bytes are unavailable locally; do not infer its origin, size, or treat it as a packaged asset. Production confirms backend generation for the Natera fixture.

### 5.2 Video longer than 30 seconds

If a video is longer than 30 seconds, the approved **Click to Continue** behavior is required:

- Without hover or click, the teaser loops for 30 seconds.
- When the user hovers over the VDX ad, the ad transitions to the MainUnit and the video starts from the beginning.
- When the video reaches approximately 30 seconds, display **“Click to Continue.”**
- A user click indicates engagement and permits continued video loading/playback.
- If the user clicks the ad before the 30-second point, the MainUnit opens and the video starts from the beginning without the 30-second message at that point.

If this behavior is not implemented and tested, reject a video longer than 30 seconds.

### 5.3 Video interaction rules

- Do not change tabs automatically when a single MainUnit video ends without user interaction.
- Do not switch automatically to another video in a playlist without user interaction.
- Video fragmentation may be used so the entire video is not loaded at once; validate that the implementation does not bypass the file-size and interaction rules.

## 6. Loading and layout rules

### 6.1 Priority and secondary content

- Use the priority container as required by the existing guidelines.
- Load secondary assets only after the permitted interaction/loading stage.
- If an image belongs in a secondary container, create a child container instead of placing it directly in the MainUnit container.
- For products without a peek-a-boo stage, MainUnit assets may begin loading on user click.
- For products with a peek-a-boo stage, MainUnit assets are loaded for the first tab only.

### 6.2 Image implementation

- Do not use an image container to load images.
- Load images as background images.
- Check the browser/network waterfall to ensure the intended loading order is preserved.

### 6.3 Rollover states

Rollover effects are not recommended, particularly image-based effects, because Muse may preload their assets at first view. If a rollover is required:

- Include all Normal, Hover, MouseDown, and Active image states in the first-view calculation when they preload.
- Revalidate the total against the strict `< 500 KB` limit.

### 6.4 Blank composition widget

- Set the Blank composition widget's **Resize** property to **None**.
- This rule does not apply to Mobile Expandable.

## 7. Mobile Appsnack teaser validation

- Keep total Mobile Appsnack teaser assets **below 2.5 MB**.
- Record the asset list and size calculation separately from the MainUnit `< 500 KB` budget.
- Do not assume that passing the MainUnit budget automatically passes the Appsnack teaser budget.

## 8. Optimization guidance

- Use the Turbo first-view validation and image-optimization upload flag where available.
- In the PSD plugin, use optimized export where appropriate; the documented option converts PNG images to 8-bit images with a 256-color palette.
- Reduce or replace heavy custom font files when the font is used only for static creative text.
- Review animation and sound-icon elements for CPU usage and memory leaks.
- Monitor the `offload` debugging pixel, which fires when a creative is offloaded because the ad unit is 4 MB or more or because of excessive CPU consumption.

## 9. QA checklist

### 9.1 Asset budget

- [ ] Variant/ad size identified.
- [ ] MainUnit first-view asset inventory captured.
- [ ] Images counted.
- [ ] CSS/JS candidates reported separately and excluded from the total.
- [ ] Fonts reported separately and excluded from the total.
- [ ] Video excluded from the total and validated separately.
- [ ] Backend-generated poster excluded from the total and validated separately when package bytes are available.
- [ ] Teaser logo counted.
- [ ] Peel logo excluded.
- [ ] Rollover states counted, if preloaded.
- [ ] Total is strictly `< 500 KB`.

### 9.2 Video

- [ ] Primary video is no longer than 30 seconds, or Click to Continue is implemented.
- [ ] Primary video is no larger than 2.5 MB.
- [ ] Poster is JPG/JPEG.
- [ ] Poster is no larger than 30 KB.
- [ ] No automatic tab change occurs when a single video ends.
- [ ] No automatic playlist switch occurs without user interaction.

### 9.3 Loading behavior

- [ ] Priority container is used.
- [ ] Images load as background images.
- [ ] Secondary images use child containers.
- [ ] MainUnit loading behavior matches whether a peek-a-boo stage exists.
- [ ] Blank composition Resize is `None`, where applicable.

### 9.4 Mobile and optimization

- [ ] Mobile Appsnack teaser assets are `< 2.5 MB`.
- [ ] Heavy custom fonts have been reviewed.
- [ ] Image optimization has been applied where appropriate.
- [ ] Offload pixel and browser performance signals have been checked.

## 10. Validation record template

```yaml
creative_name: ""
ad_size_or_variant: ""
validation_date: ""
validator: ""

first_view:
  counted_assets_kb: 0
  limit_kb: 500
  comparison: "<"
  video_excluded: true
  poster_excluded: true
  teaser_logo_included: true
  teaser_logo_status: "present|missing"
  poster_status: "present|not-in-package|ambiguous|not-applicable"
  fonts_reported_separately: true
  css_js_reported_separately: true
  peel_logo_excluded: true
  rollover_states_included_if_preloaded: true
  result: "PASS|FAIL"

video:
  primary_duration_seconds: 0
  primary_file_size_mb: 0
  poster_format: "jpg|jpeg|other"
  poster_size_kb: 0
  click_to_continue_required: false
  click_to_continue_tested: false
  result: "PASS|FAIL"

loading:
  priority_container_used: false
  images_loaded_as_backgrounds: false
  secondary_images_in_child_containers: false
  blank_composition_resize: "None|N/A|other"
  result: "PASS|FAIL"

mobile_appsnack:
  assets_mb: 0
  limit_mb: 2.5
  result: "PASS|FAIL|N/A"

notes: ""
blocking_findings: []
```

## 11. Evidence and limitations

The Confluence page **Google Chrome Heavy Ad**, last modified **2026-05-29**, provides the original MainUnit budget and category guidance. The implementation details in Sections 2–4 reflect the clarified QA Studio behavior and production evidence below; the source does not explicitly define a combined multi-ad-size package budget.

The user confirmed that the displayed total includes first-view images and teaser logo, excludes video and poster, and reports fonts separately. The supplied production Natera payload also contains a separate all-in sum of **4,037,959 bytes** (919,726 B images + 3,102,742 B primary video + 8,443 B poster + 7,048 B teaser logo); that sum is not the displayed QA Studio first-view total under the clarified rule.

The Natera ZIP contains the four first-view images (919,726 B total) and teaser logo (7,048 B), but no packaged primary poster. QA Studio therefore reports **926,774 bytes** (**926.8 KB**) for each Desktop Expandable size and identifies the poster as not present in the ZIP; production confirms it is backend-generated for this fixture and reports its separate size as **8,443 bytes** (below the 30,000-byte poster limit). QA Studio cannot read those production bytes from the ZIP.

For another package with these desktop sizes, the `970x546` first-tab set is the generic reference only when that artboard has resolved images. This extrapolation is not direct production evidence for other creatives. Other artboards keep their own first-tab set. Fonts and CSS/JS candidates are reported separately and excluded from the total per the clarified QA Studio rule; production behavior for those categories beyond Natera remains unverified. First-tab selection is static analysis, not a network waterfall.

When a teaser logo is absent, QA Studio reports that it was not found in the ZIP and adds zero bytes; this is informational rather than an automatic failure. If a primary video is identified but no unambiguous poster file is present, QA Studio reports that the poster is not present in the ZIP and its size is unavailable. Multiple matching poster candidates are not counted as one arbitrarily chosen file. Duplicate archive entries at the same package path are warned and counted once; distinct paths are treated as distinct assets even if their bytes happen to match.
