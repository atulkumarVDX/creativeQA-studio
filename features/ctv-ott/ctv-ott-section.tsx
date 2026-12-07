import { CircleAlert, LoaderCircle } from "lucide-react";
import type { CtvOttFormat } from "@/features/ctv-ott/render-package";
import type { useCtvOttWorkflow } from "@/features/ctv-ott/use-ctv-ott-workflow";

type CtvOttWorkflow = ReturnType<typeof useCtvOttWorkflow>;

export function ctvOttViewLabel(formats: CtvOttFormat[]) {
  return formats.length === 2 ? "View CTV/OTT" : `View ${formats[0]?.toUpperCase() || "CTV/OTT"}`;
}

type CtvOttSectionProps = {
  workflow: CtvOttWorkflow;
  /** Offered only where the shell supports it; without them the page is unchanged. */
  onCancel?: () => void;
  onRetry?: () => void;
  actionClassName?: string;
};

/** The generated CTV/OTT teaser videos with their rendering, cancelled and error states. */
export function CtvOttSection({ workflow, onCancel, onRetry, actionClassName = "" }: CtvOttSectionProps) {
  const retry = onRetry && <button type="button" className={actionClassName} onClick={onRetry}>Render again</button>;
  return <div role="tabpanel" className="workspace-content ctv-ott-page">
    <section className="page-title"><span className="eyebrow">TEASER PREVIEW</span><h1>{ctvOttViewLabel(workflow.formats)}</h1><p>Automatically generated from the detected package theme.</p></section>
    {workflow.status === "rendering" && <section className="ctv-ott-state" role="status"><LoaderCircle className="spin" /><div><strong>Generating CTV/OTT teaser preview…</strong><span>This can take a few minutes. Rendering uses part of your CPU, so you can keep working meanwhile.</span></div>{onCancel && <button type="button" className={actionClassName} onClick={onCancel}>Cancel</button>}</section>}
    {workflow.status === "cancelled" && <section className="ctv-ott-state" role="status"><CircleAlert /><div><strong>Rendering cancelled</strong><span>No CTV/OTT preview was made for this package.</span></div>{retry}</section>}
    {workflow.status === "error" && <section className="ctv-ott-state error" role="alert"><CircleAlert /><div><strong>CTV/OTT preview unavailable</strong><span>{workflow.error}</span></div>{retry}</section>}
    {workflow.status === "missing" && <section className="ctv-ott-state error" role="alert"><CircleAlert /><div><strong>CTV/OTT assets missing</strong><span>{workflow.error}</span></div></section>}
    {workflow.status === "ready" && <div className="ctv-ott-video-grid">{workflow.formats.map(format => <article key={format} className="ctv-ott-video-card"><h2>{format.toUpperCase()} preview</h2><video src={workflow.videos[format]} controls autoPlay muted loop playsInline controlsList="nodownload" aria-label={`${format.toUpperCase()} teaser preview`} /></article>)}</div>}
  </div>;
}
