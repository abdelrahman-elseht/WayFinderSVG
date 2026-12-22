// Owns: the structural-similarity score the quality gate uses (luma, 8x8 blocks, mean over blocks). Pure, no DOM: works on anything shaped like ImageData.
// Ported from NexTapCodex release/staging (0268f0a) workers/phase1-foundation/src/browser-media/compress-for-upload.ts (structuralSimilarity).
export type Pixels = { width: number; height: number; data: ArrayLike<number> };

/** `detailOnly` leaves out the blocks that are the same flat colour in both: a logo is mostly background, and those perfect blocks would hide damage to the mark itself. */
export function structuralSimilarity(a: Pixels, b: Pixels, detailOnly = false): number {
  if (a.width !== b.width || a.height !== b.height) throw new Error('SSIM inputs must have matching dimensions.');
  let total = 0; let windows = 0;
  for (let top = 0; top < a.height; top += 8) for (let left = 0; left < a.width; left += 8) {
    const width = Math.min(8, a.width - left); const height = Math.min(8, a.height - top); const count = width * height;
    let meanA = 0; let meanB = 0;
    for (let y = top; y < top + height; y += 1) for (let x = left; x < left + width; x += 1) {
      const index = (y * a.width + x) * 4;
      meanA += 0.2126 * a.data[index]! + 0.7152 * a.data[index + 1]! + 0.0722 * a.data[index + 2]!;
      meanB += 0.2126 * b.data[index]! + 0.7152 * b.data[index + 1]! + 0.0722 * b.data[index + 2]!;
    }
    meanA /= count; meanB /= count;
    let varianceA = 0; let varianceB = 0; let covariance = 0;
    for (let y = top; y < top + height; y += 1) for (let x = left; x < left + width; x += 1) {
      const index = (y * a.width + x) * 4;
      const va = 0.2126 * a.data[index]! + 0.7152 * a.data[index + 1]! + 0.0722 * a.data[index + 2]!;
      const vb = 0.2126 * b.data[index]! + 0.7152 * b.data[index + 1]! + 0.0722 * b.data[index + 2]!;
      varianceA += (va - meanA) ** 2; varianceB += (vb - meanB) ** 2; covariance += (va - meanA) * (vb - meanB);
    }
    if (detailOnly && varianceA < count && varianceB < count && Math.abs(meanA - meanB) < 2) continue;
    const divisor = Math.max(1, count - 1); varianceA /= divisor; varianceB /= divisor; covariance /= divisor;
    total += ((2 * meanA * meanB + 6.5025) * (2 * covariance + 58.5225)) / ((meanA ** 2 + meanB ** 2 + 6.5025) * (varianceA + varianceB + 58.5225)); windows += 1;
  }
  return windows ? total / windows : 1;
}

/** The same score on two planes of luma, one byte a pixel: what the video search compares, thousands of times. */
export function lumaSimilarity(a: ArrayLike<number>, b: ArrayLike<number>, width: number, height: number): number {
  let total = 0; let windows = 0;
  for (let top = 0; top < height; top += 8) for (let left = 0; left < width; left += 8) {
    const w = Math.min(8, width - left); const h = Math.min(8, height - top); const count = w * h;
    let sumA = 0; let sumB = 0; let squareA = 0; let squareB = 0; let product = 0;
    for (let y = top; y < top + h; y += 1) for (let index = y * width + left, end = index + w; index < end; index += 1) {
      const x = a[index]!; const z = b[index]!;
      sumA += x; sumB += z; squareA += x * x; squareB += z * z; product += x * z;
    }
    const meanA = sumA / count; const meanB = sumB / count; const divisor = Math.max(1, count - 1);
    const varianceA = (squareA - sumA * meanA) / divisor; const varianceB = (squareB - sumB * meanB) / divisor; const covariance = (product - sumA * meanB) / divisor;
    total += ((2 * meanA * meanB + 6.5025) * (2 * covariance + 58.5225)) / ((meanA ** 2 + meanB ** 2 + 6.5025) * (varianceA + varianceB + 58.5225)); windows += 1;
  }
  return windows ? total / windows : 1;
}

/** The picture as it looks on a flat background of one grey level: colour x alpha + shade x (1 - alpha). */
function flatten(picture: Pixels, shade: number): Pixels {
  const { data, width, height } = picture; const flat = new Uint8ClampedArray(width * height * 4);
  for (let index = 0; index < flat.length; index += 4) {
    const alpha = data[index + 3]! / 255; const rest = shade * (1 - alpha);
    flat[index] = data[index]! * alpha + rest; flat[index + 1] = data[index + 1]! * alpha + rest; flat[index + 2] = data[index + 2]! * alpha + rest; flat[index + 3] = 255;
  }
  return { width, height, data: flat };
}

/**
 * The score of a picture with transparency: the worse of its scores on white and on black. The plain score reads colour only, so a black logo on a
 * transparent background would score 1 even if its shape were lost.
 */
export const transparentSimilarity = (a: Pixels, b: Pixels): number => Math.min(...[255, 0].map(shade => structuralSimilarity(flatten(a, shade), flatten(b, shade), true)));
