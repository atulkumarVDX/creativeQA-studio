import { useCallback, useState } from "react";
import { parseReviewMarks, saveReviewMarks, type ReviewMark, type ReviewMarks } from "@/features/findings/review-marks";

function readStorage(key: string | null) {
  if (!key) return {};
  try { return parseReviewMarks(window.localStorage.getItem(key)); } catch { return {}; }
}

function writeStorage(key: string | null, marks: ReviewMarks) {
  if (!key) return;
  try { saveReviewMarks(window.localStorage, key, marks); } catch { /* storage blocked: keep in memory */ }
}

/** Intentional / To designer marks, remembered per package in this browser. */
export function useReviewMarks(storageKey: string | null) {
  const [state, setState] = useState<{ key: string | null; marks: ReviewMarks }>(() => ({ key: storageKey, marks: readStorage(storageKey) }));
  // A different package brings its own saved marks.
  const marks = state.key === storageKey ? state.marks : readStorage(storageKey);

  const setMark = useCallback((issueId: string, mark: ReviewMark | null) => {
    setState(current => {
      const base = current.key === storageKey ? current.marks : readStorage(storageKey);
      const next = { ...base };
      // Set exactly what was asked (null clears), so a repeated call is harmless.
      if (mark) next[issueId] = mark; else delete next[issueId];
      writeStorage(storageKey, next);
      return { key: storageKey, marks: next };
    });
  }, [storageKey]);

  /** Remove every mark of the open package (Reset marks). */
  const clearMarks = useCallback(() => {
    writeStorage(storageKey, {});
    setState({ key: storageKey, marks: {} });
  }, [storageKey]);

  return { marks, setMark, clearMarks };
}
