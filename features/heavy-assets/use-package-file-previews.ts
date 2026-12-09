import { useCallback, useEffect, useRef, useState } from "react";
import { mimeTypeFor, readPackageFiles } from "@/features/heavy-assets/package-file-access";

export type PreviewStatus = "idle" | "loading" | "ready" | "error";

/**
 * Reads the listed package files from the open ZIP, keeps their bytes for
 * downloads and gives image files an object URL for thumbnails. Everything
 * stays in the browser; URLs are released when the package changes.
 */
export function usePackageFilePreviews(sourcePackage: Blob | null, paths: readonly string[], imagePaths: ReadonlySet<string>) {
  const cache = useRef(new Map<string, Uint8Array>());
  const urlsRef = useRef(new Map<string, string>());
  const [urls, setUrls] = useState<ReadonlyMap<string, string>>(new Map());
  // The last request that finished, and whether it failed; status is derived from them.
  const [settled, setSettled] = useState<{ key: string; failed: boolean } | null>(null);

  // A new package starts with an empty cache.
  useEffect(() => {
    const created = urlsRef.current;
    cache.current = new Map();
    return () => {
      created.forEach(url => URL.revokeObjectURL(url));
      created.clear();
      setUrls(new Map());
    };
  }, [sourcePackage]);

  const load = useCallback(async (wanted: readonly string[]) => {
    if (!sourcePackage) throw new Error("The package is no longer open.");
    const missing = wanted.filter(path => !cache.current.has(path));
    if (missing.length) {
      const read = await readPackageFiles(sourcePackage, missing);
      read.forEach((data, path) => cache.current.set(path, data));
    }
    return new Map(wanted.filter(path => cache.current.has(path)).map(path => [path, cache.current.get(path)!]));
  }, [sourcePackage]);

  const key = paths.join("\n");
  useEffect(() => {
    if (!sourcePackage || !key) return;
    let cancelled = false;
    load(key.split("\n")).then(files => {
      if (cancelled) return;
      files.forEach((data, path) => {
        if (!imagePaths.has(path) || urlsRef.current.has(path)) return;
        urlsRef.current.set(path, URL.createObjectURL(new Blob([data.slice()], { type: mimeTypeFor(path) })));
      });
      setUrls(new Map(urlsRef.current));
      setSettled({ key, failed: false });
    }).catch(cause => {
      console.warn("Could not read first-view files for thumbnails.", cause);
      if (!cancelled) setSettled({ key, failed: true });
    });
    return () => { cancelled = true; };
  }, [sourcePackage, key, imagePaths, load]);

  const status: PreviewStatus = !sourcePackage || !key ? "idle" : settled?.key !== key ? "loading" : settled.failed ? "error" : "ready";
  return { urls, status, load };
}
