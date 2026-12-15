'use client';
// Installs a floor's cached decorative railing after its drawing paints.
import { useEffect, useRef } from 'react';
import { useThree } from '@react-three/fiber';
import { DoubleSide, Mesh, MeshBasicMaterial, MeshStandardMaterial, type Group } from 'three';
import type { Point } from '@wayfinding/map-engine';
import { useMapTheme } from '../a11y/a11y-store';
import { highContrastMapPalette } from '../palette';
import { cancelIdle, enqueueIdle } from '../../lib/idle-queue';

// Add an explicit loader when a floor has a source void file.
const load = { '01': () => import('@data/buildings/B03/01.void.json') };
type RailingGeometry = NonNullable<ReturnType<typeof import('./voidRailingModel').buildVoidRailingGeometry>>;
type RailingAssets = RailingGeometry & { glassMaterial: MeshBasicMaterial; metalMaterial: MeshStandardMaterial };
const floorAssets = new Map<string, RailingAssets | null>();

export function VoidRailing({ floorId, centre, ready, forcedColors }: {
  floorId: string; centre: Point; ready: boolean; forcedColors: boolean;
}) {
  const group = useRef<Group>(null);
  const installed = useRef<{ meshes: Mesh[]; paint: () => void } | null>(null);
  const invalidate = useThree(state => state.invalidate);
  const theme = useMapTheme();
  const appearance = useRef({ theme, forcedColors });

  useEffect(() => {
    appearance.current = { theme, forcedColors };
    installed.current?.paint();
  }, [theme, forcedColors]);

  useEffect(() => {
    const parent = group.current;
    return () => {
      if (installed.current) {
        parent?.remove(...installed.current.meshes);
        installed.current = null;
      }
    };
  }, [floorId, centre]);

  useEffect(() => {
    if (!ready || installed.current || !Object.hasOwn(load, floorId)) return;
    const parent = group.current!;
    const key = 'void-railing:' + parent.uuid;
    let cancelled = false;
    let afterPaint = 0;
    const frame = requestAnimationFrame(() => {
      afterPaint = requestAnimationFrame(() => enqueueIdle({ key, step() {
        void Promise.all([
          load[floorId as keyof typeof load](), import('./voidRailingModel'),
          import('./landmarkModels'),
        ]).then(([{ default: data }, { buildVoidRailingGeometry }, { landmarkFinishes }]) => {
          if (cancelled || data.floorId !== floorId) return;
          enqueueIdle({ key, step() {
            const cacheKey = `${floorId}:${centre.join(',')}`;
            if (!floorAssets.has(cacheKey)) {
              const geometry = buildVoidRailingGeometry(data, centre);
              floorAssets.set(cacheKey, geometry && {
                ...geometry,
                glassMaterial: new MeshBasicMaterial({
                  side: DoubleSide, transparent: true, opacity: .26,
                  depthWrite: false, forceSinglePass: true, toneMapped: false,
                }),
                metalMaterial: new MeshStandardMaterial({ roughness: .55, metalness: .15 }),
              });
            }
            const assets = floorAssets.get(cacheKey);
            if (!assets) return true;
            const { glassMaterial, metalMaterial } = assets;
            const glass = new Mesh(assets.glass, glassMaterial);
            const metal = new Mesh(assets.metal, metalMaterial);
            glass.name = 'void-railing-glass';
            metal.name = 'void-railing-metal';
            // Draw after the raster (0), before roof names (6) and the route (20+).
            glass.renderOrder = 3;
            installed.current = {
              meshes: [glass, metal],
              paint() {
                const { theme, forcedColors } = appearance.current;
                glassMaterial.color.set(forcedColors ? highContrastMapPalette.roomSide : theme.color(landmarkFinishes.glass));
                metalMaterial.color.set(forcedColors ? highContrastMapPalette.outline : theme.color(landmarkFinishes.steel));
                invalidate();
              },
            };
            parent.add(glass, metal);
            installed.current.paint();
            return true;
          } });
        }).catch(error => console.error('Unable to load void railing', error));
        return true;
      } }));
    });
    return () => {
      cancelled = true;
      cancelAnimationFrame(frame);
      cancelAnimationFrame(afterPaint);
      cancelIdle(key);
    };
  }, [floorId, centre, ready, invalidate]);

  return Object.hasOwn(load, floorId) ? <group ref={group} dispose={null} /> : null;
}
