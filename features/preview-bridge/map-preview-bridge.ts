import { buildMapAutoplaySource } from "@/features/preview-bridge/map-autoplay-source";
import { buildMapCaptureSource } from "@/features/preview-bridge/map-capture-source";
import { buildMapControllerSource } from "@/features/preview-bridge/map-controller-source";
import { buildMapFrameBootSource } from "@/features/preview-bridge/map-frame-boot-source";
import { MAP_FRAME_TEMPLATE } from "@/features/preview-bridge/map-frame-template";
import { buildMapProfileSource } from "@/features/preview-bridge/map-profile-source";

/**
 * Injected location-map bridge (D168). Each `locationMap` gets production's
 * structure: a host in the frame's place holding `iframe.vdx-size-full.map-iframe`,
 * whose page is production's own template with Leaflet/Mapbox.js inside it.
 * The iframe is laid out at the creative's 1x size and scaled with the stage,
 * so map, pins and popups keep production's proportions at every preview
 * scale, and popups are clipped to the map box as in production.
 *
 * The page goes in as `srcdoc` with `map-frame-boot-source.ts` added to its
 * head, because the sandboxed preview cannot reach into a child frame.
 */
export function buildMapPreviewBridgeSource(): string {
  // "</" would end the preview bridge's own script element.
  const embed = (value: string) => JSON.stringify(value).replace(/<\//g, "<\\/");
  const frameScript = [buildMapProfileSource(), buildMapAutoplaySource(), buildMapControllerSource(), buildMapFrameBootSource()].join("\n");
  return String.raw`
  const TQA_MAP_FRAME_TEMPLATE = ${embed(MAP_FRAME_TEMPLATE)};
  const TQA_MAP_FRAME_SCRIPT = ${embed(frameScript)};
  // QA destination for popup CTAs without an https store link (D077).
  const TQA_MAP_QA_CTA = 'https://www.vdx.tv/';
  const TQA_MAP_LOAD_TIMEOUT_MS = 15000;
  let mapConfig = null;
  let mapFrameCount = 0;
  const mapPaints = new Map();
  const mapControllers = new WeakMap();
  const mapFrames = new Map();
  ${buildMapProfileSource()}
  ${buildMapCaptureSource()}
  function showMapFallback(container, message) {
    container.replaceChildren();
    Object.assign(container.style, { display: 'grid', placeItems: 'center', background: '#eef1f4', color: '#364152', padding: '12px', boxSizing: 'border-box', font: '12px/1.4 Arial, sans-serif', textAlign: 'center' });
    container.textContent = message;
  }
  // Production shows state artwork centred at its PSD size (contents/loader imageFit).
  function showMapStateImage(container, artwork, scale) {
    if (!artwork || !artwork.src) return null;
    const image = document.createElement('img');
    image.src = artwork.src;
    image.alt = '';
    image.dataset.tqaMapState = 'true';
    image.style.cssText = 'position:absolute;z-index:20;left:50%;top:50%;transform:translate(-50%,-50%);pointer-events:none;width:' + (artwork.width * scale) + 'px;height:' + (artwork.height * scale) + 'px';
    container.appendChild(image);
    return image;
  }
  function clearMapOverlays(stage) {
    if (!stage) return;
    stage.querySelectorAll('[data-tqa-map-layer]').forEach(node => {
      mapControllers.get(node)?.destroy();
      mapControllers.delete(node);
      node.remove();
    });
  }
  function createMapHost(stage, component, scale) {
    const defaultElement = stage.querySelector('[data-structure-layer-id="' + component.defaultLayerId + '"]');
    if (!defaultElement || !defaultElement.parentElement) return null;
    const frameElement = component.frameLayerId == null ? null : stage.querySelector('[data-structure-layer-id="' + component.frameLayerId + '"]');
    const geometry = frameElement || defaultElement;
    const host = document.createElement('div');
    host.className = 'tqa-map-host';
    host.dataset.tqaMapLayer = String(component.rootLayerId);
    host.setAttribute('aria-label', 'Interactive store map');
    for (const property of ['left', 'top', 'right', 'bottom', 'width', 'height', 'transform', 'transformOrigin', 'clipPath', 'borderRadius']) {
      if (geometry.style[property]) host.style[property] = geometry.style[property];
    }
    Object.assign(host.style, { position: 'absolute', overflow: 'hidden', pointerEvents: 'auto', zIndex: defaultElement.style.zIndex || '0' });
    defaultElement.parentElement.appendChild(host);
    for (const layerId of [component.defaultLayerId, component.frameLayerId, component.pinLayerId, component.loadingLayerId, component.noDataLayerId, component.popupLayerId, component.buttonLayerId, component.logoLayerId, component.dataMarkerLayerId]) {
      if (layerId == null) continue;
      const layerElement = stage.querySelector('[data-structure-layer-id="' + layerId + '"]');
      if (layerElement) layerElement.style.display = 'none';
    }
    const width = (parseFloat(geometry.style.width) || 0) / scale;
    const height = (parseFloat(geometry.style.height) || 0) / scale;
    return { host, width, height };
  }
  function mountTurboMap(entry, component) {
    const scale = entry.scale || 1;
    const mounted = createMapHost(entry.stageEl, component, scale);
    if (!mounted) return;
    const { host, width, height } = mounted;
    const key = String(component.rootLayerId);
    const stores = (component.stores || []).filter(store => Number.isFinite(store.lat) && Number.isFinite(store.long));
    if (!stores.length) { showMapStateImage(host, mapConfig.noDataImages?.[key] || mapConfig.defaultImages?.[key], scale); return; }
    if (!mapConfig.accessToken) {
      showMapFallback(host, 'Map preview needs a Mapbox public token. Configure VITE_MAPBOX_ACCESS_TOKEN when building the site.');
      return;
    }
    const pinArtwork = mapConfig.pinImages?.[String(component.pinLayerId)];
    if (!pinArtwork?.src) host.dataset.tqaMissingPinArtwork = 'true';
    const pin = { src: pinArtwork?.src || '', size: [pinArtwork?.width || 24, pinArtwork?.height || 35] };
    const profile = tqaMapProfile(mapConfig.settings, component, entry.model?.name, pin.size);
    const button = mapConfig.buttonImages?.[key];
    const popupTemplate = tqaMapPopupTemplate(mapConfig.logoImages?.[key], button);
    // The CTA artwork is the Turbo popup's ctaImageUrl; production then needs a
    // store cta or the popup's click URL, which the export does not carry.
    const popupClickUrl = button?.src ? TQA_MAP_QA_CTA : '';
    const loader = showMapStateImage(host, mapConfig.loadingImages?.[key], scale);
    const mapId = 'tqa-map-' + (++mapFrameCount);
    const iframe = document.createElement('iframe');
    iframe.className = 'vdx-size-full map-iframe';
    iframe.title = 'Store map';
    iframe.dataset.tqaMapId = mapId;
    iframe.setAttribute('width', String(width));
    iframe.setAttribute('height', String(height));
    iframe.style.cssText = 'position:absolute;top:0;left:0;margin:0;border:0;overflow:hidden;visibility:hidden;transform-origin:0 0;width:' + width + 'px;height:' + height + 'px;transform:scale(' + scale + ')';
    const bootConfig = {
      mapId, settings: mapConfig.settings, profile, stores, pin,
      accessToken: mapConfig.accessToken, styleUrl: mapConfig.styleUrl,
      popupTemplate, ctaImageUrl: button?.src || '', popupClickUrl, qaCta: TQA_MAP_QA_CTA,
    };
    const bootScript = '<script>window.TQA_MAP_BOOT = ' + JSON.stringify(bootConfig).replace(/<\//g, '<\\/') + ';\n' + TQA_MAP_FRAME_SCRIPT + '<\/script>';
    const css = tqaMapPopupCss(popupTemplate, false);
    iframe.srcdoc = TQA_MAP_FRAME_TEMPLATE
      .replace('{{CSS_RULES}}', () => css.join('\n'))
      .replace('{{THEME}}', profile.theme)
      .replace('</head>', () => bootScript + '</head>');
    let loaded = false;
    const fail = message => { if (host.isConnected && !loaded) showMapFallback(host, message); };
    const timeout = window.setTimeout(() => fail('Leaflet Mapbox could not be loaded. Check your internet connection.'), TQA_MAP_LOAD_TIMEOUT_MS);
    mapFrames.set(mapId, {
      iframe,
      ready() { loaded = true; window.clearTimeout(timeout); loader?.remove(); iframe.style.visibility = 'visible'; },
      error(message) { window.clearTimeout(timeout); fail(message); },
    });
    mapControllers.set(host, { destroy() { window.clearTimeout(timeout); mapFrames.delete(mapId); } });
    host.appendChild(iframe);
  }
  window.addEventListener('message', event => {
    const data = event.data;
    if (!data || typeof data.type !== 'string' || !data.type.startsWith('tqa-map:')) return;
    const frame = mapFrames.get(data.mapId);
    if (!frame || event.source !== frame.iframe.contentWindow) return;
    if (data.type === 'tqa-map:ready') frame.ready();
    else if (data.type === 'tqa-map:error') frame.error(data.message);
    else if (data.type === 'tqa-map:snapshot') tqaMapSnapshotReply(data);
  });
  function renderMapOverlays(entry, keepMounted) {
    if (!mapConfig || !entry?.stageEl || !entry.stageEl.isConnected) return;
    if (!keepMounted) clearMapOverlays(entry.stageEl);
    for (const component of mapConfig.components || []) {
      if (!entry.byId?.get(component.rootLayerId) || !entry.byId.get(component.defaultLayerId)) continue;
      if (keepMounted && entry.stageEl.querySelector('[data-tqa-map-layer="' + component.rootLayerId + '"]')) continue;
      mountTurboMap(entry, component);
    }
  }
  const previewApi = window.CSM_PREVIEW;
  if (previewApi && typeof previewApi.paintArtboard === 'function') {
    const paintArtboard = previewApi.paintArtboard;
    // Forward every argument: the preview adds optional ones (for example
    // the gallery-scoped repaint options, D166) that this wrapper must not drop.
    previewApi.paintArtboard = function(entry, activeTab, activeSlide, ...rest) {
      const galleryScoped = Boolean(rest[1] && rest[1].galleryScope);
      if (!galleryScoped) clearMapOverlays(entry?.stageEl);
      const result = paintArtboard.call(this, entry, activeTab, activeSlide, ...rest);
      mapPaints.set(entry.stageEl, { entry, activeTab, activeSlide });
      mapPaints.forEach((paint, stage) => { if (!stage.isConnected) mapPaints.delete(stage); });
      requestAnimationFrame(() => renderMapOverlays(entry, galleryScoped));
      return result;
    };
  }
  function handleMapConfig(config) {
    mapConfig = config || null;
    if (mapConfig) mapPaints.forEach(paint => renderMapOverlays(paint.entry));
  }
`;
}
