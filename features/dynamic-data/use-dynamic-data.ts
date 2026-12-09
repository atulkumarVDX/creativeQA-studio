import { useCallback, useEffect, useRef, useState } from "react";
import type { ComponentDescription } from "@/features/component-inspector/describe-component";
import type { LayerIndex } from "@/features/component-inspector/describe-layer";
import { layerIdsNamed, parseMapToken, parseTokenJson, withMapStores } from "@/features/dynamic-data/data-token";
import type { MapPreviewConfig, MapPreviewStore } from "@/lib/map-preview";

/** An uploaded token in use for one component (all sizes with its name). */
export type ComponentUpload = { fileName: string; detail: string; rendered: boolean };

/** What the Component tab shows for a dynamic component that the host feeds (not Dotter). */
export type ComponentDataStatus = { packageData: string; upload: ComponentUpload | null; error: string; busy: boolean };

type Options = {
  /** The open package; a new one drops every upload. */
  sourcePackage: File | null;
  layerIndex: LayerIndex;
  getMapConfig: () => MapPreviewConfig | null;
  setMapConfig: (config: MapPreviewConfig | null) => void;
};

const plural = (count: number, word: string) => `${count} ${word}${count === 1 ? "" : "s"}`;

/**
 * Data tokens uploaded for dynamic components that the host feeds to the
 * preview: location maps get a new store list on every size. Types the preview
 * cannot draw from data yet are checked as JSON and say so. Dotter uploads go
 * through the preview's own feed input instead. Nothing leaves the browser.
 */
export function useDynamicData({ sourcePackage, layerIndex, getMapConfig, setMapConfig }: Options) {
  const [uploads, setUploads] = useState<Record<string, ComponentUpload>>({});
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState<string | null>(null);
  /** The package's own map config, kept while uploads replace what the preview shows. */
  const packageMapRef = useRef<MapPreviewConfig | null>(null);
  const mapStoresRef = useRef(new Map<string, MapPreviewStore[]>());

  useEffect(() => {
    packageMapRef.current = null;
    mapStoresRef.current = new Map();
    setUploads({});
    setErrors({});
  }, [sourcePackage]);

  const packageMap = useCallback(() => {
    packageMapRef.current ??= getMapConfig();
    return packageMapRef.current;
  }, [getMapConfig]);

  const applyMaps = useCallback(() => {
    const base = packageMap();
    if (!base) return;
    const overrides = new Map<number, MapPreviewStore[]>();
    for (const [name, stores] of mapStoresRef.current) for (const id of layerIdsNamed(layerIndex, name)) overrides.set(id, stores);
    setMapConfig(overrides.size ? withMapStores(base, overrides) : base);
  }, [layerIndex, packageMap, setMapConfig]);

  const mapComponentsOf = useCallback((name: string) => {
    const ids = layerIdsNamed(layerIndex, name);
    return packageMap()?.components.filter(component => ids.has(component.rootLayerId)) ?? [];
  }, [layerIndex, packageMap]);

  const status = useCallback((component: ComponentDescription): ComponentDataStatus => {
    let packageData = "No package data for this component";
    if (component.dataSource === "map") {
      const maps = mapComponentsOf(component.name);
      const stores = maps[0]?.stores.length ?? 0;
      packageData = !maps.length ? "Not drawn in the preview (no default layer)"
        : stores ? `Package data (data.json) · ${plural(stores, "store")}` : "No package data · the map shows its no-data artwork";
    }
    return { packageData, upload: uploads[component.name] ?? null, error: errors[component.name] ?? "", busy: busy === component.name };
  }, [busy, errors, mapComponentsOf, uploads]);

  const upload = useCallback(async (component: ComponentDescription, file: File) => {
    const { name } = component;
    const fail = (error: string) => setErrors(current => ({ ...current, [name]: error }));
    setBusy(name);
    try {
      const json = parseTokenJson(file.size > 0 ? await file.text() : "", file.size);
      if (!json.ok) return fail(json.error);
      let next: ComponentUpload;
      if (component.dataSource === "map") {
        if (component.type !== "locationMap") {
          next = { fileName: file.name, detail: `Checked · the preview cannot draw a ${component.label} from data yet, so it still shows the PSD artwork`, rendered: false };
        } else {
          if (!mapComponentsOf(name).length) return fail("This map has no default layer, so the preview has no map to fill.");
          const token = parseMapToken(json.value);
          if (!token.ok) return fail(token.error);
          mapStoresRef.current.set(name, token.value.stores);
          applyMaps();
          const skipped = token.value.skipped ? ` · ${plural(token.value.skipped, "store")} without coordinates skipped` : "";
          next = { fileName: file.name, detail: `${plural(token.value.stores.length, "store")}${skipped}`, rendered: true };
        }
      } else {
        next = { fileName: file.name, detail: `Checked · the preview cannot draw ${component.label} from data yet, so it still shows the PSD copy`, rendered: false };
      }
      setUploads(current => ({ ...current, [name]: next }));
      setErrors(current => { const { [name]: _cleared, ...rest } = current; return rest; });
    } catch {
      fail("This file could not be read.");
    } finally {
      setBusy(null);
    }
  }, [applyMaps, mapComponentsOf]);

  const reset = useCallback((component: ComponentDescription) => {
    const { name } = component;
    if (mapStoresRef.current.delete(name)) applyMaps();
    setUploads(current => { const { [name]: _removed, ...rest } = current; return rest; });
    setErrors(current => { const { [name]: _cleared, ...rest } = current; return rest; });
  }, [applyMaps]);

  return { status, upload, reset };
}

export type DynamicDataUploads = ReturnType<typeof useDynamicData>;
