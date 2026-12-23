'use client';
// Owns: how the CMS closes, changes and reopens (T806): the request, the new list for every tab, telling open pages of this browser, and the venue's day.
// Does not own: the rules (lib/venue-closures.ts, on the server) or the draft, which a closure never touches (../venue-cms.tsx).
import { useCallback, useEffect, useRef, useState } from 'react';
import type { VenueAdminState } from '../../../../lib/venue-admin';
import { dayIn } from '../../../../lib/venue/days';
import { useVenueCms, VENUE_CHANNEL } from '../venue-cms';

export function useClosureActions() {
  const { accept } = useVenueCms();
  const [busy, setBusy] = useState(false); const [error, setError] = useState(''); const [status, setStatus] = useState('');
  const running = useRef(false);
  const send = useCallback(async (body: Record<string, unknown>, done: string): Promise<boolean> => {
    if (running.current) return false;
    running.current = true; setBusy(true); setError(''); setStatus('Working… / لحظة…');
    try {
      const response = await fetch('/api/admin/venue/closures', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-CMS-Editor': '1' }, body: JSON.stringify(body) });
      const result = await response.json() as VenueAdminState & { error?: string };
      if (!response.ok || result.error) throw new Error(result.error || `Request failed (${response.status})`);
      accept(result);
      if (typeof BroadcastChannel !== 'undefined') { const channel = new BroadcastChannel(VENUE_CHANNEL); channel.postMessage({ venue: true }); channel.close(); }
      setStatus(done);
      return true;
    } catch (reason) {
      setStatus('Nothing was changed. / لم يتغير شيء.'); setError(reason instanceof Error ? reason.message : String(reason));
      return false;
    } finally { running.current = false; setBusy(false); }
  }, [accept]);
  /** The member of staff moved on: the last result no longer belongs to what is shown. */
  const forget = useCallback(() => { setStatus(''); setError(''); }, []);
  return { send, busy, error, status, forget };
}

/** Today in the venue, from the server's clock, so a wrong date on the staff computer does not matter. Moves on while the page stays open. */
export function useVenueToday(): string {
  const { now, published } = useVenueCms();
  const [passed, setPassed] = useState(0);
  useEffect(() => {
    const from = performance.now(); setPassed(0);
    const timer = setInterval(() => setPassed(performance.now() - from), 60_000);
    return () => clearInterval(timer);
  }, [now]);
  return dayIn(published.settings.timeZone, new Date(now + passed));
}
