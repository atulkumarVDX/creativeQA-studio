import type { Finding } from "@/lib/qa-engine";
import type { FindingIssue } from "@/features/findings/issue-model";
import { diffWords, type DiffPart } from "@/features/findings/word-diff";

const COPY_DIFF_RULE = /copy-(?:variant|format)$/;

export function showsCopyComparison(issue: FindingIssue) {
  return Boolean(issue.comparison?.expected && issue.comparison.actual && COPY_DIFF_RULE.test(issue.ruleId));
}

function DiffLine({ label, parts, tone }: { label: string; parts: DiffPart[]; tone: "expected" | "actual" }) {
  return <p className={`issue-diff ${tone}`}><span className="issue-diff-label">{label}</span>{parts.map((part, index) => part.changed ? <mark key={index}>{part.text}</mark> : <span key={index}>{part.text}</span>)}</p>;
}

/** The affected copy over the majority copy, with only the changed words marked. */
export function CopyComparison({ issue }: { issue: FindingIssue }) {
  if (!showsCopyComparison(issue)) return null;
  const comparison = issue.comparison!;
  const diff = diffWords(comparison.expected, comparison.actual);
  return <div className="issue-comparison">
    <DiffLine label={issue.sizes.length === 1 ? "This size" : "These sizes"} parts={diff.actual} tone="actual" />
    <DiffLine label={`${comparison.expectedSizes.length} other size${comparison.expectedSizes.length === 1 ? "" : "s"}`} parts={diff.expected} tone="expected" />
  </div>;
}

export function SpacingHighlight({ finding }: { finding: Finding }) {
  if (!finding.highlight || (finding.ruleId !== "copy.spacing" && finding.ruleId !== "copy.line-end-spacing")) return null;
  return <p className="finding-highlight-copy"><span className="finding-highlight-label">Affected copy</span><span>{finding.highlight.prefix}</span><mark>{finding.highlight.value}</mark><span>{finding.highlight.suffix}</span></p>;
}

/** Per-size detail is listed only when it differs between sizes. */
export function SizeDetails({ issue }: { issue: FindingIssue }) {
  const details = issue.findings.filter(finding => finding.artboard).map(finding => ({ size: finding.artboard!, text: finding.evidence || finding.message }));
  if (new Set(details.map(detail => detail.text)).size < 2) return null;
  return <details className="issue-size-details"><summary>Details for each size</summary><ul>{details.map((detail, index) => <li key={`${detail.size}-${index}`}><strong>{detail.size}</strong> {detail.text}</li>)}</ul></details>;
}
