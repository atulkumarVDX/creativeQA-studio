"use client";

import { useRef, useState } from "react";
import {
  Archive, CircleAlert, Play, Camera, Download, FileSearch, Files, ImageIcon, LoaderCircle,
  MessageSquareWarning, Moon, MoreVertical, PackageOpen,
  ShieldCheck, Sparkles, Sun, Upload,
} from "lucide-react";
import { CtvOttSection, ctvOttViewLabel } from "@/features/ctv-ott/ctv-ott-section";
import { TeaserPreview } from "@/components/teaser-preview";
import { FeedbackDialog } from "@/features/feedback/feedback-dialog";
import { OverviewSection } from "@/features/overview/overview-section";
import { FindingsSection } from "@/features/findings/findings-section";
import { AssetsSection } from "@/features/assets/assets-section";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel,
  DropdownMenuRadioGroup, DropdownMenuRadioItem, DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { ReviewPanel } from "@/features/review-panel/review-panel";
import { PREVIEW_VERSION } from "@/features/studio-session/studio-config";
import { useStudioSession } from "@/features/studio-session/use-studio-session";

export default function Home() {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [feedbackOpen, setFeedbackOpen] = useState(false);
  const session = useStudioSession();
  const {
    iframeRef, srcDoc, onFrameLoad, capturePreview, theme, setTheme, captureBusy, previewSizeCount,
    summary, sourcePackage, status, error, teaserWorkflow, ctvOttWorkflow, feedbackPackageData, layerIndex,
    activeTab, setActiveTab, openPackage, issues, filteredIssues, issueFacets, bucketCounts, issueFilters,
    setIssueFilters, reviewMarks, progress, reviewPanel, reviewIssue, assetQuery, setAssetQuery, assetScope,
    setAssetScope, filteredAssets, totalBytes, downloadReport, openScreenshots, openMainUnit, focusFinding,
    showSeverityFindings, openAssetFindings, openCtvOtt,
  } = session;
  const issueCount = bucketCounts.fix + bucketCounts.check;
  const openFeedback = () => setFeedbackOpen(true);

  return (
    <main className="studio-shell">
      <input ref={fileInputRef} className="sr-only" disabled={captureBusy} type="file" accept=".zip,application/zip" onChange={event => openPackage(event.target.files?.[0])} />
      <header className="studio-header">
        <div className="brand-lockup"><span className="brand-mark" aria-hidden="true"><span /></span><div><strong>Turbo QA Studio</strong><span>Creative preflight</span></div></div>
        <div className="creative-context">{summary ? <span title={`${summary.sourceFile} · ${previewSizeCount ?? summary.artboards.length} sizes`}>{summary.sourceFile} · {previewSizeCount ?? summary.artboards.length} sizes</span> : <span>NO PACKAGE OPEN</span>}</div>
        <div className="header-actions">
          <Button disabled={captureBusy} title={captureBusy ? "Finish or cancel screenshot capture first" : undefined} onClick={() => fileInputRef.current?.click()}><PackageOpen /> {summary ? "Replace package" : "Open package"}</Button>
          <DropdownMenu>
            <DropdownMenuTrigger asChild><Button className="more-actions" variant="outline" size="icon" aria-label="App menu"><MoreVertical /></Button></DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="package-menu">
              {summary && <>
                <DropdownMenuItem onSelect={downloadReport}><Download /> Generate report</DropdownMenuItem>
                <DropdownMenuItem disabled={captureBusy} onSelect={openScreenshots}><Camera /> Screenshots</DropdownMenuItem>
              </>}
              <DropdownMenuItem onSelect={openFeedback}><MessageSquareWarning /> Report feedback</DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuLabel>Theme</DropdownMenuLabel>
              <DropdownMenuRadioGroup value={theme} onValueChange={value => { if (value === "dark" || value === "light") setTheme(value); }}>
                <DropdownMenuRadioItem value="dark"><Moon /> Dark</DropdownMenuRadioItem>
                <DropdownMenuRadioItem value="light"><Sun /> Light</DropdownMenuRadioItem>
              </DropdownMenuRadioGroup>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </header>

      {!summary && status !== "loading" ? (
        <section className="empty-workspace" onDragOver={event => event.preventDefault()} onDrop={event => { event.preventDefault(); openPackage(event.dataTransfer.files?.[0]); }}>
          <div className="drop-card reg-card"><span className="reg-corner tl" /><span className="reg-corner tr" /><span className="reg-corner bl" /><span className="reg-corner br" />
            <div className="drop-icon"><Upload /></div><span className="eyebrow">LOCAL CREATIVE ANALYSIS</span>
            <h1>Preflight a Turbo package before production.</h1>
            <p>Inspect structure, copy consistency, asset references, typography risks, and the full interactive preview from one ZIP.</p>
            <Button size="lg" onClick={() => fileInputRef.current?.click()}><Archive /> Choose ZIP package</Button>
            <div className="privacy-note"><ShieldCheck /> Creative files stay in your browser. Review status and notes are saved locally and sent to Notion only when you save the review.</div>
          </div>
          {status === "error" && <div className="error-banner"><CircleAlert /> {error}</div>}
        </section>
      ) : status === "loading" ? (
        <section className="loading-workspace"><LoaderCircle className="spin" /><strong>Opening package</strong><span>Building the creative index and running high-confidence checks…</span></section>
      ) : summary ? (
        <div className="workspace-tabs">
          <div className="workspace-nav"><div data-slot="tabs-list" className="native-tabs-list" role="tablist" aria-label="QA workspace">
            <button type="button" role="tab" data-slot="tabs-trigger" data-state={activeTab === "overview" ? "active" : "inactive"} aria-selected={activeTab === "overview"} onClick={() => setActiveTab("overview")}><Sparkles /> Overview</button>
            <button type="button" role="tab" data-slot="tabs-trigger" data-state={activeTab === "findings" ? "active" : "inactive"} aria-selected={activeTab === "findings"} onClick={() => setActiveTab("findings")}><FileSearch /> Findings <span className="nav-count">{issues.length}</span></button>
            <button type="button" role="tab" data-slot="tabs-trigger" data-state={activeTab === "assets" ? "active" : "inactive"} aria-selected={activeTab === "assets"} onClick={() => setActiveTab("assets")}><Files /> Assets <span className="nav-count">{summary.assets.length}</span></button>
            <button type="button" role="tab" data-slot="tabs-trigger" data-state={activeTab === "teasers" ? "active" : "inactive"} aria-selected={activeTab === "teasers"} onClick={() => setActiveTab("teasers")}><ImageIcon /> Teasers</button>
            <button type="button" role="tab" data-slot="tabs-trigger" data-state={activeTab === "preview" ? "active" : "inactive"} aria-selected={activeTab === "preview"} onClick={() => setActiveTab("preview")}><ImageIcon /> Main Unit <span className="preview-version">{PREVIEW_VERSION}</span></button>
          </div></div>

          <div className="ctv-ott-subnav" role="navigation" aria-label="CTV and OTT teaser navigation">
            {ctvOttWorkflow.formats.length > 0 && <button type="button" className={activeTab === "ctvOtt" ? "active" : ""} onClick={openCtvOtt}><Play /> {ctvOttViewLabel(ctvOttWorkflow.formats)}</button>}
            {ctvOttWorkflow.status === "rendering" && <span role="status"><LoaderCircle className="spin" /> Generating teaser preview…</span>}
            {ctvOttWorkflow.status === "error" && <span className="ctv-ott-subnav-error" role="alert"><CircleAlert /> {ctvOttWorkflow.error}</span>}
            {ctvOttWorkflow.status === "missing" && <span className="ctv-ott-subnav-error" role="alert"><CircleAlert /> {ctvOttWorkflow.error}</span>}
          </div>

          {activeTab === "overview" && <OverviewSection
            summary={summary}
            packageSizeBytes={sourcePackage?.size || totalBytes}
            teaserAvailable={Boolean(teaserWorkflow.teaserMedia)}
            ctvOttFormats={ctvOttWorkflow.formats}
            errorCount={bucketCounts.fix}
            warningCount={bucketCounts.check}
            issueCount={issueCount}
            findingIssueCount={issues.length}
            onOpenMainUnit={() => setActiveTab("preview")}
            onOpenTeasers={() => setActiveTab("teasers")}
            onOpenCtvOtt={openCtvOtt}
            onOpenFindings={() => setActiveTab("findings")}
            onShowSeverity={showSeverityFindings}
            onOpenAssets={() => setActiveTab("assets")}
            onOpenAssetFindings={openAssetFindings}
          />}

          {activeTab === "findings" && <FindingsSection
            issues={issues}
            filteredIssues={filteredIssues}
            bucketCounts={bucketCounts}
            progress={progress}
            filters={issueFilters}
            facets={issueFacets}
            sizeCount={summary.artboards.length}
            consistency={summary.consistency}
            findings={summary.findings}
            marks={reviewMarks}
            onFiltersChange={changes => setIssueFilters(current => ({ ...current, ...changes }))}
            onReviewIssue={reviewIssue}
            onDownloadReport={downloadReport}
            onFocusFinding={focusFinding}
            onOpenSize={openMainUnit}
          />}

          {activeTab === "assets" && <AssetsSection
            assets={summary.assets}
            filteredAssets={filteredAssets}
            firstViews={summary.firstViews}
            query={assetQuery}
            scope={assetScope}
            onQueryChange={setAssetQuery}
            onScopeChange={setAssetScope}
          />}

          {activeTab === "ctvOtt" && <CtvOttSection workflow={ctvOttWorkflow} />}

          {activeTab === "teasers" && teaserWorkflow.teaserMedia && <div role="tabpanel"><TeaserPreview artboards={summary.artboards} media={teaserWorkflow.teaserMedia} layouts={teaserWorkflow.teaserLayouts} generationStatus={teaserWorkflow.teaserGenerationStatus} onOpen={openMainUnit} /></div>}
          {activeTab === "preview" && <div role="tabpanel" className="preview-content"><div className="preview-placeholder" />
            <ReviewPanel state={reviewPanel} sizeCount={summary.artboards.length} layerIndex={layerIndex} onOpenFinding={focusFinding} onOpenSize={openMainUnit} />
          </div>}
        </div>
      ) : null}

      <FeedbackDialog open={feedbackOpen} onOpenChange={setFeedbackOpen} summary={summary} sourcePackage={sourcePackage} packageData={feedbackPackageData} activeTab={activeTab} theme={theme} build={PREVIEW_VERSION} capturePreview={capturePreview} />

      <iframe ref={iframeRef} title="Turbo package preview" allow="autoplay" sandbox="allow-scripts allow-forms allow-popups allow-popups-to-escape-sandbox allow-downloads" srcDoc={srcDoc} onLoad={onFrameLoad} className={summary && activeTab === "preview" ? "preview-frame" : "analysis-frame"} />
    </main>
  );
}
