import {
  DEFAULT_SPELL_LANGUAGE,
  MIN_LANGUAGE_MARKERS,
  SPELL_LANGUAGES,
  type DictionaryId,
  type SpellLanguage,
} from "@/config/spell-check";
import type { Speller, SpellerSet } from "@/lib/qa-engine/types";

const LANGUAGES = Object.keys(SPELL_LANGUAGES) as SpellLanguage[];
const LATIN_WORD = /[A-Za-zÀ-ɏḀ-ỿ]+/g;
const MARKERS = new Map(LANGUAGES.map(language => [language, new Set(SPELL_LANGUAGES[language].markers)]));

function markerCounts(text: string) {
  const counts = new Map<SpellLanguage, number>();
  for (const match of text.toLowerCase().matchAll(LATIN_WORD)) {
    for (const language of LANGUAGES) {
      if (MARKERS.get(language)?.has(match[0])) counts.set(language, (counts.get(language) ?? 0) + 1);
    }
  }
  return counts;
}

/**
 * Languages present in a package's copy, most frequent first. English is
 * always included: it is the default and foreign-language creatives often
 * carry English words such as "Shop now".
 */
export function detectPackageLanguages(texts: Iterable<string>): SpellLanguage[] {
  const totals = new Map<SpellLanguage, number>();
  for (const text of texts) {
    for (const [language, count] of markerCounts(text)) totals.set(language, (totals.get(language) ?? 0) + count);
    for (const language of LANGUAGES) {
      const script = SPELL_LANGUAGES[language].script;
      if (script?.test(text)) totals.set(language, (totals.get(language) ?? 0) + MIN_LANGUAGE_MARKERS);
    }
  }
  const found = LANGUAGES
    .filter(language => (totals.get(language) ?? 0) >= MIN_LANGUAGE_MARKERS)
    .sort((a, b) => (totals.get(b) ?? 0) - (totals.get(a) ?? 0));
  return found.includes(DEFAULT_SPELL_LANGUAGE) ? found : [...found, DEFAULT_SPELL_LANGUAGE];
}

export function dictionariesFor(languages: Iterable<SpellLanguage>): DictionaryId[] {
  return [...new Set([...languages].flatMap(language => SPELL_LANGUAGES[language].dictionaries))];
}

/** The loaded dictionaries of one language, combined: any of them may accept a word. */
export function languageSpeller(language: SpellLanguage, spellers: SpellerSet): Speller | undefined {
  const loaded = SPELL_LANGUAGES[language].dictionaries.map(id => spellers[id]).filter((item): item is Speller => Boolean(item));
  if (!loaded.length) return undefined;
  return {
    correct: word => loaded.some(speller => speller.correct(word)),
    suggest: word => [...new Set(loaded.flatMap(speller => speller.suggest(word)))],
  };
}

export function isArabicScript(word: string) {
  return Boolean(SPELL_LANGUAGES.ar.script?.test(word));
}

/**
 * Chooses the language of one text layer among the loaded languages: the one
 * whose dictionaries accept the most of its Latin-script words. Ties go to
 * the language with more marker words in the layer, then to the package's
 * most frequent language.
 */
export function pickLayerLanguage(words: string[], candidates: { language: SpellLanguage; speller: Speller }[]): SpellLanguage {
  if (candidates.length < 2) return candidates[0]?.language ?? DEFAULT_SPELL_LANGUAGE;
  const markers = markerCounts(words.join(" "));
  let best = candidates[0];
  let bestScore = -1;
  for (const candidate of candidates) {
    const known = words.filter(word => candidate.speller.correct(word)).length;
    const score = known * 100 + (markers.get(candidate.language) ?? 0);
    if (score > bestScore) {
      best = candidate;
      bestScore = score;
    }
  }
  return best.language;
}

/** Spellers for each loaded language that is written in Latin script. */
export function latinLanguageSpellers(spellers: SpellerSet) {
  return LANGUAGES
    .filter(language => !SPELL_LANGUAGES[language].script)
    .map(language => ({ language, speller: languageSpeller(language, spellers) }))
    .filter((item): item is { language: SpellLanguage; speller: Speller } => Boolean(item.speller));
}

/**
 * The language of one piece of copy: Arabic when Arabic letters outnumber
 * Latin ones, otherwise the loaded language that fits its words best.
 */
export function textLanguage(text: string, spellers: SpellerSet): SpellLanguage {
  const arabicLetters = (text.match(/[ء-ي]/g) ?? []).length;
  const latinWords = text.match(LATIN_WORD) ?? [];
  if (arabicLetters > latinWords.join("").length) return "ar";
  return pickLayerLanguage(latinWords, latinLanguageSpellers(spellers));
}
