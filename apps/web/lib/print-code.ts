// Owns: whether the fixed code of a point may be printed, and its address (T422). Always judged on what is PUBLISHED: a sticker outlives any draft. Client safe, pure.
// Tests: tests/unit/print-code.test.ts
import { pointLinkPath } from './route-link';
import type { VenueData, VenuePoint } from './venue/types';

export type PrintBlock = 'no-address' | 'not-published' | 'unpublished-edit';
export type PrintableCode = { point: VenuePoint; url: string };
type Published = Pick<VenueData, 'points' | 'settings'>;

export function printableCode(pointId: string, published: Published, draft?: Pick<VenueData, 'points'>): PrintableCode | { block: PrintBlock } {
  const base = published.settings.publicBaseUrl;
  if (!base) return { block: 'no-address' };
  const point = published.points.find(item => item.id === pointId);
  if (!point?.active || !point.qr || !point.link) return { block: 'not-published' };
  // The name, floor and place are printed or stand behind the code, so an edit that is not out yet would make the sticker wrong.
  const edited = draft?.points.find(item => item.id === pointId);
  if (edited && (edited.name.en !== point.name.en || edited.name.ar !== point.name.ar || edited.floorId !== point.floorId || edited.point[0] !== point.point[0] || edited.point[1] !== point.point[1] || !edited.qr || !edited.active)) return { block: 'unpublished-edit' };
  return { point, url: base + pointLinkPath(point.id) };
}
/** Stickers that stop working when the public address changes. */
export const codesAtRisk = (published: Published, nextAddress: string | null): number =>
  published.settings.publicBaseUrl && nextAddress !== published.settings.publicBaseUrl ? published.points.filter(point => point.qr && point.active).length : 0;
