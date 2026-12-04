import { analyzePackage, type PackageSummary } from "@/lib/qa-engine";
import { loadSpeller } from "@/lib/qa-engine/load-speller";
import type { Speller } from "@/lib/qa-engine/types";
import { detectCtvOttFormats } from "@/features/ctv-ott/detect-package-formats";
import { createTeaserMedia, createTeaserPackageLayouts } from "@/features/teasers/package-preparation";
import type { CtvOttFormat } from "@/features/ctv-ott/render-package";
import type { PackageContents } from "@/features/package-loading/read-package";
import type { TeaserMedia, TeaserPackageLayouts } from "@/features/teasers/types";

export type PreparedPackageReview = {
  summary: PackageSummary;
  ctvOttFormats: CtvOttFormat[];
  teaserMedia: TeaserMedia;
  teaserLayouts: TeaserPackageLayouts;
  teaserLayoutUrls: string[];
  needsTeaserGeneration: boolean;
};

async function loadOptionalSpeller(): Promise<Speller | undefined> {
  try {
    return await loadSpeller();
  } catch (cause) {
    // Spell check is advisory. A dictionary that fails to load must not block
    // the rest of the review.
    console.warn("Spell check unavailable:", cause);
    return undefined;
  }
}

export async function preparePackageReview(packageData: PackageContents, fileName: string, fileSize: number): Promise<PreparedPackageReview> {
  const speller = await loadOptionalSpeller();
  const summary = analyzePackage(packageData.exportData, packageData.assets, fileName, fileSize, { speller });
  const ctvOttFormats = detectCtvOttFormats(packageData.exportData);
  const teaserMedia = createTeaserMedia(packageData.teaserBytes);
  const { layouts: teaserLayouts, urls: teaserLayoutUrls } = createTeaserPackageLayouts(packageData.exportData, packageData.packageFiles);
  const needsTeaserGeneration = summary.artboards.some(name => name.toLowerCase() === "mobile-instream")
    && !packageData.teaserBytes.instreamVideo;

  return { summary, ctvOttFormats, teaserMedia, teaserLayouts, teaserLayoutUrls, needsTeaserGeneration };
}
