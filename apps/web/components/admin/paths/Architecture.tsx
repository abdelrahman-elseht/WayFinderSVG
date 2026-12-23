'use client';
// Owns: the floor drawing under the paths.
import { memo } from 'react';
import type { Point } from '@wayfinding/map-engine';
import type { Session } from '../editor-model';
import type { Layer } from './words';

export const pointsString = (points: Point[]) => points.map(p => p.join(',')).join(' ');
export const Architecture = memo(function Architecture({ session, layers, hideAreas = false }: { session: Session; layers: Layer[]; hideAreas?: boolean }) {
  const [x, y, width, height] = session.floor.floor.viewBox;
  return <g pointerEvents="none">
    <image href={session.floor.floor.mapAsset} x={x} y={y} width={width} height={height} preserveAspectRatio="none" opacity=".68" />
    {layers[6].visible && !hideAreas && session.graph.navigableAreas.map((ring, i) => <polygon key={i} points={pointsString(ring)} fill={layers[6].color} fillOpacity=".13" stroke="none" />)}
    {layers[4].visible && session.floor.rooms.map(room => { const polygon = room.polygon || room.displayFootprint?.polygon; return polygon ? <polygon key={room.id} points={pointsString(polygon)} fill={layers[4].color} fillOpacity=".12" stroke={layers[4].color} strokeWidth=".8" /> : null; })}
    {layers[7].visible && <path d={session.graph.walls.map(([a, b]) => `M${a}L${b}`).join('')} fill="none" stroke={layers[7].color} strokeWidth=".8" />}
  </g>;
});
