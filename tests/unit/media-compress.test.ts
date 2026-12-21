import { describe, expect, it } from 'vitest';
import { AVIF_OPTIONS, AVIF_QUALITY_MAX, AVIF_QUALITY_MIN, IMAGE_BYTE_BUDGET, IMAGE_MAX_SIDE, POSTER_BYTE_BUDGET, POSTER_MAX_SIDE, byteBudgetFor, maxSideFor } from '../../apps/web/lib/media-compress/constants';
import { compressingLine, encodeWithFallback, fitLongestSide, fitVideoSize, formatBytes, keepCompressed, maxSearchSteps, outputFrameRate, searchQuality, uploadedLine, type CompressionOutcome } from '../../apps/web/lib/media-compress/plan';

// A fake encoder: size grows linearly with quality, so the highest quality within a budget is known exactly.
const linear = (bytesPerQuality: number) => {
  const calls: number[] = [];
  return { calls, encode: async (quality: number) => { calls.push(quality); return { size: quality * bytesPerQuality, data: `q${quality}` }; } };
};

describe('media compression constants', () => {
  it('uses the Compression app AVIF settings and the documented caps and budgets', () => {
    expect(AVIF_OPTIONS).toEqual({ speed: 6, qualityAlpha: -1, bitDepth: 8, subsample: 2, enableSharpYUV: true });
    expect([IMAGE_MAX_SIDE, POSTER_MAX_SIDE]).toEqual([1600, 1280]);
    expect([IMAGE_BYTE_BUDGET, POSTER_BYTE_BUDGET]).toEqual([120 * 1024, 80 * 1024]);
    expect(maxSideFor('image')).toBe(1600); expect(maxSideFor('poster')).toBe(1280);
    expect(byteBudgetFor('image')).toBe(122880); expect(byteBudgetFor('poster')).toBe(81920);
    expect(AVIF_QUALITY_MIN).toBeGreaterThan(0); expect(AVIF_QUALITY_MAX).toBeGreaterThan(AVIF_QUALITY_MIN);
  });
});

describe('dimension cap math', () => {
  it('downscales the longest side to the cap, keeps aspect ratio, and never upscales', () => {
    expect(fitLongestSide(4000, 3000, 1600)).toEqual({ width: 1600, height: 1200, scaled: true });
    expect(fitLongestSide(3000, 4000, 1600)).toEqual({ width: 1200, height: 1600, scaled: true });
    expect(fitLongestSide(800, 600, 1600)).toEqual({ width: 800, height: 600, scaled: false });
    expect(fitLongestSide(1600, 900, 1600)).toEqual({ width: 1600, height: 900, scaled: false });
    expect(fitLongestSide(10000, 3, 1600)).toEqual({ width: 1600, height: 1, scaled: true });
  });
  it('rejects an image without pixels', () => {
    expect(() => fitLongestSide(0, 10, 1600)).toThrow();
  });
  it('fits video in 1280x720 (720x1280 portrait) with even sides and never upscales', () => {
    expect(fitVideoSize(3840, 2160)).toEqual({ width: 1280, height: 720, scaled: true });
    expect(fitVideoSize(1920, 1080)).toEqual({ width: 1280, height: 720, scaled: true });
    expect(fitVideoSize(1080, 1920)).toEqual({ width: 720, height: 1280, scaled: true });
    expect(fitVideoSize(640, 360)).toEqual({ width: 640, height: 360, scaled: false });
    expect(fitVideoSize(641, 361)).toEqual({ width: 642, height: 362, scaled: false });
    const odd = fitVideoSize(1921, 1081);
    expect(odd.width % 2).toBe(0); expect(odd.height % 2).toBe(0); expect(odd.width).toBeLessThanOrEqual(1280); expect(odd.height).toBeLessThanOrEqual(720);
  });
  it('caps the frame rate at 30 and defaults to 30 when unknown', () => {
    expect(outputFrameRate(60)).toBe(30); expect(outputFrameRate(24)).toBe(24); expect(outputFrameRate(null)).toBe(30); expect(outputFrameRate(Infinity)).toBe(30); expect(outputFrameRate(0)).toBe(30);
  });
});

describe('quality search', () => {
  it('finds the highest quality within the byte budget with a binary search', async () => {
    const fake = linear(1000);
    const result = await searchQuality(fake.encode, { budget: 57_500, min: 30, max: 80 });
    expect(result).toMatchObject({ quality: 57, size: 57_000, data: 'q57', withinBudget: true });
    expect(result.encodes).toBeLessThanOrEqual(maxSearchSteps(30, 80));
    expect(new Set(fake.calls).size).toBe(fake.calls.length); // no quality is encoded twice
  });
  it('returns the maximum quality when even that fits, and does so cheaply', async () => {
    const result = await searchQuality(linear(1).encode, { budget: 1_000_000, min: 30, max: 80 });
    expect(result).toMatchObject({ quality: 80, withinBudget: true });
  });
  it('falls back to the quality floor (never lower) and flags it when nothing fits the budget', async () => {
    const fake = linear(100_000);
    const result = await searchQuality(fake.encode, { budget: 10, min: 30, max: 80 });
    expect(result).toMatchObject({ quality: 30, withinBudget: false, data: 'q30' });
    expect(Math.min(...fake.calls)).toBeGreaterThanOrEqual(30);
  });
  it('reports a step for each real encode and rejects an inverted range', async () => {
    const steps: number[] = [];
    await searchQuality(linear(1000).encode, { budget: 50_000, min: 30, max: 80, onStep: done => steps.push(done) });
    expect(steps).toEqual(steps.map((_, index) => index + 1));
    await expect(searchQuality(linear(1).encode, { budget: 1, min: 50, max: 40 })).rejects.toThrow();
  });
});

describe('keeping the original', () => {
  it('keeps the compressed file only when it is strictly smaller', () => {
    expect(keepCompressed(1000, 999)).toBe(true);
    expect(keepCompressed(1000, 1000)).toBe(false);
    expect(keepCompressed(1000, 1500)).toBe(false);
    expect(keepCompressed(1000, 0)).toBe(false);
    expect(keepCompressed(1000, null)).toBe(false);
  });
});

describe('encoder fallback', () => {
  it('uses the first encoder that returns a result and records failures of the earlier ones', async () => {
    const outcome = await encodeWithFallback([
      { name: 'AVIF', run: async () => { throw new Error('wasm failed to load'); } },
      { name: 'WebP', run: async () => 'webp-bytes' },
    ]);
    expect(outcome).toEqual({ result: 'webp-bytes', used: 'WebP', failures: [{ name: 'AVIF', reason: 'wasm failed to load' }] });
  });
  it('treats null as unavailable, and returns no result when every encoder fails', async () => {
    expect((await encodeWithFallback([{ name: 'AVIF', run: async () => 'avif' }, { name: 'WebP', run: async () => { throw new Error('never run'); } }])).used).toBe('AVIF');
    const none = await encodeWithFallback<string>([{ name: 'AVIF', run: async () => null }, { name: 'WebP', run: async () => { throw new Error('no webp'); } }]);
    expect(none.result).toBeNull(); expect(none.used).toBeNull();
    expect(none.failures).toEqual([{ name: 'AVIF', reason: 'unavailable' }, { name: 'WebP', reason: 'no webp' }]);
  });
});

describe('status text', () => {
  const base: CompressionOutcome = { file: new File(['x'], 'a.avif'), compressed: true, originalBytes: 3.4 * 1024 * 1024, outputBytes: 96 * 1024, format: 'AVIF', width: 1600, height: 900, notes: [], durationMs: 1 };
  it('formats bytes, progress and the uploaded line', () => {
    expect(formatBytes(3.4 * 1024 * 1024)).toBe('3.4 MB'); expect(formatBytes(96 * 1024)).toBe('96 KB'); expect(formatBytes(512)).toBe('512 B');
    expect(compressingLine(41.6)).toBe('Compressing… 42% / جارٍ الضغط… 42٪');
    expect(compressingLine(250)).toContain('100%');
    expect(uploadedLine(base)).toContain('Uploaded: 3.4 MB → 96 KB (AVIF, 1600×900)');
  });
  it('says plainly when the original is uploaded and why', () => {
    const line = uploadedLine({ ...base, compressed: false, outputBytes: base.originalBytes, format: 'MP4', width: undefined, height: undefined, notes: ['this browser has no WebCodecs video support'] });
    expect(line).toContain('Uploaded original'); expect(line).toContain('not compressed'); expect(line).toContain('no WebCodecs');
  });
});
