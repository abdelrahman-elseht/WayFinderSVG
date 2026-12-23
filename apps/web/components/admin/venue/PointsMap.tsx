'use client';
// Owns: the floor drawing in the Points tab: walking paths, the points, placing one with a press, and moving one by dragging or with the arrow keys,
// with the line to the path following live. Zoom widens the drawing inside a scrolling frame.
// Does not own: the points' data or their form (tabs/PointsTab.tsx) or how a link is found (lib/point-linking.ts).
import { useMemo, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import type { FloorBundle, Point } from '@wayfinding/map-engine';
import type { PointLink } from '../../../../../packages/routing/src/attach-point';
import { POINT_ICON_PATHS } from '../../../lib/facility-icons';
import { pointIcon } from '../../../lib/places';
import type { VenuePoint } from '../../../lib/venue';
import { useSay } from '../studio/language';

const ZOOMS = [1, 1.5, 2.25, 3.5, 5];
/** Arrow keys move a point this many drawing units, with Shift the smaller step. */
const STEP = 10; const FINE_STEP = 1;
/** A press that moves less than this (CSS pixels) selects the point instead of moving it. */
const DRAG_START_PX = 4;
const round = (value: number) => Math.round(value * 10) / 10;

export function PointsMap({ floor, points, links, linkOf, selectedId, placing, nameOf, onPlace, onMove, onSelect }: {
  floor: FloorBundle | undefined; points: readonly VenuePoint[]; links: ReadonlyMap<string, PointLink | null | undefined>; linkOf: (point: Point) => PointLink | null | undefined;
  selectedId: string | null; placing: boolean; nameOf: (point: VenuePoint) => string; onPlace: (at: Point) => void; onMove: (id: string, to: Point) => void; onSelect: (id: string) => void;
}) {
  const { say } = useSay();
  const svg = useRef<SVGSVGElement>(null);
  const [zoom, setZoom] = useState(0);
  const [drag, setDrag] = useState<{ id: string; point: Point; link: PointLink | null | undefined } | null>(null);
  const press = useRef<{ id: string; x: number; y: number; offset: Point; moved: boolean } | null>(null);
  const frame = useRef(0);
  const paths = useMemo(() => floor?.graph.edges.filter(edge => edge.pathType === 'corridor').map(edge => edge.geometry.map((point, i) => `${i ? 'L' : 'M'}${round(point[0])} ${round(point[1])}`).join('')).join('') ?? '', [floor]);
  if (!floor) return <div className="points-map points-map-empty" role="status">{say('Loading the floor…', 'جارٍ تحميل الطابق…')}</div>;
  const [x, y, width, height] = floor.floorData.floor.viewBox;
  // Signs keep their size on screen while the drawing grows.
  const unit = width / 900 / ZOOMS[zoom];

  const at = (event: { clientX: number; clientY: number }): Point | null => {
    const matrix = svg.current?.getScreenCTM();
    if (!matrix) return null;
    const point = new DOMPoint(event.clientX, event.clientY).matrixTransform(matrix.inverse());
    return [point.x, point.y];
  };
  const inside = (point: Point): Point => [round(Math.min(x + width, Math.max(x, point[0]))), round(Math.min(y + height, Math.max(y, point[1])))];
  const down = (event: PointerEvent<SVGGElement>, point: VenuePoint) => {
    if (placing || event.button !== 0) return;
    const start = at(event);
    if (!start) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    press.current = { id: point.id, x: event.clientX, y: event.clientY, offset: [point.point[0] - start[0], point.point[1] - start[1]], moved: false };
    onSelect(point.id);
  };
  const moveTo = (event: PointerEvent<SVGGElement>) => {
    const current = press.current;
    if (!current || (!current.moved && Math.hypot(event.clientX - current.x, event.clientY - current.y) < DRAG_START_PX)) return;
    current.moved = true;
    const { clientX, clientY } = event;
    // One check per drawn frame, however fast the pointer reports.
    cancelAnimationFrame(frame.current);
    frame.current = requestAnimationFrame(() => {
      const spot = at({ clientX, clientY });
      if (!spot || press.current !== current) return;
      const point = inside([spot[0] + current.offset[0], spot[1] + current.offset[1]]);
      setDrag({ id: current.id, point, link: linkOf(point) });
    });
  };
  const up = (event: PointerEvent<SVGGElement>) => {
    const current = press.current; press.current = null; cancelAnimationFrame(frame.current);
    const spot = at(event);
    if (current?.moved && spot) onMove(current.id, inside([spot[0] + current.offset[0], spot[1] + current.offset[1]]));
    setDrag(null);
  };
  const cancel = () => { press.current = null; cancelAnimationFrame(frame.current); setDrag(null); };
  const key = (event: KeyboardEvent<SVGGElement>, point: VenuePoint) => {
    if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); onSelect(point.id); return; }
    const step = event.shiftKey ? FINE_STEP : STEP;
    const by = ({ ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] } as Record<string, Point>)[event.key];
    if (!by) return;
    event.preventDefault(); onSelect(point.id); onMove(point.id, inside([point.point[0] + by[0], point.point[1] + by[1]]));
  };

  return <div className="points-map">
    <div className="points-frame" dir="ltr" tabIndex={0} role="region" aria-label={say('Floor drawing', 'رسم الطابق')}>
      {/* The drawing is its own layer: inside the svg it would be drawn again for every step of a drag, which is slow. */}
      <div className="points-sheet" style={{ width: `${ZOOMS[zoom] * 100}%`, aspectRatio: `${width} / ${height}` }}><img src={floor.floorData.floor.mapAsset} alt="" draggable={false} />
      <svg ref={svg} viewBox={`${x} ${y} ${width} ${height}`} data-placing={placing || undefined} data-testid="points-drawing"
        onClick={event => { if (!placing) return; const spot = at(event); if (spot) onPlace(inside(spot)); }}>
        <path d={paths} className="points-paths" strokeWidth={3 * unit} />
        {points.map(point => {
          const shown = drag?.id === point.id ? drag : { point: point.point, link: links.get(point.id) };
          const [px, py] = shown.point; const state = shown.link === undefined ? 'loading' : shown.link ? 'linked' : 'blocked';
          return <g key={point.id} className="points-point" data-state={state} data-active={point.active || undefined} data-selected={point.id === selectedId || undefined}>
            {shown.link && <line x1={px} y1={py} x2={shown.link.at[0]} y2={shown.link.at[1]} strokeWidth={3 * unit} strokeDasharray={`${6 * unit} ${4 * unit}`} />}
            <g role="button" tabIndex={0} aria-label={`${nameOf(point)}: ${state === 'blocked' ? say('cannot be reached', 'لا يمكن الوصول إليها') : state === 'linked' ? say('linked', 'متصلة') : '…'}`} aria-pressed={point.id === selectedId} data-testid={`point-${point.id}`}
              transform={`translate(${px} ${py}) scale(${unit})`} onPointerDown={event => down(event, point)} onPointerMove={moveTo} onPointerUp={up} onPointerCancel={cancel} onKeyDown={event => key(event, point)} onClick={event => event.stopPropagation()}>
              <circle r={22} className="points-target" /><circle r={15} className="points-disc" />
              <path d={POINT_ICON_PATHS[pointIcon(point)]} transform="translate(-9.6 -9.6) scale(.8)" />
            </g>
          </g>;
        })}
      </svg></div>
    </div>
    <div className="points-under">
      <p className="st-help">{placing ? say('Press the spot on the drawing where it stands.', 'اضغط على مكانها في الرسم.') : say('Press a point to choose it, or drag it to move it. Arrow keys move the focused point.', 'اضغط على نقطة لاختيارها، أو اسحبها لنقلها. أزرار الأسهم تحرّك النقطة المحددة.')}</p>
      <div className="points-zoom" role="group" aria-label={say('Zoom', 'التكبير')}><button type="button" aria-label={say('Zoom out', 'تصغير')} disabled={zoom === 0} onClick={() => setZoom(value => value - 1)}>−</button><button type="button" aria-label={say('Zoom in', 'تكبير')} disabled={zoom === ZOOMS.length - 1} onClick={() => setZoom(value => value + 1)}>+</button></div>
    </div>
  </div>;
}
