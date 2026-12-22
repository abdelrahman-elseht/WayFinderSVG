// Owns: what the closures in force do to one journey: nothing, another way, or no way at all, and which closure is the cause. It compares each way
// with the route the visitor would have without closures, so a place that never had a route is not blamed on maintenance (plan, section 11, rules 6 to 9).
// Does not own: the graphs (journey.ts), the wording (components/closures/closure-text.ts) or what is offered instead (similar-places.ts).
// Tests: tests/integration/closures.test.ts
import type { NavigationGraph, RouteResult } from '@wayfinding/map-engine';
import { closedEdges } from '../../../packages/routing/src/apply-closures';
import { journeyOf, type JourneyInput } from './journey';
import type { VerticalType } from './multi-floor-navigation';
import { routeOfWay } from './route-prep';
import type { PublicClosure } from './venue';

export interface WayState {
  transitionId: VerticalType | null;
  graph: NavigationGraph;
  route: RouteResult;
  /** There is a route now. */
  available: boolean;
  /** The closure that takes this way's usual route: with `available` the route goes another way, without it there is none. */
  closure?: PublicClosure;
}
export interface ClosureInput extends Omit<JourneyInput, 'closures'> { closures: readonly PublicClosure[]; accessibleOnly: boolean }

/** The first closure on a route, or undefined. */
export function closureOn(graph: NavigationGraph, route: RouteResult, closures: readonly PublicClosure[]): PublicClosure | undefined {
  if (!closures.length || route.status !== 'ok') return undefined;
  const closed = closedEdges(graph, closures);
  const id = route.edgeIds.map(edge => closed.get(edge)).find(Boolean);
  return id === undefined ? undefined : closures.find(item => item.id === id);
}

/** Every way of the journey, or null while a floor is not loaded. One way (`transitionId` null) on a single floor. */
export function wayStates(input: ClosureInput): WayState[] | null {
  const now = journeyOf(input);
  if (!now) return null;
  const usual = input.closures.length ? journeyOf({ ...input, closures: undefined }) : null;
  return now.ways.map(way => {
    const route = routeOfWay(now, way, input.accessibleOnly);
    const before = usual?.ways.find(item => item.transitionId === way.transitionId);
    const closure = before && before.graph !== way.graph ? closureOn(before.graph, routeOfWay(usual!, before, input.accessibleOnly), input.closures) : undefined;
    return { transitionId: way.transitionId, graph: way.graph, route, available: route.status === 'ok', ...(closure && { closure }) };
  });
}

/** The closure that leaves a place with no way at all; undefined when it can be reached, or could not be reached before either. */
export const blockingClosure = (ways: readonly WayState[] | null): PublicClosure | undefined =>
  ways?.some(way => way.available) ? undefined : ways?.find(way => way.closure)?.closure;
