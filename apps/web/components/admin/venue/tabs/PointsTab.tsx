'use client';
// Owns: the "Points" page of the CMS (feature 2, T207, D166) in three steps: choose a point; place, move, name or delete it on the floor drawing; check
// that visitors can reach it (and its QR code) and publish. Draft, saving and publishing come from useVenueCms() (../venue-cms.tsx).
// Does not own: the drawing with its points (../PointsMap.tsx), how a link is found (lib/point-linking.ts) or the rules (lib/venue/points.ts).
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { FloorBundle, Point } from '@wayfinding/map-engine';
import { livePointLinkerFor } from '../../../../lib/point-linking';
import { FACILITY_NAMES } from '../../../../lib/facility-icons';
import { FACILITIES, newId, stableText, VENUE_FLOORS, type FacilityType, type VenueFloorId, type VenuePoint, type VenueSection } from '../../../../lib/venue';
import { useSay } from '../../studio/language';
import { Finish, Group, Row, Segmented, Step, Switch } from '../../studio/Steps';
import { Pair } from '../../studio/Fields';
import { PointsMap } from '../PointsMap';
import { PointCode } from '../PointCode';
import type { VenueTab } from '../venue-tab';
import { useVenueCms } from '../venue-cms';
import '../points-tab.css';

export const FLOOR_NAMES: Record<VenueFloorId, { en: string; ar: string }> = { GF: { en: 'Ground floor', ar: 'الطابق الأرضي' }, '01': { en: 'First floor', ar: 'الطابق الأول' }, '02': { en: 'Second floor', ar: 'الطابق الثاني' } };

/** The published paths of the floors asked for, from the same address visitors use. */
export function useFloors(wanted: readonly VenueFloorId[]) {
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

/** The other sections of the shared draft, by the pages staff know them from. */
const OTHER: Partial<Record<VenueSection, [string, string]>> = { settings: ['Settings', 'الإعدادات'], places: ['Shops', 'المحلات'], roomTags: ['Shops', 'المحلات'], ads: ['Ads', 'الإعلانات'], offers: ['Offers', 'العروض'], categories: ['Categories', 'الفئات'] };
const SHORT: Record<VenueFloorId, [string, string]> = { GF: ['Ground', 'الأرضي'], '01': ['First', 'الأول'], '02': ['Second', 'الثاني'] };
const PARTS: { of: (point: VenuePoint) => unknown; words: [string, string] }[] = [
  { of: point => [point.floorId, point.point], words: ['its place on the map', 'مكانها على الخريطة'] }, { of: point => point.name, words: ['the name', 'الاسم'] }, { of: point => point.facility, words: ['the type', 'النوع'] },
  { of: point => point.active, words: ['shown to visitors', 'ظهورها للزوار'] }, { of: point => point.qr, words: ['the QR sticker', 'ملصق QR'] }, { of: point => point.screenId, words: ['the screen standing here', 'الشاشة الموجودة هنا'] },
];

function Panel({ hold, shown = true }: { /** True when the studio holds saving back. */ hold?: () => boolean; /** False while another page is open. */ shown?: boolean }) {
  const venue = useVenueCms(); const { draft, published, edit, problems } = venue;
  const { language, say } = useSay();
  const [floorId, setFloorId] = useState<VenueFloorId>('GF');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [placing, setPlacing] = useState(false);
  const [type, setType] = useState<FacilityType | 'none' | ''>('');
  const points = draft.points;
  const usedFloors = VENUE_FLOORS.filter(id => id === floorId || points.some(point => point.floorId === id)).join('|');
  const { floors, failed } = useFloors(useMemo(() => usedFloors.split('|') as VenueFloorId[], [usedFloors]));
  const linkOf = useCallback((id: VenueFloorId, point: Point) => { const floor = floors[id]; return floor ? livePointLinkerFor(floor)(point) : undefined; }, [floors]);
  /** undefined while the paths load, null when the point cannot be reached. */
  const links = useMemo(() => new Map(points.map(point => [point.id, linkOf(point.floorId, point.point)])), [points, linkOf]);
  const unreachable = points.filter(point => point.active && links.get(point.id) === null);
  const selected = points.find(point => point.id === selectedId) ?? null;

  const select = (id: string | null) => setSelectedId(id);
  const change = (id: string, update: Partial<VenuePoint>) => edit('points', current => current.map(point => point.id === id ? { ...point, ...update } : point));
  // The stored link belongs to the old spot; publishing works out the new one.
  const move = (id: string, point: Point) => change(id, { point, link: null });
  const add = (at: Point) => {
    const id = newId([...points.map(point => point.id), ...draft.retiredPointIds]);
    edit('points', current => [...current, { id, floorId, point: at, link: null, name: { en: '', ar: '' }, qr: false, active: true }]);
    setPlacing(false); select(id);
  };

  const typeName = (point: VenuePoint) => point.facility ? FACILITY_NAMES[point.facility][language] : point.qr ? say('QR sticker', 'ملصق QR') : point.screenId ? say('Screen', 'شاشة') : say('No type', 'بدون نوع');
  const nameOf = (point: VenuePoint) => point.name[language] || point.name.en || point.name.ar || (point.facility ? FACILITY_NAMES[point.facility][language] : say('New point', 'نقطة جديدة'));
  const state = (point: VenuePoint) => { const link = links.get(point.id); return link === undefined ? 'loading' : link ? 'linked' : 'blocked'; };

  const row = (point: VenuePoint) => <li key={point.id} data-chosen={point.id === selectedId || undefined}><button type="button" className="st-item" aria-pressed={point.id === selectedId} data-state={state(point)} data-problem={state(point) === 'blocked' && point.active || problems.some(item => item.section === 'points' && item.id === point.id) || undefined} onClick={() => {
    setFloorId(point.floorId); setPlacing(false); select(point.id);
    if (window.matchMedia?.('(max-width: 700px)').matches) requestAnimationFrame(() => document.querySelector('[data-page=points] [data-step="2"]')?.scrollIntoView({ block: 'start' }));
  }}><span className="st-text"><b dir="auto">{nameOf(point)}</b><small>{typeName(point)}{point.floorId !== floorId && <> · {FLOOR_NAMES[point.floorId][language]}</>}{state(point) === 'blocked' && <> · {say('cannot be reached', 'لا يمكن الوصول إليها')}</>}</small></span></button></li>;

  const ofType = points.filter(point => !type || (point.facility ?? 'none') === type);
  // Points that need attention show on every floor's list; the rest under their floor.
  const lost = ofType.filter(point => point.active && links.get(point.id) === null);
  const working = ofType.filter(point => point.floorId === floorId && point.active && !lost.includes(point));
  const hidden = ofType.filter(point => point.floorId === floorId && !point.active);

  const before = new Map(published.points.map(point => [point.id, point]));
  const changes = [
    ...points.flatMap(point => {
      const old = before.get(point.id);
      if (!old) return [say(`a new point, ${nameOf(point)}`, `نقطة جديدة: ${nameOf(point)}`)];
      const parts = PARTS.filter(part => stableText(part.of(point) ?? null) !== stableText(part.of(old) ?? null));
      return parts.length ? [`${nameOf(point)}: ${parts.map(part => say(...part.words)).join(say(', ', '، '))}`] : [];
    }),
    ...published.points.filter(old => !points.some(point => point.id === old.id)).map(old => say(`${nameOf(old)} deleted`, `حُذفت ${nameOf(old)}`)),
  ];
  const changed = changes.length > 4 ? [...changes.slice(0, 4), say(`and ${changes.length - 4} more`, `و${changes.length - 4} غيرها`)] : changes;
  const others = [...new Set((Object.keys(OTHER) as VenueSection[]).filter(section => stableText(draft[section] ?? null) !== stableText(published[section] ?? null)).map(section => say(...OTHER[section]!)))];
  const act = (run: () => Promise<boolean>) => { if (!hold?.()) void run(); };

  return <div className="studio points-page" data-testid="points-tab" data-page="points" dir={language === 'ar' ? 'rtl' : 'ltr'} lang={language}>
    <Step number={1} title={say('Choose a point', 'اختر نقطة')}>
      <Segmented label={say('Floor', 'الطابق')} testid="points-floor" value={floorId} onChange={id => { setFloorId(id); setPlacing(false); select(null); }} options={VENUE_FLOORS.map(id => ({ value: id, label: say(...SHORT[id]) }))} />
      <select aria-label={say('Type', 'النوع')} data-testid="points-filter" value={type} onChange={event => setType(event.target.value as typeof type)}>
        <option value="">{say('All types', 'كل الأنواع')}</option><option value="none">{say('No type', 'بدون نوع')}</option>{FACILITIES.map(id => <option key={id} value={id}>{FACILITY_NAMES[id][language]}</option>)}
      </select>
      <div data-testid="points-list">
        {lost.length > 0 && <div role="status" data-testid="points-unreachable"><Group title={say('Visitors cannot reach', 'لا يمكن للزوار الوصول إليها')}>{lost.map(row)}</Group>
          <p className="st-warn">{say('Visitors do not see these. Move each one closer to a corridor.', 'الزوار لا يرونها. انقل كلًا منها أقرب إلى ممر.')}</p></div>}
        {working.length > 0 && <Group title={say('Working', 'تعمل')}>{working.map(row)}</Group>}
        {hidden.length > 0 && <Group title={say('Hidden from visitors', 'مخفية عن الزوار')}>{hidden.map(row)}</Group>}
        {!lost.length && !working.length && !hidden.length && <p className="st-help">{points.length ? say('No point like this on this floor.', 'لا توجد نقطة كهذه في هذا الطابق.') : say('No points yet.', 'لا توجد نقاط بعد.')}</p>}
      </div>
      <button type="button" className="st-btn" aria-pressed={placing} disabled={!floors[floorId]} data-testid="points-add" onClick={() => { setPlacing(value => !value); select(null); }}>{placing ? say('Cancel', 'إلغاء') : say('Add a point', 'إضافة نقطة')}</button>
    </Step>
    <Step number={2} title={say('Place it and describe it', 'ضعها وصِفها')}>
      {failed && <p className="st-error" role="alert">{say("A floor's paths could not be loaded. Reload the page.", 'تعذّر تحميل مسارات أحد الطوابق. أعد تحميل الصفحة.')}</p>}
      <PointsMap floor={floors[floorId]} points={points.filter(point => point.floorId === floorId)} links={links} linkOf={point => linkOf(floorId, point)} selectedId={selectedId} placing={placing} nameOf={nameOf} onPlace={add} onMove={move} onSelect={select} />
      {selected ? <PointEditor key={selected.id} point={selected} blocked={state(selected) === 'blocked'} onDeleted={() => select(null)} />
        : <p className="st-help">{say('Choose a point from the list or on the drawing, or add one.', 'اختر نقطة من القائمة أو من الرسم، أو أضف نقطة.')}</p>}
    </Step>
    <Step number={3} title={say('Check and publish', 'راجع وانشر')} reached={!!selected || venue.unsaved || venue.unpublished}>
      {selected && <>
        <p className="points-name" dir="auto">{nameOf(selected)}</p>
        <p className="st-state" data-state={state(selected)} data-testid="point-state" role="status">{FLOOR_NAMES[selected.floorId][language]}{say('. ', '. ')}{state(selected) === 'loading' ? say('Checking…', 'جارٍ الفحص…') : state(selected) === 'blocked' ? say('Visitors cannot reach it.', 'لا يمكن للزوار الوصول إليها.') : selected.active ? say('Visitors can reach it.', 'يمكن للزوار الوصول إليها.') : say('Hidden from visitors.', 'مخفية عن الزوار.')}</p>
        {selected.qr && shown && <div className="st-group"><h4>{say('QR sticker', 'ملصق QR')}</h4><PointCode pointId={selected.id} draft={draft} published={published} /></div>}
      </>}
      <Finish say={say} testid="points" changed={changed} unsaved={venue.unsaved} unpublished={venue.unpublished} busy={venue.busy} onPublish={() => act(venue.publish)} onSave={() => act(venue.save)}>
        {others.length > 0 && <p className="st-warn" data-testid="points-others">{say(`Publish also sends your unpublished changes in: ${others.join(', ')}.`, `ينشر الزر أيضًا تغييراتك غير المنشورة في: ${others.join('، ')}.`)}</p>}
        {(problems.length > 0 || venue.error) && <div className="st-error" role="alert">
          <p>{say('Nothing was saved or published. Fix this first:', 'لم يُحفظ أو يُنشر شيء. أصلح هذا أولًا:')}</p>
          <ul>{problems.length ? [...new Set(problems.map(problem => { const point = points.find(item => item.id === problem.id); return `${problem.section === 'points' && point ? `${nameOf(point)}: ` : ''}${problem.message}`; }))].map(text => <li key={text} dir="auto">{text}</li>) : <li dir="auto">{venue.error}</li>}</ul>
        </div>}
      </Finish>
      {shown && <>
        <p className="st-status" role="status" aria-live="polite" data-testid="venue-status">{venue.status.split(' / ')[language === 'ar' ? 1 : 0] ?? venue.status}</p>
        {venue.unsaved && <p className="st-help" data-testid="venue-unsaved">{say('Not saved yet.', 'لم يُحفظ بعد.')}</p>}
        {!venue.unsaved && venue.unpublished && <p className="st-help" data-testid="venue-unpublished">{say('Saved, not published yet.', 'محفوظ ولم يُنشر بعد.')}</p>}
      </>}
    </Step>
  </div>;
}

function PointEditor({ point, blocked, onDeleted }: { point: VenuePoint; blocked: boolean; onDeleted: () => void }) {
  const { published, edit, problems } = useVenueCms(); const { language, say } = useSay();
  const [open, setOpen] = useState('');
  const toggle = (name: string) => setOpen(open === name ? '' : name);
  const problem = (field: string) => problems.find(item => item.section === 'points' && item.id === point.id && item.field === field)?.message;
  const change = (update: Partial<VenuePoint>) => edit('points', current => current.map(item => item.id === point.id ? { ...item, ...update } : item));
  const setFacility = (value: string) => edit('points', current => current.map(item => {
    if (item.id !== point.id) return item;
    const { facility: _old, ...rest } = item;
    return value ? { ...rest, facility: value as FacilityType } : rest;
  }));
  const setScreen = (value: string) => edit('points', current => current.map(item => {
    if (item.id !== point.id) return item;
    const { screenId: _old, ...rest } = item;
    return value ? { ...rest, screenId: value } : rest;
  }));
  const remove = () => {
    edit('points', current => current.filter(item => item.id !== point.id));
    // Once published, its code may be printed: the id is never given to another point.
    if (published.points.some(item => item.id === point.id)) edit('retiredPointIds', current => current.includes(point.id) ? current : [...current, point.id]);
    onDeleted();
  };
  return <div className="st-edit" data-testid="point-form">
    {blocked && <p className="st-error" role="alert">{say('Cannot be reached: a wall is in the way, or this is not a walking area. Drag the point closer to a corridor; it cannot be published here.', 'لا يمكن الوصول إليها: يوجد جدار في الطريق أو أن المكان ليس للمشي. اسحب النقطة أقرب إلى ممر، فلا يمكن نشرها هنا.')}</p>}
    {problem('point') && !blocked && <p className="st-error" role="alert">{problem('point')}</p>}
    <Pair en="Name" ar="الاسم" maxLength={80} testid="point-name" error={problem('name')} value={point.name} onChange={(which, value) => change({ name: { ...point.name, [which]: value } })} />
    <label className="st-field"><b>{say('Type', 'النوع')}</b><select value={point.facility ?? ''} data-testid="point-type" onChange={event => setFacility(event.target.value)}><option value="">{say('No type', 'بدون نوع')}</option>{FACILITIES.map(id => <option key={id} value={id}>{FACILITY_NAMES[id][language]}</option>)}</select></label>
    <div className="st-actions">
      <Switch label={say('Show to visitors', 'تظهر للزوار')} checked={point.active} testid="point-active" onChange={active => change({ active })} />
      <Switch label={say('Has a QR sticker', 'عليها ملصق QR')} checked={point.qr} testid="point-qr" onChange={qr => change({ qr })} />
    </div>
    {!point.facility && (point.qr || point.screenId) && <p className="st-help">{say('Without a type, this point is only a starting place: it is not in search or on the map.', 'بدون نوع تكون النقطة مكان بداية فقط، ولا تظهر في البحث أو على الخريطة.')}</p>}
    <div>
      <Row title={say('Screen standing here', 'الشاشة الموجودة هنا')} value={point.screenId ?? say('None', 'لا توجد')} open={open === 'screen'} onToggle={() => toggle('screen')} testid="point-row-screen" error={problem('screenId')}>
        <input dir="ltr" maxLength={40} value={point.screenId ?? ''} placeholder="entrance" aria-label={say('Screen standing here (optional)', 'الشاشة الموجودة هنا (اختياري)')} aria-describedby="point-screen-help" data-testid="point-screen" onChange={event => setScreen(event.target.value.toLowerCase().replace(/[^a-z0-9-]/g, ''))} />
        <p className="st-help" id="point-screen-help">{say("The name after ?screen= in the screen's address. That screen then starts its routes here.", 'الاسم بعد ?screen= في عنوان الشاشة. تبدأ مسارات هذه الشاشة من هنا.')}</p>
      </Row>
      <Row title={say('Delete this point', 'حذف هذه النقطة')} open={open === 'delete'} onToggle={() => toggle('delete')} testid="point-delete">
        <p>{point.qr ? say('Delete this point? A code already printed for it will only open the map.', 'حذف هذه النقطة؟ أي كود مطبوع لها سيفتح الخريطة فقط.') : say('Delete this point?', 'حذف هذه النقطة؟')}</p>
        <div className="st-actions"><button type="button" className="st-btn" data-danger="" data-testid="point-delete-confirm" onClick={remove}>{say('Delete', 'حذف')}</button><button type="button" className="st-btn" onClick={() => setOpen('')}>{say('Keep it', 'الإبقاء عليها')}</button></div>
      </Row>
    </div>
  </div>;
}

export const pointsTab: VenueTab = { id: 'points', label: { en: 'Points', ar: 'النقاط' }, ready: true, sections: ['points', 'retiredPointIds'], steps: true, ownActions: true, Panel };
