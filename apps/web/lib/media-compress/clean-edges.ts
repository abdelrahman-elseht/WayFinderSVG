// Owns: removing the colour rounding noise of semi-transparent edge pixels before a logo is encoded. A canvas stores pixels premultiplied by their alpha, so
// reading them back gives edge pixels whose colour wobbles around the mark's own colour; that noise is invisible but costs AVIF about half the file. Pure, no DOM.
// Does not own: decoding or drawing the logo (logo.ts), encoding (avif-worker.ts) or the score (ssim.ts), which still judges against the uncleaned pixels.

/** The most one colour channel of one pixel may visibly move: |difference| x alpha / 255, in 8-bit levels. */
const MAX_SHIFT = 2;

/**
 * A cleaned copy of RGBA pixels. Breadth first from the fully opaque pixels over the 4 neighbours, a pixel takes the colour of the neighbour that reaches it
 * when that moves no visible colour by more than MAX_SHIFT levels, else it keeps its own and passes that on. Alpha is never changed; fully transparent pixels
 * always take the neighbour's colour. Without any opaque pixel nothing changes. Linear time: every pixel is queued once.
 */
export function cleanEdges(pixels: Uint8ClampedArray, width: number, height: number): Uint8ClampedArray<ArrayBuffer> {
  const out = new Uint8ClampedArray(pixels); const count = width * height;
  const queue = new Int32Array(count); const seen = new Uint8Array(count);
  let end = 0;
  for (let index = 0; index < count; index += 1) if (out[index * 4 + 3] === 255) { seen[index] = 1; queue[end++] = index; }
  const visit = (from: number, to: number) => {
    if (seen[to]) return;
    seen[to] = 1; queue[end++] = to;
    const source = from * 4; const target = to * 4; const alpha = out[target + 3]!;
    for (let channel = 0; channel < 3; channel += 1) if (Math.abs(out[target + channel]! - out[source + channel]!) * alpha > MAX_SHIFT * 255) return;
    out.copyWithin(target, source, source + 3);
  };
  for (let next = 0; next < end; next += 1) {
    const index = queue[next]!; const x = index % width;
    if (x > 0) visit(index, index - 1);
    if (x < width - 1) visit(index, index + 1);
    if (index >= width) visit(index, index - width);
    if (index + width < count) visit(index, index + width);
  }
  return out;
}
