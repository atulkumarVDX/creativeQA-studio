// Still artwork (PNG/JPEG layers) is decoded once and repeated inside the
// filter graph. The image demuxer's `-loop 1` re-reads and re-decodes the file
// for every output frame, which for a 270 s render means ~8,000 full decodes
// per layer (D150). The `loop` filter repeats the single decoded frame, and
// `fps` + `trim` give it the same frame rate, timestamps and length that
// `-loop 1 -framerate <fps> -t <duration>` produced, so the graph and the
// rendered pixels are unchanged.

/** FFmpeg input arguments for one still image: a single decode, no demuxer loop. */
export function stillInputArgs(file, decoderArgs = []) {
  return [...decoderArgs, "-i", file];
}

function inputLabelPattern(index) {
  return new RegExp(`\\[${index}:v\\]`, "g");
}

/**
 * Rewrite a filter graph so each still input is looped by a filter instead of
 * the demuxer. Every `[index:v]` reference is replaced by a looped copy; an
 * input referenced more than once is split so each consumer keeps its own pad.
 *
 * @param {string} graph `;`-joined filter graph that reads still inputs as `[index:v]`.
 * @param {number[]} stillIndexes FFmpeg input indexes that are still images.
 * @param {{ frameRate: string, duration: number }} timing Output frame rate and length.
 */
export function loopStillInputs(graph, stillIndexes, { frameRate, duration }) {
  const sources = [];
  let rewritten = graph;
  for (const index of stillIndexes) {
    const pattern = inputLabelPattern(index);
    const uses = rewritten.match(pattern)?.length ?? 0;
    if (!uses) continue;
    const labels = Array.from({ length: uses }, (_, use) => `[loopedStill${index}_${use}]`);
    let next = 0;
    rewritten = rewritten.replace(pattern, () => labels[next++]);
    const fanOut = uses > 1 ? `,split=${uses}` : "";
    sources.push(`[${index}:v]loop=loop=-1:size=1,fps=${frameRate},trim=duration=${duration}${fanOut}${labels.join("")}`);
  }
  return [...sources, rewritten].join(";");
}
