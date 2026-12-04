import type { Finding } from "@/lib/qa-engine";
import type { GrammarIssue, GrammarResults, LayerContext } from "@/lib/qa-engine/types";
import { makeFinding } from "@/lib/qa-engine/findings";
import { getText } from "@/lib/qa-engine/text-analysis";
import { excerpt, locationOf, placesOf, quoteList, shortCopy } from "@/lib/qa-engine/copy-findings";
import { REPORTED_GRAMMAR_KINDS } from "@/config/grammar-check";

type Occurrence = { found: GrammarIssue; text: string; context: LayerContext };

const PUNCTUATION_KINDS = new Set(["Punctuation"]);

/**
 * Findings from grammar results computed ahead of analysis (see
 * features/package-workflow/grammar-review.ts). Issues at a position that a
 * punctuation finding already covers are skipped, and the same issue in the
 * same copy repeated across sizes is reported once.
 */
export function analyzeGrammar(
  textContexts: LayerContext[],
  results: GrammarResults,
  coveredPositions: (text: string) => number[] = () => [],
): Finding[] {
  const reported = new Set(REPORTED_GRAMMAR_KINDS);
  const groups = new Map<string, Occurrence[]>();
  for (const context of textContexts) {
    if (context.excluded) continue;
    const text = getText(context.layer);
    const covered = coveredPositions(text);
    for (const found of results.get(text) ?? []) {
      if (!reported.has(found.kind) || covered.some(index => index >= found.start - 1 && index <= found.end)) continue;
      const key = `${found.kind}|${found.start}|${found.message}|${text}`;
      groups.set(key, [...(groups.get(key) ?? []), { found, text, context }]);
    }
  }
  return [...groups.values()].map(occurrences => {
    const [{ found, text, context }] = occurrences;
    const problem = text.slice(found.start, found.end);
    const suggestions = [...new Set(found.suggestions.map(item => item.trim()).filter(Boolean))].slice(0, 3);
    return makeFinding({
      ruleId: PUNCTUATION_KINDS.has(found.kind) ? "copy.punctuation-grammar" : "copy.grammar",
      severity: "warning",
      confidence: "medium",
      title: `${PUNCTUATION_KINDS.has(found.kind) ? "Punctuation" : "Grammar"}: “${problem.trim() || problem}”.`,
      message: `${found.message.replace(/`([^`]*)`/g, "“$1”")}${suggestions.length ? ` Suggested: ${quoteList(suggestions)}.` : ""} Found in ${shortCopy(text)}.`,
      evidence: `${found.kind} check by Harper (English). Appears in ${placesOf(occurrences)}.`,
      highlight: excerpt(text, found.start, Math.max(1, found.end - found.start)),
      ...locationOf(context),
    });
  });
}
