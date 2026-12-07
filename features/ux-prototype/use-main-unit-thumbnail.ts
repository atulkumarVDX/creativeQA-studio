import { useCallback, useEffect, useRef, useState } from "react";
import { createPreviewPackageDelivery, type PreviewPackageDelivery } from "@/features/preview-bridge/preview-package-delivery";

export type MainUnitSnapshot = { dataUrl: string; size: string; tab: string };

/** Time for the first render's images and fonts to settle before the still is taken. */
const SETTLE_MS = 1500;
const MAX_ATTEMPTS = 3;
const REPLY_TIMEOUT_MS = 15000;
/** A size request can land before the preview is ready for it; it is repeated until the size shows. */
const SIZE_RETRY_MS = 2500;

type Options = {
  bridgeToken: string;
  srcDoc: string;
  sourcePackage: File | null;
  /** The size to show: Desktop Expandable when the package has it. */
  size: string;
  theme: string;
  /** Map settings for the package, read when the frame is ready. */
  getMapConfig: () => unknown;
};

type Attempt = { document: string; sizeRequestedAt: number; settling: boolean; requestId: string; attempts: number };

const packageKey = (file: File | null) => file ? `${file.name}:${file.size}:${file.lastModified}` : "";

/**
 * One still of the Main Unit per package, for the Overview card. The browser
 * only draws a frame that is on screen, so the still is taken from a second
 * preview shown inside the card itself: the same preview document and
 * renderer as Main Unit, opened at one size with playback off. Once the still
 * arrives the card shows it and the frame is removed.
 */
export function useMainUnitThumbnail({ bridgeToken, srcDoc, sourcePackage, size, theme, getMapConfig }: Options) {
  const [frame, setFrame] = useState<HTMLIFrameElement | null>(null);
  const [result, setResult] = useState<{ key: string; snapshot: MainUnitSnapshot } | null>(null);
  const [failed, setFailed] = useState<string>("");
  // The delivery outlives each frame; it reaches the frame now on screen.
  const frameNode = useRef<HTMLIFrameElement | null>(null);
  const deliveryRef = useRef<PreviewPackageDelivery | null>(null);
  const getDelivery = useCallback(() => deliveryRef.current ??= createPreviewPackageDelivery({ bridgeToken, getFrame: () => frameNode.current, onError: () => {} }), [bridgeToken]);
  const frameRef = useCallback((node: HTMLIFrameElement | null) => {
    frameNode.current = node;
    setFrame(node);
  }, []);
  const key = packageKey(sourcePackage);
  const done = Boolean(result && result.key === key) || failed === key;

  useEffect(() => {
    if (sourcePackage && !done) getDelivery().setPackage(key, sourcePackage, null);
    else getDelivery().clear();
  }, [done, getDelivery, key, sourcePackage]);

  useEffect(() => {
    if (!frame || !key || done) return;
    const attempt: Attempt = { document: "", sizeRequestedAt: 0, settling: false, requestId: "", attempts: 0 };
    const timers = new Set<number>();
    const later = (run: () => void, ms: number) => { const id = window.setTimeout(() => { timers.delete(id); run(); }, ms); timers.add(id); };
    const post = (message: Record<string, unknown>) => frame.contentWindow?.postMessage({ ...message, token: bridgeToken }, "*");
    const giveUp = () => setFailed(key);

    const capture = () => {
      if (attempt.attempts >= MAX_ATTEMPTS) { giveUp(); return; }
      const id = crypto.randomUUID();
      attempt.requestId = id;
      attempt.attempts += 1;
      post({ type: "tqa:proto-command", action: "snapshot", size, requestId: id });
      later(() => { if (attempt.requestId === id) { attempt.requestId = ""; capture(); } }, REPLY_TIMEOUT_MS);
    };

    const listener = (event: MessageEvent) => {
      if (event.source !== frame.contentWindow || event.data?.token !== bridgeToken) return;
      const { type } = event.data;
      if (type === "tqa:preview-ready") {
        if (attempt.document === event.data.documentId) return;
        attempt.document = String(event.data.documentId || "");
        post({ type: "tqa:set-playback-active", active: false });
        post({ type: "tqa:set-theme", theme });
        post({ type: "tqa:map-config", config: getMapConfig() });
        getDelivery().previewReady(event.data.documentId);
      } else if (type === "tqa:proto-controls") {
        const controls = event.data.controls as { mode?: string; sizes?: { name: string; checked: boolean }[] } | undefined;
        const sizes = controls?.sizes ?? [];
        const target = sizes.find(item => item.name.toLowerCase() === size.toLowerCase()) ?? sizes[0];
        if (!target) return;
        const shown = controls?.mode === "single" && target.checked;
        if (!shown) {
          if (attempt.settling || Date.now() - attempt.sizeRequestedAt < SIZE_RETRY_MS) return;
          attempt.sizeRequestedAt = Date.now();
          post({ type: "tqa:select-size", size: target.name });
          // Ask again for the state, in case the request changed nothing.
          later(() => post({ type: "tqa:proto-request" }), SIZE_RETRY_MS);
        } else if (shown && !attempt.settling) {
          attempt.settling = true;
          later(capture, SETTLE_MS);
        }
      } else if (type === "tqa:proto-snapshot" && attempt.requestId && event.data.requestId === attempt.requestId) {
        attempt.requestId = "";
        if (typeof event.data.dataUrl === "string") {
          setResult({ key, snapshot: { dataUrl: event.data.dataUrl, size: String(event.data.size || ""), tab: String(event.data.tab || "") } });
        } else later(capture, SETTLE_MS);
      }
    };
    window.addEventListener("message", listener);
    // The frame may already be listening; a ping makes it announce itself.
    post({ type: "tqa:ping" });
    return () => {
      window.removeEventListener("message", listener);
      timers.forEach(id => window.clearTimeout(id));
    };
  }, [bridgeToken, done, frame, getDelivery, getMapConfig, key, size, theme]);

  return {
    snapshot: result && result.key === key ? result.snapshot : null,
    /** Render the capture frame while this is set; it names the package. */
    frameKey: key && !done ? key : "",
    srcDoc,
    frameRef,
  };
}

export type MainUnitThumbnail = ReturnType<typeof useMainUnitThumbnail>;
