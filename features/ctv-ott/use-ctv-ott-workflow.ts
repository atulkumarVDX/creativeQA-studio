import { useEffect, useRef, useState, type MutableRefObject } from "react";
import { ctvOttRenderErrorMessage, renderCtvOttVideos, type CtvOttFormat, type CtvOttVideos } from "@/features/ctv-ott/render-package";

export type CtvOttStatus = "idle" | "rendering" | "ready" | "error" | "missing" | "cancelled";

type CtvOttWorkflowOptions = {
  generationRequestRef: MutableRefObject<string>;
};

export function useCtvOttWorkflow({ generationRequestRef }: CtvOttWorkflowOptions) {
  const [formats, setFormats] = useState<CtvOttFormat[]>([]);
  const [videos, setVideos] = useState<CtvOttVideos>({});
  const [status, setStatus] = useState<CtvOttStatus>("idle");
  const [error, setError] = useState("");
  const objectUrlsRef = useRef<string[]>([]);
  // The renderer runs one render at a time, so a superseded package's render is
  // cancelled rather than left to block the next one.
  const renderAbortRef = useRef<AbortController | null>(null);

  const cancelRender = () => {
    renderAbortRef.current?.abort();
    renderAbortRef.current = null;
  };

  const clearVideos = () => {
    objectUrlsRef.current.forEach(url => URL.revokeObjectURL(url));
    objectUrlsRef.current = [];
    setVideos({});
  };

  const beginPackage = () => {
    cancelRender();
    clearVideos();
    setFormats([]);
    setStatus("idle");
    setError("");
  };

  const renderPackage = async (file: File, nextFormats: CtvOttFormat[], requestId: string) => {
    cancelRender();
    clearVideos();
    setFormats(nextFormats);
    setError("");
    if (!nextFormats.length) {
      setStatus("missing");
      setError("No supported CTV/OTT artboard was found in this package.");
      return;
    }

    setStatus("rendering");
    const controller = new AbortController();
    renderAbortRef.current = controller;
    try {
      const nextVideos = await renderCtvOttVideos(file, nextFormats, controller.signal);
      if (requestId !== generationRequestRef.current) {
        Object.values(nextVideos).forEach(url => { if (url) URL.revokeObjectURL(url); });
        return;
      }
      objectUrlsRef.current = Object.values(nextVideos).filter((url): url is string => Boolean(url));
      setVideos(nextVideos);
      setStatus("ready");
    } catch (cause) {
      if (requestId !== generationRequestRef.current || controller.signal.aborted) return;
      setStatus("error");
      setError(ctvOttRenderErrorMessage(cause));
    }
  };

  /** Stop the render the reviewer no longer wants; Render again starts it over. */
  const cancel = () => {
    if (status !== "rendering") return;
    cancelRender();
    setStatus("cancelled");
    setError("");
  };

  const retry = (file: File | null) => {
    if ((status !== "error" && status !== "cancelled") || !file || !formats.length) return;
    void renderPackage(file, formats, generationRequestRef.current);
  };

  useEffect(() => () => {
    renderAbortRef.current?.abort();
    objectUrlsRef.current.forEach(url => URL.revokeObjectURL(url));
  }, []);

  return { formats, videos, status, error, beginPackage, renderPackage, retry, cancel };
}
