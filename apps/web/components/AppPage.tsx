// Owns: the server side of every visitor address: it loads the published floors, venue and settings once and renders the app with them. `/` (app/page.tsx), and the scanned
// addresses `/q/<point>` and `/r` (feature 3), which pass `entryFor` to say where the page opens.
import { createMapRegistry } from '@wayfinding/map-engine';
import floor from '@data/buildings/B03/GF.json';
import graph from '@data/buildings/B03/GF.graph.json';
import content from '@content/B03/GF.json';
import firstFloor from '@data/buildings/B03/01.json';
import firstGraph from '@data/buildings/B03/01.graph.json';
import firstContent from '@content/B03/01.json';
import secondFloor from '@data/buildings/B03/02.json';
import secondGraph from '@data/buildings/B03/02.graph.json';
import secondContent from '@content/B03/02.json';
import { preload } from 'react-dom';
import { WayfindingApp } from './WayfindingApp';
import { VenueProvider } from './venue/VenueProvider';
import { publishedFloorBundles } from '../lib/published-floors';
import { venueResponse } from '../lib/venue-response';
import { screenIdFrom, screenPoint } from '../lib/page-role';
import { publishedSettings } from '../lib/kiosk-settings-store';
import { publicFloorDirectories, publicMapBundle } from '../lib/public-navigation-bundle';
import { applyPlacesToDirectory } from '../lib/apply-places';
import type { PhoneEntry } from '../lib/phone-entry';
import type { ComponentType, ComponentProps } from 'react';
import type { KioskSettings } from '../lib/kiosk-settings-store';
import type { VenueResponse } from '../lib/venue';
import type { PublicVenue } from '../lib/venue';
import type { FloorBundle } from '@wayfinding/map-engine';

const diagnosticMode = process.env.NODE_ENV === 'development'
  && process.env.WAYFINDING_GRAPH_MODE === 'navigation-v2-diagnostic';
// The diagnostic graph is a development-only artifact: import it only when that mode is active.
let registryPromise: ReturnType<typeof loadRegistry> | undefined;
async function loadRegistry() {
  const groundGraph = diagnosticMode
    ? (await import('../../../artifacts/navigation-v2/GF.v2.graph.diagnostic.json')).default
    : graph;
  return createMapRegistry([
    // Admin publications can retain geometry findings for inspection.
    // Keep structural validation, but let this explicitly loaded runtime bundle
    // render so those edits can be inspected in the public app.
    { floorData: floor, graph: groundGraph, contents: content, allowUnsafeGeometry: true },
    { floorData: firstFloor, graph: firstGraph, contents: firstContent, allowUnsafeGeometry: true },
    { floorData: secondFloor, graph: secondGraph, contents: secondContent },
  ]);
}
export type EntryData = { venue: PublicVenue; buildingId: string; rooms: ReturnType<typeof publicFloorDirectories>['directories'][number]['rooms'] };
/** What the app is drawn from: the published data, or for the CMS preview the drafts (lib/preview-data.ts, D169). */
export type AppSource = {
  load: () => Promise<{ floorBundles: FloorBundle[]; settings: KioskSettings; venue: VenueResponse }>;
  /** Draws the app in place of the usual provider, so it can be told where to fetch from. */
  Shell: ComponentType<{ venue: VenueResponse; serverTime: number; app: ComponentProps<typeof WayfindingApp> }>;
};
export async function AppPage({ params, entryFor, source }: { params: { floor?: string | string[]; screen?: string | string[] }; entryFor?: (data: EntryData) => PhoneEntry; source?: AppSource }) {
  const buildingId = process.env.WAYFINDING_BUILDING_ID ?? floor.building.id;
  const registry = await (registryPromise ??= loadRegistry());
  const kioskId = process.env.WAYFINDING_KIOSK_ID || undefined;
  if (kioskId) {
    const kiosk = registry.getKiosk(kioskId);
    if (!kiosk || kiosk.buildingId !== buildingId) throw new Error(`Kiosk ${kioskId} is not registered in building ${buildingId}`);
  }
  const diagnosticGround = diagnosticMode ? (contents: FloorBundle['contents']): FloorBundle => ({ ...registry.getFloor(buildingId, 'GF')!, contents }) : undefined;
  const loaded = source ? await source.load() : null;
  const [floorBundles, settings] = loaded ? [loaded.floorBundles, loaded.settings] : await Promise.all([publishedFloorBundles(diagnosticGround), publishedSettings()]);
  const venue = loaded ? loaded.venue : await venueResponse({ bundles: floorBundles, settings });
  // Memoised on the identity of the validated bundles, so it is rebuilt only when a floor revision changes.
  const { publicFloorBundles, directories } = publicFloorDirectories(floorBundles);
  const entry = entryFor?.({ venue: venue.venue, buildingId, rooms: directories.flatMap(directory => applyPlacesToDirectory(directory, venue.venue.places).rooms) });
  const placed = screenPoint(venue.venue, screenIdFrom(params.screen));
  const homeFloorId = entry?.floorId ?? placed?.floorId ?? process.env.WAYFINDING_FLOOR_ID ?? floor.floor.id;
  const asked = typeof params.floor === 'string' && !entry?.destinationId /* the route decides */ ? params.floor : undefined;
  // A scanned code never ends in an error page, so an odd `?floor=` behind it is ignored. Elsewhere it is a wrong set-up and says so, as before.
  const floorId = asked !== undefined && (!entry || registry.getFloor(buildingId, asked)) ? asked : homeFloorId;
  const bundle = registry.getFloor(buildingId, floorId);
  if (!bundle) throw new Error(`Unregistered kiosk floor: ${buildingId}/${floorId}`);
  // A route needs the paths of both its floors: ask for them with the page itself instead of after its scripts have run (T303).
  if (entry?.destinationId) for (const id of new Set([floorId, entry.destinationFloorId])) {
    const revision = directories.find(item => item.floor.id === id)?.revision;
    if (revision) preload(`/api/navigation/${id}?revision=${encodeURIComponent(revision)}`, { as: 'fetch', crossOrigin: 'anonymous' });
  }
  const initialBundle = publicMapBundle(floorBundles.find(item => item.floorData.floor.id === floorId) ?? bundle);
  const initialRevision = directories.find(item => item.floor.id === floorId)?.revision;
  const app: ComponentProps<typeof WayfindingApp> = { entry, floorBundle: initialBundle, initialGraphLoaded: false, floorDirectories: directories, initialRevision, floorOptions: publicFloorBundles.map(item => item.floorData.floor), configuredKioskId: kioskId, homeFloorId, settings };
  if (source) return <source.Shell venue={venue} serverTime={Date.now()} app={app} />;
  return <>
    {diagnosticMode && <aside role="status" data-testid="navigation-v2-diagnostic-banner" style={{
      position: 'fixed', top: 8, left: 8, zIndex: 10000, padding: '8px 12px',
      background: '#fff3cd', color: '#422006', border: '2px solid #b45309', fontWeight: 700,
    }}>DEVELOPMENT TEST ONLY | Navigation V2 diagnostic candidate | G-39 and G-40 have no incident edges</aside>}
    <VenueProvider initial={venue} serverTime={Date.now()}><WayfindingApp {...app} /></VenueProvider>
  </>;
}
