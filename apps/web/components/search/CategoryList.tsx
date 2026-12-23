'use client';
// Owns: the categories as one line of tabs that scrolls sideways, with an arrow button at an end that has more, the chosen one kept in view.
// A tablist, not pressed buttons: one choice always holds and it swaps the places below, which is what a tablist says to a screen reader.
// KeyboardNav only takes arrows inside its own panel, so the two do not meet.
// Does not own: the categories (lib/place-categories.ts), the places of the chosen one (PlaceList.tsx) or where the row stands (PlacePanel.tsx).
// Tests: tests/integration/place-panel.test.tsx
import { useCallback, useEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import type { Language } from '@wayfinding/map-engine';
import { getDirection, t } from '@wayfinding/i18n';
import { SignLabel } from '../a11y/AltText';
import { rowKeys } from './useRoving';

export const categoryTabId = (id: string) => `cat-tab-${id}`;
export const PLACES_ID = 'cat-places';

export function CategoryList({ language, items, chosen, onChoose }: { language: Language; items: readonly { id: string; name: { en: string; ar: string } }[]; chosen: string; onChoose: (id: string) => void }) {
  const row = useRef<HTMLDivElement>(null);
  const [more, setMore] = useState({ start: false, end: false });
  const rtl = getDirection(language) === 'rtl';
  const measure = useCallback(() => {
    const list = row.current; if (!list) return;
    // In a right-to-left row scrollLeft runs from 0 downwards.
    const gone = Math.abs(list.scrollLeft); const all = list.scrollWidth - list.clientWidth;
    const next = { start: gone > 1, end: all - gone > 1 };
    setMore(now => now.start === next.start && now.end === next.end ? now : next);
  }, []);
  useEffect(() => {
    measure();
    if (typeof ResizeObserver === 'undefined' || !row.current) return;
    const watcher = new ResizeObserver(measure); watcher.observe(row.current);
    return () => watcher.disconnect();
  }, [measure, items.length, language]);
  // The chosen tab is brought into the row's own view; nothing around the row moves. Again when an arrow appears or goes: it changes the row's width.
  useEffect(() => {
    const list = row.current; const tab = list?.querySelector<HTMLElement>('[aria-selected="true"]'); if (!list || !tab) return;
    const view = list.getBoundingClientRect(); const box = tab.getBoundingClientRect();
    const by = box.left < view.left ? box.left - view.left : box.right > view.right ? box.right - view.right : 0;
    if (by) list.scrollBy?.({ left: by });
  }, [chosen, language, items.length, more.start, more.end]);
  const step = (way: 1 | -1) => row.current?.scrollBy?.({ left: way * (rtl ? -1 : 1) * row.current.clientWidth * .7 });
  const Back = rtl ? ChevronRight : ChevronLeft; const Onward = rtl ? ChevronLeft : ChevronRight;
  return <div className="cat-row">
    {more.start && <button type="button" className="cat-more" tabIndex={-1} aria-label={t(language, 'back')} onClick={() => step(-1)}><Back aria-hidden="true" /></button>}
    <div ref={row} className="cat-list" role="tablist" aria-label={t(language, 'categories')} onScroll={measure} onKeyDown={rowKeys(language, items.findIndex(item => item.id === chosen), index => onChoose(items[index].id))}>
      {items.map(item => <button key={item.id} type="button" role="tab" id={categoryTabId(item.id)} className="cat-tab" aria-selected={item.id === chosen} aria-controls={PLACES_ID} tabIndex={item.id === chosen ? 0 : -1} data-choice="" data-category={item.id} onClick={() => onChoose(item.id)}>
        <span className="cat-name"><SignLabel text={item.name[language]} language={language} /></span>
      </button>)}
    </div>
    {more.end && <button type="button" className="cat-more" tabIndex={-1} aria-label={t(language, 'more')} onClick={() => step(1)}><Onward aria-hidden="true" /></button>}
  </div>;
}
