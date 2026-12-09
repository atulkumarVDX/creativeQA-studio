import { unzip, zipSync } from "fflate";

const MIME_TYPES: Record<string, string> = {
  avif: "image/avif", bmp: "image/bmp", gif: "image/gif", jpeg: "image/jpeg", jpg: "image/jpeg",
  png: "image/png", svg: "image/svg+xml", webp: "image/webp",
};

export function mimeTypeFor(name: string) {
  return MIME_TYPES[name.toLowerCase().match(/\.([a-z0-9]+)$/)?.[1] || ""] || "application/octet-stream";
}

function normalize(name: string) { return name.replaceAll("\\", "/"); }

/**
 * Reads package files by their path relative to export.json, as Assets lists
 * them. The entry inside export.json's folder wins; otherwise an exact entry,
 * then any entry ending in "/<path>".
 */
export async function readPackageFiles(file: Blob, relativePaths: readonly string[]): Promise<Map<string, Uint8Array>> {
  const wanted = new Set(relativePaths.map(normalize));
  if (!wanted.size) return new Map();
  const matchOf = (entryName: string) => {
    const name = normalize(entryName);
    if (wanted.has(name)) return name;
    for (const path of wanted) if (name.endsWith(`/${path}`)) return path;
    return null;
  };
  let exportFolder = "";
  const bytes = new Uint8Array(await file.arrayBuffer());
  const entries = await new Promise<Record<string, Uint8Array>>((resolve, reject) => {
    unzip(bytes, {
      filter: entry => {
        const name = normalize(entry.name);
        if (name.startsWith("__MACOSX/")) return false;
        if (/(^|\/)export\.json$/i.test(name)) exportFolder = name.slice(0, name.length - "export.json".length);
        return matchOf(name) !== null;
      },
    }, (cause, result) => cause ? reject(cause) : resolve(result));
  });
  const rank = (entryName: string, path: string) => entryName === exportFolder + path ? 0 : entryName === path ? 1 : 2;
  const found = new Map<string, { data: Uint8Array; rank: number }>();
  for (const [entryName, data] of Object.entries(entries)) {
    const name = normalize(entryName);
    const path = matchOf(name);
    if (!path) continue;
    const candidate = { data, rank: rank(name, path) };
    const current = found.get(path);
    if (!current || candidate.rank < current.rank) found.set(path, candidate);
  }
  return new Map([...found].map(([path, item]) => [path, item.data]));
}

export function saveBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 0);
}

/** One file downloads as itself; several download as a ZIP that keeps their package paths. */
export function downloadPackageFiles(files: Map<string, Uint8Array>, archiveName: string) {
  if (files.size === 1) {
    const [[path, data]] = [...files];
    saveBlob(new Blob([data.slice()], { type: mimeTypeFor(path) }), path.split("/").pop() || path);
    return;
  }
  // Images are already compressed, so the archive only stores them.
  const archive = zipSync(Object.fromEntries(files), { level: 0 });
  saveBlob(new Blob([archive.slice()], { type: "application/zip" }), archiveName);
}
