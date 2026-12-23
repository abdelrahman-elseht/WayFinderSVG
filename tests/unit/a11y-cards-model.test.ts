// The choice cards: what each sets, how they combine, what turning one off undoes, and the lift rule.
import { describe, expect, it } from 'vitest';
import { CARD_IDS, NO_CARDS, cardSettings, combinedSettings, handChange, liftOnly, pickColour, sanitizeCards, toggleCard, type CardChange, type CardId, type CardsState } from '../../apps/web/components/a11y/cards-model';
import { DEFAULT_A11Y, type A11ySettings } from '../../apps/web/components/a11y/settings-model';

let cards: CardsState; let settings: A11ySettings;
const reset = (patch: Partial<A11ySettings> = {}) => { cards = NO_CARDS; settings = { ...DEFAULT_A11Y, ...patch }; };
const apply = (change: CardChange) => { cards = change.cards; settings = { ...settings, ...change.patch }; };
const tap = (id: CardId, phone = false) => apply(toggleCard(cards, settings, id, phone));
const hand = (patch: Partial<A11ySettings>) => { cards = handChange(cards, Object.keys(patch) as (keyof A11ySettings)[]); settings = { ...settings, ...patch }; };

describe('choice cards', () => {
  it('each card sets its own settings, and turning it off puts them back', () => {
    for (const id of CARD_IDS) {
      reset(); tap(id); expect(settings).toMatchObject(cardSettings(id, 'deuteranopia')); tap(id);
      expect(settings, id).toEqual(DEFAULT_A11Y); expect(cards.before, id).toEqual({});
    }
  });
  it('combines: pale with bright light is white on dark, and hardly see wins over both, in any order', () => {
    expect(combinedSettings(['light', 'pale'], 'deuteranopia').contrast).toBe('dark');
    expect(combinedSettings(['sight', 'light', 'pale'], 'deuteranopia').contrast).toBe('yellow');
    reset(); tap('light'); tap('pale'); expect(settings.contrast).toBe('dark');
    tap('light'); expect(settings).toMatchObject({ contrast: 'high', reducedMotion: false });
    tap('pale'); expect(settings.contrast).toBe('default');
  });
  it('undoes only what the card set: what was on by hand before stays on', () => {
    reset({ lowReach: true, reducedMotion: true }); tap('wheelchair'); tap('light'); tap('wheelchair'); tap('light');
    expect(settings).toMatchObject({ lowReach: true, reducedMotion: true, contrast: 'default' });
    reset({ contrast: 'high' }); tap('light'); tap('light'); expect(settings.contrast).toBe('high');
  });
  it('a change made by hand after the card stays when the card goes', () => {
    reset(); tap('sight'); hand({ textSize: 2 }); tap('sight'); expect(settings).toMatchObject({ textSize: 2, contrast: 'default' });
    reset(); tap('light'); hand({ contrast: 'yellow' }); tap('pale'); expect(settings.contrast).toBe('dark'); tap('pale'); tap('light'); expect(settings.contrast).toBe('yellow');
  });
  it('colours start at green, and the choice can change while the card is on', () => {
    reset(); tap('colours'); expect(settings.colour).toBe('deuteranopia');
    apply(pickColour(cards, settings, 'tritanopia')); expect(settings.colour).toBe('tritanopia');
    tap('colours'); expect(settings.colour).toBe('default'); tap('colours'); expect(settings.colour).toBe('tritanopia');
  });
  it('only the wheelchair card sets the lift rule, and on a phone it sets nothing else', () => {
    reset({ lowReach: true }); expect(liftOnly(cards)).toBe(false);
    reset(); tap('wheelchair', true); expect(liftOnly(cards)).toBe(true); expect(settings).toEqual(DEFAULT_A11Y);
    tap('wheelchair', true); expect(liftOnly(cards)).toBe(false);
  });
  it('reads stored values without trusting them', () => {
    expect(sanitizeCards(null)).toMatchObject({ on: [], pick: 'deuteranopia', before: {} });
    expect(sanitizeCards({ on: ['simple', 'nonsense', 'wheelchair'], pick: 'x', before: { contrast: 'purple', nope: 1, textSize: 2 } })).toEqual({ on: ['wheelchair', 'simple'], pick: 'deuteranopia', before: { contrast: 'default', textSize: 2 } });
  });
});
