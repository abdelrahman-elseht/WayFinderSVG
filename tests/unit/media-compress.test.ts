import { describe, expect, it } from 'vitest';
import { AVIF_GRID, AVIF_OPTIONS, AVIF_RESCUE_SPEED, AVIF_SPEED, IMAGE_SLOT, POSTER_SLOT, SSIM_FLOOR, slotFor } from '../../apps/web/lib/media-compress/constants';
import { compressingLine, encodeWithFallback, fitSlot, fitVideoSize, formatBytes, keepCompressed, outputFrameRate, selectRendition, uploadedLine, type Candidate, type CompressionOutcome, type Stages } from '../../apps/web/lib/media-compress/plan';
import { structuralSimilarity } from '../../apps/web/lib/media-compress/ssim';

describe('media compression constants', () => {
  it('uses the NexTap quality model: SSIM floor (0.96 here, NexTap 0.95), 4:2:0, SSIM tune, sharp YUV, 8 bit, speed 6 (rescue 5)', () => {
    expect(SSIM_FLOOR).toBe(0.96); // NexTap uses 0.95; WayFinder spends the ~30 KB target on quality (see constants.ts)
    expect(AVIF_OPTIONS).toEqual({ qualityAlpha: -1, bitDepth: 8, subsample: 1, enableSharpYUV: true, tune: 2 });
    expect([AVIF_SPEED, AVIF_RESCUE_SPEED]).toEqual([6, 5]);
    expect(AVIF_GRID.start).toBeGreaterThanOrEqual(AVIF_GRID.min); expect(AVIF_GRID.start).toBeLessThanOrEqual(AVIF_GRID.max);
    expect((AVIF_GRID.start - AVIF_GRID.min) % AVIF_GRID.step).toBe(0); // the start level must be a grid level
  });
  it('sizes the slots from the measured kiosk boxes, with a rescue cap above the cap', () => {
    // 1.5 x the floating card hero at the maximum zoom 2.4 (320 x 196 x 2.4 = 768 x 470); sign-language player box 712 x 400 (16:9)
    expect([IMAGE_SLOT.width, IMAGE_SLOT.height]).toEqual([1152, 705]);
    expect(IMAGE_SLOT.width).toBeGreaterThanOrEqual(768 * 1.5);
    expect(POSTER_SLOT.width / POSTER_SLOT.height).toBeCloseTo(16 / 9, 2);
    for (const slot of [IMAGE_SLOT, POSTER_SLOT]) { expect(slot.rescueCap).toBeGreaterThan(slot.cap); expect(slot.cap).toBeLessThanOrEqual(64 * 1024); expect(slot.longSide).toBeGreaterThanOrEqual(Math.max(slot.width, slot.height)); }
    expect(slotFor('image')).toBe(IMAGE_SLOT); expect(slotFor('poster')).toBe(POSTER_SLOT);
  });
});

describe('slot size math', () => {
  const slot = { width: 768, height: 470, longSide: 960, cap: 1, rescueCap: 2 };
  it('scales to just cover the slot box, keeps the aspect ratio, never crops', () => {
    expect(fitSlot(1280, 960, slot)).toEqual({ width: 768, height: 576, scaled: true }); // 4:3, width-limited
    expect(fitSlot(4000, 3000, slot)).toEqual({ width: 768, height: 576, scaled: true });
    expect(fitSlot(1920, 1080, slot)).toEqual({ width: 836, height: 470, scaled: true }); // 16:9 needs 470 high to cover the box
    expect(fitSlot(3000, 2000, slot)).toEqual({ width: 768, height: 512, scaled: true });
  });
  it('bounds a tall portrait photo by the long side (the hero shows a landscape slice of it)', () => {
    expect(fitSlot(960, 1280, slot)).toEqual({ width: 720, height: 960, scaled: true });
    expect(fitSlot(3000, 4000, slot)).toEqual({ width: 720, height: 960, scaled: true });
    expect(fitSlot(1080, 1920, slot)).toEqual({ width: 540, height: 960, scaled: true });
  });
  it('never upscales a small picture and keeps sides >= 1', () => {
    expect(fitSlot(400, 300, slot)).toEqual({ width: 400, height: 300, scaled: false });
    expect(fitSlot(768, 470, slot)).toEqual({ width: 768, height: 470, scaled: false });
    expect(fitSlot(10000, 3, slot).height).toBeGreaterThanOrEqual(1);
  });
  it('fits a 16:9 poster to the dialog player box', () => {
    expect(fitSlot(1280, 720, POSTER_SLOT)).toEqual({ width: 960, height: 540, scaled: true });
    expect(fitSlot(800, 450, POSTER_SLOT)).toEqual({ width: 800, height: 450, scaled: false });
    expect(fitSlot(640, 360, POSTER_SLOT)).toEqual({ width: 640, height: 360, scaled: false });
  });
  it('rejects an image without pixels', () => {
    expect(() => fitSlot(0, 10, slot)).toThrow();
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

describe('fallback ladder (selectRendition)', () => {
  const candidate = (stage: Candidate<string>['stage'], format: 'AVIF' | 'WebP', degraded = false): Candidate<string> => ({ value: stage, bytes: 100, quality: 50, ssim: degraded ? 0.9 : 0.96, format, stage, degraded });
  const stages = (over: Partial<Record<keyof Stages<string>, () => Promise<Candidate<string> | undefined>>> = {}, calls: string[] = []): Stages<string> => {
    const make = (name: keyof Stages<string>, result: Candidate<string> | undefined) => async () => { calls.push(name); return result; };
    return { primary: make('primary', undefined), webp: make('webp', undefined), rescue: make('rescue', undefined), lastResort: make('lastResort', undefined), webpLastResort: make('webpLastResort', undefined), ...over };
  };
  it('takes the first stage that finds a file and runs nothing after it', async () => {
    const calls: string[] = [];
    const outcome = await selectRendition(stages({ primary: async () => { calls.push('primary'); return candidate('primary', 'AVIF'); } }, calls));
    expect(outcome.candidate?.stage).toBe('primary'); expect(calls).toEqual(['primary']);
  });
  it('tries WebP (same gate) before the AVIF rescue cap, then the rescue, then the last resort', async () => {
    const calls: string[] = [];
    expect((await selectRendition(stages({ webp: async () => { calls.push('webp'); return candidate('webp', 'WebP'); } }, calls))).candidate?.stage).toBe('webp');
    expect(calls).toEqual(['primary', 'webp']);
    calls.length = 0;
    expect((await selectRendition(stages({ rescue: async () => { calls.push('rescue'); return candidate('rescue', 'AVIF', true); } }, calls))).candidate?.degraded).toBe(true);
    expect(calls).toEqual(['primary', 'webp', 'rescue']);
    calls.length = 0;
    expect((await selectRendition(stages({ lastResort: async () => { calls.push('lastResort'); return candidate('last-resort', 'AVIF', true); } }, calls))).candidate?.stage).toBe('last-resort');
    expect(calls).toEqual(['primary', 'webp', 'rescue', 'lastResort']);
  });
  it('records a stage that throws and carries on; with no AVIF at all it ends on the WebP last resort', async () => {
    const wasm = async () => { throw new Error('wasm failed to load'); };
    const outcome = await selectRendition(stages({ primary: wasm, rescue: wasm, lastResort: wasm, webpLastResort: async () => candidate('webp-last-resort', 'WebP', true) }));
    expect(outcome.candidate?.stage).toBe('webp-last-resort');
    expect(outcome.failures.filter(failure => failure.reason === 'wasm failed to load').map(failure => failure.stage)).toEqual(['primary', 'rescue', 'last-resort']);
  });
  it('returns no candidate when every stage fails', async () => {
    const outcome = await selectRendition(stages());
    expect(outcome.candidate).toBeNull(); expect(outcome.failures).toHaveLength(5);
  });
});

describe('structural similarity', () => {
  const picture = (fn: (x: number, y: number) => number, width = 32, height = 24) => { const data = new Uint8ClampedArray(width * height * 4); for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) { const v = fn(x, y); data.set([v, v, v, 255], (y * width + x) * 4); } return { width, height, data }; };
  it('is 1 for identical pictures, lower for a changed one, and rejects different sizes', () => {
    const a = picture((x, y) => (x * 7 + y * 13) % 256);
    expect(structuralSimilarity(a, a)).toBeCloseTo(1, 10);
    expect(structuralSimilarity(a, picture((x, y) => ((x * 7 + y * 13) % 256) ^ 0x30))).toBeLessThan(0.95);
    expect(structuralSimilarity(a, picture((x, y) => Math.min(255, ((x * 7 + y * 13) % 256) + 1)))).toBeGreaterThan(0.99);
    expect(() => structuralSimilarity(a, picture(() => 0, 16, 24))).toThrow();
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
