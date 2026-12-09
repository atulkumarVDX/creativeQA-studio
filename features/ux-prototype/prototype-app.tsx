import { useEffect, useRef, useState } from "react";
import { ArrowLeft, Clapperboard, LoaderCircle } from "lucide-react";
import { TeaserPreview } from "@/components/teaser-preview";
import { AssetsSection } from "@/features/assets/assets-section";
import { CtvOttSection } from "@/features/ctv-ott/ctv-ott-section";
import { FeedbackDialog } from "@/features/feedback/feedback-dialog";
import { FindingsSection } from "@/features/findings/findings-section";
import { HeavyAssetsProvider } from "@/features/heavy-assets/heavy-assets-context";
import { BRIDGE_TOKEN, PREVIEW_VERSION } from "@/features/studio-session/studio-config";
import { useStudioSession } from "@/features/studio-session/use-studio-session";
import { useDynamicData } from "@/features/dynamic-data/use-dynamic-data";
import { MainUnitToolbar } from "@/features/ux-prototype/main-unit-toolbar";
import { buildPreviewControlsBridge } from "@/features/ux-prototype/preview-controls-bridge";
import { PrototypeHeader } from "@/features/ux-prototype/prototype-header";
import { PrototypeOverview } from "@/features/ux-prototype/prototype-overview";
import { PrototypeSidePanel } from "@/features/ux-prototype/prototype-side-panel";
import { ReplaceConfirm } from "@/features/ux-prototype/replace-confirm";
import { StartScreen } from "@/features/ux-prototype/start-screen";
import { useMainUnitThumbnail } from "@/features/ux-prototype/use-main-unit-thumbnail";
import { usePreviewControls } from "@/features/ux-prototype/use-preview-controls";
import { WorkspaceNav } from "@/features/ux-prototype/workspace-nav";
import "@/features/review-panel/review-panel.css";
import "@/features/ux-prototype/prototype.css";

const CONTROLS_BRIDGE = buildPreviewControlsBridge(BRIDGE_TOKEN);
/** Pages opened from inside a section; they offer a way back instead of a nav tab. */
const SUB_PAGES: Record<string, string> = { findings: "All findings", assets: "All assets" };

/** UX test shell: the approved layout around the real session, preview and findings. */
export default function PrototypeApp() {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [feedbackOpen, setFeedbackOpen] = useState(false);
  const [confirmReplace, setConfirmReplace] = useState(false);
  const [returnTo, setReturnTo] = useState("overview");
  const session = useStudioSession({ extraBridgeSource: CONTROLS_BRIDGE });
  const { iframeRef, srcDoc, onFrameLoad, summary, status, activeTab, setActiveTab, reviewPanel, bucketCounts, teaserWorkflow } = session;
  const { controls, send } = usePreviewControls(iframeRef, BRIDGE_TOKEN);
  const dynamicData = useDynamicData({ sourcePackage: summary ? session.sourcePackage : null, layerIndex: session.layerIndex, getMapConfig: session.getMapPreviewConfig, setMapConfig: session.setMapPreviewConfig });

  // The hint under the ad says what a click does right now.
  const inspecting = reviewPanel.inspecting && reviewPanel.pane === "component";
  const previewReady = controls !== null;
  useEffect(() => {
    send({ action: "set-hint", text: inspecting ? "Select element is on: click any element on the ad to inspect it." : "Click the tabs, arrows and dots in the creative to move between states." });
  }, [inspecting, previewReady, send]);

  const chooseFile = () => fileInputRef.current?.click();
  const replace = () => Object.keys(session.reviewMarks).length ? setConfirmReplace(true) : chooseFile();
  const openSection = (section: string) => {
    if (SUB_PAGES[section] && !SUB_PAGES[activeTab]) setReturnTo(activeTab);
    setActiveTab(section);
  };
  const showSeverity = (severity: Parameters<typeof session.showSeverityFindings>[0]) => {
    setReturnTo(activeTab);
    session.showSeverityFindings(severity);
  };
  const inMainUnit = Boolean(summary) && activeTab === "preview";
  // Overview cards: Desktop Expandable when the package has it, else the reference size.
  const thumbnailSize = summary?.artboards.find(size => size.toLowerCase() === "970x546") ?? summary?.ctaReferenceArtboard ?? summary?.artboards[0] ?? "";
  const thumbnail = useMainUnitThumbnail({ bridgeToken: BRIDGE_TOKEN, srcDoc, sourcePackage: summary ? session.sourcePackage : null, size: thumbnailSize, theme: session.theme, getMapConfig: session.getMapPreviewConfig });
  // The teaser still needs the teaser video, which otherwise loads when Teasers opens.
  const teaserLoadRef = useRef<{ file: File | null; load: () => Promise<void> }>({ file: null, load: teaserWorkflow.loadTeaserAssets });
  useEffect(() => { teaserLoadRef.current.load = teaserWorkflow.loadTeaserAssets; });
  const teaserSource = summary ? session.sourcePackage : null;
  useEffect(() => {
    if (!teaserSource || teaserLoadRef.current.file === teaserSource) return;
    teaserLoadRef.current.file = teaserSource;
    void teaserLoadRef.current.load();
  }, [teaserSource]);

  return <HeavyAssetsProvider summary={summary} sourcePackage={summary ? session.sourcePackage : null}><main className="proto">
    <input ref={fileInputRef} className="sr-only" type="file" accept=".zip,application/zip" disabled={session.captureBusy} onChange={event => { session.openPackage(event.target.files?.[0]); event.target.value = ""; }} />
    <PrototypeHeader hasPackage={Boolean(summary)} captureBusy={session.captureBusy} auditReady={Boolean(controls?.audit.ready)} theme={session.theme}
      onThemeChange={session.setTheme} onDownloadReport={session.downloadReport} onScreenshots={session.openScreenshots}
      onRunAudit={() => { setActiveTab("preview"); send({ action: "run-audit" }); }} onReplace={replace} onFeedback={() => setFeedbackOpen(true)} />

    {!summary ? <StartScreen loading={status === "loading"} error={status === "error" ? session.error : ""} onChoose={chooseFile} onDropFile={session.openPackage} /> : <>
      <WorkspaceNav active={SUB_PAGES[activeTab] ? returnTo : activeTab} session={session} onSelect={setActiveTab} />
      {status === "loading" && <div className="p-alert p-toast" role="status"><LoaderCircle className="spin" aria-hidden="true" />Opening the new package…</div>}
      {status === "error" && session.error && <div className="p-alert p-toast" role="alert">{session.error}</div>}

      {SUB_PAGES[activeTab] && <div className="p-page"><button type="button" className="p-btn text p-back" onClick={() => setActiveTab(returnTo)}><ArrowLeft /> Back</button></div>}
      {activeTab === "overview" && <PrototypeOverview session={session} summary={summary} thumbnail={thumbnail} onReplace={replace} onOpenSection={openSection} onShowSeverity={showSeverity} />}
      {activeTab === "findings" && <FindingsSection issues={session.issues} filteredIssues={session.filteredIssues} bucketCounts={bucketCounts} progress={session.progress}
        filters={session.issueFilters} facets={session.issueFacets} sizeCount={summary.artboards.length} consistency={summary.consistency} findings={summary.findings}
        marks={session.reviewMarks} onFiltersChange={changes => session.setIssueFilters(current => ({ ...current, ...changes }))} onReviewIssue={session.reviewIssue}
        onDownloadReport={session.downloadReport} onFocusFinding={session.focusFinding} onOpenSize={session.openMainUnit} />}
      {activeTab === "assets" && <AssetsSection assets={summary.assets} filteredAssets={session.filteredAssets} firstViews={summary.firstViews} query={session.assetQuery}
        scope={session.assetScope} onQueryChange={session.setAssetQuery} onScopeChange={session.setAssetScope} />}
      {activeTab === "teasers" && (teaserWorkflow.teaserMedia
        ? <div role="tabpanel"><TeaserPreview artboards={summary.artboards} media={teaserWorkflow.teaserMedia} layouts={teaserWorkflow.teaserLayouts} generationStatus={teaserWorkflow.teaserGenerationStatus} onOpen={session.openMainUnit} /></div>
        : <div className="p-empty" role="tabpanel">{teaserWorkflow.teaserGenerationStatus === "rendering" ? <LoaderCircle className="spin" aria-hidden="true" /> : <Clapperboard aria-hidden="true" />}
          <strong>{teaserWorkflow.teaserGenerationStatus === "rendering" ? "Generating teasers…" : "No teasers in this package"}</strong>
          <span>{teaserWorkflow.teaserGenerationStatus === "rendering" ? "They appear here when ready. You can keep reviewing meanwhile." : "Teasers appear here when the package includes teaser media."}</span></div>)}
      {activeTab === "ctvOtt" && <CtvOttSection workflow={session.ctvOttWorkflow} onCancel={session.ctvOttWorkflow.cancel} onRetry={session.retryCtvOtt} actionClassName="p-btn" />}
      {inMainUnit && <>
        <MainUnitToolbar controls={controls} send={send} />
        <PrototypeSidePanel state={reviewPanel} layerIndex={session.layerIndex} sizeCount={summary.artboards.length} progress={session.progress} fyiCount={bucketCounts.fyi}
          controls={controls} send={send} dynamicData={dynamicData} onOpenFinding={session.focusFinding} onOpenSize={session.openMainUnit} onOpenSummary={() => openSection("findings")} />
      </>}
    </>}

    <ReplaceConfirm open={confirmReplace} onOpenChange={setConfirmReplace} onConfirm={chooseFile} />
    <FeedbackDialog open={feedbackOpen} onOpenChange={setFeedbackOpen} summary={summary} sourcePackage={session.sourcePackage} packageData={session.feedbackPackageData}
      activeTab={activeTab} theme={session.theme} build={PREVIEW_VERSION} capturePreview={session.capturePreview} />
    <iframe ref={iframeRef} title="Turbo package preview" allow="autoplay" sandbox="allow-scripts allow-forms allow-popups allow-popups-to-escape-sandbox allow-downloads"
      srcDoc={srcDoc} onLoad={onFrameLoad} className={`p-frame${inMainUnit ? "" : " hidden"}`} tabIndex={inMainUnit ? 0 : -1} aria-hidden={!inMainUnit} />
  </main></HeavyAssetsProvider>;
}
