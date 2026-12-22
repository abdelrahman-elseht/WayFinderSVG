// Owns: rules of `closures` in the venue file (feature 7). They have no draft: ../venue-store.ts updateClosures() changes them at once.
// Client safe. Contract: docs/DATA_CONTRACTS.md "Venue file". Does not own: closing edges in a route graph.
import type { Point } from '@wayfinding/map-engine';
import type { VenueClosure } from './types';
import { LIMITS, RECORD_ID, type Checker } from './check';

const BASE = ['id', 'kind', 'reason', 'expectedEnd', 'createdAt'];

export function checkClosures(value: unknown, check: Checker): VenueClosure[] {
  const seen = new Set<string>(); const closed = new Set<string>(); const out: VenueClosure[] = [];
  for (const item of check.list(value, LIMITS.closures)) {
    const kind = (item as { kind?: unknown } | null)?.kind;
    const source = check.record(item, kind === 'corridor' ? [...BASE, 'floorId', 'area'] : [...BASE, 'transitionId']);
    if (!source) continue;
    const id = check.id(source.id, RECORD_ID, seen);
    const createdAt = check.text(source.createdAt, 40, id, 'createdAt');
    if (!Number.isFinite(Date.parse(createdAt))) check.fail('createdAt must be a time', id, 'createdAt');
    const base = { id, reason: check.localized(source.reason, 120, 'both', id, 'reason'), expectedEnd: check.day(source.expectedEnd, id, 'expectedEnd'), createdAt };
    if (kind === 'corridor') {
      const area: Point[] = (Array.isArray(source.area) ? source.area : []).map(point => check.point(point, id, 'area'));
      if (area.length < 3 || area.length > 40) check.fail('Draw an area with 3 to 40 corners', id, 'area');
      out.push({ ...base, kind, floorId: check.floor(source.floorId, id), area });
    } else {
      const transitionId = check.text(source.transitionId, 80, id, 'transitionId');
      if (!transitionId) check.fail('Choose a lift or an escalator', id, 'transitionId');
      else if (closed.has(transitionId)) check.fail('It is already closed', id, 'transitionId');
      closed.add(transitionId);
      out.push({ ...base, kind: check.oneOf(kind, ['lift', 'escalator'] as const, 'lift', id, 'kind'), transitionId });
    }
  }
  return out;
}
