'use client';
// Owns: the "Offers" tab of the CMS (feature 8, T905): the offers that show now, are coming or have ended, in the visitors' order; adding, editing, moving and deleting one; why one does not show; a preview.
// Draft, saving and publishing come from useVenueCms() (../venue-cms.tsx); rules of the data are in lib/venue/offers.ts; what shows is lib/live-offers.ts; pure edits in ../offers/offers-model.ts.
import { useId, useMemo, useState, type ReactNode } from 'react';
import type { Language, Localized } from '@wayfinding/map-engine';
import { offerBlock, offerPhase, type OfferBlock, type OfferPhase } from '../../../../lib/live-offers';
import { roomName } from '../../../../lib/display-name';
import { placeRoom } from '../../../../lib/apply-places';
import { isDay, LIMITS, newId, VENUE_FLOORS, type VenueFloorId, type VenueOffer } from '../../../../lib/venue';
import type { Room } from '@wayfinding/map-engine';
import { shouldDisplayMapLabel } from '../../../map-label-policy';
import { OfferList } from '../../../offers/OfferList';
import { Bi, BiNote, UploadField } from '../../CmsFields';
import { useVenueToday } from '../closures/use-closures';
import { addDays, byPhase, moveOffer, PHASES } from '../offers/offers-model';
import { OffersSwitch } from '../offers/OffersSwitch';
import { uploadMedia } from '../upload-media';
import type { VenueTab } from '../venue-tab';
import { useVenueCms } from '../venue-cms';
import { FLOOR_NAMES } from './PointsTab';
import '../offers/offers-tab.css';

const IMAGES = 'image/jpeg,image/png,image/webp,image/avif';
const PHASE: Record<OfferPhase, Localized> = { live: { en: 'Now', ar: 'الآن' }, coming: { en: 'Coming', ar: 'قادمة' }, ended: { en: 'Ended', ar: 'انتهت' } };
const WHY: Record<OfferBlock, Localized> = {
  'not-allowed': { en: 'Not shown: this shop may not show offers', ar: 'لا يظهر: المحل غير مسموح له بعرض العروض' },
  'coming-soon': { en: 'Not shown: the shop is "Coming soon"', ar: 'لا يظهر: المحل «قريبًا»' },
  vacant: { en: 'Not shown: the block is vacant', ar: 'لا يظهر: البلوك شاغر' },
  unavailable: { en: 'Not shown: the room is marked unavailable on the drawing', ar: 'لا يظهر: الغرفة غير متاحة حسب الرسم' },
  'no-block': { en: 'Not shown: this block no longer exists', ar: 'لا يظهر: هذا البلوك لم يعد موجودًا' },
};
type Block = Pick<Room, 'id' | 'code' | 'name' | 'floorId' | 'place' | 'availability'>;

/** Every block as visitors see it with the draft's shops on it. */
function useBlocks(): Map<string, Block> {
  const { draft: { places }, rooms } = useVenueCms();
  return useMemo(() => {
    const shops = new Map(places.map(place => [place.roomId, place]));
    return new Map(VENUE_FLOORS.flatMap(floorId => rooms[floorId].filter(room => shouldDisplayMapLabel(room.id)).map(info => {
      const room = { ...info, floorId, aliases: [] } as unknown as Room; const shop = shops.get(info.id);
      return [info.id, shop ? placeRoom(room, shop) : room] as const;
    })));
  }, [places, rooms]);
}
const titleOf = (offer: VenueOffer) => offer.title.en.trim() || offer.title.ar.trim();

function Field({ label, error, children }: { label: ReactNode; error?: string; children: (id: string, invalid: boolean) => ReactNode }) {
  const id = useId();
  return <div className="venue-field"><label htmlFor={id}>{label}</label>{children(id, !!error)}{error && <p className="cms-field-error" role="alert">{error}</p>}</div>;
}
function ShopSelect({ id, value, blocks, onChange }: { id: string; value: string; blocks: Map<string, Block>; onChange: (roomId: string) => void }) {
  return <select id={id} value={value} data-testid="offer-shop" onChange={event => onChange(event.target.value)}>
    {!blocks.has(value) && <option value={value}>{value || 'Choose a shop / اختر محلًا'}</option>}
    {VENUE_FLOORS.map(floor => <optgroup key={floor} label={`${FLOOR_NAMES[floor].en} / ${FLOOR_NAMES[floor].ar}`}>{[...blocks.values()].filter(room => room.floorId === floor).map(room => <option key={room.id} value={room.id}>{room.code} · {roomName(room, 'en')}</option>)}</optgroup>)}
  </select>;
}

function Panel() {
  const { draft, edit, problems, published } = useVenueCms(); const { offers, settings } = draft;
  const today = useVenueToday(); const blocks = useBlocks(); const addId = useId();
  const [activeId, setActiveId] = useState('');
  const groups = byPhase(offers, today); const active = offers.find(offer => offer.id === activeId);
  const broken = new Set(problems.filter(problem => problem.section === 'offers').map(problem => problem.id));
  function add(roomId: string) {
    const id = newId(offers.map(offer => offer.id));
    edit('offers', current => [...current, { id, roomId, title: { en: '', ar: '' }, details: { en: '', ar: '' }, image: null, firstDay: today, lastDay: addDays(today, 6) }]); setActiveId(id);
  }
  return <div className="venue-panel offers" data-testid="offers-tab">
    <section className="offers-side" aria-label="Offers / العروض">
      <h2><Bi en="Offers" ar="العروض" /></h2>
      <BiNote en={`Visitors see them under "${settings.offersLabel.en}", after Publish. The section hides by itself when nothing is on.`} ar={`يراها الزوار تحت «${settings.offersLabel.ar}» بعد النشر. يختفي القسم وحده عندما لا يوجد عرض.`} />
      <div className="venue-field"><label htmlFor={addId}><Bi en="Add an offer for" ar="إضافة عرض لـ" /></label>{offers.length < LIMITS.offers ? <ShopSelect id={addId} value="" blocks={blocks} onChange={add} /> : <p className="venue-warn"><Bi en={`At most ${LIMITS.offers} offers`} ar={`${LIMITS.offers} عرض كحد أقصى`} /></p>}</div>
      {PHASES.map(phase => <div key={phase} data-testid={`offers-${phase}`}><h3><Bi en={`${PHASE[phase].en} (${groups[phase].length})`} ar={PHASE[phase].ar} /></h3>
        {groups[phase].length > 0 && <ul className="offers-rows">{groups[phase].map(offer => {
          const room = blocks.get(offer.roomId); const why = phase === 'ended' ? null : offerBlock(offer, draft.roomTags, room);
          return <li key={offer.id}><button type="button" className="offers-row" aria-pressed={offer.id === activeId} data-problem={broken.has(offer.id) || undefined} data-testid={`offer-row-${offer.id}`} onClick={() => setActiveId(offer.id)}>
            <strong dir="auto">{titleOf(offer) || 'No title / بلا عنوان'}</strong><span>{room ? `${room.code} · ${roomName(room, 'en')}` : offer.roomId}</span><small dir="ltr">{offer.firstDay} → {offer.lastDay}</small>
            {why && <em><Bi en={WHY[why].en} ar={WHY[why].ar} /></em>}
          </button></li>;
        })}</ul>}</div>)}
      <p className="venue-help"><Bi en={`Today is ${today} in ${published.settings.timeZone}.`} ar={`اليوم \u2066${today}\u2069`} /></p>
    </section>
    <section className="offers-editor" aria-label="Edit the offer / تعديل العرض">
      {active ? <OfferEditor key={active.id} offer={active} today={today} blocks={blocks} group={groups[offerPhase(active, today)]} onDelete={() => { edit('offers', current => current.filter(offer => offer.id !== active.id)); setActiveId(''); }} />
        : <BiNote className="cms-note" en="Choose an offer to edit it, or add one for a shop. An offer starts and ends by itself on its days." ar="اختر عرضًا لتعديله أو أضف عرضًا لمحل. يبدأ العرض وينتهي وحده في أيامه." />}
    </section>
  </div>;
}

function OfferEditor({ offer, today, blocks, group, onDelete }: { offer: VenueOffer; today: string; blocks: Map<string, Block>; group: readonly VenueOffer[]; onDelete: () => void }) {
  const { draft, edit, problems } = useVenueCms();
  const [removing, setRemoving] = useState(false); const [status, setStatus] = useState(''); const [busy, setBusy] = useState(false); const [failed, setFailed] = useState('');
  const set = (patch: Partial<VenueOffer>) => edit('offers', current => current.map(item => item.id === offer.id ? { ...item, ...patch } : item));
  const problem = (field: string) => problems.find(item => item.section === 'offers' && item.id === offer.id && item.field === field)?.message;
  const room = blocks.get(offer.roomId); const why = offerBlock(offer, draft.roomTags, room); const at = group.indexOf(offer);
  async function send(file: File) {
    setBusy(true); setFailed('');
    try { set({ image: (await uploadMedia(file, 'image', setStatus)).url }); } catch (reason) { setStatus('Upload failed / فشل الرفع'); setFailed(reason instanceof Error ? reason.message : String(reason)); } finally { setBusy(false); }
  }
  const text = (field: 'title' | 'details', language: Language, label: Localized) => <Field label={<Bi en={label.en} ar={label.ar} />} error={language === 'en' ? problem(field) : undefined}>{(id, invalid) => {
    const props = { id, dir: language === 'ar' ? 'rtl' : 'ltr', lang: language, value: offer[field][language], 'aria-invalid': invalid, 'data-testid': `offer-${field}-${language}`, onChange: (event: { target: { value: string } }) => set({ [field]: { ...offer[field], [language]: event.target.value } }) };
    return field === 'title' ? <input maxLength={LIMITS.name} {...props} /> : <textarea rows={3} maxLength={LIMITS.text} {...props} />;
  }}</Field>;
  return <>
    <h3 dir="auto">{titleOf(offer) || <Bi en="New offer" ar="عرض جديد" />}</h3>
    <Field label={<Bi en="Shop" ar="المحل" />} error={problem('roomId')}>{id => <ShopSelect id={id} value={offer.roomId} blocks={blocks} onChange={roomId => set({ roomId })} />}</Field>
    <OffersSwitch roomId={offer.roomId} />
    {why && <div role="status" data-testid="offer-why"><BiNote className="venue-warn" en={WHY[why].en} ar={WHY[why].ar} /></div>}
    <div className="venue-fields">
      {text('title', 'en', { en: 'Title in English', ar: 'العنوان بالإنجليزية' })}{text('title', 'ar', { en: 'Title in Arabic', ar: 'العنوان بالعربية' })}
      {text('details', 'en', { en: 'Details in English (optional)', ar: 'التفاصيل بالإنجليزية (اختياري)' })}{text('details', 'ar', { en: 'Details in Arabic (optional)', ar: 'التفاصيل بالعربية (اختياري)' })}
      <DayField label={{ en: 'First day', ar: 'أول يوم' }} testId="offer-first-day" value={offer.firstDay} error={problem('firstDay')} onDay={firstDay => set({ firstDay, ...(offer.lastDay < firstDay && { lastDay: firstDay }) })} />
      <DayField label={{ en: 'Last day (still shown)', ar: 'آخر يوم (يظهر فيه)' }} testId="offer-last-day" value={offer.lastDay} min={offer.firstDay} error={problem('lastDay')} onDay={lastDay => set({ lastDay })} />
    </div>
    <BiNote en="One language is enough: the other one then shows the same words." ar="لغة واحدة تكفي: ستعرض اللغة الأخرى الكلام نفسه." />
    <UploadField label={offer.image ? 'Change the picture / تغيير الصورة' : 'Add a picture (optional) / إضافة صورة (اختياري)'} accept={IMAGES} status={status} disabled={busy} onFile={file => void send(file)} />
    {(failed || problem('image')) && <p className="cms-field-error" role="alert">{failed || problem('image')}</p>}
    <div className="offers-actions">
      {offer.image && <button type="button" onClick={() => { set({ image: null }); setStatus(''); }}><Bi en="Remove the picture" ar="إزالة الصورة" /></button>}
      <button type="button" disabled={at <= 0} data-testid="offer-up" onClick={() => edit('offers', current => moveOffer(current, offer.id, -1, today))}><Bi en="Move up" ar="تحريك لأعلى" /></button>
      <button type="button" disabled={at >= group.length - 1} data-testid="offer-down" onClick={() => edit('offers', current => moveOffer(current, offer.id, 1, today))}><Bi en="Move down" ar="تحريك لأسفل" /></button>
      {removing ? <><button type="button" className="offers-danger" data-testid="offer-delete-confirm" onClick={onDelete}><Bi en="Delete this offer" ar="حذف العرض" /></button><button type="button" autoFocus onClick={() => setRemoving(false)}><Bi en="Keep it" ar="الإبقاء عليه" /></button></>
        : <button type="button" className="offers-danger" data-testid="offer-delete" onClick={() => setRemoving(true)}><Bi en="Delete…" ar="حذف…" /></button>}
    </div>
    {room && <><h3><Bi en="Preview" ar="معاينة" /></h3><div className="offers-preview" data-testid="offer-preview">{(['en', 'ar'] as const).map(language => <div key={language} lang={language} dir={language === 'ar' ? 'rtl' : 'ltr'}>
      <OfferList language={language} label={language === 'ar' ? 'معاينة' : 'Preview'} items={[{ offer, room, shop: roomName(room, language), where: `${room.code} · ${FLOOR_NAMES[room.floorId as VenueFloorId][language]}` }]} /></div>)}</div></>}
  </>;
}

/** Kept as typed: a date being retyped is empty for a moment, and the draft must always hold a real day. */
function DayField({ label, testId, value, min, error, onDay }: { label: Localized; testId: string; value: string; min?: string; error?: string; onDay: (day: string) => void }) {
  const [typed, setTyped] = useState<string | null>(null);
  const early = !!min && value < min;
  return <Field label={<Bi en={label.en} ar={label.ar} />} error={early ? 'The last day is before the first day / آخر يوم قبل أول يوم' : error}>{(id, invalid) => <input id={id} type="date" dir="ltr" min={min} value={typed ?? value} aria-invalid={invalid} data-testid={testId}
    onChange={event => { const day = event.target.value; setTyped(day); if (isDay(day)) onDay(day); }} onBlur={() => setTyped(null)} />}</Field>;
}

export const offersTab: VenueTab = { id: 'offers', label: { en: 'Offers', ar: 'العروض' }, ready: true, sections: ['offers'], Panel };
