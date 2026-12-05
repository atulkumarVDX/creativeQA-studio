import { AlertTriangle, Check, CircleAlert, Info, Play, Send } from "lucide-react";
import type { Finding } from "@/lib/qa-engine";
import { formatFindingContextLabel } from "@/features/findings/finding-view-model";
import type { FindingIssue } from "@/features/findings/issue-model";
import { REVIEW_MARK_LABEL, type ReviewMark } from "@/features/findings/review-marks";
import { diffWords, type DiffPart } from "@/features/findings/word-diff";

type IssueCardProps = {
  issue: FindingIssue;
  sizeCount: number;
  mark?: ReviewMark;
  onMark: (issueId: string, mark: ReviewMark | null) => void;
  onFocusFinding: (finding: Finding) => void;
  onOpenSize: (size: string) => void;
};

function SeverityIcon({ issue }: { issue: FindingIssue }) {
  if (issue.severity === "error") return <CircleAlert aria-hidden="true" />;
  if (issue.severity === "warning") return <AlertTriangle aria-hidden="true" />;
  return <Info aria-hidden="true" />;
}

function DiffLine({ label, parts, tone }: { label: string; parts: DiffPart[]; tone: "expected" | "actual" }) {
  return <p className={`issue-diff ${tone}`}><span className="issue-diff-label">{label}</span>{parts.map((part, index) => part.changed ? <mark key={index}>{part.text}</mark> : <span key={index}>{part.text}</span>)}</p>;
}

function CopyComparison({ issue }: { issue: FindingIssue }) {
  const comparison = issue.comparison;
  if (!comparison?.expected || !comparison.actual || !/copy-(?:variant|format)$/.test(issue.ruleId)) return null;
  const diff = diffWords(comparison.expected, comparison.actual);
  return <div className="issue-comparison">
    <DiffLine label={issue.sizes.length === 1 ? "This size" : "These sizes"} parts={diff.actual} tone="actual" />
    <DiffLine label={`${comparison.expectedSizes.length} other size${comparison.expectedSizes.length === 1 ? "" : "s"}`} parts={diff.expected} tone="expected" />
  </div>;
}

function SpacingHighlight({ finding }: { finding: Finding }) {
  if (!finding.highlight) return null;
  return <p className="finding-highlight-copy"><span className="finding-highlight-label">Affected copy</span><span>{finding.highlight.prefix}</span><mark>{finding.highlight.value}</mark><span>{finding.highlight.suffix}</span></p>;
}

/** Per-size detail is listed only when it differs between sizes. */
function SizeDetails({ issue }: { issue: FindingIssue }) {
  const details = issue.findings.filter(finding => finding.artboard).map(finding => ({ size: finding.artboard!, text: finding.evidence || finding.message }));
  if (new Set(details.map(detail => detail.text)).size < 2) return null;
  return <details className="issue-size-details"><summary>Details for each size</summary><ul>{details.map((detail, index) => <li key={`${detail.size}-${index}`}><strong>{detail.size}</strong> {detail.text}</li>)}</ul></details>;
}

export function IssueCard({ issue, sizeCount, mark, onMark, onFocusFinding, onOpenSize }: IssueCardProps) {
  const first = issue.findings[0];
  const matching = issue.comparison?.expectedSizes.length ?? 0;
  const showsCopy = !/copy-(?:variant|format)$/.test(issue.ruleId);
  const packageEvidence = !issue.sizes.length && first.evidence && issue.ruleId.startsWith("assets.");
  return (
    <article className={`issue-card ${issue.severity} ${mark ? "reviewed" : ""}`} aria-label={issue.title}>
      <div className="finding-icon"><SeverityIcon issue={issue} /></div>
      <div className="issue-body">
        <header className="issue-heading">
          <strong>{issue.title}</strong>
          <span className="issue-meta">{[issue.tab ? formatFindingContextLabel(issue.tab) : "", issue.category].filter(Boolean).join(" · ")}</span>
          <span className="finding-why"><button type="button" aria-label={`Why this was flagged: ${issue.reason}`} aria-describedby={`why-${issue.id}`}><Info aria-hidden="true" /></button><span role="tooltip" id={`why-${issue.id}`} className="finding-why-tip">{issue.reason}</span></span>
        </header>
        {showsCopy && <p className="issue-message">{issue.message}</p>}
        <CopyComparison issue={issue} />
        {(first.ruleId === "copy.spacing" || first.ruleId === "copy.line-end-spacing") && <SpacingHighlight finding={first} />}
        {packageEvidence && <small className="issue-evidence">{first.evidence}</small>}
        {issue.sizes.length > 0 && <div className="issue-sizes" aria-label="Affected sizes">
          {issue.sizes.map(size => {
            const target = issue.findings.find(finding => finding.artboard === size && finding.layerId != null);
            return <button type="button" key={size} className="issue-size-chip affected" title={target ? `Show ${size} in preview` : `Open ${size} in preview`}
              onClick={() => target ? onFocusFinding(target) : onOpenSize(size)}><Play aria-hidden="true" />{size}</button>;
          })}
          {matching > 0 && <span className="issue-size-chip matching">{matching} match</span>}
          {!matching && issue.sizes.length < sizeCount && sizeCount > 1 && <span className="issue-size-chip matching">{issue.sizes.length} of {sizeCount} sizes</span>}
        </div>}
        <SizeDetails issue={issue} />
        <p className="finding-fix"><strong>Suggested fix</strong><span>{issue.suggestedFix}</span></p>
        {issue.bucket !== "fyi" && <div className="issue-actions" role="group" aria-label="Review decision">
          {(["intentional", "to-designer"] as const).map(value => <button type="button" key={value} aria-pressed={mark === value} className={mark === value ? "active" : ""}
            onClick={() => onMark(issue.id, mark === value ? null : value)}>{value === "intentional" ? <Check aria-hidden="true" /> : <Send aria-hidden="true" />}{REVIEW_MARK_LABEL[value]}</button>)}
        </div>}
      </div>
    </article>
  );
}
