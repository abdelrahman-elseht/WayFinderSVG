// Owns: the playback inputs derived from one route result (playback parts, the step list, the voice/caption plan, the stretched parts) and a cache of
// them, plus the sliced job that fills the cache for each stairs/lift option while the transition dialog is open (D038), so choosing an option only
// reads what is already computed. The app's real path (WayfindingApp.tsx) calls `playbackFor` too, so a prepared value IS the value it would have computed.
// Does not own: the maths (route-steps.ts, components/routePlayback.ts), route results or smoothing (route-prep.ts), idle scheduling (idle-queue.ts).
// Staleness: an entry is matched on every input that changes the result (route object, graph, floor names source, partial/note flags, language, voice,
// speech rate). A different input is a miss and is computed fresh, so a result prepared for another language or another option is never shown.
import type { Language, Localized, NavigationGraph, RouteResult } from '@wayfinding/map-engine';
import { routePlaybackPlan, type RoutePlaybackPart } from '../components/routePlayback';
import type { RideResolver } from '../components/map-render/escalatorRide';
import type { LandingName } from './landing-names';
import { buildRouteSteps, planSteps, stretchParts, type RouteStep, type StepPlan } from './route-steps';

export interface PlaybackInputs {
  graph: NavigationGraph; route: RouteResult; partialRoute: boolean; destinationNote: boolean; destinationName?: Localized;
  /** Identity of whatever `floorName` reads (the floor directories): a new object means the floor names may differ. */
  namesSource: object; floorName: (floorId: string) => Localized | undefined;
  /** What each lift and escalator landing is called (landing-names.ts). Part of the cache identity. */
  landings?: ReadonlyMap<string, LandingName>;
  language: Language; voiceActive: boolean; speechRate: number;
  /** Escalator ride resolver (D048); absent (reduced motion, nothing loaded) means no ride parts. Part of the cache identity. */
  rideFor?: RideResolver;
}
export interface PreparedPlayback { baseParts: RoutePlaybackPart[]; steps: RouteStep[]; plan: StepPlan; parts: RoutePlaybackPart[] }

interface Plan { language: Language; voiceActive: boolean; speechRate: number; plan: StepPlan; parts: RoutePlaybackPart[] }
interface Entry {
  graph: NavigationGraph; partialRoute: boolean; destinationNote: boolean; destinationName: string; namesSource: object; landings: PlaybackInputs['landings']; rideFor: RideResolver | undefined;
  baseParts: RoutePlaybackPart[]; steps: RouteStep[] | null; plans: Plan[];
}
const MAX_ENTRIES_PER_ROUTE = 4;
const nameKey = (name?: Localized) => name ? `${name.en}\n${name.ar}` : '';
const entries = new WeakMap<RouteResult, Entry[]>();

function entryFor(input: PlaybackInputs, create: boolean): Entry | null {
  const list = entries.get(input.route) ?? [];
  const hit = list.find(item => item.graph === input.graph && item.partialRoute === input.partialRoute && item.destinationNote === input.destinationNote && item.destinationName === nameKey(input.destinationName) && item.namesSource === input.namesSource && item.landings === input.landings && item.rideFor === input.rideFor);
  if (hit || !create) return hit ?? null;
  const entry: Entry = { graph: input.graph, partialRoute: input.partialRoute, destinationNote: input.destinationNote, destinationName: nameKey(input.destinationName), namesSource: input.namesSource, landings: input.landings, rideFor: input.rideFor,
    baseParts: input.route.status === 'ok' ? routePlaybackPlan(input.graph, input.route, input.rideFor) : [], steps: null, plans: [] };
  list.push(entry); if (list.length > MAX_ENTRIES_PER_ROUTE) list.shift();
  entries.set(input.route, list);
  return entry;
}
function stepsOf(entry: Entry, input: PlaybackInputs): RouteStep[] {
  return entry.steps ??= input.route.status === 'ok'
    ? buildRouteSteps({ graph: input.graph, route: input.route, parts: entry.baseParts, partialRoute: input.partialRoute, destinationNote: input.destinationNote, destinationName: input.destinationName, floorName: input.floorName, landings: input.landings })
    : [];
}
function planOf(entry: Entry, input: PlaybackInputs): Plan {
  let found = entry.plans.find(item => item.language === input.language && item.voiceActive === input.voiceActive && item.speechRate === input.speechRate);
  if (!found) {
    const plan = planSteps(stepsOf(entry, input), entry.baseParts, input.language, input.voiceActive, undefined, input.speechRate);
    found = { language: input.language, voiceActive: input.voiceActive, speechRate: input.speechRate, plan, parts: stretchParts(entry.baseParts, plan) };
    entry.plans.push(found);
    if (entry.plans.length > 4) entry.plans.shift();
  }
  return found;
}

/** The playback inputs for one route result: cached, so the dialog-time preparation and the real path share one object. */
export function playbackFor(input: PlaybackInputs): PreparedPlayback {
  const entry = entryFor(input, true)!;
  const plan = planOf(entry, input);
  return { baseParts: entry.baseParts, steps: stepsOf(entry, input), plan: plan.plan, parts: plan.parts };
}
/** True when `playbackFor(input)` would only read the cache. */
export function hasPreparedPlayback(input: PlaybackInputs): boolean {
  const entry = entryFor(input, false);
  return !!entry && !!entry.steps && entry.plans.some(item => item.language === input.language && item.voiceActive === input.voiceActive && item.speechRate === input.speechRate);
}

/** The preparation as small units (parts, steps, plan and stretched parts, one unit each); pure, only fills the cache. */
export function* prepareChoiceSteps(input: PlaybackInputs): Generator<void> {
  if (input.route.status !== 'ok') return;
  const entry = entryFor(input, true)!; yield;
  stepsOf(entry, input); yield;
  planOf(entry, input);
}
