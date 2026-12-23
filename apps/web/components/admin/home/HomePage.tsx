'use client';
// Owns: the first page of the Content studio: the usual next actions, what needs attention, and what is not published yet, each leading to its page and item.
// Only facts the studio already has (the venue draft, this floor's room content, and a read of the other floors and the kiosk settings). It changes nothing.
// Does not own: the pages it opens (../CmsEditor.tsx), or the rules of what shows (lib/live-offers.ts, lib/venue/days.ts).
import { useEffect, useState, type ReactNode } from 'react';
import { ChartColumn, ChevronRight, DoorOpen, Megaphone, MapPin, Settings, Store, Tag, TrafficCone } from 'lucide-react';
import type { Room, RoomContent } from '@wayfinding/map-engine';
import { offerBlock, offerPhase, offerText } from '../../../lib/live-offers';
import { roomName } from '../../../lib/display-name';
import { stableText } from '../../../lib/venue';
import { dayIn, isOverdue } from '../../../lib/venue/days';
import type { CmsTabId } from '../cms-tab-ids';
import { needsText, roomLabel } from '../rooms/room-fields';
import { FLOOR_NAMES } from '../rooms/RoomsPage';
import { useSay } from '../studio/language';
import '../studio/studio.css';
import { addDays } from '../venue/offers/offers-model';
import { blocksOf, WHY } from '../venue/tabs/OffersTab';
import { useOptionalVenueCms, type VenueCms } from '../venue/venue-cms';
import './home.css';

type FloorId = keyof typeof FLOOR_NAMES;
/** A floor's room content as the server has it. */
type OtherFloor = { draft: RoomContent[]; published: RoomContent[]; rooms: Room[]; draftColorGroups?: unknown; publishedColorGroups?: unknown };
type Kiosk = { draft: unknown; published: unknown };
type Line = { key: string; title: string; detail: string; go: () => void };
/** How many lines of one kind are listed before the rest are counted in one line. */
const SHOWN = 5;
/** An offer is "ending" in its last seven days, today included. */
const ENDING_DAYS = 6;

export type HomePageProps = {
  floorId: FloorId; rooms: Room[]; contents: RoomContent[]; published: RoomContent[]; groupsChanged: boolean; roomsUnsaved: boolean; kioskUnsaved: boolean;
  /** Pages that exist: the venue pages are missing when the venue file could not be read. */
  pages: ReadonlySet<CmsTabId>;
  onOpen: (page: CmsTabId, id?: string) => void; onRoom: (roomId: string) => void; onFloor: (floorId: FloorId) => void;
};

const lackingText = (rooms: readonly Room[], contents: readonly RoomContent[]) => {
  const of = new Map(contents.map(item => [item.id, item]));
  return rooms.filter(room => { const content = of.get(room.contentRef); return !content || needsText(content); });
};
const changedRooms = (rooms: readonly Room[], contents: readonly RoomContent[], published: readonly RoomContent[]) => {
  const old = new Map(published.map(item => [item.id, stableText(item)]));
  const changed = new Set(contents.filter(item => stableText(item) !== old.get(item.id)).map(item => item.id));
  return rooms.filter(room => changed.has(room.contentRef));
};
/** The entries of a list that are new, different or gone, by their key. */
function differing<T>(draft: readonly T[], published: readonly T[], keyOf: (item: T) => string): { id: string; item: T; gone: boolean }[] {
  const old = new Map(published.map(item => [keyOf(item), item])); const now = new Set(draft.map(keyOf));
  return [...draft.filter(item => stableText(item) !== stableText(old.get(keyOf(item)) ?? null)).map(item => ({ id: keyOf(item), item, gone: false })),
    ...published.filter(item => !now.has(keyOf(item))).map(item => ({ id: keyOf(item), item, gone: true }))];
}

function useServer() {
  const [floors, setFloors] = useState<Partial<Record<FloorId, OtherFloor>>>({});
  const [kiosk, setKiosk] = useState<Kiosk | null>(null);
  const [state, setState] = useState<'loading' | 'done' | 'failed'>('loading');
  useEffect(() => {
    let stale = false;
    const read = async (url: string) => { const response = await fetch(url, { cache: 'no-store' }); if (!response.ok) throw new Error(`${response.status}`); return response.json(); };
    void Promise.allSettled([
      ...(Object.keys(FLOOR_NAMES) as FloorId[]).map(id => read(`/api/admin/content?floorId=${id}`).then((value: OtherFloor) => { if (!stale) setFloors(current => ({ ...current, [id]: value })); })),
      read('/api/admin/settings').then((value: Kiosk) => { if (!stale) setKiosk(value); }),
    ]).then(results => { if (!stale) setState(results.some(item => item.status === 'rejected') ? 'failed' : 'done'); });
    return () => { stale = true; };
  }, []);
  return { floors, kiosk, state };
}

export function HomePage(props: HomePageProps) {
  const venue = useOptionalVenueCms();
  const { language, say } = useSay();
  const { floors, kiosk, state } = useServer();
  const { pages, onOpen } = props;
  const today = venue ? dayIn(venue.published.settings.timeZone, new Date(venue.now)) : '';
  const day = (value: string) => new Intl.DateTimeFormat(language === 'ar' ? 'ar-u-nu-latn' : 'en-GB', { day: 'numeric', month: 'long', timeZone: 'UTC' }).format(Date.parse(`${value}T00:00:00Z`));
  const pick = (text: { en: string; ar: string }) => text[language] || text.en || text.ar;
  /** Arabic counts rooms in four forms: 1, 2, 3 to 10, and the rest. */
  const roomsAr = (n: number) => n === 1 ? 'غرفة واحدة تحتاج' : n === 2 ? 'غرفتان تحتاجان' : n % 100 >= 3 && n % 100 <= 10 ? `${n} غرف تحتاج` : `${n} غرفة تحتاج`;
  const count = (n: number, one: string, many: string) => n === 1 ? one : `${n} ${many}`;

  const floorIds = Object.keys(FLOOR_NAMES) as FloorId[];
  const floorName = (id: FloorId) => say(...(FLOOR_NAMES[id].short as unknown as [string, string]));
  /** The open floor comes from the studio's own draft, with what is not saved yet; the others from the server. */
  const floorOf = (id: FloorId): OtherFloor | undefined => id === props.floorId ? { draft: props.contents, published: props.published, rooms: props.rooms } : floors[id];

  const more = (lines: Line[], go: () => void, key: string): Line[] => lines.length <= SHOWN ? lines
    : [...lines.slice(0, SHOWN), { key: `${key}-more`, title: say(`And ${lines.length - SHOWN} more`, `و${lines.length - SHOWN} غيرها`), detail: '', go }];

  // What needs attention.
  const attention: Line[] = [];
  if (venue) {
    const overdue = venue.closures.filter(closure => isOverdue(closure, today)).map((closure): Line => ({
      key: `closure-${closure.id}`,
      title: closure.kind === 'corridor' ? say('Part of a corridor is still closed', 'جزء من ممر ما زال مغلقًا') : closure.kind === 'lift' ? say('A lift is still closed', 'مصعد ما زال مغلقًا') : say('An escalator is still closed', 'سلم متحرك ما زال مغلقًا'),
      detail: say(`Expected to end on ${day(closure.expectedEnd)}`, `كان المتوقع أن ينتهي في ${day(closure.expectedEnd)}`), go: () => onOpen('closures'),
    }));
    attention.push(...more(overdue, () => onOpen('closures'), 'closures'));
    const blocks = blocksOf(venue.draft.places, venue.rooms);
    const offers = venue.draft.offers.flatMap((offer): Line[] => {
      const phase = offerPhase(offer, today);
      if (phase === 'ended') return [];
      const why = offerBlock(offer, venue.draft.roomTags, blocks.get(offer.roomId));
      const ending = phase === 'live' && offer.lastDay <= addDays(today, ENDING_DAYS);
      if (!why && !ending) return [];
      const room = blocks.get(offer.roomId);
      const title = offerText(offer.title, language).trim() || say('An offer with no title', 'عرض بلا عنوان');
      const text = why ? say(...WHY[why]) : offer.lastDay === today ? say('Ends today', 'ينتهي اليوم') : say(`Ends on ${day(offer.lastDay)}`, `ينتهي في ${day(offer.lastDay)}`);
      return [{ key: `offer-${offer.id}`, title: `${title}${room ? say(', ', '، ') + roomName(room, language) : ''}`, detail: text, go: () => onOpen('offers', offer.id) }];
    });
    attention.push(...more(offers, () => onOpen('offers'), 'offers'));
  }
  for (const id of floorIds) {
    const floor = floorOf(id); if (!floor) continue;
    const lacking = lackingText(floor.rooms, floor.draft); if (!lacking.length) continue;
    attention.push({
      key: `text-${id}`, title: say(`${count(lacking.length, '1 room needs', 'rooms need')} text`, `${roomsAr(lacking.length)} إلى نص`),
      detail: say(`${floorName(id)} floor, for example ${roomLabel(lacking[0], 'en')}`, `الدور ${floorName(id)}، مثل ${roomLabel(lacking[0], 'ar')}`),
      go: () => id === props.floorId ? props.onRoom(lacking[0].id) : props.onFloor(id),
    });
  }
  if (venue?.passwordIsShort && pages.has('venue')) attention.push({ key: 'password', title: say('The admin password is short', 'كلمة مرور الإدارة قصيرة'), detail: say('Use 12 characters or more', 'استخدم 12 حرفًا أو أكثر'), go: () => onOpen('venue') });

  // What is not published yet.
  const waiting: Line[] = [];
  if (venue) {
    const { draft, published } = venue;
    const page = (id: CmsTabId) => say(...PAGE_NAMES[id]!);
    const lines = <T,>(tab: CmsTabId, list: { id: string; item: T; gone: boolean }[], name: (item: T) => string) => {
      waiting.push(...more(list.map(({ id, item, gone }) => ({ key: `${tab}-${id}`, title: name(item), detail: gone ? say(`${page(tab)}: deleted`, `${page(tab)}: حُذف`) : page(tab), go: () => onOpen(tab, gone ? undefined : id) })), () => onOpen(tab), tab));
    };
    const whole = (tab: CmsTabId, key: string, title: string, changed: boolean) => { if (changed) waiting.push({ key, title, detail: page(tab), go: () => onOpen(tab) }); };
    lines('shops', differing(draft.places, published.places, place => place.roomId), place => pick(place.name) || place.roomId);
    lines('offers', differing(draft.offers, published.offers, offer => offer.id), offer => offerText(offer.title, language).trim() || say('An offer with no title', 'عرض بلا عنوان'));
    lines('ads', differing(draft.ads, published.ads, ad => ad.id), ad => ad.name);
    const reordered = (a: readonly { id: string }[], b: readonly { id: string }[]) => a.length === b.length && stableText(a) !== stableText(b) && !differing(a, b, item => item.id).length;
    whole('ads', 'ads-order', say('The order of the ads', 'ترتيب الإعلانات'), reordered(draft.ads, published.ads));
    whole('offers', 'offers-order', say('The order of the offers', 'ترتيب العروض'), reordered(draft.offers, published.offers));
    whole('points', 'points', say('Points on the map', 'النقاط على الخريطة'), stableText(draft.points) !== stableText(published.points));
    whole('categories', 'categories', say('The list of categories', 'قائمة الفئات'), stableText(draft.categories ?? null) !== stableText(published.categories ?? null));
    whole('venue', 'settings', say('Venue settings', 'إعدادات المكان'), stableText(draft.settings) !== stableText(published.settings));
    const offersAllowed = (tags: typeof draft.roomTags) => stableText(Object.keys(tags).filter(id => tags[id].offers).sort());
    const otherTags = (tags: typeof draft.roomTags) => stableText(Object.fromEntries(Object.entries(tags).map(([id, { offers: _offers, ...tag }]) => [id, tag] as const).filter(([, tag]) => Object.keys(tag).length)));
    whole('offers', 'offers-allowed', say('Which shops may show offers', 'المحلات المسموح لها بالعروض'), offersAllowed(draft.roomTags) !== offersAllowed(published.roomTags));
    whole('shops', 'room-tags', say('Room settings', 'إعدادات الغرف'), otherTags(draft.roomTags) !== otherTags(published.roomTags));
  }
  for (const id of floorIds) {
    const floor = floorOf(id); if (!floor) continue;
    const changed = changedRooms(floor.rooms, floor.draft, floor.published);
    const open = id === props.floorId;
    const go = (roomId: string) => () => open ? props.onRoom(roomId) : props.onFloor(id);
    waiting.push(...more(changed.map(room => ({ key: `room-${room.id}`, title: roomLabel(room, language), detail: say(`Rooms, ${floorName(id)} floor`, `الغرف، الدور ${floorName(id)}`), go: go(room.id) })), () => open ? onOpen('rooms') : props.onFloor(id), `rooms-${id}`));
    if (open ? props.groupsChanged : stableText(floor.draftColorGroups ?? null) !== stableText(floor.publishedColorGroups ?? null))
      waiting.push({ key: `colours-${id}`, title: say('Colour groups', 'مجموعات الألوان'), detail: say(`Map colours, ${floorName(id)} floor`, `ألوان الخريطة، الدور ${floorName(id)}`), go: () => open ? onOpen('colours') : props.onFloor(id) });
  }
  if (props.kioskUnsaved || kiosk && stableText(kiosk.draft) !== stableText(kiosk.published)) waiting.push({ key: 'kiosk', title: say('Kiosk settings', 'إعدادات الكشك'), detail: say('Kiosk', 'الكشك'), go: () => onOpen('kiosk') });
  const unsaved = !!venue?.unsaved || props.roomsUnsaved || props.kioskUnsaved;

  return <div className="studio home" data-testid="home-page" data-page="home" dir={language === 'ar' ? 'rtl' : 'ltr'} lang={language}>
    <ul className="home-actions" aria-label={say('Tasks', 'المهام')}>{actions(venue, today, say).filter(action => pages.has(action.page)).map(({ page, icon: Icon, title, detail }) => <li key={page}>
      <button type="button" className="home-action" data-testid={`home-go-${page}`} onClick={() => onOpen(page)}><Icon aria-hidden="true" /><b>{title}</b><span>{detail}</span></button>
    </li>)}</ul>
    <div className="home-lists">
      <Lines testid="home-attention" title={say('Needs you', 'يحتاج إليك')} lines={attention}>
        {state === 'loading' ? <p className="st-help">{say('Checking the other floors…', 'يجري فحص الطوابق الأخرى…')}</p>
          : state === 'failed' ? <p className="st-warn" role="status">{say('Not everything could be checked. Reload the page.', 'تعذّر فحص كل شيء. أعد تحميل الصفحة.')}</p>
            : !attention.length && <p className="st-help">{say('Nothing needs you right now.', 'لا شيء يحتاج إليك الآن.')}</p>}
      </Lines>
      <Lines testid="home-unpublished" title={say('Not published yet', 'لم يُنشر بعد')} lines={waiting}>
        {unsaved && <p className="st-warn">{say('Some changes are not saved yet.', 'بعض التغييرات لم تُحفظ بعد.')}</p>}
        {!waiting.length && state === 'done' && !unsaved && <p className="st-help">{say('Everything is published.', 'كل شيء منشور.')}</p>}
      </Lines>
    </div>
  </div>;
}

const PAGE_NAMES: Partial<Record<CmsTabId, [string, string]>> = {
  shops: ['Shops', 'المحلات'], offers: ['Offers', 'العروض'], ads: ['Ads', 'الإعلانات'], points: ['Points', 'النقاط'], categories: ['Categories', 'الفئات'], venue: ['Settings', 'الإعدادات'],
};

/** The usual next actions, in the order of the approved drawing, each with a fact about now. */
function actions(venue: VenueCms | null, today: string, say: (en: string, ar: string) => string) {
  const published = venue?.published;
  const showing = published ? (() => { const blocks = blocksOf(published.places, venue.rooms); return published.offers.filter(offer => offerPhase(offer, today) === 'live' && !offerBlock(offer, published.roomTags, blocks.get(offer.roomId))).length; })() : 0;
  const closed = venue?.closures.length ?? 0;
  const ads = published && (published.settings.adsEnabled || published.settings.adsOnPhones) ? published.ads.filter(ad => ad.active).length : 0;
  return [
    { page: 'shops', icon: Store, title: say('Edit a shop', 'تعديل محل'), detail: say('Name, logo, pictures', 'الاسم والشعار والصور') },
    { page: 'offers', icon: Tag, title: say('Add an offer', 'إضافة عرض'), detail: !showing ? say('No offer is showing', 'لا يظهر أي عرض') : say(showing === 1 ? '1 offer is showing' : `${showing} offers are showing`, showing === 1 ? 'يظهر عرض واحد' : `العروض الظاهرة: ${showing}`) },
    { page: 'closures', icon: TrafficCone, title: say('Close something', 'إغلاق مكان'), detail: !closed ? say('Nothing is closed', 'لا يوجد شيء مغلق') : say(`${closed} closed now`, `المغلق الآن: ${closed}`) },
    { page: 'ads', icon: Megaphone, title: say('Change the ads', 'تغيير الإعلانات'), detail: !ads ? say('No ad is playing', 'لا يُعرض أي إعلان') : say(ads === 1 ? '1 ad is playing' : `${ads} ads are playing`, ads === 1 ? 'يُعرض إعلان واحد' : `الإعلانات المعروضة: ${ads}`) },
    { page: 'rooms', icon: DoorOpen, title: say('Edit a room', 'تعديل غرفة'), detail: say('Text and pictures', 'النص والصور') },
    { page: 'points', icon: MapPin, title: say('Exits, ATMs, toilets', 'المخارج والصرافات ودورات المياه'), detail: say('Where they are on the map', 'أماكنها على الخريطة') },
    { page: 'reports', icon: ChartColumn, title: say('See the numbers', 'عرض الأرقام'), detail: say('What visitors searched for', 'ما بحث عنه الزوار') },
    { page: 'venue', icon: Settings, title: say('Settings', 'الإعدادات'), detail: say('Web address, time zone, language', 'عنوان الويب والمنطقة الزمنية واللغة') },
  ] as const;
}

function Lines({ title, lines, testid, children }: { title: string; lines: Line[]; testid: string; children?: ReactNode }) {
  return <section className="home-list" data-testid={testid} aria-label={title}>
    <h3>{title}</h3>{children}
    {lines.length > 0 && <ul>{lines.map(line => <li key={line.key}><button type="button" className="home-line" data-testid={`home-line-${line.key}`} onClick={line.go}>
      <span><b dir="auto">{line.title}</b>{line.detail && <small>{line.detail}</small>}</span><ChevronRight aria-hidden="true" />
    </button></li>)}</ul>}
  </section>;
}

