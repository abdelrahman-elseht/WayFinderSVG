'use client';
// Owns: the marker of each listed point on the shown floor (ATM, exit, desk; feature 2): a round sign of constant size on screen that faces the camera
// and can be tapped. One texture per kind and colour, shared by every marker of that kind; nothing renders while the map is still.
// Does not own: which points are listed (../../lib/places.ts), the card (../room-popup/PointCard.tsx) or the route's own pins (../RouteEndpointPin.tsx).
import { useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import type { Point } from '@wayfinding/map-engine';
import { POINT_ICON_PATHS, type PointIcon } from '../../lib/facility-icons';
import { pointIcon, type PointPlace } from '../../lib/places';
import { useMapTheme } from '../a11y/a11y-store';
import { BLOCK_HEIGHT } from '../mapBlocks';
import { highContrastMapPalette } from '../palette';

const SCALE = 100;
/** Touch target and the visible disc inside it, CSS pixels. */
export const MARKER_TARGET_PX = 48;
const DISC_PX = 32;
/** The Follow view camera is close to the floor: there a marker keeps this size in scene units instead. */
const FOLLOW_SIZE = .5;
const Y = BLOCK_HEIGHT * 1.35;
/** Above roofs and the route line, below the route's end pins. */
const RENDER_ORDER = 25;

const textures = new Map<string, THREE.CanvasTexture>();
function markerTexture(icon: PointIcon, disc: string, ink: string, selected: boolean): THREE.CanvasTexture {
  const key = `${icon}|${disc}|${ink}|${selected}`;
  const known = textures.get(key);
  if (known) return known;
  const canvas = document.createElement('canvas');
  const size = canvas.width = canvas.height = MARKER_TARGET_PX * 2;
  const context = canvas.getContext('2d');
  if (context) {
    const half = size / 2, radius = DISC_PX;
    context.beginPath(); context.arc(half, half, radius + (selected ? 10 : 4), 0, Math.PI * 2); context.fillStyle = selected ? disc : ink; context.fill();
    if (selected) { context.beginPath(); context.arc(half, half, radius + 5, 0, Math.PI * 2); context.fillStyle = ink; context.fill(); }
    context.beginPath(); context.arc(half, half, radius, 0, Math.PI * 2); context.fillStyle = disc; context.fill();
    const scale = radius * 1.3 / 24;
    context.translate(half - 12 * scale, half - 12 * scale); context.scale(scale, scale);
    context.strokeStyle = ink; context.lineWidth = 2; context.lineCap = 'round'; context.lineJoin = 'round';
    context.stroke(new Path2D(POINT_ICON_PATHS[icon]));
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  textures.set(key, texture);
  return texture;
}

function Marker({ place, center, selected, disc, ink, onSelect }: { place: PointPlace; center: Point; selected: boolean; disc: string; ink: string; onSelect: (id: string) => void }) {
  const sprite = useRef<THREE.Sprite>(null);
  const texture = useMemo(() => markerTexture(pointIcon(place.venuePoint), disc, ink, selected), [place.venuePoint, disc, ink, selected]);
  const [x, y] = place.venuePoint.point;
  useFrame(({ camera }) => {
    const size = (camera as THREE.OrthographicCamera).isOrthographicCamera ? MARKER_TARGET_PX / (camera as THREE.OrthographicCamera).zoom : FOLLOW_SIZE;
    if (sprite.current && sprite.current.scale.x !== size) sprite.current.scale.set(size, size, 1);
  });
  return <sprite ref={sprite} name={place.id} position={[(x - center[0]) / SCALE, Y, (y - center[1]) / SCALE]} renderOrder={RENDER_ORDER} onClick={event => { event.stopPropagation(); if (!(event.delta > 10)) onSelect(place.id); }}>
    <spriteMaterial map={texture} depthTest={false} depthWrite={false} transparent toneMapped={false} />
  </sprite>;
}

export function PointMarkers({ places, center, selectedId, forcedColors, onSelect }: { places: readonly PointPlace[]; center: Point; selectedId: string | null; forcedColors: boolean; onSelect: (id: string) => void }) {
  const theme = useMapTheme();
  const { invalidate } = useThree();
  const palette = forcedColors ? highContrastMapPalette : theme.palette;
  useEffect(() => { invalidate(); }, [places, selectedId, palette, invalidate]);
  return <>{places.map(place => <Marker key={place.id} place={place} center={center} selected={place.id === selectedId} disc={palette.routeDestination} ink={palette.routeUnderlay} onSelect={onSelect} />)}</>;
}
