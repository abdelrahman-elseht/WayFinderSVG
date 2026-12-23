'use client';
// Owns: the published venue (settings, points, shops, ads, offers, closures) for every component of the visitor app, and keeping it current: all of it on a screen, closures on every page.
// Use it: `const { venue } = useVenue()` anywhere below; `usePageRole()` for screen or visitor. Without a provider (component tests) the venue is empty.
// Does not own: the rules of an update (lib/venue-updates.ts), the role rules (lib/page-role.ts) or the idle reset.
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
import { useRouter } from 'next/navigation';
import type { PublicVenue, VenueResponse } from '../../lib/venue';
import { EMPTY_PUBLIC_VENUE } from '../../lib/venue/public';
import { pageRole, startAddress, type PageRole } from '../../lib/page-role';
import { useVenueDay } from './useVenueDay';
import { usePageSource } from './page-source';
import { askVenue, IN_USE_CHECK_MS, MIN_GAP_MS, QUIET_BEFORE_UPDATE_MS, RETRY_WHILE_USED_MS, SCREEN_CHECK_MS, updateKind, withClosures } from '../../lib/venue-updates';

type VenueContextValue = {
  venue: PublicVenue;
  /** Changes whenever `venue` does. */
  revision: string;
  /** The day in the venue by the server's clock, `YYYY-MM-DD`. */
  today: string;
  /** Asks the server now. Closures in the answer apply at once; the rest when nobody is using the page, or at once with `force`. */
  checkNow: (force?: boolean) => Promise<void>;
  /** The app says while a visitor's choices are on screen (a destination, an open card, an option that is on). */
  setInUse: (inUse: boolean) => void;
};
const Context = createContext<VenueContextValue>({ venue: EMPTY_PUBLIC_VENUE, revision: '', today: '', checkNow: async () => {}, setInUse: () => {} });
export const useVenue = () => useContext(Context);

const never = () => () => {};
let known: { href: string; role: PageRole } | null = null;
function currentRole(): PageRole {
  const { href } = window.location;
  if (known?.href !== href) {
    const role = pageRole(window.location);
    // The same object while the role is the same: the address changes with every floor.
    known = { href, role: known && JSON.stringify(known.role) === JSON.stringify(role) ? known.role : role };
  }
  return known!.role;
}
/** null on the server and during hydration, then screen or visitor. Do nothing screen-only while it is null. */
export function usePageRole(): PageRole | null { return useSyncExternalStore<PageRole | null>(never, currentRole, () => null); }

export function VenueProvider({ initial, serverTime, children }: { initial: VenueResponse; /** When the server made this page. */ serverTime?: number; children: ReactNode }) {
  const router = useRouter(); const role = usePageRole(); const askWith = usePageSource()?.venueGet;
  const [state, setState] = useState({ initial, current: initial });
  // The server page sent a newer answer (router.refresh): it replaces whatever this page had.
  if (state.initial !== initial) setState({ initial, current: initial });
  const { today, setServerTime } = useVenueDay(state.current.venue.settings.timeZone, serverTime);
  const current = useRef(state.current); current.current = state.current;
  const inUse = useRef(false); const lastInput = useRef(0);
  const waiting = useRef<VenueResponse | null>(null); const retry = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const screenId = role?.kind === 'screen' ? role.screenId : null;

  const applyWaiting = useCallback((force = false) => {
    clearTimeout(retry.current);
    const next = waiting.current;
    if (!next) return;
    const kind = updateKind(current.current, next);
    if (kind === 'none') { waiting.current = null; return; }
    if (!force && (inUse.current || Date.now() - lastInput.current < QUIET_BEFORE_UPDATE_MS)) { retry.current = setTimeout(applyWaiting, RETRY_WHILE_USED_MS); return; }
    waiting.current = null;
    if (kind === 'reload') { window.location.replace(startAddress(window.location)); return; }
    setState(previous => ({ ...previous, current: { ...previous.current, revision: next.revision, venue: next.venue } }));
    if (kind === 'refresh') router.refresh();
  }, [router]);
  const lastAsk = useRef(0); const isScreen = role?.kind === 'screen';
  const checkNow = useCallback(async (force = false) => {
    if (!force && Date.now() - lastAsk.current < MIN_GAP_MS) return;
    lastAsk.current = Date.now();
    const next = await askVenue(screenId, askWith, setServerTime);
    if (!next) return;
    const closed = withClosures(current.current, next);
    if (closed !== current.current) { current.current = closed; setState(value => ({ ...value, current: closed })); }
    // A phone only takes the closures: its visitor reloads the page themselves, so nothing else is brought in behind their back.
    if (isScreen || force) { waiting.current = next; applyWaiting(force); }
  }, [screenId, askWith, isScreen, applyWaiting, setServerTime]);
  const setInUse = useCallback((value: boolean) => { inUse.current = value; }, []);

  useEffect(() => () => clearTimeout(retry.current), []);
  // Every page asks on the first touch after a pause and once a minute while it is in use, so nobody is led through a new closure (T807).
  useEffect(() => {
    if (!role) return;
    const input = () => { const now = Date.now(); const rested = now - lastInput.current >= QUIET_BEFORE_UPDATE_MS; lastInput.current = now; if (rested) void checkNow(); };
    const events = ['pointerdown', 'keydown', 'wheel', 'touchstart'] as const;
    for (const name of events) window.addEventListener(name, input, { passive: true, capture: true });
    const timer = setInterval(() => { if (document.visibilityState === 'visible' && (inUse.current || Date.now() - lastInput.current < IN_USE_CHECK_MS)) void checkNow(); }, IN_USE_CHECK_MS);
    const back = () => { if (document.visibilityState === 'visible') void checkNow(); };
    document.addEventListener('visibilitychange', back);
    return () => { clearInterval(timer); document.removeEventListener('visibilitychange', back); for (const name of events) window.removeEventListener(name, input, { capture: true }); };
  }, [role, checkNow]);
  useEffect(() => {
    if (!isScreen) return;
    // The first check comes soon, so the CMS lists a screen as soon as it is switched on.
    const first = setTimeout(() => void checkNow(), 5000);
    const timer = setInterval(() => void checkNow(), SCREEN_CHECK_MS);
    return () => { clearTimeout(first); clearInterval(timer); };
  }, [isScreen, checkNow]);
  // A publish in another tab of the same browser shows at once, as room content does.
  useEffect(() => {
    if (typeof BroadcastChannel === 'undefined') return;
    const channel = new BroadcastChannel('wayfinding-navigation-publication');
    channel.onmessage = event => { if (event.data?.venue) void checkNow(true); };
    return () => channel.close();
  }, [checkNow]);

  const { venue, revision } = state.current;
  const value = useMemo(() => ({ venue, revision, today, checkNow, setInUse }), [venue, revision, today, checkNow, setInUse]);
  return <Context.Provider value={value}>{children}</Context.Provider>;
}
