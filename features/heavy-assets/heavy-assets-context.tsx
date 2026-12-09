import { createContext, useContext, useMemo, type ReactNode } from "react";
import type { AssetRecord, PackageSummary } from "@/lib/qa-engine";

export type HeavyAssetsSource = {
  assets: AssetRecord[];
  firstViews: PackageSummary["firstViews"];
  sourceFile: string;
  /** The open ZIP; thumbnails and downloads read from it locally. */
  sourcePackage: Blob | null;
};

const HeavyAssetsContext = createContext<HeavyAssetsSource | null>(null);

/** Gives finding details access to the open package's first-view files. */
export function HeavyAssetsProvider({ summary, sourcePackage, children }: { summary: PackageSummary | null; sourcePackage: Blob | null; children: ReactNode }) {
  const value = useMemo(() => summary ? { assets: summary.assets, firstViews: summary.firstViews, sourceFile: summary.sourceFile, sourcePackage } : null, [summary, sourcePackage]);
  return <HeavyAssetsContext.Provider value={value}>{children}</HeavyAssetsContext.Provider>;
}

export function useHeavyAssetsSource() {
  return useContext(HeavyAssetsContext);
}
