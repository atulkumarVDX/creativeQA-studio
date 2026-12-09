import { makeFinding } from "@/lib/qa-engine/findings";
import type { AssetRecord, Finding, Severity } from "@/lib/qa-engine";

/**
 * First-view and font limits observed in VDX Studio Turbo's `psd-validate`
 * responses (D169). Studio blocks a package when a product's first-view assets
 * exceed 1 MB, or when its fonts together reach 1 MB. Studio's "MB"/"KB" are
 * powers of 1024.
 */
export const FIRST_VIEW_LIMIT_BYTES = 1024 * 1024;
export const FONT_TOTAL_LIMIT_BYTES = 1024 * 1024;
/** Individual teaser-logo guideline; reported only next to an over-limit first view. */
export const TEASER_LOGO_GUIDELINE_BYTES = 10 * 1024;

/** Merges every over-limit image set into one Findings issue. */
export const FIRST_VIEW_ISSUE_KEY = "first-view-limit";
export const FIRST_VIEW_RULE_ID = "assets.first-view-budget";

export type FirstViewStatus = "over-limit" | "within-limit";

/** One first-view image set: the artboard whose first tab supplies it and the Studio products that use it. */
export type FirstViewSet = {
  artboard: string;
  products: string[];
  /** Images, packaged primary-video poster and teaser logo: the bytes Studio checks against the limit. */
  totalBytes: number;
  /** `totalBytes` plus the primary video: Studio's reported `firstViewSize` (less any poster Studio generates). */
  studioTotalBytes: number;
  status: FirstViewStatus;
};

const FONT_EXTENSIONS = /\.(?:woff2?|ttf|otf|eot)$/i;
const DESKTOP_SIZES = ["970x250", "300x600", "300x250", "160x600", "728x90"];
const MOBILE_INFRAME_SIZES = new Set(["300x250", "300x600"]);
const MOBILE_EXPANDABLE_SIZES = ["300x250", "300x600", "320x50"];

export function isTeaserLogo(name: string) {
  const base = name.split(/[\\/]/).pop() || name;
  return /^teaserLogo(?:-\d+)?\.(?:avif|bmp|gif|heic|heif|ico|jpe?g|png|svg|tiff?|webp)$/i.test(base);
}

/** Studio's KB: whole kibibytes, truncated (1,138,433 bytes is "1111KB"). */
export function studioKilobytes(bytes: number) {
  return Math.floor(bytes / 1024);
}

/**
 * Studio product rows served by an artboard's first-tab image set, as observed
 * for the Turbo template: Expandable and Instream/Inread use the main-unit
 * artboards and list every Expandable size (even without a banner artboard),
 * while Inframe uses each banner artboard's own art.
 */
export function studioProductsFor(artboard: string) {
  const key = artboard.toLowerCase();
  if (key === "970x546") return [`Desktop Expandable ${DESKTOP_SIZES.join(", ")}`, "Desktop Instream", "Desktop Inread"];
  if (key === "428x622") return [`Mobile Expandable ${MOBILE_EXPANDABLE_SIZES.join(", ")}`];
  if (key === "mobile-instream") return ["Mobile Instream", "Mobile Inread"];
  if (DESKTOP_SIZES.includes(key)) {
    return MOBILE_INFRAME_SIZES.has(key) ? [`Desktop Inframe ${key}`, `Mobile Inframe ${key}`] : [`Desktop Inframe ${key}`];
  }
  return [];
}

function assetFinding(ruleId: string, severity: Severity, title: string, message: string, suggestedFix: string, artboard?: string): Finding {
  return { ...makeFinding({ ruleId, severity, title, message, artboard, confidence: "high" }), category: "Assets", reason: message, suggestedFix };
}

function sumBytes(assets: AssetRecord[]) {
  return assets.reduce((total, asset) => total + asset.uncompressedSize, 0);
}

/**
 * Applies Studio's first-view, font and teaser-logo checks to assets whose
 * first-view scopes and budget membership are already resolved.
 */
export function evaluateFirstView(artboards: string[], assets: AssetRecord[]) {
  const findings: Finding[] = [];
  const firstViews: FirstViewSet[] = artboards.map(artboard => {
    const scoped = assets.filter(asset => asset.firstViewScopes.includes(artboard));
    const totalBytes = sumBytes(scoped.filter(asset => !asset.firstViewBudgetExcluded));
    const videoBytes = sumBytes(scoped.filter(asset => asset.firstViewReason === "Primary video"));
    return {
      artboard,
      products: studioProductsFor(artboard),
      totalBytes,
      studioTotalBytes: totalBytes + videoBytes,
      status: totalBytes > FIRST_VIEW_LIMIT_BYTES ? "over-limit" : "within-limit",
    };
  });

  for (const view of firstViews.filter(item => item.status === "over-limit")) {
    const counted = assets.filter(asset => asset.firstViewScopes.includes(view.artboard) && !asset.firstViewBudgetExcluded);
    const message = `${view.artboard}: first view assets size ${studioKilobytes(view.totalBytes)}KB exceeds 1MB limit.`;
    counted.forEach(asset => asset.validationErrors.push(message));
    const products = view.products.length ? ` Used by ${view.products.join("; ")}.` : "";
    // One issue for every image set over the limit; the heavy-assets panel lists each set (D170).
    findings.push({ ...assetFinding(FIRST_VIEW_RULE_ID, "error", "First-view assets exceed the 1 MB limit",
      `${message} ${view.totalBytes} bytes counted (first-tab images, packaged primary-video poster and teaser logo); maximum ${FIRST_VIEW_LIMIT_BYTES} bytes.${products} Studio blocks this package.`,
      "Optimize the largest images in each set listed, then re-export. Video and fonts are not part of this limit.", view.artboard), issueKey: FIRST_VIEW_ISSUE_KEY,
      reason: "Studio blocks a package when any product's first-view assets (first-tab images, packaged poster and teaser logo) exceed 1 MB." });
  }

  const fonts = assets.filter(asset => FONT_EXTENSIONS.test(asset.name));
  const fontBytes = sumBytes(fonts);
  if (fontBytes >= FONT_TOTAL_LIMIT_BYTES) {
    const message = `Font size (${(fontBytes / FONT_TOTAL_LIMIT_BYTES).toFixed(2)}MB) exceeds or equals the 1MB first view limit.`;
    fonts.forEach(asset => asset.validationErrors.push(message));
    findings.push(assetFinding("assets.font-total-size", "error", "Fonts reach the 1 MB limit",
      `${message} ${fonts.length} font files total ${fontBytes} bytes; they must stay below ${FONT_TOTAL_LIMIT_BYTES} bytes. Studio blocks this package.`,
      "Remove unused font files or weights, or use WOFF2."));
  }

  // The teaser-logo guideline matters only when a first view is already over its limit.
  const anyOverLimit = firstViews.some(view => view.status === "over-limit");
  for (const asset of assets) {
    if (!anyOverLimit || !isTeaserLogo(asset.name) || asset.uncompressedSize <= TEASER_LOGO_GUIDELINE_BYTES) continue;
    asset.validationWarnings.push("Teaser logo exceeds 10 KiB.");
    findings.push(assetFinding("assets.teaser-logo-size", "warning", "Teaser logo exceeds 10 KiB.",
      `${asset.name}: ${asset.uncompressedSize} bytes; guideline ${TEASER_LOGO_GUIDELINE_BYTES} bytes. It counts toward a first view that is over the 1 MB limit.`,
      "Reduce the teaser logo as part of bringing the first view under 1 MB."));
  }

  return { firstViews, findings };
}
