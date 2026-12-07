import type { Layer } from "@/lib/qa-engine/types";
import { normalizeLayerText } from "@/lib/qa-engine/text-analysis";
import { dominantStyle, styleColor } from "@/lib/qa-engine/consistency-units";

/** Read-only facts about one exported layer, for the Component pane. */
export type LayerDescription = {
  layerId: number;
  name: string;
  kind: string;
  role: string | null;
  artboard: string;
  path: string[];
  visible: boolean;
  opacityPercent: number;
  box: { x: number; y: number; width: number; height: number } | null;
  text: { copy: string; font: string; sizePx: number | null; color: string; caps: string } | null;
  source: string | null;
};

export type LayerIndex = Map<number, Layer>;

// Photoshop layerKind values used in export.json.
const KIND_LABEL: Record<number, string> = {
  1: "Pixel layer", 2: "Adjustment layer", 3: "Text", 4: "Shape", 5: "Smart object", 6: "Video layer",
  7: "Group", 9: "Gradient fill", 10: "Pattern fill", 11: "Solid colour fill", 12: "Background",
};
const ARTBOARD_NAME = /^(?:\d+x\d+|mobile-instream)$/i;
// Turbo component roles named in the PSD export guide, nearest ancestor first.
const ROLES: [RegExp, string][] = [
  [/^button(?:[1-9]\d*)?$/i, "CTA button"],
  [/^button-clientLogo$/i, "Client logo button"],
  [/^(?:locationMap|plugShareMap)/i, "Map"],
  [/^slide[-_ ]?\d+$/i, "Gallery slide"],
  [/^category[-_ ]?\d+$/i, "Gallery category"],
  [/^home$/i, "Gallery home"],
  [/^tab(?:Component)?[-_ ]?\d+$/i, "Tab"],
];

export function buildLayerIndex(rawLayers: unknown): LayerIndex {
  const index: LayerIndex = new Map();
  if (!Array.isArray(rawLayers)) return index;
  for (const layer of rawLayers as Layer[]) if (Number.isFinite(layer?.layerID)) index.set(layer.layerID as number, layer);
  return index;
}

/** The layer and its ancestors, outermost first. */
export function ancestry(index: LayerIndex, layer: Layer) {
  const path: Layer[] = [];
  const seen = new Set<number>();
  let current: Layer | undefined = layer;
  while (current && !seen.has(current.layerID as number)) {
    seen.add(current.layerID as number);
    path.unshift(current);
    current = Number.isFinite(current.parentLayerID) ? index.get(current.parentLayerID as number) : undefined;
  }
  return path;
}

type Rect = { top?: { _value?: number }; left?: { _value?: number }; width?: { _value?: number }; height?: { _value?: number } };
function rect(layer: Layer | undefined) {
  const bounds = layer?.boundsNoEffects as Rect | undefined ?? layer?.bounds as Rect | undefined;
  const values = [bounds?.left?._value, bounds?.top?._value, bounds?.width?._value, bounds?.height?._value];
  return values.every(value => Number.isFinite(value)) ? values as number[] : null;
}

function fontSizePx(style: Record<string, unknown>) {
  const size = (style.impliedFontSize ?? style.size) as { _value?: number } | undefined;
  return Number.isFinite(size?._value) ? Math.round((size!._value as number) * 10) / 10 : null;
}

export function describeLayer(index: LayerIndex, layerId: number): LayerDescription | null {
  const layer = index.get(layerId);
  if (!layer) return null;
  const path = ancestry(index, layer);
  const names = path.map(item => normalizeLayerText(item.name));
  const artboardLayer = path.find(item => item.artboard && ARTBOARD_NAME.test(normalizeLayerText(item.name)));
  const role = [...names].reverse().map(name => ROLES.find(([pattern]) => pattern.test(name))?.[1]).find(Boolean) ?? null;
  const own = rect(layer);
  const origin = rect(artboardLayer);
  const style = layer.textKey ? dominantStyle(layer) : null;
  const caps = (style?.fontCaps as { _value?: string } | undefined)?._value;
  const reference = layer.smartObject?.fileReference || layer.smartObject?.link?._path;
  return {
    layerId,
    name: normalizeLayerText(layer.name) || "Untitled layer",
    kind: layer.layerSection?._value === "layerSectionStart" ? "Group" : KIND_LABEL[layer.layerKind ?? -1] || "Layer",
    role,
    artboard: normalizeLayerText(artboardLayer?.name),
    path: names.filter(Boolean),
    visible: layer.visible !== false,
    opacityPercent: Math.round((Number.isFinite(layer.opacity) ? layer.opacity as number : 255) / 255 * 100),
    box: own ? { x: own[0] - (origin?.[0] ?? 0), y: own[1] - (origin?.[1] ?? 0), width: own[2], height: own[3] } : null,
    text: style ? {
      copy: normalizeLayerText(layer.textKey?.textKey),
      font: String(style.fontPostScriptName || style.fontName || ""),
      sizePx: fontSizePx(style),
      color: styleColor(style),
      caps: caps && caps !== "normal" ? caps : "",
    } : null,
    source: reference ? String(reference) : null,
  };
}
