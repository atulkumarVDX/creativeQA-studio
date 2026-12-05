import type { FindingIssue } from "@/features/findings/issue-model";

export type ReviewMark = "intentional" | "to-designer";
export type ReviewMarks = Record<string, ReviewMark>;

export const REVIEW_MARK_LABEL: Record<ReviewMark, string> = { intentional: "Intentional", "to-designer": "To designer" };

/** Marks are kept per package in this browser only. */
export function reviewMarksStorageKey(sourceFile: string, packageSizeBytes: number) {
  return `tqa:review-marks:v1:${sourceFile}:${packageSizeBytes}`;
}

export function parseReviewMarks(raw: string | null): ReviewMarks {
  if (!raw) return {};
  try {
    const value = JSON.parse(raw) as unknown;
    if (!value || typeof value !== "object" || Array.isArray(value)) return {};
    return Object.fromEntries(Object.entries(value as Record<string, unknown>)
      .filter((entry): entry is [string, ReviewMark] => entry[1] === "intentional" || entry[1] === "to-designer"));
  } catch {
    return {};
  }
}

/**
 * Save a package's marks; with none left the entry is removed, so a reset
 * package does not keep an empty record. Storage errors (full or blocked)
 * are reported, not thrown: the marks then live for this visit only.
 */
export function saveReviewMarks(storage: Pick<Storage, "setItem" | "removeItem">, key: string, marks: ReviewMarks) {
  try {
    if (Object.keys(marks).length) storage.setItem(key, JSON.stringify(marks));
    else storage.removeItem(key);
    return true;
  } catch {
    return false;
  }
}

/** Progress over the issues that need a decision (Must fix and Check). */
export function reviewProgress(issues: FindingIssue[], marks: ReviewMarks) {
  const actionable = issues.filter(issue => issue.bucket !== "fyi");
  const reviewed = actionable.filter(issue => marks[issue.id]);
  return {
    total: actionable.length,
    reviewed: reviewed.length,
    toDesigner: reviewed.filter(issue => marks[issue.id] === "to-designer").length,
  };
}

/** Review state for the downloadable JSON report. */
export function reviewReport(issues: FindingIssue[], marks: ReviewMarks) {
  return {
    progress: reviewProgress(issues, marks),
    issues: issues.map(issue => ({
      id: issue.id, ruleId: issue.ruleId, severity: issue.severity, bucket: issue.bucket, title: issue.title,
      tab: issue.tab ?? null, sizes: issue.sizes, mark: marks[issue.id] ?? null,
    })),
  };
}
