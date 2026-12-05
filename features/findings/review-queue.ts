import type { ReviewMarks } from "@/features/findings/review-marks";

type Queued = { id: string };

/** J/K: the previous or next issue in the list, staying at the ends. */
export function stepIssue(list: Queued[], currentId: string | null, direction: 1 | -1): string | null {
  if (!list.length) return null;
  const index = list.findIndex(issue => issue.id === currentId);
  if (index < 0) return list[direction === 1 ? 0 : list.length - 1].id;
  return list[Math.max(0, Math.min(list.length - 1, index + direction))].id;
}

/** After a mark: the next issue without a mark, searching forward and wrapping. */
export function nextOpenIssue(list: Queued[], marks: ReviewMarks, currentId: string | null): string | null {
  const start = list.findIndex(issue => issue.id === currentId);
  for (let offset = 1; offset <= list.length; offset += 1) {
    const issue = list[(start + offset + list.length) % list.length];
    if (issue.id !== currentId && !marks[issue.id]) return issue.id;
  }
  return null;
}
