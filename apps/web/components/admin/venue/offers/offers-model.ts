// Owns: pure edits and groups of the Offers tab. Tests: tests/unit/live-offers.test.ts
import { offerPhase, type OfferPhase } from '../../../../lib/live-offers';
import type { RoomTag, VenueOffer } from '../../../../lib/venue';

export const PHASES: readonly OfferPhase[] = ['live', 'coming', 'ended'];
export function byPhase(offers: readonly VenueOffer[], today: string): Record<OfferPhase, VenueOffer[]> {
  const groups: Record<OfferPhase, VenueOffer[]> = { live: [], coming: [], ended: [] };
  for (const offer of offers) groups[offerPhase(offer, today)].push(offer);
  return groups;
}
/** Swaps an offer with its neighbour in its own group: visitors see one group at a time, so only that order means anything. */
export function moveOffer(offers: VenueOffer[], id: string, by: -1 | 1, today: string): VenueOffer[] {
  const offer = offers.find(item => item.id === id);
  if (!offer) return offers;
  const group = byPhase(offers, today)[offerPhase(offer, today)]; const other = group[group.indexOf(offer) + by];
  return other ? offers.map(item => item === offer ? other : item === other ? offer : item) : offers;
}
/** `day` moved by whole days. */
export const addDays = (day: string, days: number) => new Date(Date.parse(`${day}T00:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10);
/** The shop's switch (S14). Off is stored as no entry, so a block nobody touched and one switched off read the same. */
export function withOffersAllowed(tags: Record<string, RoomTag>, roomId: string, allowed: boolean): Record<string, RoomTag> {
  if (!!tags[roomId]?.offers === allowed && (allowed || tags[roomId]?.offers === undefined)) return tags;
  const { [roomId]: old, ...rest } = tags; const { offers: _old, ...tag } = old ?? {};
  const next: RoomTag = allowed ? { ...tag, offers: true } : tag;
  return Object.keys(next).length ? { ...rest, [roomId]: next } : rest;
}
