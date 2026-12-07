import { useState } from "react";
import { buildFirstViewBreakdowns } from "@/features/assets/first-view-summary";
import type { StudioSession } from "@/features/studio-session/use-studio-session";
import { FIRST_VIEW_BUDGET_BYTES } from "@/lib/qa-engine/asset-analysis";
import { formatBytes, type PackageSummary, type Severity } from "@/lib/qa-engine";
import { PackageGlance } from "@/features/ux-prototype/package-glance";
import { BlurredStill, MainUnitThumb, PlayBadge, TeaserThumb } from "@/features/ux-prototype/overview-thumbnails";
import type { MainUnitSnapshot, MainUnitThumbnail } from "@/features/ux-prototype/use-main-unit-thumbnail";

type PrototypeOverviewProps = {
  session: StudioSession;
  summary: PackageSummary;
  thumbnail: MainUnitThumbnail;
  onReplace: () => void;
  onOpenSection: (section: string) => void;
  onShowSeverity: (severity: Severity) => void;
};

const plural = (count: number, word: string) => `${count} ${word}${count === 1 ? "" : "s"}`;
const kb = (bytes: number) => `${(bytes / 1000).toFixed(1).replace(/\.0$/, "")}`;
const clock = (seconds: number) => `${Math.floor(seconds / 60)}:${String(Math.round(seconds % 60)).padStart(2, "0")}`;

type CardsProps = Pick<PrototypeOverviewProps, "session" | "summary" | "thumbnail" | "onOpenSection">;

/** Each card shows its own output (approved canvas, board 2b, option A). */
function CreativeCards({ session, summary, thumbnail, onOpenSection }: CardsProps) {
  const { teaserWorkflow, ctvOttWorkflow, bucketCounts } = session;
  const open = bucketCounts.fix + bucketCounts.check;
  const teaserBusy = teaserWorkflow.teaserGenerationStatus === "rendering";
  const ctvShown = ctvOttWorkflow.formats.length > 0 || ctvOttWorkflow.status !== "idle";
  const ctvName = ctvOttWorkflow.formats.map(format => format.toUpperCase()).join(" + ") || "CTV/OTT";
  const ctvMeta = { idle: "Not started", rendering: "Generating video", ready: `${ctvName} preview ready`, error: "Preview failed", missing: "Not in this package", cancelled: "Rendering cancelled" } as Record<string, string>;
  return <>
    <button type="button" className="p-card p-view-card" onClick={() => onOpenSection("preview")}>
      <span className="p-view-thumb p-thumb-dark"><MainUnitThumb thumbnail={thumbnail} fallback={summary.ctaReferenceArtboard ?? summary.artboards[0]} /></span>
      <span className="p-view-meta"><span><strong>Main Unit</strong><span>{plural(summary.artboards.length, "size")} · {plural(summary.tabs.length, "tab")} · {plural(open, "issue")} pinned</span></span><span className="p-arrow" aria-hidden="true">→</span></span>
    </button>
    <button type="button" className="p-card p-view-card" disabled={!teaserWorkflow.teaserMedia && !teaserBusy} onClick={() => onOpenSection("teasers")}>
      <span className="p-view-thumb p-thumb-dark">{teaserWorkflow.teaserMedia?.video ? <TeaserThumb artboards={summary.artboards} media={teaserWorkflow.teaserMedia} layouts={teaserWorkflow.teaserLayouts} /> : <span className="p-thumb-note">{teaserWorkflow.teaserMedia ? "Teaser preview" : teaserBusy ? "Generating teasers…" : "No teaser media"}</span>}</span>
      <span className="p-view-meta"><span><strong>Teasers</strong><span>{teaserWorkflow.teaserMedia ? `${plural(summary.artboards.length, "teaser format")} ready` : teaserBusy ? "Generating — not ready yet" : "Not in this package"}</span></span>{teaserWorkflow.teaserMedia && <span className="p-arrow" aria-hidden="true">→</span>}</span>
    </button>
    {ctvShown && <CtvCard session={session} name={ctvName} meta={ctvMeta[ctvOttWorkflow.status] ?? ctvOttWorkflow.status} snapshot={thumbnail.snapshot} onOpen={() => onOpenSection("ctvOtt")} />}
  </>;
}

type CtvCardProps = { session: StudioSession; name: string; meta: string; snapshot: MainUnitSnapshot | null; onOpen: () => void };

/** The CTV/OTT card: opens the page, and cancels or restarts the render in place. */
function CtvCard({ session, name, meta, snapshot, onOpen }: CtvCardProps) {
  const { status, formats, videos } = session.ctvOttWorkflow;
  const [seconds, setSeconds] = useState<number | null>(null);
  const format = formats.find(item => videos[item]);
  const video = status === "ready" && format ? videos[format] : undefined;
  const action = status === "rendering"
    ? <button type="button" className="p-btn large" onClick={session.ctvOttWorkflow.cancel}>Cancel</button>
    : status === "cancelled" || status === "error"
      ? <button type="button" className="p-btn large" onClick={session.retryCtvOtt}>Render again</button>
      : status === "ready" ? <span className="p-arrow" aria-hidden="true">→</span> : null;
  // While rendering, the dimmed Main Unit still stands in; once ready, the video's first frame.
  const thumb = video
    ? <><video src={`${video}#t=0.1`} muted playsInline preload="metadata" className="p-thumb-contain" onLoadedMetadata={event => setSeconds(event.currentTarget.duration)} /><PlayBadge />
      </>
    : <>{snapshot && <BlurredStill src={snapshot.dataUrl} dim />}
      <span className="p-thumb-over">{status === "rendering" && <span className="p-indeterminate" aria-hidden="true"><span /></span>}
        {status !== "rendering" && <span className="p-thumb-note">{name}</span>}</span></>;
  // A package without a CTV/OTT artboard: the card keeps its place, greyed out, as Teasers does.
  const absent = status === "missing";
  return <div className={`p-card p-view-card p-view-split${absent ? " p-view-absent" : ""}`}>
    <span className={`p-view-thumb${video ? " p-thumb-dark" : ""}`}>{thumb}</span>
    <span className="p-view-meta"><button type="button" className="p-view-open" disabled={absent} onClick={onOpen}><strong>CTV/OTT</strong><span>{video && seconds && Number.isFinite(seconds) ? `${meta} · ${clock(seconds)}` : meta}</span></button>{action}</span>
  </div>;
}

/** Package home (approved canvas, board 2): the creative, how the review stands, and where to go next. */
export function PrototypeOverview({ session, summary, thumbnail, onReplace, onOpenSection, onShowSeverity }: PrototypeOverviewProps) {
  const { bucketCounts, progress, sourcePackage, totalBytes, previewSizeCount } = session;
  const percent = progress.total ? Math.round(progress.reviewed / progress.total * 100) : 100;
  const firstViews = buildFirstViewBreakdowns(summary.assets, summary.firstViews);
  const over = firstViews.filter(view => view.status === "over-limit");
  // The reference size, then up to two sizes over budget; the rest are summed up.
  const shown = [...firstViews.filter(view => view.artboard === summary.ctaReferenceArtboard), ...over.filter(view => view.artboard !== summary.ctaReferenceArtboard)].slice(0, 3);
  const moreOver = over.filter(view => !shown.includes(view)).length;
  const rest = firstViews.length - shown.length - moreOver;
  const toReview = bucketCounts.fix + bucketCounts.check;
  const count = (value: number, tone: string) => <strong className={`p-big ${value ? tone : "p-num-zero"}`}>{value}</strong>;

  return <div className="p-page" role="tabpanel">
    <section className="p-hero">
      <div>
        <h1>{summary.creativeName}</h1>
        <p className="p-muted p-small">{summary.sourceFile} · {plural(previewSizeCount ?? summary.artboards.length, "size")} · {plural(summary.tabs.length, "tab")} · {formatBytes(sourcePackage?.size || totalBytes)} · {plural(summary.assets.length, "file")}</p>
        <p className="p-hero-summary"><strong>{toReview ? `${plural(toReview, "issue")} to review before handoff` : "Nothing to review before handoff"}</strong> · {bucketCounts.fix} must fix · {bucketCounts.check} to check · {plural(bucketCounts.fyi, "FYI note")}</p>
      </div>
      <div className="p-hero-actions">
        <button type="button" className="p-btn large" onClick={onReplace}>Replace ZIP</button>
        <button type="button" className="p-btn primary large" onClick={() => onOpenSection("preview")}>Review in Main Unit</button>
      </div>
    </section>

    {/* One grid in reading order: the creative cards, then the review and package cards. */}
    <section className="p-overview-grid" aria-label="Package overview">
      <CreativeCards session={session} summary={summary} thumbnail={thumbnail} onOpenSection={onOpenSection} />
      <article className="p-card p-box">
        <h2>Review summary</h2>
        <div className="p-counts">
          <button type="button" onClick={() => onShowSeverity("error")}><span className="p-stat-label">Must fix</span>{count(bucketCounts.fix, "p-num-fix")}</button>
          <button type="button" onClick={() => onShowSeverity("warning")}><span className="p-stat-label">Check</span>{count(bucketCounts.check, "p-num-check")}</button>
          <button type="button" onClick={() => onShowSeverity("info")}><span className="p-stat-label">FYI</span>{count(bucketCounts.fyi, "p-num-fyi")}</button>
        </div>
        <div className="p-progress p-progress-stacked"><span className="p-track"><span style={{ width: `${percent}%` }} /></span><span>{progress.reviewed} of {progress.total} reviewed</span></div>
      </article>
      <article className="p-card p-box">
        <h2>Package at a glance</h2>
        <PackageGlance summary={summary} />
      </article>
      <article className="p-card p-box">
        <h2>First-view assets</h2>
        {shown.map(view => <span className="p-row" key={view.artboard}><span>{view.artboard}</span>
          <strong className={view.status === "over-limit" ? "p-num-check" : ""}>{kb(view.totalBytes)} / {kb(FIRST_VIEW_BUDGET_BYTES)} KB{view.status === "over-limit" && " · over"}</strong></span>)}
        {moreOver > 0 && <span className="p-row"><span>{plural(moreOver, "other size")}</span><strong className="p-num-check">over {kb(FIRST_VIEW_BUDGET_BYTES)} KB</strong></span>}
        {rest > 0 && <span className="p-row"><span>{plural(rest, moreOver ? "size" : "other size")}</span><strong>under {kb(FIRST_VIEW_BUDGET_BYTES)} KB</strong></span>}
        {!firstViews.length && <span className="p-muted">No first-view data for this package.</span>}
        <button type="button" className="p-link p-link-flush" onClick={() => onOpenSection("assets")}>View all {summary.assets.length} assets →</button>
      </article>
    </section>
  </div>;
}
