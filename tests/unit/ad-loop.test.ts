import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AD_FADE_MS, AD_LOAD_TIMEOUT_MS, AD_RETRY_MS, createAdLoop, type AdFrame, type AdLoop, type LoopAd } from '../../apps/web/lib/ad-loop';

const ad = (id: string, durationSeconds = 10, kind: 'image' | 'video' = 'image'): LoopAd => ({ id, kind, url: `/sample/${id}`, durationSeconds, name: `Sample ${id}` });
const A = ad('a', 5), B = ad('b', 8, 'video'), C = ad('c', 3);

describe('ad loop (fake clock)', () => {
  let frame: AdFrame; let loop: AdLoop; let log: { id: string | null; at: number }[]; let held: Set<string>; let released: string[]; let serial = 0;
  let broken: Set<string>; let slow: Set<string>; let undrawable: Set<string>; let mostHeld = 0; let start = 0;
  const make = (fade = true) => {
    loop = createAdLoop({
      load: async item => { if (broken.has(item.id)) throw new Error('broken'); if (slow.has(item.id)) return new Promise(() => {}); const src = `blob:${item.id}:${serial += 1}`; held.add(src); mostHeld = Math.max(mostHeld, held.size); return src; },
      release: src => { expect(held.delete(src), src).toBe(true); released.push(src); }, fade: () => fade,
      onFrame: next => {
        const before = frame?.shown?.key; frame = next;
        if (next.shown?.key !== before) log.push({ id: next.shown?.ad.id ?? null, at: (Date.now() - start) / 1000 });
        const item = next.next; // the browser reports each prepared item in its own time
        if (item) queueMicrotask(() => undrawable.has(item.ad.id) ? loop.failed(item.key) : loop.ready(item.key));
      },
    });
  };
  const pass = (ms: number) => vi.advanceTimersByTimeAsync(ms);
  const order = () => log.map(item => item.id);
  beforeEach(() => { vi.useFakeTimers(); start = Date.now(); log = []; held = new Set(); released = []; broken = new Set(); slow = new Set(); undrawable = new Set(); mostHeld = 0; serial = 0; make(); });
  afterEach(() => { loop.stop(); vi.useRealTimers(); });

  it('plays in the CMS order, each for its own duration, then repeats (rule 8)', async () => {
    loop.start([A, B, C]); await pass(32_100);
    expect(log.map(item => ({ ...item, at: Math.round(item.at * 10) / 10 }))).toEqual([{ id: 'a', at: 0 }, { id: 'b', at: 5 }, { id: 'c', at: 13 }, { id: 'a', at: 16 }, { id: 'b', at: 21 }, { id: 'c', at: 29 }, { id: 'a', at: 32 }]);
  });
  it('has the next ad ready before the current one ends (rule 10)', async () => {
    loop.start([A, B]); await pass(100); expect(frame.shown?.ad.id).toBe('a'); expect(frame.next?.ad.id).toBe('b');
  });
  it('keeps the old picture under the new one for the fade only, and not at all with reduced motion', async () => {
    loop.start([A, B]); await pass(5000); expect(frame.leaving?.ad.id).toBe('a');
    await pass(AD_FADE_MS); expect(frame.leaving).toBeNull();
    loop.stop(); make(false); loop.start([A, B]); await pass(5000); expect(frame.shown?.ad.id).toBe('b'); expect(frame.leaving).toBeNull();
  });
  it('skips an ad whose file fails or cannot be drawn, with no gap', async () => {
    broken.add('b'); loop.start([A, B, C]); await pass(9000); expect(order()).toEqual(['a', 'c', 'a']);
    loop.stop(); log = []; broken.clear(); undrawable.add('c'); loop.start([A, B, C]); await pass(14_000); expect(order().filter(Boolean)).toEqual(['a', 'b', 'a']);
  });
  it('never goes blank while the next ad is slow: the current one stays, then the slow one is skipped', async () => {
    slow.add('b'); loop.start([A, B, C]);
    await pass(AD_LOAD_TIMEOUT_MS - 1); expect(order()).toEqual(['a']);
    await pass(2); expect(order()).toEqual(['a', 'c']);
  });
  it('shows nothing when no ad works, and tries again later', async () => {
    broken = new Set(['a', 'b']); loop.start([A, B]); await pass(1000); expect(frame.shown).toBeNull();
    broken.clear(); await pass(AD_RETRY_MS); expect(frame.shown?.ad.id).toBe('a');
  });
  it('keeps the last working ad when the network is lost, and brings the others back', async () => {
    loop.start([A, B, C]); await pass(1000); broken = new Set(['a', 'b', 'c']);
    await pass(120_000); expect(frame.shown).not.toBeNull(); expect(order()).not.toContain(null);
    broken.clear(); const before = log.length; await pass(AD_RETRY_MS + 20_000); expect(log.length).toBeGreaterThan(before + 1);
  });
  it('one ad alone stays up without reloading', async () => {
    loop.start([A]); await pass(60 * 60_000); expect(order()).toEqual(['a']); expect(serial).toBeGreaterThan(0); expect(held.size).toBe(1); expect(vi.getTimerCount()).toBe(0);
  });
  it('an ad that breaks while it shows gives way at once', async () => {
    loop.start([A, B]); await pass(1000); loop.failed(frame.shown!.key); expect(frame.shown?.ad.id).toBe('b');
  });
  it('one ad alone that breaks shows the clean page, then is tried again', async () => {
    loop.start([B]); await pass(1000); loop.failed(frame.shown!.key); expect(frame.shown).toBeNull(); await pass(AD_RETRY_MS); expect(frame.shown?.ad.id).toBe('b');
  });
  it('takes a publish while it runs: new order next, a removed ad goes at once, an empty list ends the ads', async () => {
    loop.start([A, B]); await pass(1000); loop.setAds([A, C, B]); await pass(4000); expect(frame.shown?.ad.id).toBe('c');
    loop.setAds([A, B]); await pass(10); expect(frame.shown?.ad.id).toBe('a');
    loop.setAds([]); expect(frame).toEqual({ shown: null, next: null, leaving: null }); expect(held.size).toBe(0);
    loop.setAds([B]); await pass(10); expect(frame.shown?.ad.id).toBe('b');
  });
  it('stop releases everything, also a file that arrives afterwards', async () => {
    loop.start([A, B]); loop.stop(); await pass(10); expect(held.size).toBe(0); expect(vi.getTimerCount()).toBe(0); expect(frame.shown).toBeNull();
  });
  it('8 hours of mixed ads hold at most three files at a time and release every other one', async () => {
    loop.start([A, B, C]); await pass(8 * 60 * 60_000);
    expect(log.length).toBeGreaterThan(5000); expect(mostHeld).toBeLessThanOrEqual(3); expect(released.length).toBe(serial - held.size); expect(vi.getTimerCount()).toBeLessThanOrEqual(3);
  }, 60_000);
});
