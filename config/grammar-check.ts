/**
 * Grammar check settings. English grammar runs in the browser with Harper
 * (harper.js). Other languages get the punctuation rules only.
 */

/**
 * Harper lint kinds reported as findings. Left out: Spelling (Hunspell does
 * spelling), Formatting (copy.spacing does spaces), Capitalization (ads use
 * title case and all caps on purpose), and Style, Readability, Enhancement,
 * Redundancy, Nonstandard, Regionalism and Miscellaneous, which are style
 * advice rather than errors in short ad copy.
 */
export const REPORTED_GRAMMAR_KINDS: readonly string[] = [
  "Agreement",
  "BoundaryError",
  "Eggcorn",
  "Grammar",
  "Malapropism",
  "Punctuation",
  "Repetition",
  "Typo",
  "Usage",
  "WordChoice",
  "WordOrder",
];

/** Harper rules switched off for ad copy (rule names from Harper's lint config). */
export const DISABLED_HARPER_RULES: readonly string[] = [
  "SpellCheck",
  "Spaces",
  "SentenceCapitalization",
  "LongSentences",
];
