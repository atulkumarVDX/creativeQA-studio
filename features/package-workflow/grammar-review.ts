import { analyzePackage, type PackageSummary } from "@/lib/qa-engine";
import { lintEnglish } from "@/lib/qa-engine/load-grammar";
import { textLanguage } from "@/lib/qa-engine/spell-language";
import { normalizeLayerText } from "@/lib/qa-engine/text-analysis";
import type { SpellerSet } from "@/lib/qa-engine/types";
import type { PackageContents } from "@/features/package-loading/read-package";

/**
 * Adds English grammar findings after the first review is on screen: Harper
 * is large, so the package review does not wait for it. Returns the summary
 * re-analyzed with grammar results, or null when nothing changes. A failure
 * leaves the first review as it is.
 */
export async function addGrammarReview(packageData: PackageContents, fileName: string, fileSize: number, spellers: SpellerSet): Promise<PackageSummary | null> {
  const layers = Array.isArray(packageData.exportData.rawLayers) ? packageData.exportData.rawLayers : [];
  const english = layers
    .map(layer => normalizeLayerText(layer?.textKey?.textKey))
    .filter(text => text && textLanguage(text, spellers) === "en");
  if (!english.length) return null;
  try {
    const grammar = await lintEnglish(english);
    return analyzePackage(packageData.exportData, packageData.assets, fileName, fileSize, { spellers, grammar, isCustomPackage: packageData.isCustomPackage });
  } catch (cause) {
    console.warn("Grammar check unavailable:", cause);
    return null;
  }
}
