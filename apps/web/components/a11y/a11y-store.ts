// Owns: the one per-visitor accessibility state: a tiny external store (React useSyncExternalStore), kept in sessionStorage with a
// memory fallback, never sent to a server. Also owns the colour theme handle (a lazy-loaded palette swap) and the root attribute applier.
// Does not own: option definitions (settings-model.ts), colour maths (colour-modes.ts, imported lazily), UI (QuickActions*.tsx).
// Idle with every option off: no listeners are attached by this file and nothing renders.
// Tests: tests/unit/a11y-store.test.ts
import { useSyncExternalStore } from 'react';
import { mapPalette } from '../palette';
import { DEFAULT_A11Y, ROOT_ATTRIBUTE_NAMES, needsColourModule, rootAttributes, sanitizeA11y, type A11ySettings } from './settings-model';
import type { MapTheme } from './colour-modes';

const STORAGE_KEY = 'wayfinding.a11y.v1';
export const DEFAULT_THEME: MapTheme = { key: 'default|default', palette: mapPalette, color: hex => hex, inkInvert: false };

interface Snapshot { settings: A11ySettings; theme: MapTheme; filter: string | null }
let snapshot: Snapshot = { settings: DEFAULT_A11Y, theme: DEFAULT_THEME, filter: null };
let hydrated = false;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach(listener => listener());

function readStored(): A11ySettings {
  try { return sanitizeA11y(JSON.parse(window.sessionStorage.getItem(STORAGE_KEY) ?? 'null')); } catch { return DEFAULT_A11Y; }
}
function writeStored(settings: A11ySettings) {
  try { if (settings === DEFAULT_A11Y) window.sessionStorage.removeItem(STORAGE_KEY); else window.sessionStorage.setItem(STORAGE_KEY, JSON.stringify(settings)); } catch { /* memory only */ }
}

/** Loads the colour module only when a contrast or colour mode is on; until it arrives the theme stays as it was. */
let themeRequest = 0;
function refreshTheme(settings: A11ySettings) {
  const request = ++themeRequest;
  if (!needsColourModule(settings)) { if (snapshot.theme !== DEFAULT_THEME || snapshot.filter) snapshot = { ...snapshot, theme: DEFAULT_THEME, filter: null }; return; }
  void import('./colour-modes').then(modes => {
    if (request !== themeRequest) return;
    snapshot = { ...snapshot, theme: modes.mapThemeFor(settings.contrast, settings.colour), filter: modes.domFilterMarkup(settings.contrast, settings.colour) };
    emit();
  });
}

export const a11yStore = {
  /** Reads sessionStorage once, on the client, after hydration. */
  hydrate() {
    if (hydrated || typeof window === 'undefined') return;
    hydrated = true;
    const stored = readStored();
    if (stored !== DEFAULT_A11Y) { snapshot = { ...snapshot, settings: stored }; refreshTheme(stored); emit(); }
  },
  get: () => snapshot.settings,
  getTheme: () => snapshot.theme,
  getFilter: () => snapshot.filter,
  set(patch: Partial<A11ySettings>) {
    const next = sanitizeA11y({ ...snapshot.settings, ...patch });
    if (keysEqual(next, snapshot.settings)) return;
    snapshot = { ...snapshot, settings: next };
    refreshTheme(next); writeStored(next); emit();
  },
  reset() {
    if (snapshot.settings === DEFAULT_A11Y) return;
    snapshot = { ...snapshot, settings: DEFAULT_A11Y };
    refreshTheme(DEFAULT_A11Y); writeStored(DEFAULT_A11Y); emit();
  },
  subscribe(listener: () => void) { listeners.add(listener); return () => { listeners.delete(listener); }; },
  /** Test helper: forgets everything, including the hydration flag. */
  _resetForTests() { snapshot = { settings: DEFAULT_A11Y, theme: DEFAULT_THEME, filter: null }; hydrated = false; themeRequest++; try { window.sessionStorage.removeItem(STORAGE_KEY); } catch { /* none */ } },
};
function keysEqual(a: A11ySettings, b: A11ySettings) { return (Object.keys(a) as (keyof A11ySettings)[]).every(key => a[key] === b[key]); }

/** Subscribes to one field or derived primitive; a component re-renders only when that value changes. */
export function useA11y<T>(select: (settings: A11ySettings) => T): T {
  return useSyncExternalStore(a11yStore.subscribe, () => select(snapshot.settings), () => select(DEFAULT_A11Y));
}
export const useA11ySettings = () => useSyncExternalStore(a11yStore.subscribe, a11yStore.get, () => DEFAULT_A11Y);
export const useMapTheme = () => useSyncExternalStore(a11yStore.subscribe, a11yStore.getTheme, () => DEFAULT_THEME);
export const useDomFilter = () => useSyncExternalStore(a11yStore.subscribe, a11yStore.getFilter, () => null);

/** Writes the settings to the document root as data attributes (the CSS keys on them) and removes stale ones. */
export function applyRootAttributes(root: HTMLElement, settings: A11ySettings) {
  const wanted = rootAttributes(settings);
  for (const name of ROOT_ATTRIBUTE_NAMES) { const value = wanted[name]; if (value === undefined) root.removeAttribute(name); else if (root.getAttribute(name) !== value) root.setAttribute(name, value); }
}
