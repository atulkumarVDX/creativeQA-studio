import type { Finding, Severity } from "@/lib/qa-engine";
import type { FindingIssue } from "@/features/findings/issue-model";
import type { ReviewMarks } from "@/features/findings/review-marks";
import { formatFindingContextLabel } from "@/features/findings/finding-view-model";

/** What Main Unit shows right now, as reported by the preview. */
export type PreviewViewState = {
  mode: "compare" | "single";
  /** Sizes on screen, lower case. Empty while the preview has none selected. */
  sizes: string[];
  tab: string;
  slide: string;
};

/** A Must fix or Check issue with the number it keeps in every view. */
export type NumberedIssue = FindingIssue & { number: number };

/** One marker on the ad: every reviewable issue on one element of one size. */
export type IssuePin = {
  key: string;
  artboard: string;
  layerId: number;
  issueIds: string[];
  numbers: number[];
  severity: Severity;
  reviewed: boolean;
};

const SEVERITY_RANK: Record<Severity, number> = { error: 0, warning: 1, info: 2 };

const lower = (value: string | undefined) => String(value || "").toLowerCase();

export function pinKey(artboard: string, layerId: number) {
  return `${lower(artboard)}|${layerId}`;
}

/** Number Must fix and Check issues 1…n in their list order; FYI is not pinned. */
export function numberIssues(issues: FindingIssue[]): NumberedIssue[] {
  return issues.filter(issue => issue.bucket !== "fyi").map((issue, index) => ({ ...issue, number: index + 1 }));
}

/**
 * Compare lists issues on any size on screen plus package-level issues;
 * Single view lists only issues on its one size.
 */
export function issuesInView<T extends FindingIssue>(issues: T[], view: PreviewViewState | null): T[] {
  if (!view || !view.sizes.length) return issues;
  const onScreen = new Set(view.sizes);
  if (view.mode === "single") return issues.filter(issue => issue.sizes.some(size => onScreen.has(lower(size))));
  return issues.filter(issue => !issue.sizes.length || issue.sizes.some(size => onScreen.has(lower(size))));
}

/** The per-size findings of an issue that point at a renderable layer on screen. */
export function locatedFindings(issue: FindingIssue, view: PreviewViewState | null): Finding[] {
  const onScreen = new Set(view?.sizes || []);
  return issue.findings.filter(finding => finding.artboard && finding.layerId != null
    && (!onScreen.size || onScreen.has(lower(finding.artboard))));
}

/** Group issues by element so several issues on one layer share one pin. */
export function buildIssuePins(issues: NumberedIssue[], view: PreviewViewState | null, marks: ReviewMarks): IssuePin[] {
  const pins = new Map<string, IssuePin>();
  for (const issue of issues) {
    for (const finding of locatedFindings(issue, view)) {
      const key = pinKey(finding.artboard!, finding.layerId!);
      const pin = pins.get(key) || { key, artboard: finding.artboard!, layerId: finding.layerId!, issueIds: [], numbers: [], severity: issue.severity, reviewed: true };
      if (!pin.issueIds.includes(issue.id)) {
        pin.issueIds.push(issue.id);
        pin.numbers.push(issue.number);
        if (SEVERITY_RANK[issue.severity] < SEVERITY_RANK[pin.severity]) pin.severity = issue.severity;
        pin.reviewed = pin.reviewed && Boolean(marks[issue.id]);
      }
      pins.set(key, pin);
    }
  }
  return [...pins.values()].map(pin => ({ ...pin, numbers: [...pin.numbers].sort((a, b) => a - b) }));
}

/** "4" for one issue, "1 +2" for three issues on one element. */
export function pinLabel(pin: Pick<IssuePin, "numbers">) {
  const [first, ...rest] = pin.numbers;
  return rest.length ? `${first} +${rest.length}` : String(first);
}

/** Keys of the pins that show this issue. */
export function pinKeysOf(issue: FindingIssue, view: PreviewViewState | null) {
  return locatedFindings(issue, view).map(finding => pinKey(finding.artboard!, finding.layerId!));
}

/**
 * Where an issue can be seen when none of its pins is on screen: the first
 * located finding, preferring the current size, then the current tab.
 */
export function issueTarget(issue: FindingIssue, view: PreviewViewState | null): Finding | null {
  const located = locatedFindings(issue, view);
  if (!located.length) return null;
  const tab = view?.tab || "";
  return located.find(finding => lower(finding.tab) === tab) || located[0];
}

/** The finding's tab and slide are the ones the preview shows now. */
export function isCurrentState(finding: Pick<Finding, "tab" | "slide">, view: PreviewViewState) {
  return (!finding.tab || lower(finding.tab) === view.tab) && (!finding.slide || lower(finding.slide) === view.slide);
}

/** "Tab 3 · Slide 2" label for the state a finding sits on. */
export function stateLabel(finding: Pick<Finding, "tab" | "slide">) {
  return [finding.tab, finding.slide].filter((value): value is string => Boolean(value)).map(formatFindingContextLabel).join(" · ") || "Show";
}
