'use client';
// Installs the decorative GF sofa batch after the ink has painted. The model and data load only on GF.
import { useEffect, useRef } from 'react';
import { useThree } from '@react-three/fiber';
import type { Group, InstancedMesh, MeshStandardMaterial } from 'three';
import type { Point } from '@wayfinding/map-engine';
import { useMapTheme } from '../a11y/a11y-store';
import { highContrastMapPalette } from '../palette';
import { cancelIdle, enqueueIdle } from '../../lib/idle-queue';

export function Seating({ centre, ready, forcedColors }: { centre: Point; ready: boolean; forcedColors: boolean }) {
  const group = useRef<Group>(null);
  const mesh = useRef<InstancedMesh | null>(null);
  const invalidate = useThree(state => state.invalidate);
  const theme = useMapTheme();
  const colour = forcedColors ? highContrastMapPalette.outline : theme.color('#E3CFAE');
  const currentColour = useRef(colour);

  useEffect(() => {
    currentColour.current = colour;
    if (!mesh.current) return;
    (mesh.current.material as MeshStandardMaterial).color.set(colour);
    invalidate();
  }, [colour, invalidate]);

  useEffect(() => {
    const parent = group.current!;
    return () => {
      if (!mesh.current) return;
      parent.remove(mesh.current);
      mesh.current.dispose();
      mesh.current = null;
    };
  }, []);

  useEffect(() => {
    if (!ready || mesh.current) return;
    const parent = group.current!;
    const key = 'seating:' + parent.uuid;
    let cancelled = false;
    let afterPaint = 0;
    const frame = requestAnimationFrame(() => {
      afterPaint = requestAnimationFrame(() => enqueueIdle({ key, step() {
        void Promise.all([import('./seatingModel'), import('@data/buildings/B03/GF.seating.json')])
          .then(([{ createSofaInstances }, { default: data }]) => {
            if (cancelled || data.floorId !== 'GF' || !data.placements.length) return;
            enqueueIdle({ key, step() {
              const start = performance.now();
              const batch = createSofaInstances(data.placements, centre);
              (batch.material as MeshStandardMaterial).color.set(currentColour.current);
              mesh.current = batch;
              parent.add(batch);
              if (process.env.NODE_ENV !== 'production') batch.userData.buildMs = performance.now() - start;
              invalidate();
              return true;
            } });
          })
          .catch(error => console.error('Unable to load GF seating', error));
        return true;
      } }));
    });
    return () => {
      cancelled = true;
      cancelAnimationFrame(frame);
      cancelAnimationFrame(afterPaint);
      cancelIdle(key);
    };
  }, [centre, ready, invalidate]);

  return <group ref={group} dispose={null} />;
}
