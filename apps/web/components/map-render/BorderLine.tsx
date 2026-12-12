'use client';
// Owns: one block outline as a Line2 on a shared, cached LineGeometry (see blockGeometryCache.ts).
// Does not own: the geometry lifetime (the cache) or which outlines a block shows (../FloorMap.tsx BlockShape).
import { useEffect, useMemo } from 'react';
import { useThree } from '@react-three/fiber';
import { Line2, LineMaterial, type LineGeometry } from 'three-stdlib';

export function BorderLine({ geometry, color, lineWidth, dashed = false }: { geometry: LineGeometry; color: string; lineWidth: number; dashed?: boolean }) {
  const size = useThree(state => state.size);
  const material = useMemo(() => new LineMaterial(dashed ? { dashed: true, dashSize: .11, gapSize: .07 } : {}), [dashed]);
  const line = useMemo(() => {
    const result = new Line2(geometry, material);
    result.computeLineDistances();
    return result;
  }, [geometry, material]);
  useEffect(() => { material.color.set(color); material.linewidth = lineWidth; }, [material, color, lineWidth]);
  useEffect(() => { material.resolution.set(size.width, size.height); }, [material, size.width, size.height]);
  useEffect(() => () => material.dispose(), [material]);
  return <primitive object={line} />;
}
