import type { DictionaryId } from "@/config/spell-check";
import type { Speller, SpellerSet } from "@/lib/qa-engine/types";

type RawModule = { default: string };

// Explicit imports so the bundler emits one lazy chunk per dictionary and
// downloads only the languages a package uses.
const DICTIONARY_FILES: Record<DictionaryId, () => Promise<[RawModule, RawModule]>> = {
  "en-US": () => Promise.all([import("@/vendor/dictionaries/en-US/index.aff?raw"), import("@/vendor/dictionaries/en-US/index.dic?raw")]),
  "en-GB": () => Promise.all([import("@/vendor/dictionaries/en-GB/index.aff?raw"), import("@/vendor/dictionaries/en-GB/index.dic?raw")]),
  fr: () => Promise.all([import("@/vendor/dictionaries/fr/index.aff?raw"), import("@/vendor/dictionaries/fr/index.dic?raw")]),
  es: () => Promise.all([import("@/vendor/dictionaries/es/index.aff?raw"), import("@/vendor/dictionaries/es/index.dic?raw")]),
  "es-MX": () => Promise.all([import("@/vendor/dictionaries/es-MX/index.aff?raw"), import("@/vendor/dictionaries/es-MX/index.dic?raw")]),
  ca: () => Promise.all([import("@/vendor/dictionaries/ca/index.aff?raw"), import("@/vendor/dictionaries/ca/index.dic?raw")]),
  de: () => Promise.all([import("@/vendor/dictionaries/de/index.aff?raw"), import("@/vendor/dictionaries/de/index.dic?raw")]),
  nl: () => Promise.all([import("@/vendor/dictionaries/nl/index.aff?raw"), import("@/vendor/dictionaries/nl/index.dic?raw")]),
  ar: () => Promise.all([import("@/vendor/dictionaries/ar/index.aff?raw"), import("@/vendor/dictionaries/ar/index.dic?raw")]),
};

const loaded = new Map<DictionaryId, Promise<Speller>>();

function loadDictionary(id: DictionaryId): Promise<Speller> {
  let pending = loaded.get(id);
  if (!pending) {
    pending = Promise.all([import("hunspell-wasm"), DICTIONARY_FILES[id]()])
      .then(async ([{ createHunspellFromStrings }, [aff, dic]]) => {
        const hunspell = await createHunspellFromStrings(aff.default, dic.default);
        return {
          correct: (word: string) => hunspell.testSpelling(word),
          suggest: (word: string) => hunspell.getSpellingSuggestions(word),
        };
      })
      .catch(error => {
        // Not cached, so the next package can retry.
        loaded.delete(id);
        throw error;
      });
    loaded.set(id, pending);
  }
  return pending;
}

/**
 * Loads Hunspell dictionaries once per page and keeps them for later
 * packages. Everything runs in the browser; no copy is sent anywhere. A
 * dictionary that fails to load is left out, so the others still work.
 */
export async function loadSpellers(ids: DictionaryId[]): Promise<{ spellers: SpellerSet; failed: DictionaryId[] }> {
  const results = await Promise.allSettled(ids.map(loadDictionary));
  const spellers: SpellerSet = {};
  const failed: DictionaryId[] = [];
  results.forEach((result, index) => {
    if (result.status === "fulfilled") spellers[ids[index]] = result.value;
    else failed.push(ids[index]);
  });
  return { spellers, failed };
}
