import { createMapRegistry, type FloorBundle } from '@wayfinding/map-engine';
import { promisify } from 'node:util';
import { brotliCompress, constants, gzip } from 'node:zlib';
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
const gzipBody = promisify(gzip);
const brotliBody = promisify(brotliCompress);
type Encoding = 'br' | 'gzip';
type EncodedBodies = Partial<Record<Encoding, Promise<Uint8Array<ArrayBuffer>>>> & { brotliReady?: boolean };
// One encoded body per published bundle and encoding. Brotli at quality 11 is about a quarter smaller than gzip on these payloads but
// takes a second or two per floor, so it is built once in the background (D058): until it is ready, a visitor gets the gzip body at once.
const encodedBodies = new WeakMap<FloorBundle, EncodedBodies>();

function encodedBody(bundle: FloorBundle, revision: string, encoding: Encoding): Promise<Uint8Array<ArrayBuffer>> {
  let bodies = encodedBodies.get(bundle);
  if (!bodies) { bodies = {}; encodedBodies.set(bundle, bodies); }
  const cached = bodies[encoding];
  if (cached) return cached;
  const json = Buffer.from(JSON.stringify({ revision, bundle }));
  const body = (encoding === 'br'
    ? brotliBody(json, { params: { [constants.BROTLI_PARAM_QUALITY]: 11, [constants.BROTLI_PARAM_MODE]: constants.BROTLI_MODE_TEXT, [constants.BROTLI_PARAM_SIZE_HINT]: json.length } })
    : gzipBody(json)).then(result => new Uint8Array(result));
  bodies[encoding] = body;
  const owner = bodies;
  body.then(() => { if (encoding === 'br') owner.brotliReady = true; }, () => { delete owner[encoding]; });
  return body;
}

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

function acceptedEncodings(request: Request): Record<Encoding, boolean> {
  const encodings = request.headers.get('accept-encoding')?.split(',') ?? [];
  const options = new Map(encodings.map(encoding => {
    const [name, ...parameters] = encoding.toLowerCase().trim().split(';');
    const quality = parameters.map(parameter => parameter.trim()).find(parameter => parameter.startsWith('q='));
    return [name.trim(), quality === undefined ? 1 : Number(quality.slice(2))];
  }));
  const accepts = (name: Encoding) => (options.get(name) ?? options.get('*') ?? 0) > 0;
  return { br: accepts('br'), gzip: accepts('gzip') };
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
  const accepts = acceptedEncodings(request);
  let encoding: Encoding | null = accepts.gzip ? 'gzip' : null;
  if (accepts.br) {
    const brotli = encodedBody(publicBundle, revision, 'br');
    if (encodedBodies.get(publicBundle)?.brotliReady || !accepts.gzip) { await brotli; encoding = 'br'; }
  }
  if (!encoding) return Response.json({ revision, bundle: publicBundle }, response);
  return new Response(await encodedBody(publicBundle, revision, encoding), {
    ...response,
    headers: { ...response.headers, 'Content-Type': 'application/json', 'Content-Encoding': encoding },
  });
}
