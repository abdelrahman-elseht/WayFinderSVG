'use client';
// Loads reviewed column data and installs the floor's single column batch after the drawing paints.
import { useEffect, useRef } from 'react';
import { useThree } from '@react-three/fiber';
import type { Group, InstancedMesh, MeshStandardMaterial } from 'three';
import type { Point } from '@wayfinding/map-engine';
import { useMapTheme } from '../a11y/a11y-store';
import { highContrastMapPalette } from '../palette';
import { cancelIdle, enqueueIdle } from '../../lib/idle-queue';

const load = {
  GF: () => import('@data/buildings/B03/GF.columns.json'),
  '01': () => import('@data/buildings/B03/01.columns.json'),
  '02': () => import('@data/buildings/B03/02.columns.json'),
};

export function Columns({ floorId, centre, ready, forcedColors }: {
  floorId: string; centre: Point; ready: boolean; forcedColors: boolean;
}) {
  const group = useRef<Group>(null);
  const mesh = useRef<InstancedMesh | null>(null);
  const handled = useRef(false);
  const invalidate = useThree(state => state.invalidate);
  const theme = useMapTheme();
  const colour = forcedColors ? highContrastMapPalette.roomSide : theme.color('#EBEDF0');
  const currentColour = useRef(colour);

  useEffect(() => {
    currentColour.current = colour;
    if (mesh.current) {
      (mesh.current.material as MeshStandardMaterial).color.set(colour);
      invalidate();
    }
  }, [colour, invalidate]);

  useEffect(() => {
    const parent = group.current!;
    return () => {
      if (mesh.current) {
        parent.remove(mesh.current);
        mesh.current.dispose();
        mesh.current = null;
      }
      handled.current = false;
    };
  }, [floorId, centre]);

  useEffect(() => {
    if (!ready || handled.current || !(floorId in load)) return;
    const parent = group.current!;
    const key = 'columns:' + parent.uuid;
    let cancelled = false;
    let nextFrame = 0;
    const frame = requestAnimationFrame(() => {
      nextFrame = requestAnimationFrame(() => enqueueIdle({ key, step() {
        void load[floorId as keyof typeof load]().then(async ({ default: data }) => {
          if (cancelled) return;
          if (!data.columns.length) { handled.current = true; return; }
          const { createColumnInstances } = await import('./columnModel');
          if (cancelled) return;
          enqueueIdle({ key, step() {
            const start = performance.now();
            const batch = createColumnInstances(data.columns, centre);
            handled.current = true;
            if (!batch) return true;
            (batch.material as MeshStandardMaterial).color.set(currentColour.current);
            mesh.current = batch;
            parent.add(batch);
            if (process.env.NODE_ENV !== 'production') batch.userData.buildMs = performance.now() - start;
            invalidate();
            return true;
          } });
        }).catch(error => console.error('Unable to load floor columns', error));
        return true;
      } }));
    });
    return () => {
      cancelled = true;
      cancelAnimationFrame(frame);
      cancelAnimationFrame(nextFrame);
      cancelIdle(key);
    };
  }, [floorId, centre, ready, invalidate]);

  return <group ref={group} dispose={null} />;
}
