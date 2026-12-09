/**
 * Script that runs inside each location-map iframe (D168). The app sandboxes
 * the preview frame without `allow-same-origin`, so the preview cannot write
 * into a child frame as production's `document.write` does. Instead the map
 * page is given as `srcdoc`: production's template plus this script, which
 * defines production's `$ready` and `$cta` hooks and talks to the preview
 * through `postMessage` (`tqa-map:ready`, `tqa-map:error`, `tqa-map:snapshot`).
 *
 * Expects `TQA_MAP_BOOT` (the map's config) to be defined before it runs.
 */
export function buildMapFrameBootSource(): string {
  return String.raw`
  (function () {
    const boot = window.TQA_MAP_BOOT;
    const post = message => parent.postMessage({ ...message, mapId: boot.mapId }, '*');
    let controller = null;
    window.$cta = (featureIndex, itemIndex) => {
      let target = boot.qaCta;
      try { const url = new URL(boot.stores[itemIndex] && boot.stores[itemIndex].cta || ''); if (url.protocol === 'https:') target = url.href; } catch { /* QA destination (D077) */ }
      window.open(target, '_blank', 'noopener,noreferrer');
    };
    window.$ready = () => {
      if (!window.L || !window.L.mapbox) { post({ type: 'tqa-map:error', message: 'Leaflet Mapbox could not be loaded. Check your internet connection.' }); return; }
      try {
        controller = tqaCreateTurboMap(window, {
          settings: boot.settings, profile: boot.profile, stores: boot.stores, pin: boot.pin,
          accessToken: boot.accessToken, styleUrl: boot.styleUrl,
          popupHtml: tqaMapCookPopupHtml(boot.popupTemplate, boot.ctaImageUrl), popupClickUrl: boot.popupClickUrl,
          onTileError() {
            setTimeout(() => {
              if (!document.querySelector('.leaflet-tile-loaded')) post({ type: 'tqa-map:error', message: 'Map tiles failed to load. Check the configured Mapbox public token and its allowed website address.' });
            }, 1500);
          },
        });
      } catch (error) { post({ type: 'tqa-map:error', message: error && error.message || 'The map could not be drawn.' }); return; }
      controller.ready.then(() => {
        post({ type: 'tqa-map:ready' });
        controller.showMap();
        controller.startAutoPlay();
      });
    };
    // Production's popup leaves its CTA <img> unclosed, so the browser makes
    // attributes such as "<" that are not valid XML names, and html-to-image's
    // SVG then fails to load. They are set aside only while a snapshot is taken.
    function setAsideInvalidAttributes(root) {
      const removed = [];
      root.querySelectorAll('*').forEach(element => {
        Array.from(element.attributes).forEach(attribute => {
          if (/^[A-Za-z_:][\w:.-]*$/.test(attribute.name)) return;
          removed.push([element, attribute.name, attribute.value]);
          element.removeAttribute(attribute.name);
        });
      });
      return () => removed.forEach(([element, name, value]) => { try { element.setAttribute(name, value); } catch { /* not settable */ } });
    }
    // Capture: html-to-image cannot read this frame from the preview, so the
    // frame draws itself with the library source the preview sends.
    window.addEventListener('message', async event => {
      const data = event.data;
      if (event.source !== parent || !data || data.type !== 'tqa-map:snapshot' || data.mapId !== boot.mapId) return;
      const root = document.getElementById('map');
      const restore = setAsideInvalidAttributes(root);
      try {
        if (!window.htmlToImage) (0, eval)(data.library);
        const canvas = await window.htmlToImage.toCanvas(root, { pixelRatio: 1, skipAutoScale: true, width: innerWidth, height: innerHeight });
        post({ type: 'tqa-map:snapshot', requestId: data.requestId, dataUrl: canvas.toDataURL('image/png') });
      } catch (error) {
        post({ type: 'tqa-map:snapshot', requestId: data.requestId, error: String(error && error.message || error) });
      } finally {
        restore();
      }
    });
  })();
`;
}
