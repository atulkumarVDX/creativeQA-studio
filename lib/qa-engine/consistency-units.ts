import { copyKey, visibleCopy } from "@/lib/qa-engine/copy-compare";
import type { Layer, LayerContext } from "@/lib/qa-engine/types";

const CTA_GROUP_NAME = /^button(?:[1-9]\d*)?$/i;
const SLIDE_NUMBER = /^slide[-_ ]?(\d+)$/i;

/** One text layer on one size, reduced to what is compared across sizes. */
export type CopyUnit = {
  size: string;
  tab: string;
  slide: string;
  slideNumber: number;
  layerId?: number;
  layerName: string;
  text: string;
  key: string;
  isCta: boolean;
  font: string;
  color: string;
  caps: string;
  raisedMarks: boolean | null;
};

type StyleRange = NonNullable<NonNullable<Layer["textKey"]>["textStyleRange"]>[number];

/** The text style covering the most characters of a text layer. */
export function dominantStyle(layer: Layer) {
  const ranges = layer.textKey?.textStyleRange || [];
  let best: StyleRange | undefined;
  let bestLength = -1;
  for (const range of ranges) {
    const length = Number(range.to ?? 0) - Number(range.from ?? 0);
    if (length > bestLength) { best = range; bestLength = length; }
  }
  return (best?.textStyle || {}) as Record<string, unknown>;
}

function channel(value: unknown) {
  const number = Number(value);
  if (!Number.isFinite(number)) return null;
  return Math.round(Math.max(0, Math.min(255, number <= 1 && !Number.isInteger(number) ? number * 255 : number)));
}

/** A text style's colour as #RRGGBB, or "" when it has none. */
export function styleColor(style: Record<string, unknown>) {
  const color = style.color as Record<string, unknown> | undefined;
  if (!color) return "";
  const channels = [color.red ?? color.redFloat, color.grain ?? color.green ?? color.greenFloat, color.blue ?? color.blueFloat].map(channel);
  if (channels.some(value => value == null)) return "";
  return `#${channels.map(value => (value as number).toString(16).padStart(2, "0")).join("")}`.toUpperCase();
}

function raisedMarks(layer: Layer, rawText: string) {
  const marks = Array.from(rawText.matchAll(/[®™]/g), match => match.index ?? 0);
  if (!marks.length) return null;
  const ranges = layer.textKey?.textStyleRange || [];
  return marks.every(index => ranges.some(range => {
    if (!(Number(range.from) <= index && Number(range.to) > index)) return false;
    const style = range.textStyle || {};
    return style.baseline?._value === "superScript" || Number(style.baselineShift?._value || 0) > 0;
  }));
}

/** Text layers that are compared across sizes: on a size artboard, not excluded. */
export function collectCopyUnits(contexts: LayerContext[]): CopyUnit[] {
  const units: CopyUnit[] = [];
  for (const context of contexts) {
    const rawText = String(context.layer.textKey?.textKey ?? "");
    if (!rawText.trim() || !context.artboard || context.excluded) continue;
    const key = copyKey(rawText);
    if (key.length < 3) continue;
    const style = dominantStyle(context.layer);
    const caps = (style.fontCaps as { _value?: string } | undefined)?._value || "normal";
    units.push({
      size: context.artboard,
      tab: context.tab,
      slide: context.slide,
      slideNumber: Number(context.slide.match(SLIDE_NUMBER)?.[1] || 0),
      layerId: context.layer.layerID,
      layerName: visibleCopy(context.layer.name) || "Untitled text layer",
      text: visibleCopy(rawText),
      key,
      isCta: context.path.some(name => CTA_GROUP_NAME.test(name)),
      font: String(style.fontPostScriptName || style.fontName || ""),
      color: styleColor(style),
      caps,
      raisedMarks: raisedMarks(context.layer, rawText),
    });
  }
  return units;
}

/** Two colours differ visibly (ignores export rounding of a few units). */
export function colorsDiffer(a: string, b: string) {
  if (!a || !b) return false;
  const parse = (hex: string) => [1, 3, 5].map(index => parseInt(hex.slice(index, index + 2), 16));
  const [left, right] = [parse(a), parse(b)];
  return left.some((value, index) => Math.abs(value - right[index]) > 8);
}
