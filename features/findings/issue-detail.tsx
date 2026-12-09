import { Check, Info, Play, Send } from "lucide-react";
import type { Finding } from "@/lib/qa-engine";
import { formatFindingContextLabel } from "@/features/findings/finding-view-model";
import type { FindingIssue } from "@/features/findings/issue-model";
import { CopyComparison, showsCopyComparison, SizeDetails, SpacingHighlight } from "@/features/findings/issue-evidence";
import { REVIEW_MARK_LABEL, type ReviewMark } from "@/features/findings/review-marks";
import { useHeavyAssetsSource } from "@/features/heavy-assets/heavy-assets-context";
import { HeavyAssetsPanel } from "@/features/heavy-assets/heavy-assets-panel";
import { FIRST_VIEW_RULE_ID } from "@/lib/qa-engine/first-view";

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
  // The first-view issue shows its files instead of one size's message (D170).
  const heavyAssets = useHeavyAssetsSource();
  const showsHeavyAssets = Boolean(heavyAssets) && issue.ruleId === FIRST_VIEW_RULE_ID;
  return (
    <div className={`issue-detail ${issue.severity}`}>
      <header className="issue-heading">
        {number != null && <span className={`issue-number ${issue.severity}`} aria-hidden="true">{number}</span>}
        <strong>{issue.title}</strong>
        <span className="finding-why"><button type="button" aria-label={`Why this was flagged: ${issue.reason}`} aria-describedby={`why-${issue.id}`}><Info aria-hidden="true" /></button><span role="tooltip" id={`why-${issue.id}`} className="finding-why-tip">{issue.reason}</span></span>
      </header>
      <span className="issue-meta">{[issue.tab ? formatFindingContextLabel(issue.tab) : "", issue.category].filter(Boolean).join(" · ")}</span>
      {!showsCopyComparison(issue) && !showsHeavyAssets && <p className="issue-message">{issue.message}</p>}
      {showsHeavyAssets && heavyAssets && <HeavyAssetsPanel source={heavyAssets} />}
      <CopyComparison issue={issue} />
      <SpacingHighlight finding={first} />
      {packageEvidence && <small className="issue-evidence">{first.evidence}</small>}
      {issue.sizes.length > 0 && !showsHeavyAssets && <div className="issue-sizes" aria-label="Affected sizes">
        {issue.sizes.map(size => {
          const target = issue.findings.find(finding => finding.artboard === size && finding.layerId != null);
          return <button type="button" key={size} className="issue-size-chip affected" title={`Show ${size} in Single view`}
            onClick={() => target ? onOpenFinding(target) : onOpenSize(size)}><Play aria-hidden="true" />{size}</button>;
        })}
        {matching > 0 && <span className="issue-size-chip matching">{matching} match</span>}
        {!matching && issue.sizes.length < sizeCount && sizeCount > 1 && <span className="issue-size-chip matching">{issue.sizes.length} of {sizeCount} sizes</span>}
      </div>}
      {!showsHeavyAssets && <SizeDetails issue={issue} />}
      <p className="finding-fix"><strong>Suggested fix</strong><span>{issue.suggestedFix}</span></p>
      {onMark && issue.bucket !== "fyi" && <div className="issue-actions" role="group" aria-label="Review decision">
        {(["intentional", "to-designer"] as const).map(value => <button type="button" key={value} aria-pressed={mark === value} className={mark === value ? "active" : ""}
          aria-keyshortcuts={shortcuts ? MARK_KEY[value] : undefined}
          onClick={() => onMark(issue.id, mark === value ? null : value)}>{value === "intentional" ? <Check aria-hidden="true" /> : <Send aria-hidden="true" />}{REVIEW_MARK_LABEL[value]}{shortcuts && <kbd>{MARK_KEY[value]}</kbd>}</button>)}
      </div>}
    </div>
  );
}
