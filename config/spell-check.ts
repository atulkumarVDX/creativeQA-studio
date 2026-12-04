/**
 * Spell check settings for the QA engine: the copy languages, the
 * dictionaries behind each one, and the limits that keep findings useful.
 * Custom words live in config/spell-terms.ts.
 */

/** Hunspell dictionaries bundled under vendor/dictionaries/<id>. */
export type DictionaryId = "en-US" | "en-GB" | "fr" | "es" | "es-MX" | "ca" | "de" | "nl" | "ar";

/** Copy languages VDX creatives are produced in. */
export type SpellLanguage = "en" | "fr" | "es" | "ca" | "de" | "nl" | "ar";

export type SpellLanguageConfig = {
  label: string;
  /**
   * A word is correct when any of these dictionaries accepts it. English
   * accepts US and British spelling (the US 73%, and UK, AU, NZ, ZA, IN, UAE
   * use British forms); a separate check flags packages that mix the two.
   * Spanish accepts Spain and Mexico spellings.
   */
  dictionaries: DictionaryId[];
  /**
   * Frequent words that mark copy as this language. Two hits in the package
   * load the language's dictionaries. Words shared by several languages
   * ("de", "la", "en") are left out on purpose.
   */
  markers: string[];
  /** Arabic is recognized by script rather than marker words. */
  script?: RegExp;
};

export const SPELL_LANGUAGES: Record<SpellLanguage, SpellLanguageConfig> = {
  en: {
    label: "English",
    dictionaries: ["en-US", "en-GB"],
    markers: ["the", "and", "your", "you", "for", "with", "our", "now", "more", "learn", "shop", "today", "get", "free", "about", "is", "are", "of", "to", "this", "at"],
  },
  fr: {
    label: "French",
    dictionaries: ["fr"],
    markers: ["le", "les", "des", "du", "et", "vous", "votre", "vos", "pour", "avec", "une", "est", "sur", "nos", "notre", "découvrez", "plus", "maintenant", "au", "aux"],
  },
  es: {
    label: "Spanish",
    dictionaries: ["es", "es-MX"],
    markers: ["el", "los", "las", "del", "y", "para", "con", "tu", "tus", "su", "una", "es", "más", "nuestra", "nuestro", "ahora", "descubre", "conoce", "aquí", "por"],
  },
  ca: {
    label: "Catalan",
    dictionaries: ["ca"],
    markers: ["els", "amb", "nostra", "nostre", "ara", "més", "descobreix", "teu", "teva", "és", "aquí", "dels", "per", "i", "molt"],
  },
  de: {
    label: "German",
    dictionaries: ["de"],
    markers: ["der", "die", "das", "und", "mit", "für", "sie", "ihr", "ihre", "jetzt", "mehr", "ein", "eine", "ist", "unsere", "zu", "den", "dem", "entdecken", "auf"],
  },
  nl: {
    label: "Dutch",
    dictionaries: ["nl"],
    markers: ["het", "een", "van", "voor", "met", "je", "jouw", "uw", "nu", "meer", "onze", "ontdek", "bij", "ook", "naar", "wij", "zijn"],
  },
  ar: {
    label: "Arabic",
    dictionaries: ["ar"],
    markers: [],
    script: /[؀-ۿ]/,
  },
};

/** Copy with no language signal is checked as this language. */
export const DEFAULT_SPELL_LANGUAGE: SpellLanguage = "en";

/** Marker words needed across the package before a language is loaded. */
export const MIN_LANGUAGE_MARKERS = 2;

/** At most this many suggestions are shown per word. */
export const MAX_SPELLING_SUGGESTIONS = 3;

/**
 * A word within this many edits of a suggestion is reported as a likely typo
 * (warning). Farther words are reported as possible names (info).
 */
export const MAX_TYPO_DISTANCE = 2;

/** Suggestion lookup is the slow part, so it runs only for the first N words. */
export const MAX_SUGGESTION_LOOKUPS = 60;

/**
 * When more than this share of distinct words is unknown (and at least
 * MIN_WORDS_FOR_LANGUAGE_GUARD distinct words were checked), the copy is most
 * likely in a language without a dictionary, so one note replaces the
 * per-word findings.
 */
export const UNKNOWN_WORD_RATIO_LIMIT = 0.3;
export const MIN_WORDS_FOR_LANGUAGE_GUARD = 20;

/** All-caps words up to this length (plus an optional plural s) are acronyms. */
export const MAX_ACRONYM_LENGTH = 5;
