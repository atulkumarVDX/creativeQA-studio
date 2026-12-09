/* Raw export descriptors remain heterogeneous across Photoshop plugin versions. */
import { MAX_PACKAGE_SIZE_BYTES } from "@/config/package";
import type { PackageCustomAsset, PackageFont } from "@/types/package";
import { makeFinding } from "@/lib/qa-engine/findings";
import { evaluateFirstView, isTeaserLogo } from "@/lib/qa-engine/first-view";
import { formatBytes } from "@/lib/qa-engine/format";
import { artboardsWithIsi, DISCLAIMER_MISSING_MESSAGE } from "@/lib/qa-engine/isi-disclaimer";
import { findMissingManifestFiles, packageFilesMissingFinding } from "@/lib/qa-engine/package-manifest";
import { normalizeLayerText } from "@/lib/qa-engine/text-analysis";
import { validateVideoDuration } from "@/lib/qa-engine/video-rules";
import type { AssetRecord, Finding, Severity } from "@/lib/qa-engine";
import type { Layer, LayerContext, ZipAsset } from "@/lib/qa-engine/types";

function packagePath(value: unknown) { return String(value ?? ""); }
function bytes(value: unknown) { return Number.isFinite(Number(value)) ? Number(value) : 0; }
function extension(name: string) { return (name.toLowerCase().match(/\.([a-z0-9]+)$/)?.[1] || "file").toUpperCase(); }
function isImagePath(name: string) { return /\.(?:avif|bmp|gif|heic|heif|ico|jpe?g|png|svg|tiff?|webp)$/i.test(name); }
function isPeelLogo(name: string) { return /^peelLogo(?:-\d+)?\.[a-z0-9]+$/i.test(name.split(/[\\/]/).pop() || name); }
function isGeneratedPoster(name: string) {
  const base = name.split(/[\\/]/).pop() || name;
  return /^(?:video\d+|teaserVideo)\.(?:avif|bmp|gif|heic|heif|ico|jpe?g|png|svg|tiff?|webp)$/i.test(base);
}

export function analyzePackageAssets(input: { layers: Layer[]; contexts: LayerContext[]; customAssets: PackageCustomAsset[]; fontsData: PackageFont[]; artboardLayers: Layer[]; zipAssets: ZipAsset[]; zipFiles?: unknown; packageSizeBytes?: number; isCustomPackage?: boolean }) {
  const { layers, contexts, customAssets, fontsData, artboardLayers, zipAssets, zipFiles, packageSizeBytes, isCustomPackage = false } = input;
  const findings: Finding[] = [];
  type DeclaredReference = { count: number; allowRetinaFallback: boolean; displayName: string };
  const declaredReferences = new Map<string, DeclaredReference>();
  const addReference = (name: unknown, allowRetinaFallback = false) => {
    const value = packagePath(name);
    if (!value) return;
    const current = declaredReferences.get(value);
    declaredReferences.set(value, {
      count: (current?.count || 0) + 1,
      allowRetinaFallback: Boolean(current?.allowRetinaFallback || allowRetinaFallback),
      displayName: current?.displayName || value,
    });
  };
  customAssets.forEach(asset => addReference(asset.fileName, true));
  fontsData.forEach(font => addReference(font.fileName));
  layers.forEach(layer => {
    const match = /^v\d+\s*:\s*([^\[]+)/i.exec(String(layer.name ?? ""));
    // Whitespace around the filename belongs to the playlist marker syntax,
    // not to the packaged filename itself.
    if (match) addReference(match[1].trim());
    const linked = layer.smartObject?.linked === true
      ? layer.smartObject.fileReference || layer.smartObject.link?._path
      : null;
    if (linked) addReference(String(linked).split(/[\\/]/).pop(), true);
  });
  const mainUnitIsi = artboardsWithIsi(contexts);
  const hasIsi = mainUnitIsi.size > 0
    || layers.some(layer => /^ISI_preQual_\d+x\d+\.png$/i.test(packagePath(layer.name)));

  const primaryVideoNames = new Set<string>();
  for (const context of contexts) {
    if (context.excluded) continue;
    const match = /^v1\s*:\s*([^\[]+)/i.exec(String(context.layer.name ?? ""));
    if (match) primaryVideoNames.add(match[1].trim().replaceAll("\\", "/"));
  }
  if (!primaryVideoNames.size) primaryVideoNames.add("video1.mp4");

  const exportEntry = zipAssets.find(asset => /(^|\/)export\.json$/i.test(packagePath(asset.name)));
  const exportPath = packagePath(exportEntry?.name);
  const basePrefix = exportPath ? exportPath.slice(0, exportPath.length - "export.json".length) : "";
  const candidateAssets = zipAssets
    .map(asset => ({ asset, path: packagePath(asset.name) }))
    .filter(item => !basePrefix || item.path.startsWith(basePrefix))
    .map(item => ({ asset: item.asset, path: item.path.slice(basePrefix.length) }))
    .filter(item => item.path && !/(^|\/)export\.json$/i.test(item.path));
  // Retain videos outside the export folder for creative-wide validation.
  if (basePrefix) zipAssets.filter(asset => !asset.name.startsWith(basePrefix) && /\.(?:mp4|webm|mov|m4v)$/i.test(asset.name))
    .forEach(asset => candidateAssets.push({ asset, path: asset.name }));
  const relativeAssetMap = new Map<string, (typeof candidateAssets)[number]>();
  for (const item of candidateAssets) {
    if (relativeAssetMap.has(item.path)) {
      findings.push(makeFinding({
        ruleId: "assets.duplicate-path",
        severity: "warning",
        confidence: "high",
        title: "Duplicate package asset path",
        message: `${item.path} appears more than once in the ZIP; it is counted once.`,
      }));
      continue;
    }
    relativeAssetMap.set(item.path, item);
  }
  const relativeAssets = [...relativeAssetMap.values()];
  const available = new Set(relativeAssets.map(item => item.path));
  const manifestMissing = findMissingManifestFiles(zipFiles, available);
  if (manifestMissing.length) findings.push(packageFilesMissingFinding(manifestMissing));

  // disclaimer.html is a runtime dependency only when the package declares an
  // ISI marker. The preview intentionally discovers its name case-insensitively.
  if (hasIsi) {
    const disclaimer = relativeAssets.find(item => /(^|\/)disclaimer\.html$/i.test(item.path));
    addReference(disclaimer?.path || "disclaimer.html");
  }

  // Ordinary raster layers are referenced by the renderer's name-layerID convention.
  layers.forEach(layer => {
    if (!layer.name || !Number.isFinite(layer.layerID) || layer.textKey) return;
    const oneX = `${layer.name}-${layer.layerID}.png`;
    const twoX = `${layer.name}-${layer.layerID}-2x.png`;
    if (available.has(oneX)) addReference(oneX);
    if (available.has(twoX)) addReference(twoX);
  });

  const resolvedReferenceCounts = new Map<string, number>();
  for (const [name, reference] of declaredReferences) {
    const retryName = reference.allowRetinaFallback && /\.png$/i.test(name)
      ? name.replace(/\.png$/i, "-2x.png")
      : "";
    const resolvedName = available.has(name) ? name : retryName && available.has(retryName) ? retryName : "";
    if (resolvedName) {
      resolvedReferenceCounts.set(resolvedName, (resolvedReferenceCounts.get(resolvedName) || 0) + reference.count);
    } else if (mainUnitIsi.size && /^disclaimer\.html$/i.test(name)) {
      findings.push({ ...makeFinding({ ruleId: "assets.isi-disclaimer-missing", severity: "error", confidence: "high",
        title: DISCLAIMER_MISSING_MESSAGE, message: `The main unit has an ISI (${[...mainUnitIsi].join(", ")}) but the package has no disclaimer.html. Studio blocks this package.` }),
      category: "Assets", reason: DISCLAIMER_MISSING_MESSAGE, suggestedFix: "Export the package again with disclaimer.html, or remove the ISI." });
    } else if (!manifestMissing.includes(name)) {
      // A file the manifest already reports missing is not reported twice.
      findings.push(makeFinding({
        ruleId: "assets.declared-missing",
        severity: "error",
        confidence: "high",
        title: "Missing assets",
        message: `${reference.displayName} is used in the creative but is not included in this package.`,
      }));
    }
  }

  // Static first-tab candidates, including all interaction states: visibility is
  // deliberately ignored because rollover/hidden state artwork may be preloaded.
  const scopePaths = new Map<string, Set<string>>();
  const custom = new Map(customAssets.map(item => [String(item.layerID), item.fileName]));
  const resolve = (name: string) => available.has(name) ? name
    : /\.png$/i.test(name) && available.has(name.replace(/\.png$/i, "-2x.png"))
      ? name.replace(/\.png$/i, "-2x.png") : "";
  for (const artboard of artboardLayers) {
    const scope = normalizeLayerText(artboard.name);
    const members = contexts.filter(c => c.artboard === scope && !c.excluded);
    const tabs = members.map(c => c.tab).filter(Boolean);
    const firstTab = tabs.sort((a, b) => Number(a.match(/\d+/)?.[0]) - Number(b.match(/\d+/)?.[0]))[0];
    const paths = new Set<string>();
    for (const c of members) {
      if (c.tab && c.tab !== firstTab) continue;
      if (c.layer.textKey || c.layer.layerSection?._value === "layerSectionStart" || c.layer.artboard) continue;
      const linked = c.layer.smartObject?.linked === true
        ? String(c.layer.smartObject.fileReference || c.layer.smartObject.link?._path || "").split(/[\\/]/).pop() : "";
      const name = String(custom.get(String(c.layer.layerID)) || linked || `${c.layer.name}-${c.layer.layerID}.png`);
      const resolved = resolve(name);
      if (resolved) paths.add(resolved);
    }
    // Each artboard is one image set: Studio's Expandable/Instream rows use the
    // main-unit artboard's set and Inframe rows the banner artboard's own (D169).
    scopePaths.set(scope, paths);
  }
  const primaryPosterPaths = new Set<string>();
  const otherVideoPosterPaths = new Set<string>();
  const ambiguousPrimaryPosterPaths = new Set<string>();
  const videoPaths = relativeAssets.filter(({ path }) => /\.(?:mp4|webm|mov|m4v)$/i.test(path)).map(({ path }) => path);
  for (const videoName of new Set([...videoPaths, ...primaryVideoNames])) {
    const normalizedVideo = videoName.replaceAll("\\", "/");
    const slash = normalizedVideo.lastIndexOf("/");
    const directory = slash >= 0 ? normalizedVideo.slice(0, slash + 1) : "";
    const videoBase = normalizedVideo.slice(slash + 1);
    const stem = videoBase.replace(/\.(?:mp4|webm|mov|m4v)$/i, "");
    const posterNames = new Set([`${stem}.jpg`, `${stem}.jpeg`].map(name => name.toLowerCase()));
    const basenameMatches = relativeAssets.filter(({ path }) => posterNames.has((path.split("/").pop() || path).toLowerCase()));
    const sameDirectoryMatches = basenameMatches.filter(({ path }) => path.slice(0, path.lastIndexOf("/") + 1) === directory);
    const matches = sameDirectoryMatches.length ? sameDirectoryMatches : basenameMatches;
    const selected = matches.length === 1 ? matches[0] : undefined;
    const isPrimaryVideo = primaryVideoNames.has(videoName);
    if (selected && isPrimaryVideo) primaryPosterPaths.add(selected.path);
    else if (selected) otherVideoPosterPaths.add(selected.path);
    if (isPrimaryVideo && !selected && matches.length > 1) {
      matches.forEach(({ path }) => ambiguousPrimaryPosterPaths.add(path));
      findings.push(makeFinding({
        ruleId: "assets.primary-poster-ambiguous",
        severity: "warning",
        confidence: "high",
        title: "Primary video poster is ambiguous",
        message: `More than one poster matches ${videoBase}; no poster file was selected for first-view reporting.`,
      }));
    }
    matches.filter(({ path }) => path !== selected?.path).forEach(({ path }) => otherVideoPosterPaths.add(path));
  }
  const isCtvOttVideo = (path: string) => /^video_ctvott\.(?:mp4|webm|mov|m4v)$/i.test(path.split("/").pop() || path);
  const firstViewInfo = (path: string) => {
    const base = path.split("/").pop() || path;
    if (primaryVideoNames.has(path)) return { scopes: [...scopePaths.keys()], reason: "Primary video" };
    if (/\.(?:mp4|webm|mov|m4v)$/i.test(path)) return { scopes: [], reason: "Other video" };
    if (primaryPosterPaths.has(path)) return { scopes: [...scopePaths.keys()], reason: "Primary video poster" };
    if (ambiguousPrimaryPosterPaths.has(path)) return { scopes: [...scopePaths.keys()], reason: "Ambiguous primary video poster" };
    if (otherVideoPosterPaths.has(path) || isGeneratedPoster(base)) return { scopes: [], reason: "Poster for a non-primary video" };
    if (isPeelLogo(base)) return { scopes: [], reason: "Peel logo; excluded from first view" };
    if (isTeaserLogo(base)) return { scopes: [...scopePaths.keys()], reason: "Teaser logo" };
    const shared = /\.(?:css|js|mjs|woff2?|ttf|otf|eot)$/i.test(path);
    return {
      scopes: [...scopePaths].filter(([, paths]) => shared || paths.has(path)).map(([scope]) => scope),
      reason: shared ? "Shared dependency candidate; reported separately from the total" : "First-tab artwork including preloaded interaction states",
    };
  };
  const firstViewBudgetPaths = new Set<string>();
  for (const paths of scopePaths.values()) {
    for (const path of paths) {
      if (isImagePath(path) && !isGeneratedPoster(path) && !primaryPosterPaths.has(path)
        && !otherVideoPosterPaths.has(path) && !isPeelLogo(path) && !isTeaserLogo(path)) {
        firstViewBudgetPaths.add(path);
      }
    }
  }
  // Studio counts the teaser logo and the primary video's poster in every first view.
  relativeAssets.forEach(({ path }) => {
    if (isTeaserLogo(path) || primaryPosterPaths.has(path)) firstViewBudgetPaths.add(path);
  });
  const assets = relativeAssets
    .map(({ asset, path }) => {
      const baseName = path.split("/").pop() || path;
      const referenceCount = resolvedReferenceCounts.get(path) || 0;
      const isSystem = /^(?:export\.log|errors\.txt|\.ds_store)$/i.test(baseName);
      const firstView = firstViewInfo(path);
      return {
        name: path,
        firstViewScopes: firstView.scopes,
        firstViewReason: firstView.reason,
        validationErrors: [],
        validationWarnings: [],
        durationSeconds: asset.durationSeconds,
        firstViewBudgetExcluded: !firstViewBudgetPaths.has(path),
        compressedSize: bytes(asset.compressedSize),
        uncompressedSize: bytes(asset.uncompressedSize),
        extension: extension(baseName),
        status: isSystem ? "system" : referenceCount ? "referenced" : "unreferenced",
        referenceCount,
      } as AssetRecord;
    })
    .sort((a, b) => b.uncompressedSize - a.uncompressedSize);
  const videos = assets.filter(asset => /^(?:mp4|webm|mov|m4v)$/i.test(asset.extension)).map(asset => ({ name: asset.name.split("/").pop() || asset.name, path: asset.name, size: asset.uncompressedSize }));

  const firstViewEvaluation = evaluateFirstView([...scopePaths.keys()], assets);
  const { firstViews } = firstViewEvaluation;
  findings.push(...firstViewEvaluation.findings);
  const budgetFinding = (
    ruleId: string,
    title: string,
    message: string,
    artboard?: string,
    severity: Severity = "error",
    suggestedFix = "Optimize or defer the listed assets. Confirm production loading and any applicable long-form handling before sign-off.",
  ) => {
    findings.push({ ...makeFinding({ ruleId, title, message, artboard, severity, confidence: "high" }),
      category: "Assets", reason: message,
      suggestedFix });
  };
  // Count every packaged video once, including playlists, CTV/OTT and files
  // outside the export.json directory. Archive compression is not video size.
  const packagedVideos = [...new Map(zipAssets.filter(asset => /\.(?:mp4|webm|mov|m4v)$/i.test(asset.name)).map(asset => [asset.name, asset])).values()];
  const totalVideoBytes = packagedVideos.reduce((sum, asset) => sum + bytes(asset.uncompressedSize), 0);
  if (totalVideoBytes > 500 * 1024 * 1024) {
    const message = `All videos combined exceed 500 MiB (${formatBytes(totalVideoBytes)}).`;
    assets.filter(asset => /^(?:mp4|webm|mov|m4v)$/i.test(asset.extension)).forEach(asset => asset.validationErrors.push(message));
    budgetFinding("assets.total-video-size", "Combined video size exceeds 500 MiB.", message);
  }
  if (packageSizeBytes != null && packageSizeBytes > MAX_PACKAGE_SIZE_BYTES)
    budgetFinding("assets.package-size", "ZIP/package exceeds 600 MiB.", `ZIP/package is ${formatBytes(packageSizeBytes)}; maximum 600 MiB.`);
  for (const asset of assets) {
    const base = asset.name.split("/").pop() || asset.name;
    if (isGeneratedPoster(base) || primaryPosterPaths.has(asset.name)
      || otherVideoPosterPaths.has(asset.name) || ambiguousPrimaryPosterPaths.has(asset.name)) {
      if (!/\.jpe?g$/i.test(base)) {
        const message = "Poster must use JPG or JPEG format.";
        asset.validationErrors.push(message);
        budgetFinding("assets.poster-format", message, `${asset.name}: use JPG or JPEG for the poster.`);
      }
      if (asset.uncompressedSize > 30_000) {
        const message = "Poster exceeds 30 KB.";
        asset.validationErrors.push(message);
        budgetFinding("assets.poster-size", message, `${asset.name}: ${asset.uncompressedSize} bytes; maximum 30000 bytes.`);
      }
    }
    const videoKind = primaryVideoNames.has(asset.name) ? "primary" : isCtvOttVideo(asset.name) ? "ctvOtt" : null;
    if (videoKind) findings.push(...validateVideoDuration(asset, videoKind, isCustomPackage));
  }
  return { assets, videos, firstViews, findings };
}
