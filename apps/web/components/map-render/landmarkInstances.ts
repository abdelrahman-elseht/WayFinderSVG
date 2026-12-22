// Owns per-floor placement and instance buffers. Shared geometry and materials outlive these batches.
import { InstancedMesh, Matrix4, type Group } from 'three';
import type { MapTheme } from '../a11y/colour-modes';
import type { LandmarkProps } from './Landmarks';
import { landmarkModels } from './landmarkModels';
import { equipmentMatrix, restroomMatrix } from './landmarkPlacement';
import { registerFadeTarget } from './followFade';
import { hasPlannedTiers, planKey, planRoofLayouts, ROOF_TIER_ZOOMS, type ViewSize } from './roofPlan';
import { sharedCanvasMeasure } from './roofMeasure';

export function installLandmarks(parent: Group, props: Omit<LandmarkProps, 'onSelect'>, theme: MapTheme, invalidate: () => void, view?: ViewSize) {
  const { input, blocks, center, roofBlocks, refPx, forcedColors } = props;
  const start = performance.now();
  const key = planKey(input.floor.id, input.language, refPx, roofBlocks, view);
  const count = hasPlannedTiers(key, ROOF_TIER_ZOOMS.length) ? ROOF_TIER_ZOOMS.length : 1;
  // Read only warmed layouts. Planning missing tiers here would block the kiosk.
  const labels = !forcedColors && hasPlannedTiers(key, count)
    ? planRoofLayouts(key, roofBlocks, sharedCanvasMeasure().measure, refPx, count) : [];
  const batches: InstancedMesh[] = [];
  const byId = new Map<string, { mesh: InstancedMesh; index: number; matrix: Matrix4 }>();
  function batch(kind: keyof typeof landmarkModels, places: { id: string; matrix: Matrix4 }[]) {
    if (!places.length) return;
    const model = landmarkModels[kind];
    model.paint(theme, forcedColors);
    const mesh = new InstancedMesh(model.geometry, model.material, places.length);
    mesh.name = kind;
    if (kind !== 'elevator' || !props.liftLobbyId) mesh.raycast = () => {};
    places.forEach(({ id, matrix }, index) => {
      mesh.setMatrixAt(index, matrix);
      byId.set(id, { mesh, index, matrix });
    });
    batches.push(mesh);
    parent.add(mesh);
  }
  batch('restroom', blocks.filter(b => b.category === 'restroom').map(b => {
    const ink = labels.flatMap(tier => { const label = tier.find(item => item.id === b.id); return label ? [...label.lines.map(line => line.quad), ...(label.logo ? [label.logo.quad] : [])] : []; });
    return { id: b.id, matrix: restroomMatrix(b.polygon, center, ink) };
  }));
  for (const kind of ['elevator','escalator'] as const) {
    batch(kind, (input.mapFeatures ?? []).filter(f => f.kind === kind).map(f => ({ id: f.id, matrix: equipmentMatrix(f, center) })));
  }
  const hidden = new Matrix4().makeScale(0,0,0);
  const unregister = registerFadeTarget((id, opacity) => {
    const item = byId.get(id);
    if (!item) return;
    item.mesh.setMatrixAt(item.index, opacity < .999 ? hidden : item.matrix);
    item.mesh.instanceMatrix.needsUpdate = true;
    invalidate();
  });
  if (process.env.NODE_ENV !== 'production') parent.userData.build = { ms: performance.now()-start, count, ids: [...byId.keys()] };
  return () => {
    unregister();
    for (const mesh of batches) { parent.remove(mesh); mesh.dispose(); }
  };
}
