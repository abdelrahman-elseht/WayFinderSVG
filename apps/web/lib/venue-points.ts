// Owns: the links of points on the server (feature 2): working them out when staff press Publish, and checking them against the paths that are published
// now each time the venue is sent out. Paths can be redrawn in /admin after a point was published: such a point is linked again, or left out of what
// visitors get until staff move it. The venue file itself is not touched by that. Server only.
// Does not own: how a link is found (point-linking.ts), the rules of a point (venue/points.ts) or the CMS tab, which checks by itself in the browser.
import type { FloorBundle } from '@wayfinding/map-engine';
import { attachPoints } from '../../../packages/routing/src/attach-point';
import { pointLinkerFor } from './point-linking';
import { publishedFloorBundles } from './published-floors';
import type { VenuePoint } from './venue';
import type { PublishStep } from './venue/publish-steps';

const bundleFor = (bundles: readonly FloorBundle[], point: VenuePoint) => bundles.find(bundle => bundle.floorData.floor.id === point.floorId);

/** Publish step: every point gets its link from the published paths. The strict check then refuses an active point without one. */
export const linkPointsStep: PublishStep = async data => {
  if (!data.points.length) return { data, problems: [] };
  const bundles = await publishedFloorBundles();
  return {
    data: { ...data, points: data.points.map(point => { const bundle = bundleFor(bundles, point); return { ...point, link: bundle ? pointLinkerFor(bundle)(point.point) : null }; }) },
    problems: [],
  };
};

let last: { points: readonly VenuePoint[]; graphs: FloorBundle['graph'][]; result: VenuePoint[] } | null = null;
/** The published points whose link fits the published paths; the same array while nothing changed. */
export function reachablePoints(points: VenuePoint[], bundles: readonly FloorBundle[]): VenuePoint[] {
  if (!points.length) return points;
  const graphs = bundles.map(bundle => bundle.graph);
  if (last && last.points === points && last.graphs.length === graphs.length && last.graphs.every((graph, i) => graph === graphs[i])) return last.result;
  const result = points.flatMap(point => {
    const bundle = bundleFor(bundles, point);
    if (!bundle) return [];
    if (point.link && attachPoints(bundle.graph, [{ ...point, link: point.link }]).nodeIds.size) return [point];
    const link = pointLinkerFor(bundle)(point.point);
    return link ? [{ ...point, link }] : [];
  });
  last = { points, graphs, result: result.length === points.length && result.every((point, i) => point === points[i]) ? points : result };
  return last.result;
}
