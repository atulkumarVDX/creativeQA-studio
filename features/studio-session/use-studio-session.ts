import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { readPackage, type PackageContents } from "@/features/package-loading/read-package";
import { MAX_PACKAGE_SIZE_BYTES } from "@/config/package";
import { buildPreviewDocument } from "@/features/preview-bridge/preview-document";
import { usePreviewMessages } from "@/features/preview-bridge/use-preview-messages";
import { createPreviewPackageDelivery } from "@/features/preview-bridge/preview-package-delivery";
import { useCtvOttWorkflow } from "@/features/ctv-ott/use-ctv-ott-workflow";
import { preparePackageReview } from "@/features/package-workflow/prepare-package-review";
import { addGrammarReview } from "@/features/package-workflow/grammar-review";
import { captureFeedbackPreview } from "@/features/feedback/capture-preview";
import type { FeedbackPackageData } from "@/features/feedback/types";
import { useTeaserWorkflow } from "@/features/teasers/use-teaser-workflow";
import type { Finding, PackageSummary, Severity } from "@/lib/qa-engine";
import { setPreviewPlaybackActive } from "@/lib/preview-playback";
import { filterAssets } from "@/features/findings/finding-view-model";
import { BUCKET_OF, buildIssues, countBuckets, filterIssues, getIssueFacets, type IssueFilters } from "@/features/findings/issue-model";
import { reviewMarksStorageKey, reviewProgress, reviewReport } from "@/features/findings/review-marks";
import { useReviewMarks } from "@/features/findings/use-review-marks";
import { buildLayerIndex } from "@/features/component-inspector/describe-layer";
import { useReviewPanel } from "@/features/review-panel/use-review-panel";
import { BRIDGE_TOKEN, MAPBOX_ACCESS_TOKEN, PREVIEW_SOURCE, PREVIEW_VERSION } from "@/features/studio-session/studio-config";

export type Theme = "dark" | "light";
export type SessionStatus = "idle" | "loading" | "ready" | "error";
export const ALL_ISSUES: IssueFilters = { query: "", bucket: "all", category: "all", tab: "all", size: "all" };
const THEME_STORAGE_KEY = "turbo-qa-studio-theme";
const SECTIONS = ["overview", "findings", "assets", "teasers", "ctvOtt", "preview"];

function savedTheme(): Theme {
  try {
    return window.localStorage.getItem(THEME_STORAGE_KEY) === "light" ? "light" : "dark";
  } catch {
    return "dark";
  }
}

function setPreviewTheme(frame: HTMLIFrameElement | null, theme: Theme) {
  frame?.contentWindow?.postMessage({ type: "tqa:set-theme", token: BRIDGE_TOKEN, theme }, "*");
}

type StudioSessionOptions = {
  /** Extra preview-side bridge script, for shells that drive the preview from outside. */
  extraBridgeSource?: string;
  /** Section shown when a package opens. */
  initialSection?: string;
};

/**
 * One open package and everything derived from it: analysis, preview delivery,
 * teaser and CTV/OTT generation, findings, review marks and the review panel.
 * UI shells compose this; they hold no package logic of their own.
 */
export function useStudioSession({ extraBridgeSource = "", initialSection = "overview" }: StudioSessionOptions = {}) {
  const iframeRef = useRef<HTMLIFrameElement>(null);
  const pendingFileRef = useRef<File | null>(null);
  const mapPreviewConfigRef = useRef<PackageContents["mapPreviewConfig"]>(null);
  const summaryRef = useRef<PackageSummary | null>(null);
  const captureBusyRef = useRef(false);
  const [theme, setTheme] = useState<Theme>(savedTheme);
  const themeRef = useRef(theme);
  const [captureBusy, setCaptureBusy] = useState(false);
  const [previewSizeCount, setPreviewSizeCount] = useState<number | null>(null);
  const [summary, setSummary] = useState<PackageSummary | null>(null);
  const [sourcePackage, setSourcePackage] = useState<File | null>(null);
  const generationRequestRef = useRef("");
  const ctvOttWorkflow = useCtvOttWorkflow({ generationRequestRef });
  const [status, setStatus] = useState<SessionStatus>("idle");
  const [error, setError] = useState("");
  const teaserWorkflow = useTeaserWorkflow({ bridgeToken: BRIDGE_TOKEN, iframeRef, sourcePackage, generationRequestRef, setError });
  const [issueFilters, setIssueFilters] = useState<IssueFilters>(ALL_ISSUES);
  const [assetQuery, setAssetQuery] = useState("");
  const [assetScope, setAssetScope] = useState("all");
  const [activeTab, setActiveTabState] = useState(initialSection);
  const previewPlaybackActiveRef = useRef(Boolean(summary) && activeTab === "preview");
  const setActiveTab = (section: string) => {
    // Resume inside the navigation gesture so audible playback is permitted.
    setPreviewPlaybackActive(iframeRef.current, section === "preview", BRIDGE_TOKEN);
    setActiveTabState(section);
    if (section === "teasers") void teaserWorkflow.loadTeaserAssets();
  };
  const [feedbackPackageData, setFeedbackPackageData] = useState<FeedbackPackageData>(null);
  const srcDoc = useMemo(() => buildPreviewDocument(PREVIEW_SOURCE, BRIDGE_TOKEN, extraBridgeSource), [extraBridgeSource]);
  // The delivery remembers the open package so every new preview document gets it.
  // It must live as long as the session: state, not useMemo, which React may
  // recompute (hot updates do) and so drop the package before the next reload.
  const [previewDelivery] = useState(() => createPreviewPackageDelivery({
    bridgeToken: BRIDGE_TOKEN,
    getFrame: () => iframeRef.current,
    onError: setError,
  }));
  useEffect(() => { summaryRef.current = summary; }, [summary]);
  useEffect(() => {
    const active = Boolean(summary) && activeTab === "preview";
    previewPlaybackActiveRef.current = active;
    setPreviewPlaybackActive(iframeRef.current, active, BRIDGE_TOKEN);
  }, [activeTab, summary]);

  useEffect(() => {
    themeRef.current = theme;
    document.documentElement.dataset.theme = theme;
    try { window.localStorage.setItem(THEME_STORAGE_KEY, theme); } catch {}
    setPreviewTheme(iframeRef.current, theme);
  }, [theme]);

  useEffect(() => {
    const context = document.modelContext;
    if (!context?.registerTool) return;
    const lifecycle = new AbortController();
    try {
      void Promise.resolve(context.registerTool({
        name: "open_qa_section",
        title: "Open QA section",
        description: "Open Overview, Findings, Assets, Teasers, or Main Unit in the visible Turbo QA Studio workspace.",
        inputSchema: {
          type: "object",
          properties: { section: { type: "string", enum: SECTIONS } },
          required: ["section"],
          additionalProperties: false,
        },
        annotations: { readOnlyHint: false, untrustedContentHint: false },
        execute(input) {
          const section = (input as { section?: string })?.section;
          if (!summaryRef.current) throw new Error("Open a Turbo ZIP package first.");
          if (!section || !SECTIONS.includes(section)) throw new Error("Unsupported QA section.");
          setActiveTab(section);
          return { section, creativeName: summaryRef.current.creativeName };
        },
      }, { signal: lifecycle.signal })).catch(() => {});
    } catch {}
    return () => lifecycle.abort();
  }, []);

  usePreviewMessages({
    bridgeToken: BRIDGE_TOKEN,
    iframeRef,
    previewPlaybackActiveRef,
    mapPreviewConfigRef,
    captureBusyRef,
    themeRef,
    generationRequestRef,
    generationNeededRef: teaserWorkflow.generationNeededRef,
    pendingGeneratedFrameRef: teaserWorkflow.pendingGeneratedFrameRef,
    teaserMediaRef: teaserWorkflow.teaserMediaRef,
    setCaptureBusy,
    setPreviewSizeCount,
    setTeaserMedia: teaserWorkflow.setTeaserMedia,
    setTeaserGenerationStatus: teaserWorkflow.setTeaserGenerationStatus,
    setError,
    setPreviewTheme,
    onPreviewReady: previewDelivery.previewReady,
  });

  const openPackage = async (file?: File) => {
    if (!file) return;
    if (captureBusyRef.current) {
      setError("Finish or cancel screenshot capture before replacing the package.");
      return;
    }
    if (!/\.zip$/i.test(file.name)) { setError("Choose a ZIP export package."); setStatus("error"); return; }
    pendingFileRef.current = file;
    previewDelivery.clear();
    mapPreviewConfigRef.current = null;
    setFeedbackPackageData(null);
    setSourcePackage(file);
    generationRequestRef.current = `${file.name}:${file.size}:${file.lastModified}`;
    teaserWorkflow.beginPackage();
    ctvOttWorkflow.beginPackage();
    setSummary(null); setPreviewSizeCount(null); setStatus("loading"); setError(""); setActiveTab(initialSection);
    if (file.size > MAX_PACKAGE_SIZE_BYTES) {
      setStatus("error"); setError("ZIP/package exceeds the maximum 600 MiB size."); return;
    }
    try {
      const packageData = await readPackage(file, MAPBOX_ACCESS_TOKEN);
      teaserWorkflow.setPackageSource({ file, exportData: packageData.exportData, assets: packageData.assets });
      setFeedbackPackageData({ exportData: packageData.exportData, assets: packageData.assets });
      mapPreviewConfigRef.current = packageData.mapPreviewConfig;
      iframeRef.current?.contentWindow?.postMessage({
        type: "tqa:map-config",
        token: BRIDGE_TOKEN,
        config: packageData.mapPreviewConfig,
      }, "*");
      const prepared = await preparePackageReview(packageData, file.name, file.size);
      const { summary: analyzed, ctvOttFormats: detectedCtvOttFormats, teaserMedia: nextMedia, teaserLayouts: nextLayouts, teaserLayoutUrls: nextLayoutUrls, needsTeaserGeneration: needsGeneration } = prepared;
      teaserWorkflow.applyPreparedPackage({
        media: nextMedia,
        layouts: nextLayouts,
        layoutUrls: nextLayoutUrls,
        needsGeneration,
        hasVideo: Boolean(packageData.teaserBytes.video),
      });
      setSummary(analyzed);
      setStatus("ready"); setError("");
      previewDelivery.setPackage(generationRequestRef.current, file, packageData.previewBuffer);
      const requestKey = generationRequestRef.current;
      void addGrammarReview(packageData, file.name, file.size, prepared.spellers).then(withGrammar => {
        if (withGrammar && generationRequestRef.current === requestKey) setSummary(withGrammar);
      });
      void ctvOttWorkflow.renderPackage(file, detectedCtvOttFormats, generationRequestRef.current);
    } catch (cause) {
      setStatus("error"); setError(cause instanceof Error ? cause.message : String(cause));
    }
  };

  const issues = useMemo(() => summary ? buildIssues(summary.findings, summary.artboards) : [], [summary]);
  const filteredIssues = useMemo(() => filterIssues(issues, issueFilters), [issues, issueFilters]);
  const issueFacets = useMemo(() => getIssueFacets(issues), [issues]);
  const bucketCounts = useMemo(() => countBuckets(issues), [issues]);
  const { marks: reviewMarks, setMark: setReviewMark, clearMarks: clearReviewMarks } = useReviewMarks(summary ? reviewMarksStorageKey(summary.sourceFile, sourcePackage?.size || 0) : null);
  const progress = useMemo(() => reviewProgress(issues, reviewMarks), [issues, reviewMarks]);
  const filteredAssets = useMemo(() => filterAssets(summary?.assets || [], assetQuery, assetScope), [summary, assetQuery, assetScope]);

  const downloadReport = () => {
    if (!summary) return;
    const report = { generatedAt: new Date().toISOString(), previewEngine: PREVIEW_VERSION, ...summary, review: reviewReport(issues, reviewMarks) };
    const url = URL.createObjectURL(new Blob([JSON.stringify(report, null, 2)], { type: "application/json" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = `${summary.creativeName.replace(/[^a-z0-9]+/gi, "-").replace(/^-|-$/g, "").toLowerCase() || "creative"}-qa-report.json`;
    link.click(); URL.revokeObjectURL(url);
  };

  const postToPreview = (message: Record<string, unknown>) => {
    window.setTimeout(() => iframeRef.current?.contentWindow?.postMessage({ ...message, token: BRIDGE_TOKEN }, "*"), 0);
  };
  const totalBytes = summary?.assets.reduce((sum, asset) => sum + asset.uncompressedSize, 0) || 0;
  const openScreenshots = () => { setActiveTab("preview"); postToPreview({ type: "tqa:open-screenshots" }); };
  const openMainUnit = (size: string) => { setActiveTab("preview"); postToPreview({ type: "tqa:select-size", size }); };
  const focusFinding = (finding: Finding) => {
    if (!finding.layerId || !finding.artboard) return;
    setActiveTab("preview");
    postToPreview({ type: "tqa:focus-finding", finding });
  };
  const layerIndex = useMemo(() => buildLayerIndex(feedbackPackageData?.exportData.rawLayers), [feedbackPackageData]);
  const reviewPanel = useReviewPanel({
    iframeRef,
    bridgeToken: BRIDGE_TOKEN,
    active: Boolean(summary) && activeTab === "preview",
    issues,
    marks: reviewMarks,
    setMark: setReviewMark,
    clearMarks: clearReviewMarks,
    onOpenFinding: focusFinding,
  });
  const reviewIssue = (issueId: string | null) => {
    setActiveTab("preview");
    const target = issueId ?? reviewPanel.numbered.find(issue => !reviewMarks[issue.id])?.id;
    if (target) reviewPanel.openIssue(target);
  };
  const showSeverityFindings = (nextSeverity: Severity) => {
    setIssueFilters({ ...ALL_ISSUES, bucket: BUCKET_OF[nextSeverity] });
    setActiveTab("findings");
  };
  const openAssetFindings = (assetPath: string) => {
    setIssueFilters({ ...ALL_ISSUES, category: "Assets", query: assetPath }); setActiveTab("findings");
  };
  const openCtvOtt = () => {
    setActiveTab("ctvOtt");
    ctvOttWorkflow.retry(pendingFileRef.current);
  };
  /** Start a cancelled or failed CTV/OTT render again for the open package. */
  const retryCtvOtt = () => ctvOttWorkflow.retry(pendingFileRef.current);
  const onFrameLoad = () => setPreviewPlaybackActive(iframeRef.current, Boolean(summary) && activeTab === "preview", BRIDGE_TOKEN);
  const capturePreview = () => captureFeedbackPreview(iframeRef.current, BRIDGE_TOKEN);
  const getMapPreviewConfig = useCallback(() => mapPreviewConfigRef.current, []);
  /** Shows another store list on the open package's maps (an uploaded data token); later previews keep it. */
  const setMapPreviewConfig = useCallback((config: PackageContents["mapPreviewConfig"]) => {
    mapPreviewConfigRef.current = config;
    iframeRef.current?.contentWindow?.postMessage({ type: "tqa:map-config", token: BRIDGE_TOKEN, config }, "*");
  }, []);

  return {
    iframeRef, srcDoc, onFrameLoad, capturePreview,
    theme, setTheme, captureBusy, previewSizeCount, summary, sourcePackage, status, error, setError,
    teaserWorkflow, ctvOttWorkflow, feedbackPackageData, layerIndex,
    activeTab, setActiveTab, openPackage,
    issues, filteredIssues, issueFacets, bucketCounts, issueFilters, setIssueFilters,
    reviewMarks, progress, reviewPanel, reviewIssue,
    assetQuery, setAssetQuery, assetScope, setAssetScope, filteredAssets, totalBytes,
    downloadReport, openScreenshots, openMainUnit, focusFinding, showSeverityFindings, openAssetFindings, openCtvOtt, retryCtvOtt,
    postToPreview, getMapPreviewConfig, setMapPreviewConfig,
  };
}

export type StudioSession = ReturnType<typeof useStudioSession>;
