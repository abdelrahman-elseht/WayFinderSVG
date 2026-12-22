// Owns: what the venue file holds before anyone changes it: the default settings and the B03 room tags. Client safe.
import roomTags from './default-room-tags.json';
import type { RoomTag, VenueSettings } from './types';

export const DEFAULT_VENUE_SETTINGS: Readonly<VenueSettings> = Object.freeze({
  idleSeconds: 20, defaultLanguage: 'en', adsEnabled: true, adsOnPhones: false, publicBaseUrl: null, timeZone: 'Africa/Cairo', offersLabel: Object.freeze({ en: 'Offers', ar: 'العروض' }),
});
/** From the room names in data/buildings/B03. "exit" is a way out for visitors, not an evacuation route (P6). A JSON file, so the demo command (scripts/demo) can read it too. */
export const DEFAULT_ROOM_TAGS = roomTags as Readonly<Record<string, RoomTag>>;
