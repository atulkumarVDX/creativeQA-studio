import { readFileSync } from "node:fs";

// The Studio workspace page delegates its package session to a shared hook,
// so structure checks read the page together with that session code.
const WORKSPACE_FILES = [
  "app/page.tsx",
  "features/studio-session/use-studio-session.ts",
  "features/studio-session/studio-config.ts",
  "features/ctv-ott/ctv-ott-section.tsx",
];

export function workspaceSource() {
  return WORKSPACE_FILES.map(file => readFileSync(new URL(`../../${file}`, import.meta.url), "utf8")).join("\n");
}
