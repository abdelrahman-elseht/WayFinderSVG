import { describe, expect, it } from 'vitest';
import { moveAd, placeAd, nameFromFile, roundSeconds, secondsForVideo } from '../../apps/web/components/admin/venue/tabs/ads-model';
import { AD_SLOT, slotFor } from '../../apps/web/lib/media-compress/constants';
import { fitSlot } from '../../apps/web/lib/media-compress/plan';
import type { VenueAd } from '../../apps/web/lib/venue';

const ad = (id: string, active = true): VenueAd => ({ id, name: id, kind: 'image', url: '/x', poster: null, durationSeconds: 10, active });
describe('ads tab edits', () => {
  it('starts a video with its own length inside 3 to 120', () => { expect([12.1, 1, 500, null].map(secondsForVideo)).toEqual([13, 3, 120, 10]); });
  it('names an ad after its file', () => { expect(nameFromFile('summer_sale-2026.final.png')).toBe('summer sale 2026.final'); expect(nameFromFile('.png')).toBe('Ad'); });
  it('moves within the list only', () => {
    const ads = [ad('a'), ad('b'), ad('c')];
    expect(moveAd(ads, 'c', -1).map(item => item.id)).toEqual(['a', 'c', 'b']); expect(moveAd(ads, 'a', -1)).toBe(ads); expect(moveAd(ads, 'c', 1)).toBe(ads); expect(moveAd(ads, 'x', 1)).toBe(ads);
  });
  it('counts only the ads that are on', () => { expect(roundSeconds([ad('a'), ad('b', false)])).toBe(10); });
});
describe('ad picture slot (T412)', () => {
  it('keeps Full HD in both directions whole, reduces 4K, never enlarges', () => {
    expect(slotFor('ad')).toBe(AD_SLOT);
    expect(fitSlot(1920, 1080, AD_SLOT)).toMatchObject({ width: 1920, height: 1080 }); expect(fitSlot(1080, 1920, AD_SLOT)).toMatchObject({ width: 1080, height: 1920 });
    expect(fitSlot(3840, 2160, AD_SLOT)).toMatchObject({ width: 1920, height: 1080 }); expect(fitSlot(2160, 3840, AD_SLOT)).toMatchObject({ width: 1080, height: 1920 }); expect(fitSlot(800, 600, AD_SLOT)).toMatchObject({ width: 800, height: 600 });
  });
});

it('puts an ad where another one is', () => {
  const ads = ['a', 'b', 'c'].map(id => ({ id, name: id, kind: 'image' as const, url: '/x', poster: null, durationSeconds: 5, active: true }));
  expect(placeAd(ads, 'c', 'a').map(ad => ad.id)).toEqual(['c', 'a', 'b']); expect(placeAd(ads, 'a', 'x')).toBe(ads);
});
