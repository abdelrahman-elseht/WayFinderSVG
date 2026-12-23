'use client';
// Owns: the "Offers" page of the CMS (feature 8, T905) in three steps: choose an offer (grouped Now, Coming, Ended) or add one, change it, check the visitor card and publish.
// Draft, saving and publishing come from useVenueCms() (../venue-cms.tsx); rules of the data are in lib/venue/offers.ts; what shows is lib/live-offers.ts; pure edits in ../offers/offers-model.ts.
import { useEffect, useMemo, useState } from 'react';
import type { Language, Room } from '@wayfinding/map-engine';
import { offerBlock, offerPhase, offerText, type OfferBlock, type OfferPhase } from '../../../../lib/live-offers';
import { roomName } from '../../../../lib/display-name';
import { placeRoom } from '../../../../lib/apply-places';
import { isDay, LIMITS, newId, stableText, VENUE_FLOORS, type VenueData, type VenueFloorId, type VenueOffer } from '../../../../lib/venue';
import { shouldDisplayMapLabel } from '../../../map-label-policy';
import { OfferList } from '../../../offers/OfferList';
import { useSay, type Say } from '../../studio/language';
import { FilePick, Group, Row, Step } from '../../studio/Steps';
import { Pair } from '../../studio/Fields';
import { useVenueToday } from '../closures/use-closures';
import { addDays, byPhase, moveOffer, PHASES } from '../offers/offers-model';
import { OffersSwitch } from '../offers/OffersSwitch';
import { uploadMedia } from '../upload-media';
import type { VenueTab } from '../venue-tab';
import { useVenueCms, type VenueRooms } from '../venue-cms';
import { oneOf, VenueFinish } from '../VenueFinish';
import { FLOOR_NAMES } from './PointsTab';
import '../offers/offers-tab.css';

const IMAGES = 'image/jpeg,image/png,image/webp,image/avif';
const PHASE: Record<OfferPhase, [string, string]> = { live: ['Now', 'الآن'], coming: ['Coming', 'قادمة'], ended: ['Ended', 'انتهت'] };
export const WHY: Record<OfferBlock, [string, string]> = {
  'not-allowed': ['Not shown: this shop may not show offers', 'لا يظهر: المحل غير مسموح له بعرض العروض'],
  'coming-soon': ['Not shown: the shop is "Coming soon"', 'لا يظهر: المحل «قريبًا»'],
  vacant: ['Not shown: the block is vacant', 'لا يظهر: البلوك شاغر'],
  unavailable: ['Not shown: the room is marked unavailable on the drawing', 'لا يظهر: الغرفة غير متاحة حسب الرسم'],
  'no-block': ['Not shown: this block no longer exists', 'لا يظهر: هذا البلوك لم يعد موجودًا'],
};
type Block = Pick<Room, 'id' | 'code' | 'name' | 'floorId' | 'place' | 'availability'>;

/** Every block as visitors see it with the given shops on it. */
export function blocksOf(places: VenueData['places'], rooms: VenueRooms): Map<string, Block> {
  const shops = new Map(places.map(place => [place.roomId, place]));
  return new Map(VENUE_FLOORS.flatMap(floorId => rooms[floorId].filter(room => shouldDisplayMapLabel(room.id)).map(info => {
    const room = { ...info, floorId, aliases: [] } as unknown as Room; const shop = shops.get(info.id);
    return [info.id, shop ? placeRoom(room, shop) : room] as const;
  })));
}
function useBlocks(): Map<string, Block> {
  const { draft: { places }, rooms } = useVenueCms();
  return useMemo(() => blocksOf(places, rooms), [places, rooms]);
}
const titleOf = (offer: VenueOffer, language: Language) => offerText(offer.title, language).trim();
const dayWords = (day: string, language: Language) => new Intl.DateTimeFormat(language === 'ar' ? 'ar-u-nu-latn' : 'en-GB', { day: 'numeric', month: 'long', timeZone: 'UTC' }).format(Date.parse(`${day}T00:00:00Z`));
const PARTS: { of: (offer: VenueOffer) => unknown; words: [string, string] }[] = [
  { of: offer => offer.roomId, words: ['the shop', 'المحل'] }, { of: offer => offer.title, words: ['the title', 'العنوان'] }, { of: offer => offer.details, words: ['the details', 'التفاصيل'] },
  { of: offer => offer.image, words: ['the picture', 'الصورة'] }, { of: offer => offer.firstDay, words: ['the first day', 'أول يوم'] }, { of: offer => offer.lastDay, words: ['the last day', 'آخر يوم'] },
];
function changes(offers: readonly VenueOffer[], before: readonly VenueOffer[], say: Say, language: Language): string[] {
  const old = new Map(before.map(offer => [offer.id, offer])); const now = new Set(offers.map(offer => offer.id));
  const name = (offer: VenueOffer) => titleOf(offer, language) || say('a new offer', 'عرض جديد');
  const list = offers.flatMap(offer => {
    const was = old.get(offer.id);
    if (!was) return [say(`${name(offer)}: a new offer`, `${name(offer)}: عرض جديد`)];
    const parts = PARTS.filter(part => stableText(part.of(offer) ?? null) !== stableText(part.of(was) ?? null)).map(part => say(...part.words));
    return parts.length ? [`${name(offer)}: ${parts.join(say(', ', '، '))}`] : [];
  });
  list.push(...before.filter(offer => !now.has(offer.id)).map(offer => say(`${name(offer)}: deleted`, `${name(offer)}: حُذف`)));
  if (stableText(offers.map(offer => offer.id).filter(id => old.has(id))) !== stableText(before.map(offer => offer.id).filter(id => now.has(id)))) list.push(say('the order of the offers', 'ترتيب العروض'));
  return list.length > 4 ? [...list.slice(0, 4), say(`and ${list.length - 4} more`, `و${list.length - 4} غيرها`)] : list;
}

function ShopSelect({ value, label, blocks, onChange }: { value: string; label: string; blocks: Map<string, Block>; onChange: (roomId: string) => void }) {
  const { language, say } = useSay();
  return <label className="st-field">{label}<select value={value} data-testid="offer-shop" onChange={event => onChange(event.target.value)}>
    {!blocks.has(value) && <option value={value}>{value || say('Choose a shop', 'اختر محلًا')}</option>}
    {VENUE_FLOORS.map(floor => <optgroup key={floor} label={FLOOR_NAMES[floor][language]}>{[...blocks.values()].filter(room => room.floorId === floor).map(room => <option key={room.id} value={room.id}>{room.code} · {roomName(room, language)}</option>)}</optgroup>)}
  </select></label>;
}

function Panel({ hold, shown = true, target }: { hold?: () => boolean; shown?: boolean; target?: { id: string } }) {
  const { draft, published, edit, problems, unsaved, unpublished } = useVenueCms(); const { offers, settings } = draft;
  const { language, say } = useSay();
  const today = useVenueToday(); const blocks = useBlocks();
  const [activeId, setActiveId] = useState(''); const [adding, setAdding] = useState(false);
  useEffect(() => { if (target) setActiveId(target.id); }, [target]);
  const groups = byPhase(offers, today); const active = offers.find(offer => offer.id === activeId);
  const broken = new Set(problems.filter(problem => problem.section === 'offers').map(problem => problem.id));
  function add(roomId: string) {
    const id = newId(offers.map(offer => offer.id));
    edit('offers', current => [...current, { id, roomId, title: { en: '', ar: '' }, details: { en: '', ar: '' }, image: null, firstDay: today, lastDay: addDays(today, 6) }]); setActiveId(id); setAdding(false);
  }
  const allowed = (tags: typeof draft.roomTags) => Object.keys(tags).filter(id => tags[id].offers).sort();
  const changed = changes(offers, published.offers, say, language);
  if (stableText(allowed(draft.roomTags)) !== stableText(allowed(published.roomTags))) changed.push(say('which shops may show offers', 'المحلات المسموح لها بالعروض'));
  const rest = (tags: typeof draft.roomTags) => stableText(Object.fromEntries(Object.entries(tags).map(([id, { offers: _offers, ...tag }]) => [id, tag] as const).filter(([, tag]) => Object.keys(tag).length)));
  const rowOf = (offer: VenueOffer, phase: OfferPhase) => {
    const room = blocks.get(offer.roomId); const why = phase === 'ended' ? null : offerBlock(offer, draft.roomTags, room);
    const shop = room ? roomName(room, language) : offer.roomId;
    const when = phase === 'live' ? say(`until ${dayWords(offer.lastDay, language)}`, `حتى ${dayWords(offer.lastDay, language)}`) : phase === 'coming' ? say(`from ${dayWords(offer.firstDay, language)}`, `من ${dayWords(offer.firstDay, language)}`) : dayWords(offer.lastDay, language);
    return <li key={offer.id}><button type="button" className="st-item" aria-pressed={offer.id === activeId} data-problem={broken.has(offer.id) || undefined} data-testid={`offer-row-${offer.id}`} onClick={() => {
      setActiveId(offer.id);
      if (window.matchMedia?.('(max-width: 700px)').matches) requestAnimationFrame(() => document.querySelector('[data-page=offers] [data-step="2"]')?.scrollIntoView({ block: 'start' }));
    }}>
      {offer.image ? <img className="offers-thumb" src={offer.image} alt="" /> : <span className="offers-thumb" aria-hidden="true" />}
      <span className="st-text"><b dir="auto">{titleOf(offer, language) || say('No title', 'بلا عنوان')}</b><small>{shop}{say(', ', '، ')}{when}</small>
        {why && <small className="offers-why">{say(...WHY[why])}</small>}{broken.has(offer.id) && <small>{say('Needs fixing', 'يحتاج إلى تصحيح')}</small>}</span>
    </button></li>;
  };
  const room = active && blocks.get(active.roomId);

  return <div className="studio offers" data-testid="offers-tab" data-page="offers" dir={language === 'ar' ? 'rtl' : 'ltr'} lang={language}>
    <Step number={1} title={say('Choose an offer', 'اختر عرضًا')}>
      {PHASES.map(phase => <div key={phase} data-testid={`offers-${phase}`}>{groups[phase].length > 0 && <Group title={say(...PHASE[phase])}>{groups[phase].map(offer => rowOf(offer, phase))}</Group>}</div>)}
      {!offers.length && <p className="st-help">{say('No offer yet.', 'لا يوجد عرض بعد.')}</p>}
      {offers.length < LIMITS.offers ? <>
        <button type="button" className="st-btn" aria-expanded={adding} data-testid="offer-add" onClick={() => setAdding(!adding)}>{say('Add an offer', 'إضافة عرض')}</button>
        {adding && <ShopSelect value="" label={say('For which shop?', 'لأي محل؟')} blocks={blocks} onChange={add} />}
      </> : <p className="st-warn">{say(`At most ${LIMITS.offers} offers`, `${LIMITS.offers} عرض كحد أقصى`)}</p>}
      <p className="st-help">{say(`Visitors see them under "${settings.offersLabel.en}" after Publish. The section hides by itself when nothing is on.`, `يراها الزوار تحت «${settings.offersLabel.ar}» بعد النشر. يختفي القسم وحده عندما لا يوجد عرض.`)}</p>
      <p className="st-help">{say(`Today is ${dayWords(today, language)} in ${published.settings.timeZone}.`, `اليوم ${dayWords(today, language)}.`)}</p>
    </Step>
    <Step number={2} title={say('Change what you need', 'غيّر ما تريد')} reached={!!active} label={say('Change the offer', 'تغيير العرض')}>
      {active && <OfferEditor key={active.id} offer={active} today={today} blocks={blocks} group={groups[offerPhase(active, today)]} onDelete={() => { edit('offers', current => current.filter(offer => offer.id !== active.id)); setActiveId(''); }} />}
    </Step>
    <Step number={3} title={say('Check and publish', 'راجع وانشر')} reached={!!active || unsaved || unpublished}>
      {active && room && shown && <div className="offers-preview" data-testid="offer-preview">
        <OfferList language={language} label={say('Preview', 'معاينة')} items={[{ offer: active, room, shop: roomName(room, language), where: `${room.code} · ${FLOOR_NAMES[room.floorId as VenueFloorId][language]}` }]} /></div>}
      <VenueFinish own={rest(draft.roomTags) === rest(published.roomTags) ? ['offers', 'roomTags'] : ['offers']} changed={changed} hold={hold} />
    </Step>
  </div>;
}

function OfferEditor({ offer, today, blocks, group, onDelete }: { offer: VenueOffer; today: string; blocks: Map<string, Block>; group: readonly VenueOffer[]; onDelete: () => void }) {
  const { draft, edit, problems } = useVenueCms(); const { language, say } = useSay();
  const [open, setOpen] = useState(''); const [status, setStatus] = useState(''); const [busy, setBusy] = useState(false); const [failed, setFailed] = useState('');
  const toggle = (row: string) => setOpen(open === row ? '' : row);
  const set = (patch: Partial<VenueOffer>) => edit('offers', current => current.map(item => item.id === offer.id ? { ...item, ...patch } : item));
  const problem = (field: string) => problems.find(item => item.section === 'offers' && item.id === offer.id && item.field === field)?.message;
  const why = offerBlock(offer, draft.roomTags, blocks.get(offer.roomId)); const at = group.indexOf(offer);
  const early = offer.lastDay < offer.firstDay;
  async function send(file: File) {
    setBusy(true); setFailed('');
    try { set({ image: (await uploadMedia(file, 'image', setStatus)).url }); } catch (reason) { setStatus(say('Upload failed', 'فشل الرفع')); setFailed(reason instanceof Error ? reason.message : String(reason)); } finally { setBusy(false); }
  }
  return <div className="st-edit">
    <div className="st-part">
      <ShopSelect value={offer.roomId} label={say('Shop', 'المحل')} blocks={blocks} onChange={roomId => set({ roomId })} />
      {problem('roomId') && <p className="st-error" role="alert">{problem('roomId')}</p>}
      <OffersSwitch roomId={offer.roomId} />
      {why && <p className="st-warn" role="status" data-testid="offer-why">{say(...WHY[why])}</p>}
      <div>
        <Pair en="Title" ar="العنوان" maxLength={LIMITS.name} testid="offer-title" invalid={!!problem('title')} error={problem('title')} value={offer.title} onChange={(which, value) => set({ title: { ...offer.title, [which]: value } })} />
        <p className="st-help">{say('One language is enough: the other one then shows the same words.', 'لغة واحدة تكفي: ستعرض اللغة الأخرى الكلام نفسه.')}</p>
      </div>
      <div className="st-two">
        <DayField label={say('First day', 'أول يوم')} testId="offer-first-day" value={offer.firstDay} error={problem('firstDay')} onDay={firstDay => set({ firstDay, ...(offer.lastDay < firstDay && { lastDay: firstDay }) })} />
        <DayField label={say('Last day, still shown', 'آخر يوم، يظهر فيه')} testId="offer-last-day" value={offer.lastDay} min={offer.firstDay} error={early ? say('The last day is before the first day', 'آخر يوم قبل أول يوم') : problem('lastDay')} onDay={lastDay => set({ lastDay })} />
      </div>
      <div className="st-field"><b>{say('Picture', 'الصورة')}</b>
        {offer.image && <img className="offers-picture" src={offer.image} alt="" />}
        <div className="st-actions">
          <FilePick label={offer.image ? say('Change the picture', 'تغيير الصورة') : say('Add a picture (optional)', 'إضافة صورة (اختياري)')} accept={IMAGES} disabled={busy} testid="offer-picture" onFiles={files => void send(files[0])} />
          {offer.image && <button type="button" className="st-btn" data-testid="offer-picture-remove" onClick={() => { set({ image: null }); setStatus(''); }}>{say('Remove the picture', 'إزالة الصورة')}</button>}
        </div>
        <p className="st-status" role="status">{oneOf(status, language)}</p>
        {(failed || problem('image')) && <p className="st-error" role="alert">{failed || problem('image')}</p>}
      </div>
    </div>
    <div>
      <Row title={say('Details', 'التفاصيل')} value={offerText(offer.details, language) || say('None', 'لا يوجد')} open={open === 'details'} onToggle={() => toggle('details')} testid="offer-row-details" error={problem('details')}>
        <Pair en="Details" ar="التفاصيل" rows={3} maxLength={LIMITS.text} testid="offer-details" value={offer.details} onChange={(which, value) => set({ details: { ...offer.details, [which]: value } })} />
      </Row>
      <Row title={say('Order on the screen', 'الترتيب على الشاشة')} value={say(`${at + 1} of ${group.length}`, `${at + 1} من ${group.length}`)} open={open === 'order'} onToggle={() => toggle('order')} testid="offer-row-order">
        <div className="st-actions">
          <button type="button" className="st-btn" disabled={at <= 0} data-testid="offer-up" onClick={() => edit('offers', current => moveOffer(current, offer.id, -1, today))}>{say('Move up', 'تحريك لأعلى')}</button>
          <button type="button" className="st-btn" disabled={at >= group.length - 1} data-testid="offer-down" onClick={() => edit('offers', current => moveOffer(current, offer.id, 1, today))}>{say('Move down', 'تحريك لأسفل')}</button>
        </div>
      </Row>
      <Row title={say('Delete this offer', 'حذف هذا العرض')} open={open === 'delete'} onToggle={() => toggle('delete')} testid="offer-delete">
        <div className="st-actions">
          <button type="button" className="st-btn" data-danger="" data-testid="offer-delete-confirm" onClick={onDelete}>{say('Delete this offer', 'حذف العرض')}</button>
          <button type="button" className="st-btn" onClick={() => setOpen('')}>{say('Keep it', 'الإبقاء عليه')}</button>
        </div>
      </Row>
    </div>
  </div>;
}

/** Kept as typed: a date being retyped is empty for a moment, and the draft must always hold a real day. */
function DayField({ label, testId, value, min, error, onDay }: { label: string; testId: string; value: string; min?: string; error?: string; onDay: (day: string) => void }) {
  const [typed, setTyped] = useState<string | null>(null);
  return <div className="st-field"><label className="st-field">{label}<input type="date" dir="ltr" min={min} value={typed ?? value} aria-invalid={!!error} data-testid={testId}
    onChange={event => { const day = event.target.value; setTyped(day); if (isDay(day)) onDay(day); }} onBlur={() => setTyped(null)} /></label>{error && <p className="st-error" role="alert">{error}</p>}</div>;
}

export const offersTab: VenueTab = { id: 'offers', label: { en: 'Offers', ar: 'العروض' }, ready: true, sections: ['offers'], steps: true, ownActions: true, Panel };
