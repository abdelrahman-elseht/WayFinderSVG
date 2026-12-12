'use client';
// Owns: the single DOM layer that holds every floating map label (replaces one drei <Html> React root per label).
// Positions, z-index and the compact-marker class are written by MapLabelProjector.tsx, not by React state.
// Does not own: label policy (../map-label-policy.ts) or projection (MapLabelProjector.tsx).
import { memo, useCallback, useMemo, type MutableRefObject } from 'react';
import { createPortal } from 'react-dom';
import type { Language, Room, RoomContent } from '@wayfinding/map-engine';
import { shouldDisplayMapLabel } from '../map-label-policy';
import { roomFootprint } from '../mapBlocks';
import { roomLabelText, stickerLabelsFor, type LabelRegistry } from './labelModel';

const wrapperStyle = { position: 'absolute', top: 0, left: 0, transformOrigin: '0 0', display: 'none' } as const;
const centerStyle = { position: 'absolute', transform: 'translate3d(-50%,-50%,0)' } as const;
const layerStyle = { position: 'absolute', top: 0, left: 0 } as const;

const LabelItem = memo(function LabelItem({ id, code, label, selected, outlined, compact, onSelect, registry }: {
  id: string; code: string; label: string; selected: boolean; outlined: boolean; compact: boolean; onSelect: (id: string) => void; registry: LabelRegistry;
}) {
  const wrapperRef = useCallback((element: HTMLDivElement | null) => registry.setWrapper(id, element), [registry, id]);
  const buttonRef = useCallback((element: HTMLButtonElement | null) => registry.setButton(id, element), [registry, id]);
  return <div ref={wrapperRef} style={wrapperStyle}>
    <div style={centerStyle}>
      <button ref={buttonRef} type="button" className={`map-label ${selected ? 'selected' : ''} ${compact ? 'compact-marker' : ''} ${outlined ? 'has-outline' : 'marker-only'}`} tabIndex={-1} aria-label={`${label}, ${code}`} title={`${label} · ${code}`} aria-pressed={selected} onClick={() => onSelect(id)}><span className="map-pin" /><span className="map-label-name">{label}</span><span className="map-label-code">{code}</span></button>
    </div>
  </div>;
});

export function MapLabelLayer({ rooms, contents, language, selectedId, onSelect, registry, visibleRef, host }: {
  rooms: Room[]; contents?: RoomContent[]; language: Language; selectedId: string | null; onSelect: (id: string) => void;
  registry: LabelRegistry; visibleRef: MutableRefObject<ReadonlySet<string>>; host: HTMLElement | null;
}) {
  const stickers = useMemo(() => stickerLabelsFor(contents), [contents]);
  const items = useMemo(() => rooms.filter(room => shouldDisplayMapLabel(room.id)).map(room => ({ room, label: roomLabelText(room, stickers, language), outlined: Boolean(roomFootprint(room)) })), [rooms, stickers, language]);
  if (!host) return null;
  return createPortal(<div style={layerStyle} data-map-label-layer>
    {items.map(({ room, label, outlined }) => <LabelItem key={room.id} id={room.id} code={room.code} label={label} selected={selectedId === room.id} outlined={outlined} compact={!visibleRef.current.has(room.id)} onSelect={onSelect} registry={registry} />)}
  </div>, host);
}
