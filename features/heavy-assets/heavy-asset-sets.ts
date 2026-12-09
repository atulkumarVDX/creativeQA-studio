import type { AssetRecord, PackageSummary } from "@/lib/qa-engine";

/** One packaged file that counts toward an image set's first-view total. */
export type HeavyAsset = {
  /** Path relative to export.json, as listed in Assets. */
  name: string;
  bytes: number;
  /** Share of this set's counted total, 0–1. */
  share: number;
  /** How many image sets count this file; shrinking it helps each of them. */
  setCount: number;
  reason: string;
  isImage: boolean;
};

export type HeavyAssetSet = PackageSummary["firstViews"][number] & {
  /** Bytes to remove to reach the limit; 0 when within it. */
  overBytes: number;
  assets: HeavyAsset[];
};

const IMAGE_FILE = /\.(?:avif|bmp|gif|jpe?g|png|svg|webp)$/i;

function countedAssets(assets: AssetRecord[], artboard: string) {
  const byPath = new Map<string, AssetRecord>();
  for (const asset of assets) {
    if (asset.firstViewScopes.includes(artboard) && !asset.firstViewBudgetExcluded && !byPath.has(asset.name)) byPath.set(asset.name, asset);
  }
  return [...byPath.values()];
}

/**
 * The files behind each first-view total, biggest first. Only packaged files
 * appear: a poster Studio generates is not in the ZIP and is not listed.
 */
export function buildHeavyAssetSets(assets: AssetRecord[], firstViews: PackageSummary["firstViews"], limitBytes: number): HeavyAssetSet[] {
  const membership = new Map<string, number>();
  const perSet = firstViews.map(view => {
    const counted = countedAssets(assets, view.artboard);
    counted.forEach(asset => membership.set(asset.name, (membership.get(asset.name) || 0) + 1));
    return { view, counted };
  });
  return perSet
    .map(({ view, counted }) => ({
      ...view,
      overBytes: Math.max(0, view.totalBytes - limitBytes),
      assets: counted
        .map(asset => ({
          name: asset.name,
          bytes: asset.uncompressedSize,
          share: view.totalBytes ? asset.uncompressedSize / view.totalBytes : 0,
          setCount: membership.get(asset.name) || 1,
          reason: asset.firstViewReason,
          isImage: IMAGE_FILE.test(asset.name),
        }))
        .sort((a, b) => b.bytes - a.bytes || a.name.localeCompare(b.name)),
    }))
    .sort((a, b) => b.totalBytes - a.totalBytes);
}

/** Download name for several files of one set: `<package>-<artboard>-first-view.zip`. */
export function heavyAssetsArchiveName(sourceFile: string, artboard: string) {
  const stem = sourceFile.replace(/\.zip$/i, "").replace(/\.psd$/i, "").replace(/[^a-z0-9._-]+/gi, "-").replace(/^-|-$/g, "") || "package";
  return `${stem}-${artboard.replace(/[^a-z0-9._-]+/gi, "-")}-first-view.zip`;
}
