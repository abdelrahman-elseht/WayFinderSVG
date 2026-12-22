// Owns: the logos whose file did not load (D130): their blocks go back to the plain name, laid out without a gap. Tried again after a while, since a screen can lose its network for a moment.
// Does not own: loading (roofLogoAtlas.ts) or the layout (roofTextLayout.ts).
import { useMemo, useSyncExternalStore } from 'react';

/** Doubles up to an hour, so a file that is gone for good does not move the name back and forth all day. */
let tryAgainMs = 5 * 60_000;
let broken: ReadonlySet<string> = new Set();
const listeners = new Set<() => void>();
const tell = () => listeners.forEach(listener => listener());
export function reportBrokenLogo(url: string) {
  if (broken.has(url)) return;
  if (!broken.size) setTimeout(() => { broken = new Set(); tell(); }, tryAgainMs);
  if (!broken.size) tryAgainMs = Math.min(tryAgainMs * 2, 60 * 60_000);
  broken = new Set([...broken, url]); tell();
}
const subscribe = (listener: () => void) => { listeners.add(listener); return () => { listeners.delete(listener); }; };
const NONE: ReadonlySet<string> = new Set();

/** The same blocks, without the logos that did not load. The same array when all are fine. */
export function useWorkingLogos<T extends { logo?: string }>(blocks: T[]): T[] {
  const bad = useSyncExternalStore(subscribe, () => broken, () => NONE);
  return useMemo(() => bad.size && blocks.some(block => block.logo && bad.has(block.logo)) ? blocks.map(block => block.logo && bad.has(block.logo) ? { ...block, logo: undefined } : block) : blocks, [blocks, bad]);
}
