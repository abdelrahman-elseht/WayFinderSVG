// Owns: two small things the card's gallery and its viewer share: the signal that stops their videos (route speech, a route starting, a reset,
// the card being minimised) and the arithmetic of a sideways swipe.
// Does not own: the videos themselves (CardGallery.tsx, MediaViewer.tsx).
const EVENT = 'wf:pause-card-media';

/** Every video of a card or its viewer stops. Safe to call on the server and when there is none. */
export function pauseCardMedia(): void { if (typeof document !== 'undefined') document.dispatchEvent(new Event(EVENT)); }
export function onPauseCardMedia(listener: () => void): () => void {
  document.addEventListener(EVENT, listener);
  return () => document.removeEventListener(EVENT, listener);
}

/** Movement under this is a tap. */
export const TAP_SLOP = 10;
/** A swipe shorter than this snaps back. */
export const SWIPE_STEP = 40;
/** The item a finished swipe leads to. Swiping towards the reading start shows the next one: left in English, right in Arabic. */
export function swipedIndex(index: number, dx: number, count: number, rtl: boolean): number {
  if (Math.abs(dx) < SWIPE_STEP) return index;
  const next = index + ((dx < 0) !== rtl ? 1 : -1);
  return next < 0 || next >= count ? index : next;
}
