import type { ReactNode } from "react";
import type { FindingIssue } from "@/features/findings/issue-model";
import { REVIEW_MARK_LABEL, type ReviewMark } from "@/features/findings/review-marks";

type IssueRowProps = {
  issue: FindingIssue;
  number?: number;
  mark?: ReviewMark;
  /** Short context such as "3 sizes" or "Tab 2". */
  meta?: ReactNode;
  selected?: boolean;
  onSelect: () => void;
};

/** One issue on one line; the detail opens elsewhere. */
export function IssueRow({ issue, number, mark, meta, selected, onSelect }: IssueRowProps) {
  return (
    <button type="button" className={`issue-row ${issue.severity}${mark ? " reviewed" : ""}${selected ? " selected" : ""}`}
      aria-current={selected || undefined} onClick={onSelect}>
      <span className={`issue-number ${issue.severity}`} aria-hidden="true">{number ?? ""}</span>
      <span className="issue-row-title">{issue.title}</span>
      {meta && <span className="issue-row-meta">{meta}</span>}
      {mark && <span className={`issue-row-mark ${mark}`}>{REVIEW_MARK_LABEL[mark]}</span>}
    </button>
  );
}
