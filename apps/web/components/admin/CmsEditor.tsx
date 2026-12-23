'use client';
// Owns: the frame of the Content studio (/cms): the menu of pages, the header and its interface language; and the room content draft: saving, publishing,
// floor colour groups and the question before leaving with unsaved work.
// Does not own: the pages themselves (rooms/RoomsPage.tsx, venue/tabs/*, KioskSettingsPanel.tsx) or the venue draft (venue/venue-cms.tsx).
import { useEffect, useMemo, useRef, useState } from 'react';
import { Menu } from 'lucide-react';
import { validateColorGroups, type ColorGroup, type Floor, type Language, type Room, type RoomContent } from '@wayfinding/map-engine';
import { getDirection } from '@wayfinding/i18n';
import { stableText } from '../../lib/venue';
import { categoryTree } from '../../lib/place-categories';
import { LanguageSwitch } from '../language/LanguageSwitch';
import { Bi, BiNote } from './CmsFields';
import { CmsTabs } from './CmsTabs';
import { useBulkFields } from './bulk-fields';
import { LeaveDialog, leaveTo, useLeaveGuard, useLeaveReset } from './leave-guard';
import { RoomsPage } from './rooms/RoomsPage';
import { HomePage } from './home/HomePage';
import { validate } from './rooms/room-fields';
import { OneLanguage, StudioChoice } from './studio/language';
import { isVenueTab, tabButtonId, tabPanelId, type CmsTabId } from './cms-tab-ids';
import { useOptionalVenueCms, VenueActions, VenueCmsProvider, VenueStatus, type PlaceDrawing, type VenueRooms } from './venue/venue-cms';
import { VENUE_CMS_TABS } from './venue/venue-tabs';
import { currentList, placeChoices } from './venue/categories/categories-model';
import { OverdueClosures } from './venue/closures/OverdueClosures';
import type { VenueAdminState } from '../../lib/venue-admin';
import KioskSettingsPanel from './KioskSettingsPanel';
import type { SettingsStoreState } from '../../lib/kiosk-settings-store';
import type { CurationFloor } from '../../lib/low-reach-curation';
import type { CurationRoomInfo } from '../../lib/low-reach-room-ids';
import './cms.css';
import './cms-media.css';
import './cms-studio.css';
import './venue/venue-cms.css';
import './studio/studio.css';

type KioskProps = { initial: SettingsStoreState; revision: string; curationRooms: Record<CurationFloor, CurationRoomInfo[]> };
const PENDING_NOT_APPLIED = 'A change for several rooms is typed but not applied. Change the rooms or cancel first. / هناك تغيير لعدة غرف مكتوب ولم يُطبَّق. طبّقه على الغرف أو ألغِه أولًا.';

type Props = { floorId: 'GF' | '01' | '02'; rooms: Room[]; floor: Floor; contents: RoomContent[]; published: RoomContent[]; revision: string; colorGroups?: ColorGroup[]; publishedColorGroups?: ColorGroup[]; initialTab?: CmsTabId; kiosk?: KioskProps; /** Shops, points, ads and venue settings (D064). Without it only the room content tabs show. */ venue?: { initial: VenueAdminState; rooms: VenueRooms; drawing?: PlaceDrawing } };
const FLOOR_OPTIONS = [['GF', 'Ground Floor / الطابق الأرضي'], ['01', 'First Floor / الطابق الأول'], ['02', 'Second Floor / الطابق الثاني']] as const;
/** The menu, in groups that stand apart. */
const PAGES: { id: CmsTabId; en: string; ar: string; gap?: boolean }[] = [
  { id: 'home', en: 'Home', ar: 'الرئيسية' },
  { id: 'shops', en: 'Shops', ar: 'المحلات', gap: true }, { id: 'rooms', en: 'Rooms', ar: 'الغرف' }, { id: 'categories', en: 'Categories', ar: 'الفئات' }, { id: 'points', en: 'Points', ar: 'النقاط' },
  { id: 'offers', en: 'Offers', ar: 'العروض', gap: true }, { id: 'ads', en: 'Ads', ar: 'الإعلانات' },
  { id: 'closures', en: 'Closures', ar: 'الإغلاقات', gap: true }, { id: 'colours', en: 'Map colours', ar: 'ألوان الخريطة' }, { id: 'kiosk', en: 'Kiosk', ar: 'الكشك' }, { id: 'venue', en: 'Settings', ar: 'الإعدادات' },
  { id: 'reports', en: 'Reports', ar: 'التقارير', gap: true },
];
/** The pages in the studio frame (numbered steps, Home, Reports): one interface language, no shared floor, save or publish in the header. */
const STEP_PAGES: Partial<Record<CmsTabId, { en: [string, string]; ar: [string, string] }>> = {
  home: { en: ['What do you want to do?', 'Choose a task, or finish what is waiting.'], ar: ['ماذا تريد أن تفعل؟', 'اختر مهمة، أو أكمل ما ينتظر.'] },
  reports: { en: ['Reports', 'What visitors searched for and where they went.'], ar: ['التقارير', 'ما بحث عنه الزوار وإلى أين ذهبوا.'] },
  shops: { en: ['Edit a shop', 'Choose it, change it, then publish.'], ar: ['تعديل محل', 'اختره، عدّله، ثم انشر.'] },
  rooms: { en: ['Edit a room', 'Choose it, change it, then publish.'], ar: ['تعديل غرفة', 'اختر الغرفة، عدّلها، ثم انشر.'] },
  offers: { en: ['Edit an offer', 'An offer starts and ends by itself on its days.'], ar: ['تعديل عرض', 'يبدأ العرض وينتهي وحده في أيامه.'] },
  ads: { en: ['Choose what plays on idle screens', 'Press an ad to change it. Drag to change the order.'], ar: ['اختر ما يُعرض على الشاشات', 'اضغط على إعلان لتغييره. اسحب لتغيير الترتيب.'] },
  closures: { en: ['Close something', 'It works at once, and routes go another way.'], ar: ['إغلاق', 'يعمل فورًا، وتأخذ المسارات طريقًا آخر.'] },
};
const BULK_TITLE = { en: ['Edit several rooms', 'Choose them, choose what changes, then apply it to all of them.'], ar: ['تعديل عدة غرف', 'اخترها، اختر ما يتغير، ثم طبّقه عليها كلها.'] } as const;
const LANGUAGE_KEY = 'wayfinding-cms-language';

export default function CmsEditor(props: Props) {
  return props.venue ? <VenueCmsProvider initial={props.venue.initial} rooms={props.venue.rooms} drawing={props.venue.drawing}><ContentStudio {...props} /></VenueCmsProvider> : <ContentStudio {...props} />;
}

function ContentStudio({ floorId, rooms, floor, contents: initial, published: initialPublished, revision: initialRevision, colorGroups: initialGroups = [], publishedColorGroups = initialGroups, initialTab = 'rooms', kiosk }: Props) {
  const [contents, setContents] = useState(initial);
  const [published, setPublished] = useState({ contents: initialPublished, colorGroups: publishedColorGroups });
  const [colorGroups, setColorGroups] = useState(initialGroups);
  const [groupName, setGroupName] = useState('');
  const [groupColor, setGroupColor] = useState('#2d7f74');
  const [language, setLanguageState] = useState<Language>('en');
  const [saving, setSaving] = useState(false);
  const [revision, setRevision] = useState(initialRevision);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [activeId, setActiveId] = useState('');
  const [bulk, setBulk] = useState(false);
  const [error, setError] = useState('');
  const [captionError, setCaptionError] = useState('');
  const [status, setStatus] = useState<{ en: string; ar: string } | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const venue = useOptionalVenueCms();
  const venueTabs = venue ? VENUE_CMS_TABS.filter(item => item.ready) : [];
  const [tab, setTab] = useState<CmsTabId>(() => isVenueTab(initialTab) && !venueTabs.some(item => item.id === initialTab) ? 'rooms' : initialTab);
  // A venue panel mounts when it is first opened and then stays, like the panels of the studio.
  const [openedVenueTabs, setOpenedVenueTabs] = useState<Set<CmsTabId>>(() => new Set([tab]));
  const [kioskUnsaved, setKioskUnsaved] = useState(false);
  const [savedSnapshot, setSavedSnapshot] = useState(() => JSON.stringify({ contents: initial, colorGroups: initialGroups }));
  const headRef = useRef<HTMLElement>(null);
  const shellRef = useRef<HTMLElement>(null);
  const menuButton = useRef<HTMLButtonElement>(null);
  useEffect(() => { try { if (window.localStorage.getItem(LANGUAGE_KEY) === 'ar') setLanguageState('ar'); } catch { /* no storage: English */ } }, []);
  function setLanguage(next: Language) { setLanguageState(next); try { window.localStorage.setItem(LANGUAGE_KEY, next); } catch { /* kept until the page is left */ } }
  const say = (en: string, ar: string) => language === 'ar' ? ar : en;
  const selectedContentIds = rooms.filter(room => selected.has(room.id)).map(room => room.contentRef);
  const activeContent = contents.find(item => item.id === rooms.find(room => room.id === activeId)?.contentRef);
  const ids = bulk ? selectedContentIds : activeContent ? [activeContent.id] : [];
  const fields = useBulkFields({ bulk, ids, contents, setContents });
  const pending = fields.pending;
  // A save was asked for while something was typed for several rooms and not applied.
  const [heldBack, setHeldBack] = useState(false);
  if (heldBack && !pending) setHeldBack(false);
  /** True: nothing may be saved yet. The fields that wait to be applied are brought into view. */
  function holdForPending() {
    if (!pending) return false;
    setHeldBack(true); setBulk(true); selectTab('rooms');
    return true;
  }
  const snapshot = useMemo(() => JSON.stringify({ contents, colorGroups }), [contents, colorGroups]);
  const dirty = snapshot !== savedSnapshot;
  const unpublished = useMemo(() => stableText({ contents, colorGroups }) !== stableText(published), [contents, colorGroups, published]);
  // Where the studio was asked to go while something was unsaved (floor change, path editor).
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
    // Each draft is saved on its own, so a failure says which were saved and which were not.
    const saved: string[] = []; const lost: string[] = []; let reason = '';
    if (dirty) (await persist('save') ? saved : lost).push('room content / محتوى الغرف');
    if (venue?.unsaved) (await venue.save() ? saved : lost).push('shops, points and settings / المحلات والنقاط والإعدادات');
    if (kioskUnsaved) { const failed = await kioskSave.current?.() ?? null; if (failed === null) saved.push('kiosk settings / إعدادات الكشك'); else { lost.push('kiosk settings / إعدادات الكشك'); reason = failed; } }
    setLeaveBusy(false);
    if (!lost.length) { setLeavingFor(null); leaveTo(url); return; }
    setLeaveError(saved.length ? `${reason ? `${reason} ` : ''}Not saved: ${lost.join(', ')}. Saved: ${saved.join(', ')}.` : reason);
  }
  useEffect(() => {
    const head = headRef.current; const shell = shellRef.current;
    if (!head || !shell) return;
    const measure = () => shell.style.setProperty('--studio-head-h', `${Math.ceil(head.getBoundingClientRect().height)}px`);
    measure();
    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(measure); observer.observe(head);
    return () => observer.disconnect();
  }, []);
  // The item another page (Home) asked a page to open.
  const [target, setTarget] = useState<{ page: CmsTabId; id: string }>();
  function openPage(page: CmsTabId, id?: string) { setTarget(id ? { page, id } : undefined); selectTab(page); document.getElementById(tabButtonId(page))?.focus(); }
  function selectTab(next: CmsTabId) {
    setTab(next); setMenuOpen(false); setOpenedVenueTabs(current => current.has(next) ? current : new Set(current).add(next));
    const params = new URLSearchParams(window.location.search); params.set('tab', next);
    window.history.replaceState(window.history.state, '', `${window.location.pathname}?${params.toString()}`);
  }
  async function persist(action: 'save' | 'publish'): Promise<boolean> {
    if (saving || holdForPending()) return false;
    const errors = validate(contents);
    try { validateColorGroups(colorGroups, contents); } catch (reason) { errors.push(reason instanceof Error ? reason.message : String(reason)); }
    if (captionError) errors.push(captionError);
    if (errors.length) {
      setError(errors.slice(0, 3).map(message => { const room = rooms.find(item => message.startsWith(`${item.contentRef}:`)); return room ? `${room.code}${message.slice(room.contentRef.length)}` : message; }).join(' | '));
      setStatus({ en: 'Fix validation errors before saving.', ar: 'صحّح الأخطاء قبل الحفظ.' }); return false;
    }
    setError('');
    const sentSnapshot = snapshot; const sent = { contents, colorGroups };
    setSaving(true);
    setStatus(action === 'publish' ? { en: 'Publishing…', ar: 'جارٍ النشر…' } : { en: 'Saving draft…', ar: 'جارٍ حفظ المسودة…' });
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
      if (action === 'publish') setPublished(sent);
      setStatus(action === 'publish' ? { en: 'Published content is live for the public app.', ar: 'المحتوى المنشور ظاهر للزوار الآن.' } : { en: 'Draft saved safely; public content is unchanged.', ar: 'حُفظت المسودة. لا يرى الزوار أي تغيير بعد.' });
      return true;
    } catch (reason) {
      setStatus({ en: `${action === 'publish' ? 'Publish' : 'Save'} failed. Nothing was changed: the room texts, pictures and colour groups are not ${action === 'publish' ? 'published' : 'saved'}.`, ar: action === 'publish' ? 'فشل النشر. لم يتغير شيء: نصوص الغرف وصورها ومجموعات الألوان لم تُنشر.' : 'فشل الحفظ. لم يتغير شيء: نصوص الغرف وصورها ومجموعات الألوان لم تُحفظ.' });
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
      setError('Unassign all rooms from this color category before deleting it. Choose "No group" for those rooms.'); return;
    }
    setColorGroups(groups => groups.filter(group => group.id !== id)); setError('');
  }

  // The categories a room is in, as visitors have them in the draft: chosen on the Categories page.
  const venueDraft = venue?.draft; const venueRooms = venue?.rooms; const drawing = venue?.drawing;
  const categories = useMemo(() => {
    if (!venueDraft || !venueRooms) return null;
    const choices = placeChoices(venueDraft, venueRooms, drawing);
    return categoryTree(choices, currentList(venueDraft.categories, choices));
  }, [venueDraft, venueRooms, drawing]);
  const categoriesOf = categories ? (roomId: string, which: Language) => categories.filter(node => node.places.some(place => place.id === roomId)).map(node => node.name[which] || node.name.en) : undefined;

  const pages = PAGES.filter(page => !isVenueTab(page.id) || venueTabs.some(item => item.id === page.id));
  const tabs = pages.map(page => ({
    id: page.id, gap: page.gap, label: say(page.en, page.ar),
    badge: page.id === 'kiosk' && kioskUnsaved ? <span className="cms-dot" role="img" aria-label="Unsaved kiosk changes / تغييرات غير محفوظة في الكشك" data-testid="cms-kiosk-dot" />
      : isVenueTab(page.id) && venue?.problems.some(problem => venueTabs.find(item => item.id === page.id)!.sections.includes(problem.section)) ? <span className="cms-dot" role="img" aria-label="Needs fixing / يحتاج إلى تصحيح" data-testid={`cms-problem-${page.id}`} /> : null,
  }));
  const venueOpen = isVenueTab(tab);
  const steps = STEP_PAGES[tab] ? tab === 'rooms' && bulk ? BULK_TITLE[language] : STEP_PAGES[tab]![language] : null;
  const own = venueTabs.find(item => item.id === tab);
  const dir = getDirection(language);
  const alert = heldBack ? PENDING_NOT_APPLIED : tab === 'rooms' ? error : venueOpen ? (own?.steps ? '' : venue?.error) : error;
  const current = pages.find(page => page.id === tab) ?? pages[0];

  return <main className="cms-shell" dir={dir} ref={shellRef}>
    <aside className="cms-side" data-open={menuOpen || undefined} onKeyDown={event => { if (event.key === 'Escape' && menuOpen) { setMenuOpen(false); menuButton.current?.focus(); } }}>
      <h1>{say('Content studio', 'استوديو المحتوى')}</h1>
      <CmsTabs label={say('Content studio pages', 'صفحات استوديو المحتوى')} tabs={tabs} active={tab} onSelect={selectTab} />
      <a className="cms-side-link" href="/admin" onClick={event => { if (!unsaved || event.metaKey || event.ctrlKey || event.shiftKey) return; event.preventDefault(); leave('/admin'); }}>{say('Map paths editor', 'محرر مسارات الخريطة')}</a>
    </aside>
    <div className="cms-body">
      <header className="cms-head" ref={headRef}>
        <button ref={menuButton} type="button" className="cms-menu-button" aria-expanded={menuOpen} onClick={() => setMenuOpen(!menuOpen)}><Menu aria-hidden="true" />{say('Menu', 'القائمة')}</button>
        <div className="cms-head-title">{steps ? <><h2>{steps[0]}</h2><p>{steps[1]}</p></> : tab === 'categories' ? null : <h2>{say(current.en, current.ar)}</h2>}</div>
        {!steps && <div className="cms-head-tools" dir="ltr">
          <label className="cms-bar-floor"><Bi en="Floor" ar="الطابق" /><select aria-label="CMS floor" value={floorId} disabled={saving} onChange={event => leave(`/cms?floorId=${event.target.value}&tab=${tab}`)}>{FLOOR_OPTIONS.map(([value, name]) => <option key={value} value={value}>{name}</option>)}</select></label>
          <nav className="cms-bar-actions" aria-label="Content actions / إجراءات المحتوى">{venueOpen ? !own?.ownActions && <VenueActions hold={holdForPending} /> : <><button type="button" disabled={saving} onClick={() => persist('save')}><Bi en="Save draft" ar="حفظ المسودة" /></button><button type="button" disabled={saving} className="cms-publish" onClick={() => persist('publish')}><Bi en="Publish" ar="نشر" /></button></>}</nav>
          <div className="cms-bar-state">
            {venueOpen ? <VenueStatus /> : <div className="cms-status" role="status" aria-live="polite">{status?.en ?? 'Draft loaded. Nothing has been published.'}</div>}
            {(pending || dirty && !venueOpen) && <span className="cms-unsaved" data-testid="cms-dirty" data-written={dirty || undefined}><i className="cms-dot" aria-hidden="true" /><Bi en="Unsaved changes" ar="تغييرات غير محفوظة" /></span>}
          </div>
        </div>}
        <LanguageSwitch language={language} onChange={setLanguage} />
      </header>
      {alert && tab !== 'rooms' && <div className="cms-error" role="alert" dir="auto">{alert}</div>}
      {venue && tab !== 'home' && (own?.steps ? <OneLanguage value={language}><div dir={dir}><OverdueClosures onOpen={() => selectTab('closures')} /></div></OneLanguage> : <OverdueClosures onOpen={() => selectTab('closures')} />)}

      <div role="tabpanel" id={tabPanelId('home')} aria-labelledby={tabButtonId('home')} hidden={tab !== 'home'} className="cms-tabpanel">
        {tab === 'home' && <OneLanguage value={language}><HomePage floorId={floorId} rooms={rooms} contents={contents} published={published.contents} groupsChanged={stableText(colorGroups) !== stableText(published.colorGroups)}
          roomsUnsaved={dirty || pending} kioskUnsaved={kioskUnsaved} pages={new Set(pages.map(page => page.id))} onOpen={openPage}
          onRoom={id => { setActiveId(id); setBulk(false); openPage('rooms'); }} onFloor={id => leave(`/cms?floorId=${id}&tab=rooms`)} /></OneLanguage>}
      </div>

      <div role="tabpanel" id={tabPanelId('rooms')} aria-labelledby={tabButtonId('rooms')} hidden={tab !== 'rooms'} className="cms-tabpanel">
        <OneLanguage value={language}>
          <RoomsPage floorId={floorId} floor={floor} rooms={rooms} contents={contents} published={published.contents} colorGroups={colorGroups} groupsChanged={stableText(colorGroups) !== stableText(published.colorGroups)}
            activeId={activeId} onActive={setActiveId} selected={selected} onSelected={setSelected} bulk={bulk} onBulk={setBulk} fields={fields}
            onFloor={id => leave(`/cms?floorId=${id}&tab=${tab}`)} onColours={() => selectTab('colours')} onCategories={() => selectTab('categories')} categoriesOf={categoriesOf}
            captionError={captionError} onCaptionError={setCaptionError} saving={saving} dirty={dirty} unpublished={unpublished} onSave={() => void persist('save')} onPublish={() => void persist('publish')}
            status={status?.[language] ?? ''} error={heldBack ? PENDING_NOT_APPLIED : error} shown={tab === 'rooms'} />
        </OneLanguage>
      </div>

      <div role="tabpanel" id={tabPanelId('colours')} aria-labelledby={tabButtonId('colours')} hidden={tab !== 'colours'} className="cms-tabpanel cms-tabpanel-narrow" dir="ltr">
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

      <div role="tabpanel" id={tabPanelId('kiosk')} aria-labelledby={tabButtonId('kiosk')} hidden={tab !== 'kiosk'} className="cms-tabpanel cms-tabpanel-narrow" dir="ltr">
        {kiosk ? <KioskSettingsPanel initial={kiosk.initial} revision={kiosk.revision} curationRooms={kiosk.curationRooms} onUnsavedChange={setKioskUnsaved} saveRef={kioskSave} /> : null}
      </div>

      <StudioChoice.Provider value={[language, setLanguage]}>
        {venueTabs.map(({ id, Panel, steps: stepped }) => <div key={id} role="tabpanel" id={tabPanelId(id)} aria-labelledby={tabButtonId(id)} hidden={tab !== id} className={stepped ? 'cms-tabpanel' : 'cms-tabpanel cms-tabpanel-venue'} dir={stepped || id === 'categories' ? undefined : 'ltr'}>
          {openedVenueTabs.has(id) && (stepped
            ? <OneLanguage value={language}><Panel hold={holdForPending} shown={tab === id} target={target?.page === id ? target : undefined} onCategories={() => selectTab('categories')} /></OneLanguage>
            : <Panel hold={holdForPending} />)}
        </div>)}
      </StudioChoice.Provider>
    </div>
    {leavingFor && <LeaveDialog language={language} busy={leaveBusy} error={leaveError === null ? '' : leaveError || error || venue?.error || ''} onSave={() => void saveAndLeave()} onDiscard={() => leaveTo(leavingFor)} onStay={() => setLeavingFor(null)} />}
  </main>;
}
