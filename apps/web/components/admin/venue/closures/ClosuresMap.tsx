'use client';
// Owns: drawing the closed part of a corridor (T806): a press adds a corner, corners move by dragging or with the arrow keys, and the paths that would close
// turn red at once. Shows the areas already closed and the screens and QR stickers, so staff see what they cover.
// Does not own: which paths close (lib/closure-targets.ts) or the form (../tabs/ClosuresTab.tsx). Frame and zoom look like the Points drawing (points-tab.css).
import { useMemo, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import type { FloorBundle, NavigationEdge, Point } from '@wayfinding/map-engine';
import type { VenuePoint } from '../../../../lib/venue';
import { useLabel } from '../../studio/language';

const ZOOMS = [1, 1.5, 2.25, 3.5, 5];
const STEP = 10; const FINE_STEP = 1;
export const MAX_CORNERS = 40;
const round = (value: number) => Math.round(value * 10) / 10;
const pathOf = (line: readonly Point[]) => line.map((point, i) => `${i ? 'L' : 'M'}${round(point[0])} ${round(point[1])}`).join('');

export function ClosuresMap({ floor, area, closing, closed, points, onChange }: {
  floor: FloorBundle | undefined; area: readonly Point[]; closing: readonly NavigationEdge[]; closed: readonly { id: string; area: Point[] }[]; points: readonly VenuePoint[]; onChange: (area: Point[]) => void;
}) {
  const svg = useRef<SVGSVGElement>(null);
  const label = useLabel();
  const [zoom, setZoom] = useState(1);
  const drag = useRef<number | null>(null);
  const paths = useMemo(() => floor?.graph.edges.filter(edge => edge.pathType === 'corridor' || edge.pathType === 'door').map(edge => pathOf(edge.geometry)).join('') ?? '', [floor]);
  if (!floor) return <div className="points-map points-map-empty" role="status">{label('Loading the floor…', 'جارٍ تحميل الطابق…')}</div>;
  const [x, y, width, height] = floor.floorData.floor.viewBox;
  const unit = width / 900 / ZOOMS[zoom];
  const at = (event: { clientX: number; clientY: number }): Point | null => {
    const matrix = svg.current?.getScreenCTM();
    if (!matrix) return null;
    const point = new DOMPoint(event.clientX, event.clientY).matrixTransform(matrix.inverse());
    return [point.x, point.y];
  };
  const inside = (point: Point): Point => [round(Math.min(x + width, Math.max(x, point[0]))), round(Math.min(y + height, Math.max(y, point[1])))];
  const setCorner = (index: number, point: Point) => onChange(area.map((corner, i) => i === index ? inside(point) : corner));
  const add = (point: Point) => { if (area.length < MAX_CORNERS) onChange([...area, inside(point)]); };
  /** Without a mouse: a corner beside the last one, or in the middle, then moved with the arrow keys. */
  const addByKey = () => { const last = area.at(-1); add(last ? [last[0] + (area.length % 2 ? 60 : 0), last[1] + (area.length % 2 ? 0 : 60)] : [x + width / 2, y + height / 2]); };
  const key = (event: KeyboardEvent, index: number) => {
    if (event.key === 'Delete' || event.key === 'Backspace') { event.preventDefault(); onChange(area.filter((_, i) => i !== index)); return; }
    const step = event.shiftKey ? FINE_STEP : STEP;
    const by = ({ ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] } as Record<string, Point>)[event.key];
    if (!by) return;
    event.preventDefault(); setCorner(index, [area[index][0] + by[0], area[index][1] + by[1]]);
  };
  const move = (event: PointerEvent, index: number) => { if (drag.current !== index) return; const spot = at(event); if (spot) setCorner(index, spot); };

  return <div className="closures-draw">
    <div className="closures-draw-bar">
      <button type="button" className="st-btn" data-testid="closures-add-corner" onClick={addByKey} disabled={area.length >= MAX_CORNERS}>{label('Add a corner', 'إضافة زاوية')}</button>
      <button type="button" className="st-btn" data-testid="closures-undo" onClick={() => onChange(area.slice(0, -1))} disabled={!area.length}>{label('Remove the last corner', 'حذف آخر زاوية')}</button>
      <button type="button" className="st-btn" data-testid="closures-clear" onClick={() => onChange([])} disabled={!area.length}>{label('Start again', 'البدء من جديد')}</button>
    </div>
    <div className="points-map">
      <div className="points-zoom" role="group" aria-label="Zoom / التكبير"><button type="button" aria-label="Zoom in / تكبير" disabled={zoom === ZOOMS.length - 1} onClick={() => setZoom(value => value + 1)}>+</button><button type="button" aria-label="Zoom out / تصغير" disabled={zoom === 0} onClick={() => setZoom(value => value - 1)}>−</button></div>
      <div className="points-frame" dir="ltr" tabIndex={0} role="region" aria-label="Floor drawing / رسم الطابق">
        <div className="points-sheet" style={{ width: `${ZOOMS[zoom] * 100}%`, aspectRatio: `${width} / ${height}` }}><img src={floor.floorData.floor.mapAsset} alt="" draggable={false} />
          <svg ref={svg} viewBox={`${x} ${y} ${width} ${height}`} data-placing data-testid="closures-drawing" onClick={event => { const spot = at(event); if (spot) add(spot); }}>
            <path d={paths} className="points-paths" strokeWidth={3 * unit} />
            {closed.map(item => <polygon key={item.id} className="closures-closed" points={item.area.join(' ')} strokeWidth={2 * unit} />)}
            {points.map(point => <circle key={point.id} className="closures-start" cx={point.point[0]} cy={point.point[1]} r={8 * unit} strokeWidth={2 * unit}><title>{point.name.en || point.screenId || point.id}</title></circle>)}
            {area.length > 1 && <polygon className="closures-area" points={area.join(' ')} strokeWidth={2 * unit} />}
            {closing.length > 0 && <path className="closures-closing" data-testid="closures-closing" d={closing.map(edge => pathOf(edge.geometry)).join('')} strokeWidth={5 * unit} />}
            {area.map((corner, index) => <circle key={index} className="closures-corner" role="button" tabIndex={0} aria-label={`Corner ${index + 1}: arrow keys move it, Delete removes it / زاوية ${index + 1}: الأسهم تحركها وDelete يحذفها`} data-testid={`closures-corner-${index}`}
              cx={corner[0]} cy={corner[1]} r={7 * unit} strokeWidth={2.5 * unit} onClick={event => event.stopPropagation()} onKeyDown={event => key(event, index)}
              onPointerDown={event => { if (event.button) return; event.currentTarget.setPointerCapture(event.pointerId); drag.current = index; }} onPointerMove={event => move(event, index)} onPointerUp={() => { drag.current = null; }} onPointerCancel={() => { drag.current = null; }} />)}
          </svg>
        </div>
      </div>
    </div>
  </div>;
}
