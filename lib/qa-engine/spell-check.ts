import type { Finding } from "@/lib/qa-engine";
import type { LayerContext, Speller } from "@/lib/qa-engine/types";
import { makeFinding } from "@/lib/qa-engine/findings";
import { getText, normalizeLayerText } from "@/lib/qa-engine/text-analysis";
import {
  BRAND_TERMS,
  MAX_ACRONYM_LENGTH,
  MAX_SPELLING_SUGGESTIONS,
  MAX_SUGGESTION_LOOKUPS,
  MIN_WORDS_FOR_LANGUAGE_GUARD,
  SPELL_CHECK_LOCALE,
  UNKNOWN_WORD_RATIO_LIMIT,
} from "@/config/spell-check";

type WordOccurrence = { word: string; index: number; text: string; context: LayerContext };

const WORD = /[A-Za-zÀ-ɏ]+(?:['’-][A-Za-zÀ-ɏ]+)*/g;
// Whitespace-delimited chunks that are not prose: URLs, domains, emails,
// handles, hashtags and anything containing a digit (5mg, COVID-19, 24/7).
const NON_PROSE_CHUNK = /^(?:https?:|www\.)|[@#\d]|[A-Za-z]\.[A-Za-z]{2,}/i;

/** Lower-cased single words from brand terms and other trusted sources. */
export function customWordSet(terms: Iterable<string>) {
  const words = new Set<string>();
  for (const term of terms) {
    for (const match of String(term).matchAll(WORD)) words.add(match[0].replace(/’/g, "'").toLowerCase());
  }
  return words;
}

function isAcronym(word: string) {
  return word.length <= MAX_ACRONYM_LENGTH && word === word.toUpperCase() && word !== word.toLowerCase();
}

/** iPhone, YouTube, eBay: internal capitals almost always mark a brand. */
function hasInternalCapital(word: string) {
  return /[a-z][A-Z]/.test(word) || /^[a-z]+[A-Z]/.test(word);
}

export function extractWords(text: string) {
  const words: { word: string; index: number }[] = [];
  for (const chunk of text.matchAll(/\S+/g)) {
    if (NON_PROSE_CHUNK.test(chunk[0])) continue;
    for (const match of chunk[0].matchAll(WORD)) {
      const word = match[0];
      if (word.length < 2 || isAcronym(word) || hasInternalCapital(word)) continue;
      words.push({ word, index: (chunk.index ?? 0) + (match.index ?? 0) });
    }
  }
  return words;
}

function isKnown(word: string, speller: Speller, custom: Set<string>, cache: Map<string, boolean>): boolean {
  const cached = cache.get(word);
  if (cached !== undefined) return cached;
  const plain = word.replace(/’/g, "'");
  const base = plain.replace(/'s$/i, "");
  const known = custom.has(plain.toLowerCase()) || custom.has(base.toLowerCase())
    || speller.correct(plain) || speller.correct(base)
    || (plain.includes("-") && plain.split("-").every(part => part.length < 2 || isKnown(part, speller, custom, cache)));
  cache.set(word, known);
  return known;
}

function excerpt(text: string, index: number, length: number) {
  const start = Math.max(0, index - 42);
  const end = Math.min(text.length, index + length + 42);
  return {
    prefix: (start > 0 ? "…" : "") + text.slice(start, index),
    value: text.slice(index, index + length),
    suffix: text.slice(index + length, end) + (end < text.length ? "…" : ""),
  };
}

function locationOf(context: LayerContext) {
  return {
    artboard: context.artboard || undefined,
    tab: context.tab || undefined,
    slide: context.slide || undefined,
    layerName: normalizeLayerText(context.layer.name) || "Untitled text layer",
    layerId: context.layer.layerID,
  };
}

function quoteList(values: string[]) {
  return values.map(value => `“${value}”`).join(", ");
}

/**
 * Flags words that are neither in the US English dictionary nor in the custom
 * word list. Each distinct word is reported once, at its first occurrence,
 * with the other places it appears listed as evidence.
 */
export function analyzeSpelling(textContexts: LayerContext[], speller: Speller, extraTerms: Iterable<string> = []): Finding[] {
  const custom = customWordSet([...BRAND_TERMS, ...extraTerms]);
  const cache = new Map<string, boolean>();
  const unknown = new Map<string, WordOccurrence[]>();
  const checked = new Set<string>();

  for (const context of textContexts) {
    if (context.excluded) continue;
    const text = getText(context.layer);
    for (const { word, index } of extractWords(text)) {
      const key = word.replace(/’/g, "'").toLowerCase();
      checked.add(key);
      if (isKnown(word, speller, custom, cache)) continue;
      const occurrences = unknown.get(key) ?? [];
      occurrences.push({ word, index, text, context });
      unknown.set(key, occurrences);
    }
  }
  if (!unknown.size) return [];

  if (checked.size >= MIN_WORDS_FOR_LANGUAGE_GUARD && unknown.size / checked.size > UNKNOWN_WORD_RATIO_LIMIT) {
    const sample = [...unknown.keys()].slice(0, 8);
    return [makeFinding({
      ruleId: "copy.spelling-language",
      severity: "info",
      confidence: "medium",
      title: "Spell check skipped: the copy may not be in US English.",
      message: `${unknown.size} of ${checked.size} distinct words are not in the ${SPELL_CHECK_LOCALE} dictionary, so individual spelling findings were not listed.`,
      evidence: `Unknown words include ${quoteList(sample)}.`,
    })];
  }

  let lookups = 0;
  return [...unknown.values()].map(occurrences => {
    const [first] = occurrences;
    const suggestions = lookups++ < MAX_SUGGESTION_LOOKUPS
      ? speller.suggest(first.word).slice(0, MAX_SPELLING_SUGGESTIONS) : [];
    const layers = new Map(occurrences.map(item => [item.context.layer.layerID ?? item.context.layer, item.context]));
    const sizes = [...new Set([...layers.values()].map(context => context.artboard).filter(Boolean))];
    // A near miss with suggestions is most likely a typo. A word with none is
    // most likely a name, product or brand term the dictionary does not know.
    const likelyTypo = suggestions.length > 0;
    return makeFinding({
      ruleId: "copy.spelling",
      severity: likelyTypo ? "warning" : "info",
      confidence: likelyTypo ? "medium" : "low",
      title: `Possible spelling mistake: “${first.word}”.`,
      message: likelyTypo
        ? `Did you mean ${quoteList(suggestions)}? Found in “${first.text.slice(0, 100)}${first.text.length > 100 ? "…" : ""}”.`
        : `“${first.word}” is not in the ${SPELL_CHECK_LOCALE} dictionary. If it is a brand or product name, add it to the custom dictionary.`,
      evidence: `Appears in ${layers.size} text layer${layers.size === 1 ? "" : "s"}${sizes.length ? ` across ${sizes.join(", ")}` : ""}. Dictionary: ${SPELL_CHECK_LOCALE} (Hunspell, SCOWL) plus custom brand terms.`,
      highlight: excerpt(first.text, first.index, first.word.length),
      ...locationOf(first.context),
    });
  });
}
