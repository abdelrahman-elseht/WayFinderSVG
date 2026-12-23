import { createHash } from 'node:crypto';
import { mkdir, readFile, stat } from 'node:fs/promises';
import path from 'node:path';
import { acquireLock, writeFileAtomic } from './atomic-file';
import type { ColorGroup, RoomContent } from '@wayfinding/map-engine';
import { presentationColor, validateColorGroups, validateFloorBundle, withCover } from '@wayfinding/map-engine';
import floor from '@data/buildings/B03/GF.json';
import graph from '@data/buildings/B03/GF.graph.json';
import firstFloor from '@data/buildings/B03/01.json';
import firstGraph from '@data/buildings/B03/01.graph.json';
import secondFloor from '@data/buildings/B03/02.json';
import secondGraph from '@data/buildings/B03/02.graph.json';

/** Every floor the CMS edits, in building order. */
export const CMS_FLOOR_IDS = ['GF', '01', '02'] as const;
export type CmsFloorId = (typeof CMS_FLOOR_IDS)[number];
export type ContentStoreState = {
  floorId?: CmsFloorId;
  draft: RoomContent[];
  published: RoomContent[];
  draftColorGroups?: ColorGroup[];
  publishedColorGroups?: ColorGroup[];
};

export class StaleContentRevisionError extends Error {
  constructor() { super('Content changed since it was loaded. Reload before saving.'); }
}

const bundles = {
  GF: { floor, graph, canonical: () => import('@content/B03/GF.json') },
  '01': { floor: firstFloor, graph: firstGraph, canonical: () => import('@content/B03/01.json') },
  '02': { floor: secondFloor, graph: secondGraph, canonical: () => import('@content/B03/02.json') },
} as const;

type ContentCacheEntry = {
  stamp: string;
  state: Required<ContentStoreState>;
  published: RoomContent[];
};
const contentCache = new Map<string, ContentCacheEntry>();
const canonicalCache = new Map<CmsFloorId, RoomContent[]>();
const validatedCanonicalCache = new Map<CmsFloorId, RoomContent[]>();
// No store file yet: the canonical content is both draft and published. Normalising it validates the whole floor bundle twice,
// so the result is kept per floor (keyed on the canonical array, which is itself cached) and callers get a clone.
const absentStateCache = new Map<CmsFloorId, { base: RoomContent[]; state: Required<ContentStoreState> }>();

export function isCmsFloorId(value: unknown): value is CmsFloorId {
  return (CMS_FLOOR_IDS as readonly unknown[]).includes(value);
}

/** The drawing data and graph behind a CMS floor: what the CMS page and the content API validate against. */
export function cmsFloorSource(floorId: CmsFloorId) {
  const { floor: floorData, graph: floorGraph } = bundles[floorId];
  return { floor: floorData, graph: floorGraph };
}

function storePath(floorId: CmsFloorId = 'GF') {
  if (process.env.WAYFINDING_CONTENT_STORE) {
    const configured = path.resolve(process.env.WAYFINDING_CONTENT_STORE);
    // One file per floor: GF keeps the configured name, the others add their id (`store.json.01`, `store.json.02`).
    return floorId === 'GF' ? configured : `${configured}.${floorId}`;
  }
  return path.join(process.cwd(), '.data', 'content-overrides', `B03-${floorId}.json`);
}

async function canonical(floorId: CmsFloorId): Promise<RoomContent[]> {
  const cached = canonicalCache.get(floorId);
  if (cached) return cached;
  const value = (await bundles[floorId].canonical()).default as RoomContent[];
  canonicalCache.set(floorId, value);
  return value;
}

async function validatedCanonical(floorId: CmsFloorId): Promise<RoomContent[]> {
  const cached = validatedCanonicalCache.get(floorId);
  if (cached) return cached;
  const value = assertContent(await canonical(floorId), floorId);
  validatedCanonicalCache.set(floorId, value);
  return value;
}

function assertContent(value: unknown, floorId: CmsFloorId): RoomContent[] {
  validateFloorBundle(bundles[floorId].floor, bundles[floorId].graph, value, { allowUnsafeGeometry: true });
  return value as RoomContent[];
}

export function contentRevision(state: ContentStoreState, floorId: CmsFloorId = state.floorId ?? 'GF'): string {
  return createHash('sha256').update(JSON.stringify({
    floorId,
    draft: state.draft, published: state.published,
    draftColorGroups: state.draftColorGroups ?? [],
    publishedColorGroups: state.publishedColorGroups ?? [],
  })).digest('hex');
}

function normalizeState(value: ContentStoreState, floorId: CmsFloorId): Required<ContentStoreState> {
  if (value.floorId !== undefined && value.floorId !== floorId) throw new Error('Content store floor does not match requested floor');
  if (!value || !Array.isArray(value.draft) || !Array.isArray(value.published)) throw new Error('Content store must contain draft and published arrays');
  // A list of pictures keeps the old single `image` as its first picture (media.ts); content without a list is untouched.
  const draft = assertContent(value.draft, floorId).map(withCover);
  const published = assertContent(value.published, floorId).map(withCover);
  return {
    floorId,
    draft, published,
    draftColorGroups: validateColorGroups(value.draftColorGroups === undefined ? [] : value.draftColorGroups, draft),
    publishedColorGroups: validateColorGroups(value.publishedColorGroups === undefined ? [] : value.publishedColorGroups, published),
  };
}

export async function readContentState(floorId: CmsFloorId = 'GF'): Promise<Required<ContentStoreState>> {
  const base = await validatedCanonical(floorId);
  const target = storePath(floorId);
  try {
    const metadata = await stat(target, { bigint: true });
    const stamp = `${metadata.dev}:${metadata.ino}:${metadata.mtimeNs}:${metadata.ctimeNs}:${metadata.size}`;
    const cached = contentCache.get(target);
    if (cached?.stamp === stamp) return structuredClone(cached.state);
    const value = JSON.parse(await readFile(target, 'utf8')) as Partial<ContentStoreState>;
    if (!value || !Array.isArray(value.draft) || !Array.isArray(value.published)) {
      throw new Error('Content store must contain draft and published arrays');
    }
    const state = normalizeState(value as ContentStoreState, floorId);
    const published = resolvePublished(state);
    contentCache.set(target, { stamp, state, published });
    return structuredClone(state);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') {
      contentCache.delete(target);
      let absent = absentStateCache.get(floorId);
      if (absent?.base !== base) {
        absent = { base, state: normalizeState({ floorId, draft: base, published: base }, floorId) };
        absentStateCache.set(floorId, absent);
      }
      return structuredClone(absent.state);
    }
    throw error;
  }
}

function withGroupColours(items: RoomContent[], groups: ColorGroup[]): RoomContent[] {
  return items.map(item => {
    const color = presentationColor(item, groups);
    return color ? { ...item, presentation: { ...item.presentation, blockColor: color } } : item;
  });
}
const resolvePublished = (state: Required<ContentStoreState>) => withGroupColours(state.published, state.publishedColorGroups);

/** The saved draft as visitors would get it: for the CMS preview only (D169). Admin routes and pages must be the only callers. */
export async function draftContent(floorId: CmsFloorId = 'GF'): Promise<RoomContent[]> {
  const state = await readContentState(floorId);
  return withGroupColours(state.draft, state.draftColorGroups);
}

export async function writeContentState(
  state: ContentStoreState,
  expectedRevision: string,
  floorId: CmsFloorId = state.floorId ?? 'GF',
): Promise<string> {
  if (state.floorId !== floorId) throw new Error('Submission floor does not match store floor');
  const next = normalizeState(state, floorId);
  const target = storePath(floorId);
  await mkdir(path.dirname(target), { recursive: true });
  const release = await acquireLock(`${target}.lock`, 'content store');
  try {
    let current: ContentStoreState;
    try {
      const parsed = JSON.parse(await readFile(target, 'utf8')) as Partial<ContentStoreState>;
      if (!Array.isArray(parsed.draft) || !Array.isArray(parsed.published)) throw new Error('Malformed content store');
      current = normalizeState(parsed as ContentStoreState, floorId);
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
      const base = assertContent(await canonical(floorId), floorId);
      current = { floorId, draft: base, published: base };
    }
    if (current.floorId !== floorId || contentRevision(current, floorId) !== expectedRevision) throw new StaleContentRevisionError();
    await writeFileAtomic(target, `${JSON.stringify(next, null, 2)}\n`);
    return contentRevision(next, floorId);
  } finally {
    await release();
  }
}

export async function publishedContent(floorId: CmsFloorId = 'GF'): Promise<RoomContent[]> {
  const state = await readContentState(floorId);
  const target = storePath(floorId);
  const cached = contentCache.get(target);
  if (cached) return structuredClone(cached.published);
  return resolvePublished(state);
}
