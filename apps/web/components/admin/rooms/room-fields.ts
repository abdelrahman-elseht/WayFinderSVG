// Owns: the fields of a room's content that the CMS edits: what each reads from a room and how a value is written back, and the checks made before saving.
// Does not own: the page (RoomsPage.tsx), bulk edit (../bulk-fields.tsx) or the store's rules (lib/content-store.ts).
import { mediaList, storeMedia, type Localized, type Room, type RoomContent } from '@wayfinding/map-engine';
import { patchRoofText } from '../RoofTextControls';
import type { Field } from '../bulk-fields';
import type { VideoFile } from '../studio/SignVideoFields';

type Presentation = NonNullable<RoomContent['presentation']>;
type Video = NonNullable<RoomContent['signLanguageVideo']>;
export const emptyLocalized = (): Localized => ({ en: '', ar: '' });
const text = (value: string | null | undefined) => value || '';
export const mediaOf = (item: RoomContent) => mediaList(item.media, item.image, item.imageAlt);
/** A list of pictures and videos stored on a room (media.ts keeps the old `image` in step). */
function withMedia(item: RoomContent, list: ReturnType<typeof mediaOf>): RoomContent {
  const { media, image } = storeMedia(list); const alt = list.find(entry => entry.kind === 'image')?.alt;
  const { media: _old, ...rest } = item;
  return { ...rest, image, imageAlt: alt ? { en: alt.en, ar: alt.ar } : item.imageAlt, ...(media ? { media } : {}) };
}
/** The "Picture link" field is the cover picture: typing replaces it, adds it, or (emptied) removes it. */
function withCover(item: RoomContent, url: string): RoomContent {
  const list = mediaOf(item); const at = list.findIndex(entry => entry.kind === 'image');
  if (at < 0) return url ? withMedia(item, [{ kind: 'image', url, alt: item.imageAlt }, ...list]) : item;
  return withMedia(item, url ? list.map((entry, index) => index === at ? { ...entry, url } : entry) : list.filter((_, index) => index !== at));
}
/** One setting of the room's presentation; an emptied one leaves no trace, so a reset room serialises as before. */
function withPresentation<K extends keyof Presentation>(item: RoomContent, key: K, value: Presentation[K]): RoomContent {
  const next: Presentation = { ...item.presentation, [key]: value };
  if (value === undefined) delete next[key];
  const { presentation: _old, ...rest } = item;
  return Object.keys(next).length ? { ...rest, presentation: next } : rest;
}
const hasVideo = (item: RoomContent) => !!item.signLanguageVideo;
const inVideo = (item: RoomContent, patch: Partial<Video>): RoomContent => item.signLanguageVideo ? { ...item, signLanguageVideo: { ...item.signLanguageVideo, ...patch } } : item;

export const description = (language: 'en' | 'ar'): Field<string> => ({ name: `description-${language}`, get: item => item.description[language], apply: (item, value) => ({ ...item, description: { ...item.description, [language]: value } }) });
export const PLACEHOLDER: Field<boolean> = { name: 'placeholder', get: item => item.placeholder, apply: (item, value) => ({ ...item, placeholder: value }) };
export const sticker = (language: 'en' | 'ar'): Field<string> => ({
  name: `sticker-${language}`, get: item => item.presentation?.stickerLabel?.[language] ?? '',
  apply: (item, value) => { const label = { ...emptyLocalized(), ...item.presentation?.stickerLabel, [language]: value }; return withPresentation(item, 'stickerLabel', label.en || label.ar ? label : undefined); },
});
export const SOURCE_NAME: Field<Localized | undefined, true> = { name: 'sticker-source', get: item => item.presentation?.stickerLabel, apply: item => withPresentation(item, 'stickerLabel', undefined) };
export type RoofPatch = { reset?: boolean; patch: Partial<NonNullable<Presentation['roofText']>> };
export const ROOF: Field<Presentation['roofText'], RoofPatch> = {
  name: 'roof', get: item => item.presentation?.roofText,
  apply: (item, { reset, patch }) => withPresentation(item, 'roofText', patchRoofText(reset ? undefined : item.presentation?.roofText, patch)),
};
export const GROUP: Field<string> = { name: 'group', get: item => item.presentation?.colorGroupId || '', apply: (item, value) => withPresentation(item, 'colorGroupId', value || undefined) };
export const BLOCK_COLOR: Field<string> = { name: 'block-color', get: item => item.presentation?.blockColor || '#d8e6dc', apply: (item, value) => withPresentation(item, 'blockColor', value) };
export const MEDIA: Field<ReturnType<typeof mediaOf>> = { name: 'media', get: mediaOf, apply: withMedia };
export const COVER: Field<string> = { name: 'cover', get: item => text(item.image), apply: withCover };
export const VIDEO: Field<VideoFile> = {
  name: 'video', get: item => ({ url: text(item.signLanguageVideo?.url), sources: item.signLanguageVideo?.sources }),
  apply: (item, value) => ({ ...item, signLanguageVideo: value.url ? { ...item.signLanguageVideo, url: value.url, sources: value.sources } : undefined }),
};
export const POSTER: Field<string> = { name: 'poster', get: item => text(item.signLanguageVideo?.poster), apply: (item, value) => inVideo(item, { poster: value || undefined }), fits: hasVideo };
function captionTracks(json: string) { const tracks = JSON.parse(json); if (!Array.isArray(tracks)) throw new Error('Caption tracks must be an array'); return tracks as Video['captions']; }
export const CAPTIONS: Field<string> = {
  name: 'captions', get: item => JSON.stringify(item.signLanguageVideo?.captions || [], null, 2), apply: (item, value) => inVideo(item, { captions: captionTracks(value) }), fits: hasVideo,
  invalid: value => { try { captionTracks(value); return ''; } catch (reason) { return reason instanceof Error ? reason.message : 'Invalid caption JSON'; } },
};
export const transcript = (language: 'en' | 'ar'): Field<string> => ({
  name: `transcript-${language}`, get: item => item.signLanguageVideo?.transcript?.[language] ?? '',
  apply: (item, value) => inVideo(item, { transcript: { ...emptyLocalized(), ...item.signLanguageVideo?.transcript, [language]: value } }), fits: hasVideo,
});

export const needsText = (item: RoomContent) => item.placeholder || !item.description.en.trim() || !item.description.ar.trim();

export function validate(contents: RoomContent[]) {
  const errors: string[] = [];
  contents.forEach(item => {
    if (!item.description.en.trim() || !item.description.ar.trim()) errors.push(`${item.id}: both descriptions are required`);
    if (mediaOf(item).some(entry => entry.kind === 'image' && !(entry.alt?.en.trim() && entry.alt.ar.trim()))) errors.push(`${item.id}: image alt text is required`);
    if (item.signLanguageVideo?.url && !/^https?:\/\//i.test(item.signLanguageVideo.url) && !item.signLanguageVideo.url.startsWith('/')) errors.push(`${item.id}: video URL must be local or HTTP(S)`);
  });
  return errors;
}

type Both = { en: string; ar: string };
/** What differs between a room's draft and what visitors have, in the words staff see under "You changed". */
export function changedParts(item: RoomContent, before: RoomContent | undefined): Both[] {
  const differs = (part: (value: RoomContent) => unknown) => JSON.stringify(part(item) ?? null) !== JSON.stringify(before ? part(before) ?? null : null);
  return ([
    [value => value.description, { en: 'the text', ar: 'النص' }],
    [value => value.placeholder, { en: 'the status of the text', ar: 'حالة النص' }],
    [value => [mediaOf(value), value.image, value.imageAlt], { en: 'the pictures and videos', ar: 'الصور والفيديوهات' }],
    [value => value.signLanguageVideo, { en: 'the sign language video', ar: 'فيديو لغة الإشارة' }],
    [value => value.presentation, { en: 'the name and colour on the map', ar: 'الاسم واللون على الخريطة' }],
  ] as [(value: RoomContent) => unknown, Both][]).filter(([part]) => differs(part)).map(([, words]) => words);
}
export const roomLabel = (room: Room, language: 'en' | 'ar') => room.name[language] || room.code;
