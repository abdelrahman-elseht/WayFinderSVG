// Owns: the empty venue and the public view of a published one. Client safe and small: the visitor page loads it.
import type { PublicClosure, PublicVenue, VenueClosure, VenueData } from './types';
import { DEFAULT_ROOM_TAGS, DEFAULT_VENUE_SETTINGS } from './defaults';

export function emptyVenue(): VenueData {
  return { settings: { ...DEFAULT_VENUE_SETTINGS, offersLabel: { ...DEFAULT_VENUE_SETTINGS.offersLabel } }, points: [], retiredPointIds: [], places: [], roomTags: structuredClone(DEFAULT_ROOM_TAGS) as VenueData['roomTags'], ads: [], offers: [] };
}
const NO_CLOSURES: PublicClosure[] = [];
/** What visitors may see. Inactive points and ads, and offers of a shop whose switch is off, never leave the server. Days are the page's work: the answer would change at midnight. */
export function publicVenue(published: VenueData, closures: readonly VenueClosure[] = []): PublicVenue {
  const { retiredPointIds: _retired, ...data } = published;
  return {
    ...data, points: data.points.filter(point => point.active && point.link), ads: data.ads.filter(ad => ad.active), offers: data.offers.filter(offer => data.roomTags[offer.roomId]?.offers),
    closures: closures.length ? closures.map(({ expectedEnd: _end, createdAt: _created, ...closure }) => closure as PublicClosure) : NO_CLOSURES,
  };
}
/** The venue before anyone has published one: the app as it was. */
export const EMPTY_PUBLIC_VENUE: PublicVenue = publicVenue(emptyVenue());
