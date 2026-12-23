// Owns: telling a sample sign-language video from a real one, so visitors are never shown the sample.
import type { RoomContent } from '@wayfinding/map-engine';

export function isPlaceholderVideo(content: RoomContent) {
  const video = content.signLanguageVideo;
  return Boolean(video && (video.language?.toLowerCase() === 'preview'
    || Object.values(video.transcript ?? {}).some(value => /temporary preview video only|replace this sample/i.test(value))));
}
