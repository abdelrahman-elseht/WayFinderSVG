'use client';
// Owns: the "Shops" page of the CMS (feature 4, T403) in three steps: choose a shop (or a block without one), change it, check the visitor card and publish.
// Draft, saving and publishing come from useVenueCms() (../venue-cms.tsx); rules of the data are in lib/venue/places.ts; what visitors then see is lib/apply-places.ts.
// Tests: tests/integration/shops-tab.test.tsx
import { useEffect, useState, type ReactNode } from 'react';
import { Search } from 'lucide-react';
import { mediaList, storeMedia, type Floor, type Room, type RoomCategory, type RoomContent } from '@wayfinding/map-engine';
import { t } from '@wayfinding/i18n';
import type { PlaceStatus, PlaceVideo, VenueFloorId, VenuePlace, VenueSection } from '../../../../lib/venue';
import { FACILITIES, LIMITS, VENUE_FLOORS, stableText, type FacilityType } from '../../../../lib/venue';
import { FACILITY_NAMES } from '../../../../lib/facility-icons';
import { PLACE_CATEGORIES, PLACE_STATUSES } from '../../../../lib/venue/places';
import { placeContent, placeRoom } from '../../../../lib/apply-places';
import type { CurationRoomInfo } from '../../../../lib/low-reach-room-ids';
import { uploadMedia } from '../upload-media';
import { MediaListEditor, type MediaChange } from '../../media-list/MediaListEditor';
import { shouldDisplayMapLabel } from '../../../map-label-policy';
import { PlaceThumb } from '../../../search/PlaceThumb';
import { useSay } from '../../studio/language';
import { FilePick, Finish, Group, Row, Segmented, Step } from '../../studio/Steps';
import { Pair } from '../../studio/Fields';
import { SignVideoFields } from '../../studio/SignVideoFields';
import { VisitorPreview } from '../../studio/VisitorPreview';
import type { VenueTab } from '../venue-tab';
import { useVenueCms, type PlaceDrawing } from '../venue-cms';
import { withOffersAllowed } from '../offers/offers-model';
import { OffersSwitch } from '../offers/OffersSwitch';
import { RoofLogoField } from '../roof-logo/RoofLogoField';
import { withRoofLogo } from '../roof-logo/roof-logo-model';
import '../../../search/search.css';
import './shops-tab.css';

const FLOORS: Record<VenueFloorId, [string, string]> = { GF: ['Ground', 'الأرضي'], '01': ['First', 'الأول'], '02': ['Second', 'الثاني'] };
const STATUS: Record<PlaceStatus, [string, string]> = { open: ['Open', 'مفتوح'], 'coming-soon': ['Coming soon', 'قريبًا'], vacant: ['Vacant', 'شاغر'] };
const IMAGES = 'image/jpeg,image/png,image/webp,image/avif';
const categoryKey = (category: RoomCategory) => `category${category[0].toUpperCase()}${category.slice(1)}` as `category${Capitalize<typeof category>}`;
const shopName = (place: VenuePlace) => place.name.en.trim() || place.name.ar.trim();
/** The other sections of the shared draft, by the pages staff know them from. */
const OTHER: Partial<Record<VenueSection, [string, string]>> = { settings: ['Settings', 'الإعدادات'], points: ['Points', 'النقاط'], retiredPointIds: ['Points', 'النقاط'], ads: ['Ads', 'الإعلانات'], offers: ['Offers', 'العروض'], categories: ['Categories', 'الفئات'] };
const PARTS: { of: (place: VenuePlace) => unknown; words: [string, string] }[] = [
  { of: place => place.status, words: ['the status', 'الحالة'] }, { of: place => place.name, words: ['the name', 'الاسم'] }, { of: place => place.description, words: ['the text', 'النص'] },
  { of: place => place.category, words: ['the type', 'النوع'] }, { of: place => [place.media, place.photo], words: ['the pictures and videos', 'الصور والفيديوهات'] },
  { of: place => place.logo, words: ['the logo', 'اللوجو'] }, { of: place => place.signLanguageVideo, words: ['the sign language video', 'فيديو لغة الإشارة'] },
];

/** A block as the drawing and the published content have it, for its picture and the visitor card. */
function blockData(info: CurationRoomInfo, floorId: VenueFloorId, drawing: PlaceDrawing | undefined) {
  const source = drawing?.rooms[floorId]?.find(room => room.id === info.id);
  const room = { id: info.id, code: info.code, name: info.name, category: info.category, floorId, buildingId: 'B03', polygon: null, centroid: [0, 0], contentRef: '', aliases: [], ...source } as unknown as Room;
  const found = drawing?.contents.find(content => content.id === room.contentRef);
  const content = { id: room.contentRef, description: { en: '', ar: '' }, placeholder: false, image: null, imageAlt: { en: '', ar: '' }, ...found } as RoomContent;
  const floor = drawing?.floors?.[floorId] ?? { id: floorId, buildingId: 'B03', name: { en: FLOORS[floorId][0], ar: FLOORS[floorId][1] }, viewBox: [0, 0, 100, 100], mapAsset: '' } as unknown as Floor;
  return { room, content, floor };
}

function Panel({ hold, shown = true, onCategories, target }: { hold?: () => boolean; shown?: boolean; onCategories?: () => void; target?: { id: string } }) {
  const venue = useVenueCms(); const { draft, published, rooms, drawing, problems } = venue;
  const { language, say } = useSay();
  const [floorId, setFloorId] = useState<VenueFloorId>('GF');
  const [query, setQuery] = useState(''); const [adding, setAdding] = useState(false);
  const [activeId, setActiveId] = useState('');
  useEffect(() => {
    const place = target && draft.places.find(item => item.roomId === target.id);
    if (place) { setFloorId(place.floorId); setActiveId(place.roomId); }
  }, [target]);
  const places = new Map(draft.places.map(place => [place.roomId, place]));
  const blocks = rooms[floorId].filter(room => shouldDisplayMapLabel(room.id)); // corridors are not blocks a shop can stand on
  const wanted = query.trim().toLowerCase();
  const found = blocks.filter(room => { const place = places.get(room.id); return [room.code, room.name.en, room.name.ar, place?.name.en, place?.name.ar].some(text => text?.toLowerCase().includes(wanted)); });
  const active = blocks.find(room => room.id === activeId);
  const broken = new Set(problems.filter(problem => problem.section === 'places').map(problem => problem.id));
  const reached = !!active;
  const bare = found.filter(room => !places.has(room.id));

  const row = (info: CurationRoomInfo) => {
    const place = places.get(info.id); const data = blockData(info, floorId, drawing);
    const thumb = place ? placeRoom(data.room, place) : data.room;
    return <li key={info.id} data-chosen={info.id === activeId || undefined}><button type="button" className="st-item" aria-pressed={info.id === activeId} data-problem={broken.has(info.id) || undefined} data-testid={`shop-block-${info.id}`} onClick={() => {
      setActiveId(info.id);
      if (window.matchMedia?.('(max-width: 700px)').matches) requestAnimationFrame(() => document.querySelector('[data-page=shops] [data-step="2"]')?.scrollIntoView({ block: 'start' }));
    }}>
      <PlaceThumb place={thumb} content={place ? placeContent(data.content, place) : data.content} floorRooms={(drawing?.rooms[floorId] ?? []) as unknown as Room[]} />
      <span className="st-text"><b dir="auto">{(place ? shopName(place) : '') || info.name[language]}</b>
        <small><bdi>{info.code}</bdi>{place && <> · {info.name[language]}</>}</small>
        {broken.has(info.id) && <small>{say('Needs fixing', 'يحتاج إلى تصحيح')}</small>}</span>
    </button></li>;
  };

  const before = new Map(published.places.map(place => [place.roomId, place]));
  const tagChanged = (id: string) => stableText(draft.roomTags[id] ?? {}) !== stableText(published.roomTags[id] ?? {});
  const changedShops = [...new Set([...places.keys(), ...before.keys(), ...Object.keys({ ...draft.roomTags, ...published.roomTags })])].filter(id => stableText(places.get(id) ?? null) !== stableText(before.get(id) ?? null) || tagChanged(id));
  const changed = changedShops.slice(0, 4).map(id => {
    const now = places.get(id); const old = before.get(id);
    const name = (now && shopName(now)) || (old && shopName(old)) || Object.values(rooms).flat().find(room => room.id === id)?.code || id;
    const parts = now && old ? [...PARTS.filter(part => stableText(part.of(now) ?? null) !== stableText(part.of(old) ?? null)).map(part => say(...part.words)), ...(tagChanged(id) ? [say('offers, quick button or logo on the map', 'العروض أو الزر السريع أو اللوجو على الخريطة')] : [])]
      : [now ? say('a new shop', 'محل جديد') : old ? say('removed', 'أُزيل') : say('offers, quick button or logo on the map', 'العروض أو الزر السريع أو اللوجو على الخريطة')];
    return `${name}: ${parts.join(say(', ', '، '))}`;
  });
  if (changedShops.length > 4) changed.push(say(`and ${changedShops.length - 4} more`, `و${changedShops.length - 4} غيرها`));
  const others = [...new Set((Object.keys(OTHER) as VenueSection[]).filter(section => stableText(draft[section] ?? null) !== stableText(published[section] ?? null)).map(section => say(...OTHER[section]!)))];
  const act = (run: () => Promise<boolean>) => { if (!hold?.()) void run(); };

  return <div className="studio shops" data-testid="shops-tab" data-page="shops" dir={language === 'ar' ? 'rtl' : 'ltr'} lang={language}>
    <Step number={1} title={say('Choose a shop', 'اختر محلًا')}>
      <div className="st-find"><Search size={20} aria-hidden="true" /><input type="search" value={query} aria-label={say('Find a shop', 'ابحث عن محل')} placeholder={say('Find a shop', 'ابحث عن محل')} onChange={event => setQuery(event.target.value)} /></div>
      <Segmented label={say('Floor', 'الطابق')} testid="shops-floor" value={floorId} onChange={id => { setFloorId(id); setActiveId(''); }} options={VENUE_FLOORS.map(id => ({ value: id, label: say(...FLOORS[id]) }))} />
      <div data-testid="shop-list">
        {PLACE_STATUSES.map(status => { const here = found.filter(room => places.get(room.id)?.status === status); return here.length > 0 && <Group key={status} title={say(...STATUS[status])}>{here.map(row)}</Group>; })}
        {!found.some(room => places.has(room.id)) && <p className="st-help">{wanted ? say('No shop matches.', 'لا يوجد محل مطابق.') : say('No shop on this floor yet.', 'لا يوجد محل في هذا الطابق بعد.')}</p>}
      </div>
      <button type="button" className="st-btn" aria-expanded={adding || !!wanted} data-testid="shop-new" onClick={() => setAdding(!adding)}>{say('Add a new shop', 'إضافة محل جديد')}</button>
      {(adding || !!wanted) && bare.length > 0 && <Group title={say('Blocks without a shop', 'بلوكات بلا محل')}>{bare.map(row)}</Group>}
    </Step>
    <Step number={2} title={say('Change what you need', 'غيّر ما تريد')} reached={reached} label={say('Change the shop', 'تغيير المحل')}>
      {active && <ShopEditor key={active.id} room={active} floorId={floorId} place={places.get(active.id)} onCategories={onCategories} />}
    </Step>
    <Step number={3} title={say('Check and publish', 'راجع وانشر')} reached={reached || venue.unsaved || venue.unpublished}>
      {active && shown && <Preview info={active} floorId={floorId} place={places.get(active.id)} />}
      <Finish say={say} testid="venue" changed={changed} unsaved={venue.unsaved} unpublished={venue.unpublished} busy={venue.busy} onPublish={() => act(venue.publish)} onSave={() => act(venue.save)}>
        {others.length > 0 && <p className="st-warn" data-testid="shops-others">{say(`Publish also sends your unpublished changes in: ${others.join(', ')}.`, `ينشر الزر أيضًا تغييراتك غير المنشورة في: ${others.join('، ')}.`)}</p>}
        {(problems.length > 0 || venue.error) && <div className="st-error" role="alert">
          <p>{say('Nothing was saved or published. Fix this first:', 'لم يُحفظ أو يُنشر شيء. أصلح هذا أولًا:')}</p>
          <ul>{problems.length ? [...new Set(problems.map(problem => `${places.get(problem.id ?? '') ? `${shopName(places.get(problem.id!)!) || Object.values(rooms).flat().find(room => room.id === problem.id)?.code}: ` : ''}${problem.message}`))].map(text => <li key={text} dir="auto">{text}</li>) : <li dir="auto">{venue.error}</li>}</ul>
        </div>}
      </Finish>
      <p className="st-status" role="status" aria-live="polite" data-testid="venue-status">{venue.status.split(' / ')[language === 'ar' ? 1 : 0] ?? venue.status}</p>
      {venue.unsaved && <p className="st-help" data-testid="venue-unsaved">{say('Not saved yet.', 'لم يُحفظ بعد.')}</p>}
      {!venue.unsaved && venue.unpublished && <p className="st-help" data-testid="venue-unpublished">{say('Saved, not published yet.', 'محفوظ ولم يُنشر بعد.')}</p>}
    </Step>
  </div>;
}

function Preview({ info, floorId, place }: { info: CurationRoomInfo; floorId: VenueFloorId; place?: VenuePlace }) {
  const { drawing } = useVenueCms(); const { language } = useSay();
  const data = blockData(info, floorId, drawing);
  return <VisitorPreview room={place ? placeRoom(data.room, place) : data.room} content={place ? placeContent(data.content, place) : data.content} floor={data.floor} language={language} />;
}

function ShopEditor({ room, floorId, place, onCategories }: { room: CurationRoomInfo; floorId: VenueFloorId; place?: VenuePlace; onCategories?: () => void }) {
  const { draft, edit, problems } = useVenueCms(); const { language, say } = useSay();
  const [open, setOpen] = useState(''); const [clearing, setClearing] = useState(false);
  const [upload, setUpload] = useState<string>(); const [busy, setBusy] = useState(false); const [failed, setFailed] = useState('');
  const toggle = (row: string) => setOpen(open === row ? '' : row);
  const set = (patch: Partial<VenuePlace>) => edit('places', current => current.map(item => item.roomId === room.id ? { ...item, ...patch } : item));
  const problem = (field: string) => problems.find(item => item.section === 'places' && item.id === room.id && item.field === field)?.message;
  const facility = draft.roomTags[room.id]?.facility; const offersOn = !!draft.roomTags[room.id]?.offers;
  /** What the block is used for stays when its shop changes, so it lives in the room tags, not in the shop (D093). */
  function setFacility(next: FacilityType | '') {
    edit('roomTags', current => {
      const { [room.id]: old, ...rest } = current;
      const { facility: _old, ...tag } = old ?? {};
      const kept = next ? { ...tag, facility: next } : tag;
      return Object.keys(kept).length ? { ...rest, [room.id]: kept } : rest;
    });
  }
  const drawingLine = <p className="st-help">{say('On the drawing', 'على الرسم')}: <bdi>{room.code}</bdi> · {room.name[language]}</p>;
  const offersRow = <Row title={say('Offers and quick button', 'العروض والزر السريع')} value={[offersOn ? say('May show offers', 'يعرض العروض') : say('No offers', 'بلا عروض'), ...(facility ? [FACILITY_NAMES[facility][language]] : [])].join(say(', ', '، '))} open={open === 'offers'} onToggle={() => toggle('offers')} testid="shop-row-offers">
    <OffersSwitch roomId={room.id} />
    <label className="st-field">{say('Quick button leads here', 'زر سريع يوصّل إلى هنا')}<select value={facility ?? ''} data-testid="shop-facility" onChange={event => setFacility(event.target.value as FacilityType | '')}><option value="">{say('None', 'لا شيء')}</option>{FACILITIES.map(type => <option key={type} value={type}>{FACILITY_NAMES[type][language]}</option>)}</select></label>
  </Row>;

  if (!place) return <div className="st-edit">
    {drawingLine}
    <p className="st-help">{say('This block shows its name from the drawing. A shop takes the place of that name, its description and its photo.', 'يعرض هذا البلوك اسمه من الرسم. المحل يأخذ مكان الاسم والوصف والصورة.')}</p>
    <button type="button" className="st-btn" data-testid="shop-add" onClick={() => edit('places', current => [...current, { roomId: room.id, floorId, name: { en: '', ar: '' }, category: PLACE_CATEGORIES.find(item => item === room.category) ?? 'other', logo: null, description: { en: '', ar: '' }, photo: null, status: 'open' }])}>{say('Add a shop here', 'إضافة محل هنا')}</button>
    <div>
      <Row title={say('Logo on the map', 'اللوجو على الخريطة')} value={draft.roomTags[room.id]?.logo ? say('Has a logo', 'يوجد لوجو') : say('None', 'لا يوجد')} open={open === 'logo'} onToggle={() => toggle('logo')} testid="shop-row-logo" error={problems.find(item => item.section === 'roomTags' && item.id === room.id)?.message}><RoofLogoField roomId={room.id} /></Row>
      {offersRow}
    </div>
  </div>;

  const offers = draft.offers.filter(offer => offer.roomId === room.id);
  async function send(file: File) {
    setBusy(true); setFailed('');
    try { const { url } = await uploadMedia(file, 'logo', setUpload); set({ logo: url }); }
    catch (reason) { setUpload(say('Upload failed', 'فشل الرفع')); setFailed(reason instanceof Error ? reason.message : String(reason)); }
    finally { setBusy(false); }
  }
  const media = mediaList(place.media, place.photo);
  // A shop's alt text is made from its name (lib/apply-places.ts), so only the files and their order are kept.
  const setMedia = (change: MediaChange) => edit('places', current => current.map(item => {
    if (item.roomId !== room.id) return item;
    const { media: _old, ...rest } = item; const stored = storeMedia(change(mediaList(item.media, item.photo)));
    return { ...rest, photo: stored.image, ...(stored.media ? { media: stored.media } : {}) };
  }));
  const video = place.signLanguageVideo;
  /** One change to the shop's video; without a file there is no video, and no field for it is left behind. */
  const setVideo = (change: (value: PlaceVideo) => PlaceVideo) => edit('places', current => current.map(item => {
    if (item.roomId !== room.id) return item;
    const { signLanguageVideo: old, ...rest } = item; const next = change(old ?? { url: '' });
    return next.url ? { ...rest, signLanguageVideo: next } : rest;
  }));
  function clear() {
    edit('places', current => current.filter(item => item.roomId !== room.id));
    // The next tenant must never show this one's discount: its offers end and its switch goes off. What the block is used for (a toilet) stays.
    edit('offers', current => current.some(offer => offer.roomId === room.id) ? current.filter(offer => offer.roomId !== room.id) : current);
    edit('roomTags', current => withRoofLogo(withOffersAllowed(current, room.id, false), room.id, { shown: true })); // and the next logo is not hidden because this one was
  }
  const removed = [
    shopName(place) && say(`Name: ${shopName(place)}`, `الاسم: ${shopName(place)}`), place.logo && say('Logo', 'اللوجو'), media.length > 0 && say(`Pictures and videos: ${media.length}`, `الصور والفيديوهات: ${media.length}`),
    (place.description.en || place.description.ar) && say('Description', 'الوصف'), video && say('Sign language video', 'فيديو لغة الإشارة'), offers.length > 0 && say(`Offers: ${offers.length}`, `العروض: ${offers.length}`), offersOn && say('Its permission to show offers', 'السماح له بعرض العروض'),
  ].filter((item): item is string => !!item);
  const notes: Partial<Record<PlaceStatus, ReactNode>> = {
    'coming-soon': say('Visitors see the name with "Coming soon" and cannot start a route to it yet.', 'يرى الزوار الاسم مع «قريبًا»، ولا يمكنهم بدء مسار إليه بعد.'),
    vacant: say('The block stays on the map without a name and leaves the lists. What you typed is kept but not shown.', 'يبقى البلوك على الخريطة بلا اسم ويختفي من القوائم. ما كتبته محفوظ لكنه لا يظهر.'),
  };
  const nameProblem = problem('name');
  return <div className="st-edit">
    {drawingLine}
    <div className="st-part">
      <div>
        <Pair en="Name" ar="الاسم" maxLength={LIMITS.name} testid="shop-name" invalid={!!nameProblem} error={nameProblem} value={place.name} onChange={(which, value) => set({ name: { ...place.name, [which]: value } })} />
        <p className="st-help">{say('One language is enough: the other one then shows the same name.', 'لغة واحدة تكفي: ستعرض اللغة الأخرى الاسم نفسه.')}</p>
      </div>
      <Pair en="About the shop" ar="عن المحل" rows={4} maxLength={LIMITS.text} testid="shop-about" error={problem('description')} value={place.description} onChange={(which, value) => set({ description: { ...place.description, [which]: value } })} />
    </div>
    <div className="st-part st-field" data-testid="shop-photo">
      <b>{say('Pictures and videos', 'الصور والفيديوهات')}</b>
      <MediaListEditor items={media} onChange={setMedia} disabled={busy} />
      {(problem('photo') || problem('media')) && <p className="st-error" role="alert">{problem('photo') || problem('media')}</p>}
    </div>
    <div>
      <Row title={say('Status', 'الحالة')} value={say(...STATUS[place.status])} open={open === 'status'} onToggle={() => toggle('status')} testid="shop-row-status" error={problem('status')}>
        <Segmented label={say('Status', 'الحالة')} testid="shop-status" value={place.status} onChange={status => set({ status })} options={PLACE_STATUSES.map(status => ({ value: status, label: say(...STATUS[status]) }))} />
        {notes[place.status] && <p className="st-help">{notes[place.status]}</p>}
      </Row>
      <Row title={say('Type of place', 'نوع المكان')} value={t(language, categoryKey(place.category))} open={open === 'type'} onToggle={() => toggle('type')} testid="shop-row-type" error={problem('category')}>
        <select aria-label={say('Type of place', 'نوع المكان')} value={place.category} data-testid="shop-category" onChange={event => set({ category: event.target.value as RoomCategory })}>{PLACE_CATEGORIES.map(category => <option key={category} value={category}>{t(language, categoryKey(category))}</option>)}</select>
      </Row>
      {onCategories && <Row title={say('Categories', 'الفئات')} value={(draft.categories ?? []).filter(category => [category, ...category.groups].some(node => node.places.includes(room.id))).map(category => category.name[language]).join(say(', ', '، ')) || say('Chosen on their page', 'تُختار من صفحتها')} open={open === 'categories'} onToggle={() => toggle('categories')} testid="shop-row-categories">
        <div className="st-actions"><button type="button" className="st-btn" onClick={onCategories}>{say('Go to Categories', 'الذهاب إلى الفئات')}</button></div>
      </Row>}
      <Row title={say('Logo', 'اللوجو')} value={!place.logo ? say('None yet', 'لا يوجد بعد') : draft.roomTags[room.id]?.roofLogo === false ? say('Not on the map', 'غير ظاهر على الخريطة') : say('Shown on the map', 'ظاهر على الخريطة')} open={open === 'logo'} onToggle={() => toggle('logo')} testid="shop-row-logo" error={problem('logo')}>
        <div className="shops-media" data-testid="shop-logo">
          {place.logo && <div className="shops-picture" data-kind="logo"><img src={place.logo} alt="" /></div>}
          <div className="st-actions">
            <FilePick label={say('Upload logo', 'رفع اللوجو')} accept={IMAGES} disabled={busy} onFiles={files => void send(files[0])} />
            {place.logo && <button type="button" className="st-btn" onClick={() => { set({ logo: null }); setUpload(undefined); }}>{say('Remove logo', 'إزالة اللوجو')}</button>}
          </div>
          <p className="st-status" role="status">{upload}</p>
        </div>
        <RoofLogoField roomId={room.id} />
      </Row>
      <Row title={say('Sign language video', 'فيديو لغة الإشارة')} value={video ? say('Has a video', 'يوجد فيديو') : say('None yet', 'لا يوجد بعد')} open={open === 'sign'} onToggle={() => toggle('sign')} testid="shop-row-sign" error={problem('signLanguageVideo')}>
        <SignVideoFields testid="shop-sign" hasVideo={!!video} disabled={busy}
          video={{ value: { url: video?.url ?? '', sources: video?.sources }, change: file => setVideo(value => ({ ...value, url: file.url, sources: file.sources })) }}
          poster={{ value: video?.poster ?? '', change: poster => setVideo(({ poster: _old, ...value }) => poster ? { ...value, poster } : value) }}
          transcript={{ en: { value: video?.transcript?.en ?? '', change: en => setVideo(value => ({ ...value, transcript: { ar: '', ...value.transcript, en } })) }, ar: { value: video?.transcript?.ar ?? '', change: ar => setVideo(value => ({ ...value, transcript: { en: '', ...value.transcript, ar } })) } }} />
      </Row>
      {offersRow}
      <Row title={say('Remove this shop', 'إزالة هذا المحل')} open={clearing} onToggle={() => setClearing(!clearing)} testid="shop-clear">
        <div className="shops-clear" role="group" aria-label={say('Remove this shop', 'إزالة هذا المحل')} data-testid="shop-clear-list">
          <p>{say(`The block goes back to "${room.name.en}" from the drawing. This is removed:`, `يعود البلوك إلى «${room.name.ar}» من الرسم. وسيُحذف:`)}</p>
          <ul>{removed.map(item => <li key={item} dir="auto">{item}</li>)}</ul>
          <div className="st-actions"><button type="button" className="st-btn" data-danger="" data-testid="shop-clear-confirm" onClick={clear}>{say('Remove this shop', 'إزالة المحل')}</button><button type="button" className="st-btn" onClick={() => setClearing(false)}>{say('Keep it', 'الإبقاء عليه')}</button></div>
        </div>
      </Row>
    </div>
    {failed && <p className="st-error" role="alert">{failed}</p>}
  </div>;
}

export const shopsTab: VenueTab = { id: 'shops', label: { en: 'Shops', ar: 'المحلات' }, ready: true, sections: ['places', 'roomTags'], steps: true, ownActions: true, Panel };
