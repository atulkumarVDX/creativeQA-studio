import type { LayerContext } from "@/lib/qa-engine/types";
import { normalizeLayerText } from "@/lib/qa-engine/text-analysis";

/* Shared wording and location helpers for copy findings (spelling, punctuation, grammar). */

export function excerpt(text: string, index: number, length: number) {
  const start = Math.max(0, index - 42);
  const end = Math.min(text.length, index + length + 42);
  return {
    prefix: (start > 0 ? "…" : "") + text.slice(start, index),
    value: text.slice(index, index + length),
    suffix: text.slice(index + length, end) + (end < text.length ? "…" : ""),
  };
}

export function locationOf(context: LayerContext) {
  return {
    artboard: context.artboard || undefined,
    tab: context.tab || undefined,
    slide: context.slide || undefined,
    layerName: normalizeLayerText(context.layer.name) || "Untitled text layer",
    layerId: context.layer.layerID,
  };
}

export function quoteList(values: string[]) {
  return values.map(value => `“${value}”`).join(", ");
}

export function shortCopy(text: string) {
  return `“${text.slice(0, 100)}${text.length > 100 ? "…" : ""}”`;
}

export function placesOf(occurrences: { context: LayerContext }[]) {
  const layers = new Map(occurrences.map(item => [item.context.layer.layerID ?? item.context.layer, item.context]));
  const sizes = [...new Set([...layers.values()].map(context => context.artboard).filter(Boolean))];
  return `${layers.size} text layer${layers.size === 1 ? "" : "s"}${sizes.length ? ` across ${sizes.join(", ")}` : ""}`;
}
