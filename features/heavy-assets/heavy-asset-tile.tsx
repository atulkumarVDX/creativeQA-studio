import { FileQuestion, ImageOff } from "lucide-react";
import { useState } from "react";
import type { HeavyAsset } from "@/features/heavy-assets/heavy-asset-sets";

/** Bytes as the panel shows them: Studio's 1,024-byte KB. */
export function formatKilobytes(bytes: number) {
  if (bytes < 1024) return `${bytes} B`;
  const kb = bytes / 1024;
  return `${kb < 10 ? kb.toFixed(1) : Math.round(kb).toLocaleString("en-US")} KB`;
}

type HeavyAssetTileProps = {
  asset: HeavyAsset;
  url?: string;
  loading: boolean;
  selected: boolean;
  onToggle: () => void;
};

/** One counted file: thumbnail, size, share of the set and how many sets use it. Clicking the thumbnail toggles it. */
export function HeavyAssetTile({ asset, url, loading, selected, onToggle }: HeavyAssetTileProps) {
  const fileName = asset.name.split("/").pop() || asset.name;
  // Pixel size helps spot art exported far larger than it displays.
  const [pixels, setPixels] = useState("");
  const meta = [pixels, asset.setCount > 1 ? `In ${asset.setCount} image sets` : ""].filter(Boolean).join(" · ") || "This set only";
  return (
    <li className={`heavy-tile${selected ? " selected" : " deselected"}`}>
      <label className="heavy-thumb">
        {/* eslint-disable-next-line @next/next/no-img-element -- Vite app: the thumbnail is a local blob URL. */}
        {url ? <img src={url} alt="" loading="lazy" decoding="async" onLoad={event => setPixels(`${event.currentTarget.naturalWidth}×${event.currentTarget.naturalHeight}`)} />
          : asset.isImage ? <ImageOff aria-hidden="true" className={loading ? "pulse" : ""} /> : <FileQuestion aria-hidden="true" />}
        <input type="checkbox" checked={selected} onChange={onToggle} aria-label={`Select ${fileName}`} />
        <span className="heavy-share">{Math.round(asset.share * 100)}%</span>
      </label>
      <div className="heavy-caption">
        <span className="heavy-name" title={asset.name}>{fileName}</span>
        <strong className="heavy-size">{formatKilobytes(asset.bytes)}</strong>
        <span className="heavy-meta" title={asset.reason}>{meta}</span>
      </div>
    </li>
  );
}
