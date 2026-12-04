/**
 * Hands the package opened in Studio to the embedded Main Unit preview.
 *
 * A postMessage sent before the preview's bridge listener exists is dropped
 * silently, so a single fire-and-forget send can leave Main Unit on the
 * preview's own "Choose ZIP package" screen. Delivery therefore waits for the
 * bridge's readiness handshake and repeats once for every new preview
 * document (first load or any reload), never twice for the same document.
 */
type PreviewPackage = {
  key: string;
  file: File;
  /** Bytes already read by Studio; used once, then re-read from the file. */
  buffer: ArrayBuffer | null;
};

type DeliveryOptions = {
  bridgeToken: string;
  getFrame: () => HTMLIFrameElement | null;
  onError: (message: string) => void;
};

export function createPreviewPackageDelivery({ bridgeToken, getFrame, onError }: DeliveryOptions) {
  let current: PreviewPackage | null = null;
  let readyDocument = "";
  let deliveredTo = "";

  async function deliver() {
    const target = readyDocument;
    const pkg = current;
    if (!pkg || !target) return;
    const delivery = `${target}\n${pkg.key}`;
    if (deliveredTo === delivery) return;
    deliveredTo = delivery;
    try {
      let buffer = pkg.buffer;
      pkg.buffer = null;
      if (!buffer) buffer = await pkg.file.arrayBuffer();
      // A newer package or preview document takes over its own delivery.
      if (current !== pkg || readyDocument !== target) return;
      // Construct the File and input event inside the preview's own realm.
      // Direct foreign-realm file/event assignment can silently miss its handler.
      getFrame()?.contentWindow?.postMessage({
        type: "tqa:load-package",
        token: bridgeToken,
        name: pkg.file.name,
        mimeType: pkg.file.type,
        buffer,
      }, "*", [buffer]);
    } catch (cause) {
      if (deliveredTo === delivery) deliveredTo = "";
      onError(`Main Unit could not open the package: ${cause instanceof Error ? cause.message : String(cause)}`);
    }
  }

  return {
    /** Forget the previous package while a replacement is being analysed. */
    clear() {
      current = null;
    },
    setPackage(key: string, file: File, buffer: ArrayBuffer | null) {
      current = { key, file, buffer };
      void deliver();
    },
    /** Called for every readiness handshake; each preview document has its own id. */
    previewReady(documentId: unknown) {
      readyDocument = typeof documentId === "string" && documentId ? documentId : "unidentified";
      void deliver();
    },
  };
}

export type PreviewPackageDelivery = ReturnType<typeof createPreviewPackageDelivery>;