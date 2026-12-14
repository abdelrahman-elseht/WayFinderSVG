'use client';
// Mounts the GF kiosk model after the floor ink paints. Routing owns the start pin.
import { useEffect, useRef } from 'react';
import { useThree } from '@react-three/fiber';
import type { Group } from 'three';
import type { Point } from '@wayfinding/map-engine';
import { cancelIdle, enqueueIdle } from '../../lib/idle-queue';
import { highContrastMapPalette } from '../palette';

export function WayfindingKiosk({ centre, ready, forcedColors }: {
  centre: Point;
  ready: boolean;
  forcedColors: boolean;
}) {
  const group = useRef<Group>(null);
  const updateContrast = useRef<((forced: boolean) => void) | undefined>(undefined);
  const contrast = useRef(forcedColors);
  const invalidate = useThree(state => state.invalidate);

  useEffect(() => {
    contrast.current = forcedColors;
    updateContrast.current?.(forcedColors);
  }, [forcedColors]);

  useEffect(() => {
    if (!ready) return;
    const parent = group.current!;
    const key = 'kiosk:' + parent.uuid;
    let cancelled = false;
    let afterPaint = 0;
    let mesh: ReturnType<typeof import('./kioskModel').createKioskMesh> | undefined;
    const frame = requestAnimationFrame(() => {
      afterPaint = requestAnimationFrame(() => enqueueIdle({ key, step() {
        void import('./kioskModel').then(({ createKioskMesh, setKioskContrast }) => {
          if (cancelled) return;
          enqueueIdle({ key, step() {
            const kiosk = mesh = createKioskMesh(centre);
            updateContrast.current = forced => {
              setKioskContrast(kiosk, forced ? highContrastMapPalette.roomSide : undefined,
                forced ? highContrastMapPalette.door : undefined);
              invalidate();
            };
            parent.add(kiosk);
            updateContrast.current(contrast.current);
            return true;
          } });
        }).catch(error => console.error('Unable to load GF kiosk model', error));
        return true;
      } }));
    });
    return () => {
      cancelled = true;
      cancelAnimationFrame(frame);
      cancelAnimationFrame(afterPaint);
      cancelIdle(key);
      updateContrast.current = undefined;
      if (mesh) {
        parent.remove(mesh);
        mesh.dispose();
      }
    };
  }, [centre, ready, invalidate]);

  return <group ref={group} dispose={null} />;
}
