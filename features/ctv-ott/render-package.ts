export type CtvOttFormat = "ctv" | "ott";
export type CtvOttVideos = Partial<Record<CtvOttFormat, string>>;

const RENDERER_BASE = "/api/ctv-ott";
const HEALTH_TIMEOUT_MS = 15_000;
const RENDER_TIMEOUT_MS = 10 * 60 * 1000;

type RenderErrorResponse = { error?: unknown };

function timeoutError(message: string) {
  const error = new Error(message);
  error.name = "TimeoutError";
  return error;
}

function errorFromResponse(body: unknown) {
  if (body && typeof body === "object" && "error" in body) {
    const error = (body as RenderErrorResponse).error;
    if (typeof error === "string" && error.trim()) return error;
  }
  return "the package did not contain the required CTV/OTT assets.";
}

/** Render one format, bounded by its own 10-minute deadline and the caller's cancellation. */
async function renderFormat(file: File, format: CtvOttFormat, cancel?: AbortSignal): Promise<Blob> {
  const renderController = new AbortController();
  const renderTimeout = setTimeout(() => {
    renderController.abort(timeoutError("CTV/OTT preview did not finish within 10 minutes. The render was stopped; try again or contact the AdEx team."));
  }, RENDER_TIMEOUT_MS);
  try {
    const response = await fetch(`${RENDERER_BASE}/render?format=${format}`, {
      method: "POST",
      headers: { "Content-Type": "application/zip", "X-Package-Name": file.name },
      body: file,
      signal: cancel ? AbortSignal.any([cancel, renderController.signal]) : renderController.signal,
    });
    if (!response.ok) {
      const body = await response.json().catch(() => ({}));
      throw new Error(`${format.toUpperCase()} render failed: ${errorFromResponse(body)}`);
    }
    return await response.blob();
  } catch (cause) {
    const reason = renderController.signal.reason;
    if (renderController.signal.aborted && reason instanceof Error && reason.name === "TimeoutError") throw reason;
    throw cause;
  } finally {
    clearTimeout(renderTimeout);
  }
}

/** `cancel` stops the in-flight render (for example when another package replaces this one). */
export async function renderCtvOttVideos(file: File, formats: readonly CtvOttFormat[], cancel?: AbortSignal): Promise<CtvOttVideos> {
  const healthController = new AbortController();
  const healthTimeout = setTimeout(() => healthController.abort(), HEALTH_TIMEOUT_MS);
  let health: Response;
  try {
    health = await fetch(`${RENDERER_BASE}/health`, {
      cache: "no-store",
      signal: healthController.signal,
    });
  } catch (cause) {
    if (healthController.signal.aborted) {
      throw new Error("The local FFmpeg renderer did not respond within 15 seconds. Start QA Studio with npm run dev, then reopen the package.");
    }
    throw cause;
  } finally {
    clearTimeout(healthTimeout);
  }
  if (!health.ok) throw new Error("The local FFmpeg renderer is unavailable.");

  // One format at a time: the renderer admits a single local render (D149), and
  // two parallel encodes would double the CPU load the render budget limits (D150).
  const rendered: Array<readonly [CtvOttFormat, Blob]> = [];
  for (const format of formats) {
    cancel?.throwIfAborted();
    rendered.push([format, await renderFormat(file, format, cancel)]);
  }

  const objectUrls: string[] = [];
  try {
    const videos = rendered.map(([format, blob]) => {
      const url = URL.createObjectURL(blob);
      objectUrls.push(url);
      return [format, url] as const;
    });
    return Object.fromEntries(videos) as CtvOttVideos;
  } catch (error) {
    objectUrls.forEach(url => URL.revokeObjectURL(url));
    throw error;
  }
}

export function ctvOttRenderErrorMessage(cause: unknown) {
  if (cause instanceof Error && cause.name === "TimeoutError") return cause.message;
  return cause instanceof TypeError || /NetworkError|Failed to fetch/i.test(String(cause))
    ? "The local FFmpeg renderer is unavailable. Start QA Studio with npm run dev, then reopen the package."
    : cause instanceof Error ? cause.message : String(cause);
}
