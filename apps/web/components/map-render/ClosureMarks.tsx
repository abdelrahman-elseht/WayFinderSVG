'use client';
// Owns: closures on the map (T805): a striped patch over a closed area, and a no-entry sign over it and over each closed lift or escalator.
// Signs keep their size on screen like the point markers. Nothing here can be tapped, and nothing renders while the map is still.
// Does not own: which closures are in force (WayfindingApp.tsx) or the closed paths (packages/routing/src/apply-closures.ts).
import { useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import type { Point } from '@wayfinding/map-engine';
import { BLOCK_HEIGHT } from '../mapBlocks';

export interface ClosureMark { id: string; at: Point; area?: Point[] }
const SCALE = 100;
const SIGN_PX = 38;
/** The Follow view camera is close to the floor: there a sign keeps this size in scene units instead. */
const FOLLOW_SIZE = .42;
/** Just above the floor drawing, under the route line (.095). */
const AREA_Y = .06;
const COLOR = '#c62828';

let sign: THREE.CanvasTexture | null = null;
function signTexture(): THREE.CanvasTexture {
  if (sign) return sign;
  const canvas = document.createElement('canvas'); canvas.width = canvas.height = 96;
  const c = canvas.getContext('2d');
  if (c) {
    c.beginPath(); c.arc(48, 48, 46, 0, Math.PI * 2); c.fillStyle = '#fff'; c.fill();
    c.beginPath(); c.arc(48, 48, 40, 0, Math.PI * 2); c.fillStyle = COLOR; c.fill();
    c.fillStyle = '#fff'; c.fillRect(22, 40, 52, 16);
  }
  sign = new THREE.CanvasTexture(canvas); sign.colorSpace = THREE.SRGBColorSpace;
  return sign;
}
let stripes: THREE.CanvasTexture | null = null;
function stripeTexture(): THREE.CanvasTexture {
  if (stripes) return stripes;
  const canvas = document.createElement('canvas'); canvas.width = canvas.height = 32;
  const c = canvas.getContext('2d');
  if (c) { c.strokeStyle = COLOR; c.lineWidth = 8; for (const x of [-32, 0, 32]) { c.beginPath(); c.moveTo(x, 32); c.lineTo(x + 32, 0); c.stroke(); } }
  stripes = new THREE.CanvasTexture(canvas); stripes.colorSpace = THREE.SRGBColorSpace; stripes.wrapS = stripes.wrapT = THREE.RepeatWrapping;
  return stripes;
}

function Patch({ area, center }: { area: Point[]; center: Point }) {
  // Shape units are scene units, so the texture (one repeat per unit) is laid in stripes of the same width on every patch.
  const geometry = useMemo(() => {
    const shape = new THREE.ShapeGeometry(new THREE.Shape(area.map(([x, y]) => new THREE.Vector2((x - center[0]) / SCALE, -(y - center[1]) / SCALE))));
    const uv = shape.getAttribute('uv'); for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 4, uv.getY(i) * 4);
    return shape;
  }, [area, center]);
  useEffect(() => () => geometry.dispose(), [geometry]);
  return <mesh geometry={geometry} rotation={[-Math.PI / 2, 0, 0]} position={[0, AREA_Y, 0]} renderOrder={12} raycast={() => null}>
    <meshBasicMaterial map={stripeTexture()} transparent opacity={.75} depthWrite={false} side={THREE.DoubleSide} toneMapped={false} />
  </mesh>;
}
function Sign({ at, center }: { at: Point; center: Point }) {
  const sprite = useRef<THREE.Sprite>(null);
  useFrame(({ camera }) => {
    const size = (camera as THREE.OrthographicCamera).isOrthographicCamera ? SIGN_PX / (camera as THREE.OrthographicCamera).zoom : FOLLOW_SIZE;
    if (sprite.current && sprite.current.scale.x !== size) sprite.current.scale.set(size, size, 1);
  });
  return <sprite ref={sprite} position={[(at[0] - center[0]) / SCALE, BLOCK_HEIGHT * 1.35, (at[1] - center[1]) / SCALE]} renderOrder={26} raycast={() => null}>
    <spriteMaterial map={signTexture()} depthTest={false} depthWrite={false} transparent toneMapped={false} />
  </sprite>;
}

export function ClosureMarks({ marks, center }: { marks: readonly ClosureMark[]; center: Point }) {
  const { invalidate } = useThree();
  useEffect(() => { invalidate(); return () => invalidate(); }, [marks, invalidate]);
  return <>{marks.map(mark => <group key={mark.id}>{mark.area && <Patch area={mark.area} center={center} />}<Sign at={mark.at} center={center} /></group>)}</>;
}
