'use client';
// Owns: which day it is in the venue (`YYYY-MM-DD` in its time zone), by the server's clock: a screen's own clock can be wrong (feature 8, D110). It moves on at midnight with nobody there.
// The server's time comes with the page and then from the Date header of each venue answer; in between the device counts on from it.
// Does not own: asking the server (VenueProvider.tsx) or what a day decides (lib/live-offers.ts).
import { useCallback, useEffect, useRef, useState } from 'react';
import { dayIn } from '../../lib/venue/days';

const LOOK_MS = 20_000;
export function useVenueDay(timeZone: string, serverTime: number | undefined): { today: string; setServerTime: (time: number) => void } {
  const [today, setToday] = useState(() => dayIn(timeZone, new Date(serverTime ?? Date.now())));
  /** Server time minus device time. */
  const ahead = useRef(0); const zone = useRef(timeZone); zone.current = timeZone;
  const look = useCallback(() => setToday(dayIn(zone.current, new Date(Date.now() + ahead.current))), []);
  const setServerTime = useCallback((time: number) => { ahead.current = time - Date.now(); look(); }, [look]);
  useEffect(() => { if (serverTime !== undefined) setServerTime(serverTime); }, [serverTime, setServerTime]);
  useEffect(() => { look(); const timer = setInterval(look, LOOK_MS); return () => clearInterval(timer); }, [timeZone, look]);
  return { today, setServerTime };
}
