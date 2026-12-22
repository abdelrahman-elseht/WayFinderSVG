'use client';
// Owns: the small mark on a shop that has an offer now (feature 8, rule 6), in every list and on the card. It carries the tab's own name, so NAID's says "Events".
// Does not own: which shops have one (lib/live-offers.ts; WayfindingApp.tsx provides them).
import { createContext, useContext } from 'react';
import { Tag } from 'lucide-react';
import './offers.css';

export interface OfferMarks { label: string; roomIds: ReadonlySet<string> }
export const NO_OFFER_MARKS: OfferMarks = { label: '', roomIds: new Set() };
const Context = createContext<OfferMarks>(NO_OFFER_MARKS);
export const OfferMarksProvider = Context.Provider;
/** The mark's words for one place, or empty. */
export function useOfferLabel(): (roomId: string) => string { const { label, roomIds } = useContext(Context); return roomId => roomIds.has(roomId) ? label : ''; }
export function OfferMark({ roomId }: { roomId: string }) {
  const label = useOfferLabel()(roomId);
  return label ? <> <span className="offer-mark" data-testid="offer-mark"><Tag aria-hidden="true" />{label}</span></> : null;
}
