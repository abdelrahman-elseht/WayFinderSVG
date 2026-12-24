'use client';
// Owns: whether the screen is small enough to be in the visitor's hand, on any page (D174). Below the smallest kiosk or wall tablet.
// Low reach brings a big screen's top within reach (wheelchair users, people with dwarfism): a screen in the hand has no such part, so it is not offered there.
// Does not own: the phone page's layout (usePhoneLayout.ts).
import { useSyncExternalStore } from 'react';

const QUERY = '(max-width: 600px), (max-height: 500px) and (pointer: coarse)';
const media = () => typeof window.matchMedia === 'function' ? window.matchMedia(QUERY) : null;
const subscribe = (changed: () => void) => { const query = media(); query?.addEventListener?.('change', changed); return () => query?.removeEventListener?.('change', changed); };
export const useHandheld = () => useSyncExternalStore(subscribe, () => media()?.matches ?? false, () => false);
