'use client';
// Owns: the panel under the search field: the search field with its floor choice and close button, which floors the list shows and their order,
// the categories and places (or one result list while typing), the "Start: … · Change" line into route planning and back, and the directory notice.
// Does not own: the search itself and its state, route planning and offers content (WayfindingApp passes them), opening and closing (PlaceSearch.tsx),
// the category list and places (CategoryList.tsx, PlaceList.tsx), the thumbnail (PlaceThumb.tsx) or the categories (lib/place-categories.ts).
// Tests: tests/integration/main-screen.test.tsx, place-panel.test.tsx, listing-and-floors.test.tsx
import { useEffect, useState, type ReactNode } from 'react';
import { ChevronLeft, Search, X } from 'lucide-react';
import type { Language, Room, RoomContent } from '@wayfinding/map-engine';
import { getDirection, t } from '@wayfinding/i18n';
import { roomName } from '../../lib/display-name';
import { blockLabel, destinationBlock } from '../../lib/destination-block';
import { categoryTree } from '../../lib/place-categories';
import { useVenue } from '../venue/VenueProvider';
import { SignLabel } from '../a11y/AltText';
import { OfferMark } from '../offers/OfferMark';
import { CategoryList, categoryTabId, PLACES_ID } from './CategoryList';
import { ALL_FLOORS, FloorDropdown } from './FloorDropdown';
import { PlaceGroups, type FloorGroup } from './PlaceGroups';
import { PlaceList } from './PlaceList';
import { PlaceThumb } from './PlaceThumb';
import { useMore } from './useMore';

export type PanelTab = 'browse' | 'navigate' | 'offers';
type Row = Pick<Room, 'id' | 'code' | 'name' | 'category' | 'floorId' | 'place' | 'availability' | 'contentRef' | 'centroid'> & { polygon?: Room['polygon'] };

export interface PlacePanelProps {
  language: Language; open: boolean; onClose: () => void;
  /** The question of the closed field, kept in the open one. */ title: string;
  building: string; /** The word after the number of places. */ spacesLabel: string;
  /** browse: the places. navigate: route planning. offers: the offers list. */ tab: PanelTab; onTab: (tab: PanelTab) => void;
  /** null while no offer is live. */ offers: ReactNode | null; /** What the mall calls its offers. */ offersLabel: string;
  /** Route planning, until the route screen replaces it. */ journey: ReactNode; startName: string;
  floors: readonly { id: string; name: string }[];
  /** The floor the visitor stands on: its places come first. */ here: string;
  query: string; onQuery: (value: string) => void;
  /** Every listed place, of every floor. */ places: readonly Row[];
  /** What the typed query finds, on every floor. */ found: readonly Row[];
  selectedId: string | null; onChoose: (id: string) => void;
  content: (room: Row) => RoomContent | undefined;
  /** Every room of a floor, for the thumbnails' pieces of drawing. */ floorRooms: (floorId: string) => readonly Room[];
  emptyText: string;
}

export function PlacePanel(props: PlacePanelProps) {
  const { language, tab } = props;
  // The category asked for and the floors shown. A floor without the category shows its first; closing the panel forgets both.
  const [asked, setAsked] = useState<string | null>(null); const [floor, setFloor] = useState(ALL_FLOORS);
  useEffect(() => { if (!props.open) { setAsked(null); setFloor(ALL_FLOORS); } }, [props.open]);
  const searching = props.query.trim() !== '';
  const more = useMore();
  const view = tab === 'offers' && !props.offers ? 'navigate' : tab;
  const onFloors = (list: readonly Row[]) => floor === ALL_FLOORS ? list : list.filter(room => room.floorId === floor);
  /** One group for one floor; with all floors, the visitor's own first, each under its name. */
  const group = (list: readonly Row[]): FloorGroup<Row>[] => floor !== ALL_FLOORS ? [{ id: floor, name: null, places: list }]
    : [...props.floors].sort((a, b) => Number(b.id === props.here) - Number(a.id === props.here))
      .map(item => ({ id: item.id, name: props.floors.length > 1 ? item.name : null, places: list.filter(room => room.floorId === item.id) })).filter(item => item.places.length);
  // Staff's own list once it is published (D163), else by room category.
  const tree = categoryTree(onFloors(props.places), useVenue().venue.categories);
  const chosen = tree.some(node => node.id === asked) ? asked! : tree[0]?.id ?? '';
  useEffect(() => { if (asked !== null && chosen && asked !== chosen) setAsked(chosen); }, [asked, chosen]);
  const found = searching ? onFloors(props.found) : [];
  const row = (room: Row, thumb: boolean) => <button key={room.id} type="button" data-room-id={room.id} className={`directory-room ${props.selectedId === room.id ? 'active' : ''}`} aria-pressed={props.selectedId === room.id} onClick={() => props.onChoose(room.id)}>
    {thumb && <PlaceThumb place={room} content={props.content(room)} floorRooms={props.floorRooms(room.floorId)} />}
    <span className="room-text"><strong><SignLabel text={roomName(room, language)} language={language} /></strong><small><bdi>{room.code}</bdi>{destinationBlock(room) && <><span> · </span><span className="place-mark">{blockLabel(room, language)}</span></>}<OfferMark roomId={room.id} /></small>{floor === ALL_FLOORS && <span className="sr-only">, {props.floors.find(item => item.id === room.floorId)?.name}</span>}</span>
  </button>;
  const back = <button type="button" className="panel-back" data-testid="panel-back" onClick={() => props.onTab('browse')}><ChevronLeft aria-hidden="true" style={{ scale: getDirection(language) === 'rtl' ? '-1 1' : undefined }} /><span>{t(language, 'back')}</span></button>;
  const notice = <div className="directory-footer"><p>{t(language, 'building')} <bdi>{props.building}</bdi> · <span data-testid="space-count">{(searching ? found : onFloors(props.places)).length} {props.spacesLabel}</span> · <SignLabel text={t(language, 'publicDirectoryNotice')} language={language} /></p></div>;
  return <aside id="directory" className="place-panel" aria-label={t(language, 'directory')}>
    <div className="search-box">
      <Search className="search-glass" aria-hidden="true" />
      <label className="sr-only" htmlFor="room-search">{t(language, 'search')}</label>
      <input id="room-search" type="search" value={props.query} onChange={event => { props.onTab('browse'); props.onQuery(event.target.value); }} placeholder={props.title} autoComplete="off" />
      {props.floors.length > 1 && <FloorDropdown language={language} floors={props.floors} value={floor} onChange={setFloor} />}
      {props.query && <button type="button" className="search-clear" onClick={() => props.onQuery('')}>{t(language, 'clearSearch')}</button>}
      <button type="button" className="search-close" aria-label={t(language, 'close')} data-testid="search-close" onClick={props.onClose}><X aria-hidden="true" /></button>
    </div>
    {view === 'offers' ? <>{back}<h2 className="panel-title" data-testid="offers-title" tabIndex={-1}>{props.offersLabel}</h2>{props.offers}{notice}</> : view === 'navigate' ? <>{back}{props.journey}{notice}</> : <>
      {!searching && tree.length > 0 && <CategoryList language={language} items={tree} chosen={chosen} onChoose={setAsked} />}
      <div ref={more} className="room-directory" aria-label={t(language, 'searchResults')} data-testid="room-directory" {...(searching ? {} : { id: PLACES_ID, role: 'tabpanel', 'aria-labelledby': categoryTabId(chosen) })}>
        {searching ? <PlaceGroups groups={group(found)} row={room => row(room, props.open)} />
          : tree.map(node => <PlaceList key={node.id} language={language} node={node} shown={node.id === chosen} group={group} row={(room, shown) => row(room, shown && props.open)} />)}
        {!(searching ? found.length : tree.length) && <p className="empty-search">{props.emptyText}</p>}
        {notice}
      </div>
    </>}
    {view === 'browse' && <div className="start-line" data-testid="start-line"><span><SignLabel text={t(language, 'start')} language={language} />: <strong><SignLabel text={props.startName} language={language} /></strong></span><button type="button" className="start-change" data-testid="start-change" onClick={() => props.onTab('navigate')}>{t(language, 'changeStart')}</button></div>}
  </aside>;
}
