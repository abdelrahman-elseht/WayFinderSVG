'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import dynamic from 'next/dynamic';
import { presentationColor, validateColorGroups, type ColorGroup, type Floor, type Language, type Localized, type Room, type RoomContent, mediaList, storeMedia } from '@wayfinding/map-engine';
import { DestinationDetails } from '../DestinationDetails';
import { categoryColors } from '../palette';
import { RoofTextControls, patchRoofText } from './RoofTextControls';
import { Bi, BiNote, LocalizedFields, UploadField } from './CmsFields';
import { CmsTabs } from './CmsTabs';
import { MediaListEditor, type MediaChange } from './media-list/MediaListEditor';
import { isVenueTab, tabButtonId, tabPanelId, type CmsTabId } from './cms-tab-ids';
import { useOptionalVenueCms, VenueActions, VenueCmsProvider, VenueStatus, type VenueRooms } from './venue/venue-cms';
import { VENUE_CMS_TABS } from './venue/venue-tabs';
import { OverdueClosures } from './venue/closures/OverdueClosures';
import type { VenueAdminState } from '../../lib/venue-admin';
import KioskSettingsPanel from './KioskSettingsPanel';
import type { SettingsStoreState } from '../../lib/kiosk-settings-store';
import type { CurationFloor } from '../../lib/low-reach-curation';
import type { CurationRoomInfo } from '../../lib/low-reach-room-ids';
import { compressingLine } from '../../lib/media-compress/plan';
import type { MediaKind } from '../../lib/media-compress/constants';
import { uploadMedia } from './venue/upload-media';
import { CancelUpload, useCancel } from './venue/CancelUpload';
import './cms.css';
import './cms-media.css';
import './cms-studio.css';
import './venue/venue-cms.css';

const RoomBlockPreview = dynamic(() => import('../RoomBlockPreview'), { ssr: false });
type KioskProps = { initial: SettingsStoreState; revision: string; curationRooms: Record<CurationFloor, CurationRoomInfo[]> };
type Props = { floorId: 'GF' | '01' | '02'; rooms: Room[]; floor: Floor; contents: RoomContent[]; published: RoomContent[]; revision: string; colorGroups?: ColorGroup[]; initialTab?: CmsTabId; kiosk?: KioskProps; /** Shops, points, ads and venue settings (D064). Without it only the room content tabs show. */ venue?: { initial: VenueAdminState; rooms: VenueRooms } };
const CATEGORY_AR: Record<string, string> = { laboratory: 'مختبرات', restroom: 'دورات المياه', office: 'مكاتب', circulation: 'ممرات', service: 'خدمات', public: 'أماكن عامة', other: 'أخرى' };
const categoryLabel = (value: string) => CATEGORY_AR[value] ? `${value} / ${CATEGORY_AR[value]}` : value;
const emptyLocalized = (): Localized => ({ en: '', ar: '' });
const text = (value: string | null | undefined) => value || '';
const FLOOR_OPTIONS = [['GF', 'Ground Floor / الطابق الأرضي'], ['01', 'First Floor / الطابق الأول'], ['02', 'Second Floor / الطابق الثاني']] as const;

function validate(contents: RoomContent[]) {
  const errors: string[] = [];
  contents.forEach((item, index) => {
    if (!item.description.en.trim() || !item.description.ar.trim()) errors.push(`${item.id}: both descriptions are required`);
    if (mediaList(item.media, item.image, item.imageAlt).some(entry => entry.kind === 'image' && !(entry.alt?.en.trim() && entry.alt.ar.trim()))) errors.push(`${item.id}: image alt text is required`);
    if (item.signLanguageVideo?.url && !/^https?:\/\//i.test(item.signLanguageVideo.url) && !item.signLanguageVideo.url.startsWith('/')) errors.push(`${item.id}: video URL must be local or HTTP(S)`);
  });
  return errors;
}

export default function CmsEditor(props: Props) {
  return props.venue ? <VenueCmsProvider initial={props.venue.initial} rooms={props.venue.rooms}><ContentStudio {...props} /></VenueCmsProvider> : <ContentStudio {...props} />;
}

function ContentStudio({ floorId, rooms, floor, contents: initial, revision: initialRevision, colorGroups: initialGroups = [], initialTab = 'rooms', kiosk }: Props) {
  const [contents, setContents] = useState(initial);
  const [colorGroups, setColorGroups] = useState(initialGroups);
  const [groupName, setGroupName] = useState('');
  const [groupColor, setGroupColor] = useState('#2d7f74');
  const [previewLanguage, setPreviewLanguage] = useState<Language>('en');
  const [saving, setSaving] = useState(false);
  const [revision, setRevision] = useState(initialRevision);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('all');
  const [activeId, setActiveId] = useState(rooms[0]?.id || '');
  const [bulk, setBulk] = useState(false);
  const [error, setError] = useState('');
  const [captionError, setCaptionError] = useState('');
  const [status, setStatus] = useState('Draft loaded. Nothing has been published.');
  const [uploading, setUploading] = useState(false);
  const venue = useOptionalVenueCms();
  const venueTabs = venue ? VENUE_CMS_TABS.filter(item => item.ready) : [];
  const [tab, setTab] = useState<CmsTabId>(() => isVenueTab(initialTab) && !venueTabs.some(item => item.id === initialTab) ? 'rooms' : initialTab);
  // A venue panel mounts when it is first opened and then stays, like the panels of the studio.
  const [openedVenueTabs, setOpenedVenueTabs] = useState<Set<CmsTabId>>(() => new Set([tab]));
  const [kioskUnsaved, setKioskUnsaved] = useState(false);
  const [savedSnapshot, setSavedSnapshot] = useState(() => JSON.stringify({ contents: initial, colorGroups: initialGroups }));
  const barRef = useRef<HTMLElement>(null);
  const shellRef = useRef<HTMLElement>(null);
  const [uploadStatus, setUploadStatus] = useState<Partial<Record<MediaKind, string>>>({});
  const cancel = useCancel();
  const activeRoom = rooms.find(room => room.id === activeId);
  const active = contents.find(item => item.id === activeRoom?.contentRef);
  const roomMap = useMemo(() => new Map(rooms.map(room => [room.contentRef, room])), [rooms]);
  const visible = rooms.filter(room => {
    const haystack = `${room.code} ${room.name.en} ${room.name.ar}`.toLowerCase();
    return haystack.includes(query.toLowerCase()) && (category === 'all' || room.category === category);
  });
  const selectedContentIds = rooms.filter(room => selected.has(room.id)).map(room => room.contentRef);
  const selectedContents = contents.filter(item => selectedContentIds.includes(item.id));

  function update(ids: string[], patch: Partial<RoomContent>) {
    setContents(items => items.map(item => ids.includes(item.id) ? { ...item, ...patch } : item));
  }
  /** A change of the pictures and videos: made on the list shown, then stored on every room in `ids` (media.ts keeps the old `image` in step). */
  function updateMedia(ids: string[], change: MediaChange) {
    setContents(items => {
      const shown = items.find(item => item.id === ids[0]);
      if (!shown) return items;
      const next = change(mediaList(shown.media, shown.image, shown.imageAlt));
      const { media, image } = storeMedia(next); const alt = next.find(entry => entry.kind === 'image')?.alt;
      return items.map(item => {
        if (!ids.includes(item.id)) return item;
        const { media: _old, ...rest } = item;
        return { ...rest, image, imageAlt: alt ? { en: alt.en, ar: alt.ar } : item.imageAlt, ...(media ? { media } : {}) };
      });
    });
  }
  /** The "Image URL/reference" field is the cover picture: typing replaces it, adds it, or (emptied) removes it. */
  function setCover(ids: string[], url: string) {
    updateMedia(ids, list => {
      const at = list.findIndex(entry => entry.kind === 'image');
      if (at < 0) return url ? [{ kind: 'image', url, alt: edit!.imageAlt }, ...list] : [...list];
      return url ? list.map((entry, index) => index === at ? { ...entry, url } : entry) : list.filter((_, index) => index !== at);
    });
  }
  function updatePresentation(ids: string[], editField: (item: RoomContent) => RoomContent['presentation']) {
    setContents(items => items.map(item => ids.includes(item.id) ? { ...item, presentation: editField(item) } : item));
  }
  function updateVideo(ids: string[], editField: (item: RoomContent) => RoomContent['signLanguageVideo']) {
    setContents(items => items.map(item => ids.includes(item.id) ? { ...item, signLanguageVideo: editField(item) } : item));
  }
  function updateLocalized(ids: string[], field: 'description', language: 'en' | 'ar', value: string) {
    setContents(items => items.map(item => ids.includes(item.id) ? { ...item, [field]: { ...item[field], [language]: value } } : item));
  }
  function toggle(id: string, checked: boolean) {
    setSelected(current => { const next = new Set(current); checked ? next.add(id) : next.delete(id); return next; });
    setActiveId(id);
  }
  const snapshot = useMemo(() => JSON.stringify({ contents, colorGroups }), [contents, colorGroups]);
  const dirty = snapshot !== savedSnapshot;
  useEffect(() => {
    const bar = barRef.current; const shell = shellRef.current;
    if (!bar || !shell) return;
    const measure = () => shell.style.setProperty('--cms-bar-h', `${Math.ceil(bar.getBoundingClientRect().height)}px`);
    measure();
    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(measure); observer.observe(bar);
    return () => observer.disconnect();
  }, []);
  function selectTab(next: CmsTabId) {
    setTab(next); setOpenedVenueTabs(current => current.has(next) ? current : new Set(current).add(next));
    const params = new URLSearchParams(window.location.search); params.set('tab', next);
    window.history.replaceState(window.history.state, '', `${window.location.pathname}?${params.toString()}`);
  }
  async function persist(action: 'save' | 'publish') {
    if (saving) return;
    const errors = validate(contents);
    try { validateColorGroups(colorGroups, contents); } catch (reason) { errors.push(reason instanceof Error ? reason.message : String(reason)); }
    if (captionError) errors.push(captionError);
    if (errors.length) { setError(errors.slice(0, 3).join(' | ')); setStatus('Fix validation errors before saving.'); return; }
    setError('');
    const sentSnapshot = snapshot;
    setSaving(true);
    setStatus(action === 'publish' ? 'Publishing…' : 'Saving draft…');
    try {
      const response = await fetch('/api/admin/content', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-CMS-Editor': '1' },
        body: JSON.stringify({ floorId, action, contents, colorGroups, revision }),
      });
      const result = await response.json();
      if (!response.ok || result.error) throw new Error(result.error || `Request failed (${response.status})`);
      setRevision(result.revision);
      setSavedSnapshot(sentSnapshot);
      setStatus(action === 'publish' ? 'Published content is live for the public app.' : 'Draft saved safely; public content is unchanged.');
    } catch (reason) {
      setStatus('Save failed. No partial content was applied.');
      setError(reason instanceof Error ? reason.message : String(reason));
    } finally { setSaving(false); }
  }

  function createGroup() {
    const group = { id: `color-${crypto.randomUUID()}`, name: groupName.trim(), color: groupColor };
    try { validateColorGroups([...colorGroups, group], contents); }
    catch (reason) { setError(reason instanceof Error ? reason.message : String(reason)); return; }
    setColorGroups(groups => [...groups, group]); setGroupName(''); setError('');
  }

  function deleteGroup(id: string) {
    if (contents.some(item => item.presentation?.colorGroupId === id)) {
      setError('Unassign all rooms from this color category before deleting it. Choose "No color category" for those rooms.'); return;
    }
    setColorGroups(groups => groups.filter(group => group.id !== id)); setError('');
  }

  async function upload(file: File, kind: 'video' | 'poster') {
    const status = (text: string) => setUploadStatus(current => ({ ...current, [kind]: text }));
    setUploading(true); status(compressingLine(0)); setError('');
    try {
      // The encoders (AVIF WASM worker, WebCodecs video) load here, on the first upload, not with the CMS page.
      let last = '';
      const result = await uploadMedia(file, kind, text => { last = text; status(text); }, kind === 'video' ? { box: 'sign', signal: cancel.start() } : {});
      if (kind === 'video') updateVideo(ids, item => ({ ...item.signLanguageVideo, url: result.url, sources: result.sources }));
      if (kind === 'poster') updateVideo(ids, item => item.signLanguageVideo ? { ...item.signLanguageVideo, poster: result.url } : item.signLanguageVideo);
      status(`${last} ${result.url}`);
    } catch (reason) {
      if (reason instanceof DOMException && reason.name === 'AbortError') status('Cancelled / أُلغي');
      else { status('Upload failed / فشل الرفع'); setError(reason instanceof Error ? reason.message : String(reason)); }
    }
    finally { cancel.end(); setUploading(false); }
  }

  const ids = bulk ? selectedContentIds : active ? [active.id] : [];
  const edit = bulk ? selectedContents[0] || active : active;
  const mixedCategories = bulk && new Set(selectedContents.map(item => item.presentation?.colorGroupId || '')).size > 1;
  const editRoom = roomMap.get(edit?.id ?? '');
  const roofColor = (edit && presentationColor(edit, colorGroups)) || (editRoom ? categoryColors[editRoom.category] : '#d8e6dc');
  if (!edit) return <main className="cms-shell">No room content found.</main>;


  const tabs = [
    { id: 'rooms' as const, label: <Bi en="Rooms" ar="الغرف" /> },
    { id: 'colours' as const, label: <Bi en="Floor colours" ar="ألوان الطابق" /> },
    { id: 'kiosk' as const, label: <Bi en="Kiosk settings" ar="إعدادات الكشك" />, badge: kioskUnsaved ? <span className="cms-dot" role="img" aria-label="Unsaved kiosk changes / تغييرات غير محفوظة في الكشك" data-testid="cms-kiosk-dot" /> : null },
    ...venueTabs.map(item => ({ id: item.id, label: <Bi en={item.label.en} ar={item.label.ar} />, badge: venue?.problems.some(problem => item.sections.includes(problem.section)) ? <span className="cms-dot" role="img" aria-label="Needs fixing / يحتاج إلى تصحيح" data-testid={`cms-problem-${item.id}`} /> : null })),
  ];
  const venueOpen = isVenueTab(tab);

  return <main className="cms-shell" dir="ltr" ref={shellRef}>
    <header className="cms-bar" ref={barRef}>
      <div className="cms-bar-row">
        <div className="cms-bar-title"><span className="cms-kicker">B03 / {floorId}</span><h1><Bi en="Content studio" ar="استوديو المحتوى" /></h1></div>
        <label className="cms-bar-floor"><Bi en="Floor" ar="الطابق" /><select aria-label="CMS floor" value={floorId} disabled={saving} onChange={event => { window.location.assign(`/cms?floorId=${event.target.value}&tab=${tab}`); }}>{FLOOR_OPTIONS.map(([value, name]) => <option key={value} value={value}>{name}</option>)}</select></label>
        <nav className="cms-bar-actions" aria-label="Content actions / إجراءات المحتوى"><a href="/admin"><Bi en="Navigation editor" ar="محرر التنقل" /></a>{venueOpen ? <VenueActions /> : <><button type="button" disabled={saving} onClick={() => persist('save')}><Bi en="Save draft" ar="حفظ المسودة" /></button><button type="button" disabled={saving} className="cms-publish" onClick={() => persist('publish')}><Bi en="Publish" ar="نشر" /></button></>}</nav>
      </div>
      {(venueOpen ? venue?.error : error) && <div className="cms-error" role="alert">{venueOpen ? venue?.error : error}</div>}
      <div className="cms-bar-tabrow"><CmsTabs tabs={tabs} active={tab} onSelect={selectTab} />
        <div className="cms-bar-state">
          {venueOpen ? <VenueStatus /> : <div className="cms-status" role="status" aria-live="polite">{status}</div>}
          {dirty && !venueOpen && <span className="cms-unsaved" data-testid="cms-dirty"><i className="cms-dot" aria-hidden="true" /><Bi en="Unsaved changes" ar="تغييرات غير محفوظة" /></span>}
        </div>
      </div>
    </header>
    {venue && <OverdueClosures onOpen={() => selectTab('closures')} />}

    <div role="tabpanel" id={tabPanelId('rooms')} aria-labelledby={tabButtonId('rooms')} hidden={tab !== 'rooms'} className="cms-tabpanel">
      <section className="cms-grid">
        <aside className="cms-list" aria-label="Room content list">
          <label className="cms-search"><Bi en="Search rooms" ar="بحث عن الغرف" /><input value={query} onChange={event => setQuery(event.target.value)} placeholder="Code or name / الرمز أو الاسم" /></label>
          <label className="cms-search"><Bi en="Filter by category" ar="تصفية حسب الفئة" /><select value={category} onChange={event => setCategory(event.target.value)}><option value="all">All categories / كل الفئات</option>{[...new Set(rooms.map(room => room.category))].map(value => <option key={value} value={value}>{categoryLabel(value)}</option>)}</select></label>
          <div className="cms-selection"><span><Bi en={`${selected.size} selected`} ar={`${selected.size} محدد`} /></span><button type="button" onClick={() => setSelected(new Set())}><Bi en="Clear" ar="مسح" /></button><button type="button" onClick={() => setSelected(new Set(visible.map(room => room.id)))}><Bi en="Select visible" ar="تحديد المعروض" /></button></div>
          <div className="cms-room-items">{visible.map(room => <label className={`cms-room ${activeId === room.id ? 'active' : ''}`} key={room.id}><input type="checkbox" checked={selected.has(room.id)} onChange={event => toggle(room.id, event.target.checked)} /><span><strong>{room.code}</strong><span>{room.name.en}</span><small dir="rtl">{room.name.ar}</small></span><button type="button" aria-label={`Edit ${room.code}`} onClick={() => { setActiveId(room.id); setBulk(false); }}><Bi en="Edit" ar="تعديل" /></button></label>)}</div>
        </aside>
        <article className="cms-editor">
          <div className="cms-editor-heading"><div><span className="cms-kicker">{ids.length > 1 ? `${ids.length} rooms` : edit.id}</span><h2>{ids.length > 1 ? <Bi en="Bulk content edit" ar="تعديل جماعي للمحتوى" /> : `${roomMap.get(edit.id)?.name.en || edit.id}`}</h2></div><button type="button" onClick={() => setBulk(!bulk)} aria-pressed={bulk}>{bulk ? <Bi en="Single room" ar="غرفة واحدة" /> : <Bi en="Bulk edit selected" ar="تعديل جماعي للمحدد" />}</button></div>
          <BiNote en="Descriptions, media references and accessibility copy. Geometry stays read-only." ar="الأوصاف ومراجع الوسائط ونصوص إمكانية الوصول. تبقى الهندسة للقراءة فقط." />
          {ids.length > 1 && <BiNote className="cms-callout" en="Only fields you change below are applied to all selected rooms. Existing media and translations remain intact." ar="تُطبَّق على جميع الغرف المحددة الحقول التي تغيّرها أدناه فقط. تبقى الوسائط والترجمات الحالية كما هي." />}
          {bulk && ids.length === 0 && <BiNote className="cms-callout" en="Select rooms before applying bulk changes." ar="حدّد الغرف قبل تطبيق التعديلات الجماعية." />}

          <fieldset className="cms-section" id="cms-section-text"><legend><Bi en="Text" ar="النص" /></legend>
            <LocalizedFields label={<Bi en="Description" ar="الوصف" />} value={edit.description} onChange={(language, value) => updateLocalized(ids, 'description', language, value)} />
            <label className="cms-check"><input type="checkbox" checked={edit.placeholder} onChange={event => update(ids, { placeholder: event.target.checked })} /> <Bi en="Mark as placeholder copy" ar="تحديد النص كنص مؤقت" /></label>
            <LocalizedFields label={<Bi en="Visible map sticker label" ar="ملصق الخريطة الظاهر" />} value={edit.presentation?.stickerLabel || emptyLocalized()} onChange={(language, value) => updatePresentation(ids, item => ({ ...item.presentation, stickerLabel: { ...(item.presentation?.stickerLabel || emptyLocalized()), [language]: value } }))} />
            <button type="button" className="cms-inline-button" onClick={() => updatePresentation(ids, item => ({ ...item.presentation, stickerLabel: undefined }))}>Use source name / استخدام الاسم الأصلي</button>
            <RoofTextControls value={edit.presentation?.roofText} count={ids.length} roofColor={roofColor} onChange={patch => updatePresentation(ids, item => ({ ...item.presentation, roofText: patch ? patchRoofText(item.presentation?.roofText, patch) : undefined }))} />
          </fieldset>

          <fieldset className="cms-section" id="cms-section-colour"><legend><Bi en="Colour" ar="اللون" /></legend>
            <label><Bi en="Assign color category" ar="تعيين فئة اللون" /><select value={mixedCategories ? '__mixed__' : edit.presentation?.colorGroupId || ''} disabled={ids.length === 0} onChange={event => updatePresentation(ids, item => ({ ...item.presentation, colorGroupId: event.target.value || undefined }))}>{mixedCategories && <option value="__mixed__" disabled>Mixed color categories / فئات ألوان مختلطة</option>}<option value="">No color category / بدون فئة لون</option>{colorGroups.map(group => <option key={group.id} value={group.id}>{group.name}</option>)}</select></label>
            {mixedCategories && <BiNote en="Mixed categories selected. Choosing a category applies it to every selected room." ar="تم تحديد غرف بفئات ألوان مختلفة. اختيار فئة يطبّقها على كل الغرف المحددة." />}
            <button type="button" className="cms-inline-button" onClick={() => selectTab('colours')}>Manage colour categories → / إدارة فئات الألوان ←</button>
            <label>Map block color / لون مساحة الغرفة<input type="color" value={edit.presentation?.blockColor || '#d8e6dc'} onChange={event => updatePresentation(ids, item => ({ ...item.presentation, blockColor: event.target.value }))} /></label>
            {edit.presentation?.colorGroupId && <BiNote className="cms-note" en={'The assigned color category takes precedence over this room color. Choose "No color category" to use the room color.'} ar="تتقدّم فئة اللون المعيّنة على لون هذه الغرفة. اختر «بدون فئة لون» لاستخدام لون الغرفة." />}
          </fieldset>

          <fieldset className="cms-section" id="cms-section-media"><legend><Bi en="Media" ar="الوسائط" /></legend>
            <fieldset className="cms-subsection" data-testid="cms-media-image"><legend><Bi en="Pictures and videos" ar="الصور والفيديوهات" /></legend>
              {ids.length > 1 && <BiNote className="cms-callout" en="A change here gives every selected room this same list, in place of its own." ar="أي تغيير هنا يمنح كل غرفة محددة هذه القائمة نفسها بدلًا من قائمتها." />}
              <MediaListEditor key={ids.join()} items={mediaList(edit.media, edit.image, edit.imageAlt)} onChange={change => updateMedia(ids, change)} altText disabled={uploading || ids.length === 0} onBusy={setUploading} />
              <label><Bi en="Image URL/reference" ar="رابط الصورة أو مرجعها" /><input value={text(edit.image)} onChange={event => setCover(ids, event.target.value)} placeholder="/media/rooms/g-01.webp or https://…" /></label>
            </fieldset>
            <fieldset className="cms-subsection" data-testid="cms-media-video"><legend><Bi en="Sign-language video" ar="فيديو لغة الإشارة" /></legend>
              <UploadField label="Upload sign-language video / رفع فيديو لغة الإشارة" accept="video/mp4,video/webm" status={uploadStatus.video} disabled={uploading} onFile={file => upload(file, 'video')} />
              <CancelUpload cancel={cancel} />
              <label><Bi en="Video URL" ar="رابط الفيديو" /><input value={text(edit.signLanguageVideo?.url)} onChange={event => updateVideo(ids, item => event.target.value ? { ...item.signLanguageVideo, url: event.target.value, sources: undefined } : undefined)} placeholder="/api/media/video.mp4 or https://example.com/video.webm" /></label>
              <UploadField label="Upload video poster / رفع صورة الغلاف" accept="image/jpeg,image/png,image/webp,image/avif" status={uploadStatus.poster} disabled={uploading} onFile={file => upload(file, 'poster')} />
              <label><Bi en="Poster URL/reference" ar="رابط صورة الغلاف أو مرجعها" /><input value={text(edit.signLanguageVideo?.poster)} onChange={event => updateVideo(ids, item => item.signLanguageVideo ? { ...item.signLanguageVideo, poster: event.target.value || undefined } : undefined)} /></label>
              <label><Bi en="Caption tracks JSON" ar="مسارات الترجمة النصية (JSON)" /><textarea className="cms-code" value={JSON.stringify(edit.signLanguageVideo?.captions || [], null, 2)} onChange={event => { try { const captions = JSON.parse(event.target.value); if (!Array.isArray(captions)) throw new Error('Caption tracks must be an array'); setCaptionError(''); updateVideo(ids, item => item.signLanguageVideo ? { ...item.signLanguageVideo, captions } : undefined); } catch (reason) { setCaptionError(reason instanceof Error ? reason.message : 'Invalid caption JSON'); } }} aria-describedby={captionError ? 'cms-caption-error' : undefined} />{captionError && <span id="cms-caption-error" className="cms-field-error" role="alert">{captionError}</span>}</label>
              <LocalizedFields label={<Bi en="Transcript" ar="النص المكتوب للفيديو" />} value={edit.signLanguageVideo?.transcript || emptyLocalized()} onChange={(language, value) => edit.signLanguageVideo && updateVideo(ids, item => item.signLanguageVideo ? { ...item.signLanguageVideo, transcript: { ...(item.signLanguageVideo.transcript || emptyLocalized()), [language]: value } } : undefined)} />
            </fieldset>
            <div className="cms-note">
              <p>Upload JPEG, PNG, WebP or AVIF images or posters and MP4 or WebM videos, up to 20 MB per picture and 60 MB per video file after compression. Images are resized to at most 1600 px (posters 1280 px) and saved as AVIF (WebP if AVIF is unavailable); videos keep up to 1920×1080 and 60 fps (sign language 720p) and are compressed in this browser as far as they stay looking like the original, or uploaded unchanged if it cannot. A room has up to 8 pictures and videos, the first one the cover. Uploads add to that list or fill the matching reference field; or paste an existing local file reference or HTTP(S) URL. Published changes are read by the public app on the next request.</p>
              <p lang="ar" dir="rtl">يمكنك رفع صور أو أغلفة بصيغة JPEG أو PNG أو WebP أو AVIF، وفيديوهات بصيغة MP4 أو WebM، بحجم أقصى 20 ميغابايت للصورة و60 ميغابايت لملف الفيديو بعد الضغط. تُصغَّر الصور إلى 1600 بكسل كحد أقصى (1280 للأغلفة) وتُحفظ بصيغة AVIF (أو WebP إن لم يتوفر AVIF)، وتحتفظ الفيديوهات بحتى 1920×1080 و60 إطارًا في الثانية (لغة الإشارة 720p) وتُضغط داخل هذا المتصفح بقدر ما تبقى مطابقة في الشكل للأصل، أو تُرفع دون تغيير إن تعذر ذلك. لكل غرفة حتى 8 صور وفيديوهات، أولها الغلاف. يضيف الرفع إلى تلك القائمة أو يملأ حقل المرجع المطابق؛ أو الصق مرجع ملف محلي موجود أو رابط HTTP(S). تقرأ التطبيقات العامة التغييرات المنشورة عند الطلب التالي.</p>
            </div>
          </fieldset>
        </article>
        <aside className="cms-preview-column" aria-label="Live preview">
          <div className="cms-preview-heading"><div><span className="cms-kicker">Unsaved live preview / معاينة حية غير محفوظة</span><h2>{activeRoom?.code}</h2></div><label><Bi en="Preview language" ar="لغة المعاينة" /><select value={previewLanguage} onChange={event => setPreviewLanguage(event.target.value as Language)}><option value="en">English</option><option value="ar">العربية</option></select></label></div>
          {activeRoom && active && <><RoomBlockPreview room={activeRoom} content={active} floor={floor} language={previewLanguage} colorGroups={colorGroups} /><DestinationDetails room={activeRoom} content={active} floor={floor} language={previewLanguage} preview /></>}
        </aside>
      </section>
    </div>

    <div role="tabpanel" id={tabPanelId('colours')} aria-labelledby={tabButtonId('colours')} hidden={tab !== 'colours'} className="cms-tabpanel cms-tabpanel-narrow">
      <section className="cms-colours" aria-label="Floor colour categories / فئات ألوان الطابق">
        <h2><Bi en="Color categories" ar="فئات الألوان" /></h2>
        <BiNote en="Named presentation colors. Changing a category recolors every assigned room; source room categories stay unchanged." ar="ألوان عرض مسمّاة. تغيير فئة يعيد تلوين كل الغرف المعيّنة لها، وتبقى فئات الغرف الأصلية دون تغيير." />
        <BiNote className="cms-note" en="Categories belong to this floor's content draft and are saved with Save draft / Publish in the bar above." ar="تنتمي الفئات إلى مسودة محتوى هذا الطابق وتُحفظ بزرّي «حفظ المسودة» و«نشر» في الشريط أعلاه." />
        <div className="cms-color-group-list">{colorGroups.map(group => <div className="cms-color-group" key={group.id}>
          <label><Bi en="Category name" ar="اسم الفئة" /><input aria-label={`Category name: ${group.name || 'Unnamed'}`} maxLength={80} value={group.name} onChange={event => setColorGroups(groups => groups.map(item => item.id === group.id ? { ...item, name: event.target.value } : item))} /></label>
          <label><Bi en="Color" ar="اللون" /><input type="color" aria-label={`Category color: ${group.name || 'Unnamed'}`} value={/^#[0-9a-f]{6}$/i.test(group.color) ? group.color : '#000000'} onChange={event => setColorGroups(groups => groups.map(item => item.id === group.id ? { ...item, color: event.target.value } : item))} /></label>
          <label className="cms-group-hex"><Bi en="Hex color" ar="رمز اللون السداسي" /><input aria-label={`Category hex: ${group.name || 'Unnamed'}`} maxLength={7} value={group.color} onChange={event => setColorGroups(groups => groups.map(item => item.id === group.id ? { ...item, color: event.target.value } : item))} /></label>
          <span><Bi en={`${contents.filter(item => item.presentation?.colorGroupId === group.id).length} assigned`} ar={`${contents.filter(item => item.presentation?.colorGroupId === group.id).length} معيّنة`} /></span>
          <button type="button" aria-label={`Delete category: ${group.name}`} onClick={() => deleteGroup(group.id)}><Bi en="Delete" ar="حذف" /></button>
        </div>)}
        {colorGroups.length === 0 && <p className="cms-note-inline">No color categories yet. / لا توجد فئات ألوان بعد.</p>}</div>
        <div className="cms-new-group"><label><Bi en="New category name" ar="اسم الفئة الجديدة" /><input maxLength={80} value={groupName} onChange={event => setGroupName(event.target.value)} /></label><label><Bi en="New category color" ar="لون الفئة الجديدة" /><input type="color" value={groupColor} onChange={event => setGroupColor(event.target.value)} /></label><button type="button" onClick={createGroup}><Bi en="Create category" ar="إنشاء فئة" /></button></div>
      </section>
    </div>

    <div role="tabpanel" id={tabPanelId('kiosk')} aria-labelledby={tabButtonId('kiosk')} hidden={tab !== 'kiosk'} className="cms-tabpanel cms-tabpanel-narrow">
      {kiosk ? <KioskSettingsPanel initial={kiosk.initial} revision={kiosk.revision} curationRooms={kiosk.curationRooms} onUnsavedChange={setKioskUnsaved} /> : null}
    </div>

    {venueTabs.map(({ id, Panel }) => <div key={id} role="tabpanel" id={tabPanelId(id)} aria-labelledby={tabButtonId(id)} hidden={tab !== id} className="cms-tabpanel cms-tabpanel-venue">
      {openedVenueTabs.has(id) && <Panel />}
    </div>)}
  </main>;
}
