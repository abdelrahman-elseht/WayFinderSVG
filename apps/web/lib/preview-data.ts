// Owns: the unpublished data behind the CMS preview (D169): draft room content and colour groups of all floors, the venue draft as Publish would send it, the draft
// kiosk settings, the real closures, and map path graphs that are not saved yet. Server only; every caller must have checked the admin sign-in.
import type { FloorBundle } from '@wayfinding/map-engine';
import { publicFloorDirectories, publicMapBundle } from './public-navigation-bundle';
import { draftFloorBundles, type PreviewPaths } from './published-floors';
import { readSettingsState } from './kiosk-settings-store';
import { draftVenueResponse } from './venue-response';

export type PreviewGraphs = Partial<Record<'GF' | '01' | '02', PreviewPaths>>;

/** Throws when a draft cannot be read or a graph is not valid: the preview then says so and shows nothing. */
export async function previewData(graphs?: PreviewGraphs) {
  const [floorBundles, { draft: settings }] = await Promise.all([draftFloorBundles(graphs), readSettingsState()]);
  return { floorBundles, settings, venue: await draftVenueResponse(floorBundles, settings) };
}

/** What the preview page puts in place of its props, and each floor's full bundle, when graphs were handed over. */
export function previewPayload({ floorBundles, settings, venue }: { floorBundles: FloorBundle[] } & Omit<Awaited<ReturnType<typeof previewData>>, 'floorBundles'>) {
  const { publicFloorBundles, directories } = publicFloorDirectories(floorBundles);
  return {
    venue, settings, directories,
    floors: Object.fromEntries(publicFloorBundles.map((bundle, index) => [bundle.floorData.floor.id, { revision: directories[index].revision, bundle }])),
    maps: Object.fromEntries(floorBundles.map(bundle => [bundle.floorData.floor.id, publicMapBundle(bundle)])),
  };
}
export type PreviewPayload = ReturnType<typeof previewPayload>;
