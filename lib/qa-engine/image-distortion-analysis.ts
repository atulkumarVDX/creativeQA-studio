import type { Finding } from "@/lib/qa-engine";
import { makeFinding } from "@/lib/qa-engine/findings";
import { normalizeLayerText } from "@/lib/qa-engine/text-analysis";
import type { LayerContext } from "@/lib/qa-engine/types";

// Template controls and rules are scaled to fit each size by design.
const TEMPLATE_CONTROL = /^(?:playIcon|pauseIcon|muteIcon|unmuteIcon|navigation|bottom-border|tabButtons|position slide|indicator)/i;
const MIN_STRETCH = 0.08;
const MIN_RENDERED_SIDE = 4;

type PlacedSmartObject = { transform?: number[]; size?: { width?: number; height?: number } };

/** Placed images whose width and height were scaled by different amounts. */
export function analyzeImageDistortion(contexts: LayerContext[]): Finding[] {
  const findings: Finding[] = [];
  const seen = new Set<string>();
  for (const context of contexts) {
    const layer = context.layer;
    const placed = layer.smartObjectMore as PlacedSmartObject | undefined;
    if (layer.layerKind !== 5 || !context.artboard || context.excluded || !placed?.transform || placed.transform.length < 8) continue;
    const sourceWidth = Number(placed.size?.width), sourceHeight = Number(placed.size?.height);
    if (!(sourceWidth > 0 && sourceHeight > 0)) continue;
    const name = normalizeLayerText(layer.name);
    if (TEMPLATE_CONTROL.test(name)) continue;
    const t = placed.transform.map(Number);
    const width = Math.hypot(t[2] - t[0], t[3] - t[1]);
    const height = Math.hypot(t[6] - t[0], t[7] - t[1]);
    if (Math.min(width, height) <= MIN_RENDERED_SIDE) continue;
    const stretch = Math.abs((width / sourceWidth) / (height / sourceHeight) - 1);
    // Whole-pixel rounding alone can distort a tiny icon by up to 1/side.
    if (!Number.isFinite(stretch) || stretch < MIN_STRETCH + 1 / width + 1 / height) continue;
    const issueKey = `image-stretched|${context.tab}|${name.toLowerCase().replace(/\s+copy(?:\s*\d+)?$/, "")}`;
    if (seen.has(`${issueKey}|${context.artboard}`)) continue;
    seen.add(`${issueKey}|${context.artboard}`);
    const percent = Math.round(stretch * 100);
    const wider = width / sourceWidth > height / sourceHeight;
    findings.push(makeFinding({
      ruleId: "assets.image-stretched", severity: "warning", confidence: "medium",
      title: "This image may be stretched out of proportion.",
      message: `“${name}” is ${percent}% ${wider ? "wider" : "taller"} than its original proportions at this size.`,
      evidence: `${Math.round(sourceWidth)}×${Math.round(sourceHeight)} source placed at ${Math.round(width)}×${Math.round(height)} px.`,
      artboard: context.artboard, tab: context.tab || undefined, slide: context.slide || undefined,
      layerName: name, layerId: layer.layerID, issueKey,
    }));
  }
  return findings;
}
