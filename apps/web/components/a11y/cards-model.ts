// Owns: the seven choice cards of the accessibility panel: which settings each card sets, how cards that are on together combine, what turning a
// card off undoes (only what that card set; a change made by hand stays), and the lift rule of the wheelchair card. Pure: no React, DOM or storage.
// Does not own: the settings themselves (settings-model.ts), where the state is kept (a11y-store.ts) or how a card looks (QuickActionsPanel.tsx).
// Tests: tests/unit/a11y-cards-model.test.ts
import { TEXT_SCALES, CAPTION_SCALES, sanitizeA11y, type A11ySettings, type ColourMode } from './settings-model';

/** Display order, which is also the merge order: a later card wins a setting both set (bright light over pale colours, hardly see over both). */
export const CARD_IDS = ['wheelchair', 'pale', 'colours', 'light', 'sight', 'hearing', 'simple'] as const;
export type CardId = (typeof CARD_IDS)[number];
/** Red, green, blue, all. */
export const COLOUR_PICKS = ['protanopia', 'deuteranopia', 'tritanopia', 'monochrome'] as const satisfies readonly ColourMode[];
export type ColourPick = (typeof COLOUR_PICKS)[number];

export interface CardsState {
  on: CardId[];
  pick: ColourPick;
  /** One entry per setting a card holds now: the value it had before. A change by hand removes the entry, so no card undoes it. */
  before: Partial<A11ySettings>;
}
export const NO_CARDS: Readonly<CardsState> = Object.freeze({ on: [], pick: 'deuteranopia', before: {} }) as CardsState;

/** What one card sets. */
/** `phone`: a screen in the hand, where there is no Low reach (D-academy-6). */
export function cardSettings(id: CardId, pick: ColourPick, phone = false): Partial<A11ySettings> {
  switch (id) {
    case 'wheelchair': return phone ? {} : { lowReach: true };
    case 'pale': return { contrast: 'high' };
    case 'colours': return { colour: pick };
    case 'light': return { contrast: 'dark', reducedMotion: true };
    case 'sight': return { textSize: TEXT_SCALES.length - 1, contrast: 'yellow', voiceMuted: false };
    case 'hearing': return { captions: true, captionSize: CAPTION_SCALES.length - 1 };
    case 'simple': return { simplified: true };
  }
}
export const combinedSettings = (on: readonly CardId[], pick: ColourPick, phone = false): Partial<A11ySettings> =>
  CARD_IDS.filter(id => on.includes(id)).reduce<Partial<A11ySettings>>((all, id) => ({ ...all, ...cardSettings(id, pick, phone) }), {});

export interface CardChange { cards: CardsState; patch: Partial<A11ySettings> }

export function toggleCard(cards: CardsState, settings: A11ySettings, id: CardId, phone = false): CardChange {
  const turningOn = !cards.on.includes(id);
  const on = turningOn ? [...cards.on, id] : cards.on.filter(item => item !== id);
  const wanted = combinedSettings(on, cards.pick, phone) as Record<string, unknown>;
  const before = { ...cards.before } as Record<string, unknown>; const patch: Record<string, unknown> = {};
  // A wheelchair card turned on at a big screen still has its setting to give back if the page is narrow when it is turned off.
  for (const key of Object.keys(cardSettings(id, cards.pick, phone && turningOn))) {
    const now = settings[key as keyof A11ySettings];
    if (turningOn) {
      if (now === wanted[key]) continue;
      if (!(key in before)) before[key] = now;
      patch[key] = wanted[key];
    } else if (key in before) {
      if (key in wanted) patch[key] = wanted[key];
      else { patch[key] = before[key]; delete before[key]; }
    }
  }
  return { cards: { ...cards, on, before: before as Partial<A11ySettings> }, patch: patch as Partial<A11ySettings> };
}

export function pickColour(cards: CardsState, settings: A11ySettings, pick: ColourPick): CardChange {
  if (!cards.on.includes('colours') || settings.colour === pick) return { cards: { ...cards, pick }, patch: {} };
  return { cards: { ...cards, pick, before: { colour: settings.colour, ...cards.before } }, patch: { colour: pick } };
}

/** The visitor changed these settings by hand: no card holds them any more. Closing Low reach also takes the wheelchair card off (D-academy-6), so a card
    that is on always means what it says. `next` is the settings after the change. */
export function handChange(cards: CardsState, keys: readonly (keyof A11ySettings)[], next?: A11ySettings): CardsState {
  if (keys.includes('lowReach') && next && !next.lowReach && cards.on.includes('wheelchair')) cards = { ...cards, on: cards.on.filter(id => id !== 'wheelchair') };
  if (!keys.some(key => key in cards.before)) return cards;
  const before = { ...cards.before };
  for (const key of keys) delete before[key];
  return { ...cards, before };
}

/** The lift rule: only the wheelchair card. Low reach by itself never turns it on. */
export const liftOnly = (cards: CardsState) => cards.on.includes('wheelchair');

/** Why there is no route between floors while the lift rule is on (here, not in strings.ts: the app needs it without the panel). */
export const NO_LIFT_ROUTE = {
  en: 'No lift route to this place is mapped. The escalator is not used while the wheelchair choice is on.',
  ar: 'مفيش طريق بالمصعد مرسوم للمكان ده. السلم المتحرك مش بيتستخدم طول ما اختيار الكرسي المتحرك شغال.',
};

/** Stored values are untrusted. */
export function sanitizeCards(raw: unknown): CardsState {
  const source = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const on = CARD_IDS.filter(id => Array.isArray(source.on) && source.on.includes(id));
  const pick = COLOUR_PICKS.includes(source.pick as ColourPick) ? source.pick as ColourPick : NO_CARDS.pick;
  const stored = (source.before && typeof source.before === 'object' ? source.before : {}) as Record<string, unknown>;
  const clean = sanitizeA11y(stored);
  const before = Object.fromEntries(Object.keys(stored).filter(key => key in clean).map(key => [key, clean[key as keyof A11ySettings]]));
  return { on, pick, before };
}
