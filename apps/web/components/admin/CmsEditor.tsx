'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import dynamic from 'next/dynamic';
import { presentationColor, validateColorGroups, type ColorGroup, type Floor, type Language, type Localized, type Room, type RoomContent, mediaList, storeMedia } from '@wayfinding/map-engine';
import { DestinationDetails } from '../DestinationDetails';
import { categoryColors } from '../palette';
import { RoofTextControls, patchRoofText } from './RoofTextControls';
import { Bi, BiNote, LocalizedFields, UploadField } from './CmsFields';
import { CmsTabs } from './CmsTabs';
import { DIFFERENT, shared, useBulkFields, type Field } from './bulk-fields';
import { LeaveDialog, leaveTo, useLeaveGuard, useLeaveReset } from './leave-guard';
import { MediaListEditor, type MediaChange } from './media-list/MediaListEditor';
import { isVenueTab, tabButtonId, tabPanelId, type CmsTabId } from './cms-tab-ids';
import { useOptionalVenueCms, VenueActions, VenueCmsProvider, VenueStatus, type PlaceDrawing, type VenueRooms } from './venue/venue-cms';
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
const PENDING_NOT_APPLIED = 'A change for several rooms is typed but not applied. Press Apply or Cancel first. / هناك تغيير لعدة غرف مكتوب ولم يُطبَّق. اضغط «تطبيق» أو «إلغاء» أولًا.';

type Props = { floorId: 'GF' | '01' | '02'; rooms: Room[]; floor: Floor; contents: RoomContent[]; published: RoomContent[]; revision: string; colorGroups?: ColorGroup[]; initialTab?: CmsTabId; kiosk?: KioskProps; /** Shops, points, ads and venue settings (D064). Without it only the room content tabs show. */ venue?: { initial: VenueAdminState; rooms: VenueRooms; drawing?: PlaceDrawing } };
const CATEGORY_AR: Record<string, string> = { laboratory: 'مختبرات', restroom: 'دورات المياه', office: 'مكاتب', circulation: 'ممرات', service: 'خدمات', public: 'أماكن عامة', other: 'أخرى' };
const categoryLabel = (value: string) => CATEGORY_AR[value] ? `${value} / ${CATEGORY_AR[value]}` : value;
const emptyLocalized = (): Localized => ({ en: '', ar: '' });
const text = (value: string | null | undefined) => value || '';
const FLOOR_OPTIONS = [['GF', 'Ground Floor / الطابق الأرضي'], ['01', 'First Floor / الطابق الأول'], ['02', 'Second Floor / الطابق الثاني']] as const;

type Presentation = NonNullable<RoomContent['presentation']>;
type Video = RoomContent['signLanguageVideo'];
const mediaOf = (item: RoomContent) => mediaList(item.media, item.image, item.imageAlt);
/** A list of pictures and videos stored on a room (media.ts keeps the old `image` in step). */
function withMedia(item: RoomContent, list: ReturnType<typeof mediaOf>): RoomContent {
  const { media, image } = storeMedia(list); const alt = list.find(entry => entry.kind === 'image')?.alt;
  const { media: _old, ...rest } = item;
  return { ...rest, image, imageAlt: alt ? { en: alt.en, ar: alt.ar } : item.imageAlt, ...(media ? { media } : {}) };
}
const coverUrl = (item: RoomContent) => text(item.image);
/** The "Image URL/reference" field is the cover picture: typing replaces it, adds it, or (emptied) removes it. */
function withCover(item: RoomContent, url: string): RoomContent {
  const list = mediaOf(item); const at = list.findIndex(entry => entry.kind === 'image');
  if (at < 0) return url ? withMedia(item, [{ kind: 'image', url, alt: item.imageAlt }, ...list]) : item;
  return withMedia(item, url ? list.map((entry, index) => index === at ? { ...entry, url } : entry) : list.filter((_, index) => index !== at));
}
const pictures = (item: RoomContent, before: RoomContent): RoomContent => { const { media: _old, ...rest } = item; return { ...rest, image: before.image, imageAlt: before.imageAlt, ...(before.media ? { media: before.media } : {}) }; };
/** One setting of the room's presentation; an emptied one leaves no trace, so Undo leaves the room as it was. */
function withPresentation<K extends keyof Presentation>(item: RoomContent, key: K, value: Presentation[K]): RoomContent {
  const next: Presentation = { ...item.presentation, [key]: value };
  if (value === undefined) delete next[key];
  const { presentation: _old, ...rest } = item;
  return Object.keys(next).length ? { ...rest, presentation: next } : rest;
}
const videoRestore = (item: RoomContent, before: RoomContent): RoomContent => ({ ...item, signLanguageVideo: before.signLanguageVideo });
const hasVideo = (item: RoomContent) => !!item.signLanguageVideo;
const inVideo = (item: RoomContent, patch: Partial<NonNullable<Video>>): RoomContent => item.signLanguageVideo ? { ...item, signLanguageVideo: { ...item.signLanguageVideo, ...patch } } : item;

const description = (language: 'en' | 'ar'): Field<string> => ({ name: `description-${language}`, get: item => item.description[language], apply: (item, value) => ({ ...item, description: { ...item.description, [language]: value } }) });
const PLACEHOLDER: Field<boolean> = { name: 'placeholder', get: item => item.placeholder, apply: (item, value) => ({ ...item, placeholder: value }) };
const sticker = (language: 'en' | 'ar'): Field<string> => ({
  name: `sticker-${language}`, get: item => item.presentation?.stickerLabel?.[language] ?? '',
  apply: (item, value) => { const label = { ...emptyLocalized(), ...item.presentation?.stickerLabel, [language]: value }; return withPresentation(item, 'stickerLabel', label.en || label.ar ? label : undefined); },
});
const SOURCE_NAME: Field<Localized | undefined, true> = {
  name: 'sticker-source', get: item => item.presentation?.stickerLabel, apply: item => withPresentation(item, 'stickerLabel', undefined),
  restore: (item, before) => withPresentation(item, 'stickerLabel', before.presentation?.stickerLabel),
};
type RoofPatch = { reset?: boolean; patch: Partial<NonNullable<Presentation['roofText']>> };
const ROOF: Field<Presentation['roofText'], RoofPatch> = {
  name: 'roof', get: item => item.presentation?.roofText,
  apply: (item, { reset, patch }) => withPresentation(item, 'roofText', patchRoofText(reset ? undefined : item.presentation?.roofText, patch)),
  restore: (item, before) => withPresentation(item, 'roofText', before.presentation?.roofText),
};
const GROUP: Field<string> = { name: 'group', get: item => item.presentation?.colorGroupId || '', apply: (item, value) => withPresentation(item, 'colorGroupId', value || undefined) };
const BLOCK_COLOR: Field<string> = {
  name: 'block-color', get: item => item.presentation?.blockColor || '#d8e6dc', apply: (item, value) => withPresentation(item, 'blockColor', value),
  restore: (item, before) => withPresentation(item, 'blockColor', before.presentation?.blockColor),
};
const MEDIA: Field<ReturnType<typeof mediaOf>> = { name: 'media', get: mediaOf, apply: withMedia, restore: pictures };
const COVER: Field<string> = { name: 'cover', get: coverUrl, apply: withCover, restore: pictures };
type VideoFile = Pick<NonNullable<Video>, 'url' | 'sources'>;
const VIDEO: Field<VideoFile> = {
  name: 'video', get: item => ({ url: text(item.signLanguageVideo?.url), sources: item.signLanguageVideo?.sources }),
  apply: (item, value) => ({ ...item, signLanguageVideo: value.url ? { ...item.signLanguageVideo, url: value.url, sources: value.sources } : undefined }),
  restore: videoRestore,
};
const POSTER: Field<string> = { name: 'poster', get: item => text(item.signLanguageVideo?.poster), apply: (item, value) => inVideo(item, { poster: value || undefined }), fits: hasVideo };
function captionTracks(json: string) { const tracks = JSON.parse(json); if (!Array.isArray(tracks)) throw new Error('Caption tracks must be an array'); return tracks as NonNullable<Video>['captions']; }
const CAPTIONS: Field<string> = {
  name: 'captions', get: item => JSON.stringify(item.signLanguageVideo?.captions || [], null, 2), apply: (item, value) => inVideo(item, { captions: captionTracks(value) }), fits: hasVideo, restore: videoRestore,
  invalid: value => { try { captionTracks(value); return ''; } catch (reason) { return reason instanceof Error ? reason.message : 'Invalid caption JSON'; } },
};
const transcript = (language: 'en' | 'ar'): Field<string> => ({
  name: `transcript-${language}`, get: item => item.signLanguageVideo?.transcript?.[language] ?? '',
  apply: (item, value) => inVideo(item, { transcript: { ...emptyLocalized(), ...item.signLanguageVideo?.transcript, [language]: value } }), fits: hasVideo, restore: videoRestore,
});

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
  return props.venue ? <VenueCmsProvider initial={props.venue.initial} rooms={props.venue.rooms} drawing={props.venue.drawing}><ContentStudio {...props} /></VenueCmsProvider> : <ContentStudio {...props} />;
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

  function toggle(id: string, checked: boolean) {
    setSelected(current => { const next = new Set(current); checked ? next.add(id) : next.delete(id); return next; });
    setActiveId(id);
  }
  const ids = bulk ? selectedContentIds : active ? [active.id] : [];
  const { bind, pending, cancel: cancelPending } = useBulkFields({ bulk, ids, contents, setContents });
  // A save was asked for while something was typed for several rooms and not applied.
  const [heldBack, setHeldBack] = useState(false);
  if (heldBack && !pending) setHeldBack(false);
  /** True: nothing may be saved yet. The fields that wait for Apply or Cancel are brought into view. */
  function holdForPending() {
    if (!pending) return false;
    setHeldBack(true); setBulk(true); selectTab('rooms');
    return true;
  }
  const snapshot = useMemo(() => JSON.stringify({ contents, colorGroups }), [contents, colorGroups]);
  const dirty = snapshot !== savedSnapshot;
  // Where the studio was asked to go while something was unsaved (floor change, Navigation editor), and how the Save draft answer went.
  const [leavingFor, setLeavingFor] = useState<string | null>(null);
  const [leaveBusy, setLeaveBusy] = useState(false);
  const [leaveError, setLeaveError] = useState<string | null>(null);
  const kioskSave = useRef<(() => Promise<string | null>) | null>(null);
  const unsaved = dirty || pending || kioskUnsaved || !!venue?.unsaved;
  useLeaveReset();
  useLeaveGuard(dirty || pending || kioskUnsaved); // the venue draft guards itself (venue-cms.tsx)
  function leave(url: string) {
    if (!unsaved) { leaveTo(url); return; }
    setLeaveError(null); setLeavingFor(url);
  }
  async function saveAndLeave() {
    const url = leavingFor!;
    if (holdForPending()) { setLeaveError(PENDING_NOT_APPLIED); return; }
    setLeaveBusy(true); setLeaveError(null);
    let failed: string | null = null;
    if (dirty && !await persist('save')) failed = '';
    if (failed === null && venue?.unsaved && !await venue.save()) failed = '';
    if (failed === null && kioskUnsaved) failed = await kioskSave.current?.() ?? null;
    setLeaveBusy(false);
    if (failed === null) { setLeavingFor(null); leaveTo(url); } else setLeaveError(failed);
  }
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
  async function persist(action: 'save' | 'publish'): Promise<boolean> {
    if (saving || holdForPending()) return false;
    const errors = validate(contents);
    try { validateColorGroups(colorGroups, contents); } catch (reason) { errors.push(reason instanceof Error ? reason.message : String(reason)); }
    if (captionError) errors.push(captionError);
    if (errors.length) { setError(errors.slice(0, 3).join(' | ')); setStatus('Fix validation errors before saving.'); return false; }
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
      return true;
    } catch (reason) {
      setStatus('Save failed. No partial content was applied.');
      setError(reason instanceof Error ? reason.message : String(reason));
      return false;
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

  async function upload(file: File, kind: 'video' | 'poster', done: (result: VideoFile) => void) {
    const status = (text: string) => setUploadStatus(current => ({ ...current, [kind]: text }));
    setUploading(true); status(compressingLine(0)); setError('');
    try {
      // The encoders (AVIF WASM worker, WebCodecs video) load here, on the first upload, not with the CMS page.
      let last = '';
      const result = await uploadMedia(file, kind, text => { last = text; status(text); }, kind === 'video' ? { box: 'sign', signal: cancel.start() } : {});
      done({ url: result.url, sources: result.sources });
      status(`${last} ${result.url}`);
    } catch (reason) {
      if (reason instanceof DOMException && reason.name === 'AbortError') status('Cancelled / أُلغي');
      else { status('Upload failed / فشل الرفع'); setError(reason instanceof Error ? reason.message : String(reason)); }
    }
    finally { cancel.end(); setUploading(false); }
  }

  const edit = bulk ? selectedContents[0] || active : active;
  const editRoom = roomMap.get(edit?.id ?? '');
  const roofColor = (edit && presentationColor(edit, colorGroups)) || (editRoom ? categoryColors[editRoom.category] : '#d8e6dc');
  if (!edit) return <main className="cms-shell">No room content found.</main>;
  const none = bulk && ids.length === 0;
  const en = bind(description('en'), edit), ar = bind(description('ar'), edit);
  const placeholder = bind(PLACEHOLDER, edit);
  const stickerEn = bind(sticker('en'), edit), stickerAr = bind(sticker('ar'), edit), sourceName = bind(SOURCE_NAME, edit);
  const roof = bind(ROOF, edit);
  const group = bind(GROUP, edit), blockColor = bind(BLOCK_COLOR, edit);
  const media = bind(MEDIA, edit), cover = bind(COVER, edit);
  const video = bind(VIDEO, edit), poster = bind(POSTER, edit), captions = bind(CAPTIONS, edit);
  const signEn = bind(transcript('en'), edit), signAr = bind(transcript('ar'), edit);
  const different = (field: { mixed: boolean }) => field.mixed ? DIFFERENT : undefined;
  // Roof name: the settings the rooms share, under what is typed; the rest is marked as differing.
  const roofKeys = ['hidden', 'content', 'size', 'color'] as const;
  const roofShared = roofKeys.map(key => [key, shared((bulk ? selectedContents : [edit]).map(item => item.presentation?.roofText?.[key]))] as const);
  const roofValue = bulk
    ? { ...(roof.pending?.reset ? {} : Object.fromEntries(roofShared.flatMap(([key, both]) => both.value === undefined ? [] : [[key, both.value]]))), ...roof.pending?.patch }
    : edit.presentation?.roofText;
  const roofMixed = bulk && !roof.pending?.reset ? Object.fromEntries(roofShared.map(([key, both]) => [key, both.mixed && !(key in (roof.pending?.patch ?? {}))])) : {};
  const changeRoof = (patch: Parameters<React.ComponentProps<typeof RoofTextControls>['onChange']>[0]) => roof.change(previous => !patch ? { reset: true, patch: {} } : bulk ? { reset: previous?.reset, patch: { ...previous?.patch, ...patch } } : { patch });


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
        <label className="cms-bar-floor"><Bi en="Floor" ar="الطابق" /><select aria-label="CMS floor" value={floorId} disabled={saving} onChange={event => leave(`/cms?floorId=${event.target.value}&tab=${tab}`)}>{FLOOR_OPTIONS.map(([value, name]) => <option key={value} value={value}>{name}</option>)}</select></label>
        <nav className="cms-bar-actions" aria-label="Content actions / إجراءات المحتوى"><a href="/admin" onClick={event => { if (!unsaved || event.metaKey || event.ctrlKey || event.shiftKey) return; event.preventDefault(); leave('/admin'); }}><Bi en="Navigation editor" ar="محرر التنقل" /></a>{venueOpen ? !venueTabs.find(item => item.id === tab)?.ownActions && <VenueActions hold={holdForPending} /> : <><button type="button" disabled={saving} onClick={() => persist('save')}><Bi en="Save draft" ar="حفظ المسودة" /></button><button type="button" disabled={saving} className="cms-publish" onClick={() => persist('publish')}><Bi en="Publish" ar="نشر" /></button></>}</nav>
      </div>
      {(heldBack ? PENDING_NOT_APPLIED : venueOpen ? venue?.error : error) && <div className="cms-error" role="alert">{heldBack ? PENDING_NOT_APPLIED : venueOpen ? venue?.error : error}</div>}
      <div className="cms-bar-tabrow"><CmsTabs tabs={tabs} active={tab} onSelect={selectTab} />
        <div className="cms-bar-state">
          {venueOpen ? <VenueStatus /> : <div className="cms-status" role="status" aria-live="polite">{status}</div>}
          {(pending || dirty && !venueOpen) && <span className="cms-unsaved" data-testid="cms-dirty" data-written={dirty || undefined}><i className="cms-dot" aria-hidden="true" /><Bi en="Unsaved changes" ar="تغييرات غير محفوظة" /></span>}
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
          <div className="cms-editor-heading"><div><span className="cms-kicker">{bulk ? `${ids.length} ${ids.length === 1 ? 'room' : 'rooms'}` : edit.id}</span><h2>{bulk ? <Bi en="Bulk content edit" ar="تعديل جماعي للمحتوى" /> : `${roomMap.get(edit.id)?.name.en || edit.id}`}</h2></div><button type="button" onClick={() => setBulk(!bulk)} aria-pressed={bulk}>{bulk ? <Bi en="Single room" ar="غرفة واحدة" /> : <Bi en="Bulk edit selected" ar="تعديل جماعي للمحدد" />}</button></div>
          <BiNote en="Descriptions, media references and accessibility copy. Geometry stays read-only." ar="الأوصاف ومراجع الوسائط ونصوص إمكانية الوصول. تبقى الهندسة للقراءة فقط." />
          {bulk && ids.length > 0 && <BiNote className="cms-callout" en="Nothing changes in a room until you press Apply under a field. A field shows a value only when all selected rooms share it." ar="لا يتغير شيء في أي غرفة حتى تضغط «تطبيق» أسفل الحقل. يعرض الحقل قيمة فقط عندما تشترك فيها كل الغرف المحددة." />}
          {bulk && ids.length === 0 && <BiNote className="cms-callout" en="Select rooms before applying bulk changes." ar="حدّد الغرف قبل تطبيق التعديلات الجماعية." />}
          {bulk && ids.length === 0 && pending && <div className="cms-bulk-bar"><button type="button" onClick={cancelPending}><Bi en="Cancel typed values" ar="إلغاء القيم المكتوبة" /></button></div>}

          <fieldset className="cms-section" id="cms-section-text" disabled={none}><legend><Bi en="Text" ar="النص" /></legend>
            <LocalizedFields label={<Bi en="Description" ar="الوصف" />} value={{ en: en.value ?? '', ar: ar.value ?? '' }} onChange={(language, value) => (language === 'en' ? en : ar).change(value)} placeholder={{ en: different(en), ar: different(ar) }} after={{ en: en.bar, ar: ar.bar }} />
            <label className="cms-check"><input type="checkbox" checked={!!placeholder.value} ref={box => { if (box) box.indeterminate = placeholder.mixed; }} onChange={event => placeholder.change(event.target.checked)} /> <Bi en="Mark as placeholder copy" ar="تحديد النص كنص مؤقت" /></label>
            {placeholder.bar}
            <LocalizedFields label={<Bi en="Visible map sticker label" ar="ملصق الخريطة الظاهر" />} value={{ en: stickerEn.value ?? '', ar: stickerAr.value ?? '' }} onChange={(language, value) => (language === 'en' ? stickerEn : stickerAr).change(value)} placeholder={{ en: different(stickerEn), ar: different(stickerAr) }} after={{ en: stickerEn.bar, ar: stickerAr.bar }} />
            <button type="button" className="cms-inline-button" onClick={() => sourceName.change(true)}>Use source name / استخدام الاسم الأصلي</button>
            {sourceName.bar}
            <RoofTextControls value={roofValue} mixed={roofMixed} count={ids.length} roofColor={roofColor} onChange={changeRoof} />
            {roof.bar}
          </fieldset>

          <fieldset className="cms-section" id="cms-section-colour" disabled={none}><legend><Bi en="Colour" ar="اللون" /></legend>
            <label><Bi en="Assign color category" ar="تعيين فئة اللون" /><select value={group.mixed ? '__mixed__' : group.value || ''} onChange={event => group.change(event.target.value)}>{group.mixed && <option value="__mixed__" disabled>Mixed color categories / فئات ألوان مختلطة</option>}<option value="">No color category / بدون فئة لون</option>{colorGroups.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label>
            {group.mixed && <BiNote en="Mixed categories selected. A category you choose is written when you press Apply." ar="تم تحديد غرف بفئات ألوان مختلفة. تُكتب الفئة التي تختارها عند الضغط على «تطبيق»." />}
            {group.bar}
            <button type="button" className="cms-inline-button" onClick={() => selectTab('colours')}>Manage colour categories → / إدارة فئات الألوان ←</button>
            <label>Map block color / لون مساحة الغرفة<input type="color" value={blockColor.value || '#d8e6dc'} onChange={event => blockColor.change(event.target.value)} />{blockColor.mixed && <small>{DIFFERENT}</small>}</label>
            {blockColor.bar}
            {!!group.value && <BiNote className="cms-note" en={'The assigned color category takes precedence over this room color. Choose "No color category" to use the room color.'} ar="تتقدّم فئة اللون المعيّنة على لون هذه الغرفة. اختر «بدون فئة لون» لاستخدام لون الغرفة." />}
          </fieldset>

          <fieldset className="cms-section" id="cms-section-media" disabled={none}><legend><Bi en="Media" ar="الوسائط" /></legend>
            <fieldset className="cms-subsection" data-testid="cms-media-image"><legend><Bi en="Pictures and videos" ar="الصور والفيديوهات" /></legend>
              {bulk && ids.length > 0 && <BiNote className="cms-callout" en="Applying this list gives every selected room the same list, in place of its own." ar="تطبيق هذه القائمة يمنح كل غرفة محددة القائمة نفسها بدلًا من قائمتها." />}
              {media.mixed && <p className="cms-note-inline">{DIFFERENT}</p>}
              <MediaListEditor key={ids.join()} items={media.value ?? []} onChange={change => media.change(previous => change(previous ?? []))} altText disabled={uploading || ids.length === 0} onBusy={setUploading} />
              {media.bar}
              <label><Bi en="Image URL/reference" ar="رابط الصورة أو مرجعها" /><input value={cover.value ?? ''} onChange={event => cover.change(event.target.value)} placeholder={different(cover) ?? '/media/rooms/g-01.webp or https://…'} /></label>
              {cover.bar}
            </fieldset>
            <fieldset className="cms-subsection" data-testid="cms-media-video"><legend><Bi en="Sign-language video" ar="فيديو لغة الإشارة" /></legend>
              <UploadField label="Upload sign-language video / رفع فيديو لغة الإشارة" accept="video/mp4,video/webm" status={uploadStatus.video} disabled={uploading || none} onFile={file => upload(file, 'video', result => video.change(result))} />
              <CancelUpload cancel={cancel} />
              <label><Bi en="Video URL" ar="رابط الفيديو" /><input value={video.value?.url ?? ''} onChange={event => video.change({ url: event.target.value })} placeholder={different(video) ?? '/api/media/video.mp4 or https://example.com/video.webm'} /></label>
              {video.bar}
              <UploadField label="Upload video poster / رفع صورة الغلاف" accept="image/jpeg,image/png,image/webp,image/avif" status={uploadStatus.poster} disabled={uploading || none} onFile={file => upload(file, 'poster', result => poster.change(result.url))} />
              <label><Bi en="Poster URL/reference" ar="رابط صورة الغلاف أو مرجعها" /><input value={poster.value ?? ''} placeholder={different(poster)} onChange={event => poster.change(event.target.value)} /></label>
              {poster.bar}
              <label><Bi en="Caption tracks JSON" ar="مسارات الترجمة النصية (JSON)" /><textarea className="cms-code" value={captions.value ?? ''} placeholder={different(captions)} onChange={event => {
                if (bulk) { captions.change(event.target.value); return; }
                const problem = CAPTIONS.invalid!(event.target.value); setCaptionError(problem); if (!problem) captions.change(event.target.value);
              }} aria-describedby={captionError ? 'cms-caption-error' : undefined} />{captionError && <span id="cms-caption-error" className="cms-field-error" role="alert">{captionError}</span>}</label>
              {captions.bar}
              <LocalizedFields label={<Bi en="Transcript" ar="النص المكتوب للفيديو" />} value={{ en: signEn.value ?? '', ar: signAr.value ?? '' }} onChange={(language, value) => (language === 'en' ? signEn : signAr).change(value)} placeholder={{ en: different(signEn), ar: different(signAr) }} after={{ en: signEn.bar, ar: signAr.bar }} />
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
      {kiosk ? <KioskSettingsPanel initial={kiosk.initial} revision={kiosk.revision} curationRooms={kiosk.curationRooms} onUnsavedChange={setKioskUnsaved} saveRef={kioskSave} /> : null}
    </div>

    {venueTabs.map(({ id, Panel }) => <div key={id} role="tabpanel" id={tabPanelId(id)} aria-labelledby={tabButtonId(id)} hidden={tab !== id} className="cms-tabpanel cms-tabpanel-venue">
      {openedVenueTabs.has(id) && <Panel hold={holdForPending} />}
    </div>)}
    {leavingFor && <LeaveDialog busy={leaveBusy} error={leaveError === null ? '' : leaveError || error || venue?.error || ''} onSave={() => void saveAndLeave()} onDiscard={() => leaveTo(leavingFor)} onStay={() => setLeavingFor(null)} />}
  </main>;
}
