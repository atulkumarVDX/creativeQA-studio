import { makeFinding } from "@/lib/qa-engine/findings";
import type { Finding } from "@/lib/qa-engine";

/**
 * Files the export manifest (`export.json` `zipFiles`) lists but the package
 * does not contain, in manifest order. Names are relative to the export.json
 * folder. Folder entries are skipped because ZIP tools often omit directory
 * records; exports without a manifest (older plugins) are not checked.
 */
export function findMissingManifestFiles(zipFiles: unknown, available: ReadonlySet<string>) {
  if (!Array.isArray(zipFiles)) return [];
  const missing: string[] = [];
  for (const entry of zipFiles) {
    if (typeof entry !== "string") continue;
    const name = entry.replaceAll("\\", "/");
    if (!name || name.endsWith("/") || /(^|\/)export\.json$/i.test(name)) continue;
    if (!available.has(name) && !missing.includes(name)) missing.push(name);
  }
  return missing;
}

/** Studio Turbo stops validation with this error (D169). */
export function packageFilesMissingFinding(missing: string[]): Finding {
  const message = `Package files are missing: ${missing.join(", ")}`;
  return {
    ...makeFinding({ ruleId: "assets.package-files-missing", severity: "error", confidence: "high", title: "Package files are missing", message }),
    category: "Assets",
    reason: `export.json lists ${missing.length === 1 ? "this file" : `these ${missing.length} files`} in the package, but the ZIP does not contain ${missing.length === 1 ? "it" : "them"}. Studio rejects the package.`,
    suggestedFix: "Re-export the package from Photoshop so every listed file is written, then upload the new ZIP.",
  };
}
