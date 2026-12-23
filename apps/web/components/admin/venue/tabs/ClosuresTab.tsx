'use client';
// Owns: the "Closures" page of the CMS (feature 7, T806) in three steps: choose what to close (and what is closed now, with Reopen and a new day), mark it and say why,
// then see what visitors could not reach and close it. All of it takes effect at once, without Publish.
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
import { useSay } from '../../studio/language';
import { Row, Segmented, Step } from '../../studio/Steps';
import { Pair } from '../../studio/Fields';
import { oneOf } from '../VenueFinish';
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

function Panel({ shown = true }: { shown?: boolean }) {
  const { closures, published } = useVenueCms();
  const { language, say } = useSay();
  const { send, busy, error, status, forget } = useClosureActions();
  const today = useVenueToday();
  const { floors, failed } = useFloors(VENUE_FLOORS);
  const bundles = useMemo(() => VENUE_FLOORS.flatMap(id => floors[id] ?? []), [floors]);
  const ready = bundles.length === VENUE_FLOORS.length;
  const landings = useMemo(() => ready ? closableLandings(bundles) : [], [bundles, ready]);
  const [kind, setKind] = useState<Kind | null>(null);
  const [transitionId, setTransitionId] = useState<string | null>(null);
  const [floorId, setFloorId] = useState<VenueFloorId>('GF');
  const [area, setArea] = useState<Point[]>([]);
  const [reason, setReason] = useState<Localized>(DEFAULT_REASON);
  const [expectedEnd, setExpectedEnd] = useState('');
  const [days, setDays] = useState<Record<string, string>>({});

  const closing = useMemo(() => kind === 'corridor' && floors[floorId] ? pathsInArea(floors[floorId]!.graph, floorId, area) : [], [kind, floors, floorId, area]);
  const target = useMemo((): RoutingClosure | null => !kind ? null : kind === 'corridor' ? closing.length ? { id: 'new', kind, floorId, area } : null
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

  const t = (text: Localized) => text[language];
  const day = (value: string) => new Intl.DateTimeFormat(language === 'ar' ? 'ar-u-nu-latn' : 'en-GB', { day: 'numeric', month: 'long', timeZone: 'UTC' }).format(Date.parse(`${value}T00:00:00Z`));
  const choose = (next: Kind) => { forget(); setKind(next); setTransitionId(null); setArea([]); };
  const closingWhat = target && (target.kind === 'corridor' ? say(`part of the corridor on the ${FLOOR_NAMES[floorId].en}`, `جزءًا من الممر في ${FLOOR_NAMES[floorId].ar}`) : t(nameOf({ ...target, id: 'new' } as VenueClosure)));

  return <div className="studio closures" data-testid="closures-tab" data-page="closures" dir={language === 'ar' ? 'rtl' : 'ltr'} lang={language}>
    <Step number={1} title={say('Choose what to close', 'اختر ما تريد إغلاقه')}>
      <div className="closures-kinds" role="group" aria-label={say('What to close', 'ما الذي تريد إغلاقه')}>{KINDS.map(item => <button key={item.kind} type="button" className="st-btn" aria-pressed={kind === item.kind} data-testid={`closures-kind-${item.kind}`} onClick={() => choose(item.kind)}>{t(item.name)}</button>)}</div>
      {failed && <p className="st-error" role="alert">{say("A floor's paths could not be loaded. Reload the page.", 'تعذّر تحميل مسارات أحد الطوابق. أعد تحميل الصفحة.')}</p>}
      <div className="st-group"><h4>{say('Closed now', 'مغلق الآن')}</h4>
        {closures.length ? <ul className="closures-list" data-testid="closures-list">{closures.map(closure => <ClosedItem key={closure.id} closure={closure} name={nameOf(closure)} today={today} busy={busy} day={days[closure.id] ?? closure.expectedEnd} words={day}
          onDay={value => setDays(current => ({ ...current, [closure.id]: value }))} send={send} onShow={closure.kind === 'corridor' ? () => { setKind('corridor'); setFloorId(closure.floorId); setArea([]); } : undefined} />)}</ul>
          : <p className="st-help">{say('Nothing is closed.', 'لا يوجد شيء مغلق.')}</p>}
      </div>
    </Step>
    <Step number={2} title={say('Mark it and say why', 'حدّده واذكر السبب')} reached={!!kind}>
      {kind && <div className="st-edit">
        {kind !== 'corridor' ? <div className="closures-places" role="group" aria-label={say('Which one', 'أيّها')}>{landings.filter(item => item.kind === kind).map(item => {
          const already = closures.some(closure => closure.kind !== 'corridor' && closure.transitionId === item.transitionId);
          return <button key={item.transitionId} type="button" className="st-btn" aria-pressed={transitionId === item.transitionId} disabled={already} data-testid={`closures-place-${item.transitionId}`} onClick={() => { forget(); setTransitionId(item.transitionId); }}>{t(landingName(item))}{already && say(' · closed', ' · مغلق')}</button>;
        })}{!ready && !failed && <p className="st-help">{say('Loading…', 'جارٍ التحميل…')}</p>}</div> : <>
          <Segmented label={say('Floor', 'الطابق')} testid="closures-floor" value={floorId} onChange={id => { setFloorId(id); setArea([]); }} options={VENUE_FLOORS.map(id => ({ value: id, label: t(FLOOR_NAMES[id]) }))} />
          {shown && <ClosuresMap floor={floors[floorId]} area={area} closing={closing} closed={closures.flatMap(item => item.kind === 'corridor' && item.floorId === floorId ? [{ id: item.id, area: item.area }] : [])} points={published.points.filter(point => point.floorId === floorId && point.active && (point.screenId || point.qr))} onChange={setArea} />}
          {!target && missing && <p className="st-help" data-testid="closures-hint">{t(missing)}</p>}
          {target && <p className="st-help">{say(`${closing.length === 1 ? '1 path closes' : `${closing.length} paths close`}, shown in red.`, `${closing.length === 1 ? 'سيُغلق مسار واحد' : `عدد المسارات التي ستُغلق: ${closing.length}`}، باللون الأحمر.`)}</p>}
        </>}
        <Pair en="Reason visitors see" ar="السبب الذي يراه الزوار" maxLength={120} testid="closures-reason" value={reason} onChange={(which, value) => setReason(current => ({ ...current, [which]: value }))} />
        <div className="st-field closures-end"><label htmlFor="closure-end">{say('Expected last day', 'آخر يوم متوقع')}</label><input id="closure-end" type="date" dir="ltr" min={today} value={expectedEnd} aria-describedby="closure-end-help" data-testid="closures-end" onChange={event => setExpectedEnd(event.target.value)} />
          <p className="st-help" id="closure-end-help">{say('Only a reminder for staff. Visitors do not see it, and it does not reopen anything.', 'تذكير للموظفين فقط. لا يراه الزوار ولا يعيد فتح أي شيء.')}</p></div>
      </div>}
    </Step>
    <Step number={3} title={say('Check and close', 'راجع وأغلق')} reached={!!target || !!status || !!error}>
      {target && (!known ? <div className="closures-impact" role="status">{say('Checking what visitors could not reach…', 'جارٍ فحص ما لن يصل إليه الزوار…')}</div>
        : <div className="closures-impact" role="status" data-testid="closures-impact" data-strong={strong.length ? '' : undefined} data-none={known.length ? undefined : ''}>
          {strong.length > 0 && <p><b>{say(`Warning: every route from here would fail: ${strong.map(item => item.start.name.en).join(', ')}.`, `تحذير: ستفشل كل المسارات من هنا: ${strong.map(item => item.start.name.ar).join('، ')}.`)}</b></p>}
          {known.length ? <><p>{say('These places could not be reached any more. Visitors see the reason and places like them.', 'لن يمكن الوصول إلى هذه الأماكن. يرى الزوار السبب وأماكن مشابهة.')}</p>
            <ul>{known.map(item => <li key={item.start.id}><details><summary>{item.lost.length} · {t(LINES[item.start.fixed])} · {t(item.start.name)}</summary>{item.lost.map(place => `${t(place.name)}${place.code ? ` (${place.code})` : ''}`).join(say(', ', '، '))}</details></li>)}</ul></>
            : <p><b>{say('Every place can still be reached another way.', 'ما زال يمكن الوصول إلى كل الأماكن من طريق آخر.')}</b></p>}
        </div>)}
      {target && <>
        <p><b>{say('You are closing', 'ستغلق')}</b> {closingWhat}{reason[language].trim() && say(`, for: ${reason.en}.`, `، بسبب: ${reason.ar}.`)}</p>
        <p className="st-help">{say('It works at once, without Publish. Nothing opens by itself: press Reopen when the work is done.', 'يعمل فورًا بدون نشر. لا يُفتح شيء تلقائيًا: اضغط «إعادة الفتح» عند انتهاء العمل.')}</p>
        <button type="button" className="st-publish" disabled={busy || !!missing || !known} aria-describedby="closures-missing" data-testid="closures-close" onClick={() => void close()}>{strong.length ? say('Close it now anyway', 'أغلقه الآن رغم التحذير') : say('Close it now', 'أغلقه الآن')}</button>
        <p id="closures-missing" className="st-help">{missing && t(missing)}</p>
      </>}
      <p className="st-status" role="status" aria-live="polite" data-testid="closures-status">{oneOf(status, language)}</p>
      {error && <p className="st-error" role="alert" data-testid="closures-error">{error}</p>}
    </Step>
  </div>;
}

function ClosedItem({ closure, name, today, busy, day, words, onDay, send, onShow }: { closure: VenueClosure; name: Localized; today: string; busy: boolean; day: string; words: (day: string) => string; onDay: (day: string) => void; send: ReturnType<typeof useClosureActions>['send']; onShow?: () => void }) {
  const { language, say } = useSay(); const [open, setOpen] = useState(false);
  return <li data-testid={`closure-${closure.id}`}>
    <b>{name[language]}</b>
    <p className="st-help">{closure.reason[language]}. {say(`Expected until ${words(closure.expectedEnd)}. It stays closed until you reopen it.`, `متوقع حتى ${words(closure.expectedEnd)}. يظل مغلقًا حتى تعيد فتحه.`)}</p>
    {isOverdue(closure, today) && <p className="st-warn" data-overdue>{say('Past the expected day and still closed', 'فات الموعد المتوقع وما زال مغلقًا')}</p>}
    <div className="st-actions">
      <button type="button" className="st-btn" disabled={busy} data-testid="closure-reopen" onClick={() => void send({ action: 'reopen', id: closure.id }, `${name.en} is open again. / أُعيد فتح ${name.ar}.`)}>{say(`Reopen ${name.en}`, `إعادة فتح ${name.ar}`)}</button>
      {onShow && <button type="button" className="st-btn" onClick={onShow}>{say('Show on the drawing', 'عرض على الرسم')}</button>}
    </div>
    <Row title={say('Expected last day', 'آخر يوم متوقع')} value={words(closure.expectedEnd)} open={open} onToggle={() => setOpen(!open)} testid="closure-row-day">
      <input type="date" dir="ltr" aria-label={say('Expected last day', 'آخر يوم متوقع')} value={day} min={today} data-testid="closure-day" onChange={event => onDay(event.target.value)} />
      {day !== closure.expectedEnd && <button type="button" className="st-btn" disabled={busy || !day || day < today} data-testid="closure-day-save" onClick={() => void send({ action: 'change', id: closure.id, expectedEnd: day }, 'The new day is saved. / حُفظ اليوم الجديد.')}>{say('Save the new day', 'حفظ اليوم الجديد')}</button>}
    </Row>
  </li>;
}

export const closuresTab: VenueTab = { id: 'closures', label: { en: 'Closures', ar: 'الإغلاقات' }, ready: true, sections: ['closures'], steps: true, ownActions: true, Panel };
