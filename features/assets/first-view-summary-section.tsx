import { formatBytes, type AssetRecord, type PackageSummary } from "@/lib/qa-engine";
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
          <p>Per-size estimates. The total includes first-view images and teaser logos; video and poster are separate.</p>
        </div>
      </div>
      <p className="first-view-method-note">
        Totals use ZIP file sizes. Fonts and CSS/JS candidates are reported separately, not included in the total.
        Video and posters are excluded; a poster may be absent from the ZIP and its size unavailable.
        Desktop Expandable sizes share the 970x546 first-tab image set when available; other artboards use their own selection.
        Confirm actual first-view loading in production before sign-off.
      </p>

      {breakdowns.length ? <div className="first-view-card-grid">
        {breakdowns.map(view => (
          <article className="first-view-card" key={view.artboard}>
            <header className="first-view-card-heading">
              <h3>{view.artboard}</h3>
              <span className="asset-status warning">
                {view.status === "over-limit" ? "Potential overage" : "Verify estimate"}
              </span>
            </header>
            <dl className="first-view-metrics">
              <div><dt>Images</dt><dd>{view.imageCount} files · {formatBytes(view.imageBytes)}</dd></div>
              <div><dt>Teaser logo · included</dt><dd>{view.teaserLogoStatus === "missing"
                ? "Not found in ZIP · 0 B included"
                : `${view.teaserLogoCount} files · ${formatBytes(view.teaserLogoBytes)}`}</dd></div>
              <div><dt>CSS / JS · separate</dt><dd>{formatBytes(view.styleScriptBytes)}</dd></div>
              <div><dt>Fonts · separate</dt><dd>{formatBytes(view.fontBytes)}</dd></div>
              <div>
                <dt>Primary poster · excluded</dt>
                <dd>{view.posterCount
                  ? `${view.posterCount} files · ${formatBytes(view.posterBytes)}`
                  : view.posterStatus === "ambiguous" ? "Multiple candidates · not counted"
                    : view.posterStatus === "not-in-package" ? "Not present in ZIP · bytes unavailable"
                      : view.posterStatus === "not-applicable" ? "No primary video"
                        : `0 files · ${formatBytes(view.posterBytes)}`}
                </dd>
              </div>
            </dl>
            <div className={`first-view-total ${view.status === "over-limit" ? "over-limit" : ""}`}>
              <div>
                <span>First-view total · images + teaser logo</span>
                <strong>{formatBytes(view.totalBytes)} / 500 KB</strong>
                <small>{view.totalBytes.toLocaleString()} / 500,000 bytes</small>
              </div>
              <button type="button" onClick={() => onSelectScope(view.artboard)}>View these assets</button>
            </div>
            {view.primaryVideos.length > 0 && <div className="first-view-video">
              <strong>Primary video · excluded from total</strong>
              {view.primaryVideos.map(video => (
                <span key={video.name}>{video.name} · {formatBytes(video.uncompressedSize)} · {formatDuration(video.durationSeconds)}</span>
              ))}
            </div>}
          </article>
        ))}
      </div> : <p className="first-view-empty">No first-view assets are associated with this size.</p>}

      {otherVideos.length > 0 && <div className="other-video-summary">
        <strong>Other packaged videos · excluded from the first-view total</strong>
        <span>{otherVideos.length} files · {formatBytes(otherVideos.reduce((total, asset) => total + asset.uncompressedSize, 0))}</span>
      </div>}
    </section>
  );
}
