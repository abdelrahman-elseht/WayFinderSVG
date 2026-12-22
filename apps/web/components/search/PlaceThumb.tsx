'use client';
// Owns: a place's thumbnail: the cover photo of its media, else its logo, else the piece of the floor drawing with the room marked (a dot when the
// room has no outline). Decorative: the name stands beside it.
// Does not own: which picture is the cover or the crop (lib/place-thumb.ts), the logo's own reading (../PlaceLogo.tsx).
// Tests: tests/integration/place-panel.test.tsx, tests/unit/place-thumb.test.ts
import { useState } from 'react';
import type { Room, RoomContent } from '@wayfinding/map-engine';
import { coverPicture, mapCrop } from '../../lib/place-thumb';
import { PlaceLogo } from '../PlaceLogo';

type Place = Pick<Room, 'id' | 'place' | 'centroid'> & { polygon?: Room['polygon'] };

export function PlaceThumb({ place, content, floorRooms }: { place: Place; content: RoomContent | undefined; /** The floor's rooms with their outlines; none while that floor's drawing is on its way. */ floorRooms: readonly Room[] }) {
  const [broken, setBroken] = useState<string | null>(null);
  const picture = coverPicture(content);
  const drawing = () => {
    if (!floorRooms.length) return <span className="place-thumb thumb-map" aria-hidden="true" />;
    const { box, shapes, dot } = mapCrop(floorRooms.find(room => room.id === place.id) ?? place, floorRooms);
    return <svg className="place-thumb thumb-map" viewBox={`${box.x} ${box.y} ${box.width} ${box.height}`} aria-hidden="true" focusable="false">
      {shapes.map(shape => <polygon key={shape.id} points={shape.points} data-self={shape.self ? '' : undefined} />)}
      {dot && <circle cx={dot[0]} cy={dot[1]} r={box.width / 12} />}
    </svg>;
  };
  if (picture && picture !== broken) return <img className="place-thumb" src={picture} alt="" loading="lazy" decoding="async" onError={() => setBroken(picture)} />;
  return <PlaceLogo room={place} className="place-thumb" fallback={drawing()} />;
}
