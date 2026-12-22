'use client';
// Owns: the Rooms section of the Low reach strip (D036): the floor buttons (D061: the one place that chooses floor and room in Low reach), search box, category filter, the accessible-routes switch and the room list, all at
// target size. The list is the directory's own result (the app passes it), so what is listed is what room stepping walks through.
// Does not own: the search and filter state or the result (WayfindingApp.tsx), the room card (DockedRoomCard.tsx) or the look (low-reach.css).
import { ArrowUpRight, Check, MapPin, Search, X } from 'lucide-react';
import type { Language, Room } from '@wayfinding/map-engine';
import { t } from '@wayfinding/i18n';
import { roomName } from '../../lib/display-name';
import { blockLabel } from '../../lib/destination-block';
import { PlaceLogo } from '../PlaceLogo';
import { OfferMark } from '../offers/OfferMark';

type ListRoom = Pick<Room, 'id' | 'code' | 'name' | 'category' | 'floorId' | 'place' | 'availability'>;
export const roomCount = (language: Language, n: number) => n === 1 ? t(language, 'lrRoomCountOne') : t(language, 'lrRoomCount').replace('{n}', String(n));
export interface CategoryOption { id: string; label: string }
export interface FloorOption { id: string; name: string }

export function RoomsPane({ language, floors, floorId, onFloor, query, onQuery, category, onCategory, categories, accessibleOnly, onAccessibleOnly, rooms, selectedId, highlightId, onSelectRoom, categoryLabel }: {
  language: Language; floors: readonly FloorOption[]; floorId: string; onFloor: (id: string) => void; query: string; onQuery: (value: string) => void; category: string; onCategory: (value: string) => void; categories: CategoryOption[];
  accessibleOnly: boolean; onAccessibleOnly: (value: boolean) => void; rooms: readonly ListRoom[]; selectedId: string | null; highlightId: string | null;
  onSelectRoom: (id: string) => void; categoryLabel: (room: ListRoom) => string;
}) {
  return <div className="lr-rooms">
    <div className="lr-filters">
      {floors.length > 1 && <div className="lr-floors" role="group" aria-label={t(language, 'lrFloors')} data-testid="lr-floors">
        {floors.map(floor => <button key={floor.id} type="button" className="lr-btn lr-floor" aria-pressed={floor.id === floorId} data-on={floor.id === floorId} data-testid={`lr-floor-${floor.id}`} onClick={() => onFloor(floor.id)}><span>{floor.name}</span><small dir="ltr">{floor.id}</small></button>)}
      </div>}
      <div className="lr-search">
        <Search className="lr-icon" aria-hidden="true" />
        <label className="sr-only" htmlFor="lr-room-search">{t(language, 'search')}</label>
        <input id="lr-room-search" type="search" value={query} onChange={event => onQuery(event.target.value)} placeholder={t(language, 'searchPlaceholder')} autoComplete="off" data-testid="lr-search" />
        {query && <button type="button" className="lr-btn lr-clear" aria-label={t(language, 'clearSearch')} onClick={() => onQuery('')}><X className="lr-icon" aria-hidden="true" /></button>}
      </div>
      <label className="sr-only" htmlFor="lr-category">{t(language, 'lrCategory')}</label>
      <select id="lr-category" className="lr-select" value={category} onChange={event => onCategory(event.target.value)} data-testid="lr-category">
        <option value="all">{t(language, 'lrAllSpaces')}</option>
        {categories.map(item => <option key={item.id} value={item.id}>{item.label}</option>)}
      </select>
      <button type="button" className="lr-btn lr-switch" aria-pressed={accessibleOnly} data-on={accessibleOnly} onClick={() => onAccessibleOnly(!accessibleOnly)} data-testid="lr-accessible">
        <Check className="lr-icon" aria-hidden="true" /><span>{t(language, 'accessibleOnly')}</span>
      </button>
      <p className="lr-count" data-testid="lr-count">{roomCount(language, rooms.length)}</p>
    </div>
    <div className="lr-list" role="group" aria-label={t(language, 'searchResults')} data-testid="lr-room-list">
      {rooms.map(room => <button key={room.id} type="button" data-room-id={room.id} className="lr-btn lr-room" aria-pressed={selectedId === room.id} data-highlight={highlightId === room.id ? '' : undefined} onClick={() => onSelectRoom(room.id)}>
        <PlaceLogo room={room} className="lr-logo" fallback={<MapPin className="lr-icon" aria-hidden="true" />} />
        <span className="lr-room-text"><strong>{roomName(room, language)}</strong><small><bdi>{room.code}</bdi>{categoryLabel(room) && <><span aria-hidden="true"> · </span>{categoryLabel(room)}</>}{blockLabel(room, language) && <> <span className="place-mark">{blockLabel(room, language)}</span></>}<OfferMark roomId={room.id} /></small></span>
        {selectedId === room.id ? <Check className="lr-icon" aria-hidden="true" /> : <ArrowUpRight className="lr-icon lr-arrow" aria-hidden="true" />}
      </button>)}
      {!rooms.length && <p className="lr-empty">{t(language, 'noResults')}</p>}
    </div>
  </div>;
}
