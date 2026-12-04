// Fail fast on artwork FFmpeg cannot decode. The render loops still images
// with `-loop 1`; an undecodable image there makes FFmpeg retry forever
// without producing a frame, so every raster input is decoded once first.
import { basename } from "node:path";

export function imageDecodeArgs(file) {
  return ["-hide_banner", "-nostdin", "-v", "error", "-xerror", "-i", file, "-frames:v", "1", "-f", "null", "-"];
}

function describeInput(input) {
  const layerName = input.layer?.name ? ` (layer "${input.layer.name}")` : "";
  return `${basename(input.file)}${layerName}`;
}

/**
 * Decode one frame of each distinct image input. Rejects with every
 * unreadable file named, so the designer can repair the export in one pass.
 */
export async function verifyImageInputs(inputs, { run, signal }) {
  const unreadable = [];
  const checked = new Set();
  for (const input of inputs) {
    if (input.kind !== "image" || checked.has(input.file)) continue;
    checked.add(input.file);
    try {
      await run("ffmpeg", imageDecodeArgs(input.file), { signal });
    } catch (error) {
      if (signal?.aborted) throw error;
      unreadable.push(describeInput(input));
    }
  }
  if (unreadable.length) {
    throw new Error(`The package contains artwork that cannot be decoded: ${unreadable.join(", ")}. Re-export these images from Photoshop and upload the package again.`);
  }
}
