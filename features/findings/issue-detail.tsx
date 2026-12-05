import { Check, Info, Play, Send } from "lucide-react";
import type { Finding } from "@/lib/qa-engine";
import { formatFindingContextLabel } from "@/features/findings/finding-view-model";
import type { FindingIssue } from "@/features/findings/issue-model";
import { CopyComparison, showsCopyComparison, SizeDetails, SpacingHighlight } from "@/features/findings/issue-evidence";
import { REVIEW_MARK_LABEL, type ReviewMark } from "@/features/findings/review-marks";

type IssueDetailProps = {
  issue: FindingIssue;
  number?: number;
  sizeCount: number;
  mark?: ReviewMark;
  /** Show the I / D key hints when the panel's shortcuts are active. */
  shortcuts?: boolean;
  onMark?: (issueId: string, mark: ReviewMark | null) => void;
  onOpenFinding: (finding: Finding) => void;
  onOpenSize: (size: string) => void;
};

const MARK_KEY: Record<ReviewMark, string> = { intentional: "I", "to-designer": "D" };

/** Everything needed to decide on one issue: what differs, where, and the fix. */
export function IssueDetail({ issue, number, sizeCount, mark, shortcuts, onMark, onOpenFinding, onOpenSize }: IssueDetailProps) {
  const first = issue.findings[0];
  const matching = issue.comparison?.expectedSizes.length ?? 0;
  const packageEvidence = !issue.sizes.length && first.evidence && issue.ruleId.startsWith("assets.");
  return (
    <div className={`issue-detail ${issue.severity}`}>
      <header className="issue-heading">
        {number != null && <span className={`issue-number ${issue.severity}`} aria-hidden="true">{number}</span>}
        <strong>{issue.title}</strong>
        <span className="finding-why"><button type="button" aria-label={`Why this was flagged: ${issue.reason}`} aria-describedby={`why-${issue.id}`}><Info aria-hidden="true" /></button><span role="tooltip" id={`why-${issue.id}`} className="finding-why-tip">{issue.reason}</span></span>
      </header>
      <span className="issue-meta">{[issue.tab ? formatFindingContextLabel(issue.tab) : "", issue.category].filter(Boolean).join(" · ")}</span>
      {!showsCopyComparison(issue) && <p className="issue-message">{issue.message}</p>}
      <CopyComparison issue={issue} />
      <SpacingHighlight finding={first} />
      {packageEvidence && <small className="issue-evidence">{first.evidence}</small>}
      {issue.sizes.length > 0 && <div className="issue-sizes" aria-label="Affected sizes">
        {issue.sizes.map(size => {
          const target = issue.findings.find(finding => finding.artboard === size && finding.layerId != null);
          return <button type="button" key={size} className="issue-size-chip affected" title={`Show ${size} in Single view`}
            onClick={() => target ? onOpenFinding(target) : onOpenSize(size)}><Play aria-hidden="true" />{size}</button>;
        })}
        {matching > 0 && <span className="issue-size-chip matching">{matching} match</span>}
        {!matching && issue.sizes.length < sizeCount && sizeCount > 1 && <span className="issue-size-chip matching">{issue.sizes.length} of {sizeCount} sizes</span>}
      </div>}
      <SizeDetails issue={issue} />
      <p className="finding-fix"><strong>Suggested fix</strong><span>{issue.suggestedFix}</span></p>
      {onMark && issue.bucket !== "fyi" && <div className="issue-actions" role="group" aria-label="Review decision">
        {(["intentional", "to-designer"] as const).map(value => <button type="button" key={value} aria-pressed={mark === value} className={mark === value ? "active" : ""}
          aria-keyshortcuts={shortcuts ? MARK_KEY[value] : undefined}
          onClick={() => onMark(issue.id, mark === value ? null : value)}>{value === "intentional" ? <Check aria-hidden="true" /> : <Send aria-hidden="true" />}{REVIEW_MARK_LABEL[value]}{shortcuts && <kbd>{MARK_KEY[value]}</kbd>}</button>)}
      </div>}
    </div>
  );
}
