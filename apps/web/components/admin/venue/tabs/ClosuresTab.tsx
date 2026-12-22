'use client';
// Owns: the "Closures" tab of the CMS (feature 7, T806): what is closed now with Reopen and a new day, and closing a lift, an escalator or a drawn part of
// a corridor, after showing what visitors could not reach any more. All of it takes effect at once, without Publish.
// Does not own: the drawing (../closures/ClosuresMap.tsx), the request (../closures/use-closures.ts), what can close (lib/closure-targets.ts) or the effect (lib/closure-impact.ts).
import { useEffect, useMemo, useState } from 'react';
import type { FloorBundle, Localized, Point } from '@wayfinding/map-engine';
import type { RoutingClosure } from '../../../../../../packages/routing/src/apply-closures';
import type { LinkablePoint } from '../../../../../../packages/routing/src/attach-point';
import { closureImpact, type Impact, type ImpactPlace, type ImpactStart } from '../../../../lib/closure-impact';
import { closableLandings, pathsInArea, type ClosableLanding } from '../../../../lib/closure-targets';
import { isListedPoint } from '../../../../lib/places';
import { VENUE_FLOORS, type VenueClosure, type VenueFloorId } from '../../../../lib/venue';
import { isOverdue } from '../../../../lib/venue/days';
import { DEFAULT_REASON } from '../../../closures/closure-text';
import { Bi, BiNote } from '../../CmsFields';
import { ClosuresMap } from '../closures/ClosuresMap';
import { useClosureActions, useVenueToday } from '../closures/use-closures';
import type { VenueTab } from '../venue-tab';
import { useVenueCms } from '../venue-cms';
import { FLOOR_NAMES, useFloors } from './PointsTab';
import '../points-tab.css';
import '../closures/closures-tab.css';

type Kind = VenueClosure['kind'];
const KINDS: { kind: Kind; name: Localized }[] = [{ kind: 'lift', name: { en: 'A lift', ar: 'مصعد' } }, { kind: 'escalator', name: { en: 'An escalator', ar: 'سلم متحرك' } }, { kind: 'corridor', name: { en: 'Part of a corridor', ar: 'جزء من ممر' } }];
const EXTRA = { left: { en: 'left, facing the doors', ar: 'الأيسر وأنت أمام الأبواب' }, right: { en: 'right, facing the doors', ar: 'الأيمن وأنت أمام الأبواب' }, up: { en: 'going up', ar: 'صاعد' }, down: { en: 'going down', ar: 'هابط' } };
const landingName = (landing: ClosableLanding): Localized => {
  const extra = EXTRA[landing.side ?? landing.direction ?? 'up']; const known = landing.side || landing.direction;
  return known ? { en: `${landing.name.en} (${extra.en})`, ar: `${landing.name.ar} (${extra.ar})` } : landing.name;
};
const LINES = { screen: { en: 'Screen', ar: 'الشاشة' }, qr: { en: 'QR sticker', ar: 'ملصق QR' }, default: { en: 'Screens without a place on the map', ar: 'الشاشات التي ليس لها مكان على الخريطة' } };

/** Where visitors start: the screens and QR stickers that are published, and the main entrance for every screen without a point. */
function startsOf(bundles: readonly FloorBundle[], points: ReturnType<typeof useVenueCms>['published']['points']): ImpactStart[] {
  const id = bundles[0]?.floorData.navigationDefaults?.startRoomId; const room = bundles[0]?.floorData.rooms.find(item => item.id === id);
  return [
    ...(room ? [{ id: room.id, name: room.name, floorId: room.floorId, node: room.doorNodeId, fixed: 'default' as const }] : []),
    ...points.flatMap((point): ImpactStart[] => point.active && point.link && (point.screenId || point.qr)
      ? [{ id: point.id, name: { en: point.name.en || point.screenId || point.id, ar: point.name.ar || point.name.en || point.screenId || point.id }, floorId: point.floorId, node: null, point: point as LinkablePoint, fixed: point.screenId ? 'screen' : 'qr' }] : []),
  ];
}

function Panel() {
  const { closures, published } = useVenueCms();
  const { send, busy, error, status } = useClosureActions();
  const today = useVenueToday();
  const { floors, failed } = useFloors(VENUE_FLOORS);
  const bundles = useMemo(() => VENUE_FLOORS.flatMap(id => floors[id] ?? []), [floors]);
  const ready = bundles.length === VENUE_FLOORS.length;
  const landings = useMemo(() => ready ? closableLandings(bundles) : [], [bundles, ready]);
  const [kind, setKind] = useState<Kind>('lift');
  const [transitionId, setTransitionId] = useState<string | null>(null);
  const [floorId, setFloorId] = useState<VenueFloorId>('GF');
  const [area, setArea] = useState<Point[]>([]);
  const [reason, setReason] = useState<Localized>(DEFAULT_REASON);
  const [expectedEnd, setExpectedEnd] = useState('');
  const [days, setDays] = useState<Record<string, string>>({});

  const closing = useMemo(() => kind === 'corridor' && floors[floorId] ? pathsInArea(floors[floorId]!.graph, floorId, area) : [], [kind, floors, floorId, area]);
  const target = useMemo((): RoutingClosure | null => kind === 'corridor' ? closing.length ? { id: 'new', kind, floorId, area } : null
    : transitionId ? { id: 'new', kind, transitionId } : null, [kind, closing, floorId, area, transitionId]);
  const places = useMemo((): ImpactPlace[] => {
    const shops = new Map(published.places.map(place => [place.roomId, place.name]));
    return [
      ...bundles.flatMap(bundle => bundle.floorData.rooms.filter(room => room.public && room.doorNodeId).map(room => ({ id: room.id, name: shops.get(room.id) ?? room.name, code: room.code, floorId: room.floorId, node: room.doorNodeId }))),
      ...published.points.filter(point => point.active && point.link && isListedPoint(point)).map(point => ({ id: point.id, name: point.name, code: '', floorId: point.floorId, node: null, point: point as LinkablePoint })),
    ];
  }, [bundles, published]);
  /** null while it is being worked out. */
  const [impact, setImpact] = useState<{ target: RoutingClosure; list: Impact[] } | null>(null);
  useEffect(() => {
    if (!target || !ready) { setImpact(null); return; }
    // After the hand rests, so dragging a corner stays smooth.
    const timer = setTimeout(() => setImpact({ target, list: closureImpact({ closure: target, closures, starts: startsOf(bundles, published.points), places, bundles }) }), 300);
    return () => clearTimeout(timer);
  }, [target, ready, closures, bundles, published.points, places]);
  const known = impact && impact.target === target ? impact.list : null;
  const strong = known?.filter(item => item.cutOff) ?? [];

  const nameOf = (closure: VenueClosure): Localized => {
    if (closure.kind === 'corridor') return { en: `Part of a corridor, ${FLOOR_NAMES[closure.floorId].en}`, ar: `جزء من ممر، ${FLOOR_NAMES[closure.floorId].ar}` };
    const landing = landings.find(item => item.transitionId === closure.transitionId);
    return landing ? landingName(landing) : closure.kind === 'lift' ? { en: 'Lift', ar: 'مصعد' } : { en: 'Escalator', ar: 'سلم متحرك' };
  };
  const missing = !target ? kind === 'corridor' ? area.length > 2 ? { en: 'This area touches no walking path, so nothing would close.', ar: 'هذه المساحة لا تلمس أي مسار، فلن يُغلق شيء.' } : { en: 'Press the drawing to mark the corners of the closed part, three or more.', ar: 'اضغط على الرسم لتحديد زوايا الجزء المغلق، ثلاث زوايا أو أكثر.' } : { en: 'Choose which one.', ar: 'اختر أيّها.' }
    : !reason.en.trim() || !reason.ar.trim() ? { en: 'Write the reason in both languages.', ar: 'اكتب السبب باللغتين.' }
      : !expectedEnd ? { en: 'Choose the expected last day.', ar: 'اختر آخر يوم متوقع.' } : expectedEnd < today ? { en: 'Choose today or a later day.', ar: 'اختر اليوم أو يومًا بعده.' } : null;
  const close = async () => {
    if (!target || missing) return;
    const { id: _id, ...place } = target;
    const done = await send({ action: 'close', closure: { ...place, reason, expectedEnd } }, 'Closed. Every screen and phone in use knows within a minute. / تم الإغلاق. تعرف كل شاشة وكل هاتف قيد الاستخدام خلال دقيقة.');
    if (done) { setTransitionId(null); setArea([]); setReason(DEFAULT_REASON); setExpectedEnd(''); }
  };

  return <div className="venue-panel closures-tab" data-testid="closures-tab">
    <h2><Bi en="Closures" ar="الإغلاقات" /></h2>
    <BiNote className="cms-note" en="Close a lift, an escalator or part of a corridor. Routes go another way at once, without Publish. Nothing opens by itself: press Reopen when the work is done." ar="أغلق مصعدًا أو سلمًا متحركًا أو جزءًا من ممر. تأخذ المسارات طريقًا آخر فورًا بدون زر النشر. لا يُفتح شيء تلقائيًا: اضغط «إعادة الفتح» عند انتهاء العمل." />
    {failed && <p className="cms-field-error" role="alert"><Bi en="A floor's paths could not be loaded. Reload the page." ar="تعذّر تحميل مسارات أحد الطوابق. أعد تحميل الصفحة." /></p>}
    <div role="status" aria-live="polite" data-testid="closures-status">{status}</div>
    {error && <p className="cms-field-error" role="alert" data-testid="closures-error">{error}</p>}

    <h3><Bi en="Closed now" ar="مغلق الآن" /></h3>
    {closures.length ? <ul className="closures-list" data-testid="closures-list">{closures.map(closure => {
      const name = nameOf(closure); const day = days[closure.id] ?? closure.expectedEnd; const late = isOverdue(closure, today);
      return <li key={closure.id} data-testid={`closure-${closure.id}`}>
        <div><strong><Bi {...name} /></strong><p><Bi {...closure.reason} /></p>{late && <p data-overdue><Bi en="Past the expected day and still closed" ar="فات الموعد المتوقع وما زال مغلقًا" /></p>}
          {closure.kind === 'corridor' && <button type="button" onClick={() => { setKind('corridor'); setFloorId(closure.floorId); setArea([]); }}><Bi en="Show on the drawing" ar="عرض على الرسم" /></button>}</div>
        <div><label><Bi en="Expected last day" ar="آخر يوم متوقع" /><input type="date" value={day} min={today} data-testid="closure-day" onChange={event => setDays(current => ({ ...current, [closure.id]: event.target.value }))} /></label>
          {day !== closure.expectedEnd && <button type="button" disabled={busy || !day || day < today} data-testid="closure-day-save" onClick={() => void send({ action: 'change', id: closure.id, expectedEnd: day }, 'The new day is saved. / حُفظ اليوم الجديد.')}><Bi en="Save the new day" ar="حفظ اليوم الجديد" /></button>}</div>
        <button type="button" disabled={busy} data-testid="closure-reopen" aria-label={`Reopen ${name.en} / إعادة فتح ${name.ar}`} onClick={() => void send({ action: 'reopen', id: closure.id }, `${name.en} is open again. / أُعيد فتح ${name.ar}.`)}><Bi en="Reopen" ar="إعادة الفتح" /></button>
      </li>;
    })}</ul> : <BiNote en="Nothing is closed." ar="لا يوجد شيء مغلق." />}

    <h3><Bi en="Close something" ar="إغلاق جديد" /></h3>
    <div className="closures-kinds" role="group" aria-label="What to close / ما الذي تريد إغلاقه">{KINDS.map(item => <button key={item.kind} type="button" aria-pressed={kind === item.kind} data-testid={`closures-kind-${item.kind}`} onClick={() => { setKind(item.kind); setTransitionId(null); setArea([]); }}><Bi {...item.name} /></button>)}</div>
    {kind !== 'corridor' ? <div className="closures-places" role="group" aria-label="Which one / أيّها">{landings.filter(item => item.kind === kind).map(item => {
      const already = closures.some(closure => closure.kind !== 'corridor' && closure.transitionId === item.transitionId);
      return <button key={item.transitionId} type="button" aria-pressed={transitionId === item.transitionId} disabled={already} data-testid={`closures-place-${item.transitionId}`} onClick={() => setTransitionId(item.transitionId)}><Bi {...landingName(item)} />{already && <> · <Bi en="closed" ar="مغلق" /></>}</button>;
    })}{!ready && !failed && <Bi en="Loading…" ar="جارٍ التحميل…" />}</div> : <>
      <div className="points-floors closures-places" role="group" aria-label="Floor / الطابق">{VENUE_FLOORS.map(id => <button key={id} type="button" aria-pressed={id === floorId} data-testid={`closures-floor-${id}`} onClick={() => { setFloorId(id); setArea([]); }}><Bi {...FLOOR_NAMES[id]} /></button>)}</div>
      <ClosuresMap floor={floors[floorId]} area={area} closing={closing} closed={closures.flatMap(item => item.kind === 'corridor' && item.floorId === floorId ? [{ id: item.id, area: item.area }] : [])} points={published.points.filter(point => point.floorId === floorId && point.active && (point.screenId || point.qr))} onChange={setArea} />
      {target && <BiNote en={`${closing.length === 1 ? '1 path closes' : `${closing.length} paths close`}, shown in red.`} ar={`${closing.length === 1 ? 'سيُغلق مسار واحد' : `عدد المسارات التي ستُغلق: ${closing.length}`}، باللون الأحمر.`} />}
    </>}
    <div className="venue-fields">
      <div className="venue-field"><label htmlFor="closure-reason-en"><Bi en="Reason, shown to visitors (English)" ar="السبب الظاهر للزوار (بالإنجليزية)" /></label><input id="closure-reason-en" maxLength={120} value={reason.en} data-testid="closures-reason-en" onChange={event => setReason(current => ({ ...current, en: event.target.value }))} /></div>
      <div className="venue-field"><label htmlFor="closure-reason-ar"><Bi en="Reason, shown to visitors (Arabic)" ar="السبب الظاهر للزوار (بالعربية)" /></label><input id="closure-reason-ar" dir="rtl" lang="ar" maxLength={120} value={reason.ar} data-testid="closures-reason-ar" onChange={event => setReason(current => ({ ...current, ar: event.target.value }))} /></div>
      <div className="venue-field"><label htmlFor="closure-end"><Bi en="Expected last day" ar="آخر يوم متوقع" /></label><input id="closure-end" type="date" min={today} value={expectedEnd} aria-describedby="closure-end-help" data-testid="closures-end" onChange={event => setExpectedEnd(event.target.value)} />
        <div className="venue-help" id="closure-end-help"><BiNote en="Only a reminder for staff. Visitors do not see it, and it does not reopen anything." ar="تذكير للموظفين فقط. لا يراه الزوار ولا يعيد فتح أي شيء." /></div></div>
    </div>

    {target && (!known ? <div className="closures-impact" role="status"><Bi en="Checking what visitors could not reach…" ar="جارٍ فحص ما لن يصل إليه الزوار…" /></div>
      : <div className="closures-impact" role="status" data-testid="closures-impact" data-strong={strong.length ? '' : undefined} data-none={known.length ? undefined : ''}>
        {strong.length > 0 && <BiNote en={`Warning: every route from here would fail: ${strong.map(item => item.start.name.en).join(', ')}.`} ar={`تحذير: ستفشل كل المسارات من هنا: ${strong.map(item => item.start.name.ar).join('، ')}.`} />}
        {known.length ? <><BiNote en="These places could not be reached any more. Visitors see the reason and places like them." ar="لن يمكن الوصول إلى هذه الأماكن. يرى الزوار السبب وأماكن مشابهة." />
          <ul>{known.map(item => <li key={item.start.id}><details><summary>{item.lost.length} · <Bi {...LINES[item.start.fixed]} /> · <Bi {...item.start.name} /></summary>{item.lost.map(place => `${place.name.en}${place.code ? ` (${place.code})` : ''}`).join(', ')}</details></li>)}</ul></>
          : <BiNote en="Every place can still be reached another way." ar="ما زال يمكن الوصول إلى كل الأماكن من طريق آخر." />}
      </div>)}
    <div className="closures-submit">
      <button type="button" className="closures-close" disabled={busy || !!missing || !known} aria-describedby="closures-missing" data-testid="closures-close" onClick={() => void close()}>{strong.length ? <Bi en="Close anyway, now" ar="أغلق الآن رغم التحذير" /> : <Bi en="Close now" ar="أغلق الآن" />}</button>
      <span id="closures-missing" className="venue-help">{missing && <Bi {...missing} />}</span>
    </div>
  </div>;
}

export const closuresTab: VenueTab = { id: 'closures', label: { en: 'Closures', ar: 'الإغلاقات' }, ready: true, sections: ['closures'], Panel };
