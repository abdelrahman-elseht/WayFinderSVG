'use client';
// Owns: the "Shops" tab of the CMS (feature 4, T403): the blocks of every floor, adding a shop to a block, editing it, and clearing it after showing what goes with it.
// Draft, saving and publishing come from useVenueCms() (../venue-cms.tsx); rules of the data are in lib/venue/places.ts; what visitors then see is lib/apply-places.ts.
import { useId, useState, type ReactNode } from 'react';
import { mediaList, storeMedia, type RoomCategory } from '@wayfinding/map-engine';
import { t } from '@wayfinding/i18n';
import type { PlaceStatus, VenueFloorId, VenuePlace } from '../../../../lib/venue';
import { FACILITIES, LIMITS, VENUE_FLOORS, type FacilityType } from '../../../../lib/venue';
import { FACILITY_NAMES } from '../../../../lib/facility-icons';
import { PLACE_CATEGORIES, PLACE_STATUSES } from '../../../../lib/venue/places';
import type { CurationRoomInfo } from '../../../../lib/low-reach-room-ids';
import { uploadMedia } from '../upload-media';
import { MediaListEditor, type MediaChange } from '../../media-list/MediaListEditor';
import { shouldDisplayMapLabel } from '../../../map-label-policy';
import { Bi, BiNote, UploadField } from '../../CmsFields';
import type { VenueTab } from '../venue-tab';
import { useVenueCms } from '../venue-cms';
import { withOffersAllowed } from '../offers/offers-model';
import { OffersSwitch } from '../offers/OffersSwitch';
import { RoofLogoField } from '../roof-logo/RoofLogoField';
import { withRoofLogo } from '../roof-logo/roof-logo-model';
import './shops-tab.css';

const FLOORS: Record<VenueFloorId, string> = { GF: 'Ground Floor / الطابق الأرضي', '01': 'First Floor / الطابق الأول', '02': 'Second Floor / الطابق الثاني' };
const STATUS: Record<PlaceStatus, { en: string; ar: string }> = { open: { en: 'Open', ar: 'مفتوح' }, 'coming-soon': { en: 'Coming soon', ar: 'قريبًا' }, vacant: { en: 'Vacant', ar: 'شاغر' } };
const IMAGES = 'image/jpeg,image/png,image/webp,image/avif';
const categoryName = (category: RoomCategory) => { const key = `category${category[0].toUpperCase()}${category.slice(1)}` as `category${Capitalize<typeof category>}`; return `${t('en', key)} / ${t('ar', key)}`; };
const shopName = (place: VenuePlace) => place.name.en.trim() || place.name.ar.trim();

function Field({ label, error, children }: { label: ReactNode; error?: string; children: (id: string, invalid: boolean) => ReactNode }) {
  const id = useId();
  return <div className="venue-field"><label htmlFor={id}>{label}</label>{children(id, !!error)}{error && <p className="cms-field-error" role="alert">{error}</p>}</div>;
}

function Panel() {
  const { draft, rooms, problems } = useVenueCms();
  const [floorId, setFloorId] = useState<VenueFloorId>('GF');
  const [query, setQuery] = useState(''); const [shopsOnly, setShopsOnly] = useState(false);
  const [activeId, setActiveId] = useState('');
  const places = new Map(draft.places.map(place => [place.roomId, place]));
  const blocks = rooms[floorId].filter(room => shouldDisplayMapLabel(room.id)); // corridors are not blocks a shop can stand on
  const wanted = query.trim().toLowerCase();
  const visible = blocks.filter(room => {
    const place = places.get(room.id);
    return (!shopsOnly || !!place) && [room.code, room.name.en, room.name.ar, place?.name.en, place?.name.ar].some(text => text?.toLowerCase().includes(wanted));
  });
  const active = blocks.find(room => room.id === activeId);
  const broken = new Set(problems.filter(problem => problem.section === 'places').map(problem => problem.id));
  return <div className="venue-panel shops" data-testid="shops-tab">
    <section className="shops-list" aria-label="Blocks / البلوكات">
      <h2><Bi en="Shops" ar="المحلات" /></h2>
      <Field label={<Bi en="Floor" ar="الطابق" />}>{id => <select id={id} value={floorId} data-testid="shops-floor" onChange={event => { setFloorId(event.target.value as VenueFloorId); setActiveId(''); }}>{VENUE_FLOORS.map(floor => <option key={floor} value={floor}>{FLOORS[floor]}</option>)}</select>}</Field>
      <Field label={<Bi en="Search" ar="بحث" />}>{id => <input id={id} type="search" value={query} placeholder="Code or name / الرمز أو الاسم" onChange={event => setQuery(event.target.value)} />}</Field>
      <label className="venue-switch"><input type="checkbox" role="switch" checked={shopsOnly} onChange={event => setShopsOnly(event.target.checked)} /><Bi en="Only blocks with a shop" ar="البلوكات التي عليها محل فقط" /></label>
      <ul>{visible.map(room => {
        const place = places.get(room.id);
        return <li key={room.id}><button type="button" className="shops-block" aria-pressed={room.id === activeId} data-problem={broken.has(room.id) || undefined} data-testid={`shop-block-${room.id}`} onClick={() => setActiveId(room.id)}>
          <b dir="ltr">{room.code}</b><span>{place ? <strong dir="auto">{shopName(place) || STATUS[place.status].en}</strong> : null}<small><Bi en={room.name.en} ar={room.name.ar} /></small></span>
          {place && place.status !== 'open' && <em><Bi en={STATUS[place.status].en} ar={STATUS[place.status].ar} /></em>}
        </button></li>;
      })}</ul>
      {!visible.length && <BiNote en="No block matches." ar="لا يوجد بلوك مطابق." />}
    </section>
    <section className="shops-editor" aria-label="Shop on this block / المحل على هذا البلوك">
      {active ? <ShopEditor key={active.id} room={active} floorId={floorId} place={places.get(active.id)} />
        : <BiNote className="cms-note" en="Choose a block to add a shop to it or to edit its shop. The name shows to visitors exactly as you type it." ar="اختر بلوكًا لإضافة محل إليه أو لتعديل محله. يظهر الاسم للزوار كما تكتبه تمامًا." />}
    </section>
  </div>;
}

function ShopEditor({ room, floorId, place }: { room: CurationRoomInfo; floorId: VenueFloorId; place?: VenuePlace }) {
  const { draft, edit, problems } = useVenueCms();
  const [clearing, setClearing] = useState(false);
  const [upload, setUpload] = useState<string>(); const [busy, setBusy] = useState(false); const [failed, setFailed] = useState('');
  const set = (patch: Partial<VenuePlace>) => edit('places', current => current.map(item => item.roomId === room.id ? { ...item, ...patch } : item));
  const problem = (field: string) => problems.find(item => item.section === 'places' && item.id === room.id && item.field === field)?.message;
  const drawing = <><p className="shops-drawing"><Bi en="On the drawing" ar="على الرسم" />: <b dir="ltr">{room.code}</b> · <Bi en={room.name.en} ar={room.name.ar} /></p>
    <Field label={<Bi en="Quick button leads here" ar="زر سريع يوصّل إلى هنا" />}>{id => <select id={id} value={draft.roomTags[room.id]?.facility ?? ''} data-testid="shop-facility" onChange={event => setFacility(event.target.value as FacilityType | '')}><option value="">None / لا شيء</option>{FACILITIES.map(type => <option key={type} value={type}>{FACILITY_NAMES[type].en} / {FACILITY_NAMES[type].ar}</option>)}</select>}</Field><OffersSwitch roomId={room.id} /><RoofLogoField roomId={room.id} /></>;
  /** What the block is used for stays when its shop changes, so it lives in the room tags, not in the shop (D093). */
  function setFacility(facility: FacilityType | '') {
    edit('roomTags', current => {
      const { [room.id]: old, ...rest } = current;
      const { facility: _old, ...tag } = old ?? {};
      const next = facility ? { ...tag, facility } : tag;
      return Object.keys(next).length ? { ...rest, [room.id]: next } : rest;
    });
  }
  if (!place) return <>
    <h3><bdi>{room.code}</bdi></h3>{drawing}
    <BiNote en="This block shows its name from the drawing. A shop takes the place of that name, its description and its photo." ar="يعرض هذا البلوك اسمه من الرسم. المحل يأخذ مكان الاسم والوصف والصورة." />
    <button type="button" className="shops-add" data-testid="shop-add" onClick={() => edit('places', current => [...current, { roomId: room.id, floorId, name: { en: '', ar: '' }, category: PLACE_CATEGORIES.find(item => item === room.category) ?? 'other', logo: null, description: { en: '', ar: '' }, photo: null, status: 'open' }])}><Bi en="Add a shop here" ar="إضافة محل هنا" /></button>
  </>;

  const offers = draft.offers.filter(offer => offer.roomId === room.id); const offersOn = !!draft.roomTags[room.id]?.offers;
  async function send(file: File) {
    setBusy(true); setFailed('');
    try { const { url } = await uploadMedia(file, 'logo', setUpload); set({ logo: url }); }
    catch (reason) { setUpload('Upload failed / فشل الرفع'); setFailed(reason instanceof Error ? reason.message : String(reason)); }
    finally { setBusy(false); }
  }
  const media = mediaList(place.media, place.photo);
  // A shop's alt text is made from its name (lib/apply-places.ts), so only the files and their order are kept.
  const setMedia = (change: MediaChange) => edit('places', current => current.map(item => {
    if (item.roomId !== room.id) return item;
    const { media: _old, ...rest } = item; const stored = storeMedia(change(mediaList(item.media, item.photo)));
    return { ...rest, photo: stored.image, ...(stored.media ? { media: stored.media } : {}) };
  }));
  function clear() {
    edit('places', current => current.filter(item => item.roomId !== room.id));
    // The next tenant must never show this one's discount: its offers end and its switch goes off. What the block is used for (a toilet) stays.
    edit('offers', current => current.some(offer => offer.roomId === room.id) ? current.filter(offer => offer.roomId !== room.id) : current);
    edit('roomTags', current => withRoofLogo(withOffersAllowed(current, room.id, false), room.id, { shown: true })); // and the next logo is not hidden because this one was
  }
  const removed = [
    shopName(place) && { en: `Name: ${shopName(place)}`, ar: `الاسم: ${shopName(place)}` }, place.logo && { en: 'Logo', ar: 'اللوجو' }, media.length > 0 && { en: `Pictures and videos: ${media.length}`, ar: `الصور والفيديوهات: ${media.length}` },
    (place.description.en || place.description.ar) && { en: 'Description', ar: 'الوصف' }, offers.length > 0 && { en: `Offers: ${offers.length}`, ar: `العروض: ${offers.length}` }, offersOn && { en: 'Its permission to show offers', ar: 'السماح له بعرض العروض' },
  ].filter((item): item is { en: string; ar: string } => !!item);
  const vacant = place.status === 'vacant';
  return <>
    <h3 dir="auto">{shopName(place) || <bdi>{room.code}</bdi>}</h3>{drawing}
    <Field label={<Bi en="Status" ar="الحالة" />} error={problem('status')}>{id => <select id={id} value={place.status} data-testid="shop-status" onChange={event => set({ status: event.target.value as PlaceStatus })}>{PLACE_STATUSES.map(status => <option key={status} value={status}>{STATUS[status].en} / {STATUS[status].ar}</option>)}</select>}</Field>
    {place.status === 'coming-soon' && <BiNote en={'Visitors see the name with "Coming soon" and cannot start a route to it yet.'} ar="يرى الزوار الاسم مع «قريبًا»، ولا يمكنهم بدء مسار إليه بعد." />}
    {vacant && <BiNote en="The block stays on the map without a name and leaves the lists. What you typed below is kept but not shown." ar="يبقى البلوك على الخريطة بلا اسم ويختفي من القوائم. ما كتبته أدناه محفوظ لكنه لا يظهر." />}
    <div className="venue-fields">
      <Field label={<Bi en="Name in English" ar="الاسم بالإنجليزية" />} error={problem('name')}>{(id, invalid) => <input id={id} dir="ltr" maxLength={LIMITS.name} aria-invalid={invalid} value={place.name.en} data-testid="shop-name-en" onChange={event => set({ name: { ...place.name, en: event.target.value } })} />}</Field>
      <Field label={<Bi en="Name in Arabic" ar="الاسم بالعربية" />}>{id => <input id={id} dir="rtl" lang="ar" maxLength={LIMITS.name} value={place.name.ar} data-testid="shop-name-ar" onChange={event => set({ name: { ...place.name, ar: event.target.value } })} />}</Field>
    </div>
    <BiNote en="One language is enough: the other one then shows the same name." ar="لغة واحدة تكفي: ستعرض اللغة الأخرى الاسم نفسه." />
    <Field label={<Bi en="Category" ar="الفئة" />} error={problem('category')}>{id => <select id={id} value={place.category} data-testid="shop-category" onChange={event => set({ category: event.target.value as RoomCategory })}>{PLACE_CATEGORIES.map(category => <option key={category} value={category}>{categoryName(category)}</option>)}</select>}</Field>
    <div className="shops-media" data-testid="shop-logo">
      <div className="shops-picture" data-kind="logo">{place.logo ? <img src={place.logo} alt="" /> : <span>—</span>}</div>
      <UploadField label="Upload logo / رفع اللوجو" accept={IMAGES} disabled={busy} status={upload} onFile={file => void send(file)} />
      {place.logo && <button type="button" onClick={() => { set({ logo: null }); setUpload(undefined); }}><Bi en="Remove logo" ar="إزالة اللوجو" /></button>}
      {problem('logo') && <p className="cms-field-error" role="alert">{problem('logo')}</p>}
    </div>
    <div className="shops-media" data-testid="shop-photo">
      <h4><Bi en="Pictures and videos" ar="الصور والفيديوهات" /></h4>
      <MediaListEditor items={media} onChange={setMedia} disabled={busy} />
      {(problem('photo') || problem('media')) && <p className="cms-field-error" role="alert">{problem('photo') || problem('media')}</p>}
    </div>
    {failed && <p className="cms-field-error" role="alert">{failed}</p>}
    <div className="venue-fields">
      <Field label={<Bi en="Description in English" ar="الوصف بالإنجليزية" />} error={problem('description')}>{id => <textarea id={id} dir="ltr" rows={4} maxLength={LIMITS.text} value={place.description.en} onChange={event => set({ description: { ...place.description, en: event.target.value } })} />}</Field>
      <Field label={<Bi en="Description in Arabic" ar="الوصف بالعربية" />}>{id => <textarea id={id} dir="rtl" lang="ar" rows={4} maxLength={LIMITS.text} value={place.description.ar} onChange={event => set({ description: { ...place.description, ar: event.target.value } })} />}</Field>
    </div>
    {clearing ? <div className="shops-clear" role="group" aria-label="Clear this shop / إزالة هذا المحل" data-testid="shop-clear-list">
      <BiNote en={`The block goes back to "${room.name.en}" from the drawing. This is removed:`} ar={`يعود البلوك إلى «${room.name.ar}» من الرسم. وسيُحذف:`} />
      <ul>{removed.map(item => <li key={item.en}><Bi en={item.en} ar={item.ar} /></li>)}</ul>
      <button type="button" className="shops-danger" data-testid="shop-clear-confirm" onClick={clear}><Bi en="Clear this shop" ar="إزالة المحل" /></button> <button type="button" onClick={() => setClearing(false)}><Bi en="Keep it" ar="الإبقاء عليه" /></button>
    </div> : <button type="button" className="shops-danger" data-testid="shop-clear" onClick={() => setClearing(true)}><Bi en="Clear this shop…" ar="إزالة المحل…" /></button>}
  </>;
}

export const shopsTab: VenueTab = { id: 'shops', label: { en: 'Shops', ar: 'المحلات' }, ready: true, sections: ['places', 'roomTags'], Panel };
