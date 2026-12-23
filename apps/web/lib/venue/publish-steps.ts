// Owns: the list of checks and fill-ins that run on the server when staff press Publish, before the strict validation. A step may change the data (points: work out `link`) and report problems.
// A feature adds its step in its own file and one line in PUBLISH_STEPS. Steps must be repeatable: publishing again without a change gives the same data.
import { linkPointsStep } from '../venue-points';
import { dropDeletedPointsStep } from './categories';
import type { VenueData, VenueProblem } from './types';

export type PublishStep = (data: VenueData) => Promise<{ data: VenueData; problems: VenueProblem[] }>;
export const PUBLISH_STEPS: PublishStep[] = [
  linkPointsStep,
  dropDeletedPointsStep,
];
export async function runPublishSteps(data: VenueData, steps: readonly PublishStep[] = PUBLISH_STEPS): Promise<{ data: VenueData; problems: VenueProblem[] }> {
  const problems: VenueProblem[] = [];
  for (const step of steps) { const result = await step(data); data = result.data; problems.push(...result.problems); }
  return { data, problems };
}
