import type { Speller } from "@/lib/qa-engine/types";

let pending: Promise<Speller> | null = null;

/**
 * Loads the bundled US English Hunspell dictionary once per page. The files
 * are split into their own chunk and parsed locally; no copy leaves the
 * browser. A failed load is not cached, so the next package can retry.
 */
export function loadSpeller(): Promise<Speller> {
  pending ??= Promise.all([
    import("nspell"),
    import("@/vendor/dictionary-en-4.0.0/en.aff?raw"),
    import("@/vendor/dictionary-en-4.0.0/en.dic?raw"),
  ]).then(([nspell, aff, dic]) => nspell.default(aff.default, dic.default))
    .catch(error => {
      pending = null;
      throw error;
    });
  return pending;
}
