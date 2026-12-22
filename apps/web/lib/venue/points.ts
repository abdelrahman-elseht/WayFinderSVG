// Owns: rules of `points` and `retiredPointIds` in the venue file (feature 2). Client safe. Contract: docs/DATA_CONTRACTS.md "Venue file".
// Does not own: working out `link` (a publish step, see publish-steps.ts) or using points in routes.
import type { VenuePoint } from './types';
import { FACILITIES, LIMITS, RECORD_ID, SCREEN_ID, type Checker } from './check';

const KEYS = ['id', 'floorId', 'point', 'link', 'name', 'facility', 'qr', 'screenId', 'active'];

export function checkRetiredPointIds(value: unknown, check: Checker): string[] {
  const seen = new Set<string>();
  return check.list(value, LIMITS.retired).map(item => check.id(item, RECORD_ID, seen));
}

export function checkPoints(value: unknown, retired: readonly string[], check: Checker): VenuePoint[] {
  const seen = new Set<string>(); const screens = new Set<string>(); const gone = new Set(retired); const out: VenuePoint[] = [];
  for (const item of check.list(value, LIMITS.points)) {
    const source = check.record(item, KEYS);
    if (!source) continue;
    const id = check.id(source.id, RECORD_ID, seen);
    if (gone.has(id)) check.fail('This id belonged to a deleted point and may be printed on a sticker', id, 'id');
    const active = check.bool(source.active, id, 'active');
    let link: VenuePoint['link'] = null;
    if (source.link !== null) {
      const raw = check.record(source.link, ['edgeId', 'at'], id);
      if (raw) link = { edgeId: check.text(raw.edgeId, 200, id, 'link'), at: check.point(raw.at, id, 'link') };
    } else if (active && check.ctx.mode === 'published') check.fail('This point cannot be reached from the walking path. Move it closer to a corridor.', id, 'point');
    const point: VenuePoint = {
      id, floorId: check.floor(source.floorId, id), point: check.point(source.point, id, 'point'), link,
      name: check.localized(source.name, LIMITS.name, 'both', id, 'name'), qr: check.bool(source.qr, id, 'qr'), active,
    };
    if (source.facility !== undefined) point.facility = check.oneOf(source.facility, FACILITIES, 'info', id, 'facility');
    if (source.screenId !== undefined) {
      const screenId = typeof source.screenId === 'string' ? source.screenId : '';
      if (!SCREEN_ID.test(screenId)) check.fail('screenId may hold small letters, digits and dashes', id, 'screenId');
      else if (screens.has(screenId)) check.fail(`Screen ${screenId} is already on another point`, id, 'screenId');
      screens.add(screenId); point.screenId = screenId;
    }
    out.push(point);
  }
  return out;
}
