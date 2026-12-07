import { ArrowLeft, ChevronDown, ChevronRight, ChevronUp, CircleCheck, Eye, EyeOff, X } from "lucide-react";
import type { Finding } from "@/lib/qa-engine";
import { IssueDetail } from "@/features/findings/issue-detail";
import { isCurrentState, issueTarget, stateLabel, type NumberedIssue } from "@/features/findings/issue-pins";
import { IssueRow } from "@/features/findings/issue-row";
import { ResetMarksButton } from "@/features/review-panel/reset-marks-button";
import type { ReviewPanelState } from "@/features/review-panel/use-review-panel";

type FindingsPaneProps = {
  state: ReviewPanelState;
  sizeCount: number;
  onOpenFinding: (finding: Finding) => void;
  onOpenSize: (size: string) => void;
};

function scopeLabel(state: ReviewPanelState) {
  const { view } = state;
  if (!view || !view.sizes.length) return "All sizes";
  if (view.mode === "single") return `${view.sizes[0]} only`;
  return view.sizes.length === 1 ? `Compare · ${view.sizes[0]}` : `Compare · ${view.sizes.length} sizes`;
}

function rowMeta(issue: NumberedIssue, state: ReviewPanelState) {
  if (!issue.sizes.length) return "Package";
  if (state.view?.mode === "single") {
    const target = issueTarget(issue, state.view);
    return target && (target.tab || target.slide) ? stateLabel(target) : null;
  }
  return `${issue.sizes.length} size${issue.sizes.length === 1 ? "" : "s"}`;
}

export function Location({ issue, state, onOpenSize }: { issue: NumberedIssue; state: ReviewPanelState; onOpenSize: (size: string) => void }) {
  if (state.onScreen) return <p className="review-location on-screen"><span>Marked on the ad</span><button type="button" onClick={() => state.reveal(issue)}>Scroll to it</button></p>;
  if (!issue.sizes.length) return <p className="review-location">Package-level issue · no marker on the ad</p>;
  if (!issue.findings.some(finding => finding.layerId != null && finding.artboard)) {
    // Typically missing copy: there is no layer on these sizes to mark.
    return <p className="review-location"><span>No element to mark</span><button type="button" onClick={() => onOpenSize(issue.sizes[0])}>Show {issue.sizes[0]}<ChevronRight aria-hidden="true" /></button></p>;
  }
  const target = issueTarget(issue, state.view);
  if (target && state.view && isCurrentState(target, state.view)) {
    // The right tab and slide are showing, but the preview does not draw this element.
    return <p className="review-location">Not drawn in the preview right now (hidden or data-driven)</p>;
  }
  const label = target ? stateLabel(target) : `Show on ${issue.sizes[0]}`;
  return <p className="review-location"><span>Not on screen</span><button type="button" onClick={() => state.reveal(issue)}>{label}<ChevronRight aria-hidden="true" /></button></p>;
}

export function IssueList({ state }: { state: ReviewPanelState }) {
  const groups = [{ id: "fix", label: "Must fix" }, { id: "check", label: "Check" }] as const;
  if (!state.listed.length) {
    return <div className="review-empty"><CircleCheck aria-hidden="true" /><strong>{state.inView.length || state.numbered.length ? "Nothing to review here" : "No issues found"}</strong><span>{state.view?.mode === "single" ? "This size has no Must fix or Check issues." : "Must fix and Check issues appear here."}</span></div>;
  }
  return <div className="review-list">
    {groups.map(group => {
      const rows = state.listed.filter(issue => issue.bucket === group.id);
      if (!rows.length) return null;
      return <section key={group.id} aria-label={group.label}>
        <h3 className="review-group">{group.label}</h3>
        {rows.map(issue => <IssueRow key={issue.id} issue={issue} number={issue.number} mark={state.marks[issue.id]} meta={rowMeta(issue, state)} onSelect={() => state.openIssue(issue.id)} />)}
      </section>;
    })}
  </div>;
}

/** The list of issues in the current view, or one issue's detail. */
export function FindingsPane({ state, sizeCount, onOpenFinding, onOpenSize }: FindingsPaneProps) {
  const { selected, listed } = state;
  const open = state.inView.filter(issue => !state.marks[issue.id]).length;
  const position = selected ? listed.findIndex(issue => issue.id === selected.id) : -1;
  return <>
    <div className="review-scope">
      <div><span>{scopeLabel(state)}</span><strong>{open} open · {state.inView.length - open} reviewed</strong></div>
      <ResetMarksButton count={Object.keys(state.marks).length} onReset={state.clearMarks} />
      <button type="button" className="review-icon-button" aria-pressed={state.showPins} onClick={() => state.setShowPins(!state.showPins)}
        title={state.showPins ? "Hide issue markers on the ad" : "Show issue markers on the ad"}>{state.showPins ? <Eye aria-hidden="true" /> : <EyeOff aria-hidden="true" />}<span className="sr-only">Show issue markers</span></button>
    </div>
    {state.elementKey && !selected && <div className="review-filter"><span>One element · {listed.length} issues</span><button type="button" aria-label="Show all issues" onClick={state.clearElement}><X aria-hidden="true" /></button></div>}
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
    <p className="review-keys"><kbd>J</kbd><kbd>K</kbd> next · <kbd>I</kbd> intentional · <kbd>D</kbd> to designer · <kbd>Esc</kbd> back</p>
  </>;
}
