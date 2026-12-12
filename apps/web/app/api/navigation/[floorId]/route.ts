import { createMapRegistry, type FloorBundle } from '@wayfinding/map-engine';
import { promisify } from 'node:util';
import { gzip } from 'node:zlib';
import floor from '@data/buildings/B03/GF.json';
import graph from '@data/buildings/B03/GF.graph.json';
import content from '@content/B03/GF.json';
import firstFloor from '@data/buildings/B03/01.json';
import firstGraph from '@data/buildings/B03/01.graph.json';
import firstContent from '@content/B03/01.json';
import secondFloor from '@data/buildings/B03/02.json';
import secondGraph from '@data/buildings/B03/02.graph.json';
import secondContent from '@content/B03/02.json';
import { publishedContent } from '../../../../lib/content-store';
import { publishedNavigation } from '../../../../lib/navigation-store';
import { publicNavigationBundle, publicNavigationRevision } from '../../../../lib/public-navigation-bundle';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const diagnosticMode = process.env.NODE_ENV === 'development'
  && process.env.WAYFINDING_GRAPH_MODE === 'navigation-v2-diagnostic';
// The diagnostic graph is a development-only artifact: import it only when that mode is active.
async function diagnosticBundle(contents: FloorBundle["contents"]): Promise<FloorBundle> {
  const diagnosticGraph = (await import('../../../../../../artifacts/navigation-v2/GF.v2.graph.diagnostic.json')).default;
  const registry = createMapRegistry([
    { floorData: floor, graph: diagnosticGraph, contents: content, allowUnsafeGeometry: true },
    { floorData: firstFloor, graph: firstGraph, contents: firstContent, allowUnsafeGeometry: true },
    { floorData: secondFloor, graph: secondGraph, contents: secondContent },
  ]);
  return { ...registry.getFloor(floor.building.id, 'GF')!, contents };
}

type FloorId = 'GF' | '01' | '02';
const compress = promisify(gzip);
const compressedBodies = new WeakMap<FloorBundle, Promise<Uint8Array<ArrayBuffer>>>();

function isFloorId(value: string): value is FloorId {
  return value === 'GF' || value === '01' || value === '02';
}

function headers(revision: string, immutable: boolean) {
  return {
    'Cache-Control': immutable ? 'public, max-age=31536000, immutable' : 'no-store',
    ETag: `W/"${revision}"`,
    Vary: 'Accept-Encoding',
  };
}

function acceptsGzip(request: Request): boolean {
  const encodings = request.headers.get('accept-encoding')?.split(',') ?? [];
  const options = new Map(encodings.map(encoding => {
    const [name, ...parameters] = encoding.toLowerCase().trim().split(';');
    const quality = parameters.map(parameter => parameter.trim()).find(parameter => parameter.startsWith('q='));
    return [name.trim(), quality === undefined ? 1 : Number(quality.slice(2))];
  }));
  return (options.get('gzip') ?? options.get('*') ?? 0) > 0;
}

export async function GET(request: Request, context: { params: Promise<{ floorId: string }> }) {
  const { floorId } = await context.params;
  if (!isFloorId(floorId)) return Response.json({ error: 'Unknown floor' }, { status: 404, headers: { 'Cache-Control': 'no-store' } });
  const ground = floorId === 'GF';
  const selectedFloor = ground ? floor : floorId === '01' ? firstFloor : secondFloor;
  const selectedGraph = ground ? graph : floorId === '01' ? firstGraph : secondGraph;
  const selectedContent = floorId === '02' ? secondContent : await publishedContent(floorId).catch(() => ground ? content : firstContent);
  const bundle: FloorBundle = ground && diagnosticMode
    ? await diagnosticBundle(selectedContent)
    : await publishedNavigation(floorId, selectedFloor, selectedGraph, selectedContent);
  const publicBundle = publicNavigationBundle(bundle);
  const revision = publicNavigationRevision(publicBundle);
  const requestedRevision = new URL(request.url).searchParams.get('revision');
  const changed = requestedRevision !== null && requestedRevision !== revision;
  const response = { status: changed ? 409 : 200, headers: headers(revision, requestedRevision === revision) };
  if (!acceptsGzip(request)) return Response.json({ revision, bundle: publicBundle }, response);
  let compressed = compressedBodies.get(publicBundle);
  if (!compressed) {
    compressed = compress(JSON.stringify({ revision, bundle: publicBundle })).then(body => new Uint8Array(body));
    compressedBodies.set(publicBundle, compressed);
    void compressed.catch(() => compressedBodies.delete(publicBundle));
  }
  return new Response(await compressed, {
    ...response,
    headers: { ...response.headers, 'Content-Type': 'application/json', 'Content-Encoding': 'gzip' },
  });
}
