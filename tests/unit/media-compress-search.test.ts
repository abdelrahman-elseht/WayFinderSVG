import { describe, expect, it } from 'vitest';
import { SSIM_FLOOR } from '../../apps/web/lib/media-compress/constants';
import { estimateCapLevel, qualityGrid, refineLowest, searchLastResort, searchQuality, searchRescueQuality, type QualityTrial } from '../../apps/web/lib/media-compress/quality-search';

// A fake encoder with known tables: bytes grow ~4 % per level from `base` at level 0, SSIM is `ssimAt(level)`.
const fake = (base: number, ssimAt: (quality: number) => number) => {
  const calls: number[] = [];
  const trial = async (quality: number): Promise<QualityTrial<string>> => { calls.push(quality); return { quality, bytes: Math.round(base * 1.04 ** quality), ssim: ssimAt(quality), value: `q${quality}` }; };
  return { calls, trial };
};
// SSIM crosses the floor exactly at level `at`.
const crossing = (at: number) => (quality: number) => (quality >= at ? SSIM_FLOOR + (quality - at) * 0.002 : SSIM_FLOOR - (at - quality) * 0.004);
const grid = qualityGrid(20, 80, 5);

describe('quality grid', () => {
  it('lists the levels min..max by step', () => { expect(qualityGrid(20, 80, 5)).toHaveLength(13); expect(qualityGrid(30, 45, 5)).toEqual([30, 35, 40, 45]); });
});

describe('SSIM-gated grid search', () => {
  it('picks the smallest file that reaches the SSIM floor, not the highest quality that fits the cap', async () => {
    const f = fake(2000, crossing(43)); // passes from 43; level 45 is the lowest passing grid level
    const found = await searchQuality(grid, 50, 1_000_000, f.trial);
    expect(found).toMatchObject({ quality: 45, value: 'q45' });
    expect(found!.ssim).toBeGreaterThanOrEqual(SSIM_FLOOR);
    expect(f.calls).toEqual([50, 45, 40, 35]); // walks down, stops after two misses in a row, encodes nothing above the start
  });
  it('walks up when the start level fails the floor, and stops at the first passing level', async () => {
    const f = fake(2000, crossing(58));
    const found = await searchQuality(grid, 50, 1_000_000, f.trial);
    expect(found?.quality).toBe(60);
    expect(f.calls).toEqual([50, 45, 55, 60]);
  });
  it('skips a passing level that is over the cap and keeps walking down to one that fits', async () => {
    const f = fake(2000, crossing(30)); // 2000 * 1.04^q: q50 = 14.2 KB, q40 = 9.6 KB, q30 = 6.5 KB
    const cap = 8000;
    const found = await searchQuality(grid, 50, cap, f.trial);
    expect(found!.bytes).toBeLessThanOrEqual(cap); expect(found!.ssim).toBeGreaterThanOrEqual(SSIM_FLOOR);
    expect(found?.quality).toBe(30);
  });
  it('returns undefined when no level both reaches the floor and fits the cap', async () => {
    expect(await searchQuality(grid, 50, 1000, fake(2000, crossing(43)).trial)).toBeUndefined();
    expect(await searchQuality(grid, 50, 1_000_000, fake(2000, () => 0.9).trial)).toBeUndefined(); // the floor is never reached
  });
  it('never encodes a level twice and rejects a start that is not on the grid', async () => {
    const f = fake(2000, crossing(43));
    await searchQuality(grid, 50, 1_000_000, f.trial);
    expect(new Set(f.calls).size).toBe(f.calls.length);
    await expect(searchQuality(grid, 52, 1, f.trial)).rejects.toThrow();
  });
});

describe('refining between grid steps', () => {
  it('bisects the untested levels below the winner for the lowest passing one, in at most 2 encodes', async () => {
    const f = fake(2000, crossing(43));
    const winner = await f.trial(45); f.calls.length = 0;
    const refined = await refineLowest(winner, 40, 1_000_000, f.trial);
    expect(refined.quality).toBe(43);
    expect(f.calls.length).toBeLessThanOrEqual(2);
    expect(refined.bytes).toBeLessThan(winner.bytes);
  });
  it('keeps the winner when every level below it fails, and costs the same two encodes', async () => {
    const f = fake(2000, crossing(45));
    const winner = await f.trial(45); f.calls.length = 0;
    expect((await refineLowest(winner, 40, 1_000_000, f.trial)).quality).toBe(45);
    expect(f.calls.length).toBeLessThanOrEqual(2);
  });
  it('does nothing when the level below is the failing neighbour', async () => {
    const f = fake(2000, crossing(45));
    const winner = await f.trial(45); f.calls.length = 0;
    expect((await refineLowest(winner, 44, 1_000_000, f.trial)).quality).toBe(45); expect(f.calls).toEqual([]);
  });
});

describe('rescue search under the larger cap', () => {
  it('finds the smallest passing file within the rescue cap, reusing the files already encoded', async () => {
    const f = fake(2000, crossing(62)); // passes at 62: 2000 * 1.04^62 = 22.7 KB
    const known = [await f.trial(50), await f.trial(55)]; f.calls.length = 0;
    const found = await searchRescueQuality(known, 30_000, f.trial);
    expect(found?.quality).toBe(62); expect(found!.ssim).toBeGreaterThanOrEqual(SSIM_FLOOR);
    expect(f.calls).not.toContain(50); expect(f.calls).not.toContain(55);
    expect(f.calls.length).toBeLessThanOrEqual(7);
  });
  it('returns the fitting file with the best SSIM when the floor is out of reach within the rescue cap', async () => {
    const f = fake(2000, crossing(80)); // 80 would need 46 KB; the cap is 25 KB
    const found = await searchRescueQuality([], 25_000, f.trial);
    expect(found!.bytes).toBeLessThanOrEqual(25_000); expect(found!.ssim).toBeLessThan(SSIM_FLOOR);
    expect(found?.quality).toBe(Math.floor(Math.log(25_000 / 2000) / Math.log(1.04))); // the largest level that fits: 64
  });
  it('returns undefined when no level fits the cap at all', async () => {
    expect(await searchRescueQuality([], 100, fake(2000, crossing(10)).trial)).toBeUndefined();
  });
  it('estimates the cap level from the two known files nearest to it', async () => {
    const f = fake(2000, crossing(80));
    const known = [await f.trial(40), await f.trial(50)];
    expect(estimateCapLevel(known, 25_000)).toBe(Math.floor(Math.log(25_000 / 2000) / Math.log(1.04)));
    expect(estimateCapLevel([known[0]!], 25_000)).toBeUndefined();
  });
});

describe('last resort', () => {
  it('steps quality down until a file fits the cap, ignoring SSIM, and says nothing fits otherwise', async () => {
    const f = fake(2000, () => 0.5);
    const found = await searchLastResort([30, 25, 20, 15, 10, 5, 0], 5000, f.trial);
    expect(found?.quality).toBe(20); // 2000 * 1.04^20 = 4382 fits, q25 = 5331 does not
    expect(f.calls).toEqual([30, 25, 20]);
    expect(await searchLastResort([30, 0], 100, fake(2000, () => 0.5).trial)).toBeUndefined();
  });
});
