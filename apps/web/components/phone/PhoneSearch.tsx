'use client';
// Owns: the phone's search (D171): the field with the floor choice and close button, the accessible-routes box, then the categories as large buttons
// and "All places"; a pressed one shows Back, its name and its places of every floor, the visitor's floor first; typing shows results over everything.
// The keyboard opens only when the field is tapped: opening puts the focus on the heading.
// Does not own: the search itself (WayfindingApp), the floor choice's list, a category's places or a place's row (../search/), the categories
// (../../lib/place-categories.ts) or what choosing a place does.
// Tests: tests/integration/phone-search.test.tsx
import { useEffect, useRef, useState } from 'react';
import { ChevronLeft, Search, X } from 'lucide-react';
import type { Language, Room, RoomContent } from '@wayfinding/map-engine';
import { getDirection, t } from '@wayfinding/i18n';
import { categoryTree, type CategoryNode } from '../../lib/place-categories';
import { useVenue } from '../venue/VenueProvider';
import { SignLabel } from '../a11y/AltText';
import { ALL_FLOORS, FloorDropdown } from '../search/FloorDropdown';
import { PlaceList } from '../search/PlaceList';
import { PlaceRow, type PlaceRowData } from '../search/PlaceRow';
import { useMore } from '../search/useMore';
import { p } from './strings';

const ALL_PLACES = 'all-places';

export interface PhoneSearchProps {
  language: Language; floors: readonly { id: string; name: string }[];
  /** The floor the visitor stands on: its places come first. */ here: string;
  query: string; onQuery: (value: string) => void;
  /** Every listed place, of every floor. */ places: readonly PlaceRowData[];
  /** What the typed query finds, in the order to show it. */ found: readonly PlaceRowData[];
  content: (room: PlaceRowData) => RoomContent | undefined; floorRooms: (floorId: string) => readonly Room[];
  /** Search is on screen: every floor's rooms and photos are wanted for the thumbnails. */ onShown: () => void;
  selectedId: string | null; onPlace: (id: string) => void;
  accessibleOnly: boolean; onAccessibleOnly: (value: boolean) => void;
}

export function PhoneSearch({ onClose, ...props }: PhoneSearchProps & { onClose: () => void }) {
  const { language, floors, here } = props;
  const [floor, setFloor] = useState(ALL_FLOORS); const [view, setView] = useState<string | null>(null);
  const heading = useRef<HTMLHeadingElement>(null); const title = useRef<HTMLHeadingElement>(null); const body = useRef<HTMLDivElement>(null);
  const came = useRef<string | null>(null); const more = useMore();
  const venue = useVenue().venue;
  const searching = props.query.trim() !== '';
  const onFloors = (list: readonly PlaceRowData[]) => floor === ALL_FLOORS ? list : list.filter(room => room.floorId === floor);
  const listed = onFloors(props.places);
  const tree = categoryTree(listed, venue.categories);
  // The visitor's floor first, then the floors in the building's order.
  const rank = (room: PlaceRowData) => room.floorId === here ? -1 : floors.findIndex(item => item.id === room.floorId);
  const sorted = (list: readonly PlaceRowData[]) => [...list].sort((a, b) => rank(a) - rank(b));
  const node: CategoryNode<PlaceRowData> | undefined = view === ALL_PLACES ? { id: ALL_PLACES, name: { en: t('en', 'allPlaces'), ar: t('ar', 'allPlaces') }, places: [...listed] } : tree.find(item => item.id === view);
  // A category the chosen floor does not have is not offered, as on the big screen: back to the buttons.
  useEffect(() => { if (view !== null && !node) setView(null); }, [view, node]);
  useEffect(() => { heading.current?.focus({ preventScroll: true }); props.onShown(); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  // Into a list: its name takes the focus. Back: the button that was pressed.
  useEffect(() => {
    if (body.current) body.current.scrollTop = 0;
    if (view) title.current?.focus({ preventScroll: true });
    else if (came.current) body.current?.querySelector<HTMLElement>(`[data-view="${came.current}"]`)?.focus();
  }, [view]);
  const open = (id: string) => { came.current = id; setView(id); };
  const row = (room: PlaceRowData, shown: boolean) => <PlaceRow key={room.id} language={language} room={room} selected={props.selectedId === room.id}
    onChoose={id => { onClose(); props.onPlace(id); }} thumb={shown ? { content: props.content(room), floorRooms: props.floorRooms(room.floorId) } : undefined}
    floorShown={floors.find(item => item.id === room.floorId)?.name} />;
  const results = searching ? onFloors(props.found) : [];
  const choice = (id: string, name: string, extra = '') => <button key={id} type="button" className={`ph-cat${extra}`} data-view={id} onClick={() => open(id)}><SignLabel text={name} language={language} /></button>;
  return <section className="ph-search" data-testid="phone-search" onKeyDown={event => { if (event.key === 'Escape') onClose(); }}>
    <h2 ref={heading} className="sr-only" tabIndex={-1}>{t(language, 'search')}</h2>
    <div className="ph-search-bar"><label className="sr-only" htmlFor="phone-search-input">{t(language, 'search')}</label><Search aria-hidden="true" />
      <input id="phone-search-input" type="search" enterKeyHint="search" autoComplete="off" value={props.query} placeholder={p(language, 'searchPlaceholder')} onChange={event => props.onQuery(event.target.value)} />
      {floors.length > 1 && <FloorDropdown language={language} floors={floors} value={floor} onChange={setFloor} />}
      <button type="button" className="ph-icon" aria-label={p(language, 'closeSearch')} onClick={onClose} data-testid="phone-search-close"><X aria-hidden="true" /></button></div>
    <div ref={element => { body.current = element; more(element); }} className="ph-body" data-testid="phone-list">
      <label className="ph-check"><input type="checkbox" checked={props.accessibleOnly} onChange={event => props.onAccessibleOnly(event.target.checked)} />{t(language, 'accessibleOnly')}</label>
      {searching && <div className="ph-list" role="group" aria-label={p(language, 'results')}>{results.map(room => row(room, true))}
        {!results.length && <p className="ph-note">{t(language, 'noResults')}</p>}</div>}
      {/* Kept while typing, so that clearing the text comes back to the same place and sub-category. */}
      {node ? <div className="ph-browse" hidden={searching}>
        <div className="ph-browse-head"><button type="button" className="ph-back" data-testid="phone-category-back" onClick={() => setView(null)}><ChevronLeft aria-hidden="true" style={{ scale: getDirection(language) === 'rtl' ? '-1 1' : undefined }} />{t(language, 'back')}</button>
          <h3 ref={title} tabIndex={-1}><SignLabel text={node.name[language]} language={language} /></h3></div>
        <div className="ph-list"><PlaceList key={node.id} language={language} node={node} shown group={list => [{ id: node.id, name: null, places: sorted(list) }]} row={room => row(room, true)} />
          {!node.places.length && <p className="ph-note">{t(language, 'noResults')}</p>}</div>
      </div> : <div className="ph-cats" role="group" aria-label={t(language, 'categories')} hidden={searching}>
        {tree.map(item => choice(item.id, item.name[language]))}
        {choice(ALL_PLACES, t(language, 'allPlaces'), ' ph-cat-all')}
      </div>}
    </div>
  </section>;
}
