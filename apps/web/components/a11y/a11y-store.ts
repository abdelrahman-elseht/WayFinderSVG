// Owns: the one per-visitor accessibility state: a tiny external store (React useSyncExternalStore), kept in sessionStorage with a
// memory fallback, never sent to a server. Also owns the colour theme handle (a lazy-loaded palette swap) and the root attribute applier.
// Does not own: option definitions (settings-model.ts), what a choice card sets (cards-model.ts), colour maths (colour-modes.ts, imported lazily), UI (QuickActions*.tsx).
// Idle with every option off: no listeners are attached by this file and nothing renders.
// Tests: tests/unit/a11y-store.test.ts
import { useSyncExternalStore } from 'react';
import { mapPalette } from '../palette';
import { DEFAULT_A11Y, ROOT_ATTRIBUTE_NAMES, needsColourModule, rootAttributes, sanitizeA11y, type A11ySettings } from './settings-model';
import type { MapTheme } from './colour-modes';
import { NO_CARDS, handChange, liftOnly, pickColour, sanitizeCards, toggleCard, type CardChange, type CardId, type CardsState, type ColourPick } from './cards-model';

const STORAGE_KEY = 'wayfinding.a11y.v1';
const CARDS_KEY = 'wayfinding.a11y.cards.v1';
export const DEFAULT_THEME: MapTheme = { key: 'default|default', palette: mapPalette, color: hex => hex };

interface Snapshot { settings: A11ySettings; cards: CardsState; theme: MapTheme; filter: string | null }
const EMPTY: Snapshot = { settings: DEFAULT_A11Y, cards: NO_CARDS, theme: DEFAULT_THEME, filter: null };
let snapshot: Snapshot = EMPTY;
let hydrated = false;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach(listener => listener());

function readStored(): A11ySettings {
  try { return sanitizeA11y(JSON.parse(window.sessionStorage.getItem(STORAGE_KEY) ?? 'null')); } catch { return DEFAULT_A11Y; }
}
let stored = true;
function writeStored(settings: A11ySettings) {
  if (!stored) return;
  try { if (settings === DEFAULT_A11Y) window.sessionStorage.removeItem(STORAGE_KEY); else window.sessionStorage.setItem(STORAGE_KEY, JSON.stringify(settings)); } catch { /* memory only */ }
}

function readCards(): CardsState {
  try { const raw = window.sessionStorage.getItem(CARDS_KEY); return raw ? sanitizeCards(JSON.parse(raw)) : NO_CARDS; } catch { return NO_CARDS; }
}
function writeCards(cards: CardsState) {
  if (!stored) return;
  try { if (cards === NO_CARDS) window.sessionStorage.removeItem(CARDS_KEY); else window.sessionStorage.setItem(CARDS_KEY, JSON.stringify(cards)); } catch { /* memory only */ }
}
function applyCards({ cards, patch }: CardChange) {
  const next = sanitizeA11y({ ...snapshot.settings, ...patch });
  const settings = keysEqual(next, snapshot.settings) ? snapshot.settings : next;
  snapshot = { ...snapshot, settings, cards };
  refreshTheme(settings); writeStored(settings); writeCards(cards); emit();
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
    const stored = readStored(); const cards = readCards();
    if (stored !== DEFAULT_A11Y || cards !== NO_CARDS) { snapshot = { ...snapshot, settings: stored, cards }; refreshTheme(stored); emit(); }
  },
  /** The CMS preview (D169): this page starts from the defaults and never reads or writes the browser's storage. Call before anything draws. */
  memoryOnly() { if (typeof window !== 'undefined') { hydrated = true; stored = false; } },
  get: () => snapshot.settings,
  getTheme: () => snapshot.theme,
  getFilter: () => snapshot.filter,
  getCards: () => snapshot.cards,
  /** A choice card of the panel (cards-model.ts). */
  toggleCard(id: CardId, phone = false) { applyCards(toggleCard(snapshot.cards, snapshot.settings, id, phone)); },
  pickColour(pick: ColourPick) { applyCards(pickColour(snapshot.cards, snapshot.settings, pick)); },
  /** A change by hand: it takes the setting away from any card that held it. */
  set(patch: Partial<A11ySettings>) {
    const next = sanitizeA11y({ ...snapshot.settings, ...patch });
    if (keysEqual(next, snapshot.settings)) return;
    const cards = handChange(snapshot.cards, (Object.keys(next) as (keyof A11ySettings)[]).filter(key => next[key] !== snapshot.settings[key]), next);
    if (cards !== snapshot.cards) writeCards(cards);
    snapshot = { ...snapshot, settings: next, cards };
    refreshTheme(next); writeStored(next); emit();
  },
  reset() {
    if (snapshot.settings === DEFAULT_A11Y && snapshot.cards === NO_CARDS) return;
    snapshot = { ...snapshot, settings: DEFAULT_A11Y, cards: NO_CARDS };
    refreshTheme(DEFAULT_A11Y); writeStored(DEFAULT_A11Y); writeCards(NO_CARDS); emit();
  },
  subscribe(listener: () => void) { listeners.add(listener); return () => { listeners.delete(listener); }; },
  /** Test helper: forgets everything, including the hydration flag. */
  _resetForTests() { snapshot = EMPTY; hydrated = false; stored = true; themeRequest++; try { window.sessionStorage.removeItem(STORAGE_KEY); window.sessionStorage.removeItem(CARDS_KEY); } catch { /* none */ } },
};
function keysEqual(a: A11ySettings, b: A11ySettings) { return (Object.keys(a) as (keyof A11ySettings)[]).every(key => a[key] === b[key]); }

/** Subscribes to one field or derived primitive; a component re-renders only when that value changes. */
export function useA11y<T>(select: (settings: A11ySettings) => T): T {
  return useSyncExternalStore(a11yStore.subscribe, () => select(snapshot.settings), () => select(DEFAULT_A11Y));
}
export const useA11ySettings = () => useSyncExternalStore(a11yStore.subscribe, a11yStore.get, () => DEFAULT_A11Y);
export const useMapTheme = () => useSyncExternalStore(a11yStore.subscribe, a11yStore.getTheme, () => DEFAULT_THEME);
export const useCards = () => useSyncExternalStore(a11yStore.subscribe, a11yStore.getCards, () => NO_CARDS);
/** The wheelchair card is on: a route to another floor takes the lift without asking. */
export const useLiftOnly = () => useSyncExternalStore(a11yStore.subscribe, () => liftOnly(snapshot.cards), () => false);
export const useDomFilter = () => useSyncExternalStore(a11yStore.subscribe, a11yStore.getFilter, () => null);

/** Writes the settings to the document root as data attributes (the CSS keys on them) and removes stale ones. */
export function applyRootAttributes(root: HTMLElement, settings: A11ySettings) {
  const wanted = rootAttributes(settings);
  for (const name of ROOT_ATTRIBUTE_NAMES) { const value = wanted[name]; if (value === undefined) root.removeAttribute(name); else if (root.getAttribute(name) !== value) root.setAttribute(name, value); }
}
