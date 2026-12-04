import type { GrammarIssue } from "@/lib/qa-engine/types";
import { DISABLED_HARPER_RULES } from "@/config/grammar-check";

type HarperLinter = {
  lint(text: string, options?: { language?: "plaintext" }): Promise<HarperLint[]>;
};
type HarperLint = {
  lint_kind(): string;
  message(): string;
  span(): { start: number; end: number };
  suggestions(): { get_replacement_text(): string }[];
};

let pending: Promise<HarperLinter> | null = null;

/**
 * Starts Harper, an English grammar checker compiled to WebAssembly, in a
 * Web Worker so linting never blocks the page. Loaded once per page, on
 * first use (about 20 MB uncompressed, 8 MB compressed).
 */
function loadLinter(): Promise<HarperLinter> {
  pending ??= Promise.all([import("harper.js"), import("harper.js/binary")])
    .then(async ([{ WorkerLinter, Dialect }, { binary }]) => {
      const linter = new WorkerLinter({ binary, dialect: Dialect.American });
      const config = await linter.getLintConfig();
      for (const rule of DISABLED_HARPER_RULES) if (rule in config) config[rule] = false;
      await linter.setLintConfig(config);
      return linter;
    })
    .catch(error => {
      pending = null;
      throw error;
    });
  return pending;
}

/** Harper counts characters (code points); copy positions are UTF-16 offsets. */
function toUtf16(text: string, codePointIndex: number) {
  return Array.from(text).slice(0, codePointIndex).join("").length;
}

/** Lints each distinct English text once and returns its issues by text. */
export async function lintEnglish(texts: Iterable<string>): Promise<Map<string, GrammarIssue[]>> {
  const linter = await loadLinter();
  const results = new Map<string, GrammarIssue[]>();
  for (const text of new Set(texts)) {
    const lints = await linter.lint(text, { language: "plaintext" });
    results.set(text, lints.map(lint => {
      const span = lint.span();
      return {
        start: toUtf16(text, span.start),
        end: toUtf16(text, span.end),
        kind: lint.lint_kind(),
        message: lint.message(),
        suggestions: lint.suggestions().map(suggestion => suggestion.get_replacement_text()),
      };
    }));
  }
  return results;
}
