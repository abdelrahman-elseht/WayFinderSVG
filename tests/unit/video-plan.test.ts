import { describe, expect, it } from 'vitest';
import { bitrateFitting, distortion, fitBox, keepsOriginal, outputFrameRate, pickedFrames, playsEverywhere, predictedBytes, reaches, sampleStarts, scoreOf, searchBitrate, startBitrate, worthReencoding, type Score, type SourceFacts } from '../../apps/web/lib/media-compress/video-plan';
import { VIDEO_BOX, VIDEO_BOX_SMALL, VIDEO_MAX_BYTES, VIDEO_SEARCH_STEPS, VIDEO_TARGET } from '../../apps/web/lib/media-compress/constants';
import { lumaSimilarity, structuralSimilarity } from '../../apps/web/lib/media-compress/ssim';

/** A made-up encoder: quality rises with the bitrate and passes the target from `needs` upward. */
const table = (needs: number, seen: number[] = []) => async (bitrate: number): Promise<Score> => {
  seen.push(bitrate);
  const gap = Math.log2(bitrate / needs) * .004;
  return { mean: VIDEO_TARGET.mean + gap, p5: VIDEO_TARGET.p5 + gap };
};

describe('size box and frame rate', () => {
  it('fits 1080p, turns for portrait, never upscales, keeps even sides', () => {
    expect(fitBox(3840, 2160, VIDEO_BOX)).toEqual({ width: 1920, height: 1080 });
    expect(fitBox(2160, 3840, VIDEO_BOX)).toEqual({ width: 1080, height: 1920 });
    expect(fitBox(640, 360, VIDEO_BOX)).toEqual({ width: 640, height: 360 });
    expect(fitBox(1920, 1080, VIDEO_BOX_SMALL)).toEqual({ width: 1280, height: 720 });
    const odd = fitBox(1921, 1081, VIDEO_BOX); expect(odd.width % 2 + odd.height % 2).toBe(0);
  });
  it('keeps the source frame rate up to 60', () => {
    expect([24, 50, 60, 120, null, 0].map(outputFrameRate)).toEqual([24, 50, 60, 60, 30, 30]);
  });
});

describe('keeping the original picture data', () => {
  const good: SourceFacts = { container: 'mp4', videoCodec: 'avc', codecString: 'avc1.640028', width: 1920, height: 1080, fps: 30, audioCodec: 'aac', bytes: 10_000_000, videoBitrate: 4_500_000 };
  const plays = (change: Partial<SourceFacts>) => playsEverywhere({ ...good, ...change }, VIDEO_BOX, VIDEO_MAX_BYTES);
  const keeps = (change: Partial<SourceFacts>) => keepsOriginal({ ...good, ...change }, VIDEO_BOX, VIDEO_MAX_BYTES);
  it('knows what plays everywhere: plain H.264 and AAC in MP4 inside the limits', () => {
    expect(plays({})).toBe(true);
    expect(plays({ audioCodec: null, codecString: 'avc1.42E01E', width: 1080, height: 1920, fps: 60 })).toBe(true);
    for (const change of [{ container: 'other' }, { videoCodec: 'hevc' }, { codecString: 'avc1.6e0028' /* 10-bit */ }, { codecString: 'avc1.f4001f' /* 4:4:4 */ }, { codecString: null },
      { width: 3840, height: 2160 }, { fps: 120 }, { audioCodec: 'opus' }, { bytes: VIDEO_MAX_BYTES + 1 }]) expect(plays(change), JSON.stringify(change)).toBe(false);
    expect(playsEverywhere(good, VIDEO_BOX_SMALL, VIDEO_MAX_BYTES), 'sign language stays 720p').toBe(false);
  });
  it('keeps it without a search only at a modest bitrate', () => {
    expect(keeps({})).toBe(true);
    // .08 bits a pixel a frame: 4.98 Mbps at 1080p30, 3.98 at 1080p24, 2.2 at 720p30.
    expect([4_900_000, 5_100_000, 17_000_000, 22_000_000].map(videoBitrate => keeps({ videoBitrate }))).toEqual([true, false, false, false]);
    expect(keeps({ fps: 24 })).toBe(false);
    expect(keeps({ width: 1280, height: 720, videoBitrate: 2_100_000 })).toBe(true);
    expect(keeps({ width: 1280, height: 720, videoBitrate: 3_000_000 })).toBe(false);
    expect(keeps({ videoBitrate: null }), 'an unknown bitrate is searched').toBe(false);
  });
  it('replaces it only for a file at least 15% smaller', () => {
    expect([worthReencoding(85, 100), worthReencoding(86, 100), worthReencoding(120, 100)]).toEqual([true, false, false]);
  });
});

describe('samples', () => {
  it('takes the places asked for and the busiest stretch', () => {
    const bytes = Array.from({ length: 1000 }, (_, i) => i >= 600 && i < 636 ? 900 : 100);
    const starts = sampleStarts(bytes, 36, [.12, .5, .82], true);
    expect(starts).toEqual([120, 500, 600, 820]);
  });
  it('never runs off the end and drops samples that overlap', () => {
    expect(sampleStarts(Array(40).fill(1), 36, [.12, .5, .82], true)).toEqual([0]);
    expect(sampleStarts(Array(10).fill(1), 36, [.12, .5, .82], true)).toEqual([0]);
  });
  it('spreads the scored frames over a sample', () => {
    expect(pickedFrames(36, 4)).toEqual([4, 13, 22, 31]);
    expect(pickedFrames(3, 10)).toEqual([0, 1, 2]);
    expect(pickedFrames(48, 4, 12)).toEqual([16, 25, 34, 43]);
    expect(pickedFrames(9, 10, 12), 'a very short video keeps most of its frames').toEqual([3, 4, 5, 6, 7, 8]);
  });
  it('scores by mean and by the worst 5%', () => {
    expect(scoreOf([...Array(19).fill(1), .5])).toEqual({ mean: .975, p5: .5 });
    expect(scoreOf([.9, .99, .99]).p5).toBe(.9);
    expect(reaches({ mean: .99, p5: .97 })).toBe(false);
    expect(reaches({ mean: .985, p5: .98 })).toBe(true);
  });
});

describe('bitrate search', () => {
  it('measures the distance from the target by the worse of the two numbers', () => {
    expect(distortion({ mean: .985, p5: .99 })).toBeCloseTo(1);
    expect(distortion({ mean: .99, p5: .96 })).toBeCloseTo(2);
  });
  /** Film-like: the distortion falls as a power of the bitrate. */
  const curve = (needs: number, slope: number, noise: (i: number) => number = () => 1) => {
    let i = 0;
    return async (bitrate: number): Promise<Score> => { const d = Math.pow(bitrate / needs, slope) * noise(i++); return { mean: 1 - (1 - VIDEO_TARGET.mean) * d, p5: 1 - (1 - VIDEO_TARGET.p5) * d }; };
  };
  it('reads the next bitrate off the line, in far fewer tries than halving', async () => {
    let total = 0;
    for (const needs of [1_500_000, 3_000_000, 4_500_000, 8_000_000, 15_000_000]) for (const slope of [-.3, -.5, -.8]) {
      const found = await searchBitrate(curve(needs, slope), 5_000_000);
      expect(found.reached, `${needs} ${slope}`).toBe(true);
      expect(found.bitrate, `${needs} ${slope}`).toBeGreaterThanOrEqual(needs * .999);
      expect(found.bitrate, `${needs} ${slope}`).toBeLessThanOrEqual(needs * 1.3);
      total += found.encodes;
    }
    expect(total / 15).toBeLessThanOrEqual(3.5);
  });
  it('still ends with a passing bitrate when the numbers jump about', async () => {
    for (const seed of [1, 2, 3, 4, 5]) {
      const tried: { bitrate: number; score: Score }[] = []; const measure = curve(6_000_000, -.4, i => 1 + .12 * Math.sin(i * 7 + seed * 3));
      const found = await searchBitrate(async bitrate => { const score = await measure(bitrate); tried.push({ bitrate, score }); return score; }, 4_000_000);
      expect(found.reached).toBe(true);
      expect(reaches(tried.find(point => point.bitrate === found.bitrate)!.score), 'the chosen one was measured and passed').toBe(true);
      expect(found.encodes).toBeLessThanOrEqual(VIDEO_SEARCH_STEPS);
      expect(new Set(tried.map(point => point.bitrate)).size, 'never the same bitrate twice').toBe(tried.length);
    }
  });
  it('gets out of a flat stretch', async () => {
    const found = await searchBitrate(async bitrate => bitrate >= 9_000_000 ? { mean: .99, p5: .985 } : { mean: .97, p5: .96 }, 2_000_000);
    expect(found.reached).toBe(true);
    expect(found.bitrate).toBeLessThanOrEqual(12_000_000);
  });
  it('never goes above the ceiling: there the original is better', async () => {
    const seen: number[] = [];
    const found = await searchBitrate(table(20_000_000, seen), 5_000_000, 14_000_000);
    expect(found).toMatchObject({ reached: false, bitrate: 14_000_000 });
    expect(Math.max(...seen)).toBe(14_000_000);
    expect((await searchBitrate(table(1_000_000), 5_000_000, 3_000_000)).reached).toBe(true);
  });
  it.each([400_000, 1_700_000, 4_000_000, 9_500_000, 20_000_000])('finds the lowest passing bitrate near %d', async needs => {
    const seen: number[] = [];
    const found = await searchBitrate(table(needs, seen), 5_000_000);
    expect(found.reached).toBe(true);
    expect(found.bitrate).toBeGreaterThanOrEqual(needs);
    // Close enough: a passing score this near the target (or a bracket this narrow) ends it.
    expect(found.bitrate).toBeLessThanOrEqual(needs * 1.35);
    expect(found.encodes).toBeLessThanOrEqual(VIDEO_SEARCH_STEPS);
    expect(seen.length).toBe(found.encodes);
  });
  it('says when no bitrate reaches the target and gives the highest tried', async () => {
    const found = await searchBitrate(table(1e12), 5_000_000);
    expect(found.reached).toBe(false);
    expect(found.bitrate).toBe(30_000_000);
  });
  it('stops at the floor for a still picture', async () => {
    const found = await searchBitrate(table(1), 5_000_000);
    expect(found).toMatchObject({ reached: true, bitrate: 312_500 });
  });
  it('starts from bits per pixel, lower for AV1', () => {
    const size = { width: 1920, height: 1080 };
    expect(startBitrate('avc', size, 24)).toBeGreaterThan(4_000_000);
    expect(startBitrate('av1', size, 24)).toBeLessThan(startBitrate('avc', size, 24));
  });
});

describe('the size limit', () => {
  it('predicts a size and gives the bitrate that fills one', () => {
    expect(predictedBytes(4_000_000, 128_000, 100)).toBe(51_600_000);
    expect(bitrateFitting(51_600_000, 128_000, 100)).toBe(4_000_000);
  });
});

describe('luma score', () => {
  it('is the same number the picture score gives for grey pictures', () => {
    const width = 20; const height = 12; const a = new Uint8Array(width * height); const b = new Uint8Array(width * height);
    for (let i = 0; i < a.length; i++) { a[i] = (i * 37) % 251; b[i] = (i * 37 + (i % 5) * 9) % 251; }
    const rgba = (luma: Uint8Array) => ({ width, height, data: [...luma].flatMap(v => [v, v, v, 255]) });
    expect(lumaSimilarity(a, b, width, height)).toBeCloseTo(structuralSimilarity(rgba(a), rgba(b)), 6);
    expect(lumaSimilarity(a, a, width, height)).toBeCloseTo(1, 9);
  });
});
