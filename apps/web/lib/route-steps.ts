// Owns: the simplified, timed step list that the directions panel, the captions and the voice all share (decision D026).
// It turns the source instructions (packages/routing, read only) plus the route geometry into fewer, meaningful steps, places
// each step on the playback timeline, and decides when it is announced and whether it is spoken.
// Does not own: how instructions are generated (packages/routing), playback maths (components/routePlayback.ts), speech output
// (packages/audio), or any UI. Pure: no DOM, no React, no I/O.
// Rules (numbers justified in artifacts/perf/captions-voice-2026-12-13/notes.md):
//   - Turns come from the shape of the walked line, not from the source left/right instructions: the drawing graph breaks corners into fragments
//     of 0.2 to 1 unit that point anywhere, so their angles flip sides and hide real corners. See `cornersOf`.
//   - A sideways step narrower than a corridor says nothing; the turn into the room's door is "destination on the left/right".
//   - A step is current only from the moment the arrow has passed the step before it until it reaches its own point (`planSteps`).
//   - A passed turn does not stay up: the caption says "Continue straight." until the next step is due (`onwardMs`, `onwardAt`).
//   - Start, enter-corridor, "continue" are not shown unless they add meaning; lift/stairs/escalator, destination and arrival always stay.
//   - No landmarks or metres: the source has no scale and no verified room-side data along the corridor, so nothing is invented (D026).
// Tests: tests/unit/route-steps.test.ts, tests/unit/route-steps-geometry.test.ts
import type { InstructionType, Language, Localized, NavigationGraph, Point, RouteResult } from '@wayfinding/map-engine';
import { t, type TranslationKey } from '@wayfinding/i18n';
import { routeArcLength, type RoutePlaybackPart } from '../components/routePlayback';
import type { LandingName } from './landing-names';

/** Points closer than this to the straight line are drawing noise (graph fragments are 0.2 to 1 unit); a fifth of a narrow corridor. */
export const SIMPLIFY_UNITS = 15;
/**
 * A sideways step smaller than this stays inside a corridor. Measured on the three floor graphs: across the middle of every corridor edge segment of
 * 40 units or more, the free width inside `navigableAreas` (ray both ways, perpendicular). Median width: GF 128, 01 74, 02 84; the smallest is used.
 */
export const CORRIDOR_UNITS = 74;
/** The headings before and after a sideways step differ by no more than this. */
const JOG_HEADING_DEG = 25;
/** Turns of one sign that add up to more than this stay separate turns ("right" and "right" again), never one U-turn. */
const MAX_JOINED_DEG = 150;
/** Below this a net turn is a bend in the corridor, not something to tell a visitor. Source slight turns start at 15 and full turns at 45. */
export const MIN_TURN_DEG = 30;
export const FULL_TURN_DEG = 45;
const EPSILON = 1e-7;
const WORDS_PER_SECOND = 2.5;
const SPEECH_LATENCY_MS = 300;
/** A passed turn's caption gives way this long after the arrow passed it (after a lift or escalator: after the ride). */
export const ONWARD_AFTER_MS = 300;
/** The arrival cue may wait this long after the end for the cue before it to finish. */
const ARRIVAL_WAIT_MS = 2500;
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
  /** Small text under the caption: the mapped approach is not a verified entrance. */
  note?: Localized;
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
  /** The destination's name: arrival is then "You have arrived at {name}.", and an unverified approach is a note under it. */
  destinationName?: Localized;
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

type Leg = { run: number; start: number; points: Point[]; door: number | null };

const distance = (a: Point, b: Point) => Math.hypot(b[0] - a[0], b[1] - a[1]);
const towards = (a: Point, b: Point): Vector => [b[0] - a[0], b[1] - a[1]];

/** Ramer-Douglas-Peucker: the indexes of the points that shape the line. */
function simplify(points: readonly Point[], tolerance: number): number[] {
  const keep = [0, points.length - 1];
  const split = (from: number, to: number) => {
    const a = points[from], b = points[to], length = distance(a, b);
    let far = -1, most = tolerance;
    for (let i = from + 1; i < to; i++) {
      const off = length ? Math.abs((b[0] - a[0]) * (a[1] - points[i][1]) - (a[0] - points[i][0]) * (b[1] - a[1])) / length : distance(a, points[i]);
      if (off > most) { most = off; far = i; }
    }
    if (far < 0) return;
    keep.push(far); split(from, far); split(far, to);
  };
  if (points.length > 2) split(0, points.length - 1);
  return [...new Set(keep)].sort((a, b) => a - b);
}

/**
 * The graph sometimes walks out to a junction and straight back (a U-turn whose shorter side is under a corridor's width): that is how the drawing
 * meets, not a way to walk, so its tip is left out of the shape.
 */
function withoutSpurs(points: readonly Point[], kept: number[]): number[] {
  const line = [...kept];
  for (let i = 1; i < line.length - 1;) {
    const a = points[line[i - 1]], b = points[line[i]], c = points[line[i + 1]];
    if (Math.abs(angleOf(towards(a, b), towards(b, c))) > MAX_JOINED_DEG && Math.min(distance(a, b), distance(b, c)) < CORRIDOR_UNITS) {
      line.splice(i, 1);
      if (line.length > 2 && distance(points[line[i - 1]], points[line[i]]) <= SIMPLIFY_UNITS) line.splice(i === line.length - 1 ? i - 1 : i, 1);
      i = Math.max(1, i - 2);
    } else i += 1;
  }
  return line;
}

export interface Corner { /** Distance along the line. */ arc: number; /** Degrees, positive is a right turn (y down). */ angle: number; point: Point; /** Heading of the leg that enters the corner. */ before: Vector }

/** Two turns, one each way, that leave the heading as it was and move the walker over by less than a corridor's width. */
function isSidestep(a: Corner, b: Pick<Corner, 'angle' | 'point'>) {
  const across = Math.abs(a.before[0] * (b.point[1] - a.point[1]) - a.before[1] * (b.point[0] - a.point[0])) / Math.hypot(a.before[0], a.before[1]);
  return a.angle * b.angle < 0 && Math.abs(a.angle + b.angle) <= JOG_HEADING_DEG && across < CORRIDOR_UNITS;
}

/**
 * The turns of a walked line: noise is removed, bends of one sign that are close (or that each are too small to count) add up to one turn, a sideways
 * step narrower than a corridor is nothing, and what is left of 30 degrees or more is a turn at the sharpest point of its bend.
 */
export function cornersOf(points: readonly Point[]): Corner[] {
  if (points.length < 3) return [];
  const arcs = [0];
  for (let i = 1; i < points.length; i++) arcs.push(arcs[i - 1] + distance(points[i - 1], points[i]));
  const kept = withoutSpurs(points, simplify(points, SIMPLIFY_UNITS));
  const bends: Corner[] = [];
  for (let i = 1; i < kept.length - 1; i++) {
    const before = towards(points[kept[i - 1]], points[kept[i]]);
    bends.push({ arc: arcs[kept[i]], point: points[kept[i]], before, angle: angleOf(before, towards(points[kept[i]], points[kept[i + 1]])) });
  }
  const groups: Corner[][] = [];
  for (const bend of bends) {
    const group = groups.at(-1), last = group?.at(-1);
    const gap = last ? bend.arc - last.arc : Infinity;
    const gentle = last && Math.abs(last.angle) < FULL_TURN_DEG && Math.abs(bend.angle) < FULL_TURN_DEG;
    if (group && last && Math.sign(last.angle) === Math.sign(bend.angle) && (gap < CORRIDOR_UNITS || (gentle && gap < 2 * CORRIDOR_UNITS))
      && Math.abs(group.reduce((sum, item) => sum + item.angle, bend.angle)) <= MAX_JOINED_DEG) group.push(bend);
    else groups.push([bend]);
  }
  const corners: Corner[] = groups.map(group => {
    const angle = group.reduce((sum, item) => sum + item.angle, 0);
    let at = group.reduce((best, item) => Math.abs(item.angle) > Math.abs(best.angle) ? item : best);
    if (Math.abs(at.angle) < MIN_TURN_DEG) { let sum = 0; at = group.find(item => (sum += Math.abs(item.angle)) >= Math.abs(angle) / 2) ?? at; }
    return { arc: at.arc, point: at.point, before: group[0].before, angle };
  }).filter(corner => Math.abs(corner.angle) >= 15);
  for (let i = 0; i + 1 < corners.length;) {
    const a = corners[i], b = corners[i + 1];
    if (isSidestep(a, b)) { corners.splice(i, 2); i = Math.max(0, i - 1); }
    else i += 1;
  }
  // A small bend back within a corridor's width of a turn is how that corner was drawn: one turn, by the heading it ends on.
  for (let i = 0; i + 1 < corners.length;) {
    const a = corners[i], b = corners[i + 1], small = Math.min(Math.abs(a.angle), Math.abs(b.angle)), large = Math.max(Math.abs(a.angle), Math.abs(b.angle));
    if (a.angle * b.angle < 0 && b.arc - a.arc < CORRIDOR_UNITS && small < FULL_TURN_DEG && large >= FULL_TURN_DEG) {
      const main = Math.abs(a.angle) > Math.abs(b.angle) ? a : b;
      corners.splice(i, 2, { ...main, before: a.before, angle: a.angle + b.angle });
    } else i += 1;
  }
  return corners.filter(corner => Math.abs(corner.angle) >= MIN_TURN_DEG - EPSILON);
}

/** The turns of one walked stretch and, where its last edge is the room's door, the side the door is on from the last real walking heading. */
export function turnsOf(leg: Pick<Leg, 'points' | 'door'>): { turns: Corner[]; destination: { arc: number; side: 'left' | 'right' } | null } {
  const all = { turns: cornersOf(leg.points), destination: null };
  if (leg.door === null || leg.door < 1) return all;
  const walk = leg.points.slice(0, leg.door + 1), junction = walk[walk.length - 1], door = towards(junction, leg.points[leg.points.length - 1]);
  const kept = withoutSpurs(walk, simplify(walk, SIMPLIFY_UNITS));
  if (kept.length < 2 || !Math.hypot(door[0], door[1])) return all;
  let from = kept.length - 2;
  while (from > 0 && distance(walk[kept[from]], walk[kept[from + 1]]) < 2 * SIMPLIFY_UNITS) from -= 1;
  let length = 0;
  for (let i = 1; i < walk.length; i++) length += distance(walk[i - 1], walk[i]);
  const turns = cornersOf(walk);
  let at = length, angle = angleOf(towards(walk[kept[from]], walk[kept[from + 1]]), door);
  // A turn within a corridor's width of the door that goes the door's way is the turn into the door: said once, as the destination side.
  const last = turns.at(-1);
  if (last && length - last.arc < CORRIDOR_UNITS) {
    const whole = angleOf(last.before, door);
    if (Math.abs(whole) >= MIN_TURN_DEG && Math.abs(whole) <= MAX_JOINED_DEG && whole * last.angle > 0) { angle = whole; at = last.arc; turns.pop(); }
  }
  if (Math.abs(angle) < MIN_TURN_DEG) return all;
  // A turn and then the door the other way, a short step on: a sideways step into the room, nothing to say.
  const before = turns.at(-1);
  if (before && isSidestep(before, { angle, point: at === length ? junction : walk[walk.length - 1] })) { turns.pop(); return { turns, destination: null }; }
  return { turns, destination: { arc: at, side: sideOf(angle) } };
}

/** Replays the walk of packages/routing `instructionsFor` and records where each instruction's event happens along the route, and the walked stretches. */
function placeEvents(graph: NavigationGraph, route: RouteResult) {
  const nodes = new Map(graph.nodes.map(node => [node.id, node]));
  const edges = new Map(graph.edges.map(edge => [edge.id, edge]));
  const events: Event[] = [];
  const nodePos: Pos[] = [];
  const legs: Leg[] = [];
  let leg: Leg | null = null;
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
    if (VERTICAL.has(edge.pathType) || from.floorId !== to.floorId) leg = null;
    else {
      if (!leg) { leg = { run, start: arc, points: [last], door: null }; legs.push(leg); }
      if (k === route.edgeIds.length - 1 && edge.pathType === 'door' && (to.type === 'door' || to.roomId !== undefined)) leg.door = leg.points.length - 1;
      for (const point of pts) { const end = leg.points[leg.points.length - 1]; if (point[0] !== end[0] || point[1] !== end[1]) leg.points.push(point); }
    }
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
  return { events, nodePos, nodes, legs };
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
interface TextContext { floorId?: string; landing?: LandingName; floorName?: (id: string) => Localized | undefined; partial?: boolean; note?: boolean; name?: Localized }

/** Caption text (`step*` keys, fuller) or voice text (`voice*` keys, concise) of one step in both languages. */
function stepTexts(type: StepType, ctx: TextContext, voice: boolean): Localized {
  const out = {} as Localized;
  const prefix = voice ? 'voice' : 'step';
  const ends = type === 'arrival' || type.startsWith('destination');
  for (const language of ['en', 'ar'] as const) {
    const named = ctx.floorId ? ctx.floorName?.(ctx.floorId)?.[language] : undefined;
    // A floor name that is only its id reads as "floor 01", a real name ("First floor") is used as it is.
    const floor = ctx.floorId ? (named && named !== ctx.floorId ? named : `${t(language, 'floor').toLowerCase()} ${ctx.floorId}`) : '';
    // Built from parts, so the compiler cannot check them: tests/unit/i18n.test.ts checks every combination.
    let key = `${prefix}${camel(type)}` as TranslationKey;
    if (VERTICAL.has(type)) {
      const { side, direction, needsName, name } = ctx.landing ?? {};
      const which = needsName ? 'Named' : side ? camel(side) : direction ? camel(direction) : '';
      const full = t(language, `${key}${which}To` as TranslationKey).replace('{name}', name?.[language] ?? '');
      out[language] = ctx.floorId ? full.replace('{floor}', floor) : full.replace(/ (to|إلى) \{floor\}/, '');
      continue;
    }
    // Screen and voice say the same sentence; the unverified approach is the step's note (below).
    if (type === 'arrival' && !ctx.partial && ctx.name) { out[language] = t(language, 'stepArrivedAt').replace('{name}', ctx.name[language]); continue; }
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
    const ctx = { ...extra, floorName: input.floorName, partial: input.partialRoute, note: input.destinationNote, name: input.destinationName };
    const approach = type === 'arrival' && input.destinationNote && !input.partialRoute && input.destinationName
      ? { note: { en: t('en', 'mappedApproachArrival'), ar: t('ar', 'mappedApproachArrival') } } : {};
    return { text: stepTexts(type, ctx, false), voice: stepTexts(type, ctx, true), ...approach };
  };
  const toFloor = new Map<string, string>();
  route.nodeIds.forEach((id, index) => { const next = placed.nodes.get(route.nodeIds[index + 1] ?? ''); if (next) toFloor.set(id, next.floorId); });
  const drafts: Omit<RouteStep, 'nodeMs' | 'part' | 'frac'>[] = [];
  const push = (item: Item, kind: StepKind, extra: Pick<TextContext, 'floorId' | 'landing'> = {}) => {
    drafts.push({ kind, type: item.type, side: typeSide(item.type), ...texts(item.type, extra), nodeId: item.nodeId, representative: item.index, run: item.run, arc: item.arc, value: VALUE[kind] });
  };
  /** A step found on the line: it keeps the nearest route node, and the nearest source instruction of its side if one is close. */
  const drawn = (kind: 'turn' | 'destination', type: InstructionType, run: number, arc: number) => {
    const side = typeSide(type)!;
    let node = 0;
    placed.nodePos.forEach((pos, i) => { if (pos.run === run && (placed.nodePos[node].run !== run || Math.abs(pos.arc - arc) < Math.abs(placed.nodePos[node].arc - arc))) node = i; });
    const source = items.filter(item => item.run === run && typeSide(item.type) === side && Math.abs(item.arc - arc) < CORRIDOR_UNITS).sort((a, b) => Math.abs(a.arc - arc) - Math.abs(b.arc - arc))[0];
    return { kind, type, side, ...texts(type), nodeId: kind === 'destination' ? route.nodeIds[route.nodeIds.length - 1] : route.nodeIds[node], representative: source?.index ?? null, run, arc, value: VALUE[kind] };
  };
  const found: Omit<RouteStep, 'nodeMs' | 'part' | 'frac'>[] = [];
  for (const leg of placed.legs) {
    const { turns, destination } = turnsOf(leg);
    for (const turn of turns) {
      const side = sideOf(turn.angle);
      found.push(drawn('turn', (Math.abs(turn.angle) >= FULL_TURN_DEG - EPSILON ? side : `slight-${side}`) as InstructionType, leg.run, leg.start + turn.arc));
    }
    if (destination) found.push(drawn('destination', `destination-${destination.side}`, leg.run, leg.start + destination.arc));
  }
  let next = 0;
  const foundUpTo = (run: number, arc: number) => { while (next < found.length && (found[next].run < run || (found[next].run === run && found[next].arc <= arc))) drafts.push(found[next++]); };
  for (const item of items) {
    if (item.type !== 'start' && item.type !== 'enter-corridor' && item.type !== 'arrival' && !VERTICAL.has(item.type)) continue;
    foundUpTo(item.run, item.type === 'arrival' ? Infinity : item.arc + SIMPLIFY_UNITS);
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
    } else push(item, 'arrival');
  }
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
  /** When each step becomes the current caption: after the arrow passed the step before, and no later than its own point. Non-decreasing. */
  announceMs: number[];
  /** When the arrow reaches each step, with the voice slowdown applied. */
  nodeMs: number[];
  /** From when step i's caption gives way to "Continue straight." until the next step (Infinity: never). Captions only; the voice says nothing. */
  onwardMs: number[];
  /** Start of each spoken cue (meaningful where `spoken`); it may trail the arrow by LATE_MS, and the arrival cue may wait past the end. */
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
 * to EARLY_MS sooner (to make room for the cue before it) but never before `floor` (the arrow has passed the step before), and no later than
 * `ceiling`. A cue that cannot fit is skipped and reported as the first conflict. Cues never overlap: each starts VOICE_GAP_MS after the previous one ends.
 */
function voiceTimeline(T: number[], floor: number[], ceiling: number[], eligible: boolean[], speechMs: number[]) {
  const n = T.length, spoken = T.map(() => false), start = T.map(() => 0);
  const preferred = T.map((at, i) => Math.max(floor[i], at - speechMs[i] - LEAD_MARGIN_MS));
  let conflict = -1, end = -Infinity;
  const order: number[] = [];
  for (let i = 0; i < n; i++) { // earliest feasible start
    if (!eligible[i]) continue;
    const earliest = Math.max(floor[i], preferred[i] - EARLY_MS, end + VOICE_GAP_MS);
    if (earliest > ceiling[i]) { if (conflict < 0) conflict = i; continue; }
    spoken[i] = true; order.push(i); start[i] = earliest; end = earliest + speechMs[i];
  }
  const latest: number[] = [];
  let next = Infinity;
  for (let k = order.length - 1; k >= 0; k--) { const i = order[k]; latest[k] = Math.min(ceiling[i], next - VOICE_GAP_MS - speechMs[i]); next = latest[k]; }
  end = -Infinity;
  order.forEach((i, k) => { start[i] = Math.max(start[i], end + VOICE_GAP_MS, Math.min(preferred[i], latest[k])); end = start[i] + speechMs[i]; });
  return { start, spoken, conflict };
}

/**
 * Timeline of captions and voice for one route and language. Turns, lifts, destination and arrival (value >= 3) are always voiced; with
 * `voice` on, floor parts are slowed by at most MAX_STRETCH (never past the 9000 ms part cap, never a pause) where those cues would collide.
 * Optional cues (start, enter-corridor) are voiced only if they fit without moving anything. Voice cues never overlap. No step is shown or
 * spoken before the arrow has passed the step before it (after a lift or escalator: before the ride is over), and the arrival only at the end.
 */
export function planSteps(steps: readonly RouteStep[], parts: readonly RoutePlaybackPart[], language: Language, voice: boolean, maxStretch = MAX_STRETCH, speechRate = 1): StepPlan {
  const factors = parts.map(() => 1);
  const room = parts.map(part => part.kind === 'floor' && part.duration > 0 && part.duration < PART_CAP_MS ? Math.min(maxStretch, PART_CAP_MS / part.duration) : 1);
  const times = () => {
    const before = [0]; parts.forEach((part, i) => before.push(before[i] + part.duration * factors[i]));
    const total = before[parts.length];
    const T = steps.map(step => before[step.part] + parts[step.part].duration * factors[step.part] * step.frac);
    const floor = steps.map((step, i) => step.kind === 'arrival' ? total : i === 0 ? 0 : steps[i - 1].kind === 'vertical' ? Math.min(T[i], before[step.part]) : T[i - 1]);
    const ceiling = steps.map((step, i) => step.kind === 'arrival' ? total + ARRIVAL_WAIT_MS : T[i] + LATE_MS);
    return { T, floor, ceiling, total, before };
  };
  const timeline = (eligible: boolean[]) => { const { T, floor, ceiling } = times(); return voiceTimeline(T, floor, ceiling, eligible, speechMs); };
  // Required cues closer than CLUSTER_MS (arrow time) are one utterance ("Left, then right"): two cues that close cannot be spoken one after the other.
  const lead = steps.map((_, i) => i);
  for (let i = 1; i < steps.length; i++) {
    if (steps[i].kind !== 'arrival' && steps[i].value >= 3 && steps[i - 1].value >= 3 && steps[i - 1].kind !== 'vertical' && steps[i].nodeMs - steps[i - 1].nodeMs < CLUSTER_MS && steps.filter((_, k) => lead[k] === lead[i - 1]).length < MAX_CLUSTER) lead[i] = lead[i - 1];
  }
  const cue = steps.map((_, i) => lead[i] === i ? steps.filter((__, k) => lead[k] === i).map(step => step.voice[language]).join(`, ${t(language, 'voiceThen')} `) : '');
  const speechMs = cue.map(text => text ? speechEstimateMs(text, speechRate) : 0);
  const must = steps.map((step, i) => step.value >= 3 && lead[i] === i);
  if (voice) for (let guard = 0; guard < 400; guard++) {
    const { conflict } = timeline(must);
    if (conflict < 0) break;
    // Slow the part the cue sits in, else the nearest earlier part with room; with none left the cue stays caption-only.
    let part = steps[conflict].part;
    while (part >= 0 && factors[part] >= room[part] - 1e-9) part -= 1;
    if (part < 0) { must[conflict] = false; continue; }
    factors[part] = Math.min(room[part], factors[part] + STRETCH_STEP);
  }
  const { T, floor, total, before } = times();
  const eligible = timeline(must).spoken.slice();
  steps.forEach((step, i) => { // optional cues: only where they fit without costing a required one
    if (step.value >= 3) return;
    const trial = timeline(eligible.map((on, k) => on || k === i));
    if (trial.spoken[i] && eligible.every((on, k) => !on || trial.spoken[k])) { eligible[i] = true; }
  });
  const spoken = timeline(eligible);
  const announceMs: number[] = [];
  steps.forEach((step, i) => {
    if (step.kind === 'arrival') { announceMs.push(total); return; }
    if (i === 0) { announceMs.push(0); return; }
    const first = spoken.spoken[i] ? spoken.start[i] : Math.max(T[i] - speechEstimateMs(step.text[language]) - LEAD_MARGIN_MS, announceMs[i - 1] + MIN_DWELL_MS);
    // A millisecond inside both points (less where they almost meet): the step before is still the caption when the arrow reaches it, and this one is when the arrow reaches its own.
    const edge = Math.min(1, Math.max(0, T[i] - floor[i]) / 3);
    announceMs.push(Math.max(announceMs[i - 1], Math.min(T[i] - edge, Math.max(first, floor[i] + edge))));
  });
  // A turn that has been taken must not stay on screen: on a long straight it reads as "turn now".
  const onwardMs = steps.map(() => Infinity);
  steps.forEach((step, i) => {
    const next = steps[i + 1];
    if (!next || (step.kind !== 'turn' && step.kind !== 'enter-corridor' && step.kind !== 'vertical')) return;
    // A lift or escalator is passed when its ride is over: at the start of the next floor's walk.
    const walk = step.kind === 'vertical' ? parts.findIndex((part, k) => k > step.part && part.kind === 'floor') : -1;
    const from = Math.max((walk >= 0 ? before[walk] : T[i]) + ONWARD_AFTER_MS, announceMs[i] + MIN_DWELL_MS);
    if (from >= announceMs[i + 1]) return;
    // Too little time to say "continue" and then the next step: the next step comes up now. The arrival never does.
    if (next.kind === 'arrival' || announceMs[i + 1] - from >= MIN_DWELL_MS) onwardMs[i] = from; else announceMs[i + 1] = from;
  });
  return { announceMs, onwardMs, nodeMs: T, voiceStartMs: spoken.start, speechMs, spoken: spoken.spoken, covered: lead.map(i => spoken.spoken[i]), cue, factors, totalMs: total };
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

/** True when the current step has been passed and the next is not yet due: the caption says to continue straight. */
export function onwardAt(plan: Pick<StepPlan, 'announceMs' | 'onwardMs' | 'totalMs'>, progress: number): boolean {
  const index = stepIndexAt(plan, progress);
  return index >= 0 && progress < 1 && progress * plan.totalMs >= plan.onwardMs[index];
}

/** Where a jump to a step (previous, next, a step list) puts the arrow: just past the moment its caption comes up, before the next one's. */
export function progressAtStep(plan: Pick<StepPlan, 'announceMs' | 'totalMs'>, index: number): number {
  const at = plan.announceMs[index], next = plan.announceMs[index + 1];
  if (index <= 0 || at === undefined || plan.totalMs <= 0) return 0;
  return Math.min(1, (at + Math.min(0.5, next === undefined ? 0.5 : (next - at) / 2)) / plan.totalMs);
}

/** The last step whose voice cue is due at this point of the playback (-1: none yet). At the end, every cue up to the end is due. */
export function voiceIndexAt(plan: Pick<StepPlan, 'voiceStartMs' | 'spoken' | 'totalMs'>, progress: number): number {
  if (!(progress > 0)) return -1;
  const elapsed = progress >= 1 ? Infinity : progress * plan.totalMs;
  for (let i = plan.spoken.length - 1; i >= 0; i--) if (plan.spoken[i] && plan.voiceStartMs[i] <= elapsed) return i;
  return -1;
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
