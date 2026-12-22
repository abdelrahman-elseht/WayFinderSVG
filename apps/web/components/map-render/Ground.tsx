'use client';
// Owns: mounting a floor's 3D ground (D140) and its colours: one unlit mesh that takes no clicks. It ships with the map's code, so it is there in the
// first frame and nothing is downloaded for it.
// Does not own: its shape (groundModel.ts, data/buildings/B03/<floor>.ground.json) or what stands on it (FloorLayer.tsx).
import { useEffect, useLayoutEffect } from 'react';
import { useThree } from '@react-three/fiber';
import { DoubleSide, MeshBasicMaterial } from 'three';
import type { Point } from '@wayfinding/map-engine';
import gf from '@data/buildings/B03/GF.ground.json';
import first from '@data/buildings/B03/01.ground.json';
import second from '@data/buildings/B03/02.ground.json';
import { useMapTheme } from '../a11y/a11y-store';
import { highContrastMapPalette } from '../palette';
import { buildGround, paintGround, type GroundData, type GroundModel } from './groundModel';

const DATA: Record<string, GroundData | undefined> = { GF: gf, '01': first, '02': second };
const models = new Map<string, GroundModel>();
/** One model per floor for the life of the page. A floor without ground data has none. */
export function groundModelFor(floorId: string, centre: Point): GroundModel | null {
  const data = DATA[floorId];
  if (!data) return null;
  const key = `${floorId}|${centre}`;
  let model = models.get(key);
  if (!model) { model = buildGround(data, centre); models.set(key, model); }
  return model;
}

let shared: MeshBasicMaterial | undefined;
const noRaycast = () => null;

export function Ground({ floorId, centre, forcedColors, light = false }: { floorId: string; centre: Point; forcedColors: boolean; /** Phones: no trees. */ light?: boolean }) {
  const invalidate = useThree(state => state.invalidate);
  const { palette } = useMapTheme();
  const model = groundModelFor(floorId, centre);
  const trees = !light && !forcedColors;
  useLayoutEffect(() => {
    if (!model) return;
    paintGround(model, forcedColors ? highContrastMapPalette : palette);
    model.geometry.setDrawRange(0, trees ? model.vertexCount : model.withoutTrees);
  }, [model, palette, forcedColors, trees]);
  useEffect(() => { invalidate(); }, [model, palette, forcedColors, trees, invalidate]);
  if (!model) return null;
  shared ??= new MeshBasicMaterial({ vertexColors: true, side: DoubleSide, toneMapped: false });
  return <mesh name="ground" geometry={model.geometry} material={shared} raycast={noRaycast} dispose={null} />;
}
