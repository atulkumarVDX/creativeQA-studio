import { useEffect, useState } from "react";

/** Rough rendered width of one size chip: label text, control and padding. */
const chipWidth = (label: string) => label.length * 7.4 + 52;
const MORE_WIDTH = 110;

/**
 * Splits sizes into chips that fit the row and the rest for "+N more".
 * Pinned sizes (the one shown in Single view) always stay in the row.
 */
export function fitChips<T extends { name: string }>(sizes: T[], width: number, pinned: (size: T) => boolean, reserved = 0) {
  if (!width) return { inline: sizes, overflow: [] as T[] };
  const total = sizes.reduce((sum, size) => sum + chipWidth(size.name), reserved);
  if (total <= width) return { inline: sizes, overflow: [] as T[] };
  let budget = width - reserved - MORE_WIDTH - sizes.filter(pinned).reduce((sum, size) => sum + chipWidth(size.name), 0);
  const inline = sizes.filter(size => {
    if (pinned(size)) return true;
    budget -= chipWidth(size.name);
    return budget >= 0;
  });
  return { inline, overflow: sizes.filter(size => !inline.includes(size)) };
}

/** The current width of an element, kept up to date as it resizes. */
export function useElementWidth<E extends HTMLElement>() {
  // A callback ref, so an element that mounts after the first render is still observed.
  const [element, setElement] = useState<E | null>(null);
  const [width, setWidth] = useState(0);
  useEffect(() => {
    if (!element) return;
    const observer = new ResizeObserver(([entry]) => setWidth(entry.contentRect.width));
    observer.observe(element);
    return () => observer.disconnect();
  }, [element]);
  return [setElement, width] as const;
}
