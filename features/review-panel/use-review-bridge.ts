import { useCallback, useEffect, useRef, useState, type RefObject } from "react";
import type { PreviewViewState } from "@/features/findings/issue-pins";

/** What the preview draws: one marker per element, plus selection and inspect state. */
export type PinPayload = {
  pins: { key: string; layerId: number; label: string; title: string; severity: "error" | "warning"; reviewed: boolean }[];
  visible: boolean;
  selectedKeys: string[];
  inspect: boolean;
  inspectedLayerId: number | null;
};

export type ReviewKey = "j" | "k" | "i" | "d" | "escape";

type ReviewBridgeOptions = {
  iframeRef: RefObject<HTMLIFrameElement | null>;
  bridgeToken: string;
  onPinSelect: (key: string) => void;
  onInspectLayer: (layerId: number) => void;
  onReviewKey: (key: ReviewKey) => void;
};

const REVIEW_KEYS = new Set<ReviewKey>(["j", "k", "i", "d", "escape"]);

function parseViewState(value: unknown): PreviewViewState | null {
  if (!value || typeof value !== "object") return null;
  const state = value as Record<string, unknown>;
  return {
    mode: state.mode === "single" ? "single" : "compare",
    sizes: Array.isArray(state.sizes) ? state.sizes.map(size => String(size).toLowerCase()) : [],
    tab: String(state.tab || "").toLowerCase(),
    slide: String(state.slide || "").toLowerCase(),
  };
}

/** Messages between the review panel and the pin layer inside the preview. */
export function useReviewBridge({ iframeRef, bridgeToken, onPinSelect, onInspectLayer, onReviewKey }: ReviewBridgeOptions) {
  const [view, setView] = useState<PreviewViewState | null>(null);
  const [visibleKeys, setVisibleKeys] = useState<ReadonlySet<string>>(() => new Set());
  const lastPayload = useRef<PinPayload | null>(null);
  const handlers = useRef({ onPinSelect, onInspectLayer, onReviewKey });
  useEffect(() => { handlers.current = { onPinSelect, onInspectLayer, onReviewKey }; });

  const post = useCallback((message: Record<string, unknown>) => {
    iframeRef.current?.contentWindow?.postMessage({ ...message, token: bridgeToken }, "*");
  }, [bridgeToken, iframeRef]);

  useEffect(() => {
    const listener = (event: MessageEvent) => {
      if (event.source !== iframeRef.current?.contentWindow || event.data?.token !== bridgeToken) return;
      const { type } = event.data;
      if (type === "tqa:view-state") setView(parseViewState(event.data.view));
      else if (type === "tqa:pin-visibility") setVisibleKeys(new Set(Array.isArray(event.data.keys) ? event.data.keys.map(String) : []));
      else if (type === "tqa:pin-select" && typeof event.data.key === "string") handlers.current.onPinSelect(event.data.key);
      else if (type === "tqa:inspect-layer" && Number.isFinite(event.data.layerId)) handlers.current.onInspectLayer(event.data.layerId);
      else if (type === "tqa:review-key" && REVIEW_KEYS.has(event.data.key)) handlers.current.onReviewKey(event.data.key);
      else if (type === "tqa:preview-ready") {
        // A reloaded preview starts empty: resend the pins and ask for its state.
        if (lastPayload.current) post({ type: "tqa:set-pins", ...lastPayload.current });
        post({ type: "tqa:request-view-state" });
      }
    };
    window.addEventListener("message", listener);
    post({ type: "tqa:request-view-state" });
    return () => window.removeEventListener("message", listener);
  }, [bridgeToken, iframeRef, post]);

  const sendPins = useCallback((payload: PinPayload) => {
    lastPayload.current = payload;
    post({ type: "tqa:set-pins", ...payload });
  }, [post]);

  /** Switch the ad to a tab and slide, or back to Compare for package-level issues. */
  const showState = useCallback((state: { tab?: string; slide?: string; mode?: "compare" }) => {
    post({ type: "tqa:show-state", ...state });
  }, [post]);

  return { view, visibleKeys, sendPins, showState };
}
