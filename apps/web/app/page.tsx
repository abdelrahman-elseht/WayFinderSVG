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
import { WayfindingApp } from '../components/WayfindingApp';
import { VenueProvider } from '../components/venue/VenueProvider';
import { publishedFloorBundles } from '../lib/published-floors';
import { venueResponse } from '../lib/venue-response';
import { publishedVenue } from '../lib/venue-store';
import { screenIdFrom, screenPoint } from '../lib/page-role';
import { publishedSettings } from '../lib/kiosk-settings-store';
import { publicFloorDirectories, publicMapBundle } from '../lib/public-navigation-bundle';
import type { FloorBundle } from '@wayfinding/map-engine';

export const dynamic = 'force-dynamic';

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
export default async function Page({ searchParams }: { searchParams: Promise<{ floor?: string; screen?: string | string[] }> }) {
  const buildingId = process.env.WAYFINDING_BUILDING_ID ?? floor.building.id;
  const params = await searchParams;
  const placed = screenPoint((await publishedVenue()).venue, screenIdFrom(params.screen));
  const homeFloorId = placed?.floorId ?? process.env.WAYFINDING_FLOOR_ID ?? floor.floor.id;
  const floorId = params.floor ?? homeFloorId;
  const registry = await (registryPromise ??= loadRegistry());
  const bundle = registry.getFloor(buildingId, floorId);
  if (!bundle) throw new Error(`Unregistered kiosk floor: ${buildingId}/${floorId}`);
  const kioskId = process.env.WAYFINDING_KIOSK_ID || undefined;
  if (kioskId) {
    const kiosk = registry.getKiosk(kioskId);
    if (!kiosk || kiosk.buildingId !== buildingId) throw new Error(`Kiosk ${kioskId} is not registered in building ${buildingId}`);
  }
  const diagnosticGround = diagnosticMode ? (contents: FloorBundle['contents']): FloorBundle => ({ ...registry.getFloor(buildingId, 'GF')!, contents }) : undefined;
  const [floorBundles, settings] = await Promise.all([publishedFloorBundles(diagnosticGround), publishedSettings()]);
  const venue = await venueResponse({ bundles: floorBundles, settings });
  // Memoised on the identity of the validated bundles, so it is rebuilt only when a floor revision changes.
  const { publicFloorBundles, directories } = publicFloorDirectories(floorBundles);
  const initialBundle = publicMapBundle(floorBundles.find(item => item.floorData.floor.id === floorId) ?? bundle);
  const initialRevision = directories.find(item => item.floor.id === floorId)?.revision;
  return <>
    {diagnosticMode && <aside role="status" data-testid="navigation-v2-diagnostic-banner" style={{
      position: 'fixed', top: 8, left: 8, zIndex: 10000, padding: '8px 12px',
      background: '#fff3cd', color: '#422006', border: '2px solid #b45309', fontWeight: 700,
    }}>DEVELOPMENT TEST ONLY | Navigation V2 diagnostic candidate | G-39 and G-40 have no incident edges</aside>}
    <VenueProvider initial={venue}><WayfindingApp floorBundle={initialBundle} initialGraphLoaded={false} floorDirectories={directories} initialRevision={initialRevision} floorOptions={publicFloorBundles.map(item => item.floorData.floor)} configuredKioskId={kioskId} homeFloorId={homeFloorId} settings={settings} /></VenueProvider>
  </>;
}
