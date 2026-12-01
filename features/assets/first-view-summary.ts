import type { AssetRecord, PackageSummary } from "@/lib/qa-engine";

const IMAGE_EXTENSIONS = new Set(["AVIF", "BMP", "GIF", "HEIC", "HEIF", "ICO", "JPEG", "JPG", "PNG", "SVG", "TIF", "TIFF", "WEBP"]);
const FONT_EXTENSIONS = new Set(["EOT", "OTF", "TTF", "WOFF", "WOFF2"]);
const VIDEO_EXTENSIONS = new Set(["M4V", "MOV", "MP4", "WEBM"]);

export type FirstViewBreakdown = {
  artboard: string;
  totalBytes: number;
  status: "over-limit" | "review";
  imageCount: number;
  imageBytes: number;
  teaserLogoCount: number;
  teaserLogoBytes: number;
  styleScriptBytes: number;
  fontBytes: number;
  posterCount: number;
  posterBytes: number;
  posterStatus: "available" | "ambiguous" | "not-in-package" | "not-applicable";
  teaserLogoStatus: "available" | "missing";
  primaryVideos: AssetRecord[];
};

function isPrimaryPoster(asset: AssetRecord) { return asset.firstViewReason === "Primary video poster"; }
function isTeaserLogo(asset: AssetRecord) {
  const basename = asset.name.split("/").pop() || asset.name;
  return /^teaserLogo(?:-\d+)?\.[a-z0-9]+$/i.test(basename);
}

export function buildFirstViewBreakdowns(
  assets: AssetRecord[],
  firstViews: PackageSummary["firstViews"],
): FirstViewBreakdown[] {
  return firstViews.map(view => {
    const scopedAssetMap = new Map<string, AssetRecord>();
    assets.filter(asset => asset.firstViewScopes.includes(view.artboard)).forEach(asset => {
      if (!scopedAssetMap.has(asset.name)) scopedAssetMap.set(asset.name, asset);
    });
    const scopedAssets = [...scopedAssetMap.values()];
    const countedAssets = scopedAssets.filter(asset => !asset.firstViewBudgetExcluded);
    const posters = scopedAssets.filter(isPrimaryPoster);
    const teaserLogos = countedAssets.filter(isTeaserLogo);
    const images = countedAssets.filter(asset =>
      IMAGE_EXTENSIONS.has(asset.extension) && !isPrimaryPoster(asset) && !isTeaserLogo(asset));
    const stylesAndScripts = scopedAssets.filter(asset => ["CSS", "JS", "MJS"].includes(asset.extension));
    const fonts = scopedAssets.filter(asset => FONT_EXTENSIONS.has(asset.extension));
    const primaryVideos = scopedAssets.filter(asset => asset.firstViewReason === "Primary video");
    const posterIsAmbiguous = scopedAssets.some(asset => asset.firstViewReason === "Ambiguous primary video poster");
    const posterStatus = posters.length ? "available"
      : posterIsAmbiguous ? "ambiguous"
        : primaryVideos.length ? "not-in-package" : "not-applicable";

    return {
      artboard: view.artboard,
      totalBytes: view.totalBytes,
      status: view.status,
      imageCount: images.length,
      imageBytes: images.reduce((total, asset) => total + asset.uncompressedSize, 0),
      teaserLogoCount: teaserLogos.length,
      teaserLogoBytes: teaserLogos.reduce((total, asset) => total + asset.uncompressedSize, 0),
      styleScriptBytes: stylesAndScripts.reduce((total, asset) => total + asset.uncompressedSize, 0),
      fontBytes: fonts.reduce((total, asset) => total + asset.uncompressedSize, 0),
      posterCount: posters.length,
      posterBytes: posters.reduce((total, asset) => total + asset.uncompressedSize, 0),
      posterStatus,
      teaserLogoStatus: teaserLogos.length ? "available" : "missing",
      primaryVideos,
    };
  });
}

export function getOtherVideos(assets: AssetRecord[]) {
  return assets.filter(asset => VIDEO_EXTENSIONS.has(asset.extension) && asset.firstViewReason !== "Primary video");
}
