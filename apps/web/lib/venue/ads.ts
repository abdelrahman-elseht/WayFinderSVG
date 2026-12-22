// Owns: rules of `ads` in the venue file (feature 1 and 4). Client safe. Contract: docs/DATA_CONTRACTS.md "Venue file".
// Does not own: the ad loop, uploads, or the two ad switches (settings.ts).
import type { VenueAd } from './types';
import { LIMITS, RECORD_ID, type Checker } from './check';

export const AD_SECONDS_MIN = 3;
export const AD_SECONDS_MAX = 120;
const KEYS = ['id', 'name', 'kind', 'url', 'poster', 'durationSeconds', 'active', 'sources'];

export function checkAds(value: unknown, check: Checker): VenueAd[] {
  const seen = new Set<string>(); const out: VenueAd[] = [];
  for (const item of check.list(value, LIMITS.ads)) {
    const source = check.record(item, KEYS);
    if (!source) continue;
    const id = check.id(source.id, RECORD_ID, seen);
    const kind = check.oneOf(source.kind, ['image', 'video'] as const, 'image', id, 'kind');
    const url = check.media(source.url, kind, id, 'url');
    if (source.url === null) check.fail('Upload a picture or a video for this ad', id, 'url');
    const sources = kind === 'video' ? check.videoSources(source.sources, id, 'sources') : undefined;
    out.push({
      ...(sources ? { sources } : {}),
      id, kind, url: url ?? '', poster: check.media(source.poster, 'image', id, 'poster'),
      name: check.text(source.name, LIMITS.name, id, 'name'),
      durationSeconds: check.whole(source.durationSeconds, AD_SECONDS_MIN, AD_SECONDS_MAX, 10, id, 'durationSeconds'),
      active: check.bool(source.active, id, 'active'),
    });
  }
  return out;
}
