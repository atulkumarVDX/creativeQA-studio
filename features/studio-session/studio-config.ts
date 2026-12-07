import { currentPreview } from "@/preview/current-preview";

/** The preview build every Studio shell embeds, and the token its bridge answers to. */
export const PREVIEW_VERSION = currentPreview.version;
export const PREVIEW_SOURCE = currentPreview.source;
export const BRIDGE_TOKEN = `turbo-qa-preview-${PREVIEW_VERSION}`;
// Vite embeds this public token at build time for both local and static builds.
export const MAPBOX_ACCESS_TOKEN = import.meta.env.VITE_MAPBOX_ACCESS_TOKEN || "";
