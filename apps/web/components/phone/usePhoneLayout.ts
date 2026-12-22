'use client';
// Owns: whether this page is laid out for a phone (T302): a visitor page (never a big screen, whatever its size: P2) in a phone-sized window.
// A scanned code is taken for a phone while the server renders it, so its first paint already has the right shape.
import { useSyncExternalStore } from 'react';
import { usePageRole } from '../venue/VenueProvider';

/** Also a phone held sideways: wide, but very low. */
const QUERY = '(max-width: 800px), (max-height: 500px) and (pointer: coarse)';
const media = () => typeof window.matchMedia === 'function' ? window.matchMedia(QUERY) : null;
const subscribe = (changed: () => void) => { const query = media(); query?.addEventListener?.('change', changed); return () => query?.removeEventListener?.('change', changed); };

export function usePhoneLayout(scanned: boolean): boolean {
  const role = usePageRole();
  const small = useSyncExternalStore(subscribe, () => media()?.matches ?? false, () => scanned);
  return role ? role.kind === 'visitor' && small : scanned;
}
