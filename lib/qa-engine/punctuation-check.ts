import type { Finding } from "@/lib/qa-engine";
import type { LayerContext } from "@/lib/qa-engine/types";
import type { SpellLanguage } from "@/config/spell-check";
import { makeFinding } from "@/lib/qa-engine/findings";
import { getText } from "@/lib/qa-engine/text-analysis";
import { excerpt, locationOf, placesOf, shortCopy } from "@/lib/qa-engine/copy-findings";

/** One punctuation problem at a position in a piece of copy. */
export type PunctuationIssue = {
  ruleId: string;
  index: number;
  length: number;
  title: string;
  message: string;
  severity: "warning" | "info";
};

const LETTER = "A-Za-z\\u00C0-\\u024F\\u0621-\\u064A";
const PAIRS: [string, string, string][] = [["(", ")", "parenthesis"], ["[", "]", "bracket"], ["“", "”", "curly quote"], ["«", "»", "guillemet"]];

/**
 * Blanks out URLs, domains, emails, handles and tokens with digits, keeping
 * every other position, so the rules below never look inside them
 * (www.site.com, 10:30, 1,000, 24/7).
 */
function maskNonProse(text: string) {
  return text.replace(/\S+/g, chunk => (/^(?:https?:|www\.)/i.test(chunk) || /[@#\d]|[a-z]\.[a-z]{2,}/.test(chunk) ? " ".repeat(chunk.length) : chunk));
}

function issue(ruleId: string, index: number, length: number, title: string, message: string, severity: PunctuationIssue["severity"] = "warning"): PunctuationIssue {
  return { ruleId, index, length, title, message, severity };
}

/**
 * Punctuation rules that hold across the supported copy languages, plus the
 * Spanish and French conventions. Pure and position-based, so results can be
 * highlighted and grammar findings for the same spot can be skipped.
 */
export function punctuationIssues(text: string, language: SpellLanguage): PunctuationIssue[] {
  const issues: PunctuationIssue[] = [];
  const prose = maskNonProse(text);
  // French sets a (thin) space before ; : ! ? and inside « », so those are not errors there.
  const spaceBefore = language === "fr" ? /([^\s])( +)([,.])(?=\s|$)/g : /([^\s])( +)([,.;:!?،])(?=\s|$)/g;
  for (const match of prose.matchAll(spaceBefore)) {
    const at = (match.index ?? 0) + match[1].length;
    issues.push(issue("copy.punctuation-space-before", at, match[2].length + 1, `Space before “${match[3]}”.`, `Remove the space before “${match[3]}”.`));
  }
  for (const match of prose.matchAll(new RegExp(`[${LETTER}]([,;!?\\u060C])(?=[${LETTER}])`, "g"))) {
    const at = (match.index ?? 0) + 1;
    issues.push(issue("copy.punctuation-space-after", at, 1, `Missing space after “${match[1]}”.`, `Add a space after “${match[1]}”.`));
  }
  for (const match of prose.matchAll(/[a-zß-ÿ]{2}\.(?=[A-ZÀ-Þ][a-zß-ÿ])/g)) {
    const at = (match.index ?? 0) + 2;
    issues.push(issue("copy.punctuation-space-after", at, 1, "Missing space after a full stop.", "Add a space after the full stop so the next sentence starts separately."));
  }
  for (const match of prose.matchAll(/!{2,}|\?{2,}|,{2,}|;{2,}|(?<!\.)\.\.(?!\.)|\.{4,}/g)) {
    issues.push(issue("copy.punctuation-repeated", match.index ?? 0, match[0].length, `Repeated punctuation “${match[0]}”.`, match[0].startsWith(".") ? "Use one full stop, or an ellipsis (…) of exactly three dots." : `Use a single “${match[0][0]}”.`));
  }
  for (const [open, close, name] of PAIRS) {
    const opens = prose.split(open).length - 1;
    const closes = prose.split(close).length - 1;
    if (opens !== closes) {
      const missing = opens > closes ? close : open;
      const at = opens > closes ? prose.lastIndexOf(open) : prose.indexOf(close);
      issues.push(issue("copy.punctuation-unbalanced", at, 1, `Unmatched ${name}: “${missing}” is missing.`, `The copy has ${opens} “${open}” and ${closes} “${close}”. Add the missing “${missing}” or remove the extra one.`));
    }
  }
  const straightQuotes = prose.split("\"").length - 1;
  if (straightQuotes % 2) issues.push(issue("copy.punctuation-unbalanced", prose.lastIndexOf("\""), 1, "Unmatched quotation mark.", `The copy has ${straightQuotes} straight quotation marks, so one has no partner.`));
  if (language === "es") {
    // Spanish opens questions and exclamations with ¿ and ¡.
    for (const match of prose.matchAll(/[¡¿]?[^.!?¡¿\n]*[?!]/g)) {
      const end = match[0].at(-1);
      const opener = end === "?" ? "¿" : "¡";
      const sentence = match[0].trim();
      if (sentence.length > 1 && !sentence.includes(opener)) {
        const at = (match.index ?? 0) + match[0].indexOf(sentence[0]);
        issues.push(issue("copy.punctuation-spanish-opening", at, sentence.length, `Missing opening “${opener}”.`, `Spanish ${end === "?" ? "questions" : "exclamations"} start with “${opener}”: “${opener}${sentence}”.`));
      }
    }
  }
  if (language === "fr") {
    for (const match of prose.matchAll(new RegExp(`[${LETTER}0-9»)]([;:!?])`, "g"))) {
      issues.push(issue("copy.punctuation-french-spacing", (match.index ?? 0) + 1, 1, `No space before “${match[1]}”.`, `French typography puts a non-breaking space before “${match[1]}”. Check the house style for this market.`, "info"));
    }
  }
  return issues.sort((a, b) => a.index - b.index);
}

type Occurrence = { issue: PunctuationIssue; text: string; context: LayerContext };

/**
 * Punctuation findings for every visible text layer. The same problem in the
 * same copy repeated across sizes is reported once, with every place it
 * appears listed as evidence.
 */
export function analyzePunctuation(textContexts: LayerContext[], languageOf: (text: string) => SpellLanguage): Finding[] {
  const groups = new Map<string, Occurrence[]>();
  for (const context of textContexts) {
    if (context.excluded) continue;
    const text = getText(context.layer);
    for (const found of punctuationIssues(text, languageOf(text))) {
      const key = `${found.ruleId}|${found.index}|${text}`;
      groups.set(key, [...(groups.get(key) ?? []), { issue: found, text, context }]);
    }
  }
  return [...groups.values()].map(occurrences => {
    const [{ issue: found, text, context }] = occurrences;
    return makeFinding({
      ruleId: found.ruleId,
      severity: found.severity,
      confidence: found.severity === "info" ? "medium" : "high",
      title: found.title,
      message: `${found.message} Found in ${shortCopy(text)}.`,
      evidence: `Appears in ${placesOf(occurrences)}.`,
      highlight: excerpt(text, found.index, found.length),
      ...locationOf(context),
    });
  });
}
