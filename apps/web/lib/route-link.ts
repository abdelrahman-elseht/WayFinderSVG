// Owns: the addresses inside QR codes (feature 3): `/r?f=&t=&v=&a=&l=` for a whole route and `/q/<pointId>` for a fixed "you are here" code. Writing and reading. Client safe, pure.
// The route is in the address itself; nothing is stored on the server. Reading trusts nothing: whether an id exists is decided by phone-entry.ts against the published lists.
// Printed codes hold `/q/<pointId>` for years: never change that shape. Contract: docs/mall/phone-qr.md.
// Tests: tests/unit/route-link.test.ts
import type { Language } from '@wayfinding/map-engine';
import { RECORD_ID } from './venue/ids';

export type RouteLink = {
  /** Room id or `point:<id>`. */
  start: string; destination: string;
  /** Which lift or escalator, for a route between floors. */
  via: string | null;
  accessibleOnly: boolean; language: Language;
};
/** What an address said, field by field. null = missing or not even shaped like an id. */
export type ReadRouteLink = { start: string | null; destination: string | null; via: string | null; accessibleOnly: boolean; language: Language | null };
type Params = Record<string, string | string[] | undefined>;

const PLACE_ID = /^(?:point:)?[A-Za-z0-9][A-Za-z0-9-]{0,79}$/;
const idIn = (value: string | string[] | undefined): string | null => typeof value === 'string' && PLACE_ID.test(value) ? value : null;

export function routeLinkPath(link: RouteLink): string {
  // A colon may stand in a query as it is; escaping it would only make the code denser.
  const fields = [`f=${link.start}`, `t=${link.destination}`, ...(link.via ? [`v=${link.via}`] : []), ...(link.accessibleOnly ? ['a=1'] : []), `l=${link.language}`];
  return `/r?${fields.join('&')}`;
}
export function readRouteLink(params: Params): ReadRouteLink {
  const via = idIn(params.v);
  return { start: idIn(params.f), destination: idIn(params.t), via: via?.startsWith('point:') ? null : via, accessibleOnly: params.a === '1', language: params.l === 'ar' || params.l === 'en' ? params.l : null };
}

export const pointLinkPath = (pointId: string): string => `/q/${pointId}`;
export const readPointId = (value: string): string | null => RECORD_ID.test(value) ? value : null;
