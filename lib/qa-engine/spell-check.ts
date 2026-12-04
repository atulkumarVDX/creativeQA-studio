import type { Finding } from "@/lib/qa-engine";
import type { LayerContext, Speller, SpellerSet } from "@/lib/qa-engine/types";
import { makeFinding } from "@/lib/qa-engine/findings";
import { getText, normalizeLayerText } from "@/lib/qa-engine/text-analysis";
import { isArabicScript, languageSpeller, pickLayerLanguage } from "@/lib/qa-engine/spell-language";
import {
  MAX_ACRONYM_LENGTH,
  MAX_SPELLING_SUGGESTIONS,
  MAX_SUGGESTION_LOOKUPS,
  MAX_TYPO_DISTANCE,
  MIN_WORDS_FOR_LANGUAGE_GUARD,
  SPELL_LANGUAGES,
  UNKNOWN_WORD_RATIO_LIMIT,
  type SpellLanguage,
} from "@/config/spell-check";
import { CUSTOM_TERMS } from "@/config/spell-terms";

type Occurrence = { word: string; index: number; text: string; context: LayerContext; speller: Speller };
type LanguageSpeller = { language: SpellLanguage; speller: Speller };

const LATIN = "A-Za-z\\u00C0-\\u024F\\u1E00-\\u1EFF";
// Arabic letters plus harakat and tatweel, which the Arabic dictionary ignores.
const ARABIC = "\\u0621-\\u064A\\u064B-\\u065F\\u0670-\\u06D3\\u0640";
// Apostrophes join elisions (l'été, don't), hyphens join compounds, and the
// Catalan middle dot joins l·l (col·lecció).
const WORD = new RegExp(`[${LATIN}]+(?:['\\u2019\\u00B7-][${LATIN}]+)*|[${ARABIC}]+`, "g");
// Whitespace-delimited chunks that are not prose: URLs, domains, emails,
// handles, hashtags and anything containing a digit (5mg, COVID-19, 24/7).
const NON_PROSE_CHUNK = /^(?:https?:|www\.)|[@#\d٠-٩]|[A-Za-z]\.[A-Za-z]{2,}/i;

function plain(word: string) {
  return word.replace(/’/g, "'");
}

/** Lower-cased words from custom term lists. */
export function customWordSet(terms: Iterable<string>) {
  const words = new Set<string>();
  for (const term of terms) {
    for (const match of String(term).matchAll(WORD)) words.add(plain(match[0]).toLowerCase());
  }
  return words;
}

/** FDA, ISI, HCPs, APIs. */
function isAcronym(word: string) {
  const stem = word.replace(/s$/, "");
  return stem.length <= MAX_ACRONYM_LENGTH && stem === stem.toUpperCase() && stem !== stem.toLowerCase();
}

/** iPhone, YouTube, eBay: internal capitals almost always mark a brand. */
function hasInternalCapital(word: string) {
  return /[a-zß-ÿ][A-ZÀ-Þ]/.test(word);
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

function accepts(speller: Speller, word: string): boolean {
  const base = word.replace(/'s$/i, "");
  return speller.correct(word) || (base !== word && speller.correct(base))
    || (word.includes("-") && word.split("-").every(part => part.length < 2 || accepts(speller, part)));
}

/** Optimal string alignment distance: edits, with swapped neighbours as one. */
export function editDistance(a: string, b: string) {
  const x = a.toLowerCase();
  const y = b.toLowerCase();
  const rows = Array.from({ length: x.length + 1 }, (_, i) => [i, ...Array<number>(y.length).fill(0)]);
  for (let j = 1; j <= y.length; j += 1) rows[0][j] = j;
  for (let i = 1; i <= x.length; i += 1) {
    for (let j = 1; j <= y.length; j += 1) {
      const cost = x[i - 1] === y[j - 1] ? 0 : 1;
      rows[i][j] = Math.min(rows[i - 1][j] + 1, rows[i][j - 1] + 1, rows[i - 1][j - 1] + cost);
      if (i > 1 && j > 1 && x[i - 1] === y[j - 2] && x[i - 2] === y[j - 1]) rows[i][j] = Math.min(rows[i][j], rows[i - 2][j - 2] + 1);
    }
  }
  return rows[x.length][y.length];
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

function shortCopy(text: string) {
  return `“${text.slice(0, 100)}${text.length > 100 ? "…" : ""}”`;
}

function placesOf(occurrences: Occurrence[]) {
  const layers = new Map(occurrences.map(item => [item.context.layer.layerID ?? item.context.layer, item.context]));
  const sizes = [...new Set([...layers.values()].map(context => context.artboard).filter(Boolean))];
  return `${layers.size} text layer${layers.size === 1 ? "" : "s"}${sizes.length ? ` across ${sizes.join(", ")}` : ""}`;
}

function addOccurrence(map: Map<string, Occurrence[]>, key: string, occurrence: Occurrence) {
  const list = map.get(key) ?? [];
  list.push(occurrence);
  map.set(key, list);
}

/**
 * Flags packages that use both US and British spelling, such as "color" on
 * one size and "favourite" on another. The less frequent variant is reported.
 */
function englishVariantFinding(us: Occurrence[], gb: Occurrence[]): Finding | null {
  const usWords = new Set(us.map(item => plain(item.word).toLowerCase()));
  const gbWords = new Set(gb.map(item => plain(item.word).toLowerCase()));
  if (!usWords.size || !gbWords.size) return null;
  const usMajority = usWords.size >= gbWords.size;
  const minority = usMajority ? gb : us;
  const majorityWords = [...(usMajority ? usWords : gbWords)];
  const minorityWords = [...(usMajority ? gbWords : usWords)];
  const [first] = minority;
  return makeFinding({
    ruleId: "copy.spelling-variant",
    severity: "warning",
    confidence: "medium",
    title: `US and British spellings are mixed: ${quoteList(minorityWords.slice(0, 3))}.`,
    message: `Most of the copy uses ${usMajority ? "US" : "British"} spelling (${quoteList(majorityWords.slice(0, 4))}), but ${quoteList(minorityWords.slice(0, 6))} ${minorityWords.length === 1 ? "is" : "are"} ${usMajority ? "British" : "US"}. Use one convention for the market.`,
    evidence: `${usMajority ? "British" : "US"}-only words appear in ${placesOf(minority)}. Canadian copy can mix both on purpose.`,
    highlight: excerpt(first.text, first.index, first.word.length),
    ...locationOf(first.context),
  });
}

/**
 * Spell checks copy in every supported language. Each text layer is checked
 * against its own language (see spell-language.ts); words also pass when the
 * English dictionaries or the custom term lists know them. Each distinct
 * unknown word is reported once, at its first occurrence.
 */
export function analyzeSpelling(textContexts: LayerContext[], spellers: SpellerSet, extraTerms: Iterable<string> = []): Finding[] {
  const custom = customWordSet([...CUSTOM_TERMS, ...extraTerms]);
  const languages = (Object.keys(SPELL_LANGUAGES) as SpellLanguage[])
    .map(language => ({ language, speller: languageSpeller(language, spellers) }))
    .filter((item): item is LanguageSpeller => Boolean(item.speller));
  const latin = languages.filter(item => !SPELL_LANGUAGES[item.language].script);
  const arabic = languages.find(item => item.language === "ar")?.speller;
  const english = languages.find(item => item.language === "en")?.speller;
  const { "en-US": us, "en-GB": gb } = spellers;
  if (!languages.length) return [];

  const unknown = new Map<string, Occurrence[]>();
  const usOnly: Occurrence[] = [];
  const gbOnly: Occurrence[] = [];
  const checked = new Set<string>();

  for (const context of textContexts) {
    if (context.excluded) continue;
    const text = getText(context.layer);
    const words = extractWords(text);
    const latinWords = words.filter(item => !isArabicScript(item.word)).map(item => plain(item.word));
    const layerLanguage = pickLayerLanguage(latinWords, latin);
    const layerSpeller = latin.find(item => item.language === layerLanguage)?.speller;
    for (const { word, index } of words) {
      const arabicWord = isArabicScript(word);
      const speller = arabicWord ? arabic : layerSpeller;
      if (!speller) continue;
      const value = plain(word);
      const key = value.toLowerCase();
      checked.add(key);
      const occurrence = { word, index, text, context, speller };
      if (custom.has(key) || custom.has(key.replace(/'s$/, ""))) continue;
      if (accepts(speller, value) || (!arabicWord && english && accepts(english, value))) {
        if (!arabicWord && us && gb && layerLanguage === "en") {
          const inUs = accepts(us, value);
          const inGb = accepts(gb, value);
          if (inUs && !inGb) usOnly.push(occurrence);
          if (inGb && !inUs) gbOnly.push(occurrence);
        }
        continue;
      }
      addOccurrence(unknown, key, occurrence);
    }
  }

  const findings: Finding[] = [];
  const variant = englishVariantFinding(usOnly, gbOnly);
  if (variant) findings.push(variant);
  if (!unknown.size) return findings;

  if (checked.size >= MIN_WORDS_FOR_LANGUAGE_GUARD && unknown.size / checked.size > UNKNOWN_WORD_RATIO_LIMIT) {
    const supported = Object.values(SPELL_LANGUAGES).map(item => item.label).join(", ");
    findings.push(makeFinding({
      ruleId: "copy.spelling-language",
      severity: "info",
      confidence: "medium",
      title: "Spell check skipped: the copy may be in an unsupported language.",
      message: `${unknown.size} of ${checked.size} distinct words are not in the bundled dictionaries (${supported}), so individual spelling findings were not listed.`,
      evidence: `Unknown words include ${quoteList([...unknown.keys()].slice(0, 8))}.`,
    }));
    return findings;
  }

  let lookups = 0;
  for (const occurrences of unknown.values()) {
    const [first] = occurrences;
    const suggestions = lookups++ < MAX_SUGGESTION_LOOKUPS
      ? first.speller.suggest(plain(first.word)).slice(0, MAX_SPELLING_SUGGESTIONS) : [];
    // A word one or two edits from a dictionary word is most likely a typo.
    // A word with only distant suggestions is most likely a name, product or
    // brand term the dictionaries do not know (Spiriva → "Spiritual").
    const likelyTypo = suggestions.some(suggestion => editDistance(suggestion, first.word) <= MAX_TYPO_DISTANCE);
    findings.push(makeFinding({
      ruleId: "copy.spelling",
      severity: likelyTypo ? "warning" : "info",
      confidence: likelyTypo ? "medium" : "low",
      title: `Possible spelling mistake: “${first.word}”.`,
      message: likelyTypo
        ? `Did you mean ${quoteList(suggestions)}? Found in ${shortCopy(first.text)}.`
        : `“${first.word}” is not in the bundled dictionaries and no close match was found. If it is a brand or product name, add it to the custom dictionary.`,
      evidence: `Appears in ${placesOf(occurrences)}.`,
      highlight: excerpt(first.text, first.index, first.word.length),
      ...locationOf(first.context),
    }));
  }
  return findings;
}
