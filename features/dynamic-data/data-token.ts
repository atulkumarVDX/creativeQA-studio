import type { LayerIndex } from "@/features/component-inspector/describe-layer";
import { normalizeLayerText } from "@/lib/qa-engine/text-analysis";
import { rawStoresOf, storesFromFeed, type MapPreviewConfig, type MapPreviewStore } from "@/lib/map-preview";

/** Largest data token the browser reads; feeds are text and stay well below this. */
export const MAX_TOKEN_BYTES = 5 * 1024 * 1024;

export type TokenResult<T> = { ok: true; value: T } | { ok: false; error: string };

/** A store list read from an uploaded token for the map components of one name. */
export type MapToken = { stores: MapPreviewStore[]; skipped: number };

/** Reads a token file's text as JSON, with a reviewer-facing reason when it cannot. */
export function parseTokenJson(text: string, byteLength: number): TokenResult<unknown> {
  if (byteLength > MAX_TOKEN_BYTES) return { ok: false, error: "This file is larger than 5 MB. Data tokens are small JSON files." };
  if (!text.trim()) return { ok: false, error: "This file is empty." };
  try {
    const value: unknown = JSON.parse(text);
    if (!value || typeof value !== "object") return { ok: false, error: "This file is JSON but not a data token (it holds no object)." };
    return { ok: true, value };
  } catch {
    return { ok: false, error: "This file is not valid JSON." };
  }
}

/**
 * A store feed token, the same shape as the package `data.json`:
 * `{ listing: { stores: [{ lat, long, … }] } }`. Stores without coordinates
 * are skipped and counted; a token with none to show is refused.
 */
export function parseMapToken(value: unknown): TokenResult<MapToken> {
  const rawStores = rawStoresOf(value);
  if (!rawStores) return { ok: false, error: "No store list found. A map data token needs listing.stores." };
  if (!rawStores.length) return { ok: false, error: "The store list (listing.stores) is empty." };
  const stores = storesFromFeed(value);
  if (!stores.length) return { ok: false, error: "No store in listing.stores has a numeric lat and long." };
  return { ok: true, value: { stores, skipped: rawStores.length - stores.length } };
}

/** Every layer with this exact (normalized) name: one component across all sizes. */
export function layerIdsNamed(index: LayerIndex, name: string): Set<number> {
  const ids = new Set<number>();
  for (const layer of index.values()) if (normalizeLayerText(layer.name) === name) ids.add(layer.layerID as number);
  return ids;
}

/**
 * The package map config with the stores of the given map layers replaced.
 * Layers not listed keep their package stores; the input is not changed.
 */
export function withMapStores(config: MapPreviewConfig, overrides: ReadonlyMap<number, MapPreviewStore[]>): MapPreviewConfig {
  const components = config.components.map(component => {
    const stores = overrides.get(component.rootLayerId);
    return stores ? { ...component, stores } : component;
  });
  return { ...config, components, stores: components.flatMap(component => component.stores) };
}
