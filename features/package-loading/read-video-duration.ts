const VIDEO_DURATION_TIMEOUT_MS = 10_000;

function videoMimeType(fileName: string) {
  const extension = fileName.toLowerCase().split(".").pop();
  if (extension === "webm") return "video/webm";
  if (extension === "mov") return "video/quicktime";
  return "video/mp4";
}

export function readVideoDuration(bytes: Uint8Array, fileName: string): Promise<number | undefined> {
  const video = document.createElement("video");
  const url = URL.createObjectURL(new Blob([new Uint8Array(bytes)], { type: videoMimeType(fileName) }));
  video.preload = "metadata";

  return new Promise(resolve => {
    let settled = false;
    const finish = (duration?: number) => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timeout);
      video.removeEventListener("loadedmetadata", onMetadata);
      video.removeEventListener("error", onError);
      video.removeAttribute("src");
      video.load();
      URL.revokeObjectURL(url);
      resolve(typeof duration === "number" && Number.isFinite(duration) && duration > 0 ? duration : undefined);
    };
    const onMetadata = () => finish(video.duration);
    const onError = () => finish();
    const timeout = window.setTimeout(onError, VIDEO_DURATION_TIMEOUT_MS);

    video.addEventListener("loadedmetadata", onMetadata, { once: true });
    video.addEventListener("error", onError, { once: true });
    video.src = url;
  });
}
