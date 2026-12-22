// Owns: the rule for the pictures and videos of a room or a shop. The list is `media`, or else the single old picture; the old single field always
// repeats the first picture of the list, so older readers and exports go on working. Pure and client safe.
// Does not own: validation (validate.ts for floor data, apps/web/lib/venue/places.ts for shops) or the files (apps/web/lib/media-upload.ts).
// Tests: tests/unit/media-model.test.ts
import type { Localized, MediaItem } from './types';

/** What is shown: the list when there is one (even empty), else the single picture, else nothing. */
export const mediaList = (media: readonly MediaItem[] | undefined, single: string | null | undefined, alt?: Localized): readonly MediaItem[] =>
  media ?? (single ? [{ kind: 'image', url: single, ...(alt ? { alt } : {}) }] : []);
export const coverImage = (list: readonly MediaItem[]): string | null => list.find(item => item.kind === 'image')?.url ?? null;
/** How a list is stored: nothing for none, the old single field alone for one picture (the old shape, unchanged), else the list and its cover. */
export function storeMedia(list: readonly MediaItem[]): { media: MediaItem[] | undefined; image: string | null } {
  const plain = list.length === 0 || (list.length === 1 && list[0].kind === 'image');
  return { media: plain ? undefined : [...list], image: coverImage(list) };
}
/** Room content with `image` and its alt text taken from the list. Content without a list is returned as it is. */
export function withCover<T extends { image: string | null; imageAlt: Localized; media?: MediaItem[] }>(content: T): T {
  if (!content.media) return content;
  const cover = content.media.find(item => item.kind === 'image');
  return { ...content, image: cover?.url ?? null, imageAlt: cover?.alt ?? content.imageAlt };
}
