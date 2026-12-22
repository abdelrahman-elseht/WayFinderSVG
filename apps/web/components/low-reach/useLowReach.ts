'use client';
// Owns: the small amount of Low reach state the app needs besides the a11y flag (D036): the strip's active section, the room highlighted by
// stepping, and the step / select actions with their announcement text. One hook so WayfindingApp only wires inputs and outputs.
// Does not own: the room list (the app passes the directory's current result), the highlight drawing (map-render/BlockBatch.tsx), the map pan
// (map-render/PadCamera.tsx through the PadBridge) or any button (the panes in this folder).
// Tests: tests/unit/low-reach-stepping.test.ts (order), tests/integration/low-reach.test.tsx (hook behaviour through the strip).
import { useCallback, useEffect, useMemo, useState } from 'react';
import type { Language, Point } from '@wayfinding/map-engine';
import { t } from '@wayfinding/i18n';
import { roomName } from '../../lib/display-name';
import { stepPosition, stepRoomId } from '../../lib/room-stepping';
import type { PadBridge } from '../map-render/padBridge';

export type LowReachTab = 'rooms' | 'offers' | 'map' | 'route' | 'room';
type StepRoom = { id: string; code: string; name: Record<Language, string>; centroid: Point };

export function useLowReach({ on, language, rooms, selectedId, destinationId, floorId, onSelectRoom, padBridge, reducedMotion }: {
  on: boolean; language: Language;
  /** The directory's current result for this floor (search, category already applied), in its order. */
  rooms: readonly StepRoom[]; selectedId: string | null; destinationId: string | null; floorId: string;
  onSelectRoom: (id: string) => void; padBridge: PadBridge; reducedMotion: boolean;
}) {
  const [tab, setTab] = useState<LowReachTab>('rooms');
  const [highlightId, setHighlightId] = useState<string | null>(null);
  const ids = useMemo(() => rooms.map(room => room.id), [rooms]);

  // Leaving the mode, changing floor or filtering the highlighted room away clears the highlight.
  useEffect(() => { if (!on) { setHighlightId(null); setTab('rooms'); } }, [on]);
  useEffect(() => { setHighlightId(null); }, [floorId]);
  useEffect(() => { setHighlightId(current => current && ids.includes(current) ? current : null); }, [ids]);
  useEffect(() => { if (!on) return; if (selectedId) setTab('room'); else setTab(current => current === 'room' ? 'rooms' : current); }, [on, selectedId]);
  useEffect(() => { if (on && destinationId) setTab('route'); }, [on, destinationId]);

  const step = useCallback((direction: 1 | -1) => {
    const next = stepRoomId(ids, highlightId ?? selectedId, direction);
    setHighlightId(next);
    const room = rooms.find(item => item.id === next);
    if (room) padBridge.reveal(room.centroid, reducedMotion);
  }, [ids, rooms, highlightId, selectedId, padBridge, reducedMotion]);
  const selectHighlighted = useCallback(() => { if (highlightId) { onSelectRoom(highlightId); setHighlightId(null); } }, [highlightId, onSelectRoom]);

  const highlighted = rooms.find(room => room.id === highlightId) ?? null;
  const { position, total } = stepPosition(ids, highlightId);
  const announcement = on && highlighted
    ? t(language, 'lrHighlightedLine').replace('{name}', roomName(highlighted, language)).replace('{code}', highlighted.code).replace('{position}', String(position)).replace('{total}', String(total))
    : '';
  return { tab, setTab, highlightId, highlighted, step, selectHighlighted, announcement, position, total };
}
