'use client';
// Owns: the "Points" tab of the CMS (feature 2, T207): place, move, name and delete points without a block on the floor drawing, and say at once
// whether the walking paths reach each one. Draft, saving and publishing come from useVenueCms() (../venue-cms.tsx).
// Does not own: the drawing with its points (../PointsMap.tsx), how a link is found (lib/point-linking.ts) or the rules (lib/venue/points.ts).
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { FloorBundle, Point } from '@wayfinding/map-engine';
import { livePointLinkerFor } from '../../../../lib/point-linking';
import { FACILITIES, newId, VENUE_FLOORS, type FacilityType, type VenueFloorId, type VenuePoint } from '../../../../lib/venue';
import { Bi, BiNote } from '../../CmsFields';
import { PointsMap } from '../PointsMap';
import { PointCode } from '../PointCode';
import type { VenueTab } from '../venue-tab';
import { useVenueCms } from '../venue-cms';
import '../points-tab.css';

const FACILITY_NAMES: Record<FacilityType, { en: string; ar: string }> = {
  atm: { en: 'ATM', ar: 'صراف آلي' }, exit: { en: 'Exit', ar: 'مخرج' }, security: { en: 'Security', ar: 'الأمن' }, info: { en: 'Information', ar: 'الاستعلامات' },
  'toilet-men': { en: 'Toilet, men', ar: 'دورة مياه رجال' }, 'toilet-women': { en: 'Toilet, women', ar: 'دورة مياه سيدات' }, prayer: { en: 'Prayer room', ar: 'مصلى' },
};
const FLOOR_NAMES: Record<VenueFloorId, { en: string; ar: string }> = { GF: { en: 'Ground floor', ar: 'الطابق الأرضي' }, '01': { en: 'First floor', ar: 'الطابق الأول' }, '02': { en: 'Second floor', ar: 'الطابق الثاني' } };

/** The published paths of the floors asked for, from the same address visitors use. */
function useFloors(wanted: readonly VenueFloorId[]) {
  const [floors, setFloors] = useState<Partial<Record<VenueFloorId, FloorBundle>>>({});
  const [failed, setFailed] = useState(false);
  const asked = useRef(new Set<VenueFloorId>());
  useEffect(() => {
    for (const id of wanted) {
      if (asked.current.has(id)) continue;
      asked.current.add(id);
      fetch(`/api/navigation/${id}`).then(async response => {
        const body = await response.json() as { bundle?: FloorBundle };
        if (!body.bundle) throw new Error('no floor');
        setFloors(current => ({ ...current, [id]: body.bundle }));
      }).catch(() => { asked.current.delete(id); setFailed(true); });
    }
  }, [wanted]);
  return { floors, failed };
}

function Panel() {
  const { draft, published, edit, problems } = useVenueCms();
  const [floorId, setFloorId] = useState<VenueFloorId>('GF');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [placing, setPlacing] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const points = draft.points;
  const usedFloors = VENUE_FLOORS.filter(id => id === floorId || points.some(point => point.floorId === id)).join('|');
  const { floors, failed } = useFloors(useMemo(() => usedFloors.split('|') as VenueFloorId[], [usedFloors]));
  const linkOf = useCallback((id: VenueFloorId, point: Point) => { const floor = floors[id]; return floor ? livePointLinkerFor(floor)(point) : undefined; }, [floors]);
  /** undefined while the paths load, null when the point cannot be reached. */
  const links = useMemo(() => new Map(points.map(point => [point.id, linkOf(point.floorId, point.point)])), [points, linkOf]);
  const unreachable = points.filter(point => point.active && links.get(point.id) === null);
  const selected = points.find(point => point.id === selectedId) ?? null;
  const problem = (field: string) => problems.find(item => item.section === 'points' && item.id === selectedId && item.field === field)?.message;

  const select = (id: string | null) => { setSelectedId(id); setConfirming(false); };
  const change = (id: string, update: Partial<VenuePoint>) => edit('points', current => current.map(point => point.id === id ? { ...point, ...update } : point));
  // The stored link belongs to the old spot; publishing works out the new one.
  const move = (id: string, point: Point) => change(id, { point, link: null });
  const add = (at: Point) => {
    const id = newId([...points.map(point => point.id), ...draft.retiredPointIds]);
    edit('points', current => [...current, { id, floorId, point: at, link: null, name: { en: '', ar: '' }, qr: false, active: true }]);
    setPlacing(false); select(id);
  };
  const remove = (point: VenuePoint) => {
    edit('points', current => current.filter(item => item.id !== point.id));
    // Once published, its code may be printed: the id is never given to another point.
    if (published.points.some(item => item.id === point.id)) edit('retiredPointIds', current => current.includes(point.id) ? current : [...current, point.id]);
    select(null);
  };
  const setFacility = (id: string, value: string) => edit('points', current => current.map(point => {
    if (point.id !== id) return point;
    const { facility: _old, ...rest } = point;
    return value ? { ...rest, facility: value as FacilityType } : rest;
  }));
  const setScreen = (id: string, value: string) => edit('points', current => current.map(point => {
    if (point.id !== id) return point;
    const { screenId: _old, ...rest } = point;
    return value ? { ...rest, screenId: value } : rest;
  }));

  const nameOf = (point: VenuePoint) => point.name.en || point.name.ar || (point.facility ? FACILITY_NAMES[point.facility].en : 'New point / نقطة جديدة');
  const state = (point: VenuePoint) => { const link = links.get(point.id); return link === undefined ? 'loading' : link ? 'linked' : 'blocked'; };
  const stateText = (point: VenuePoint) => ({ loading: <Bi en="Checking…" ar="جارٍ الفحص…" />, linked: <Bi en="Linked to the path" ar="متصلة بالمسار" />, blocked: <Bi en="Cannot be reached" ar="لا يمكن الوصول إليها" /> })[state(point)];

  return <div className="venue-panel points-tab" data-testid="points-tab">
    <h2><Bi en="Points on the map" ar="النقاط على الخريطة" /></h2>
    <BiNote className="cms-note" en="An ATM, an exit, a desk, a QR sticker or a screen, anywhere people can walk. The route finds the nearest corridor by itself." ar="صراف آلي أو مخرج أو مكتب أو ملصق QR أو شاشة، في أي مكان يمشي فيه الناس. المسار يصل لأقرب ممر وحده." />
    {failed && <p className="cms-field-error" role="alert"><Bi en="A floor's paths could not be loaded. Reload the page." ar="تعذّر تحميل مسارات أحد الطوابق. أعد تحميل الصفحة." /></p>}
    {unreachable.length > 0 && <div className="points-warning" role="status" data-testid="points-unreachable"><BiNote en={`${unreachable.length} point(s) cannot be reached: ${unreachable.map(nameOf).join(', ')}. Visitors do not see them. Move them closer to a corridor.`} ar={`${unreachable.length} نقطة لا يمكن الوصول إليها. الزوار لا يرونها. انقلها أقرب إلى ممر.`} /></div>}
    <div className="points-bar">
      <div role="group" aria-label="Floor / الطابق" className="points-floors">{VENUE_FLOORS.map(id => <button key={id} type="button" aria-pressed={id === floorId} data-testid={`points-floor-${id}`} onClick={() => { setFloorId(id); setPlacing(false); select(null); }}><Bi en={FLOOR_NAMES[id].en} ar={FLOOR_NAMES[id].ar} /></button>)}</div>
      <button type="button" className="points-add" aria-pressed={placing} disabled={!floors[floorId]} data-testid="points-add" onClick={() => { setPlacing(value => !value); select(null); }}>{placing ? <Bi en="Cancel" ar="إلغاء" /> : <Bi en="Add a point" ar="إضافة نقطة" />}</button>
    </div>
    <div className="points-layout">
      <PointsMap floor={floors[floorId]} points={points.filter(point => point.floorId === floorId)} links={links} linkOf={point => linkOf(floorId, point)} selectedId={selectedId} placing={placing} nameOf={nameOf} onPlace={add} onMove={move} onSelect={select} />
      <div className="points-side">
        {selected ? <div className="points-form" data-testid="point-form">
          <p className="points-state" data-state={state(selected)} role="status" data-testid="point-state">{stateText(selected)}</p>
          {state(selected) === 'blocked' && <BiNote className="venue-warn" en="A wall is in the way, or this is not a walking area. Drag the point closer to a corridor; it cannot be published here." ar="يوجد جدار في الطريق أو أن المكان ليس للمشي. اسحب النقطة أقرب إلى ممر، فلا يمكن نشرها هنا." />}
          {problem('point') && state(selected) !== 'blocked' && <p className="cms-field-error" role="alert">{problem('point')}</p>}
          <div className="venue-field"><label htmlFor="point-name-en"><Bi en="Name (English)" ar="الاسم (بالإنجليزية)" /></label><input id="point-name-en" maxLength={80} value={selected.name.en} data-testid="point-name-en" onChange={event => change(selected.id, { name: { ...selected.name, en: event.target.value } })} /></div>
          <div className="venue-field"><label htmlFor="point-name-ar"><Bi en="Name (Arabic)" ar="الاسم (بالعربية)" /></label><input id="point-name-ar" dir="rtl" lang="ar" maxLength={80} value={selected.name.ar} data-testid="point-name-ar" onChange={event => change(selected.id, { name: { ...selected.name, ar: event.target.value } })} />{problem('name') && <p className="cms-field-error" role="alert">{problem('name')}</p>}</div>
          <div className="venue-field"><label htmlFor="point-type"><Bi en="Type" ar="النوع" /></label><select id="point-type" value={selected.facility ?? ''} data-testid="point-type" onChange={event => setFacility(selected.id, event.target.value)}><option value="">No type / بدون نوع</option>{FACILITIES.map(id => <option key={id} value={id}>{FACILITY_NAMES[id].en} / {FACILITY_NAMES[id].ar}</option>)}</select></div>
          <label className="venue-switch"><input type="checkbox" role="switch" checked={selected.active} data-testid="point-active" onChange={event => change(selected.id, { active: event.target.checked })} /><Bi en="Show to visitors" ar="تظهر للزوار" /></label>
          <label className="venue-switch"><input type="checkbox" role="switch" checked={selected.qr} data-testid="point-qr" onChange={event => change(selected.id, { qr: event.target.checked })} /><Bi en="Has a QR sticker" ar="عليها ملصق QR" /></label>
          {selected.qr && <PointCode pointId={selected.id} draft={draft} published={published} />}
          <div className="venue-field"><label htmlFor="point-screen"><Bi en="Screen standing here (optional)" ar="الشاشة الموجودة هنا (اختياري)" /></label><input id="point-screen" dir="ltr" maxLength={40} value={selected.screenId ?? ''} placeholder="entrance" aria-describedby="point-screen-help" data-testid="point-screen" onChange={event => setScreen(selected.id, event.target.value.toLowerCase().replace(/[^a-z0-9-]/g, ''))} />
            <div className="venue-help" id="point-screen-help"><BiNote en="The name after ?screen= in the screen's address. That screen then starts its routes here." ar="الاسم بعد ?screen= في عنوان الشاشة. تبدأ مسارات هذه الشاشة من هنا." />{problem('screenId') && <p className="cms-field-error" role="alert">{problem('screenId')}</p>}</div></div>
          {!selected.facility && (selected.qr || selected.screenId) && <BiNote className="venue-help" en="Without a type, this point is only a starting place: it is not in search or on the map." ar="بدون نوع تكون النقطة مكان بداية فقط، ولا تظهر في البحث أو على الخريطة." />}
          {confirming ? <div className="points-confirm" role="alertdialog" aria-label="Delete this point? / حذف هذه النقطة؟"><BiNote en={selected.qr ? 'Delete this point? A code already printed for it will only open the map.' : 'Delete this point?'} ar={selected.qr ? 'حذف هذه النقطة؟ أي كود مطبوع لها سيفتح الخريطة فقط.' : 'حذف هذه النقطة؟'} /><button type="button" className="points-danger" data-testid="point-delete-confirm" onClick={() => remove(selected)}><Bi en="Delete" ar="حذف" /></button><button type="button" onClick={() => setConfirming(false)}><Bi en="Keep" ar="إبقاء" /></button></div>
            : <button type="button" className="points-danger" data-testid="point-delete" onClick={() => setConfirming(true)}><Bi en="Delete this point" ar="حذف هذه النقطة" /></button>}
        </div> : <BiNote en={placing ? 'Press the spot on the drawing where it stands.' : 'Press a point to edit it, or drag it to move it.'} ar={placing ? 'اضغط على مكانها في الرسم.' : 'اضغط على نقطة لتعديلها، أو اسحبها لنقلها.'} />}
        <h3><Bi en="All points" ar="كل النقاط" /></h3>
        {points.length ? <ul className="points-list" data-testid="points-list">{points.map(point => <li key={point.id}><button type="button" aria-pressed={point.id === selectedId} data-state={state(point)} onClick={() => { setFloorId(point.floorId); setPlacing(false); select(point.id); }}><strong>{nameOf(point)}</strong><span dir="ltr">{point.floorId}</span><span>{point.active ? stateText(point) : <Bi en="Hidden" ar="مخفية" />}</span></button></li>)}</ul>
          : <BiNote en="No points yet." ar="لا توجد نقاط بعد." />}
      </div>
    </div>
  </div>;
}

export const pointsTab: VenueTab = { id: 'points', label: { en: 'Points', ar: 'النقاط' }, ready: true, sections: ['points', 'retiredPointIds'], Panel };
