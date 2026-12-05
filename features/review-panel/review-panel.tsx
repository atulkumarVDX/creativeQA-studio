import { useEffect } from "react";
import { FileSearch, PanelRightClose, PanelRightOpen, SlidersHorizontal } from "lucide-react";
import type { Finding } from "@/lib/qa-engine";
import type { LayerIndex } from "@/features/component-inspector/describe-layer";
import { ComponentPane } from "@/features/review-panel/component-pane";
import { FindingsPane } from "@/features/review-panel/findings-pane";
import type { ReviewPane, ReviewPanelState } from "@/features/review-panel/use-review-panel";
import type { ReviewKey } from "@/features/review-panel/use-review-bridge";
import "@/features/review-panel/review-panel.css";

type ReviewPanelProps = {
  state: ReviewPanelState;
  sizeCount: number;
  layerIndex: LayerIndex;
  onOpenFinding: (finding: Finding) => void;
  onOpenSize: (size: string) => void;
};

const PANES: { id: ReviewPane; label: string; Icon: typeof FileSearch }[] = [
  { id: "findings", label: "Findings", Icon: FileSearch },
  { id: "component", label: "Component", Icon: SlidersHorizontal },
];
const KEYS: Record<string, ReviewKey> = { j: "j", k: "k", i: "i", d: "d", escape: "escape" };

/** Main Unit's right-hand panel: one place for findings and element settings. */
export function ReviewPanel({ state, sizeCount, layerIndex, onOpenFinding, onOpenSize }: ReviewPanelProps) {
  const { open, pane } = state;
  const openCount = state.inView.filter(issue => !state.marks[issue.id]).length;

  // The preview frame makes room for the panel through this attribute.
  useEffect(() => {
    document.documentElement.dataset.reviewPanel = open ? "open" : "rail";
    return () => { delete document.documentElement.dataset.reviewPanel; };
  }, [open]);

  // Review shortcuts work anywhere in Main Unit; keys typed inside the preview
  // frame arrive through the bridge instead (tqa:review-key).
  const { handleKey } = state;
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.metaKey || event.ctrlKey || event.altKey || event.defaultPrevented) return;
      if (event.target instanceof HTMLElement && event.target.closest("input, select, textarea, [contenteditable='true'], [role='dialog'], [role='alertdialog'], [role='menu']")) return;
      const key = KEYS[event.key.toLowerCase()];
      if (!key) return;
      event.preventDefault();
      handleKey(key);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [handleKey]);

  const showPane = (id: ReviewPane) => { state.setPane(id); state.setOpen(true); };

  if (!open) {
    return <aside className="review-panel rail" aria-label="Review panel">
      <button type="button" className="review-rail-button" aria-label="Open review panel" title="Open review panel" onClick={() => state.setOpen(true)}><PanelRightOpen aria-hidden="true" /></button>
      {PANES.map(({ id, label, Icon }) => <button type="button" key={id} className="review-rail-button" aria-label={label} title={label} onClick={() => showPane(id)}>
        <Icon aria-hidden="true" />{id === "findings" && openCount > 0 && <span className="review-rail-count">{openCount}</span>}
      </button>)}
    </aside>;
  }

  return <aside className="review-panel" aria-label="Review panel">
    <div className="review-tabs" role="tablist" aria-label="Panel content">
      {PANES.map(({ id, label }) => <button type="button" role="tab" key={id} id={`review-tab-${id}`} aria-selected={pane === id} aria-controls="review-pane"
        className={pane === id ? "active" : ""} onClick={() => state.setPane(id)}>{label}{id === "findings" && <span className="review-tab-count">{openCount}</span>}</button>)}
      <button type="button" className="review-icon-button" aria-label="Close review panel" title="Close review panel" onClick={() => state.setOpen(false)}><PanelRightClose aria-hidden="true" /></button>
    </div>
    <div className="review-pane" id="review-pane" role="tabpanel" aria-labelledby={`review-tab-${pane}`}>
      {pane === "findings"
        ? <FindingsPane state={state} sizeCount={sizeCount} onOpenFinding={onOpenFinding} onOpenSize={onOpenSize} />
        : <ComponentPane state={state} layerIndex={layerIndex} />}
    </div>
  </aside>;
}
