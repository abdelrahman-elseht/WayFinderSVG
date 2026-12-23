'use client';
// Owns: the Rooms page of the studio in three steps: choose a room (or several), change it, check the visitor card and publish.
// Does not own: the draft, saving or publishing (../CmsEditor.tsx), the fields (room-fields.ts), how several rooms are written (../bulk-fields.tsx).
// Tests: tests/integration/cms-editor.test.tsx, cms-bulk.test.tsx, cms-leave.test.tsx
import { useState } from 'react';
import dynamic from 'next/dynamic';
import { Search } from 'lucide-react';
import { presentationColor, type ColorGroup, type Floor, type Room, type RoomContent } from '@wayfinding/map-engine';
import { t } from '@wayfinding/i18n';
import { categoryColors } from '../../palette';
import { PlaceThumb } from '../../search/PlaceThumb';
import { RoofTextControls, type RoofMixed } from '../RoofTextControls';
import { shared, type useBulkFields } from '../bulk-fields';
import { MediaListEditor } from '../media-list/MediaListEditor';
import { useSay } from '../studio/language';
import { Finish, Group, Row, Segmented, Step, Switch } from '../studio/Steps';
import { Pair } from '../studio/Fields';
import { SignVideoFields } from '../studio/SignVideoFields';
import { VisitorPreview } from '../studio/VisitorPreview';
import '../../search/search.css';
import * as F from './room-fields';

const RoomBlockPreview = dynamic(() => import('../../RoomBlockPreview'), { ssr: false });
export const FLOOR_NAMES = { GF: { short: ['Ground', 'الأرضي'] }, '01': { short: ['First', 'الأول'] }, '02': { short: ['Second', 'الثاني'] } } as const;
type FloorId = keyof typeof FLOOR_NAMES;
const categoryKey = (category: Room['category']) => `category${category[0].toUpperCase()}${category.slice(1)}` as `category${Capitalize<Room['category']>}`;
/** The settings a switch of bulk edit turns on, with the fields each one holds. */
const SWITCHES = {
  about: ['description-en', 'description-ar'], status: ['placeholder'], media: ['media', 'cover'], sign: ['video', 'poster', 'captions', 'transcript-en', 'transcript-ar'],
  name: ['sticker-en', 'sticker-ar', 'sticker-source', 'roof'], colour: ['group', 'block-color'],
} as const;
type Section = keyof typeof SWITCHES;

export type RoomsPageProps = {
  floorId: FloorId; floor: Floor; rooms: Room[]; contents: RoomContent[]; published: RoomContent[];
  colorGroups: ColorGroup[]; groupsChanged: boolean;
  activeId: string; onActive: (id: string) => void; selected: ReadonlySet<string>; onSelected: (next: Set<string>) => void; bulk: boolean; onBulk: (on: boolean) => void;
  fields: ReturnType<typeof useBulkFields>;
  onFloor: (id: FloorId) => void; onColours: () => void; onCategories?: () => void;
  /** The visitor categories a room is in, when the venue is there. */ categoriesOf?: (roomId: string, language: 'en' | 'ar') => string[];
  captionError: string; onCaptionError: (text: string) => void;
  saving: boolean; dirty: boolean; unpublished: boolean; onSave: () => void; onPublish: () => void; status: string; error: string;
  /** False while another page is open: the preview then stands down. */ shown: boolean;
};

export function RoomsPage(props: RoomsPageProps) {
  const { floorId, floor, rooms, contents, published, colorGroups, activeId, selected, bulk, fields } = props;
  const { language, say } = useSay();
  const [query, setQuery] = useState(''); const [category, setCategory] = useState<'all' | Room['category']>('all');
  const [open, setOpen] = useState(''); const [on, setOn] = useState<ReadonlySet<Section>>(new Set()); const [uploading, setUploading] = useState(false); const [captionText, setCaptionText] = useState('');
  const toggle = (row: string) => setOpen(open === row ? '' : row);
  const contentOf = new Map(contents.map(item => [item.id, item]));
  const activeRoom = rooms.find(room => room.id === activeId);
  const active = activeRoom && contentOf.get(activeRoom.contentRef);
  const chosenRooms = rooms.filter(room => selected.has(room.id));
  const chosen = chosenRooms.flatMap(room => contentOf.get(room.contentRef) ?? []);
  const wanted = query.trim().toLocaleLowerCase();
  const visible = rooms.filter(room => [room.code, room.name.en, room.name.ar].some(text => text.toLocaleLowerCase().includes(wanted)) && (category === 'all' || room.category === category));

  const reached = bulk ? chosen.length > 0 : !!active;
  const edit: RoomContent | undefined = bulk ? chosen[0] : active;
  const none = bulk && !chosen.length;
  const blank: RoomContent = { id: '', description: F.emptyLocalized(), placeholder: false, image: null, imageAlt: F.emptyLocalized() };
  // Every field is bound on every draw, also while its switch is off: what was typed for several rooms stays until it is applied or switched off.
  const current = edit ?? blank;
  const en = fields.bind(F.description('en'), current), ar = fields.bind(F.description('ar'), current);
  const placeholder = fields.bind(F.PLACEHOLDER, current);
  const media = fields.bind(F.MEDIA, current), cover = fields.bind(F.COVER, current);
  const video = fields.bind(F.VIDEO, current), poster = fields.bind(F.POSTER, current), captions = fields.bind(F.CAPTIONS, current);
  const signEn = fields.bind(F.transcript('en'), current), signAr = fields.bind(F.transcript('ar'), current);
  const stickerEn = fields.bind(F.sticker('en'), current), stickerAr = fields.bind(F.sticker('ar'), current), sourceName = fields.bind(F.SOURCE_NAME, current);
  const roof = fields.bind(F.ROOF, current);
  const group = fields.bind(F.GROUP, current), blockColor = fields.bind(F.BLOCK_COLOR, current);

  const different = say('Different in each room', 'يختلف من غرفة لأخرى');
  const hint = (field: { mixed: boolean }) => field.mixed ? different : undefined;
  const editRoom = rooms.find(room => room.contentRef === current.id);
  const roofColor = presentationColor(current, colorGroups) || (editRoom ? categoryColors[editRoom.category] : '#d8e6dc');
  // Roof name: the settings the rooms share, under what is typed; the rest is marked as differing.
  const roofKeys = ['hidden', 'content', 'size', 'color'] as const;
  const roofShared = roofKeys.map(key => [key, shared((bulk ? chosen : [current]).map(item => item.presentation?.roofText?.[key]))] as const);
  const roofValue = bulk
    ? { ...(roof.pending?.reset ? {} : Object.fromEntries(roofShared.flatMap(([key, both]) => both.value === undefined ? [] : [[key, both.value]]))), ...roof.pending?.patch }
    : current.presentation?.roofText;
  const roofMixed: RoofMixed = bulk && !roof.pending?.reset ? Object.fromEntries(roofShared.map(([key, both]) => [key, both.mixed && !(key in (roof.pending?.patch ?? {}))])) : {};
  const changeRoof = (patch: Parameters<React.ComponentProps<typeof RoofTextControls>['onChange']>[0]) => roof.change(previous => !patch ? { reset: true, patch: {} } : bulk ? { reset: previous?.reset, patch: { ...previous?.patch, ...patch } } : { patch });

  const hasVideo = bulk ? chosen.some(item => item.signLanguageVideo) || !!video.pending?.url : !!active?.signLanguageVideo;
  const withVideo = chosen.filter(item => item.signLanguageVideo).length;

  const aboutFields = <Pair en="About the room" ar="عن الغرفة" rows={4} testid="room-about" value={{ en: en.value ?? '', ar: ar.value ?? '' }} placeholder={{ en: hint(en), ar: hint(ar) }} onChange={(which, value) => (which === 'en' ? en : ar).change(value)} />;
  const mediaFields = <div className="st-field" data-testid="cms-media-image">
    <b>{say('Pictures and videos', 'الصور والفيديوهات')}</b>
    {media.mixed && <p className="st-help">{different}</p>}
    <MediaListEditor key={bulk ? [...selected].join() : activeId} items={media.value ?? []} onChange={change => media.change(previous => change(previous ?? []))} altText disabled={uploading || none} onBusy={setUploading} />
    <Row title={say('Web link and file rules', 'رابط الويب وشروط الملفات')} open={open === 'link'} onToggle={() => toggle('link')} testid="room-media-link">
      <label className="st-field">{say('Picture link (the cover)', 'رابط الصورة (الغلاف)')}<input dir="ltr" value={cover.value ?? ''} onChange={event => cover.change(event.target.value)} placeholder={hint(cover) ?? '/media/rooms/g-01.webp or https://…'} /></label>
      <p className="st-help">{say('JPEG, PNG, WebP or AVIF pictures and MP4 or WebM videos, up to 20 MB per picture and 60 MB per video after compression. Pictures are resized to at most 1600 px (posters 1280 px) and saved as AVIF, or WebP where AVIF is not available. Videos keep up to 1920×1080 and 60 fps (sign language 720p) and are compressed in this browser, or uploaded unchanged if it cannot. A room has up to 8 pictures and videos; the first is the cover. You can also paste an existing file reference or an HTTP(S) link.',
        'صور JPEG أو PNG أو WebP أو AVIF وفيديوهات MP4 أو WebM، حتى 20 ميغابايت للصورة و60 ميغابايت للفيديو بعد الضغط. تُصغَّر الصور إلى 1600 بكسل (الأغلفة 1280) وتُحفظ بصيغة AVIF أو WebP إن لم يتوفر AVIF. تحتفظ الفيديوهات بحتى 1920×1080 و60 إطارًا (لغة الإشارة 720p) وتُضغط في هذا المتصفح، أو تُرفع دون تغيير إن تعذر ذلك. للغرفة حتى 8 صور وفيديوهات، أولها الغلاف. يمكنك أيضًا لصق مرجع ملف موجود أو رابط HTTP(S).')}</p>
    </Row>
  </div>;
  const statusFields = <Switch label={say('This text is temporary', 'هذا النص مؤقت')} checked={!!placeholder.value} mixed={placeholder.mixed} onChange={checked => placeholder.change(checked)} testid="room-placeholder" />;
  const signFields = <SignVideoFields testid="cms-media-video" links disabled={none} hasVideo={hasVideo}
    video={{ value: video.value ?? { url: '' }, change: value => video.change(value) }}
    poster={{ value: poster.value ?? '', change: value => poster.change(value), placeholder: hint(poster) }}
    transcript={{ en: { value: signEn.value ?? '', change: value => signEn.change(value), placeholder: hint(signEn) }, ar: { value: signAr.value ?? '', change: value => signAr.change(value), placeholder: hint(signAr) } }}
    captions={{ value: bulk || !props.captionError ? captions.value ?? '' : captionText, placeholder: hint(captions), error: bulk ? fields.names.includes('captions') ? fields.problem : '' : props.captionError, change: value => {
      if (bulk) { captions.change(value); return; }
      const problem = F.CAPTIONS.invalid!(value); setCaptionText(value); props.onCaptionError(problem); if (!problem) captions.change(value);
    } }} />;
  const groupSelect = <label className="st-field">{say('Colour group', 'مجموعة اللون')}<select value={group.mixed ? '__mixed__' : group.value || ''} onChange={event => group.change(event.target.value)}>{group.mixed && <option value="__mixed__" disabled>{different}</option>}<option value="">{say('No group', 'بدون مجموعة')}</option>{colorGroups.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label>;
  const colourFields = <>
    <div className="st-two">{groupSelect}
      <div className="st-field"><label htmlFor="cms-block-color">{say('Room colour', 'لون الغرفة')}</label><input id="cms-block-color" type="color" value={blockColor.value || '#d8e6dc'} onChange={event => blockColor.change(event.target.value)} />
        {(blockColor.mixed || group.value) && <small className="st-help">{blockColor.mixed ? different : say('The colour group wins over this colour.', 'تتقدّم مجموعة اللون على هذا اللون.')}</small>}</div>
    </div>
    <div className="st-actions"><button type="button" className="st-btn" onClick={props.onColours}>{say('Manage colour groups', 'إدارة مجموعات الألوان')}</button></div>
  </>;
  const nameFields = <>
    <RoofTextControls value={roofValue} mixed={roofMixed} count={bulk ? chosen.length : 1} roofColor={roofColor} onChange={changeRoof}
      names={<Pair en="Name on the map" ar="الاسم على الخريطة" maxLength={160} testid="room-sticker" value={{ en: stickerEn.value ?? '', ar: stickerAr.value ?? '' }} placeholder={{ en: hint(stickerEn) ?? editRoom?.name.en, ar: hint(stickerAr) ?? editRoom?.name.ar }} onChange={(which, value) => (which === 'en' ? stickerEn : stickerAr).change(value)} />} />
    <div className="st-actions"><button type="button" className="st-btn" onClick={() => sourceName.change(true)}>{say('Use the original name', 'استخدام الاسم الأصلي')}</button>
      {sourceName.pending && <span className="st-help">{say('The original name will be used.', 'سيُستخدم الاسم الأصلي.')}</span>}</div>
  </>;

  const item = (room: Room, pressed: boolean, onClick: () => void) => <button type="button" className="st-item" aria-pressed={pressed} aria-label={`${say('Edit', 'تعديل')} ${room.code} ${F.roomLabel(room, language)}`} data-testid={`room-${room.code}`} onClick={onClick}>
    <PlaceThumb place={room} content={contentOf.get(room.contentRef)} floorRooms={rooms} />
    <span className="st-text"><b dir="auto">{F.roomLabel(room, language)}</b><small><bdi>{room.code}</bdi></small></span>
  </button>;
  const select = (room: Room, checked: boolean) => { const next = new Set(selected); if (checked) next.add(room.id); else next.delete(room.id); props.onSelected(next); };
  const tickRow = (room: Room) => <li key={room.id} data-chosen={selected.has(room.id) || undefined}><div className="st-check">
    <label><input type="checkbox" checked={selected.has(room.id)} aria-label={`${room.code} ${F.roomLabel(room, language)}`} onChange={event => select(room, event.target.checked)} /></label>
    {item(room, false, () => select(room, !selected.has(room.id)))}
  </div></li>;
  const row = (room: Room) => <li key={room.id} data-chosen={room.id === activeId || undefined}>{item(room, room.id === activeId, () => {
    props.onActive(room.id); props.onCaptionError('');
    if (window.matchMedia?.('(max-width: 700px)').matches) requestAnimationFrame(() => document.querySelector('[data-page=rooms] [data-step="2"]')?.scrollIntoView({ block: 'start' }));
  })}</li>;
  const group1 = (title: string, list: Room[], draw: (room: Room) => React.ReactNode) => list.length > 0 && <Group title={title}>{list.map(draw)}</Group>;
  const lacking = visible.filter(room => { const content = contentOf.get(room.contentRef); return !content || F.needsText(content); });

  const changes = contents.flatMap(value => {
    const parts = F.changedParts(value, published.find(entry => entry.id === value.id));
    const room = rooms.find(entry => entry.contentRef === value.id);
    return parts.length ? [`${room ? F.roomLabel(room, language) : value.id}: ${parts.map(part => part[language]).join(say(', ', '، '))}`] : [];
  });
  const changed = [...changes.slice(0, 4), ...(changes.length > 4 ? [say(`and ${changes.length - 4} more rooms`, `و${changes.length - 4} غرف أخرى`)] : []), ...(props.groupsChanged ? [say('the colour groups', 'مجموعات الألوان')] : [])];
  const finish = <Finish say={say} testid="cms" changed={changed} unsaved={props.dirty} unpublished={props.unpublished} busy={props.saving} onPublish={props.onPublish} onSave={props.onSave}>
  </Finish>;

  const sectionOn = (section: Section) => on.has(section) || SWITCHES[section].some(name => fields.names.includes(name));
  const bulkSwitch = (section: Section, label: string, help: string | undefined, children: React.ReactNode) => <div className="st-bulk" data-testid={`bulk-${section}`}>
    <Switch label={label} help={help} checked={sectionOn(section)} disabled={none} testid={`bulk-switch-${section}`} onChange={checked => {
      setOn(now => { const next = new Set(now); if (checked) next.add(section); else next.delete(section); return next; });
      if (!checked) fields.cancel(SWITCHES[section]);
    }} />
    {sectionOn(section) && <div className="st-open">{children}</div>}
  </div>;
  const count = chosen.length; const rooms_ = say(`${count} ${count === 1 ? 'room' : 'rooms'}`, `${count} ${count === 1 ? 'غرفة' : 'غرف'}`);
  const willChange = (Object.keys(SWITCHES) as Section[]).filter(section => SWITCHES[section].some(name => fields.names.includes(name)))
    .map(section => ({ about: say('the text', 'النص'), status: say('the status of the text', 'حالة النص'), media: say('the pictures and videos', 'الصور والفيديوهات'), sign: say('the sign language video', 'فيديو لغة الإشارة'), name: say('the name on the map', 'الاسم على الخريطة'), colour: say('the room colour', 'لون الغرفة') })[section]);

  const categories = activeRoom && props.categoriesOf?.(activeRoom.id, language);
  const signValue = hasVideo ? say('Has a video', 'يوجد فيديو') : say('None yet', 'لا يوجد بعد');
  const roofText = active?.presentation?.roofText;

  return <div className="studio" data-page="rooms" dir={language === 'ar' ? 'rtl' : 'ltr'} lang={language}>
    <Step number={1} title={bulk ? say('Choose the rooms', 'اختر الغرف') : say('Choose a room', 'اختر غرفة')}>
      <div className="st-find"><Search size={20} aria-hidden="true" /><input type="search" aria-label={say('Find a room', 'ابحث عن غرفة')} placeholder={say('Find a room', 'ابحث عن غرفة')} value={query} onChange={event => setQuery(event.target.value)} /></div>
      <Segmented label={say('Floor', 'الطابق')} testid="rooms-floor" value={floorId} disabled={props.saving} onChange={props.onFloor} options={(Object.keys(FLOOR_NAMES) as FloorId[]).map(id => ({ value: id, label: say(FLOOR_NAMES[id].short[0], FLOOR_NAMES[id].short[1]) }))} />
      <select aria-label={say('Filter by category', 'تصفية حسب الفئة')} value={category} onChange={event => setCategory(event.target.value as typeof category)}><option value="all">{say('All categories', 'كل الفئات')}</option>{[...new Set(rooms.map(room => room.category))].map(value => <option key={value} value={value}>{t(language, categoryKey(value))}</option>)}</select>
      <div data-testid="room-list">{bulk
        ? <>{group1(say('Chosen', 'المختارة'), rooms.filter(room => selected.has(room.id)), tickRow)}{group1(say('Not chosen', 'غير المختارة'), visible.filter(room => !selected.has(room.id)), tickRow)}</>
        : <>{group1(say('Needs text', 'تحتاج إلى نص'), lacking, row)}{group1(say('Ready', 'جاهزة'), visible.filter(room => !lacking.includes(room)), row)}</>}
        {!visible.length && <p className="st-help">{say('No room matches.', 'لا توجد غرفة مطابقة.')}</p>}
      </div>
      <div className="st-actions">
        {bulk && <>
          <button type="button" className="st-btn" onClick={() => props.onSelected(new Set([...selected, ...visible.map(room => room.id)]))}>{say('Choose all', 'اختيار الكل')}</button>
          <button type="button" className="st-btn" onClick={() => props.onSelected(new Set())}>{say('Clear', 'مسح')}</button>
        </>}
        <button type="button" className="st-btn" data-testid="rooms-bulk" aria-pressed={bulk} onClick={() => { props.onBulk(!bulk); setOpen(''); props.onCaptionError(''); }}>{bulk ? say('Edit one room', 'تعديل غرفة واحدة') : say('Edit several rooms at once', 'تعديل عدة غرف معًا')}</button>
      </div>
    </Step>

    <Step number={2} title={bulk ? say('Choose what changes', 'اختر ما يتغير') : say('Change what you need', 'غيّر ما تريد')} reached={reached || bulk && fields.pending} label={say('Change the room', 'تغيير الغرفة')}>
      <article className="st-edit">
        {bulk ? <>
          <p className="st-help">{say('Only what you turn on changes. Everything else in the rooms stays as it is.', 'يتغير ما تشغّله فقط. كل ما عدا ذلك يبقى كما هو.')}</p>
          {bulkSwitch('colour', say('Room colour', 'لون الغرفة'), undefined, colourFields)}
          {bulkSwitch('about', say('About the room', 'عن الغرفة'), undefined, aboutFields)}
          {bulkSwitch('status', say('Status of the text', 'حالة النص'), undefined, statusFields)}
          {bulkSwitch('media', say('Pictures and videos', 'الصور والفيديوهات'), say('Replaces the pictures each room has now.', 'تحل محل صور كل غرفة.'), mediaFields)}
          {bulkSwitch('sign', say('Sign language video', 'فيديو لغة الإشارة'), undefined, signFields)}
          {bulkSwitch('name', say('Name on the map', 'الاسم على الخريطة'), undefined, nameFields)}
        </> : activeRoom && active && <>
          <p className="st-help st-narrow-only"><b dir="auto">{F.roomLabel(activeRoom, language)}</b> <bdi>{activeRoom.code}</bdi></p>
          <div className="st-part">{aboutFields}</div>
          <div className="st-part">{mediaFields}</div>
          <div>
            <Row title={say('Status of the text', 'حالة النص')} value={active.placeholder ? say('Temporary', 'مؤقت') : say('Confirmed', 'مؤكد')} open={open === 'status'} onToggle={() => toggle('status')} testid="room-row-status">{statusFields}</Row>
            {categories && <Row title={say('Categories', 'الفئات')} value={categories.join(say(', ', '، ')) || say('None', 'لا يوجد')} open={open === 'categories'} onToggle={() => toggle('categories')} testid="room-row-categories">
              <p className="st-help">{say('Categories are chosen on their own page.', 'تُختار الفئات من صفحتها.')}</p>
              <div className="st-actions"><button type="button" className="st-btn" onClick={props.onCategories}>{say('Go to Categories', 'الذهاب إلى الفئات')}</button></div>
            </Row>}
            <Row title={say('Sign language video', 'فيديو لغة الإشارة')} value={signValue} open={open === 'sign'} onToggle={() => toggle('sign')} testid="room-row-sign" error={props.captionError && open !== 'sign' ? props.captionError : undefined}>{signFields}</Row>
            <Row title={say('Name and colour on the map', 'الاسم واللون على الخريطة')} value={roofText?.hidden ? say('Name hidden', 'الاسم مخفي') : roofText?.content === 'both' ? say('Name and code', 'الاسم والرمز') : roofText?.content === 'code' ? say('Code', 'الرمز') : roofText?.content === 'name' ? say('Name', 'الاسم') : say('Automatic', 'تلقائي')} open={open === 'map'} onToggle={() => toggle('map')} testid="room-row-map">{nameFields}{colourFields}</Row>
          </div>
        </>}
      </article>
    </Step>

    <Step number={3} title={bulk && (fields.pending || !props.dirty) ? say('Check and apply', 'راجع وطبّق') : say('Check and publish', 'راجع وانشر')} reached={reached || props.dirty || fields.pending}>
      {bulk ? <>
        <ul className="st-group st-names" data-testid="bulk-rooms">{chosenRooms.map(room => <li key={room.id} className="st-item"><PlaceThumb place={room} content={contentOf.get(room.contentRef)} floorRooms={rooms} /><span className="st-text"><b dir="auto">{F.roomLabel(room, language)}</b><small><bdi>{room.code}</bdi></small></span></li>)}</ul>
        {fields.pending && <>
          <p data-testid="bulk-summary"><b>{say(`In these ${rooms_},`, `في هذه ${rooms_}:`)}</b> {willChange.join(say(', ', '، '))} {say('will change. Visitors see it after you publish.', 'ستتغير. يراها الزوار بعد النشر.')}</p>
          {fields.names.some(name => name === 'poster' || name === 'captions' || name.startsWith('transcript')) && !video.pending && <p className="st-warn">{say(`Written summary, captions and picture go only to rooms with a video: ${withVideo} of ${count}.`, `النص المكتوب والترجمة والصورة للغرف التي لها فيديو فقط: ${withVideo} من ${count}.`)}</p>}
          {fields.problem && <p className="st-error" role="alert">{fields.problem}</p>}
          <button type="button" className="st-publish" data-testid="bulk-apply" disabled={!count || !!fields.problem || uploading} onClick={() => { fields.apply(); setOn(new Set()); }}>{say(`Change ${rooms_}`, `غيّر ${rooms_}`)}</button>
          <button type="button" className="st-later" data-testid="bulk-cancel" onClick={() => { fields.cancel(); setOn(new Set()); }}>{say('Cancel', 'إلغاء')}</button>
        </>}
        {!fields.pending && fields.applied > 0 && <div className="st-actions" role="status"><span>{say(`Changed ${fields.applied} ${fields.applied === 1 ? 'room' : 'rooms'}.`, `تغيّرت الغرف: ${fields.applied}.`)}</span><button type="button" className="st-btn" data-testid="bulk-undo" onClick={fields.undo}>{say('Undo', 'تراجع')}</button></div>}
        {!fields.pending && finish}
      </> : <>
        {activeRoom && active && props.shown && (open === 'map'
          ? <RoomBlockPreview room={activeRoom} content={active} floor={floor} language={language} colorGroups={colorGroups} />
          : <VisitorPreview room={activeRoom} content={active} floor={floor} language={language} />)}
        {finish}
      </>}
      {props.error && <p className="st-error" role="alert" dir="auto">{props.error}</p>}
      {/* The header of the other pages has its own status, so this one only stands while the page is open. */}
      {props.shown && <p className="st-status" role="status" aria-live="polite" data-testid="cms-status">{props.status}</p>}
      {props.shown && (props.dirty || fields.pending) && <p className="st-help" data-testid="cms-dirty" data-written={props.dirty || undefined}>{say('Not saved yet.', 'لم يُحفظ بعد.')}</p>}
    </Step>
  </div>;
}
