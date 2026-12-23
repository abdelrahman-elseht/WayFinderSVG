// Owns: the body of GET /api/venue: the public venue plus the revisions that tell a page something else changed, and the build id. Server only.
// Contract: docs/DATA_CONTRACTS.md "Venue file". Does not own: HTTP headers (app/api/venue/route.ts).
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import type { FloorBundle } from '@wayfinding/map-engine';
import { publishedSettings, type KioskSettings } from './kiosk-settings-store';
import { publicFloorDirectories } from './public-navigation-bundle';
import { publishedFloorBundles } from './published-floors';
import { reachablePoints } from './venue-points';
import { draftVenue, publishedVenue } from './venue-store';
import type { VenueFloorId, VenueResponse } from './venue';

let build: string | undefined;
/** The id `next build` wrote. Read once: a running server serves one build. `dev` when there is none, so development never reloads by itself. */
export function buildId(): string {
  if (build !== undefined) return build;
  const dist = process.env.NEXT_DIST_DIR || '.next';
  if (process.env.NODE_ENV === 'production') {
    for (const base of [path.join(process.cwd(), 'apps', 'web'), process.cwd()]) {
      try { build = readFileSync(/* turbopackIgnore: true */ path.join(base, dist, 'BUILD_ID'), 'utf8').trim(); return build; } catch { /* next place */ }
    }
  }
  return build = 'dev';
}

type Rest = Omit<VenueResponse, 'revision' | 'venue'> & { bundles: FloorBundle[] };
function describeRest(bundles: FloorBundle[], settings: KioskSettings): Rest {
  const floors = Object.fromEntries(publicFloorDirectories(bundles).directories.map(item => [item.floor.id, item.revision])) as Record<VenueFloorId, string>;
  return { bundles, build: buildId(), floors, kioskSettings: createHash('sha256').update(JSON.stringify(settings)).digest('hex') };
}

const REUSE_MS = 2000;
let recent: { at: number; value: Promise<Rest> } | null = null;
/** Many pages can ask in the same second; the floors are looked at once for all of them. */
function revisions(): Promise<Rest> {
  const now = Date.now();
  if (recent && now - recent.at < REUSE_MS && now >= recent.at) return recent.value;
  const value = (async () => {
    const [bundles, settings] = await Promise.all([publishedFloorBundles(), publishedSettings()]);
    return describeRest(bundles, settings);
  })();
  const mine = { at: now, value };
  recent = mine;
  value.catch(() => { if (recent === mine) recent = null; });
  return value;
}

/** The venue itself is never reused: a closure must show in the very next answer. The page passes the floors and settings it renders, so both agree. */
export async function venueResponse(rendered?: { bundles: FloorBundle[]; settings: KioskSettings }): Promise<VenueResponse> {
  const [published, { bundles, ...rest }] = await Promise.all([publishedVenue(), rendered ? describeRest(rendered.bundles, rendered.settings) : revisions()]);
  // Points are checked against the paths published now; a change there is also a change of `floors`, so pages hear of it.
  const points = reachablePoints(published.venue.points, bundles);
  return { revision: published.revision, ...rest, venue: points === published.venue.points ? published.venue : { ...published.venue, points } };
}
/** The same body from the drafts, for the CMS preview (D169). Nothing of it is kept or shared with the published answers. */
export async function draftVenueResponse(bundles: FloorBundle[], settings: KioskSettings): Promise<VenueResponse> {
  const { venue, revision } = await draftVenue();
  const { bundles: _bundles, ...rest } = describeRest(bundles, settings);
  return { revision, ...rest, venue: { ...venue, points: reachablePoints(venue.points, bundles) } };
}
export const venueEtag = (body: VenueResponse): string =>
  `"${createHash('sha256').update([body.revision, body.build, body.kioskSettings, ...Object.values(body.floors)].join('|')).digest('hex').slice(0, 32)}"`;
