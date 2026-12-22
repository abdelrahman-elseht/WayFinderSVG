// Owns: the simplified, timed step list that the directions panel, the captions and the voice all share (decision D026).
// It turns the source instructions (packages/routing, read only) plus the route geometry into fewer, meaningful steps, places
// each step on the playback timeline, and decides when it is announced and whether it is spoken.
// Does not own: how instructions are generated (packages/routing), playback maths (components/routePlayback.ts), speech output
// (packages/audio), or any UI. Pure: no DOM, no React, no I/O.
// Rules (numbers justified in artifacts/perf/captions-voice-2026-12-13/notes.md):
//   - Turns closer than MERGE_GAP_UNITS along the route are one turn (their angles add); a net turn under MIN_TURN_DEG is dropped.
//   - Left/right always comes from the sign of the turn angle of a source left/right/slight instruction; the side is never invented.
//   - Start, enter-corridor, "continue" are not shown unless they add meaning; lift/stairs/escalator, destination and arrival always stay.
//   - No landmarks or metres: the source has no scale and no verified room-side data along the corridor, so nothing is invented (D026).
// Tests: tests/unit/route-steps.test.ts
import type { InstructionType, Language, Localized, NavigationGraph, Point, RouteResult } from '@wayfinding/map-engine';
import { t } from '@wayfinding/i18n';
import { routeArcLength, type RoutePlaybackPart } from '../components/routePlayback';
import type { LandingName } from './landing-names';

/** 38% of source legs are under 20 map units but only 3% fall between 5 and 20: 20 separates drawing micro-segments from real legs. */
export const MERGE_GAP_UNITS = 20;
/** Below this a net turn is a bend in the corridor, not something to tell a visitor. Source slight turns start at 15 and full turns at 45. */
export const MIN_TURN_DEG = 30;
export const FULL_TURN_DEG = 45;
const EPSILON = 1e-7;
const WORDS_PER_SECOND = 2.5;
const SPEECH_LATENCY_MS = 300;
/** Extra lead so the caption is up before the arrow reaches the point. */
export const LEAD_MARGIN_MS = 500;
/** A caption stays up at least this long unless the arrow reaches the next point sooner. */
export const MIN_DWELL_MS = 900;
const VOICE_GAP_MS = 200;
/** A start or enter-corridor step that the next step follows within this time adds nothing. */
const LOW_VALUE_WINDOW_MS = 1500;
const START_WINDOW_MS = 3000;
/** A voice cue may start this long after the arrow reached its point when an earlier cue is still speaking. */
const LATE_MS = 400;
/** A voice cue may start this long before its preferred time when an earlier cue needs the room. */
const EARLY_MS = 2500;
/** The slowdown never exceeds this share of a part, nor the existing 9000 ms part cap (routePlayback `playbackDuration`). */
export const MAX_STRETCH = 1.25;
const PART_CAP_MS = 9000;
const STRETCH_STEP = 0.05;
/** Required cues whose points are closer than this are spoken as one utterance, at most MAX_CLUSTER together. */
const CLUSTER_MS = 1000;
const MAX_CLUSTER = 4;

export type StepKind = 'start' | 'enter-corridor' | 'turn' | 'vertical' | 'destination' | 'arrival';
export type StepType = InstructionType;

export interface RouteStep {
  kind: StepKind;
  /** Source instruction type the step stands for (a merged turn is left/right/slight-*). */
  type: StepType;
  side?: 'left' | 'right';
  /** Caption and side-panel wording. */
  text: Localized;
  /** Concise wording for the voice ("Left", "Lift to floor 1"). */
  voice: Localized;
  nodeId: string;
  /** The source instruction whose side and wording the step keeps (turns). */
  representative: number | null;
  /** Position on the route: floor run and arc length in drawing units within that run (build time only). */
  run: number;
  arc: number;
  /** Position on the playback plan: part index and the fraction of that part's duration at which the arrow reaches the point. */
  part: number;
  frac: number;
  /** When the arrow reaches the point at normal speed, in playback milliseconds. */
  nodeMs: number;
  /** Importance when two cues compete for the voice. */
  value: number;
}

export interface BuildStepsInput {
  graph: NavigationGraph;
  route: RouteResult;
  parts: readonly RoutePlaybackPart[];
  floorName?: (floorId: string) => Localized | undefined;
  /** Which lift or escalator to take, by landing node id: "the right lift", "the escalator up". Without it the step names only the kind. */
  landings?: ReadonlyMap<string, LandingName>;
  /** Route ends at the mapped end of a partial route (arrival says so). */
  partialRoute?: boolean;
  /** Destination room has a navigation note (the destination and arrival wording says so). */
  destinationNote?: boolean;
}

type Vector = Point;
interface Pos { run: number; arc: number }
interface Event extends Pos { type: InstructionType; nodeId: string; angle: number | null }
interface Item extends Event { index: number }

const VALUE: Record<StepKind, number> = { start: 1, 'enter-corridor': 1, turn: 3, arrival: 4, destination: 5, vertical: 5 };
const VERTICAL = new Set<string>(['stairs', 'elevator', 'escalator']);

const angleOf = (a: Vector, b: Vector) => Math.atan2(a[0] * b[1] - a[1] * b[0], a[0] * b[0] + a[1] * b[1]) * 180 / Math.PI;
const wrap = (degrees: number) => { const x = ((degrees + 180) % 360 + 360) % 360 - 180; return x === -180 ? 180 : x; };
/** Same 15 / 45 degree boundaries as packages/routing `turn` (SVG coordinates: positive is clockwise, a right turn). */
function classify(angle: number): InstructionType {
  if (Math.abs(angle) < 15 - EPSILON) return 'continue';
  if (Math.abs(angle) < 45 - EPSILON) return angle < 0 ? 'slight-left' : 'slight-right';
  return angle < 0 ? 'left' : 'right';
}
const sideOf = (angle: number): 'left' | 'right' => angle < 0 ? 'left' : 'right';
const typeSide = (type: string): 'left' | 'right' | undefined => type.endsWith('left') ? 'left' : type.endsWith('right') ? 'right' : undefined;

/** Replays the walk of packages/routing `instructionsFor` and records where each instruction's event happens along the route. */
function placeEvents(graph: NavigationGraph, route: RouteResult) {
  const nodes = new Map(graph.nodes.map(node => [node.id, node]));
  const edges = new Map(graph.edges.map(edge => [edge.id, edge]));
  const events: Event[] = [];
  const nodePos: Pos[] = [];
  const first = nodes.get(route.nodeIds[0]);
  if (!first) return null;
  let run = 0, arc = 0, last: Point = first.point;
  let incoming: Vector | undefined;
  nodePos.push({ run, arc });
  events.push({ type: 'start', nodeId: first.id, run, arc, angle: null });
  for (let k = 0; k < route.edgeIds.length; k++) {
    const edge = edges.get(route.edgeIds[k]), from = nodes.get(route.nodeIds[k]), to = nodes.get(route.nodeIds[k + 1]);
    if (!edge || !from || !to) return null;
    const pts = edge.from === from.id ? edge.geometry : [...edge.geometry].reverse();
    const here = { run, arc };
    const segments: { v: Vector; arc: number }[] = [];
    let walk = arc, walkLast = last;
    pts.forEach((point, j) => {
      if (point[0] !== walkLast[0] || point[1] !== walkLast[1]) { walk += Math.hypot(point[0] - walkLast[0], point[1] - walkLast[1]); walkLast = point; }
      const v: Vector = j ? [point[0] - pts[j - 1][0], point[1] - pts[j - 1][1]] : [0, 0];
      if (Math.hypot(v[0], v[1]) > EPSILON) segments.push({ v, arc: walk });
    });
    if (VERTICAL.has(edge.pathType)) {
      events.push({ type: edge.pathType as InstructionType, nodeId: from.id, ...here, angle: null });
      incoming = undefined;
    } else {
      const direction = incoming && segments[0] ? classify(angleOf(incoming, segments[0].v)) : 'continue';
      const angle = incoming && segments[0] ? angleOf(incoming, segments[0].v) : null;
      const finalDoor = k === route.edgeIds.length - 1 && edge.pathType === 'door' && (to.type === 'door' || to.roomId !== undefined);
      if (finalDoor && direction !== 'continue') {
        events.push({ type: direction.includes('left') ? 'destination-left' : 'destination-right', nodeId: to.id, ...here, angle });
      } else {
        if (k > 0 && incoming) events.push({ type: direction, nodeId: from.id, ...here, angle });
        else if (k > 0) events.push({ type: 'continue', nodeId: from.id, ...here, angle: null });
        const previous = k > 0 ? edges.get(route.edgeIds[k - 1]) : undefined;
        if (edge.pathType === 'corridor' && (from.type === 'door' || from.type === 'entrance' || (previous && ['door', 'entrance'].includes(previous.pathType)))) {
          events.push({ type: 'enter-corridor', nodeId: from.id, ...here, angle: null });
        }
      }
      for (let i = 1; i < segments.length; i++) {
        const bend = angleOf(segments[i - 1].v, segments[i].v);
        const type = classify(bend);
        if (type !== 'continue') events.push({ type, nodeId: from.id, run, arc: segments[i - 1].arc, angle: bend });
      }
      if (segments.length) incoming = segments[segments.length - 1].v;
    }
    arc = walk; last = walkLast;
    if (from.floorId !== to.floorId) { run += 1; arc = 0; last = to.point; }
    nodePos.push({ run, arc });
  }
  events.push({ type: 'arrival', nodeId: route.nodeIds[route.nodeIds.length - 1], ...nodePos[nodePos.length - 1], angle: null });
  return { events, nodePos, nodes };
}

/** Matches each source instruction to the next event of the same type at the same node (a merged "continue" has no event of its own). */
function alignInstructions(route: RouteResult, events: Event[]) {
  const items: Item[] = [];
  let cursor = 0;
  route.instructions.forEach((instruction, index) => {
    const found = events.findIndex((event, j) => j >= cursor && event.type === instruction.type && event.nodeId === instruction.nodeId);
    if (found < 0) return;
    cursor = found + 1;
    items.push({ ...events[found], index });
  });
  return items;
}

/** 'slight-left' -> 'SlightLeft': the suffix of the `step*` / `voice*` message keys. */
const camel = (type: string) => type.replace(/(^|-)(\w)/g, (_, __, c: string) => c.toUpperCase());
interface TextContext { floorId?: string; landing?: LandingName; floorName?: (id: string) => Localized | undefined; partial?: boolean; note?: boolean }

/** Caption text (`step*` keys, fuller) or voice text (`voice*` keys, concise) of one step in both languages. */
function stepTexts(type: StepType, ctx: TextContext, voice: boolean): Localized {
  const out = {} as Localized;
  const prefix = voice ? 'voice' : 'step';
  const ends = type === 'arrival' || type.startsWith('destination');
  for (const language of ['en', 'ar'] as const) {
    const named = ctx.floorId ? ctx.floorName?.(ctx.floorId)?.[language] : undefined;
    // A floor name that is only its id reads as "floor 01", a real name ("First floor") is used as it is.
    const floor = ctx.floorId ? (named && named !== ctx.floorId ? named : `${t(language, 'floor').toLowerCase()} ${ctx.floorId}`) : '';
    let key = `${prefix}${camel(type)}`;
    if (VERTICAL.has(type)) {
      const { side, direction, needsName, name } = ctx.landing ?? {};
      const which = needsName ? 'Named' : side ? camel(side) : direction ? camel(direction) : '';
      const full = t(language, `${key}${which}To`).replace('{name}', name?.[language] ?? '');
      out[language] = ctx.floorId ? full.replace('{floor}', floor) : full.replace(/ (to|إلى) \{floor\}/, '');
      continue;
    }
    if (ends && (ctx.partial && type === 'arrival')) key = voice ? 'voiceMappedEnd' : 'mappedSegmentEnd';
    else if (ends && ctx.note) {
      const side = type === 'destination-left' ? 'Left' : type === 'destination-right' ? 'Right' : '';
      key = voice ? `voiceMapped${side || 'End'}` : `mappedApproach${side || 'Arrival'}`;
    }
    out[language] = t(language, key);
  }
  return out;
}

/** A floor's step list for one route: simplified, placed on the playback timeline, shared by panel, captions and voice. */
export function buildRouteSteps(input: BuildStepsInput): RouteStep[] {
  const { graph, route, parts } = input;
  if (route.status !== 'ok' || !route.instructions.length) return [];
  const placed = placeEvents(graph, route);
  if (!placed) return [];
  const items = alignInstructions(route, placed.events);
  const texts = (type: StepType, extra: Pick<TextContext, 'floorId' | 'landing'> = {}) => {
    const ctx = { ...extra, floorName: input.floorName, partial: input.partialRoute, note: input.destinationNote };
    return { text: stepTexts(type, ctx, false), voice: stepTexts(type, ctx, true) };
  };
  const toFloor = new Map<string, string>();
  route.nodeIds.forEach((id, index) => { const next = placed.nodes.get(route.nodeIds[index + 1] ?? ''); if (next) toFloor.set(id, next.floorId); });
  const drafts: Omit<RouteStep, 'nodeMs' | 'part' | 'frac'>[] = [];
  let group: Item[] = [];
  const flush = () => {
    if (!group.length) return;
    const angles = group.map(item => item.angle ?? 0);
    const net = wrap(angles.reduce((sum, angle) => sum + angle, 0));
    const members = group; group = [];
    if (Math.abs(net) < MIN_TURN_DEG) return;
    let best = -1;
    members.forEach((_, i) => { if (Math.sign(angles[i]) === Math.sign(net) && (best < 0 || Math.abs(angles[i]) > Math.abs(angles[best]))) best = i; });
    if (best < 0) return; // the merged turn flipped sides: ambiguous, never invented
    const side = sideOf(net);
    const type = (Math.abs(net) >= FULL_TURN_DEG ? side : `slight-${side}`) as InstructionType;
    const rep = members[best];
    drafts.push({ kind: 'turn', type, side, ...texts(type), nodeId: rep.nodeId, representative: rep.index, run: rep.run, arc: rep.arc, value: VALUE.turn });
  };
  const push = (item: Item, kind: StepKind, extra: Pick<TextContext, 'floorId' | 'landing'> = {}) => {
    drafts.push({ kind, type: item.type, side: typeSide(item.type), ...texts(item.type, extra), nodeId: item.nodeId, representative: item.index, run: item.run, arc: item.arc, value: VALUE[kind] });
  };
  for (const item of items) {
    if (item.type === 'continue') continue;
    if (/^(slight-)?(left|right)$/.test(item.type)) {
      const previous = group[group.length - 1];
      if (previous && (previous.run !== item.run || item.arc - previous.arc >= MERGE_GAP_UNITS)) flush();
      group.push(item);
      continue;
    }
    flush();
    if (item.type === 'start') push(item, 'start');
    else if (item.type === 'enter-corridor') {
      // Only as the first move out of the starting room or door: later on it repeats what the turn before it already said.
      if (drafts.at(-1)?.kind === 'start') push(item, 'enter-corridor');
    } else if (VERTICAL.has(item.type)) {
      const target = toFloor.get(item.nodeId);
      const from = placed.nodes.get(item.nodeId);
      // Beside a floor published before directions, the escalator is used both ways (T809): then its own direction may be the wrong word.
      const named = input.landings?.get(item.nodeId), exit = placed.nodes.get(route.nodeIds[route.nodeIds.indexOf(item.nodeId) + 1]);
      const landing = named?.direction && exit?.transitionDirection !== named.direction ? { ...named, direction: undefined } : named;
      push(item, 'vertical', { landing, floorId: target && from && target !== from.floorId ? target : undefined });
    } else if (item.type === 'destination-left' || item.type === 'destination-right') push(item, 'destination');
    else if (item.type === 'arrival') push(item, 'arrival');
  }
  flush();
  // Timeline: the arrow's arc position inside its floor part, converted with that part's own duration (same linear map the arrow uses).
  const floorParts: { index: number; start: number; length: number }[] = [];
  let clock = 0;
  parts.forEach((part, index) => { if (part.kind === 'floor') floorParts.push({ index, start: clock, length: routeArcLength(part.points) }); clock += part.duration; });
  let latest = 0;
  const steps: RouteStep[] = drafts.map(step => {
    const slot = floorParts[Math.min(step.run, floorParts.length - 1)];
    const end = step.kind === 'arrival' || step.kind === 'vertical';
    const at = step.kind === 'arrival' ? { index: parts.length - 1, start: clock - (parts.at(-1)?.duration ?? 0) } : slot;
    const frac = end ? 1 : step.kind === 'start' || !slot || slot.length <= 0 ? 0 : Math.min(1, Math.max(0, step.arc / slot.length));
    const part = at?.index ?? 0;
    latest = Math.max(latest, (at?.start ?? 0) + (parts[part]?.duration ?? 0) * frac);
    return { ...step, part, frac, nodeMs: latest };
  });
  // Low-value steps that the next step follows almost at once add nothing.
  return steps.filter((step, i) => {
    const next = steps[i + 1];
    if (!next) return true;
    if (step.kind === 'start') return next.nodeMs >= START_WINDOW_MS;
    if (step.kind === 'enter-corridor') return next.nodeMs - step.nodeMs >= LOW_VALUE_WINDOW_MS;
    return true;
  });
}

export interface StepPlan {
  /** When each step becomes the current caption (and, for a spoken step, when its voice cue starts). Non-decreasing. */
  announceMs: number[];
  /** When the arrow reaches each step, with the voice slowdown applied. */
  nodeMs: number[];
  /** Start of each spoken cue (meaningful where `spoken`). */
  voiceStartMs: number[];
  speechMs: number[];
  /** True where a voice cue starts at this step. */
  spoken: boolean[];
  /** True where the step is voiced, by its own cue or as part of a cluster's cue. */
  covered: boolean[];
  /** The text spoken at a step that starts a cue. */
  cue: string[];
  /** Per playback part: 1 = normal pace, up to MAX_STRETCH when voice cues need room. All 1 without voice. */
  factors: number[];
  /** Playback duration after the slowdown. */
  totalMs: number;
}

/** Speech length estimate. `rate` is the visitor's speech rate (1 = normal); the engine latency does not scale with it. */
export const speechEstimateMs = (text: string, rate = 1) => Math.round(text.trim().split(/\s+/).filter(Boolean).length / (WORDS_PER_SECOND * rate) * 1000 + SPEECH_LATENCY_MS);

/**
 * Voice timeline for the eligible cues, in order. A cue prefers to start SPEECH + margin before the arrow reaches its point; it may start up
 * to EARLY_MS sooner (to make room for the cue before it) and up to LATE_MS after the arrow. A cue that cannot fit is skipped and reported
 * as the first conflict. Cues never overlap: each starts VOICE_GAP_MS after the previous one ends.
 */
function voiceTimeline(T: number[], eligible: boolean[], speechMs: number[]) {
  const n = T.length, spoken = T.map(() => false), start = T.map(() => 0);
  const preferred = T.map((at, i) => Math.max(0, at - speechMs[i] - LEAD_MARGIN_MS));
  let conflict = -1, end = -Infinity;
  const order: number[] = [];
  for (let i = 0; i < n; i++) { // earliest feasible start
    if (!eligible[i]) continue;
    const earliest = Math.max(0, preferred[i] - EARLY_MS, end + VOICE_GAP_MS);
    if (earliest > T[i] + LATE_MS) { if (conflict < 0) conflict = i; continue; }
    spoken[i] = true; order.push(i); start[i] = earliest; end = earliest + speechMs[i];
  }
  const latest: number[] = [];
  let next = Infinity;
  for (let k = order.length - 1; k >= 0; k--) { const i = order[k]; latest[k] = Math.min(T[i] + LATE_MS, next - VOICE_GAP_MS - speechMs[i]); next = latest[k]; }
  end = -Infinity;
  order.forEach((i, k) => { start[i] = Math.max(start[i], end + VOICE_GAP_MS, Math.min(preferred[i], latest[k])); end = start[i] + speechMs[i]; });
  return { start, spoken, conflict };
}

/**
 * Timeline of captions and voice for one route and language. Turns, lifts, destination and arrival (value >= 3) are always voiced; with
 * `voice` on, floor parts are slowed by at most MAX_STRETCH (never past the 9000 ms part cap, never a pause) where those cues would collide.
 * Optional cues (start, enter-corridor) are voiced only if they fit without moving anything. Voice cues never overlap.
 */
export function planSteps(steps: readonly RouteStep[], parts: readonly RoutePlaybackPart[], language: Language, voice: boolean, maxStretch = MAX_STRETCH, speechRate = 1): StepPlan {
  const factors = parts.map(() => 1);
  const room = parts.map(part => part.kind === 'floor' && part.duration > 0 && part.duration < PART_CAP_MS ? Math.min(maxStretch, PART_CAP_MS / part.duration) : 1);
  const times = () => {
    const before = [0]; parts.forEach((part, i) => before.push(before[i] + part.duration * factors[i]));
    return { T: steps.map(step => before[step.part] + parts[step.part].duration * factors[step.part] * step.frac), total: before[parts.length] };
  };
  // Required cues closer than CLUSTER_MS (arrow time) are one utterance ("Left, then right"): two cues that close cannot be spoken one after the other.
  const lead = steps.map((_, i) => i);
  for (let i = 1; i < steps.length; i++) {
    if (steps[i].value >= 3 && steps[i - 1].value >= 3 && steps[i].nodeMs - steps[i - 1].nodeMs < CLUSTER_MS && steps.filter((_, k) => lead[k] === lead[i - 1]).length < MAX_CLUSTER) lead[i] = lead[i - 1];
  }
  const cue = steps.map((_, i) => lead[i] === i ? steps.filter((__, k) => lead[k] === i).map(step => step.voice[language]).join(`, ${t(language, 'voiceThen')} `) : '');
  const speechMs = cue.map(text => text ? speechEstimateMs(text, speechRate) : 0);
  const must = steps.map((step, i) => step.value >= 3 && lead[i] === i);
  if (voice) for (let guard = 0; guard < 400; guard++) {
    const { conflict } = voiceTimeline(times().T, must, speechMs);
    if (conflict < 0) break;
    // Slow the part the cue sits in, else the nearest earlier part with room; with none left the cue stays caption-only.
    let part = steps[conflict].part;
    while (part >= 0 && factors[part] >= room[part] - 1e-9) part -= 1;
    if (part < 0) { must[conflict] = false; continue; }
    factors[part] = Math.min(room[part], factors[part] + STRETCH_STEP);
  }
  const { T, total } = times();
  const eligible = voiceTimeline(T, must, speechMs).spoken.slice();
  steps.forEach((step, i) => { // optional cues: only where they fit without costing a required one
    if (step.value >= 3) return;
    const trial = voiceTimeline(T, eligible.map((on, k) => on || k === i), speechMs);
    if (trial.spoken[i] && eligible.every((on, k) => !on || trial.spoken[k])) { eligible[i] = true; }
  });
  const spoken = voiceTimeline(T, eligible, speechMs);
  const announceMs: number[] = [];
  steps.forEach((step, i) => {
    const first = spoken.spoken[i] ? spoken.start[i] : Math.max(0, T[i] - speechEstimateMs(step.text[language]) - LEAD_MARGIN_MS);
    let at = first;
    if (i > 0) at = Math.min(Math.max(T[i], first), Math.max(first, announceMs[i - 1] + MIN_DWELL_MS));
    announceMs.push(Math.max(at, i > 0 ? announceMs[i - 1] : 0));
  });
  return { announceMs, nodeMs: T, voiceStartMs: spoken.start, speechMs, spoken: spoken.spoken, covered: lead.map(i => spoken.spoken[i]), cue, factors, totalMs: total };
}

/** The same parts with the plan's slowdown applied. Parts that keep their pace stay the same objects. */
export function stretchParts(parts: readonly RoutePlaybackPart[], plan: Pick<StepPlan, 'factors'>): RoutePlaybackPart[] {
  return parts.map((part, i) => plan.factors[i] === 1 ? part : { ...part, duration: part.duration * plan.factors[i] });
}

/** Current caption: the last step whose announce time has passed (the first step before any has). */
export function stepIndexAt(plan: Pick<StepPlan, 'announceMs' | 'totalMs'>, progress: number): number {
  const count = plan.announceMs.length;
  if (!count) return -1;
  if (progress >= 1) return count - 1;
  const elapsed = Math.max(0, progress) * plan.totalMs;
  let low = 0, high = count - 1;
  while (low < high) {
    const middle = (low + high + 1) >> 1;
    if (plan.announceMs[middle] <= elapsed) low = middle; else high = middle - 1;
  }
  return low;
}

/** Pairs of spoken cues whose estimated speech overlaps. Zero by construction; exported so the evidence run can measure it. */
export function spokenOverlaps(plan: StepPlan): number {
  let overlaps = 0, previous = -1;
  plan.spoken.forEach((on, i) => {
    if (!on) return;
    if (previous >= 0 && plan.voiceStartMs[i] < plan.voiceStartMs[previous] + plan.speechMs[previous]) overlaps += 1;
    previous = i;
  });
  return overlaps;
}

/** Source instructions that could not be placed on the geometry (they are left out of the step list). The tests and the evidence run assert 0. */
export function countMisaligned(graph: NavigationGraph, route: RouteResult): number {
  const placed = route.status === 'ok' ? placeEvents(graph, route) : null;
  return placed ? route.instructions.length - alignInstructions(route, placed.events).length : -1;
}
