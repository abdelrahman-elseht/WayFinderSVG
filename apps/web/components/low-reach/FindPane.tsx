'use client';
// Owns: Low reach "find a place" (D167): the search field with the language switch opposite, the quick places, the visitor's categories and
// sub-categories (one row; a category with sub-categories turns the row into them, with a way back) and the places with their pictures, paged by two
// buttons. Typing searches every floor and replaces the categories with the results.
// Does not own: the search, its state or the chosen category (WayfindingApp passes them: room stepping follows the same list), the category tree
// (lib/place-categories.ts), a place's button (../search/PlaceRow.tsx) or the quick places (../quick/QuickPlaces.tsx).
// Tests: tests/integration/low-reach.test.tsx
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { ArrowLeft, ArrowRight, Check, ChevronDown, ChevronUp, Search, X } from 'lucide-react';
import type { Language, Room, RoomContent } from '@wayfinding/map-engine';
import { getDirection, t } from '@wayfinding/i18n';
import { categoryTree } from '../../lib/place-categories';
import { useVenue } from '../venue/VenueProvider';
import { SignLabel } from '../a11y/AltText';
import { CategoryList, categoryTabId, PLACES_ID } from '../search/CategoryList';
import { PlaceGroups } from '../search/PlaceGroups';
import { PlaceRow, type PlaceRowData } from '../search/PlaceRow';
import { rowKeys } from '../search/useRoving';

export function FindPane({ language, lang, quick, query, onQuery, category, onCategory, places, results, floors, floorId, selectedId, highlightId, onChoose, content, floorRooms, accessibleOnly, onAccessibleOnly }: {
  language: Language; /** The language switch. */ lang: ReactNode; quick: ReactNode;
  query: string; onQuery: (value: string) => void; category: string; onCategory: (value: string) => void;
  /** The listed places of the floor shown: they name the categories. */ places: readonly PlaceRowData[];
  /** What is listed: the floor's places of the chosen category, or what the query finds on every floor. */ results: readonly PlaceRowData[];
  floors: readonly { id: string; name: string }[]; floorId: string;
  selectedId: string | null; highlightId: string | null; onChoose: (id: string) => void;
  /** Routes use verified accessible ways only; unknown accessibility is excluded (the app's filter). */ accessibleOnly: boolean; onAccessibleOnly: (value: boolean) => void;
  content: (room: PlaceRowData) => RoomContent | undefined; floorRooms: (floorId: string) => readonly Room[];
}) {
  const searching = query.trim() !== '';
  const all = { id: 'all', name: { en: t('en', 'allChoices'), ar: t('ar', 'allChoices') } };
  const tree = categoryTree(places, useVenue().venue.categories);
  const top = tree.find(node => node.id === category || node.children?.some(child => child.id === category));
  const subs = top?.children?.length ? [{ id: top.id, label: t(language, 'allChoices') }, ...top.children.map(child => ({ id: child.id, label: child.name[language] }))] : null;
  const at = subs ? Math.max(0, subs.findIndex(item => item.id === category)) : 0;
  const Arrow = getDirection(language) === 'rtl' ? ArrowRight : ArrowLeft;
  // Typing searches everything: the category chosen before does not narrow it.
  const type = (value: string) => { if (category !== 'all') onCategory('all'); onQuery(value); };
  // The pager: a step of the list's own height, each button off at its end.
  const list = useRef<HTMLDivElement>(null);
  const [ends, setEnds] = useState({ start: true, end: true });
  const measure = useCallback(() => {
    const box = list.current; if (!box) return;
    const next = { start: box.scrollTop <= 1, end: box.scrollHeight - box.scrollTop - box.clientHeight <= 1 };
    setEnds(now => now.start === next.start && now.end === next.end ? now : next);
  }, []);
  useEffect(() => { if (list.current) list.current.scrollTop = 0; }, [category, query, floorId]);
  useEffect(() => {
    measure();
    if (typeof ResizeObserver === 'undefined' || !list.current) return;
    const watch = new ResizeObserver(measure); watch.observe(list.current);
    return () => watch.disconnect();
  }, [measure, results, language]);
  const page = (way: 1 | -1) => list.current?.scrollBy?.({ top: way * list.current.clientHeight * .8 });
  const count = results.length === 1 ? t(language, 'lrRoomCountOne') : t(language, 'lrRoomCount').replace('{n}', String(results.length));
  const groups = !searching ? [{ id: floorId, name: null, places: results }]
    : [...floors].sort((a, b) => Number(b.id === floorId) - Number(a.id === floorId)).map(floor => ({ id: floor.id, name: floors.length > 1 ? floor.name : null, places: results.filter(room => room.floorId === floor.id) })).filter(group => group.places.length);
  return <div className="lr-find">
    <div className="lr-top">
      <div className="lr-search">
        <Search className="lr-icon" aria-hidden="true" />
        <label className="sr-only" htmlFor="lr-room-search">{t(language, 'search')}</label>
        <input id="lr-room-search" type="search" autoComplete="off" value={query} placeholder={t(language, 'searchPlaceholder')} onChange={event => type(event.target.value)} data-testid="lr-search" />
        {query && <button type="button" className="lr-btn lr-clear" onClick={() => onQuery('')} aria-label={t(language, 'clearSearch')} data-testid="lr-clear"><X className="lr-icon" aria-hidden="true" /></button>}
      </div>
      {lang}
    </div>
    <div className="lr-find-body">
      {quick}
      <div className="lr-browse">
        <div className="lr-cats">
        {!searching && (subs ? <div className="cat-children lr-subs" role="group" aria-label={top!.name[language]} onKeyDown={rowKeys(language, at, index => onCategory(subs[index].id))} data-testid="lr-subcategories">
          <button type="button" className="lr-subs-back" data-testid="lr-category-back" onClick={() => onCategory('all')}><Arrow className="lr-icon" aria-hidden="true" /><SignLabel text={top!.name[language]} language={language} /></button>
          {subs.map((item, index) => <button key={item.id} type="button" data-choice="" data-category={item.id} aria-pressed={index === at} tabIndex={index === at ? 0 : -1} onClick={() => onCategory(item.id)}><SignLabel text={item.label} language={language} /></button>)}
        </div> : <CategoryList language={language} items={[all, ...tree]} chosen={top?.id ?? 'all'} onChoose={onCategory} />)}
        <button type="button" className="lr-accessible" aria-pressed={accessibleOnly} onClick={() => onAccessibleOnly(!accessibleOnly)} data-testid="lr-accessible">
          <span className="lr-check" aria-hidden="true"><Check className="lr-icon" /></span><span><SignLabel text={t(language, 'accessibleOnly')} language={language} /></span>
        </button>
        </div>
        <div className="lr-results">
          <div ref={list} className="lr-list" onScroll={measure} data-testid="lr-room-list" {...(searching || subs ? { role: 'group', 'aria-label': t(language, 'searchResults') } : { id: PLACES_ID, role: 'tabpanel', 'aria-labelledby': categoryTabId(top?.id ?? 'all') })}>
            <PlaceGroups groups={groups} row={room => <PlaceRow key={room.id} language={language} room={room} selected={selectedId === room.id} highlighted={highlightId === room.id} onChoose={onChoose}
              thumb={{ content: content(room), floorRooms: floorRooms(room.floorId) }} floorName={searching ? floors.find(floor => floor.id === room.floorId)?.name : undefined} />} />
            {results.length === 0 && <p className="lr-empty">{t(language, 'noResults')}</p>}
          </div>
          {!(ends.start && ends.end) && <div className="lr-pager">
            <button type="button" className="lr-btn" data-testid="lr-page-up" aria-label={t(language, 'lrScrollUp')} disabled={ends.start} onClick={() => page(-1)}><ChevronUp className="lr-icon" aria-hidden="true" /></button>
            <button type="button" className="lr-btn" data-testid="lr-page-down" aria-label={t(language, 'lrScrollDown')} disabled={ends.end} onClick={() => page(1)}><ChevronDown className="lr-icon" aria-hidden="true" /></button>
          </div>}
        </div>
        <p className="sr-only" role="status" data-testid="lr-count">{count}</p>
      </div>
    </div>
  </div>;
}
