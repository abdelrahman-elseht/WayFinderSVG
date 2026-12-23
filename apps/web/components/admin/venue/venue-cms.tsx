'use client';
// Owns: the one draft that all venue tabs edit: loading it, "unsaved" and "unpublished" state, Save draft, Publish, and the problems the server reports.
// Does not own: what a tab shows (tabs/*), the rules (lib/venue) or the routes (app/api/admin/venue). Decision D064.
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import type { Floor, Room, RoomContent } from '@wayfinding/map-engine';
import { stableText, type VenueData, type VenueFloorId, type VenueProblem, type VenueSection } from '../../../lib/venue';
import type { VenueAdminState } from '../../../lib/venue-admin';
import type { CurationRoomInfo } from '../../../lib/low-reach-room-ids';
import { Bi } from '../CmsFields';
import { useLeaveGuard } from '../leave-guard';

export type VenueRooms = Record<VenueFloorId, CurationRoomInfo[]>;
/** What a place's small picture is made from, of every floor: the outlines of the drawing and the published pictures of the rooms. */
export type PlaceDrawing = { rooms: Partial<Record<VenueFloorId, (Pick<Room, 'id' | 'category' | 'polygon' | 'centroid' | 'contentRef'> & Partial<Room>)[]>>; contents: (Pick<RoomContent, 'id' | 'image' | 'media'> & Partial<RoomContent>)[]; floors?: Partial<Record<VenueFloorId, Floor>> };
export type VenueCms = {
  /** The draft being edited, with changes that are not saved yet. */
  draft: VenueData;
  /** What visitors have now. */
  published: VenueData;
  closures: VenueAdminState['closures'];
  /** Every public block of the building, for pickers and names. */
  rooms: VenueRooms;
  drawing?: PlaceDrawing;
  screens: VenueAdminState['screens'];
  /** Server time of the last answer, and since when the server has been listening. */
  now: number;
  listeningSince: number;
  /** The admin password is under the recommended 12 characters. */
  passwordIsShort: boolean;
  /** Changes one section: `edit('ads', ads => [...ads, ad])`. */
  edit: <K extends VenueSection>(section: K, update: (current: VenueData[K]) => VenueData[K]) => void;
  save: () => Promise<boolean>;
  publish: () => Promise<boolean>;
  /** Takes a newer server state for everything except the draft being edited, for example after a closure was changed by its own route. */
  accept: (state: VenueAdminState) => void;
  busy: boolean;
  /** Edits the server does not have yet. */
  unsaved: boolean;
  /** The draft differs from what visitors have. */
  unpublished: boolean;
  /** From the last save or publish. Cleared by the next one. */
  problems: VenueProblem[];
  status: string;
  error: string;
};

const Context = createContext<VenueCms | null>(null);
export function useVenueCms(): VenueCms {
  const value = useContext(Context);
  if (!value) throw new Error('useVenueCms needs a VenueCmsProvider');
  return value;
}
/** For the studio shell, which also runs without venue data. */
export const useOptionalVenueCms = () => useContext(Context);

export const VENUE_CHANNEL = 'wayfinding-navigation-publication';

export function VenueCmsProvider({ initial, rooms, drawing, children }: { initial: VenueAdminState; rooms: VenueRooms; drawing?: PlaceDrawing; children: ReactNode }) {
  const [server, setServer] = useState(initial);
  const [draft, setDraft] = useState(initial.draft);
  const [busy, setBusy] = useState(false);
  const [problems, setProblems] = useState<VenueProblem[]>([]);
  const [status, setStatus] = useState('');
  const [error, setError] = useState('');
  const draftRef = useRef(draft); draftRef.current = draft;
  const revision = useRef(initial.revision); const busyRef = useRef(false);

  const draftText = useMemo(() => stableText(draft), [draft]);
  const savedText = useMemo(() => stableText(server.draft), [server.draft]);
  const publishedText = useMemo(() => stableText(server.published), [server.published]);
  const unsaved = draftText !== savedText;

  const edit = useCallback(<K extends VenueSection>(section: K, update: (current: VenueData[K]) => VenueData[K]) => {
    setDraft(current => { const next = update(current[section]); return next === current[section] ? current : { ...current, [section]: next }; });
  }, []);
  const accept = useCallback((state: VenueAdminState) => {
    // The draft on the server moved under us only if the revision differs: then the next save must still be refused, so the old revision is kept.
    setServer(current => ({ ...current, closures: state.closures, closuresRevision: state.closuresRevision, screens: state.screens, now: state.now, listeningSince: state.listeningSince }));
  }, []);
  const submit = useCallback(async (action: 'save' | 'publish') => {
    if (busyRef.current) return false;
    busyRef.current = true; setBusy(true); setError(''); setProblems([]); setStatus(action === 'publish' ? 'Publishing… / جارٍ النشر…' : 'Saving draft… / جارٍ حفظ المسودة…');
    const sent = draftRef.current;
    try {
      const response = await fetch('/api/admin/venue', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-CMS-Editor': '1' }, body: JSON.stringify({ action, draft: sent, revision: revision.current }) });
      const result = await response.json() as VenueAdminState & { error?: string; problems?: VenueProblem[] };
      if (!response.ok || result.error) { setProblems(result.problems ?? []); throw new Error(result.error || `Request failed (${response.status})`); }
      revision.current = result.revision; setServer(result);
      // Publishing can fill things in (the path link of a point). Take the server's copy unless staff typed on while it was sent.
      if (draftRef.current === sent) setDraft(result.draft);
      if (action === 'publish' && typeof BroadcastChannel !== 'undefined') { const channel = new BroadcastChannel(VENUE_CHANNEL); channel.postMessage({ venue: true }); channel.close(); }
      setStatus(action === 'publish' ? 'Published. Screens update within 5 minutes, when nobody is using them. / تم النشر. تتحدّث الشاشات خلال 5 دقائق وهي غير مستخدمة.' : 'Draft saved. Visitors see no change yet. / حُفظت المسودة. لا يرى الزوار أي تغيير بعد.');
      return true;
    } catch (reason) {
      setStatus('Nothing was changed. / لم يتغير شيء.'); setError(reason instanceof Error ? reason.message : String(reason));
      return false;
    } finally { busyRef.current = false; setBusy(false); }
  }, []);
  const save = useCallback(() => submit('save'), [submit]); const publish = useCallback(() => submit('publish'), [submit]);
  useLeaveGuard(unsaved);

  // A refused save or publish is remembered until the next one, so a missing category name stops being reported once both names are written.
  const standing = useMemo(() => {
    const named = new Set((draft.categories ?? []).flatMap(category => [category, ...category.groups]).filter(node => node.name.en.trim() && node.name.ar.trim()).map(node => node.id));
    const rest = problems.filter(problem => !(problem.section === 'categories' && problem.field === 'name' && problem.id && named.has(problem.id)));
    return rest.length === problems.length ? problems : rest;
  }, [draft.categories, problems]);
  const settled = problems.length > 0 && !standing.length;

  const value = useMemo<VenueCms>(() => ({
    draft, published: server.published, closures: server.closures, rooms, drawing, screens: server.screens, now: server.now, listeningSince: server.listeningSince, passwordIsShort: server.passwordIsShort,
    edit, save, publish, accept, busy, unsaved, unpublished: draftText !== publishedText, problems: standing, status: settled ? '' : status, error: settled ? '' : error,
  }), [draft, server, rooms, drawing, edit, save, publish, accept, busy, unsaved, draftText, publishedText, standing, settled, status, error]);
  return <Context.Provider value={value}>{children}</Context.Provider>;
}

/** Save draft and Publish for all venue tabs. Takes the place of the room content buttons in the studio bar while a venue tab is open. */
export function VenueActions({ hold }: { /** True when the studio holds the save back (CmsEditor.tsx says why). */ hold?: () => boolean }) {
  const { save, publish, busy, unsaved, unpublished } = useVenueCms();
  return <>
    <button type="button" disabled={busy || !unsaved} onClick={() => { if (!hold?.()) void save(); }} data-testid="venue-save"><Bi en="Save draft" ar="حفظ المسودة" /></button>
    <button type="button" disabled={busy || !unpublished} className="cms-publish" onClick={() => { if (!hold?.()) void publish(); }} data-testid="venue-publish"><Bi en="Publish" ar="نشر" /></button>
  </>;
}
export function VenueStatus() {
  const { status, unsaved, unpublished } = useVenueCms();
  return <>
    <div className="cms-status" role="status" aria-live="polite" data-testid="venue-status">{status}</div>
    {unsaved ? <span className="cms-unsaved" data-testid="venue-unsaved"><i className="cms-dot" aria-hidden="true" /><Bi en="Unsaved changes" ar="تغييرات غير محفوظة" /></span>
      : unpublished && <span className="cms-unsaved" data-testid="venue-unpublished"><i className="cms-dot" aria-hidden="true" /><Bi en="Unpublished changes" ar="تغييرات غير منشورة" /></span>}
  </>;
}
