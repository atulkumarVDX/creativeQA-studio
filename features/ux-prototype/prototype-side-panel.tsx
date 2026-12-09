import { useEffect, useState } from "react";
import { ArrowLeft, ChevronDown, ChevronUp, PanelRightClose, PanelRightOpen } from "lucide-react";
import type { Finding } from "@/lib/qa-engine";
import type { LayerIndex } from "@/features/component-inspector/describe-layer";
import type { DynamicDataUploads } from "@/features/dynamic-data/use-dynamic-data";
import { IssueDetail } from "@/features/findings/issue-detail";
import { ComponentPane } from "@/features/review-panel/component-pane";
import { IssueList, Location } from "@/features/review-panel/findings-pane";
import { ResetMarksButton } from "@/features/review-panel/reset-marks-button";
import type { ReviewPanelState } from "@/features/review-panel/use-review-panel";
import { useReviewShortcuts } from "@/features/review-panel/use-review-shortcuts";
import { ComponentInfoPane } from "@/features/ux-prototype/component-info-pane";
import type { PreviewCommand, PreviewControls } from "@/features/ux-prototype/use-preview-controls";

type SidePanelProps = {
  state: ReviewPanelState;
  layerIndex: LayerIndex;
  sizeCount: number;
  progress: { reviewed: number; total: number };
  fyiCount: number;
  controls: PreviewControls | null;
  send: (command: PreviewCommand) => void;
  dynamicData: DynamicDataUploads;
  onOpenFinding: (finding: Finding) => void;
  onOpenSize: (size: string) => void;
  onOpenSummary: () => void;
};

type PanelTab = "issues" | "element" | "component";

function IssuesPane({ state, sizeCount, progress, fyiCount, onOpenFinding, onOpenSize, onOpenSummary }: SidePanelProps) {
  const { selected, listed } = state;
  const open = state.inView.filter(issue => !state.marks[issue.id]).length;
  const position = selected ? listed.findIndex(issue => issue.id === selected.id) : -1;
  const percent = progress.total ? Math.round(progress.reviewed / progress.total * 100) : 100;
  const scope = state.view?.mode === "single" ? `${state.view.sizes[0] ?? "This size"} only` : "Sizes on screen";
  return <>
    <div className="p-scope">
      <div className="p-scope-row">
        <span>{scope} · <strong>{open} open</strong></span>
        <span className="p-spacer" />
        <ResetMarksButton count={Object.keys(state.marks).length} onReset={state.clearMarks} trigger="label" triggerClassName="p-btn mini" />
        <button type="button" className="p-btn mini" aria-pressed={state.showPins} onClick={() => state.setShowPins(!state.showPins)}>Pins: {state.showPins ? "On" : "Off"}</button>
      </div>
      <div className="p-progress"><span className="p-track"><span style={{ width: `${percent}%` }} /></span><span>{progress.reviewed} of {progress.total} reviewed in package</span></div>
    </div>
    {state.elementKey && !selected && <div className="p-scope-row p-scope"><span>One element · {listed.length} issues</span><button type="button" className="p-btn text small" onClick={state.clearElement}>Show all</button></div>}
    {selected ? <div className="review-detail">
      <div className="review-detail-nav">
        <button type="button" onClick={() => state.select(null)}><ArrowLeft aria-hidden="true" />All issues</button>
        <span>{position >= 0 ? `${position + 1} of ${listed.length}` : "Not in this view"}</span>
        <button type="button" aria-label="Previous issue" aria-keyshortcuts="K" onClick={() => state.handleKey("k")}><ChevronUp aria-hidden="true" /></button>
        <button type="button" aria-label="Next issue" aria-keyshortcuts="J" onClick={() => state.handleKey("j")}><ChevronDown aria-hidden="true" /></button>
      </div>
      <Location issue={selected} state={state} onOpenSize={onOpenSize} />
      <IssueDetail issue={selected} number={selected.number} sizeCount={sizeCount} mark={state.marks[selected.id]} shortcuts onMark={state.mark} onOpenFinding={onOpenFinding} onOpenSize={onOpenSize} />
    </div> : <IssueList state={state} />}
    <button type="button" className="p-link" onClick={onOpenSummary}>Size matrix · FYI notes ({fyiCount}) →</button>
  </>;
}

/**
 * Main Unit's right panel: Issues, the picked Element, and the Component in
 * view. It collapses to a rail so the ad gets the full width.
 */
export function PrototypeSidePanel(props: SidePanelProps) {
  const { state, layerIndex, controls, send, dynamicData } = props;
  const [inspectTab, setInspectTab] = useState<Exclude<PanelTab, "issues">>("element");
  const tab: PanelTab = state.pane === "findings" ? "issues" : inspectTab;
  const openCount = state.inView.filter(issue => !state.marks[issue.id]).length;
  useReviewShortcuts(state.handleKey);

  // The preview frame and toolbar take the width the panel gives up.
  useEffect(() => {
    document.documentElement.dataset.protoPanel = state.open ? "open" : "rail";
    return () => { delete document.documentElement.dataset.protoPanel; };
  }, [state.open]);

  const show = (next: PanelTab) => {
    state.setOpen(true);
    if (next === "issues") { state.setPane("findings"); return; }
    setInspectTab(next);
    state.setPane("component");
  };
  const tabs: { id: PanelTab; label: string }[] = [{ id: "issues", label: "Issues" }, { id: "element", label: "Element" }, { id: "component", label: "Component" }];

  if (!state.open) {
    return <aside className="p-side rail" aria-label="Review panel">
      <button type="button" className="p-rail-button" aria-label="Open review panel" title="Open review panel" onClick={() => state.setOpen(true)}><PanelRightOpen aria-hidden="true" /></button>
      {tabs.map(item => <button type="button" key={item.id} className="p-rail-button text" onClick={() => show(item.id)}>
        {item.label}{item.id === "issues" && openCount > 0 && <span className="p-pill check">{openCount}</span>}
      </button>)}
    </aside>;
  }

  return <aside className="p-side" aria-label="Review panel">
    <div className="p-side-tabs" role="tablist" aria-label="Panel content">
      {tabs.map(item => <button type="button" role="tab" key={item.id} id={`p-tab-${item.id}`} aria-selected={tab === item.id} aria-controls="p-side-body" onClick={() => show(item.id)}>
        {item.label}{item.id === "issues" && <span className={`p-pill${openCount ? " check" : ""}`}>{openCount}</span>}
      </button>)}
      <span className="p-spacer" />
      <button type="button" className="p-rail-button" aria-label="Collapse review panel" title="Collapse review panel" onClick={() => state.setOpen(false)}><PanelRightClose aria-hidden="true" /></button>
    </div>
    <div className="p-side-body" id="p-side-body" role="tabpanel" aria-labelledby={`p-tab-${tab}`}>
      {tab === "issues" && <IssuesPane {...props} />}
      {tab === "element" && <ComponentPane state={state} layerIndex={layerIndex} />}
      {tab === "component" && <ComponentInfoPane state={state} layerIndex={layerIndex} controls={controls} send={send} dynamicData={dynamicData} />}
    </div>
    {/* Shortcuts act on issues, so their legend shows only where they apply. */}
    {tab === "issues" && <p className="p-side-foot">J / K next · I intentional · D flag for designer · Esc back</p>}
  </aside>;
}
