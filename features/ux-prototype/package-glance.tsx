import { formatBytes, type PackageSummary } from "@/lib/qa-engine";

const SWATCHES = 8;

/** Package at a glance: one labelled row per kind of content, as in the main app. */
export function PackageGlance({ summary }: { summary: PackageSummary }) {
  const flagged = new Set(summary.assets.filter(asset => asset.validationErrors.length || asset.validationWarnings.length).map(asset => asset.name));
  const flaggedVideos = summary.videos.filter(video => flagged.has(video.path)).length;
  const componentCount = summary.components.reduce((sum, item) => sum + item.unique, 0);
  const rows: { label: string; value: React.ReactNode }[] = [
    { label: `CTAs${summary.ctaReferenceArtboard ? ` (${summary.ctaReferenceArtboard})` : ""}`, value: summary.ctaCount ?? "—" },
    { label: `Videos (${summary.videos.length})`, value: summary.videos.length ? <>
      {summary.videos.map(video => <span key={video.path} className="p-glance-line">{video.name} · {formatBytes(video.size)}</span>)}
      {flaggedVideos > 0 && <span className="p-glance-line p-num-check">{flaggedVideos} to check</span>}
    </> : "None" },
    { label: `Tabs (${summary.tabs.length})`, value: summary.tabs.join(" · ") || "None" },
    { label: `Components (${componentCount})`, value: summary.components.length ? summary.components.map(item => `${item.name} (${item.unique})`).join(" · ") : "None found" },
    { label: `Fonts (${summary.fonts.length})`, value: summary.fonts.join(" · ") || "None" },
    { label: `Colors (${summary.colorCount})`, value: <span className="p-swatches">{summary.colors.slice(0, SWATCHES).map(color =>
      <span key={color.hex} className="p-swatch"><span style={{ background: color.hex }} aria-hidden="true" />{color.hex}</span>)}
      {summary.colorCount > SWATCHES && <span className="p-muted">+{summary.colorCount - SWATCHES} more</span>}</span> },
  ];
  return <dl className="p-glance">{rows.map(row => <div key={row.label}><dt>{row.label}</dt><dd>{row.value}</dd></div>)}</dl>;
}
