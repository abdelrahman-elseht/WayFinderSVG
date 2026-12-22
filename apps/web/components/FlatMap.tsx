'use client';
// Owns: the flat floor picture for a browser that cannot draw the 3D map (T310): the drawing, its blocks (they can be tapped), the route and where the current step is.
// It frames the same piece the 3D map would, and follows the + and - buttons. No dragging: the steps move it.
// Does not own: when it is used (FloorMap.tsx).
import type { Floor, Language, Point, Room } from '@wayfinding/map-engine';
import { t } from '@wayfinding/i18n';
import { mapRasterFor } from '../lib/map-raster';
import type { PointPlace } from '../lib/places';
import { roomName } from '../lib/display-name';
import { roomFootprint } from './mapBlocks';
import { pointAtProgress } from './routePlayback';
import { useMapTheme } from './a11y/a11y-store';
import { categoryColors } from './palette';

const MARGIN = 180;
const line = (points: readonly Point[]) => points.map(point => point.join(',')).join(' ');
function frameOf(points: readonly Point[]): [number, number, number, number] {
  const xs = points.map(point => point[0]), ys = points.map(point => point[1]); const x = Math.min(...xs) - MARGIN, y = Math.min(...ys) - MARGIN;
  return [x, y, Math.max(...xs) + MARGIN - x, Math.max(...ys) + MARGIN - y];
}

export function FlatMap({ floor, rooms, points = [], language, selectedId, onSelect, route, frameRoute, reveal = 1, here, closureMarks = [], zoom }: {
  floor: Floor; rooms: readonly Room[]; points?: readonly PointPlace[]; language: Language; selectedId: string | null; onSelect: (id: string) => void; route: readonly Point[]; frameRoute?: readonly Point[]; reveal?: number; here?: Point | null; /** Closed areas, lifts and escalators (feature 7). */ closureMarks?: readonly { id: string; at: Point; area?: Point[] }[]; zoom: number;
}) {
  const { palette, color } = useMapTheme();
  const selected = rooms.find(room => room.id === selectedId) ?? points.find(point => point.id === selectedId);
  const framed = frameRoute?.length ? frameRoute : route.length ? route : selected ? [selected.centroid] : null;
  const [x, y, width, height] = framed ? frameOf(framed) : floor.viewBox;
  const w = width / zoom, h = height / zoom; const unit = Math.max(w, h) / 400;
  const at = route.length ? pointAtProgress(route, reveal) : here ?? null; const end = route.at(-1);
  return <svg className="flat-map" viewBox={`${x + (width - w) / 2} ${y + (height - h) / 2} ${w} ${h}`} role="group" aria-label={t(language, 'map')} data-testid="flat-map">
    {rooms.map(room => { const shape = roomFootprint(room); return shape && <polygon key={room.id} points={line(shape)} fill={room.id === selectedId ? palette.selection : color(categoryColors[room.category])} role="button" aria-label={roomName(room, language)} onClick={() => onSelect(room.id)} />; })}
    <image href={mapRasterFor(floor.mapAsset)?.url ?? floor.mapAsset} x={floor.viewBox[0]} y={floor.viewBox[1]} width={floor.viewBox[2]} height={floor.viewBox[3]} preserveAspectRatio="none" pointerEvents="none" />
    {rooms.map(room => {
      const shape = roomFootprint(room); if (!shape) return null;
      const xs = shape.map(point => point[0]); const wide = Math.max(...xs) - Math.min(...xs); const size = Math.min(13 * unit, wide / 4);
      // Codes, not names: they fit, they are the same in both languages, and the list has the names.
      return size > 7 * unit && <text key={room.id} x={room.centroid[0]} y={room.centroid[1]} fontSize={size} textAnchor="middle" dominantBaseline="central" fontWeight={700} fill={room.id === selectedId ? palette.routeUnderlay : palette.ink} pointerEvents="none">{room.code}</text>;
    })}
    {points.map(point => <circle key={point.id} cx={point.centroid[0]} cy={point.centroid[1]} r={8 * unit} fill={palette.routeDestination} role="button" aria-label={roomName(point, language)} onClick={() => onSelect(point.id)} />)}
    {closureMarks.map(mark => <g key={`${mark.id}-${mark.at}`} pointerEvents="none">{mark.area && <polygon points={line(mark.area)} fill="#c62828" fillOpacity={.35} />}<circle cx={mark.at[0]} cy={mark.at[1]} r={8 * unit} fill="#c62828" stroke="#fff" strokeWidth={2 * unit} /><rect x={mark.at[0] - 5 * unit} y={mark.at[1] - 1.5 * unit} width={10 * unit} height={3 * unit} fill="#fff" /></g>)}
    {route.length > 1 && <g pointerEvents="none" fill="none" strokeLinejoin="round" strokeLinecap="round"><polyline points={line(route)} stroke={palette.routeUnderlay} strokeWidth={9 * unit} /><polyline points={line(route)} stroke={palette.route} strokeWidth={5 * unit} /></g>}
    {end && <circle cx={end[0]} cy={end[1]} r={7 * unit} fill={palette.routeDestination} stroke={palette.routeUnderlay} strokeWidth={2 * unit} />}
    {at && <circle cx={at[0]} cy={at[1]} r={8 * unit} fill={palette.route} stroke={palette.routeUnderlay} strokeWidth={3 * unit} data-testid="flat-here" />}
  </svg>;
}
