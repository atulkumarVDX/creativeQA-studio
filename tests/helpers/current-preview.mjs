import { readFileSync } from "node:fs";

const root = new URL("../../", import.meta.url);

/** Path of the preview build named by preview/current-preview.ts. */
export function currentPreviewPath() {
  const pointer = readFileSync(new URL("preview/current-preview.ts", root), "utf8");
  const path = pointer.match(/path:\s*"([^"]+\.html)"/)?.[1];
  if (!path) throw new Error("preview/current-preview.ts does not name a preview HTML path.");
  return path;
}

/** Regression tests read the current build, so they guard what ships today. */
export function currentPreviewHtml() {
  return readFileSync(new URL(currentPreviewPath(), root), "utf8");
}
