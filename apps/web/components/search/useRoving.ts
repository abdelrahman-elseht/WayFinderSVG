// Owns: the keys of a single row of choices with one Tab stop: arrows (the reading direction's way), Home and End move and choose.
// Does not own: the choices or their markup (CategoryList.tsx, PlaceList.tsx).
import type { KeyboardEvent } from 'react';
import type { Language } from '@wayfinding/map-engine';
import { getDirection } from '@wayfinding/i18n';

export function rowKeys(language: Language, at: number, choose: (index: number) => void) {
  return (event: KeyboardEvent<HTMLElement>) => {
    const items = [...event.currentTarget.querySelectorAll<HTMLButtonElement>('[data-choice]')];
    const forward = getDirection(language) === 'rtl' ? 'ArrowLeft' : 'ArrowRight'; const backward = forward === 'ArrowLeft' ? 'ArrowRight' : 'ArrowLeft';
    const next = event.key === forward ? (at + 1) % items.length : event.key === backward ? (at - 1 + items.length) % items.length
      : event.key === 'Home' ? 0 : event.key === 'End' ? items.length - 1 : null;
    if (next === null || !items.length) return;
    event.preventDefault(); choose(next); items[next].focus({ preventScroll: true });
  };
}
