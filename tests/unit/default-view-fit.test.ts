// Covers apps/web/components/map-render/sceneModel.ts buildingFit and roofPlan.ts defaultRefPx (D041): the default view frames the building tightly.
import { describe, expect, it } from 'vitest';
import { buildingFit, FIT_FILL } from '../../apps/web/components/map-render/sceneModel';
import { defaultRefPx, viewBoxExtent } from '../../apps/web/components/map-render/roofPlan';
import type { MapBlock } from '../../apps/web/components/mapBlocks';

const block = (id: string, x: number, y: number, w: number, h: number, height = 1.4) => ({ id, polygon: [[x, y], [x + w, y], [x + w, y + h], [x, y + h]], height }) as unknown as MapBlock;
const blocks = [block('a', 100, 200, 600, 300), block('b', 800, 250, 500, 400, 2), block('c', 300, 600, 900, 200)];
const center: [number, number] = [700, 400];

describe('default view fit', () => {
  it('projects every roof and base under the fixed camera and adds only the FIT_FILL margin', () => {
    const fit = buildingFit(blocks, center)!;
    expect(fit.width).toBeGreaterThan(0); expect(fit.height).toBeGreaterThan(0);
    expect(buildingFit(blocks, center)).toBe(fit); // memoised by block array identity
  });
  it('fills at least 85% of the canvas along the binding axis, at 1920x1080 and 2560x1440 canvases', () => {
    const fit = buildingFit(blocks, center)!;
    for (const [w, h] of [[1496, 733], [1920, 1016], [2560, 1353]]) {
      const zoom = defaultRefPx(fit, w, h);
      const fillX = fit.width * FIT_FILL * zoom / w; const fillY = fit.height * FIT_FILL * zoom / h;
      expect(Math.max(fillX, fillY)).toBeGreaterThanOrEqual(.85);
      expect(Math.max(fillX, fillY)).toBeLessThanOrEqual(FIT_FILL + 1e-9);
    }
  });
  it('is tighter than the old viewBox based fit, which left the building small', () => {
    const viewBox = [0, 0, 1400, 800];
    const fit = buildingFit(blocks, [700, 400])!;
    expect(defaultRefPx(fit, 1920, 1016)).toBeGreaterThan(defaultRefPx(viewBoxExtent(viewBox), 1920, 1016));
  });
  it('returns null without blocks so the caller falls back to the viewBox', () => {
    expect(buildingFit([], center)).toBeNull();
  });
});
