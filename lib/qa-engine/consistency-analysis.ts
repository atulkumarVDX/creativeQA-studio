import type { ConsistencyCell, ConsistencyTab, Finding, Severity } from "@/lib/qa-engine";
import { makeFinding } from "@/lib/qa-engine/findings";
import { copySimilarity, numbersDiffer, wordCoverage } from "@/lib/qa-engine/copy-compare";
import { colorsDiffer, collectCopyUnits, type CopyUnit } from "@/lib/qa-engine/consistency-units";
import type { LayerContext } from "@/lib/qa-engine/types";

// A size shares less than this share of its copy with any other size → it is
// its own design in that tab and is not compared line by line.
const SEPARATE_DESIGN_SHARE = 0.35;
const VARIANT_SIMILARITY = 0.8;
const SPLIT_COPY_COVERAGE = 0.9;

type Cluster = { key: string; units: CopyUnit[]; sizes: Set<string> };
type StyleProperty = { id: "font" | "color" | "caps" | "trademark"; label: string; read: (unit: CopyUnit) => string; differs: (a: string, b: string) => boolean };

const STYLE_PROPERTIES: StyleProperty[] = [
  { id: "font", label: "Font", read: unit => unit.font, differs: (a, b) => a !== b },
  { id: "color", label: "Text colour", read: unit => unit.color, differs: colorsDiffer },
  { id: "caps", label: "Letter case style", read: unit => unit.caps, differs: (a, b) => a !== b },
  { id: "trademark", label: "Trademark position", read: unit => unit.raisedMarks == null ? "" : unit.raisedMarks ? "raised" : "not raised", differs: (a, b) => a !== b },
];

const short = (text: string, length = 90) => text.length > length ? `${text.slice(0, length - 1)}…` : text;
const tabLabel = (tab: string) => tab ? tab.replace(/^tab(?:component)?[-_ ]?(\d+)$/i, "Tab $1") : "the shared area";
const firstPerSize = (units: CopyUnit[]) => [...new Map(units.map(unit => [unit.size, unit])).values()];

function majority<T>(values: { size: string; value: T }[], same: (a: T, b: T) => boolean) {
  const groups: { value: T; sizes: string[] }[] = [];
  for (const item of values) {
    const group = groups.find(candidate => same(candidate.value, item.value));
    if (group) group.sizes.push(item.size); else groups.push({ value: item.value, sizes: [item.size] });
  }
  return groups.sort((a, b) => b.sizes.length - a.sizes.length);
}

export function analyzeConsistencyFindings(contexts: LayerContext[], artboards: string[]) {
  const findings: Finding[] = [];
  const matrix: ConsistencyTab[] = [];
  const units = collectCopyUnits(contexts);
  const tabs = [...new Set(units.map(unit => unit.tab))].sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));

  for (const tab of tabs) {
    const tabUnits = units.filter(unit => unit.tab === tab);
    // A size that has the tab but no copy in it still counts, so its copy is reported missing.
    const tabSizes = artboards.filter(size => contexts.some(context => context.artboard === size && context.tab === tab && !context.excluded));
    if (tabSizes.length < 2) continue;
    const sizesByKey = new Map<string, Set<string>>();
    tabUnits.forEach(unit => (sizesByKey.get(unit.key) || sizesByKey.set(unit.key, new Set()).get(unit.key)!).add(unit.size));

    const separate = tabSizes.filter(size => {
      const keys = [...new Set(tabUnits.filter(unit => unit.size === size).map(unit => unit.key))];
      const shared = keys.filter(key => (sizesByKey.get(key)?.size || 0) >= 2).length;
      return tabSizes.length >= 3 && keys.length >= 3 && shared / keys.length < SEPARATE_DESIGN_SHARE;
    });
    for (const size of separate) findings.push(makeFinding({
      ruleId: "consistency.separate-design", severity: "info", confidence: "medium",
      title: "This size uses its own design in this tab.",
      message: `Most copy on ${size} in ${tabLabel(tab)} is not used on other sizes, so it was not compared line by line.`,
      artboard: size, tab: tab || undefined, issueKey: `separate-design|${tab}|${size}`,
    }));

    const sizes = tabSizes.filter(size => !separate.includes(size));
    if (sizes.length < 2) continue;
    const compared = tabUnits.filter(unit => sizes.includes(unit.size));
    const quorum = Math.max(2, Math.ceil(sizes.length * 0.5));
    const clusters: Cluster[] = [...compared.reduce((map, unit) => {
      const cluster = map.get(unit.key) || { key: unit.key, units: [], sizes: new Set<string>() };
      cluster.units.push(unit); cluster.sizes.add(unit.size);
      return map.set(unit.key, cluster);
    }, new Map<string, Cluster>()).values()].sort((a, b) => b.sizes.size - a.sizes.size || b.units.length - a.units.length);

    const consumed = new Set<string>();
    const rows: ConsistencyTab["rows"] = [];
    let matchedCount = 0;
    const emit = (draft: Omit<Parameters<typeof makeFinding>[0], "confidence"> & { confidence?: Finding["confidence"] }) =>
      findings.push(makeFinding({ confidence: "medium", ...draft }));

    for (const reference of clusters) {
      if (consumed.has(reference.key) || reference.sizes.size < quorum) continue;
      consumed.add(reference.key);
      const cells: Record<string, ConsistencyCell> = Object.fromEntries(sizes.map(size => [size, reference.sizes.has(size) ? "match" : "missing"]));
      const ruleIds = new Set<string>();
      const expected = majority(firstPerSize(reference.units).map(unit => ({ size: unit.size, value: unit.text })), (a, b) => a === b)[0].value;
      const kind = reference.units.some(unit => unit.isCta) ? "button label" : "copy";
      let missing = sizes.filter(size => !reference.sizes.has(size));

      for (const candidate of clusters) {
        if (consumed.has(candidate.key) || reference.key.length < 6 || candidate.sizes.size > reference.sizes.size) continue;
        if (![...candidate.sizes].every(size => missing.includes(size))) continue;
        if (copySimilarity(reference.key, candidate.key) < VARIANT_SIMILARITY) continue;
        consumed.add(candidate.key);
        missing = missing.filter(size => !candidate.sizes.has(size));
        for (const unit of firstPerSize(candidate.units)) {
          const numeric = numbersDiffer(unit.text, expected);
          cells[unit.size] = "differs"; ruleIds.add("consistency.copy-variant");
          emit({
            ruleId: "consistency.copy-variant", severity: numeric ? "error" : "warning", confidence: "high",
            title: numeric ? "Numbers in this copy differ from other sizes." : "This copy is worded differently from other sizes.",
            message: `This size says “${short(unit.text)}”. ${reference.sizes.size} other size${reference.sizes.size === 1 ? "" : "s"} say “${short(expected)}”.`,
            artboard: unit.size, tab: tab || undefined, slide: unit.slide || undefined, layerName: unit.layerName, layerId: unit.layerId,
            issueKey: `copy-variant|${tab}|${reference.key}|${candidate.key}`,
            comparison: { expected, actual: unit.text, expectedSizes: [...reference.sizes] },
          });
        }
      }

      for (const size of missing) {
        const words = compared.filter(unit => unit.size === size).flatMap(unit => unit.key.split(" "));
        if (wordCoverage(reference.key, words) >= SPLIT_COPY_COVERAGE) { cells[size] = "match"; continue; }
        ruleIds.add("consistency.copy-missing");
        emit({
          ruleId: "consistency.copy-missing", severity: "warning",
          title: kind === "copy" ? "This copy is missing at this size." : "This button is missing at this size.",
          message: `“${short(expected)}” appears on ${reference.sizes.size} of ${sizes.length} sizes in ${tabLabel(tab)}, but not here.`,
          artboard: size, tab: tab || undefined, issueKey: `copy-missing|${tab}|${reference.key}`,
          comparison: { expected, actual: "", expectedSizes: [...reference.sizes] },
        });
      }

      const perSize = firstPerSize(reference.units);
      const textGroups = majority(perSize.map(unit => ({ size: unit.size, value: unit.text })), (a, b) => a === b);
      for (const group of textGroups.slice(1)) for (const size of group.sizes) {
        const unit = perSize.find(item => item.size === size)!;
        cells[size] = "differs"; ruleIds.add("consistency.copy-format");
        emit({
          ruleId: "consistency.copy-format", severity: "warning", confidence: "high",
          title: "Capitals, punctuation or symbols differ from other sizes.",
          message: `This size shows “${short(unit.text)}”. ${textGroups[0].sizes.length} other size${textGroups[0].sizes.length === 1 ? "" : "s"} show “${short(expected)}”.`,
          artboard: size, tab: tab || undefined, slide: unit.slide || undefined, layerName: unit.layerName, layerId: unit.layerId,
          issueKey: `copy-format|${tab}|${reference.key}|${group.value}`,
          comparison: { expected, actual: unit.text, expectedSizes: textGroups[0].sizes },
        });
      }

      for (const property of STYLE_PROPERTIES) {
        const values = perSize.map(unit => ({ size: unit.size, value: property.read(unit) })).filter(item => item.value);
        const groups = majority(values, (a, b) => !property.differs(a, b));
        if (groups.length < 2 || groups[0].sizes.length === groups[1].sizes.length) continue;
        for (const group of groups.slice(1)) for (const size of group.sizes) {
          const unit = perSize.find(item => item.size === size)!;
          cells[size] = "differs"; ruleIds.add(`consistency.${property.id}`);
          emit({
            ruleId: `consistency.${property.id}`, severity: "warning",
            title: `${property.label} differs from other sizes.`,
            message: `“${short(expected, 60)}” uses ${group.value} here. ${groups[0].sizes.length} other size${groups[0].sizes.length === 1 ? "" : "s"} use ${groups[0].value}.`,
            artboard: size, tab: tab || undefined, slide: unit.slide || undefined, layerName: unit.layerName, layerId: unit.layerId,
            issueKey: `${property.id}|${tab}|${reference.key}|${group.value}`,
            comparison: { expected: groups[0].value, actual: group.value, expectedSizes: groups[0].sizes },
          });
        }
      }

      if (ruleIds.size) rows.push({ id: `copy:${tab}:${reference.key}`, label: short(expected, 48), kind: kind === "copy" ? "copy" : "cta", cells, ruleIds: [...ruleIds] });
      else matchedCount += 1;
    }

    const slideRow = analyzeSlides(compared, sizes, clusters, quorum, tab, findings);
    if (slideRow) rows.push(slideRow);
    matrix.push({ tab, sizes, separateDesignSizes: separate, rows, matchedCount });
  }
  return { findings, matrix };
}

function analyzeSlides(compared: CopyUnit[], sizes: string[], clusters: Cluster[], quorum: number, tab: string, findings: Finding[]) {
  const shared = clusters.filter(cluster => cluster.sizes.size >= quorum);
  const slideOf = new Map<string, Map<string, CopyUnit>>();
  for (const cluster of shared) for (const unit of cluster.units) {
    if (!unit.slideNumber) continue;
    const bySize = slideOf.get(unit.size) || slideOf.set(unit.size, new Map()).get(unit.size)!;
    const current = bySize.get(cluster.key);
    if (!current || current.slideNumber > unit.slideNumber) bySize.set(cluster.key, unit);
  }
  const reference = sizes.filter(size => slideOf.has(size)).sort((a, b) => slideOf.get(b)!.size - slideOf.get(a)!.size)[0];
  if (!reference) return null;
  const cells: Record<string, ConsistencyCell> = Object.fromEntries(sizes.map(size => [size, "match"]));
  const ruleIds = new Set<string>();
  const referenceSlides = slideOf.get(reference)!;
  for (const [size, bySize] of slideOf) {
    if (size === reference) continue;
    const keys = [...bySize.keys()].filter(key => referenceSlides.has(key));
    let inversion: [CopyUnit, CopyUnit] | null = null;
    for (const a of keys) for (const b of keys) {
      if (!inversion && referenceSlides.get(a)!.slideNumber < referenceSlides.get(b)!.slideNumber && bySize.get(a)!.slideNumber > bySize.get(b)!.slideNumber) inversion = [bySize.get(a)!, bySize.get(b)!];
    }
    if (!inversion) continue;
    const [later, earlier] = inversion;
    cells[size] = "differs"; ruleIds.add("consistency.slide-order");
    findings.push(makeFinding({
      ruleId: "consistency.slide-order", severity: "warning", confidence: "medium",
      title: "Slides are in a different order from other sizes.",
      message: `“${short(earlier.text, 50)}” comes before “${short(later.text, 50)}” here, but after it on ${reference}.`,
      artboard: size, tab: tab || undefined, slide: earlier.slide || undefined, layerName: earlier.layerName, layerId: earlier.layerId,
      issueKey: `slide-order|${tab}|${earlier.key}|${later.key}`,
    }));
  }
  const counts = sizes.map(size => ({ size, value: Math.max(0, ...compared.filter(unit => unit.size === size).map(unit => unit.slideNumber)) })).filter(item => item.value);
  const countGroups = majority(counts, (a, b) => a === b);
  for (const group of countGroups.slice(1)) for (const size of group.sizes) findings.push(makeFinding({
    ruleId: "consistency.slide-count", severity: "info" as Severity, confidence: "medium",
    title: "Some sizes have a different number of slides.",
    message: `Most sizes in ${tabLabel(tab)} have ${countGroups[0].value} slide${countGroups[0].value === 1 ? "" : "s"}. Small sizes often split copy across more slides.`,
    evidence: `${group.value} slide${group.value === 1 ? "" : "s"} on this size`,
    artboard: size, tab: tab || undefined, issueKey: `slide-count|${tab}`,
  }));
  return ruleIds.size ? { id: `slides:${tab}`, label: "Slide order", kind: "slides" as const, cells, ruleIds: [...ruleIds] } : null;
}
