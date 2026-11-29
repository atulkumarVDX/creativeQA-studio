export function setPreviewPlaybackActive(frame: HTMLIFrameElement | null, active: boolean, token: string) {
  frame?.contentWindow?.postMessage({ type: "tqa:set-playback-active", token, active }, "*");
}
