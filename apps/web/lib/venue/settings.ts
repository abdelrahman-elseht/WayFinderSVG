// Owns: defaults and rules of `settings` in the venue file. Client safe. Contract: docs/DATA_CONTRACTS.md "Venue file".
import type { VenueSettings } from './types';
import type { Checker } from './check';

export const IDLE_SECONDS_MIN = 10;
export const IDLE_SECONDS_MAX = 120;
export const DEFAULT_VENUE_SETTINGS: Readonly<VenueSettings> = Object.freeze({
  idleSeconds: 20, defaultLanguage: 'en', adsEnabled: true, adsOnPhones: false, publicBaseUrl: null, timeZone: 'Africa/Cairo', offersLabel: Object.freeze({ en: 'Offers', ar: 'العروض' }),
});
const KEYS = Object.keys(DEFAULT_VENUE_SETTINGS);

export function isTimeZone(value: unknown): value is string {
  if (typeof value !== 'string' || !value || value.length > 60) return false;
  try { new Intl.DateTimeFormat('en', { timeZone: value }); return true; } catch { return false; }
}
/** An `https://` origin only: printed codes add their own path. */
export function isPublicBaseUrl(value: string): boolean {
  try { const url = new URL(value); return url.protocol === 'https:' && url.origin === value && value.length <= 200; } catch { return false; }
}

export function checkSettings(value: unknown, check: Checker): VenueSettings {
  const source = check.record(value, KEYS);
  if (!source) return { ...DEFAULT_VENUE_SETTINGS };
  const url = source.publicBaseUrl;
  if (url !== null && (typeof url !== 'string' || !isPublicBaseUrl(url))) check.fail('publicBaseUrl must look like https://maps.example.com, with nothing after the domain', undefined, 'publicBaseUrl');
  if (!isTimeZone(source.timeZone)) check.fail('timeZone must be a zone name such as Africa/Cairo', undefined, 'timeZone');
  return {
    idleSeconds: check.whole(source.idleSeconds, IDLE_SECONDS_MIN, IDLE_SECONDS_MAX, DEFAULT_VENUE_SETTINGS.idleSeconds, undefined, 'idleSeconds'),
    defaultLanguage: check.oneOf(source.defaultLanguage, ['en', 'ar'] as const, 'en', undefined, 'defaultLanguage'),
    adsEnabled: check.bool(source.adsEnabled, undefined, 'adsEnabled'),
    adsOnPhones: check.bool(source.adsOnPhones, undefined, 'adsOnPhones'),
    publicBaseUrl: typeof url === 'string' ? url : null,
    timeZone: isTimeZone(source.timeZone) ? source.timeZone : DEFAULT_VENUE_SETTINGS.timeZone,
    offersLabel: check.localized(source.offersLabel, 30, 'both', undefined, 'offersLabel'),
  };
}
