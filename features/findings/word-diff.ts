export type DiffPart = { text: string; changed: boolean };

/** Word-level difference between two strings, for highlighting changed words. */
export function diffWords(expected: string, actual: string): { expected: DiffPart[]; actual: DiffPart[] } {
  const a = expected.split(/(\s+)/).filter(Boolean);
  const b = actual.split(/(\s+)/).filter(Boolean);
  if (a.length * b.length > 40000) return { expected: [{ text: expected, changed: false }], actual: [{ text: actual, changed: true }] };
  const lcs = Array.from({ length: a.length + 1 }, () => new Array<number>(b.length + 1).fill(0));
  for (let i = a.length - 1; i >= 0; i -= 1) for (let j = b.length - 1; j >= 0; j -= 1) {
    lcs[i][j] = a[i] === b[j] ? lcs[i + 1][j + 1] + 1 : Math.max(lcs[i + 1][j], lcs[i][j + 1]);
  }
  const left: DiffPart[] = [], right: DiffPart[] = [];
  const push = (parts: DiffPart[], text: string, changed: boolean) => {
    const last = parts.at(-1);
    if (last && last.changed === changed) last.text += text; else parts.push({ text, changed });
  };
  let i = 0, j = 0;
  while (i < a.length || j < b.length) {
    if (i < a.length && j < b.length && a[i] === b[j]) { push(left, a[i], false); push(right, b[j], false); i += 1; j += 1; }
    else if (j < b.length && (i >= a.length || lcs[i][j + 1] >= lcs[i + 1][j])) { push(right, b[j], !/^\s+$/.test(b[j])); j += 1; }
    else { push(left, a[i], !/^\s+$/.test(a[i])); i += 1; }
  }
  return { expected: left, actual: right };
}
