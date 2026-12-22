// Owns: which offers visitors see now (T902, D110), and why one does not show. Pure: the page, its marks and the CMS list ask the same functions.
// Does not own: which day it is (components/venue/useVenueDay.ts, lib/venue/days.ts), the records and their rules (lib/venue/offers.ts) or the route to the shop.
// Tests: tests/unit/live-offers.test.ts
import type { Localized, Room } from '@wayfinding/map-engine';
import { destinationBlock, type DestinationBlock } from './destination-block';
import type { RoomTag, VenueOffer } from './venue';

export type OfferPhase = 'live' | 'coming' | 'ended';
/** By its days alone, both included. `today` is the venue's day (`YYYY-MM-DD`), never the device's. */
export const offerPhase = ({ firstDay, lastDay }: Pick<VenueOffer, 'firstDay' | 'lastDay'>, today: string): OfferPhase => today < firstDay ? 'coming' : today > lastDay ? 'ended' : 'live';

/** `not-allowed`: the shop's switch is off (S14). `no-block`: the block is not in the building any more. The others: nobody can be sent there (D092). */
export type OfferBlock = 'not-allowed' | 'no-block' | DestinationBlock;
type OfferRoom = Pick<Room, 'id'> & Partial<Pick<Room, 'place' | 'availability'>>;
export function offerBlock(offer: Pick<VenueOffer, 'roomId'>, tags: Readonly<Record<string, RoomTag>>, room: OfferRoom | undefined): OfferBlock | null {
  if (!tags[offer.roomId]?.offers) return 'not-allowed';
  return room ? destinationBlock(room) : 'no-block';
}

/** The offers to show, in the mall's order. `rooms` are the public rooms with the CMS shops applied (lib/apply-places.ts). */
export function liveOffers<R extends OfferRoom>(offers: readonly VenueOffer[], today: string, tags: Readonly<Record<string, RoomTag>>, rooms: readonly R[]): { offer: VenueOffer; room: R }[] {
  return offers.flatMap(offer => {
    if (offerPhase(offer, today) !== 'live') return [];
    const room = rooms.find(item => item.id === offer.roomId);
    return room && !offerBlock(offer, tags, room) ? [{ offer, room }] : [];
  });
}

/** A text typed in one language only shows in both. */
export const offerText = (text: Localized, language: keyof Localized): string => text[language].trim() || text[language === 'ar' ? 'en' : 'ar'].trim();
