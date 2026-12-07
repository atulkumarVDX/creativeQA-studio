import { useEffect } from "react";
import type { ReviewKey } from "@/features/review-panel/use-review-bridge";

const KEYS: Record<string, ReviewKey> = { j: "j", k: "k", i: "i", d: "d", escape: "escape" };

/**
 * Review shortcuts work anywhere in Main Unit; keys typed inside the preview
 * frame arrive through the bridge instead (tqa:review-key).
 */
export function useReviewShortcuts(handleKey: (key: ReviewKey) => void) {
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.metaKey || event.ctrlKey || event.altKey || event.defaultPrevented) return;
      if (event.target instanceof HTMLElement && event.target.closest("input, select, textarea, [contenteditable='true'], [role='dialog'], [role='alertdialog'], [role='menu']")) return;
      const key = KEYS[event.key.toLowerCase()];
      if (!key) return;
      event.preventDefault();
      handleKey(key);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [handleKey]);
}
