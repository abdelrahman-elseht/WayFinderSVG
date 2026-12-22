// Owns: which ad shows when (spec 004 section 5, rules 8 and 10; D081): CMS order, each ad's own duration, the next one ready before the current one ends, a skipped ad
// when a file fails, and never an empty screen between two ads. Pure apart from timers: no DOM, no React, no fetch.
// Does not own: getting the files (ad-cache.ts), drawing them (components/ads/AdLayer.tsx) or when ads may show (idle-controller.ts).
// Tests: tests/unit/ad-loop.test.ts
import type { VenueAd } from './venue';

/** How long the old picture stays under the new one while it fades in. Must match --ad-fade in components/ads/ads.css. */
export const AD_FADE_MS = 400;
/** An ad that is not ready to show after this long is skipped for this round. The current ad stays meanwhile. */
export const AD_LOAD_TIMEOUT_MS = 15_000;
/** When every other ad failed, how long before they are tried again. */
export const AD_RETRY_MS = 30_000;

export type LoopAd = Pick<VenueAd, 'id' | 'kind' | 'url' | 'durationSeconds' | 'name' | 'sources'>;
/** One showing of one ad. `src` is this showing's own address of the file and is released with it. */
export interface AdItem { key: number; ad: LoopAd; src: string }
/** What to draw. `next` is prepared out of sight; `leaving` is under `shown` until the fade is over. */
export interface AdFrame { shown: AdItem | null; next: AdItem | null; leaving: AdItem | null }
export const NO_ADS: AdFrame = { shown: null, next: null, leaving: null };

export interface AdLoopOptions {
  load: (ad: LoopAd) => Promise<string>;
  /** Called exactly once for every `src` that `load` gave. */
  release: (src: string) => void;
  onFrame: (frame: AdFrame) => void;
  /** False with reduced motion: the pictures swap at once. */
  fade?: () => boolean;
}
export interface AdLoop {
  /** Starts from the first ad. */
  start(ads: readonly LoopAd[]): void;
  /** A publish while ads run: the current ad finishes unless it was removed. */
  setAds(ads: readonly LoopAd[]): void;
  /** The item can be drawn at once (picture decoded, video has its first frames). */
  ready(key: number): void;
  /** The item cannot be drawn, or stopped drawing. */
  failed(key: number): void;
  stop(): void;
}

const same = (a: LoopAd, b: LoopAd) => a.id === b.id && a.url === b.url;

export function createAdLoop({ load, release, onFrame, fade = () => true }: AdLoopOptions): AdLoop {
  let ads: readonly LoopAd[] = [];
  let frame: AdFrame = NO_ADS;
  let running = false; let run = 0; let keys = 0;
  let nextReady = false; let due = false; let failures = 0;
  const timers: Record<'end' | 'fade' | 'load' | 'retry', ReturnType<typeof setTimeout> | undefined> = { end: undefined, fade: undefined, load: undefined, retry: undefined };
  const clear = (name: keyof typeof timers) => { clearTimeout(timers[name]); timers[name] = undefined; };
  const after = (name: keyof typeof timers, ms: number, action: () => void) => { clear(name); timers[name] = setTimeout(action, ms); };
  const draw = (change: Partial<AdFrame>) => {
    const old = frame; frame = { ...frame, ...change };
    onFrame(frame);
    const kept = [frame.shown, frame.next, frame.leaving];
    for (const item of [old.shown, old.next, old.leaving]) if (item && !kept.includes(item)) release(item.src);
  };
  /** The ad after `id` in the published order; the first one when `id` is gone. */
  const following = (id: string | null) => ads[(ads.findIndex(ad => ad.id === id) + 1) % ads.length];

  function prepare(afterId: string | null) {
    clear('load'); clear('retry'); nextReady = false; run += 1;
    if (!running || !ads.length) return;
    const ad = following(afterId);
    // One ad alone stays. With more, coming back to the current one means that all the others failed: keep it and try them again later.
    if (frame.shown && same(frame.shown.ad, ad)) { if (ads.length > 1) retryLater(); return; }
    const mine = run;
    after('load', AD_LOAD_TIMEOUT_MS, () => skip(ad.id));
    load(ad).then(src => {
      if (mine !== run || !running) { release(src); return; }
      draw({ next: { key: ++keys, ad, src } });
    }, () => { if (mine === run) skip(ad.id); });
  }
  const retryLater = () => { failures = 0; after('retry', AD_RETRY_MS, () => prepare(frame.shown?.ad.id ?? null)); };
  function skip(id: string) {
    run += 1; clear('load');
    if (frame.next) draw({ next: null });
    failures += 1;
    if (failures >= ads.length) { retryLater(); return; }
    prepare(id);
  }
  function swap() {
    const item = frame.next!; const fading = !!frame.shown && fade();
    clear('load'); nextReady = false; due = false; failures = 0;
    draw({ shown: item, next: null, leaving: fading ? frame.shown : null });
    if (fading) after('fade', AD_FADE_MS, () => draw({ leaving: null }));
    after('end', item.ad.durationSeconds * 1000, end);
    prepare(item.ad.id);
  }
  function end() { due = true; if (nextReady) swap(); }
  function halt() {
    running = false; run += 1; nextReady = false; due = false; failures = 0;
    (Object.keys(timers) as (keyof typeof timers)[]).forEach(clear);
    if (frame !== NO_ADS) draw(NO_ADS);
    frame = NO_ADS;
  }
  return {
    start(list) { halt(); ads = list; running = true; prepare(null); },
    setAds(list) {
      if (!running) return;
      ads = list;
      if (!list.length) { run += 1; (Object.keys(timers) as (keyof typeof timers)[]).forEach(clear); draw(NO_ADS); return; }
      if (frame.shown && !list.some(ad => same(ad, frame.shown!.ad))) due = true;
      if (frame.next) draw({ next: null });
      failures = 0; prepare(frame.shown?.ad.id ?? null);
    },
    ready(key) { if (frame.next?.key !== key) return; clear('load'); nextReady = true; if (!frame.shown || due) swap(); },
    failed(key) {
      if (frame.next?.key === key) { skip(frame.next.ad.id); return; }
      if (frame.shown?.key !== key) return;
      // The current ad broke: go on to the next one, or show the clean page until one is ready.
      const { id } = frame.shown.ad; clear('end'); due = true;
      if (nextReady) { swap(); return; }
      draw({ shown: null, leaving: null });
      if (!frame.next && timers.load === undefined) { if (ads.length > 1) prepare(id); else retryLater(); }
    },
    stop: halt,
  };
}
