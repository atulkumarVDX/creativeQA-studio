import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { readFileSync } from "node:fs";
import test from "node:test";
import * as ts from "typescript";

const require = createRequire(import.meta.url);
const fflate = require("fflate");
const source = readFileSync(new URL("../../features/package-loading/read-package.ts", import.meta.url), "utf8");
const javascript = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText;

function loadPackageReader() {
  const compiledModule = { exports: {} };
  new Function("require", "module", "exports", javascript)((name) => {
    if (name === "fflate") return fflate;
    if (name === "@/lib/map-preview") {
      return {
        buildMapPreviewConfig: () => null,
        getMapPreviewAssetNames: () => ["pin-1.png"],
      };
    }
    if (name === "@/config/package") return { MAX_PACKAGE_SIZE_BYTES: 600 * 1024 * 1024 };
    throw new Error(`Unexpected package reader dependency: ${name}`);
  }, compiledModule, compiledModule.exports);
  return compiledModule.exports.readPackage;
}

test("map assets are extracted from the package buffer already read for preview", async () => {
  const archive = fflate.zipSync({
    "export.json": fflate.strToU8(JSON.stringify({ rawLayers: [], customAssets: [] })),
    "pin-1.png": new Uint8Array([1, 2, 3]),
  });
  let arrayBufferReads = 0;
  const file = {
    name: "map-package.zip",
    type: "application/zip",
    size: archive.byteLength,
    async arrayBuffer() {
      arrayBufferReads += 1;
      return archive.buffer.slice(archive.byteOffset, archive.byteOffset + archive.byteLength);
    },
  };

  const packageData = await loadPackageReader()(file, "");

  assert.equal(arrayBufferReads, 1);
  assert.deepEqual(packageData.packageFiles.map(([name]) => name).sort(), ["export.json", "pin-1.png"]);
});
