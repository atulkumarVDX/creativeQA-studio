/**
 * Injected capture support for map iframes (D168). html-to-image cannot draw
 * a map frame's page (it is cross-origin to the sandboxed preview), so before
 * a stage is captured each visible map frame is asked to draw itself
 * (`tqa-map:snapshot`, with the preview's own html-to-image source), and the
 * returned image is laid over the frame; `restore()` removes the images.
 * Used by every caller that captures a live stage (feedback screenshot,
 * mobile-instream teaser frame, prototype thumbnail).
 */
export function buildMapCaptureSource(): string {
  return String.raw`
  const TQA_MAP_SNAPSHOT_TIMEOUT_MS = 8000;
  const tqaMapSnapshotRequests = new Map();
  let tqaMapSnapshotCount = 0;
  function tqaMapSnapshotReply(data) {
    const request = tqaMapSnapshotRequests.get(data.requestId);
    if (!request) return;
    tqaMapSnapshotRequests.delete(data.requestId);
    request(data);
  }
  function tqaHtmlToImageSource() {
    const script = Array.from(document.scripts).find(node => !node.src && node.textContent.includes('.htmlToImage={}'));
    return script ? script.textContent : '';
  }
  function tqaRequestMapSnapshot(frame, library) {
    const requestId = 'snapshot-' + (++tqaMapSnapshotCount);
    return new Promise(resolve => {
      const timer = setTimeout(() => { tqaMapSnapshotRequests.delete(requestId); resolve({ error: 'timed out' }); }, TQA_MAP_SNAPSHOT_TIMEOUT_MS);
      tqaMapSnapshotRequests.set(requestId, data => { clearTimeout(timer); resolve(data); });
      frame.contentWindow.postMessage({ type: 'tqa-map:snapshot', mapId: frame.dataset.tqaMapId, requestId, library }, '*');
    });
  }
  window.TQA_MAP_CAPTURE = {
    async freeze(stage) {
      const overlays = [];
      const frames = stage ? Array.from(stage.querySelectorAll('iframe.map-iframe')).filter(frame => frame.style.visibility !== 'hidden' && frame.contentWindow) : [];
      const library = frames.length ? tqaHtmlToImageSource() : '';
      for (const frame of frames) {
        const reply = await tqaRequestMapSnapshot(frame, library);
        if (!reply.dataUrl) { console.warn('Map frame could not be captured:', reply.error); continue; }
        const image = document.createElement('img');
        image.src = reply.dataUrl;
        image.alt = '';
        await image.decode().catch(() => undefined);
        image.dataset.tqaMapCapture = 'true';
        image.style.cssText = frame.style.cssText;
        image.style.visibility = 'visible';
        frame.before(image);
        frame.style.visibility = 'hidden';
        overlays.push({ frame, image });
      }
      return function restore() {
        overlays.forEach(({ frame, image }) => { image.remove(); frame.style.visibility = 'visible'; });
      };
    },
  };
`;
}
