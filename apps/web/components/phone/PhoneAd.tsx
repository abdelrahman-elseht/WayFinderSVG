'use client';
// Owns: the one small ad on a phone (T309, P3): a still picture that can be closed, never while a route, a search or a card is open. Its code and picture load only when staff
// have switched phone ads on, after the map is ready, and not at all for a visitor who asked the browser to save data.
// Does not own: the ads and their switch (lib/venue) or when the sheet has room for it (PhoneSheet.tsx).
import { useState } from 'react';
import { X } from 'lucide-react';
import type { Language } from '@wayfinding/map-engine';
import type { VenueAd } from '../../lib/venue';
import { p } from './strings';
import { usePageSource } from '../venue/page-source';

const CLOSED = 'wayfinding.ad.closed';
const wasClosed = () => { try { return window.sessionStorage.getItem(CLOSED) === '1'; } catch { return false; } };
/** A video costs the visitor data, so it takes part only through its still picture. */
export const phonePictures = (ads: readonly VenueAd[]) => ads.flatMap(ad => { const src = ad.kind === 'image' ? ad.url : ad.poster; return src ? [{ id: ad.id, name: ad.name, src }] : []; });

export default function PhoneAd({ ads, language }: { ads: readonly VenueAd[]; language: Language }) {
  const preview = !!usePageSource();
  const [closed, setClosed] = useState(() => wasClosed() || !!(navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData);
  // One per page, chosen by the clock, so every ad gets its turn without counting anybody.
  const [pick] = useState(() => { const pictures = phonePictures(ads); return pictures[Math.floor(Date.now() / 60_000) % Math.max(1, pictures.length)]; });
  const [failed, setFailed] = useState(false);
  if (closed || failed || !pick) return null;
  return <div className="ph-ad" role="complementary" aria-label={p(language, 'ad')} data-testid="phone-ad"><small>{p(language, 'ad')}</small><img src={pick.src} alt={pick.name} decoding="async" fetchPriority="low" onError={() => setFailed(true)} />
    <button type="button" className="ph-icon" aria-label={p(language, 'closeAd')} onClick={() => { setClosed(true); try { if (!preview) window.sessionStorage.setItem(CLOSED, '1'); } catch { /* closed for this page only */ } }}><X aria-hidden="true" /></button></div>;
}
