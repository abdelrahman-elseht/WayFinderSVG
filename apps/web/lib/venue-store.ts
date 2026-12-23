// Owns: reading and writing the venue file (.data/venue/B03.json, override WAYFINDING_VENUE_STORE): draft and published version under one revision, closures that take effect at once,
// locked atomic writes, and the cached public view with its revision. Server only.
// Does not own: section rules (lib/venue/*), publish steps (lib/venue/publish-steps.ts), HTTP (app/api/venue, app/api/admin/venue). Contract: docs/DATA_CONTRACTS.md "Venue file"; decision D064.
import { createHash } from 'node:crypto';
import { mkdir, readFile, stat } from 'node:fs/promises';
import path from 'node:path';
import { acquireLock, writeFileAtomic } from './atomic-file';
import { CURATION_ROOM_IDS } from './low-reach-room-ids';
import { checkVenue, checkVenueClosures, emptyVenue, publicVenue, stableText, withVenueDefaults, type CheckContext, type PublicVenue, type VenueClosure, type VenueData, type VenueProblem, type VenueState } from './venue';
import { runPublishSteps } from './venue/publish-steps';

const ROOMS: CheckContext['rooms'] = { GF: new Set(CURATION_ROOM_IDS.GF), '01': new Set(CURATION_ROOM_IDS['01']), '02': new Set(CURATION_ROOM_IDS['02']) };
const hash = (value: unknown) => createHash('sha256').update(stableText(value)).digest('hex');

export class StaleVenueRevisionError extends Error {
  constructor() { super('These settings changed since you opened them. Reload before saving.'); }
}
export class VenueProblemsError extends Error {
  readonly problems: VenueProblem[];
  constructor(problems: VenueProblem[]) { super(problems.length === 1 ? problems[0].message : `${problems.length} things need fixing: ${problems[0].message}`); this.problems = problems; }
}

export function venueStorePath(): string {
  return process.env.WAYFINDING_VENUE_STORE ? path.resolve(process.env.WAYFINDING_VENUE_STORE) : path.join(process.cwd(), '.data', 'venue', 'B03.json');
}
const emptyState = (): VenueState => ({ schemaVersion: 1, draft: emptyVenue(), published: emptyVenue(), closures: [] });

function parseState(value: unknown): VenueState {
  const source = value as Partial<VenueState> | null;
  if (!source || typeof source !== 'object' || source.schemaVersion !== 1) throw new Error('Venue store has an unknown format');
  // A stored draft may be half done, and a room can leave the drawing data later: neither may make the file unreadable, so rooms are not looked up here.
  const draft = checkVenue(withVenueDefaults(source.draft), { mode: 'draft' });
  const published = checkVenue(withVenueDefaults(source.published), { mode: 'draft' });
  const closures = checkVenueClosures(source.closures ?? [], { mode: 'draft' });
  const problems = [...draft.problems, ...published.problems, ...closures.problems];
  if (problems.length) throw new Error(`Venue store is not valid: ${problems[0].section} ${problems[0].message}`);
  return { schemaVersion: 1, draft: draft.data, published: published.data, closures: closures.closures };
}

type PublicEntry = { venue: PublicVenue; revision: string };
type CacheEntry = { stamp: string; state: VenueState; public: PublicEntry };
const cache = new Map<string, CacheEntry>();
const entry = (stamp: string, state: VenueState): CacheEntry => {
  const venue = publicVenue(state.published, state.closures);
  return { stamp, state, public: { venue, revision: hash(venue) } };
};

/** Parsed once per file version. The result is shared: never change it. */
async function load(): Promise<CacheEntry> {
  const target = venueStorePath();
  let stamp = 'none';
  try {
    const metadata = await stat(target, { bigint: true });
    stamp = `${metadata.ino}:${metadata.mtimeNs}:${metadata.size}`;
  } catch (error) { if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error; }
  const cached = cache.get(target);
  if (cached?.stamp === stamp) return cached;
  const next = entry(stamp, stamp === 'none' ? emptyState() : parseState(JSON.parse(await readFile(target, 'utf8'))));
  cache.set(target, next);
  return next;
}

/** Everything staff see, as a copy. Throws when the file is damaged, so the CMS says so. */
export async function readVenueState(): Promise<VenueState> { return structuredClone((await load()).state); }

let reported = '';
const FALLBACK = entry('fallback', emptyState()).public;
/** What visitors get. Never throws: a missing or damaged file means the app without any of these features. Shared object: never change it. */
export async function publishedVenue(): Promise<PublicEntry> {
  try { return (await load()).public; } catch (error) {
    const message = String(error);
    if (message !== reported) { reported = message; console.error(`Venue file ignored: ${message}`); }
    return FALLBACK;
  }
}

/** The draft as visitors would get it after Publish, with the real closures: for the CMS preview only (D169). Throws when the file is damaged. */
export async function draftVenue(): Promise<PublicEntry> {
  const state = await readVenueState();
  const venue = publicVenue((await runPublishSteps(state.draft)).data, state.closures);
  return { venue, revision: hash(venue) };
}

/** Covers draft and published, not closures: closing a lift never makes a colleague's open shop edit stale. */
export const venueRevision = (state: VenueState): string => hash({ draft: state.draft, published: state.published });
export const closuresRevision = (state: VenueState): string => hash(state.closures);
export const hasUnpublishedChanges = (state: VenueState): boolean => hash(state.draft) !== hash(state.published);

async function change(update: (current: VenueState) => VenueState | Promise<VenueState>): Promise<VenueState> {
  const target = venueStorePath();
  await mkdir(path.dirname(target), { recursive: true });
  const release = await acquireLock(`${target}.lock`, 'venue store');
  try {
    const next = await update(await readVenueState());
    await writeFileAtomic(target, `${JSON.stringify(next, null, 2)}\n`);
    return next;
  } finally { await release(); }
}

/** Saves the draft; visitors see no change. */
export function saveVenueDraft(value: unknown, expectedRevision: string): Promise<VenueState> {
  const { data, problems } = checkVenue(value, { mode: 'draft', rooms: ROOMS });
  if (problems.length) return Promise.reject(new VenueProblemsError(problems));
  return change(current => {
    if (venueRevision(current) !== expectedRevision) throw new StaleVenueRevisionError();
    return { ...current, draft: data };
  });
}

/** Runs the publish steps, checks strictly, then makes the same data draft and published. Closures stay as they are. */
export async function publishVenue(value: unknown, expectedRevision: string): Promise<VenueState> {
  const draft = checkVenue(value, { mode: 'draft', rooms: ROOMS });
  if (draft.problems.length) throw new VenueProblemsError(draft.problems);
  const prepared = await runPublishSteps(draft.data);
  const strict = checkVenue(prepared.data, { mode: 'published', rooms: ROOMS });
  const problems = [...prepared.problems, ...strict.problems];
  if (problems.length) throw new VenueProblemsError(problems);
  return change(current => {
    if (venueRevision(current) !== expectedRevision) throw new StaleVenueRevisionError();
    return { ...current, draft: strict.data, published: strict.data };
  });
}

/** Closes or reopens at once. `update` gets the current list, so two people closing different lifts do not undo each other. Drafts are not touched. */
export function updateClosures(update: (current: VenueClosure[]) => VenueClosure[]): Promise<VenueState> {
  return change(current => {
    const { closures, problems } = checkVenueClosures(update(structuredClone(current.closures)), { mode: 'published', rooms: ROOMS });
    if (problems.length) throw new VenueProblemsError(problems);
    return { ...current, closures };
  });
}

export type { VenueData };
