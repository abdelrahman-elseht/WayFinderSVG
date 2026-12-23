'use client';
// Owns: the visitor card of a place as a step page shows it: the very card of the kiosk (room-popup/RoomPopupCard.tsx), with its buttons doing nothing.
// It starts again from the cover whenever the pictures change. Does not own: the card.
import { mediaList, type Floor, type Language, type Room, type RoomContent } from '@wayfinding/map-engine';
import { RoomPopupCard } from '../../room-popup/RoomPopupCard';
import '../../room-popup/room-popup.css';

const nothing = () => {};
export function VisitorPreview({ room, content, floor, language }: { room: Room; content: RoomContent | undefined; floor: Floor; language: Language }) {
  const order = mediaList(content?.media, content?.image).map(item => item.url).join(' ');
  return <div className="st-preview" data-testid="visitor-preview" inert>
    <RoomPopupCard key={`${room.id} ${language} ${order}`} room={room} content={content} floor={floor} language={language} onClose={nothing} onStart={nothing} onDestination={nothing} />
  </div>;
}
