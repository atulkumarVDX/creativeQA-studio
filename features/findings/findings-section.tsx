import { CheckCircle2, ChevronDown, Download, Play, Search } from "lucide-react";
import { useMemo, useState } from "react";
import type { ConsistencyTab, Finding } from "@/lib/qa-engine";
import { formatFindingContextLabel } from "@/features/findings/finding-view-model";
import { IssueDetail } from "@/features/findings/issue-detail";
import type { FindingIssue, IssueBucket, IssueFilters } from "@/features/findings/issue-model";
import { numberIssues } from "@/features/findings/issue-pins";
import { IssueRow } from "@/features/findings/issue-row";
import type { ReviewMarks } from "@/features/findings/review-marks";
import { SizeMatrix } from "@/features/findings/size-matrix";
import { FIRST_VIEW_RULE_ID } from "@/lib/qa-engine/first-view";

export type FindingsSectionProps = {
  issues: FindingIssue[];
  filteredIssues: FindingIssue[];
  bucketCounts: Record<IssueBucket, number>;
  progress: { total: number; reviewed: number; toDesigner: number };
  filters: IssueFilters;
  facets: { categories: string[]; tabs: string[]; sizes: string[] };
  sizeCount: number;
  consistency: ConsistencyTab[];
  findings: Finding[];
  marks: ReviewMarks;
  onFiltersChange: (filters: Partial<IssueFilters>) => void;
  /** Open Main Unit with this issue selected; null opens the first open issue. */
  onReviewIssue: (issueId: string | null) => void;
  onDownloadReport: () => void;
  onFocusFinding: (finding: Finding) => void;
  onOpenSize: (size: string) => void;
};

const BUCKETS: { id: IssueBucket; label: string; hint: string }[] = [
  { id: "fix", label: "Must fix", hint: "Blocks handoff" },
  { id: "check", label: "Check", hint: "Needs a decision" },
  { id: "fyi", label: "FYI", hint: "For information" },
];

/** FYI notes and the first-view file list open in place; other issues open on the ad in Main Unit. */
function opensInPlace(issue: FindingIssue) {
  return issue.bucket === "fyi" || issue.ruleId === FIRST_VIEW_RULE_ID;
}

function rowMeta(issue: FindingIssue) {
  const unit = issue.ruleId === FIRST_VIEW_RULE_ID ? "image set" : "size";
  const sizes = issue.sizes.length ? `${issue.sizes.length} ${unit}${issue.sizes.length === 1 ? "" : "s"}` : "Package";
  return [issue.tab ? formatFindingContextLabel(issue.tab) : "", sizes].filter(Boolean).join(" · ");
}

/** Summary of the review: counts, progress, size matrix, and every issue on one line. */
export function FindingsSection(props: FindingsSectionProps) {
  const { issues, filteredIssues, bucketCounts, progress, filters, facets, sizeCount, consistency, findings, marks, onFiltersChange, onReviewIssue, onDownloadReport, onFocusFinding, onOpenSize } = props;
  const [view, setView] = useState<"issues" | "matrix">("issues");
  const [fyiOpen, setFyiOpen] = useState(false);
  const [openInPlace, setOpenInPlace] = useState<string | null>(null);
  const numbers = useMemo(() => new Map(numberIssues(issues).map(issue => [issue.id, issue.number])), [issues]);
  const main = filters.bucket === "all" ? filteredIssues.filter(issue => issue.bucket !== "fyi") : filteredIssues;
  const fyi = filters.bucket === "all" ? filteredIssues.filter(issue => issue.bucket === "fyi") : [];
  const percent = progress.total ? Math.round(progress.reviewed / progress.total * 100) : 100;
  const matrixDiffs = consistency.reduce((sum, tab) => sum + tab.rows.length, 0);
  const row = (issue: FindingIssue) => opensInPlace(issue)
    ? <div key={issue.id} className="issue-fyi-item">
      <IssueRow issue={issue} number={numbers.get(issue.id)} mark={marks[issue.id]} meta={rowMeta(issue)} selected={openInPlace === issue.id}
        onSelect={() => setOpenInPlace(current => current === issue.id ? null : issue.id)} />
      {openInPlace === issue.id && <IssueDetail issue={issue} sizeCount={sizeCount} onOpenFinding={onFocusFinding} onOpenSize={onOpenSize} />}
    </div>
    : <IssueRow key={issue.id} issue={issue} number={numbers.get(issue.id)} mark={marks[issue.id]} meta={rowMeta(issue)} onSelect={() => onReviewIssue(issue.id)} />;

  return (
    <div role="tabpanel" className="workspace-content">
      <section className="page-title findings-title">
        <div><span className="eyebrow">CREATIVE ANALYSIS</span><h1>Findings</h1><p>Review issues on the ad in Main Unit, where each one is marked on the element it affects. This page sums up the review.</p></div>
        <div className="findings-title-actions">
          <button type="button" className="findings-primary" onClick={() => onReviewIssue(null)}><Play aria-hidden="true" />Review in Main Unit</button>
          <button type="button" onClick={onDownloadReport}><Download aria-hidden="true" />Report</button>
        </div>
      </section>
      <div className="issue-buckets" role="group" aria-label="Filter by priority">
        {BUCKETS.map(bucket => <button type="button" key={bucket.id} className={`issue-bucket ${bucket.id} ${filters.bucket === bucket.id ? "active" : ""}`} aria-pressed={filters.bucket === bucket.id}
          onClick={() => { onFiltersChange({ bucket: filters.bucket === bucket.id ? "all" : bucket.id }); setView("issues"); }}>
          <span>{bucket.label}</span><strong>{bucketCounts[bucket.id]}</strong><small>{bucket.hint}</small></button>)}
      </div>
      <div className="review-progress" aria-label="Review progress">
        <span>Reviewed {progress.reviewed} of {progress.total}</span>
        <div className="review-progress-track" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={percent}><div style={{ width: `${percent}%` }} /></div>
        <span>{progress.toDesigner} to designer</span>
      </div>
      <div className="findings-view-switch" role="tablist" aria-label="Findings view">
        <button type="button" role="tab" aria-selected={view === "issues"} className={view === "issues" ? "active" : ""} onClick={() => setView("issues")}>Issues <span>{issues.length}</span></button>
        <button type="button" role="tab" aria-selected={view === "matrix"} className={view === "matrix" ? "active" : ""} onClick={() => setView("matrix")}>Size matrix <span>{matrixDiffs}</span></button>
      </div>
      {view === "matrix" ? <SizeMatrix tabs={consistency} findings={findings} onFocusFinding={onFocusFinding} onOpenSize={onOpenSize} /> : <>
        <div className="issue-filters">
          <label className="search-field"><Search /><input value={filters.query} onChange={event => onFiltersChange({ query: event.target.value })} placeholder="Search copy, element, size or fix" /></label>
          <label className="summary-select"><span>Tab</span><select aria-label="Filter by tab" value={filters.tab} onChange={event => onFiltersChange({ tab: event.target.value })}><option value="all">All tabs</option>{facets.tabs.map(value => <option key={value} value={value}>{formatFindingContextLabel(value)}</option>)}</select></label>
          <label className="summary-select"><span>Size</span><select aria-label="Filter by size" value={filters.size} onChange={event => onFiltersChange({ size: event.target.value })}><option value="all">All sizes</option>{facets.sizes.map(value => <option key={value} value={value}>{value}</option>)}</select></label>
          <label className="summary-select"><span>Check</span><select aria-label="Filter by check" value={filters.category} onChange={event => onFiltersChange({ category: event.target.value })}><option value="all">All checks</option>{facets.categories.map(value => <option key={value} value={value}>{value}</option>)}</select></label>
        </div>
        <div className="issue-list">
          {main.length > 0 && <div className="issue-rows">{main.map(row)}</div>}
          {!main.length && !fyi.length && <div className="empty-results"><CheckCircle2 /><strong>{issues.length ? "No matching issues" : "No issues found"}</strong><span>{issues.length ? "Change the search or filters." : "The current rule set found nothing to review."}</span></div>}
          {!main.length && fyi.length > 0 && <div className="empty-results"><CheckCircle2 /><strong>Nothing to fix or check</strong><span>Only information notes remain below.</span></div>}
          {fyi.length > 0 && <section className="issue-fyi">
            <button type="button" aria-expanded={fyiOpen} onClick={() => setFyiOpen(open => !open)}><ChevronDown aria-hidden="true" className={fyiOpen ? "open" : ""} />FYI · {fyi.length} information note{fyi.length === 1 ? "" : "s"}</button>
            {fyiOpen && <div className="issue-rows">{fyi.map(row)}</div>}
          </section>}
        </div>
      </>}
    </div>
  );
}
