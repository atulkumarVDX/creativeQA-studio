import { useCallback, useEffect, useState, type RefObject } from "react";

export type PreviewSize = { name: string; checked: boolean };

/** The preview's own control state, as the prototype toolbar mirrors it. */
export type PreviewControls = {
  mode: "single" | "compare";
  sizes: PreviewSize[];
  tab: string;
  tabs: string[];
  slide: string;
  slides: string[];
  dotter: { available: boolean; status: string; custom: boolean };
  audit: { ready: boolean; label: string };
};

export type PreviewCommand =
  | { action: "set-mode"; mode: "single" | "compare" }
  | { action: "select-size" | "toggle-size"; size: string }
  | { action: "select-tab" | "select-slide"; index: number }
  | { action: "set-hint"; text: string }
  | { action: "snapshot"; size: string; requestId: string }
  | { action: "all-sizes" | "run-audit" | "dotter-reset" }
  | { action: "dotter-upload"; name: string; buffer: ArrayBuffer };

function parseControls(value: unknown): PreviewControls | null {
  if (!value || typeof value !== "object") return null;
  const raw = value as Partial<PreviewControls>;
  return {
    mode: raw.mode === "single" ? "single" : "compare",
    sizes: Array.isArray(raw.sizes) ? raw.sizes.map(size => ({ name: String(size?.name || ""), checked: Boolean(size?.checked) })).filter(size => size.name) : [],
    tab: String(raw.tab || ""),
    tabs: Array.isArray(raw.tabs) ? raw.tabs.map(String) : [],
    slide: String(raw.slide || ""),
    slides: Array.isArray(raw.slides) ? raw.slides.map(String) : [],
    dotter: { available: Boolean(raw.dotter?.available), status: String(raw.dotter?.status || ""), custom: Boolean(raw.dotter?.custom) },
    audit: { ready: Boolean(raw.audit?.ready), label: String(raw.audit?.label || "") },
  };
}

/** Mirrors and drives the preview controls that the prototype bridge hides. */
export function usePreviewControls(iframeRef: RefObject<HTMLIFrameElement | null>, bridgeToken: string) {
  const [controls, setControls] = useState<PreviewControls | null>(null);

  useEffect(() => {
    const listener = (event: MessageEvent) => {
      if (event.source !== iframeRef.current?.contentWindow || event.data?.token !== bridgeToken) return;
      if (event.data.type === "tqa:proto-controls") setControls(parseControls(event.data.controls));
      else if (event.data.type === "tqa:preview-ready") {
        iframeRef.current?.contentWindow?.postMessage({ type: "tqa:proto-request", token: bridgeToken }, "*");
      }
    };
    window.addEventListener("message", listener);
    iframeRef.current?.contentWindow?.postMessage({ type: "tqa:proto-request", token: bridgeToken }, "*");
    return () => window.removeEventListener("message", listener);
  }, [bridgeToken, iframeRef]);

  const send = useCallback((command: PreviewCommand) => {
    const transfer = command.action === "dotter-upload" ? [command.buffer] : [];
    iframeRef.current?.contentWindow?.postMessage({ type: "tqa:proto-command", token: bridgeToken, ...command }, "*", transfer);
  }, [bridgeToken, iframeRef]);

  return { controls, send };
}
