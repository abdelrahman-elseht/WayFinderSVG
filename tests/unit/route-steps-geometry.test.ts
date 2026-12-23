// The directions against the shape of the drawn line, on all three floors and across them, measured here on its own (not with route-steps' own maths):
// a turn's side, no real corner without a step, no step where the line runs straight, the right caption at every turn, nothing said ahead of the arrow.
// Also small invented lines for cornersOf and turnsOf.
import { describe, expect, it } from 'vitest';
import type { Language, NavigationGraph, Point, RouteResult } from '@wayfinding/map-engine';
import { findRoute } from '@wayfinding/routing';
import { routeArcLength, routePlaybackPlan, type RoutePlaybackPart } from '../../apps/web/components/routePlayback';
import { buildRouteSteps, cornersOf, onwardAt, planSteps, progressAtStep, stepIndexAt, turnsOf, voiceIndexAt, type RouteStep } from '../../apps/web/lib/route-steps';
import { multiFloorNavigation, reviewedLiftPair, routeGraphForTransition } from '../../apps/web/lib/multi-floor-navigation';
import { verticalTransitionOptions } from '../../apps/web/lib/route-prep';
import f0 from '../../data/buildings/B03/GF.json'; import g0 from '../../data/buildings/B03/GF.graph.json';
import f1 from '../../data/buildings/B03/01.json'; import g1 from '../../data/buildings/B03/01.graph.json';
import f2 from '../../data/buildings/B03/02.json'; import g2 from '../../data/buildings/B03/02.graph.json';

const floors = [f0, f1, f2] as any[], graphs = [g0, g1, g2] as any[];
const at = (p: readonly Point[], s: number): Point => { let w = 0; for (let i = 1; i < p.length; i++) { const l = Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]); if (w + l >= s && l) { const k = Math.max(0, (s - w) / l); return [p[i - 1][0] + (p[i][0] - p[i - 1][0]) * k, p[i - 1][1] + (p[i][1] - p[i - 1][1]) * k]; } w += l; } return p.at(-1)!; };
const minus = (a: Point, b: Point): Point => [a[0] - b[0], a[1] - b[1]];
const degrees = (a: Point, b: Point) => Math.atan2(a[0] * b[1] - a[1] * b[0], a[0] * b[0] + a[1] * b[1]) * 180 / Math.PI;
/** Heading change seen over `reach` units before and after a place on the line. */
const seen = (p: readonly Point[], s: number, reach: number) => { const length = routeArcLength(p), m = at(p, s); return degrees(minus(m, at(p, Math.max(0, s - reach))), minus(at(p, Math.min(length, s + reach)), m)); };
function corners(p: readonly Point[], tolerance: number) {
  const keep = new Set([0, p.length - 1]);
  const split = (i: number, j: number) => { let far = -1, most = tolerance; const a = p[i], b = p[j], l = Math.hypot(b[0] - a[0], b[1] - a[1]); for (let k = i + 1; k < j; k++) { const e = l ? Math.abs((b[0] - a[0]) * (a[1] - p[k][1]) - (a[0] - p[k][0]) * (b[1] - a[1])) / l : Math.hypot(p[k][0] - a[0], p[k][1] - a[1]); if (e > most) { most = e; far = k; } } if (far > 0) { keep.add(far); split(i, far); split(far, j); } };
  split(0, p.length - 1);
  const k = [...keep].sort((a, b) => a - b);
  // Out to a junction and straight back, shorter than a corridor (74) on one side: how the drawing meets, not a corner to walk.
  for (let i = 1; i < k.length - 1;) {
    const u = minus(p[k[i]], p[k[i - 1]]), v = minus(p[k[i + 1]], p[k[i]]);
    if (Math.abs(degrees(u, v)) > 150 && Math.min(Math.hypot(...u), Math.hypot(...v)) < 74) { k.splice(i, 1); if (k.length > 2 && Math.hypot(...minus(p[k[i]], p[k[i - 1]])) <= tolerance) k.splice(i === k.length - 1 ? i - 1 : i, 1); i = Math.max(1, i - 2); } else i++;
  }
  let arc = 0; const arcs = p.map((q, i) => i ? arc += Math.hypot(q[0] - p[i - 1][0], q[1] - p[i - 1][1]) : 0);
  return k.slice(1, -1).map((v, i) => ({ arc: arcs[v], point: p[v], before: minus(p[v], p[k[i]]), angle: degrees(minus(p[v], p[k[i]]), minus(p[k[i + 2]], p[v])) }));
}
/** The corner is half of a sideways step: the opposite corner beside it brings the heading back within a corridor's width (74 units). */
function inSidestep(list: ReturnType<typeof corners>, i: number) {
  return [i - 1, i + 1].some(j => {
    const a = list[Math.min(i, j)], b = list[Math.max(i, j)];
    if (!list[j] || a.angle * b.angle >= 0 || Math.abs(a.angle + b.angle) > 25) return false;
    return Math.abs(a.before[0] * (b.point[1] - a.point[1]) - a.before[1] * (b.point[0] - a.point[0])) / Math.hypot(...a.before) < 74;
  });
}

/** The same sideways step ending in the room: the last edge is the door and runs the way the walker was going before the corner, under 74 to the side. */
function intoDoor(job: Job, run: number, corner: ReturnType<typeof corners>[number]) {
  const line = runsOf(job)[run].points, edge = job.graph.edges.find(item => item.id === job.route.edgeIds.at(-1))!;
  if (run !== runsOf(job).length - 1 || edge.pathType !== 'door' || routeArcLength(line) - corner.arc > 2 * 74) return false;
  const way = edge.to === job.route.nodeIds.at(-1) ? edge.geometry : [...edge.geometry].reverse(), end = way.at(-1)!;
  const across = Math.abs(corner.before[0] * (end[1] - corner.point[1]) - corner.before[1] * (end[0] - corner.point[0])) / Math.hypot(...corner.before);
  return Math.abs(degrees(corner.before, minus(end, way[0]))) <= 25 && across < 74;
}

interface Job { name: string; scope: string; graph: NavigationGraph; route: RouteResult; parts: RoutePlaybackPart[]; steps: RouteStep[] }
function jobs(): Job[] {
  const doors = (i: number) => floors[i].rooms.filter((r: any) => r.doorNodeId).map((r: any) => ({ id: r.doorNodeId as string, code: r.code as string }));
  const list: Job[] = [];
  const add = (scope: string, graph: NavigationGraph, a: { id: string; code: string }, b: { id: string; code: string }, unsafe: boolean) => {
    let route: RouteResult; try { route = findRoute(graph, a.id, b.id, { accessibleOnly: false, unsafeGeometry: unsafe }); } catch { return; }
    if (route.status !== 'ok') return;
    const parts = routePlaybackPlan(graph, route);
    list.push({ name: `${scope} ${a.code}>${b.code}`, scope, graph, route, parts, steps: buildRouteSteps({ graph, route, parts }) });
  };
  floors.forEach((floor, i) => { const d = doors(i); d.forEach((a: any, x: number) => d.forEach((b: any, y: number) => { if (x !== y && (x * 7 + y) % (i ? 2 : 6) === 0) add(floor.floor.id, graphs[i], a, b, i !== 2); })); });
  const all = multiFloorNavigation(floors.map((floorData, i) => ({ floorData, graph: graphs[i] })) as any);
  for (const [from, to, i, j] of [['GF', '01', 0, 1], ['01', '02', 1, 2]] as const) for (const type of ['elevator', 'escalator'] as const) {
    // The first way of this kind between the two floors, as the lift/escalator question offers it.
    const option = verticalTransitionOptions(all, from, to, reviewedLiftPair(from, to)).find(item => all.edges.some(edge => edge.pathType === type && edge.id === `vertical-${item.transitionId}`));
    if (!option) continue;
    const graph = routeGraphForTransition(all, option.transitionId);
    doors(i).forEach((a: any, x: number) => doors(j).forEach((b: any, y: number) => { if ((x * 5 + y) % 9 === 0) add(`${from}>${to} ${type}`, graph, a, b, j !== 2); }));
  }
  return list;
}
const all = jobs();
const runsOf = (job: Job) => job.parts.filter(part => part.kind === 'floor');

describe('directions against the drawn line, every floor', () => {
  it('samples each floor and floor change', () => {
    for (const scope of ['GF', '01', '02', 'GF>01 elevator', 'GF>01 escalator']) expect(all.some(job => job.scope === scope), scope).toBe(true);
    expect(all.some(job => job.scope.startsWith('01>02'))).toBe(true);
  });

  it('never says the wrong side, and never a turn where the line runs on', () => {
    const wrong: string[] = [], straight: string[] = [];
    for (const job of all) for (const step of job.steps) {
      if (step.kind !== 'turn') continue;
      const line = runsOf(job)[step.run].points, sign = step.side === 'left' ? -1 : 1;
      // Seen close up, and from further back for a bend spread over a long way.
      const near = seen(line, step.arc, 60), far = seen(line, step.arc, 150);
      if (near * sign < -20) wrong.push(`${job.name} ${step.type} ${Math.round(near)}`);
      else if (near * sign < 20 && far * sign < 20) straight.push(`${job.name} ${step.type} ${Math.round(near)}/${Math.round(far)}`);
    }
    expect(wrong).toEqual([]);
    expect(straight).toEqual([]);
  });

  it('has a step at every real corner of 45 degrees or more, except inside a sideways step', () => {
    const missed: string[] = [];
    for (const job of all) runsOf(job).forEach((part, run) => {
      const list = corners(part.points, 15);
      list.forEach((corner, i) => {
        if (Math.abs(corner.angle) < 45 || inSidestep(list, i) || intoDoor(job, run, corner)) return;
        const side = corner.angle < 0 ? 'left' : 'right';
        if (!job.steps.some(step => step.run === run && (step.kind === 'turn' || step.kind === 'destination') && step.side === side && Math.abs(step.arc - corner.arc) < 75)) missed.push(`${job.name} ${Math.round(corner.angle)} at ${Math.round(corner.arc)} of ${Math.round(routeArcLength(part.points))}`);
      });
    });
    expect(missed).toEqual([]);
  });

  // A second measure that knows nothing about sideways steps: between two straight runs longer than a corridor, the steps must account for the heading change.
  it('between long straight runs says every change of heading, the right way, and no turn where there is none', () => {
    const silent: string[] = [], against: string[] = [], invented: string[] = [];
    for (const job of all) runsOf(job).forEach((part, run) => {
      const p = part.points; let arc = 0; const arcs = p.map((q, i) => i ? arc += Math.hypot(q[0] - p[i - 1][0], q[1] - p[i - 1][1]) : 0);
      const keep = [0, ...corners(p, 15).map(corner => arcs.indexOf(corner.arc)), p.length - 1];
      const legs = keep.slice(1).map((v, i) => ({ a: arcs[keep[i]], b: arcs[v], v: minus(p[v], p[keep[i]]) })).filter(leg => leg.b - leg.a > 74);
      for (let i = 1; i < legs.length; i++) {
        const A = legs[i - 1], B = legs[i], change = degrees(A.v, B.v), want = Math.abs(change) < 45 ? 0 : Math.sign(change);
        const said = job.steps.filter(step => step.run === run && (step.kind === 'turn' || step.kind === 'destination') && step.arc > A.a + 20 && step.arc < B.b - 20 && step.arc >= A.b - 60 && step.arc <= B.a + 60).map(step => step.side === 'left' ? -1 : 1);
        const where = `${job.name} ${Math.round(change)} at ${Math.round(A.b)}-${Math.round(B.a)}`;
        // The one leftover, listed on purpose: before the 01 lift by (2487, 1311) the walk turns left, goes a corridor's width and turns right
        // into the lift. That is a sideways step of 73.5 units (under 74) on a slanted leg of 74.3, so only this measure sees a corner there.
        const lift = job.scope === '01>02 elevator' && run === 0 && Math.hypot(...minus(at(p, A.b), [2487, 1311])) < 2;
        if (want && !said.length) { if (!lift) silent.push(where); }
        else if (want && Math.abs(change) < 150 && said.length === 1 && said[0] !== want) against.push(where);
        else if (!want && Math.abs(change) < 20 && said.length === 1) invented.push(where);
      }
    });
    expect({ silent, against, invented }).toEqual({ silent: [], against: [], invented: [] });
  });

  it('takes a passed turn off the caption within 400 ms, and never says continue at a turn', () => {
    for (const language of ['en', 'ar'] as Language[]) for (const voice of [false, true]) {
      const bad: string[] = []; let onwards = 0;
      for (const job of all) {
        const plan = planSteps(job.steps, job.parts, language, voice);
        job.steps.forEach((step, i) => {
          if (plan.onwardMs[i] !== Infinity) onwards += 1;
          if (i && onwardAt(plan, progressAtStep(plan, i))) bad.push(`${job.name} previous/next on step ${i} lands on continue`);
          if (step.kind === 'turn' && onwardAt(plan, plan.nodeMs[i] / plan.totalMs - 1e-9)) bad.push(`${job.name} continue at turn ${i}`);
          if ((step.kind !== 'turn' && step.kind !== 'enter-corridor' && step.kind !== 'vertical') || !job.steps[i + 1]) return;
          const walk = job.parts.findIndex((part, k) => k > step.part && part.kind === 'floor');
          const passed = step.kind === 'vertical' ? job.parts.slice(0, walk).reduce((sum, part, k) => sum + part.duration * plan.factors[k], 0) : plan.nodeMs[i];
          // The dwell of a caption that only just came up may run over, never past the next point.
          const by = Math.min(Math.max(passed + 400, plan.announceMs[i] + 900), Math.max(passed + 400, plan.nodeMs[i + 1])) + 1;
          if (by < plan.totalMs - 1 && stepIndexAt(plan, by / plan.totalMs) === i && !onwardAt(plan, by / plan.totalMs)) bad.push(`${job.name} step ${i} still up ${Math.round(by - passed)} ms after`);
        });
      }
      expect(bad.slice(0, 10), `${language} voice ${voice}: ${bad.length}`).toEqual([]);
      expect(onwards).toBeGreaterThan(100);
    }
  });

  it('shows and speaks nothing ahead of the arrow, and shows each turn as it is taken (English and Arabic, voice on and off)', () => {
    for (const language of ['en', 'ar'] as Language[]) for (const voice of [false, true]) {
      const bad: string[] = [];
      for (const job of all) {
        const plan = planSteps(job.steps, job.parts, language, voice);
        job.steps.forEach((step, i) => {
          const T = plan.nodeMs[i];
          if (stepIndexAt(plan, progressAtStep(plan, i)) !== i) bad.push(`${job.name} previous/next does not land on step ${i}`);
          if (step.kind === 'turn' && stepIndexAt(plan, T / plan.totalMs - 1e-9) !== i) bad.push(`${job.name} turn ${i} not shown at its corner`);
          if (i && plan.announceMs[i] < Math.min(plan.nodeMs[i - 1], T) && job.steps[i - 1].kind !== 'vertical') bad.push(`${job.name} step ${i} shown before the previous point`);
          if (step.kind === 'arrival' && plan.announceMs[i] < plan.totalMs - 1e-6) bad.push(`${job.name} arrival early`);
          if (step.kind !== 'arrival' && plan.announceMs[i] > T + 1e-6) bad.push(`${job.name} step ${i} shown late`);
          if (plan.spoken[i] && i && plan.voiceStartMs[i] < plan.nodeMs[i - 1] - 1e-6 && job.steps[i - 1].kind !== 'vertical') bad.push(`${job.name} cue ${i} before the previous point`);
          if (plan.spoken[i] && step.kind !== 'arrival' && plan.voiceStartMs[i] > T + 400 + 1e-6) bad.push(`${job.name} cue ${i} after its turn`);
          if (plan.spoken[i] && step.kind === 'arrival' && plan.voiceStartMs[i] < plan.totalMs - 1e-6) bad.push(`${job.name} arrival spoken early`);
        });
        if (voiceIndexAt(plan, 1) >= 0 && !plan.spoken[voiceIndexAt(plan, 1)]) bad.push(`${job.name} voice index`);
      }
      expect(bad.slice(0, 10), `${language} voice ${voice}: ${bad.length}`).toEqual([]);
    }
  });
});

describe('cornersOf and turnsOf', () => {
  const summary = (points: Point[]) => cornersOf(points).map(corner => `${corner.angle < 0 ? 'left' : 'right'} ${Math.round(Math.abs(corner.angle))} at ${Math.round(corner.arc)}`);
  it('reads one corner through a fragment that points the wrong way', () => {
    expect(summary([[0, 0], [200, 0], [199.5, -0.4], [200, 200]])).toEqual(['right 90 at 200']);
  });
  it('reads nothing in fragments along a straight', () => {
    expect(summary([[0, 0], [100, 0], [99.6, 0.3], [200, 0.2], [200.3, -0.3], [400, 0]])).toEqual([]);
  });
  it('says nothing about a sideways step narrower than a corridor, and both turns of a wider one', () => {
    expect(summary([[0, 0], [200, 0], [200, 40], [400, 40]])).toEqual([]);
    expect(summary([[0, 0], [200, 0], [200, 120], [400, 120]])).toEqual(['right 90 at 200', 'left 90 at 320']);
  });
  it('counts a gentle curve by its total', () => {
    const curve: Point[] = [[-200, 0], ...Array.from({ length: 10 }, (_, i): Point => { const a = i / 9 * Math.PI / 3; return [200 * Math.sin(a), 200 * (1 - Math.cos(a))]; }), [200 * Math.sin(Math.PI / 3) + 100, 100 + 100 * Math.sqrt(3)]];
    const found = cornersOf(curve);
    expect(found).toHaveLength(1);
    expect(found[0].angle).toBeGreaterThan(45); expect(found[0].angle).toBeLessThan(65);
  });
  it('says the two turns of a way back round, never one U-turn', () => {
    expect(summary([[0, 0], [300, 0], [300, 60], [0, 60]])).toEqual(['right 90 at 300', 'right 90 at 360']);
  });
  it('keeps a corner right at the start', () => {
    expect(summary([[0, 0], [0, 30], [300, 30]])).toEqual(['left 90 at 30']);
  });
  it('turns the last corner into the side of the destination, not a turn as well', () => {
    const result = turnsOf({ points: [[0, 0], [300, 0], [300, 40]], door: 1 });
    expect(result.turns).toEqual([]); expect(result.destination).toEqual({ arc: 300, side: 'right' });
    const before = turnsOf({ points: [[0, 0], [300, 0], [300, -40], [300, -70]], door: 2 });
    expect(before.turns).toEqual([]); expect(before.destination).toEqual({ arc: 300, side: 'left' });
    const straight = turnsOf({ points: [[0, 0], [300, 0], [350, 0]], door: 1 });
    expect(straight.destination).toBeNull(); expect(straight.turns).toEqual([]);
  });
});
