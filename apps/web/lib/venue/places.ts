// Owns: rules of `places` (shops) in the venue file (feature 4). Client safe. Contract: docs/DATA_CONTRACTS.md "Venue file".
// Does not own: applying a place to lists, map and speech.
import { MAX_MEDIA_ITEMS, coverImage, type MediaItem, type RoomCategory } from '@wayfinding/map-engine';
import type { PlaceStatus, PlaceVideo, VenuePlace } from './types';
import { LIMITS, type Checker } from './check';

export const PLACE_STATUSES: readonly PlaceStatus[] = ['open', 'coming-soon', 'vacant'];
export const PLACE_CATEGORIES: readonly RoomCategory[] = ['classroom', 'office', 'laboratory', 'service', 'restroom', 'changing', 'public', 'circulation', 'other'];
const KEYS = ['roomId', 'floorId', 'name', 'category', 'logo', 'description', 'photo', 'media', 'signLanguageVideo', 'status'];
const MEDIA_KEYS = ['kind', 'url', 'poster', 'alt', 'sources'];
const VIDEO_KEYS = ['url', 'sources', 'poster', 'transcript'];

/** A shop's pictures and videos. The alt text is made from the shop's name (apply-places.ts), so none is needed here. */
function checkMedia(value: unknown, check: Checker, id: string): MediaItem[] {
  if (Array.isArray(value) && value.length > MAX_MEDIA_ITEMS) check.fail(`At most ${MAX_MEDIA_ITEMS} pictures and videos`, id, 'media');
  if (!Array.isArray(value)) { check.fail('media must be a list', id, 'media'); return []; }
  return value.slice(0, MAX_MEDIA_ITEMS).flatMap(entry => {
    const item = check.record(entry, MEDIA_KEYS, id);
    if (!item) return [];
    const kind = check.oneOf(item.kind, ['image', 'video'] as const, 'image', id, 'media');
    const url = check.media(item.url, kind, id, 'media');
    const poster = item.poster === undefined ? null : check.media(item.poster, 'image', id, 'media');
    const alt = item.alt === undefined ? undefined : check.localized(item.alt, LIMITS.name * 2, 'none', id, 'media');
    const sources = kind === 'video' ? check.videoSources(item.sources, id, 'media') : undefined;
    return url ? [{ kind, url, ...(poster ? { poster } : {}), ...(alt ? { alt } : {}), ...(sources ? { sources } : {}) }] : [];
  });
}

/** A shop's sign-language video: an uploaded file, with its picture and written summary. */
function checkVideo(value: unknown, check: Checker, id: string): PlaceVideo | undefined {
  const source = check.record(value, VIDEO_KEYS, id);
  if (!source) return undefined;
  const url = check.media(source.url, 'video', id, 'signLanguageVideo');
  const poster = source.poster === undefined ? null : check.media(source.poster, 'image', id, 'signLanguageVideo');
  const sources = check.videoSources(source.sources, id, 'signLanguageVideo');
  const transcript = source.transcript === undefined ? undefined : check.localized(source.transcript, LIMITS.text, 'none', id, 'signLanguageVideo');
  return url ? { url, ...(sources ? { sources } : {}), ...(poster ? { poster } : {}), ...(transcript ? { transcript } : {}) } : undefined;
}

export function checkPlaces(value: unknown, check: Checker): VenuePlace[] {
  const seen = new Set<string>(); const out: VenuePlace[] = [];
  for (const item of check.list(value, LIMITS.places)) {
    const source = check.record(item, KEYS);
    if (!source) continue;
    const id = typeof source.roomId === 'string' ? source.roomId : undefined;
    const floorId = check.floor(source.floorId, id);
    const roomId = check.room(source.roomId, floorId, id);
    if (seen.has(roomId)) check.fail('This block already has a shop', roomId, 'roomId');
    seen.add(roomId);
    const status = check.oneOf(source.status, PLACE_STATUSES, 'open', roomId, 'status');
    const media = source.media === undefined ? undefined : checkMedia(source.media, check, roomId);
    const photo = check.media(source.photo, 'image', roomId, 'photo');
    const signLanguageVideo = source.signLanguageVideo === undefined ? undefined : checkVideo(source.signLanguageVideo, check, roomId);
    out.push({
      roomId, floorId, status,
      // One language is enough (a brand often has only one); a vacant block has no name.
      name: check.localized(source.name, LIMITS.name, status === 'vacant' ? 'none' : 'any', roomId, 'name'),
      category: check.oneOf(source.category, PLACE_CATEGORIES, 'other', roomId, 'category'),
      logo: check.media(source.logo, 'image', roomId, 'logo'),
      description: check.localized(source.description, LIMITS.text, 'none', roomId, 'description'),
      // With a list, the photo is its first picture: older readers go on working.
      photo: media ? coverImage(media) : photo,
      ...(media ? { media } : {}),
      ...(signLanguageVideo ? { signLanguageVideo } : {}),
    });
  }
  return out;
}
