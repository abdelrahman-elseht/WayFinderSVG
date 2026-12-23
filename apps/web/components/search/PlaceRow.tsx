'use client';
// Owns: one place as a button: its picture, name, code, "coming soon" or "not available" words and offers mark. The main search panel (PlacePanel.tsx)
// the Low reach search (../low-reach/FindPane.tsx) and the phone's search (../phone/PhoneSearch.tsx) list places with it; each styles it under its own container.
// Does not own: which places are listed, their order or what choosing one does.
// Tests: tests/integration/place-panel.test.tsx, low-reach.test.tsx
import type { Language, Room, RoomContent } from '@wayfinding/map-engine';
import { roomName } from '../../lib/display-name';
import { blockLabel, destinationBlock } from '../../lib/destination-block';
import { SignLabel } from '../a11y/AltText';
import { OfferMark } from '../offers/OfferMark';
import { PlaceThumb } from './PlaceThumb';

export type PlaceRowData = Pick<Room, 'id' | 'code' | 'name' | 'category' | 'floorId' | 'place' | 'availability' | 'contentRef' | 'centroid'> & { polygon?: Room['polygon'] };

export function PlaceRow({ language, room, selected, onChoose, thumb, floorName, floorShown, highlighted }: {
  language: Language; room: PlaceRowData; selected: boolean; onChoose: (id: string) => void;
  /** Absent: the list is out of sight, so nothing is loaded for it. */ thumb?: { content: RoomContent | undefined; floorRooms: readonly Room[] };
  /** Said after the name when the list holds more than one floor. */ floorName?: string;
  /** The phone's search: the floor is written after the code (D171). */ floorShown?: string;
  /** Low reach stepping is on this place. */ highlighted?: boolean;
}) {
  return <button type="button" data-room-id={room.id} data-highlight={highlighted || undefined} className={`directory-room ${selected ? 'active' : ''}`} aria-pressed={selected} onClick={() => onChoose(room.id)}>
    {thumb && <PlaceThumb place={room} content={thumb.content} floorRooms={thumb.floorRooms} />}
    <span className="room-text"><strong><SignLabel text={roomName(room, language)} language={language} /></strong><small><bdi>{room.code}</bdi>{floorShown && <span> · {floorShown}</span>}{destinationBlock(room) && <><span> · </span><span className="place-mark">{blockLabel(room, language)}</span></>}<OfferMark roomId={room.id} /></small>{floorName && <span className="sr-only">, {floorName}</span>}</span>
  </button>;
}
