'use client';
// Owns post-paint installation and cleanup of one floor's instance buffers. Models live across floors.
import { useEffect, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import type { Group } from 'three';
import type { Point } from '@wayfinding/map-engine';
import { useMapTheme } from '../a11y/a11y-store';
import type { MapBlock } from '../mapBlocks';
import type { FloorLayerInput } from './floorLayers';
import type { RoofNameBlock } from './labelModel';
import { DEFAULT_AZIMUTH } from './mapTurn';
import { drawnAzimuth } from './RoofNames';
import { cancelIdle, enqueueIdle } from '../../lib/idle-queue';

export type LandmarkProps = {
  input: FloorLayerInput; center: Point; blocks: MapBlock[]; roofBlocks: RoofNameBlock[];
  refPx: number; forcedColors: boolean; onSelect: (id: string) => void; liftLobbyId?: string;
};

export function Landmarks(props: LandmarkProps) {
  const group = useRef<Group>(null);
  const installed = useRef<(() => void) | undefined>(undefined);
  useEffect(() => () => installed.current?.(), []);
  const theme = useMapTheme();
  const invalidate = useThree(state => state.invalidate);
  const { width, height } = useThree(state => state.size);
  const { input, center, blocks, roofBlocks, refPx, forcedColors } = props;
  useEffect(() => {
    const parent = group.current!;
    const key = 'landmarks:' + parent.uuid;
    let cancelled = false;
    const frame = requestAnimationFrame(() => enqueueIdle({ key, step() {
      void import('./landmarkInstances').then(({ installLandmarks }) => {
        if (cancelled) return;
        enqueueIdle({ key, step() {
          // Keep the current instances visible while the canvas settles on a new size.
          installed.current?.();
          installed.current = installLandmarks(parent, { input, center, blocks, roofBlocks, refPx, forcedColors, liftLobbyId: props.liftLobbyId }, theme, invalidate, { width, height });
          invalidate();
          return true;
        } });
      });
      return true;
    } }));
    return () => { cancelled = true; cancelAnimationFrame(frame); cancelIdle(key); };
  }, [input.floor, input.mapFeatures, input.language, center, blocks, roofBlocks, refPx, forcedColors, theme, invalidate, width, height, props.liftLobbyId]);

  useFrame(state => {
    const angle = drawnAzimuth(state.camera) - DEFAULT_AZIMUTH;
    for (const mesh of group.current?.children ?? []) mesh.userData.turn?.(angle);
  });

  return <group ref={group} name="landmarks" dispose={null}
    onClick={props.liftLobbyId ? event => {
      if (event.object.name === 'elevator' && props.liftLobbyId) { event.stopPropagation(); props.onSelect(props.liftLobbyId); }
    } : undefined} />;
}
