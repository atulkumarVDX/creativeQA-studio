/** Pure helpers for comparing the same copy across creative sizes. */

/** Visible text with line breaks and repeated whitespace collapsed. */
export function visibleCopy(value: unknown) {
  return String(value ?? "").normalize("NFKC").replace(/[\r\n\u0003]+/g, " ").replace(/[\t  ]+/g, " ").trim();
}

/**
 * Comparison key: case, punctuation, legal marks and spacing are ignored so
 * the same message matches across sizes even when it is styled differently.
 */
export function copyKey(value: unknown) {
  return visibleCopy(value).toLowerCase().replace(/[®™©*†‡§]/g, "").replace(/[^\p{L}\p{N}%$]+/gu, " ").trim();
}

function editDistance(a: string, b: string) {
  if (!a.length || !b.length) return Math.max(a.length, b.length);
  let previous = Array.from({ length: b.length + 1 }, (_, index) => index);
  for (let i = 1; i <= a.length; i += 1) {
    const current = [i];
    for (let j = 1; j <= b.length; j += 1) {
      current[j] = Math.min(previous[j] + 1, current[j - 1] + 1, previous[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
    previous = current;
  }
  return previous[b.length];
}

/** 0–1 character similarity of two comparison keys. */
export function copySimilarity(a: string, b: string) {
  const longest = Math.max(a.length, b.length);
  return longest ? 1 - editDistance(a, b) / longest : 1;
}

/** Share of a key's words found in a bag of words (copy split across layers). */
export function wordCoverage(key: string, words: string[]) {
  const available = new Map<string, number>();
  words.forEach(word => available.set(word, (available.get(word) || 0) + 1));
  const needed = key.split(" ").filter(Boolean);
  let found = 0;
  for (const word of needed) {
    const count = available.get(word) || 0;
    if (count) { found += 1; available.set(word, count - 1); }
  }
  return needed.length ? found / needed.length : 1;
}

/** Numbers in reading order, e.g. doses, percentages and dates. */
export function copyNumbers(value: string) {
  return Array.from(value.matchAll(/\d+(?:[.,]\d+)*/g), match => match[0].replace(/,/g, ""));
}

export function numbersDiffer(a: string, b: string) {
  return copyNumbers(a).join("|") !== copyNumbers(b).join("|");
}
