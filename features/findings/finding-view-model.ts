import type { AssetRecord, Finding, Severity } from "@/lib/qa-engine";

export function countFindings(findings: Finding[], severity: Severity) {
  return findings.filter(finding => finding.severity === severity).length;
}

export function formatFindingContextLabel(value: string) {
  return value
    .replace(/^tab(?:component)?[-_ ]?(\d+)$/i, "Tab $1")
    .replace(/^slide[-_ ]?(\d+)$/i, "Slide $1");
}

export function filterAssets(assets: AssetRecord[], queryValue: string, scope: string) {
  const query = queryValue.trim().toLowerCase();
  return assets.filter(asset =>
    (scope === "all" || (scope === "first-view" ? asset.firstViewScopes.length > 0 : asset.firstViewScopes.includes(scope)))
    && (!query || [asset.name, asset.extension, asset.status].some(value => value.toLowerCase().includes(query))),
  );
}
