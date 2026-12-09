# First-View Validation Rule Book

**Version:** 2.0 (7.24.2, D169)  
**Source:** [Google Chrome Heavy Ad](https://wiki.exponential.com/spaces/VDXStudioTurbo/pages/395007698/Google+Chrome+Heavy+Ad)  
**Source last updated:** 2026-05-29  
**Scope:** First-view validation for VDX/Chrome-heavy-ad creatives  
**Enforced limits:** VDX Studio Turbo `psd-validate` (observed 2026-12-08/09, D169); they supersede the source page's 500 KB MainUnit figure

## 1. Purpose

This rule book defines the checks required to validate a creative's first-view experience before release. It covers initial asset weight, video, poster and teaser-logo limits, loading behavior, rollover states, mobile Appsnack teaser assets, and related implementation requirements.

## 2. Validation scope and counting boundary

### 2.1 QA Studio first-view total (Studio Turbo rule)

The checked first-view total of each image set must **not exceed 1 MB = 1,048,576 bytes**:

- Include the image set's first-tab images (interaction states included), the primary video's poster when it is in the ZIP, and the teaser logo.
- Exclude primary and secondary video, fonts, CSS/JS candidates and the peel logo.
- Report the total in Studio's units: whole KB of 1,024 bytes, truncated ("1111KB" for 1,138,433 bytes). Over the limit is an error; Studio blocks the upload.
- Show Studio's `firstViewSize` (checked total + primary video) as information. Studio generates a poster when the ZIP has none and counts it; QA Studio cannot measure that poster, so its figures can be a few KB lower than Studio's.
- Do not infer a poster's byte size when it is absent from the ZIP.

### 2.2 Image sets and Studio products

- Each artboard keeps its own first-tab image set; never add different sets together.
- The `970x546` set serves Desktop Expandable (970x250, 300x600, 300x250, 160x600, 728x90; listed even when a banner artboard is absent) and Desktop Instream/Inread.
- The `428x622` set serves Mobile Expandable (300x250, 300x600, 320x50); the `mobile-instream` set serves Mobile Instream/Inread.
- Each banner artboard (`970x250`, `300x600`, `300x250`, `160x600`, `728x90`) serves its own Desktop Inframe; `300x250` and `300x600` also serve Mobile Inframe.
- Other artboards keep their own set without a product label.
- If an image or teaser logo is shared by sets, count it once in each set where it is selected.
- The product mapping is observed for one Turbo template (four packages); other templates may differ.

### 2.3 Other Studio package checks

- All packaged font files together must stay below 1,048,576 bytes; at or above is an error (Studio: "Font size (1.00MB) exceeds or equals the 1MB first view limit.").
- Every file named in `export.json` `zipFiles` must be in the ZIP, relative to the export.json folder; otherwise one error lists them ("Package files are missing: …"). Folder entries ending in `/` are skipped; an export without `zipFiles` is not checked.

## 3. Required validation rules

| ID | Rule | Pass condition | Severity |
|---|---|---|---|
| FV-001 | First-view total | Each image set's first-tab images + packaged primary poster + teaser logo are `≤ 1,048,576 bytes` | Blocker (error) |
| FV-002 | Video and poster accounting | Video is excluded from FV-001 and shown in Studio's total; a packaged primary poster is included; a poster absent from the ZIP gets no invented bytes | Required |
| FV-003 | Teaser-logo inclusion | Teaser logo is included once in each applicable size's FV-001 total | Blocker |
| FV-004 | Separate categories | Fonts and CSS/JS candidates are reported separately and excluded from FV-001; fonts together are `< 1,048,576 bytes` | Required; font total is a Blocker (error) |
| FV-005 | Peel-logo exclusion | Peel logo is not counted as a MainUnit first-view asset | Required |
| FV-006 | Primary video duration | Primary video (and the CTV/OTT video) runs 15–270.5 seconds; custom packages are exempt (Studio psd.service, D170) | Blocker (error) |
| FV-007 | Primary video file size | Not enforced by Studio; the former 2.5 MB guideline is not checked since 7.24.3 (D170) | Not checked |
| FV-008 | Poster format and size | A packaged poster is JPG/JPEG and no larger than 30 KB; absent or ambiguous posters have no invented bytes | Required when packaged |
| FV-009 | Teaser logo size | Teaser logo is no larger than 10 KiB; an oversized logo is reported only when some image set is over 1 MB | Warning when any set is over FV-001; otherwise not reported |
| FV-010 | Priority container | Priority container is used according to the previous guidelines | Blocker |
| FV-011 | Image loading method | Images are loaded as CSS background images, not through image containers | Blocker |
| FV-012 | Secondary-container images | An image intended for a secondary container is implemented in a child container rather than added to the MainUnit container | Required |
| FV-013 | Custom fonts | Heavy custom fonts are replaced with text-images for static creative text, where appropriate | Advisory / optimize |
| FV-014 | Rollover effects | Rollover effects are avoided where possible | Advisory |
| FV-015 | Rollover asset accounting | If rollover effects are used, Normal, Hover, MouseDown, and Active images are all included in the FV-001 total | Blocker |
| FV-016 | Mobile Appsnack teaser budget | Mobile Appsnack teaser assets are `< 2.5 MB` | Blocker |
| FV-017 | Blank composition resize | For the Blank composition widget, Resize is set to `None` | Required |
| FV-018 | Mobile Expandable exception | FV-017 is not applied to Mobile Expandable | Informational |
| FV-020 | Package manifest | Every file in `export.json` `zipFiles` is present in the ZIP | Blocker (error) |
| FV-019 | Offload monitoring | The `offload` debugging pixel is available/monitored for heavy-ad or CPU-related offload events | Required for diagnostics |

## 4. Asset accounting procedure

1. Identify each artboard and the Studio products its first-tab image set serves (section 2.2).
2. Select the first numeric tab's images, including persistent artboard artwork and preloaded interaction states.
3. Add each applicable teaser-logo package path once; exclude peel logos.
4. Identify the primary video from the `v1` marker (falling back to `video1.mp4` when there is no marker). Match its poster by basename (`.jpg`/`.jpeg`), preferring a same-directory match. Include a packaged primary poster in FV-001; exclude the video and show it in Studio's total.
5. Report fonts and CSS/JS candidates separately; exclude both from FV-001. Check the font total separately (section 2.3).
6. Deduplicate selected artwork by package-relative path within each set. Duplicate ZIP entries at the same path produce a warning and are counted once.
7. Sum ZIP-uncompressed bytes; display Studio KB (bytes ÷ 1,024, truncated) with exact bytes.
8. Confirm each set is at most 1,048,576 bytes. If any set is over, an oversized teaser logo is also a warning.
9. Check `zipFiles` against the ZIP and record missing files, posters and logos.

### 4.1 First-view asset calculation

```text
First-view total (per image set) =
  first-tab images (including preloaded interaction states)
+ primary-video poster, when packaged
+ applicable teaser logo file(s), once per package path

Pass when:
  First-view total ≤ 1,048,576 bytes   (Studio: "exceeds 1MB limit")

Studio firstViewSize (information) =
  First-view total + primary video (+ a poster Studio generates when none is packaged)

Excluded from the checked total:
  primary/secondary video
  fonts (own limit: total < 1,048,576 bytes)
  CSS/JS candidates
  peel logo
```

## 5. Video validation

### 5.1 Standard primary-video rules

- Maximum duration: **30 seconds**.
- Maximum file size: **2.5 MB**.
- Poster image: **30 KB maximum**, JPG/JPEG. A packaged primary poster also counts in the first-view total.
- Do not treat the video file size as part of the checked 1 MB first-view total; validate it separately against the video limit.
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
- Revalidate the total against the 1 MB (1,048,576-byte) limit.

### 6.4 Blank composition widget

- Set the Blank composition widget's **Resize** property to **None**.
- This rule does not apply to Mobile Expandable.

## 7. Mobile Appsnack teaser validation

- Keep total Mobile Appsnack teaser assets **below 2.5 MB**.
- Record the asset list and size calculation separately from the MainUnit first-view limit.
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
- [ ] Packaged primary poster counted; a poster Studio generates noted as not measurable.
- [ ] Teaser logo counted.
- [ ] Peel logo excluded.
- [ ] Rollover states counted, if preloaded.
- [ ] Each image set is at most 1,048,576 bytes.
- [ ] Fonts together are below 1,048,576 bytes.
- [ ] Every `zipFiles` entry is in the ZIP.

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
  counted_assets_bytes: 0
  limit_bytes: 1048576
  comparison: "<="
  video_excluded: true
  packaged_poster_included: true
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

**Historical (7.16.20–7.24.1, superseded by D169).** The Natera all-in sum below has exactly the shape of Studio's `firstViewSize` (images + video + poster + teaser logo). The user confirmed then that the displayed total includes first-view images and teaser logo, excludes video and poster, and reports fonts separately. The supplied production Natera payload also contains a separate all-in sum of **4,037,959 bytes** (919,726 B images + 3,102,742 B primary video + 8,443 B poster + 7,048 B teaser logo); that sum is not the displayed QA Studio first-view total under the clarified rule.

The Natera ZIP contains the four first-view images (919,726 B total) and teaser logo (7,048 B), but no packaged primary poster. QA Studio therefore reports **926,774 bytes** (**926.8 KB**) for each Desktop Expandable size and identifies the poster as not present in the ZIP; production confirms it is backend-generated for this fixture and reports its separate size as **8,443 bytes** (below the 30,000-byte poster limit). QA Studio cannot read those production bytes from the ZIP.

For another package with these desktop sizes, the `970x546` first-tab set is the generic reference only when that artboard has resolved images. This extrapolation is not direct production evidence for other creatives. Other artboards keep their own first-tab set. Fonts and CSS/JS candidates are reported separately and excluded from the total per the clarified QA Studio rule; production behavior for those categories beyond Natera remains unverified. First-tab selection is static analysis, not a network waterfall.

When a teaser logo is absent, QA Studio reports that it was not found in the ZIP and adds zero bytes; this is informational rather than an automatic failure. If a primary video is identified but no unambiguous poster file is present, QA Studio reports that the poster is not present in the ZIP and its size is unavailable. Multiple matching poster candidates are not counted as one arbitrarily chosen file. Duplicate archive entries at the same package path are warned and counted once; distinct paths are treated as distinct assets even if their bytes happen to match.

### 11.1 Studio Turbo evidence (D169, 2026-12-08/09)

Seven `psd-validate` responses from Studio Turbo replace the 500 KB working limit. Studio passed IONIS (largest set without video 257,102 bytes) and Ipsen (524,995 bytes), and blocked Rhapsido ("First view assets size 2719KB exceeds 1MB limit!"), an unnamed package at "1111KB" (1,138,433 bytes) and a variant whose 7 font files totalled 1,053,104 bytes. validation-test-package1 failed with "Package files are missing: …", exactly the `zipFiles` entries absent from its ZIP. Studio reports one first-view error per upload; QA Studio reports every set over the limit. The Chrome heavy-ad page remains the source of the category guidance above; its 500 KB figure is not what Studio enforces.

Open: Studio also counted rasters named `background` inside a hidden later tab for two IONIS Inframe sets (139,603 and 77,522 bytes). This is not modelled until more evidence shows whether it applies beyond Inframe.

### 11.2 Production psd.service (D170, 2026-12-09)

The production validation source confirms FV-001, the font total and FV-020, and sets FV-006 to 15–270.5 seconds for the primary and CTV/OTT videos with no file-size rule. Studio reports only the first ad size over the limit; QA Studio reports every set. A main-unit ISI without disclaimer.html is an error. Disclaimer assets are not counted in the first view: the source adds them only when their uploaded URL appears in the disclaimer, which never happened in the captured responses. Sections 5.1–5.2 (30 seconds, 2.5 MB) remain as design guidance only.
