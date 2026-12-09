import { readFileSync } from "node:fs";
import ts from "typescript";

const root = new URL("../../", import.meta.url);
const loaded = new Map();

/**
 * Loads a project TypeScript module for a Node test, resolving its `@/`
 * imports the same way. Each module is transpiled once per test file.
 */
export function loadTsModule(specifier) {
  const path = specifier.startsWith("@/") ? specifier.slice(2) : specifier;
  const file = path.endsWith(".ts") ? path : `${path}.ts`;
  if (loaded.has(file)) return loaded.get(file).exports;
  const record = { exports: {} };
  loaded.set(file, record);
  const output = ts.transpileModule(readFileSync(new URL(file, root), "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
  }).outputText;
  new Function("exports", "module", "require", output)(record.exports, record, loadTsModule);
  return record.exports;
}
