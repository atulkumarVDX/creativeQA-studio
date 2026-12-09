import { analyzePackage, type PackageSummary } from "@/lib/qa-engine";
import { loadSpellers } from "@/lib/qa-engine/load-speller";
import { detectPackageLanguages, dictionariesFor } from "@/lib/qa-engine/spell-language";
import type { SpellerSet } from "@/lib/qa-engine/types";
import type { PackageExportData } from "@/types/package";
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
  /** Loaded dictionaries, reused by the background grammar review. */
  spellers: SpellerSet;
};

function copyTexts(exportData: PackageExportData) {
  const layers = Array.isArray(exportData.rawLayers) ? exportData.rawLayers : [];
  return layers.map(layer => layer?.textKey?.textKey).filter((text): text is string => typeof text === "string");
}

/**
 * Loads the dictionaries for the languages found in the copy. Spell check is
 * advisory: a dictionary that fails to load must not block the review.
 */
async function loadPackageSpellers(exportData: PackageExportData): Promise<SpellerSet> {
  const ids = dictionariesFor(detectPackageLanguages(copyTexts(exportData)));
  const { spellers, failed } = await loadSpellers(ids);
  if (failed.length) console.warn(`Spell check dictionaries unavailable: ${failed.join(", ")}`);
  return spellers;
}

export async function preparePackageReview(packageData: PackageContents, fileName: string, fileSize: number): Promise<PreparedPackageReview> {
  const spellers = await loadPackageSpellers(packageData.exportData);
  const summary = analyzePackage(packageData.exportData, packageData.assets, fileName, fileSize, { spellers, isCustomPackage: packageData.isCustomPackage });
  const ctvOttFormats = detectCtvOttFormats(packageData.exportData);
  const teaserMedia = createTeaserMedia(packageData.teaserBytes);
  const { layouts: teaserLayouts, urls: teaserLayoutUrls } = createTeaserPackageLayouts(packageData.exportData, packageData.packageFiles);
  const needsTeaserGeneration = summary.artboards.some(name => name.toLowerCase() === "mobile-instream")
    && !packageData.teaserBytes.instreamVideo;

  return { summary, ctvOttFormats, teaserMedia, teaserLayouts, teaserLayoutUrls, needsTeaserGeneration, spellers };
}
