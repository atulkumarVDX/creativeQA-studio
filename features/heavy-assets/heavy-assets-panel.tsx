import { Clock, Download, Wand2 } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { buildHeavyAssetSets, heavyAssetsArchiveName } from "@/features/heavy-assets/heavy-asset-sets";
import type { HeavyAssetsSource } from "@/features/heavy-assets/heavy-assets-context";
import { formatKilobytes, HeavyAssetTile } from "@/features/heavy-assets/heavy-asset-tile";
import { downloadPackageFiles } from "@/features/heavy-assets/package-file-access";
import { usePackageFilePreviews } from "@/features/heavy-assets/use-package-file-previews";
import { FIRST_VIEW_LIMIT_BYTES, studioKilobytes } from "@/lib/qa-engine/first-view";
import "@/features/heavy-assets/heavy-assets.css";

const LIMIT_KB = studioKilobytes(FIRST_VIEW_LIMIT_BYTES);

/**
 * The files behind each over-limit first view, biggest first. Every file
 * starts selected; Download (and Optimise, planned for the next release) act
 * on the selection, so unticking a file leaves it out.
 */
export function HeavyAssetsPanel({ source }: { source: HeavyAssetsSource }) {
  const sets = useMemo(() => buildHeavyAssetSets(source.assets, source.firstViews, FIRST_VIEW_LIMIT_BYTES).filter(set => set.status === "over-limit"),
    [source.assets, source.firstViews]);
  const [artboard, setArtboard] = useState(sets[0]?.artboard ?? "");
  // Files unticked per set; everything else is selected.
  const [unticked, setUnticked] = useState<Record<string, string[]>>({});
  const allBox = useRef<HTMLInputElement>(null);
  const [downloadError, setDownloadError] = useState("");
  const current = sets.find(set => set.artboard === artboard) ?? sets[0];
  const paths = useMemo(() => current?.assets.map(asset => asset.name) ?? [], [current]);
  const imagePaths = useMemo(() => new Set(current?.assets.filter(asset => asset.isImage).map(asset => asset.name) ?? []), [current]);
  const previews = usePackageFilePreviews(source.sourcePackage, paths, imagePaths);
  const excluded = new Set(current ? unticked[current.artboard] ?? [] : []);
  const chosen = current?.assets.filter(asset => !excluded.has(asset.name)) ?? [];
  const partial = chosen.length > 0 && chosen.length < paths.length;
  useEffect(() => { if (allBox.current) allBox.current.indeterminate = partial; }, [partial]);
  if (!current) return null;

  const chosenBytes = chosen.reduce((sum, asset) => sum + asset.bytes, 0);
  const scale = Math.max(current.totalBytes, FIRST_VIEW_LIMIT_BYTES * 1.08);
  const toggle = (path: string) => setUnticked(all => {
    const next = new Set(all[current.artboard] ?? []);
    if (next.has(path)) next.delete(path); else next.add(path);
    return { ...all, [current.artboard]: [...next] };
  });
  const toggleAll = () => setUnticked(all => ({ ...all, [current.artboard]: chosen.length === paths.length ? [...paths] : [] }));
  const download = (wanted: string[]) => {
    setDownloadError("");
    previews.load(wanted)
      .then(files => {
        if (!files.size) throw new Error("No files could be read from the package.");
        downloadPackageFiles(files, heavyAssetsArchiveName(source.sourceFile, current.artboard));
      })
      .catch(cause => setDownloadError(cause instanceof Error ? cause.message : "Download failed."));
  };

  return (
    <section className="heavy-assets" aria-label="Files counted in the first view">
      <div className="heavy-sets" role="group" aria-label="Image sets over 1 MB">
        {sets.map(set => <button type="button" key={set.artboard} aria-pressed={set.artboard === current.artboard}
          className={set.artboard === current.artboard ? "active" : ""} onClick={() => setArtboard(set.artboard)}>
          {set.artboard} · {studioKilobytes(set.totalBytes).toLocaleString("en-US")} KB</button>)}
      </div>
      <div className="heavy-set-head">
        <span>{current.products.length ? current.products.join(" · ") : current.artboard}</span>
        <span><strong>{studioKilobytes(current.totalBytes).toLocaleString("en-US")} KB</strong> / {LIMIT_KB.toLocaleString("en-US")} KB</span>
      </div>
      <div className="heavy-bar" role="img" aria-label={`${studioKilobytes(current.totalBytes)} KB of ${LIMIT_KB} KB`}>
        <span className="heavy-bar-fill" style={{ width: `${Math.min(100, current.totalBytes / scale * 100)}%` }} />
        <span className="heavy-bar-limit" style={{ left: `${FIRST_VIEW_LIMIT_BYTES / scale * 100}%` }} />
      </div>
      <p className="heavy-note"><span>Reduce by {formatKilobytes(current.overBytes)} to pass</span><span>Packaged files only · video not counted</span></p>
      {previews.status === "error" && <p className="heavy-error" role="alert">Thumbnails could not be read from the ZIP. Sizes and downloads still use the package listing.</p>}
      <ul className="heavy-grid">
        {current.assets.map(asset => <HeavyAssetTile key={asset.name} asset={asset} url={previews.urls.get(asset.name)} loading={previews.status === "loading"}
          selected={!excluded.has(asset.name)} onToggle={() => toggle(asset.name)} />)}
      </ul>
      {downloadError && <p className="heavy-error" role="alert">{downloadError}</p>}
      <div className="heavy-actions">
        <label className="heavy-all"><input ref={allBox} type="checkbox" checked={chosen.length === paths.length} onChange={toggleAll} />All</label>
        <span className="heavy-selection" aria-live="polite">{chosen.length
          ? `${chosen.length} of ${paths.length} files · ${formatKilobytes(chosenBytes)} · downloads as ${chosen.length === 1 ? "the file" : "a ZIP"}`
          : "Select at least one file"}</span>
        <button type="button" disabled title="Planned for the next release" aria-label="Optimise, planned for the next release"><Wand2 aria-hidden="true" />Optimise<Clock aria-hidden="true" className="heavy-soon-icon" /></button>
        <button type="button" disabled={!chosen.length} onClick={() => download(chosen.map(asset => asset.name))}><Download aria-hidden="true" />Download</button>
      </div>
    </section>
  );
}
