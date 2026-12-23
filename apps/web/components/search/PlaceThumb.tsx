'use client';
// Owns: a place's thumbnail: its photo, else the piece of the floor drawing with the room marked (a dot when the
// room has no outline). Decorative: the name stands beside it.
// Does not own: the crop (lib/place-thumb.ts).
// Tests: tests/integration/place-panel.test.tsx
import { useState } from 'react';
import type { Room, RoomContent } from '@wayfinding/map-engine';
import { mapCrop } from '../../lib/place-thumb';

type Place = Pick<Room, 'id' | 'centroid'> & { polygon?: Room['polygon'] };

export function PlaceThumb({ place, content, floorRooms }: { place: Place; content: RoomContent | undefined; /** The floor's rooms with their outlines; none while that floor's drawing is on its way. */ floorRooms: readonly Room[] }) {
  const [broken, setBroken] = useState<string | null>(null);
  const picture = content?.image ?? null;
  const drawing = () => {
    if (!floorRooms.length) return <span className="place-thumb thumb-map" aria-hidden="true" />;
    const { box, shapes, dot } = mapCrop(floorRooms.find(room => room.id === place.id) ?? place, floorRooms);
    return <svg className="place-thumb thumb-map" viewBox={`${box.x} ${box.y} ${box.width} ${box.height}`} aria-hidden="true" focusable="false">
      {shapes.map(shape => <polygon key={shape.id} points={shape.points} data-self={shape.self ? '' : undefined} />)}
      {dot && <circle cx={dot[0]} cy={dot[1]} r={box.width / 12} />}
    </svg>;
  };
  if (picture && picture !== broken) return <img className="place-thumb" src={picture} alt="" loading="lazy" decoding="async" onError={() => setBroken(picture)} />;
  return drawing();
}
