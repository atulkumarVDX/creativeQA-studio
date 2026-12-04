/**
 * Spell check settings for the QA engine.
 *
 * BRAND_TERMS is the shared custom dictionary: brand, product and platform
 * words that the US English dictionary does not know. Matching ignores case.
 * Multi-word terms are split, so "Turbo QA" adds "Turbo" and "QA".
 * Add a word here when it is approved copy, not to silence a real typo.
 */
export const BRAND_TERMS: readonly string[] = [
  "VDX",
  "Instream",
  "Showcase",
];

/** Dictionary that the bundled Hunspell files describe. */
export const SPELL_CHECK_LOCALE = "en-US";

/** At most this many suggestions are shown per word. */
export const MAX_SPELLING_SUGGESTIONS = 3;

/**
 * Suggestion lookup is the slow part of Hunspell (up to ~150 ms per unknown
 * word), so it runs only for the first N unknown words.
 */
export const MAX_SUGGESTION_LOOKUPS = 60;

/**
 * Copy in another language makes most words unknown. When more than this
 * share of distinct words is unknown (and at least MIN_WORDS_FOR_LANGUAGE_GUARD
 * distinct words were checked), one note replaces the per-word findings.
 */
export const UNKNOWN_WORD_RATIO_LIMIT = 0.3;
export const MIN_WORDS_FOR_LANGUAGE_GUARD = 20;

/** All-caps words up to this length are treated as acronyms and skipped. */
export const MAX_ACRONYM_LENGTH = 5;
