// Owns: small shared checks for the venue validators: they collect problems instead of throwing, so the CMS can show all of them at once.
// Client safe. Does not own: the rules of any section (settings.ts, points.ts, places.ts, ads.ts, offers.ts, categories.ts, closures.ts, room-tags.ts).
import type { Localized, Point, VideoSource } from '@wayfinding/map-engine';
import type { VenueFloorId, VenueProblem } from './types';
import { VENUE_FLOORS } from './ids';
export { FACILITIES, VENUE_FLOORS } from './ids';

export const LIMITS = { points: 300, retired: 2000, places: 400, ads: 60, offers: 200, categories: 40, groups: 30, categoryPlaces: 700, closures: 60, name: 80, text: 1200 } as const;

/** `published` is stricter: what visitors get must be complete, a draft may be half done. */
export type CheckContext = {
  mode: 'draft' | 'published';
  /** Room ids per floor. Given on the server, where the floor data is; without it room ids are only checked for shape. */
  rooms?: Record<VenueFloorId, ReadonlySet<string>>;
};

export class Checker {
  readonly problems: VenueProblem[] = [];
  readonly section: VenueProblem['section'];
  readonly ctx: CheckContext;
  constructor(section: VenueProblem['section'], ctx: CheckContext) { this.section = section; this.ctx = ctx; }

  fail(message: string, id?: string, field?: string): void { this.problems.push({ section: this.section, ...(id ? { id } : {}), ...(field ? { field } : {}), message }); }

  /** Plain object with no keys other than `keys`; null (and a problem) otherwise. */
  record(value: unknown, keys: readonly string[], id?: string): Record<string, unknown> | null {
    if (!value || typeof value !== 'object' || Array.isArray(value)) { this.fail('Must be an object', id); return null; }
    const extra = Object.keys(value).filter(key => !keys.includes(key));
    if (extra.length) this.fail(`Unknown field: ${extra.join(', ')}`, id);
    return value as Record<string, unknown>;
  }
  list(value: unknown, max: number): unknown[] {
    if (!Array.isArray(value)) { this.fail('Must be a list'); return []; }
    if (value.length > max) this.fail(`At most ${max} entries`);
    return value;
  }
  bool(value: unknown, id: string | undefined, field: string): boolean {
    if (typeof value !== 'boolean') this.fail(`${field} must be true or false`, id, field);
    return value === true;
  }
  whole(value: unknown, min: number, max: number, fallback: number, id: string | undefined, field: string): number {
    if (typeof value === 'number' && Number.isInteger(value) && value >= min && value <= max) return value;
    this.fail(`${field} must be a whole number from ${min} to ${max}`, id, field);
    return fallback;
  }
  oneOf<T extends string>(value: unknown, options: readonly T[], fallback: T, id: string | undefined, field: string): T {
    if (options.includes(value as T)) return value as T;
    this.fail(`${field} must be one of: ${options.join(', ')}`, id, field);
    return fallback;
  }
  text(value: unknown, max: number, id: string | undefined, field: string): string {
    if (typeof value !== 'string') { this.fail(`${field} must be text`, id, field); return ''; }
    if (value.length > max) this.fail(`${field} is longer than ${max} characters`, id, field);
    return value;
  }
  /** `need`: `both` languages, `any` one of them, or `none`. Only checked for published data. */
  localized(value: unknown, max: number, need: 'both' | 'any' | 'none', id: string | undefined, field: string): Localized {
    const source = value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : {};
    const out = { en: this.text(source.en, max, id, field), ar: this.text(source.ar, max, id, field) };
    if (this.ctx.mode === 'published' && need !== 'none') {
      const filled = [out.en, out.ar].filter(item => item.trim()).length;
      if (need === 'both' ? filled < 2 : filled < 1) this.fail(need === 'both' ? `${field} is needed in English and Arabic` : `${field} is needed`, id, field);
    }
    return out;
  }
  point(value: unknown, id: string | undefined, field: string): Point {
    if (Array.isArray(value) && value.length === 2 && value.every(item => typeof item === 'number' && Number.isFinite(item))) return [value[0], value[1]];
    this.fail(`${field} must be [x, y]`, id, field);
    return [0, 0];
  }
  id(value: unknown, pattern: RegExp, seen: Set<string>): string {
    const id = typeof value === 'string' ? value : '';
    if (!pattern.test(id)) this.fail('Invalid id', id || undefined, 'id');
    else if (seen.has(id)) this.fail('This id is used twice', id, 'id');
    seen.add(id);
    return id;
  }
  /** A file uploaded through the CMS, or (photos) a picture shipped with the app. Never another site: a kiosk must work without the internet. */
  media(value: unknown, kind: 'image' | 'video', id: string | undefined, field: string): string | null {
    if (value === null) return null;
    const pattern = kind === 'image' ? /^\/(?:api\/media\/[a-f0-9]{64}|media\/[\w./-]{1,160})\.(?:jpg|png|webp|avif)$/ : /^\/api\/media\/[a-f0-9]{64}\.(?:mp4|webm)$/;
    if (typeof value === 'string' && pattern.test(value) && !value.includes('..')) return value;
    this.fail(`${field} must be a file uploaded in the CMS`, id, field);
    return null;
  }
  /** The newer-codec copies of an uploaded video. Undefined when there are none. */
  videoSources(value: unknown, id: string | undefined, field: string): VideoSource[] | undefined {
    if (value === undefined || value === null) return undefined;
    const list = Array.isArray(value) && value.length <= 3 ? value : null;
    if (!list) { this.fail(`${field} must be a list of at most 3 video files`, id, field); return undefined; }
    const out = list.flatMap(entry => {
      const item = this.record(entry, ['type', 'url'], id);
      if (!item) return [];
      const type = typeof item.type === 'string' && /^video\/(mp4|webm)(; codecs="[A-Za-z0-9., ]{1,80}")?$/.test(item.type) ? item.type : null;
      if (!type) this.fail(`${field} has no video type`, id, field);
      const url = this.media(item.url, 'video', id, field);
      return type && url ? [{ type, url }] : [];
    });
    return out.length ? out : undefined;
  }
  floor(value: unknown, id: string | undefined): VenueFloorId { return this.oneOf(value, VENUE_FLOORS, 'GF', id, 'floorId'); }
  /** Checks the room exists (on `floorId` when given). */
  room(value: unknown, floorId: VenueFloorId | null, id: string | undefined): string {
    const roomId = typeof value === 'string' ? value : '';
    const rooms = this.ctx.rooms;
    const known = rooms ? (floorId ? rooms[floorId].has(roomId) : VENUE_FLOORS.some(floor => rooms[floor].has(roomId))) : /^[\w-]{1,60}$/.test(roomId);
    if (!known) this.fail(`No such block: ${roomId || '(empty)'}`, id, 'roomId');
    return roomId;
  }
  day(value: unknown, id: string | undefined, field: string): string {
    if (isDay(value)) return value;
    this.fail(`${field} must be a date`, id, field);
    return typeof value === 'string' ? value : '';
  }
}

export function isDay(value: unknown): value is string {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const time = Date.parse(`${value}T00:00:00Z`);
  return Number.isFinite(time) && new Date(time).toISOString().startsWith(value);
}
export { newId, RECORD_ID, SCREEN_ID } from './ids';
