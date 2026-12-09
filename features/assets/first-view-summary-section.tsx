import { formatBytes, type AssetRecord, type PackageSummary } from "@/lib/qa-engine";
import { FIRST_VIEW_LIMIT_BYTES, studioKilobytes } from "@/lib/qa-engine/first-view";
import { buildFirstViewBreakdowns, getOtherVideos } from "./first-view-summary";

type FirstViewSummarySectionProps = {
  assets: AssetRecord[];
  firstViews: PackageSummary["firstViews"];
  scope: string;
  onSelectScope: (scope: string) => void;
};

function formatDuration(seconds?: number) {
  if (typeof seconds !== "number" || !Number.isFinite(seconds) || seconds <= 0) return "Duration unavailable";
  return `${Number(seconds.toFixed(1))} sec`;
}

export function FirstViewSummarySection({ assets, firstViews, scope, onSelectScope }: FirstViewSummarySectionProps) {
  if (!firstViews.length) return null;

  const breakdowns = buildFirstViewBreakdowns(assets, firstViews)
    .filter(view => scope === "all" || scope === "first-view" || view.artboard === scope);
  const otherVideos = getOtherVideos(assets);

  return (
    <section className="first-view-summary" aria-labelledby="first-view-summary-title">
      <div className="first-view-summary-heading">
        <div>
          <h2 id="first-view-summary-title">First-view assets</h2>
          <p>One card per first-tab image set, with the Studio products that use it. Studio blocks a set over 1 MB.</p>
        </div>
      </div>
      <p className="first-view-method-note">
        The checked total is first-tab images, the primary video&apos;s poster and the teaser logo, from ZIP file sizes,
        in Studio&apos;s units (1 KB = 1,024 bytes). Video, fonts and CSS/JS are not part of it; fonts have their own 1 MB limit.
        Studio generates a poster when the ZIP has none and adds it to its own figure, so Studio can report a few KB more.
      </p>

      {breakdowns.length ? <div className="first-view-card-grid">
        {breakdowns.map(view => (
          <article className="first-view-card" key={view.artboard}>
            <header className="first-view-card-heading">
              <h3>{view.artboard}</h3>
              <span className={`asset-status ${view.status === "over-limit" ? "error" : "referenced"}`}>
                {view.status === "over-limit" ? "Over 1 MB" : "Within 1 MB"}
              </span>
            </header>
            {view.products.length > 0 && <p className="first-view-products">{view.products.join(" · ")}</p>}
            <dl className="first-view-metrics">
              <div><dt>Images</dt><dd>{view.imageCount} files · {formatBytes(view.imageBytes)}</dd></div>
              <div><dt>Teaser logo · included</dt><dd>{view.teaserLogoStatus === "missing"
                ? "Not found in ZIP · 0 B included"
                : `${view.teaserLogoCount} files · ${formatBytes(view.teaserLogoBytes)}`}</dd></div>
              <div>
                <dt>Primary poster · included</dt>
                <dd>{view.posterCount
                  ? `${view.posterCount} files · ${formatBytes(view.posterBytes)}`
                  : view.posterStatus === "ambiguous" ? "Multiple candidates · not counted"
                    : view.posterStatus === "not-in-package" ? "Not in ZIP · Studio generates it"
                      : "No primary video"}
                </dd>
              </div>
              <div><dt>CSS / JS · separate</dt><dd>{formatBytes(view.styleScriptBytes)}</dd></div>
              <div><dt>Fonts · separate</dt><dd>{formatBytes(view.fontBytes)}</dd></div>
            </dl>
            <div className={`first-view-total ${view.status === "over-limit" ? "over-limit" : ""}`}>
              <div>
                <span>First view · images + poster + teaser logo</span>
                <strong>{studioKilobytes(view.totalBytes).toLocaleString()} KB / 1,024 KB</strong>
                <small>{view.totalBytes.toLocaleString()} / {FIRST_VIEW_LIMIT_BYTES.toLocaleString()} bytes</small>
              </div>
              <button type="button" onClick={() => onSelectScope(view.artboard)}>View these assets</button>
            </div>
            {view.primaryVideos.length > 0 && <div className="first-view-video">
              <strong>Primary video · not part of the limit</strong>
              {view.primaryVideos.map(video => (
                <span key={video.name}>{video.name} · {formatBytes(video.uncompressedSize)} · {formatDuration(video.durationSeconds)}</span>
              ))}
              <span>Studio first-view size with video: {view.studioTotalBytes.toLocaleString()} bytes</span>
            </div>}
          </article>
        ))}
      </div> : <p className="first-view-empty">No first-view assets are associated with this size.</p>}

      {otherVideos.length > 0 && <div className="other-video-summary">
        <strong>Other packaged videos · not part of the first view</strong>
        <span>{otherVideos.length} files · {formatBytes(otherVideos.reduce((total, asset) => total + asset.uncompressedSize, 0))}</span>
      </div>}
    </section>
  );
}
