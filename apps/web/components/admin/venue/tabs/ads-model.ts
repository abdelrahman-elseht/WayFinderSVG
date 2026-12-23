// Owns: the pure list edits of the Ads tab: a new ad's name and seconds, moving, and the length of one round. Tests: tests/unit/ads-model.test.ts
import type { VenueAd } from '../../../../lib/venue';
import { AD_SECONDS_MAX, AD_SECONDS_MIN } from '../../../../lib/venue/ads';

export const IMAGE_SECONDS = 10;
/** A video starts with its own length, rounded up so its end is not cut, within the allowed range. */
export const secondsForVideo = (length: number | null) => length === null ? IMAGE_SECONDS : Math.min(AD_SECONDS_MAX, Math.max(AD_SECONDS_MIN, Math.ceil(length)));
/** Staff label from the file name; they can change it. */
export const nameFromFile = (fileName: string) => fileName.replace(/\.[^.]*$/, '').replace(/[_-]+/g, ' ').trim().slice(0, 80) || 'Ad';
export function moveAd(ads: VenueAd[], id: string, by: -1 | 1): VenueAd[] {
  const from = ads.findIndex(ad => ad.id === id); const to = from + by;
  if (from < 0 || to < 0 || to >= ads.length) return ads;
  const next = [...ads]; [next[from], next[to]] = [next[to], next[from]]; return next;
}
export const roundSeconds = (ads: readonly VenueAd[]) => ads.reduce((sum, ad) => sum + (ad.active ? ad.durationSeconds : 0), 0);
/** Puts one ad where another one is (dragging and the arrow keys). */
export function placeAd(ads: VenueAd[], id: string, overId: string): VenueAd[] {
  const from = ads.findIndex(ad => ad.id === id); const to = ads.findIndex(ad => ad.id === overId);
  if (from < 0 || to < 0 || from === to) return ads;
  const next = [...ads]; next.splice(to, 0, ...next.splice(from, 1)); return next;
}
