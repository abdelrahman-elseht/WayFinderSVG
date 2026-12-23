'use client';
// Owns: the small amount of Low reach state the app needs besides the a11y flag (D036, D167): whether "Move the map" or the offers list is open,
// the room highlighted by stepping, and the step / select actions with their announcement text. The other views (place card, route) follow from the
// app's own state. One hook so WayfindingApp only wires inputs and outputs.
// Does not own: the room list (the app passes the directory's current result), the highlight drawing (map-render/BlockBatch.tsx), the map pan
// (map-render/PadCamera.tsx through the PadBridge) or any button (the panes in this folder).
// Tests: tests/unit/low-reach-stepping.test.ts (order), tests/integration/low-reach.test.tsx (hook behaviour through the strip).
import { useCallback, useEffect, useMemo, useState } from 'react';
import type { Language, Point } from '@wayfinding/map-engine';
import { t } from '@wayfinding/i18n';
import { roomName } from '../../lib/display-name';
import { stepPosition, stepRoomId } from '../../lib/room-stepping';
import type { PadBridge } from '../map-render/padBridge';

type StepRoom = { id: string; code: string; name: Record<Language, string>; centroid: Point };

export function useLowReach({ on, language, rooms, selectedId, destinationId, floorId, onSelectRoom, padBridge, reducedMotion }: {
  on: boolean; language: Language; rooms: readonly StepRoom[]; selectedId: string | null; destinationId: string | null; floorId: string;
  onSelectRoom: (id: string) => void; padBridge: PadBridge; reducedMotion: boolean;
}) {
  const [moveOpen, setMoveOpen] = useState(false);
  const [offersOpen, setOffersOpen] = useState(false);
  const [highlightId, setHighlightId] = useState<string | null>(null);
  const [announcement, setAnnouncement] = useState('');
  useEffect(() => { if (!on) { setMoveOpen(false); setOffersOpen(false); setHighlightId(null); setAnnouncement(''); } }, [on]);
  // A route asked for takes the strip: the panels the visitor had open close behind it.
  useEffect(() => { if (destinationId) { setMoveOpen(false); setOffersOpen(false); } }, [destinationId]);
  useEffect(() => { setHighlightId(null); setAnnouncement(''); }, [floorId]);
  // The highlight belongs to the stepper: opening a card or leaving "Move the map" drops it.
  useEffect(() => { if (selectedId || !moveOpen) setHighlightId(null); }, [selectedId, moveOpen]);
  const highlighted = useMemo(() => (highlightId ? rooms.find(room => room.id === highlightId) ?? null : null), [highlightId, rooms]);
  const step = useCallback((delta: 1 | -1) => {
    const id = stepRoomId(rooms.map(room => room.id), highlightId, delta);
    const room = id ? rooms.find(item => item.id === id) : undefined;
    setHighlightId(id);
    if (!room) { setAnnouncement(''); return; }
    const { position, total } = stepPosition(rooms.map(item => item.id), id);
    setAnnouncement(t(language, 'lrHighlightedLine').replace('{name}', roomName(room, language)).replace('{code}', room.code).replace('{position}', String(position)).replace('{total}', String(total)));
    padBridge.reveal(room.centroid, reducedMotion);
  }, [rooms, highlightId, language, padBridge, reducedMotion]);
  const selectHighlighted = useCallback(() => { if (highlighted) { onSelectRoom(highlighted.id); setAnnouncement(''); } }, [highlighted, onSelectRoom]);
  return { moveOpen, setMoveOpen, offersOpen, setOffersOpen, highlightId: highlighted?.id ?? null, highlighted, step, selectHighlighted, announcement };
}
