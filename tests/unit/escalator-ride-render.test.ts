// D048: the ride line must draw after the (transparent) escalator model, or the treads paint over it (seen in the live app).
import { describe, expect, it } from 'vitest';
import { LineMaterial } from 'three-stdlib';
import { ROUTE_MATERIAL } from '../../apps/web/components/map-render/RouteLine';
import { landmarkModels } from '../../apps/web/components/map-render/landmarkModels';

describe('route line sorting against the escalator model', () => {
  it('the escalator is a transparent-pass object and the route line is too, so renderOrder (route 20+ over the landmark 0) decides', () => {
    expect(landmarkModels.escalator.material.transparent).toBe(true);
    const core = new LineMaterial({ linewidth: 8, worldUnits: false, ...ROUTE_MATERIAL });
    expect(core.transparent).toBe(true);
    expect(core.depthWrite).toBe(false);
    expect(core.depthTest).toBe(true);
    expect(core.opacity).toBe(1);
  });
});
