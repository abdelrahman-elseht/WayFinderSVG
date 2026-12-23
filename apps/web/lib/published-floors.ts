// Owns: the three published floors as the public app uses them (validated bundles, public bundles, directories with revisions), for the page and for GET /api/venue. Server only.
// Does not own: validation and caching of one floor (navigation-store.ts, content-store.ts) or the public shapes (public-navigation-bundle.ts).
import type { FloorBundle } from '@wayfinding/map-engine';
import floor from '@data/buildings/B03/GF.json';
import graph from '@data/buildings/B03/GF.graph.json';
import content from '@content/B03/GF.json';
import firstFloor from '@data/buildings/B03/01.json';
import firstGraph from '@data/buildings/B03/01.graph.json';
import firstContent from '@content/B03/01.json';
import secondFloor from '@data/buildings/B03/02.json';
import secondGraph from '@data/buildings/B03/02.graph.json';
import secondContent from '@content/B03/02.json';
import { draftContent, publishedContent } from './content-store';
import { publishedNavigation } from './navigation-store';

const FLOORS = ['GF', '01', '02'] as const;
/** `diagnosticGround` replaces the ground floor in the development-only diagnostic mode. */
export function publishedFloorBundles(diagnosticGround?: (contents: FloorBundle['contents']) => FloorBundle): Promise<FloorBundle[]> {
  return Promise.all(FLOORS.map(async id => {
    if (id === '02') return publishedNavigation(id, secondFloor, secondGraph, await publishedContent(id).catch(() => secondContent));
    const ground = id === 'GF';
    const contents = await publishedContent(id).catch(() => ground ? content : firstContent) as FloorBundle['contents'];
    if (ground && diagnosticGround) return diagnosticGround(contents);
    return publishedNavigation(id, ground ? floor : firstFloor, ground ? graph : firstGraph, contents);
  }));
}

/** Map paths of one floor that are not saved yet: what Publish would store. */
export type PreviewPaths = { graph: unknown; floorData?: unknown };

/** The unpublished floors for the CMS preview (D169): draft room content, and `graphs` (map paths not saved yet) in place of a floor's own.
 * A draft that cannot be read throws; it never falls back to what is published. */
export function draftFloorBundles(graphs: Partial<Record<(typeof FLOORS)[number], PreviewPaths>> = {}): Promise<FloorBundle[]> {
  const sources = { GF: [floor, graph], '01': [firstFloor, firstGraph], '02': [secondFloor, secondGraph] } as const;
  return Promise.all(FLOORS.map(async id => publishedNavigation(id, sources[id][0], sources[id][1], await draftContent(id), { graph: graphs[id]?.graph, floorData: graphs[id]?.floorData })));
}
