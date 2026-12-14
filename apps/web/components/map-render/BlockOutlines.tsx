'use client';
// Owns: the block outlines drawn only in forced-colors / high-contrast mode, where colour alone cannot separate blocks: all outlines of a
// floor as three merged LineSegments2 (normal, selected, candidate-dashed) instead of one Line2 per block.
// Does not own: outline geometry maths (blockBatchModel.ts outlineSegmentsFor), colours (../palette.ts) or selection state.
import { useEffect, useMemo } from 'react';
import { useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { LineMaterial, LineSegments2, LineSegmentsGeometry } from 'three-stdlib';
import type { Point } from '@wayfinding/map-engine';
import type { MapBlock } from '../mapBlocks';
import { highContrastMapPalette } from '../palette';
import { outlineSegmentsFor } from './blockBatchModel';

interface Built { object: LineSegments2; dispose: () => void }
function build(blocks: readonly MapBlock[], center: Point, color: string, lineWidth: number, dashed: boolean): Built | null {
  if (!blocks.length) return null;
  const { segments, distances } = outlineSegmentsFor(blocks, center);
  const geometry = new LineSegmentsGeometry(); geometry.setPositions(segments);
  if (dashed) {
    const buffer = new THREE.InstancedInterleavedBuffer(distances, 2, 1);
    geometry.setAttribute('instanceDistanceStart', new THREE.InterleavedBufferAttribute(buffer, 1, 0));
    geometry.setAttribute('instanceDistanceEnd', new THREE.InterleavedBufferAttribute(buffer, 1, 1));
  }
  const material = new LineMaterial(dashed ? { dashed: true, dashSize: .11, gapSize: .07 } : {});
  material.color.set(color); material.linewidth = lineWidth;
  const object = new LineSegments2(geometry, material); object.frustumCulled = false;
  return { object, dispose: () => { geometry.dispose(); material.dispose(); } };
}

export function BlockOutlines({ blocks, center, selectedIds }: { blocks: readonly MapBlock[]; center: Point; selectedIds: readonly string[] }) {
  const { size, invalidate } = useThree();
  const selectedKey = selectedIds.join('|');
  // Materials are created normal, selected, dashed so the dashed lines draw last at the same depth, as the per-block lines did.
  const built = useMemo(() => {
    const selected = new Set(selectedIds);
    return [
      build(blocks.filter(block => !selected.has(block.id)), center, highContrastMapPalette.outline, 1.5, false),
      build(blocks.filter(block => selected.has(block.id)), center, highContrastMapPalette.selectionOutline, 2.4, false),
      build(blocks.filter(block => block.geometryStatus !== 'confirmed'), center, highContrastMapPalette.candidate, .8, true),
    ].filter((item): item is Built => item !== null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [blocks, center, selectedKey]);
  useEffect(() => { for (const item of built) (item.object.material as LineMaterial).resolution.set(size.width, size.height); invalidate(); }, [built, size.width, size.height, invalidate]);
  useEffect(() => () => { for (const item of built) item.dispose(); }, [built]);
  return <>{built.map(item => <primitive key={item.object.uuid} object={item.object} />)}</>;
}
