import { normalizeLayerText } from "@/lib/qa-engine/text-analysis";
import type { LayerContext } from "@/lib/qa-engine/types";

/**
 * Production psd.service blocks a package whose main unit has an ISI but no
 * disclaimer.html (D170). Studio's code also adds disclaimer assets to an ISI
 * first view, matched by uploaded URL; that never matched in the captured
 * responses, so QA Studio does not count them.
 */
export const DISCLAIMER_MISSING_MESSAGE = "Pharma package has main unit ISI, but no disclaimer.html found!";

/** Artboards with a main-unit ISI layer (Studio's "has main unit ISI"). */
export function artboardsWithIsi(contexts: LayerContext[]) {
  return new Set(contexts.filter(context => context.artboard && !context.excluded
    && normalizeLayerText(context.layer.name).toLowerCase() === "isi").map(context => context.artboard));
}
