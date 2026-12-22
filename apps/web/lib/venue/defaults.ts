// Owns: what the venue file holds before anyone changes it: the default settings and the B03 room tags. Client safe.
import type { RoomTag, VenueSettings } from './types';

export const DEFAULT_VENUE_SETTINGS: Readonly<VenueSettings> = Object.freeze({
  idleSeconds: 20, defaultLanguage: 'en', adsEnabled: true, adsOnPhones: false, publicBaseUrl: null, timeZone: 'Africa/Cairo', offersLabel: Object.freeze({ en: 'Offers', ar: 'العروض' }),
});
/** From the room names in data/buildings/B03. "exit" is a way out for visitors, not an evacuation route (P6). */
export const DEFAULT_ROOM_TAGS: Readonly<Record<string, RoomTag>> = {
  'B03-GF-G-01': { facility: 'exit' }, 'B03-GF-G-22': { facility: 'security' }, 'B03-GF-G-27': { facility: 'info' },
  'B03-GF-G-33': { facility: 'prayer' }, 'B03-01-F-39': { facility: 'prayer' },
  'B03-GF-G-12': { facility: 'toilet-women' }, 'B03-GF-G-41': { facility: 'toilet-women' }, 'B03-01-F-23': { facility: 'toilet-women' }, 'B03-01-F-48': { facility: 'toilet-women' }, 'B03-02-S-06': { facility: 'toilet-women' },
  'B03-GF-G-13': { facility: 'toilet-men' }, 'B03-GF-G-42': { facility: 'toilet-men' }, 'B03-01-F-24': { facility: 'toilet-men' }, 'B03-01-F-44': { facility: 'toilet-men' }, 'B03-02-S-07': { facility: 'toilet-men' },
};
