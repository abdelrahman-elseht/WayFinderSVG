// Covers apps/web/components/map-render/roofPlan.ts roofPlanStepper: sliced planning yields exactly the layouts planRoofLayouts does.
import { describe, expect, it } from 'vitest';
import { planRoofLayouts, roofPlanStepper } from '../../apps/web/components/map-render/roofPlan';
import type { RoofLabelInput } from '../../apps/web/components/map-render/roofTextLayout';

const measure = (text: string) => ({ width: text.length * .55, ascent: .75, descent: .2 });
const inputs: RoofLabelInput[] = [0, 1, 2, 3].map(i => ({ id: `r${i}`, polygon: [[i * 400, 0], [i * 400 + 300, 0], [i * 400 + 300, 200], [i * 400, 200]], name: `Room ${i}`, code: `G-0${i}`, dir: 'ltr' as const }));

describe('roofPlanStepper', () => {
  it('fills the same cache entries as planRoofLayouts, a label at a time', () => {
    let calls = 0;
    const stepper = roofPlanStepper('stepper-a', inputs, measure, 12, 3, () => ++calls % 2 === 0);
    let rounds = 0;
    while (!stepper.step()) rounds++;
    expect(rounds).toBeGreaterThan(1);
    const sliced = planRoofLayouts('stepper-a', inputs, () => { throw new Error('cache miss'); }, 12, 3);
    const direct = planRoofLayouts('stepper-b', inputs, measure, 12, 3);
    expect(sliced).toEqual(direct);
  });
});
