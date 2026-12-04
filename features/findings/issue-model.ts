import type { Finding, Severity } from "@/lib/qa-engine";

export type IssueBucket = "fix" | "check" | "fyi";

/** One problem, merged across every size where it occurs. */
export type FindingIssue = {
  id: string;
  ruleId: string;
  severity: Severity;
  bucket: IssueBucket;
  title: string;
  message: string;
  category: string;
  reason: string;
  suggestedFix: string;
  tab?: string;
  sizes: string[];
  findings: Finding[];
  comparison?: Finding["comparison"];
};

export type IssueFilters = { query: string; bucket: IssueBucket | "all"; category: string; tab: string; size: string };

export const BUCKET_OF: Record<Severity, IssueBucket> = { error: "fix", warning: "check", info: "fyi" };
const SEVERITY_RANK: Record<Severity, number> = { error: 0, warning: 1, info: 2 };

function stableId(value: string) {
  let hash = 2166136261;
  for (let i = 0; i < value.length; i += 1) hash = Math.imul(hash ^ value.charCodeAt(i), 16777619);
  return `i-${(hash >>> 0).toString(36)}`;
}

function mergeKey(finding: Finding, sizeNames: RegExp | null) {
  if (finding.issueKey) return `${finding.ruleId}|${finding.issueKey}`;
  if (!finding.artboard) return `${finding.ruleId}|${finding.title}|${finding.message}`;
  const message = sizeNames ? finding.message.replace(sizeNames, "") : finding.message;
  return [finding.ruleId, finding.tab || "", finding.title, message, finding.highlight?.value || ""].join("|");
}

/** Merge per-size findings into issues, most serious and widest first. */
export function buildIssues(findings: Finding[], sizes: string[]): FindingIssue[] {
  const escaped = sizes.map(size => size.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
  const sizeNames = escaped.length ? new RegExp(`\\b(?:${escaped.join("|")})\\b`, "gi") : null;
  const issues = new Map<string, FindingIssue>();
  for (const finding of findings) {
    const key = mergeKey(finding, sizeNames);
    const current = issues.get(key);
    if (!current) {
      issues.set(key, {
        id: stableId(key), ruleId: finding.ruleId, severity: finding.severity, bucket: BUCKET_OF[finding.severity],
        title: finding.title, message: finding.message, category: finding.category, reason: finding.reason,
        suggestedFix: finding.suggestedFix, tab: finding.tab, sizes: finding.artboard ? [finding.artboard] : [],
        findings: [finding], comparison: finding.comparison,
      });
      continue;
    }
    current.findings.push(finding);
    if (finding.artboard && !current.sizes.includes(finding.artboard)) current.sizes.push(finding.artboard);
    if (SEVERITY_RANK[finding.severity] < SEVERITY_RANK[current.severity]) {
      Object.assign(current, { severity: finding.severity, bucket: BUCKET_OF[finding.severity], title: finding.title, message: finding.message, comparison: finding.comparison });
    }
  }
  const order = new Map(sizes.map((size, index) => [size, index]));
  return [...issues.values()]
    .map(issue => ({ ...issue, sizes: issue.sizes.sort((a, b) => (order.get(a) ?? 99) - (order.get(b) ?? 99)) }))
    .sort((a, b) => SEVERITY_RANK[a.severity] - SEVERITY_RANK[b.severity] || b.sizes.length - a.sizes.length || a.title.localeCompare(b.title));
}

export function filterIssues(issues: FindingIssue[], filters: IssueFilters) {
  const query = filters.query.trim().toLowerCase();
  return issues.filter(issue =>
    (filters.bucket === "all" || issue.bucket === filters.bucket)
    && (filters.category === "all" || issue.category === filters.category)
    && (filters.tab === "all" || issue.tab === filters.tab)
    && (filters.size === "all" || issue.sizes.includes(filters.size))
    && (!query || [issue.title, issue.message, issue.suggestedFix, issue.category, issue.tab, issue.comparison?.expected, issue.comparison?.actual,
      ...issue.sizes, ...issue.findings.map(finding => `${finding.layerName || ""} ${finding.evidence || ""}`)]
      .some(value => String(value || "").toLowerCase().includes(query))));
}

export function countBuckets(issues: FindingIssue[]) {
  return issues.reduce((counts, issue) => ({ ...counts, [issue.bucket]: counts[issue.bucket] + 1 }), { fix: 0, check: 0, fyi: 0 } as Record<IssueBucket, number>);
}

export function getIssueFacets(issues: FindingIssue[]) {
  return {
    categories: [...new Set(issues.map(issue => issue.category))].sort(),
    tabs: [...new Set(issues.map(issue => issue.tab).filter((value): value is string => Boolean(value)))].sort((a, b) => a.localeCompare(b, undefined, { numeric: true })),
    sizes: [...new Set(issues.flatMap(issue => issue.sizes))],
  };
}
