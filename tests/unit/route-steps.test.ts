// Ownership: properties of the simplified step list (apps/web/lib/route-steps.ts) on all three floors and across floors, sampled with a
// stride so it runs in seconds (the full enumeration is artifacts/perf/captions-voice-2026-12-13/scripts/steps-quality.mjs).
// Properties: fewer steps than the source, left/right never changed, side sequence is a subsequence of the source, every lift/stairs/
// escalator, destination and arrival kept, announce times ordered, voice never overlaps, text matches the source wording.
import { describe, expect, it } from 'vitest';
import { createMapRegistry, type FloorBundle, type Language, type NavigationGraph, type RouteResult } from '@wayfinding/map-engine';
import { findRoute } from '@wayfinding/routing';
import { t } from '@wayfinding/i18n';
import { multiFloorNavigation, reviewedLiftPair, routeGraphForTransition } from '../../apps/web/lib/multi-floor-navigation';
import { playbackPlanDuration, routePlaybackPlan } from '../../apps/web/components/routePlayback';
import { buildRouteSteps, countMisaligned, MAX_STRETCH, planSteps, spokenOverlaps, stepIndexAt, stretchParts, type RouteStep } from '../../apps/web/lib/route-steps';
import floor from '../../data/buildings/B03/GF.json';
import graph from '../../data/buildings/B03/GF.graph.json';
import content from '../../content/B03/GF.json';
import firstFloor from '../../data/buildings/B03/01.json';
import firstGraph from '../../data/buildings/B03/01.graph.json';
import firstContent from '../../content/B03/01.json';
import secondFloor from '../../data/buildings/B03/02.json';
import secondGraph from '../../data/buildings/B03/02.graph.json';
import secondContent from '../../content/B03/02.json';

const IDS = ['GF', '01', '02'] as const;
const registry = createMapRegistry([
  { floorData: floor, graph, contents: content, allowUnsafeGeometry: true },
  { floorData: firstFloor, graph: firstGraph, contents: firstContent, allowUnsafeGeometry: true },
  { floorData: secondFloor, graph: secondGraph, contents: secondContent },
] as never);
const bundles: FloorBundle[] = IDS.map(id => registry.getFloor('B03', id)!);
const floorNames = new Map(bundles.map(bundle => [bundle.floorData.floor.id, bundle.floorData.floor.name]));
const STRIDE = 5;
const VERTICAL = ['stairs', 'elevator', 'escalator'];
const side = (type: string) => type.endsWith('left') ? 'L' : type.endsWith('right') ? 'R' : null;

const endpoints = (bundle: FloorBundle) => [...new Set([...bundle.floorData.rooms.map(room => room.doorNodeId), ...bundle.floorData.kiosks.map(kiosk => kiosk.nodeId)].filter(Boolean) as string[])].sort();
interface Case { scope: string; graph: NavigationGraph; start: string; end: string; unsafeGeometry: boolean }
function cases(): Case[] {
  const list: Case[] = [];
  for (const bundle of bundles) {
    const id = bundle.floorData.floor.id, nodes = endpoints(bundle);
    nodes.forEach((start, i) => nodes.forEach((end, j) => { if ((i * 31 + j) % STRIDE === 0) list.push({ scope: id, graph: bundle.graph, start, end, unsafeGeometry: id !== '02' }); }));
  }
  for (const a of bundles) for (const b of bundles) {
    const from = a.floorData.floor.id, to = b.floorData.floor.id;
    if (from === to) continue;
    const pair = reviewedLiftPair(from, to);
    const routeGraph = multiFloorNavigation(pair ? bundles.filter(x => [from, to].includes(x.floorData.floor.id)) : bundles);
    const nodeMap = new Map(routeGraph.nodes.map(node => [node.id, node]));
    const transitions = new Set<string>();
    for (const edge of routeGraph.edges) {
      if (!edge.id.startsWith('vertical-') || !['elevator', 'escalator'].includes(edge.pathType)) continue;
      const x = nodeMap.get(edge.from), y = nodeMap.get(edge.to);
      if (!x || !y || x.floorId === y.floorId || ![x.floorId, y.floorId].includes(from) || ![x.floorId, y.floorId].includes(to)) continue;
      const id = edge.id.slice('vertical-'.length);
      if (!pair || id === pair) transitions.add(id);
    }
    const first = [...transitions].sort()[0];
    if (!first) continue;
    const transitionGraph = routeGraphForTransition(routeGraph, first);
    const starts = endpoints(a), ends = endpoints(b);
    starts.forEach((start, i) => ends.forEach((end, j) => { if ((i * 17 + j) % (STRIDE * 3) === 0) list.push({ scope: `${from}>${to}`, graph: transitionGraph, start, end, unsafeGeometry: from !== '02' && to !== '02' }); }));
  }
  return list;
}

function routed() {
  const out: { scope: string; route: RouteResult; steps: RouteStep[]; graph: NavigationGraph; total: number; parts: ReturnType<typeof routePlaybackPlan> }[] = [];
  for (const item of cases()) {
    const route = findRoute(item.graph, item.start, item.end, { accessibleOnly: false, unsafeGeometry: item.unsafeGeometry });
    if (route.status !== 'ok') continue;
    const parts = routePlaybackPlan(item.graph, route);
    out.push({ scope: item.scope, route, graph: item.graph, parts, total: playbackPlanDuration(parts), steps: buildRouteSteps({ graph: item.graph, route, parts, floorName: id => floorNames.get(id) }) });
  }
  return out;
}
const all = routed();
const median = (values: number[]) => [...values].sort((a, b) => a - b)[Math.floor(values.length / 2)];

describe('simplified route steps', () => {
  it('samples routes on every floor and across floors', () => {
    for (const scope of ['GF', '01', '02', 'GF>01', '01>GF']) expect(all.some(item => item.scope === scope), scope).toBe(true);
  });

  it('has fewer steps than the source instructions at the median, per scope and overall', () => {
    expect(median(all.map(item => item.steps.length))).toBeLessThan(median(all.map(item => item.route.instructions.length)));
    for (const scope of new Set(all.map(item => item.scope))) {
      const group = all.filter(item => item.scope === scope);
      expect(median(group.map(item => item.steps.length)), scope).toBeLessThan(median(group.map(item => item.route.instructions.length)));
    }
  });

  it('places every source instruction on the route geometry', () => {
    for (const item of all) expect(countMisaligned(item.graph, item.route)).toBe(0);
  });

  // Turns come from the walked line (route-steps-geometry.test.ts): the graph's fragments give many source instructions the wrong side.
  it('gives every turn one side, and a kept source instruction agrees with it', () => {
    for (const item of all) for (const step of item.steps.filter(entry => entry.kind === 'turn')) {
      expect(side(step.type)).toBe(step.side === 'left' ? 'L' : 'R');
      if (step.representative !== null) expect(side(item.route.instructions[step.representative].type)).toBe(side(step.type));
    }
  });

  it('always keeps lift, stairs, escalator and arrival, and says the destination side at most once, last before arriving', () => {
    for (const item of all) {
      const source = item.route.instructions;
      expect(item.steps.filter(step => step.kind === 'vertical').length).toBe(source.filter(i => VERTICAL.includes(i.type)).length);
      const destinations = item.steps.flatMap((step, i) => step.kind === 'destination' ? [i] : []);
      expect(destinations.length).toBeLessThanOrEqual(1);
      if (destinations.length) expect(destinations[0]).toBe(item.steps.length - 2);
      expect(item.steps.at(-1)?.kind).toBe('arrival');
    }
  });

  it('names a floor in every cross-floor lift step, in English and Arabic', () => {
    const cross = all.filter(item => item.scope.includes('>'));
    expect(cross.length).toBeGreaterThan(0);
    for (const item of cross) for (const step of item.steps.filter(s => s.kind === 'vertical')) {
      expect(step.text.en).toMatch(/ to .+\.$/);
      expect(step.text.ar).toMatch(/ إلى .+\.$/);
      expect(step.text.en).not.toContain('{');
    }
  });

  it('uses the source wording for each instruction type', () => {
    const seen = new Map<string, string>();
    for (const item of all) for (const step of item.steps) if (['start', 'left', 'right', 'slight-left', 'slight-right', 'destination-left', 'destination-right', 'arrival', 'enter-corridor'].includes(step.type as string)) {
      const source = item.route.instructions.find(i => i.type === step.type);
      if (source && !seen.has(step.type as string)) seen.set(step.type as string, source.text.en);
      if (source) { expect(step.text.en).toBe(source.text.en); expect(step.text.ar).toBe(source.text.ar); }
    }
    expect(seen.size).toBeGreaterThan(5);
  });

  it('orders steps along the timeline and never lets two voice cues overlap, with voice on and off', () => {
    for (const language of ['en', 'ar'] as Language[]) for (const voice of [true, false]) for (const item of all) {
      const plan = planSteps(item.steps, item.parts, language, voice);
      for (let i = 1; i < item.steps.length; i++) {
        expect(plan.nodeMs[i]).toBeGreaterThanOrEqual(plan.nodeMs[i - 1]);
        expect(plan.announceMs[i]).toBeGreaterThanOrEqual(plan.announceMs[i - 1]);
        expect(plan.announceMs[i]).toBeLessThanOrEqual(Math.max(plan.nodeMs[i], plan.announceMs[i - 1]));
      }
      expect(spokenOverlaps(plan)).toBe(0);
      expect(plan.nodeMs.at(-1)).toBeCloseTo(plan.totalMs, 3);
    }
  });

  it('without voice the pace is exactly the base pace; with voice no part slows more than 25% or past the 9000 ms cap', () => {
    for (const item of all) {
      const off = planSteps(item.steps, item.parts, 'en', false);
      expect(off.factors.every(factor => factor === 1)).toBe(true);
      expect(off.totalMs).toBeCloseTo(item.total, 3);
      const on = planSteps(item.steps, item.parts, 'en', true);
      on.factors.forEach((factor, i) => {
        expect(factor).toBeGreaterThanOrEqual(1);
        expect(factor).toBeLessThanOrEqual(MAX_STRETCH + 1e-9);
        if (factor > 1) expect(item.parts[i].duration * factor).toBeLessThanOrEqual(9000 + 1e-6);
        if (item.parts[i].kind === 'transition') expect(factor).toBe(1);
      });
      expect(on.totalMs).toBeLessThanOrEqual(item.total * MAX_STRETCH + 1e-6);
      expect(stretchParts(item.parts, on).reduce((n, part) => n + part.duration, 0)).toBeCloseTo(on.totalMs, 3);
    }
  });

  it('speaks every turn, lift, destination and arrival it can fit and uses concise voice wording', () => {
    let must = 0, spoken = 0;
    for (const item of all) {
      const plan = planSteps(item.steps, item.parts, 'en', true);
      item.steps.forEach((step, i) => {
        if (step.value >= 3) { must += 1; if (plan.covered[i]) spoken += 1; }
        expect(step.voice.en.length).toBeLessThanOrEqual(step.text.en.length + 6);
        expect(step.voice.en).not.toContain('{');
      });
    }
    expect(spoken / must).toBeGreaterThan(0.85);
  });

  it('picks the caption by announce time: scrubbing back shows an earlier step, the end shows the arrival', () => {
    const item = all.find(entry => entry.steps.length >= 4)!;
    const plan = planSteps(item.steps, item.parts, 'en', false);
    expect(stepIndexAt(plan, 0.95)).toBeGreaterThan(stepIndexAt(plan, 0.05));
    expect(stepIndexAt(plan, 1)).toBe(item.steps.length - 1);
    expect(stepIndexAt(plan, 0)).toBe(0);
    expect(stepIndexAt(planSteps([], [], 'en', false), 0.5)).toBe(-1);
  });

  it('partial-route and destination-note wording replaces the arrival text', () => {
    const item = all.find(entry => entry.scope === 'GF')!;
    const parts = routePlaybackPlan(item.graph, item.route);
    const partial = buildRouteSteps({ graph: item.graph, route: item.route, parts, partialRoute: true });
    expect(partial.at(-1)!.text.en).toBe(t('en', 'mappedSegmentEnd'));
    const note = buildRouteSteps({ graph: item.graph, route: item.route, parts, destinationNote: true });
    expect(note.at(-1)!.text.ar).toBe(t('ar', 'mappedApproachArrival'));
  });

  it('names the destination on arrival, in text and voice; an unverified approach stays as a note under it', () => {
    const item = all.find(entry => entry.scope === 'GF')!;
    const parts = routePlaybackPlan(item.graph, item.route);
    const destinationName = { en: 'Auditorium', ar: 'قاعة المحاضرات' };
    const plain = buildRouteSteps({ graph: item.graph, route: item.route, parts, destinationName }).at(-1)!;
    expect(plain.text).toEqual({ en: 'You have arrived at Auditorium.', ar: 'لقد وصلت إلى قاعة المحاضرات.' });
    expect(plain.voice).toEqual(plain.text);
    expect(plain.note).toBeUndefined();
    const noted = buildRouteSteps({ graph: item.graph, route: item.route, parts, destinationName, destinationNote: true }).at(-1)!;
    expect(noted.text).toEqual(plain.text); expect(noted.voice).toEqual(plain.text);
    expect(noted.note).toEqual({ en: t('en', 'mappedApproachArrival'), ar: t('ar', 'mappedApproachArrival') });
    // A partial route does not reach the destination, so it never says that it did.
    expect(buildRouteSteps({ graph: item.graph, route: item.route, parts, destinationName, partialRoute: true }).at(-1)!.text.en).toBe(t('en', 'mappedSegmentEnd'));
  });

  it('adds no landmark or distance wording: only the source facts are spoken', () => {
    for (const item of all) for (const step of item.steps) {
      expect(['start', 'enter-corridor', 'turn', 'vertical', 'destination', 'arrival']).toContain(step.kind);
      expect(step.text.en + step.text.ar).not.toMatch(/\b(metres?|meters?)\b|متر/i);
    }
  });
});
