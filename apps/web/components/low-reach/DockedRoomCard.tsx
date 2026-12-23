'use client';
// Owns: the selected room's card inside the Low reach strip (D036): the same RoomPopupCard as the floating pop-up (photo, name, code, floor, More,
// Listen / Pause, Sign language, Start again, word highlight, close, Go there / Start from there), in a layout that fits the strip's height. Moves focus into the card when it opens and
// closes on Escape, like the floating card.
// Does not own: the card content (../room-popup/RoomPopupCard.tsx), selection state (WayfindingApp.tsx) or the look (low-reach.css).
import { useEffect, useRef } from 'react';
import { RoomPopupCard, type RoomPopupCardProps } from '../room-popup/RoomPopupCard';

export function DockedRoomCard({ takeFocus, ...card }: RoomPopupCardProps & { takeFocus: boolean }) {
  const root = useRef<HTMLDivElement>(null);
  const closeRef = useRef(card.onClose); closeRef.current = card.onClose;
  const takeFocusRef = useRef(takeFocus); takeFocusRef.current = takeFocus;
  const roomId = card.room.id;
  useEffect(() => {
    if (!takeFocusRef.current) return;
    const aside = root.current?.querySelector<HTMLElement>('aside');
    // A card that opens asking how to go up has its question focused already.
    if (aside && !aside.contains(document.activeElement)) { aside.tabIndex = -1; aside.focus({ preventScroll: true }); }
  }, [roomId]);
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || event.defaultPrevented || document.querySelector('[role="dialog"]')) return;
      closeRef.current?.();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, []);
  return <div ref={root} className="lr-dock" data-testid="lr-room-card"><RoomPopupCard {...card} /></div>;
}
