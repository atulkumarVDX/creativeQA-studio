import type { Layer } from "@/lib/qa-engine/types";
import { normalizeLayerText } from "@/lib/qa-engine/text-analysis";
import { COMPONENT_LABEL, DYNAMIC_COMPONENTS, componentTypeOf } from "@/lib/qa-engine/component-names";
import { ancestry, describeLayer, type LayerIndex } from "@/features/component-inspector/describe-layer";

/** Where a component's data comes from when the ad runs. */
export type ComponentDataSource = "dotter" | "map" | "copy" | null;

/** Read-only facts about the Turbo component that holds a picked layer. */
export type ComponentDescription = {
  layerId: number;
  name: string;
  type: string;
  label: string;
  dynamic: boolean;
  dataSource: ComponentDataSource;
  artboard: string;
  /** The `tabN` the component sits in, or "" when it shows on every tab. */
  tab: string;
  /** Names from the artboard's child down to the component. */
  path: string[];
  box: { width: number; height: number } | null;
  /** Artboards that contain a component with the same name. */
  sizes: string[];
  /** Direct slideN, tabN or categoryN states. */
  stateCount: number;
  /** Named controls inside it, such as arrows, dots or progress. */
  controls: string[];
  /** The component layer and every layer inside it. */
  layerIds: number[];
};

export type ComponentSummary = { layerId: number; name: string; label: string; dynamic: boolean };

const ARTBOARD_NAME = /^(?:\d+x\d+|mobile-instream)$/i;
const TAB_NAME = /^tab\d+$/i;
const STATE_NAME = /^(?:slide|tab(?:Component)?|category)[-_ ]?\d+$/i;
const CONTROL_NAME = /^(?:arrows?|left|right|prev(?:ious)?|next|back|forward|dots|progressBar|circularBar|slideProgress|play|pause|mute|unmute|close|zoom(?:In|Out)?|home)$/i;
/** Layers that make a gallery a Dotter feed target (as the preview detects them). */
const DOTTER_TEMPLATE = /^(?:productTemplate|retailerTemplate|retailers)$/i;
/** Containers, not components a reviewer inspects on their own. */
const CONTAINER_TYPES = new Set(["tabComponent"]);

const nameOf = (layer: Layer) => normalizeLayerText(layer.name);

function artboardOf(index: LayerIndex, layer: Layer) {
  const found = ancestry(index, layer).find(item => item.artboard && ARTBOARD_NAME.test(nameOf(item)));
  return found ? nameOf(found) : "";
}

function tabOf(path: Layer[]) {
  const found = [...path].reverse().find(item => TAB_NAME.test(nameOf(item)));
  return found ? nameOf(found).toLowerCase() : "";
}

function childrenMap(index: LayerIndex) {
  const childrenOf = new Map<number, Layer[]>();
  for (const item of index.values()) {
    if (!Number.isFinite(item.parentLayerID)) continue;
    const siblings = childrenOf.get(item.parentLayerID as number) ?? [];
    siblings.push(item);
    childrenOf.set(item.parentLayerID as number, siblings);
  }
  return childrenOf;
}

function descendantsOf(root: Layer, childrenOf: Map<number, Layer[]>) {
  const found: Layer[] = [];
  const queue = [...(childrenOf.get(root.layerID as number) ?? [])];
  const seen = new Set<number>();
  while (queue.length) {
    const next = queue.shift() as Layer;
    if (seen.has(next.layerID as number)) continue;
    seen.add(next.layerID as number);
    found.push(next);
    queue.push(...(childrenOf.get(next.layerID as number) ?? []));
  }
  return found;
}

function dataSourceOf(type: string, descendants: Layer[]): ComponentDataSource {
  if (type === "dotterGallery") return "dotter";
  if (type === "rmGallery" && descendants.some(layer => DOTTER_TEMPLATE.test(nameOf(layer)))) return "dotter";
  if (type === "locationMap" || type === "plugShareMap") return "map";
  if (type === "dynamicCopy") return "copy";
  return null;
}

/** The nearest component around a layer (the layer itself included), or null. */
export function describeComponent(index: LayerIndex, layerId: number): ComponentDescription | null {
  const layer = index.get(layerId);
  if (!layer) return null;
  const path = ancestry(index, layer);
  const component = [...path].reverse().find(item => {
    const type = componentTypeOf(nameOf(item));
    return type && !CONTAINER_TYPES.has(type);
  });
  if (!component) return null;
  const name = nameOf(component);
  const type = componentTypeOf(name) as string;
  const childrenOf = childrenMap(index);
  const children = childrenOf.get(component.layerID as number) ?? [];
  const descendants = descendantsOf(component, childrenOf);
  const sizes = new Set<string>();
  for (const item of index.values()) {
    if (nameOf(item) !== name) continue;
    const artboard = artboardOf(index, item);
    if (artboard) sizes.add(artboard);
  }
  const own = path.slice(0, path.indexOf(component) + 1);
  const artboardAt = own.findIndex(item => item.artboard && ARTBOARD_NAME.test(nameOf(item)));
  const box = describeLayer(index, component.layerID as number)?.box;
  const dataSource = dataSourceOf(type, descendants);
  return {
    layerId: component.layerID as number,
    name,
    type,
    label: COMPONENT_LABEL[type] ?? type,
    dynamic: DYNAMIC_COMPONENTS.has(type) || dataSource !== null,
    dataSource,
    artboard: artboardOf(index, component),
    tab: tabOf(own),
    path: own.slice(artboardAt + 1).map(nameOf).filter(Boolean),
    box: box ? { width: Math.round(box.width), height: Math.round(box.height) } : null,
    sizes: [...sizes].sort(),
    stateCount: children.filter(child => STATE_NAME.test(nameOf(child))).length,
    controls: [...new Set(descendants.map(nameOf).filter(item => CONTROL_NAME.test(item)))].sort((a, b) => a.localeCompare(b)),
    layerIds: [component.layerID as number, ...descendants.map(item => item.layerID as number)],
  };
}

/**
 * Components visible in one state of one size: on `artboard`, inside `tab`
 * (or outside any tab). Dynamic ones first, so the panel can pick them automatically.
 */
export function componentsInView(index: LayerIndex, artboard: string, tab: string): ComponentSummary[] {
  const found: (ComponentSummary & { order: number })[] = [];
  let order = 0;
  for (const layer of index.values()) {
    const type = componentTypeOf(nameOf(layer));
    if (!type || CONTAINER_TYPES.has(type)) continue;
    const path = ancestry(index, layer);
    if (artboardOf(index, layer).toLowerCase() !== artboard.toLowerCase()) continue;
    const layerTab = tabOf(path);
    if (layerTab && layerTab !== tab.toLowerCase()) continue;
    const description = describeComponent(index, layer.layerID as number);
    if (!description || description.layerId !== layer.layerID) continue;
    found.push({ layerId: description.layerId, name: description.name, label: description.label, dynamic: description.dynamic, order: order += 1 });
  }
  return found
    .sort((a, b) => Number(b.dynamic) - Number(a.dynamic) || a.order - b.order)
    .map(({ layerId, name, label, dynamic }) => ({ layerId, name, label, dynamic }));
}
