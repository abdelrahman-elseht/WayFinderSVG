// Owns: the pure geometry of the 3D floor under a floor's blocks (D130): floor slab with its voids, closed areas, edge band, door openings, and
// outside it paving, grass and trees. Everything of one floor is one triangle list, so it is one draw call; a vertex carries the kind of surface it
// belongs to and a fixed shade, and the colours are written per theme (`paintGround`).
// Does not own: the outlines (data/buildings/B03/<floor>.ground.json, made by scripts/integration/ground_surfaces.py), colours (../palette.ts) or mounting (Ground.tsx).
import { BufferGeometry, Color, Float32BufferAttribute, ShapeUtils, Vector2 } from 'three';
import type { Point } from '@wayfinding/map-engine';

/** x, y, x, y, ... in drawing units, without the closing point. */
type Ring = readonly number[];
/** Outer ring first, then its holes. */
type Shape = readonly Ring[];
export interface GroundData {
  floorId: string; outline: readonly Shape[]; voids: readonly Shape[]; closed: readonly Shape[];
  paving?: readonly Shape[]; grass?: readonly Shape[]; /** Outer doors, x1, y1, x2, y2. */ doors?: readonly (readonly number[])[]; trees?: readonly (readonly number[])[];
}
export const GROUND_KINDS = ['floor', 'floorEdge', 'floorSide', 'floorClosed', 'floorVoid', 'paving', 'grass', 'treeCrown', 'treeTrunk'] as const;
export type GroundKind = typeof GROUND_KINDS[number];
export interface GroundModel {
  geometry: BufferGeometry; kinds: Uint8Array; shades: Float32Array;
  /** Trees come last, so leaving them out is a shorter draw range. */
  vertexCount: number; withoutTrees: number;
}

const SCALE = 100;
/** Top of the floor: under the blocks (.02) and everything that lies on it. */
export const FLOOR_Y = -.012;
const LAYER = .003;
const EDGE = 4;
/** A floor above the ground is drawn thicker, so that it reads as a floor plate and its voids as holes. */
const slabHeight = (data: GroundData) => data.grass?.length ? .07 : .3;
const TREE_SIZE = [1, .86, 1.12, .94, 1.05];

export function buildGround(data: GroundData, centre: Point): GroundModel {
  const positions: number[] = []; const kinds: number[] = []; const shades: number[] = [];
  const vertex = (kind: GroundKind, x: number, y: number, z: number, shade = 1) => { positions.push((x - centre[0]) / SCALE, y, (z - centre[1]) / SCALE); kinds.push(GROUND_KINDS.indexOf(kind)); shades.push(shade); };
  const points = (ring: Ring) => { const out: Vector2[] = []; for (let i = 0; i < ring.length; i += 2) out.push(new Vector2(ring[i], ring[i + 1])); return out; };
  const flat = (kind: GroundKind, shape: Shape, y: number) => {
    const [outer, ...holes] = shape.map(points);
    if (!outer || outer.length < 3) return;
    const all = [outer, ...holes].flat();
    for (const face of ShapeUtils.triangulateShape(outer, holes)) for (const index of face) vertex(kind, all[index].x, y, all[index].y);
  };
  const quad = (kind: GroundKind, corners: readonly (readonly [number, number, number])[], shade = 1) => { for (const i of [0, 1, 2, 0, 2, 3]) vertex(kind, ...corners[i], shade); };

  const base = FLOOR_Y - slabHeight(data);
  for (const shape of data.grass ?? []) flat('grass', shape, base);
  for (const shape of data.paving ?? []) flat('paving', shape, base + LAYER);
  const voids = data.voids.map(shape => shape[0]);
  for (const outline of data.outline) flat('floor', [outline[0], ...outline.slice(1), ...voids], FLOOR_Y);
  for (const shape of data.closed) flat('floorClosed', shape, FLOOR_Y + LAYER);
  for (const ring of voids) flat('floorVoid', [ring], base);
  // The band lies on the floor: inside the outline, outside a void.
  for (const ring of data.outline.map(shape => shape[0])) rim(ring, 1);
  for (const ring of voids) rim(ring, -1);
  function rim(ring: Ring, side: 1 | -1) {
    const list = points(ring); const count = list.length;
    const turn = Math.sign(ShapeUtils.area(list)) * side;
    const normals = list.map((a, i) => { const b = list[(i + 1) % count]; const length = Math.hypot(b.x - a.x, b.y - a.y) || 1; return [-(b.y - a.y) / length * turn, (b.x - a.x) / length * turn] as const; });
    const inner = list.map((point, i) => {
      const n = normals[i], m = normals[(i + count - 1) % count]; const mx = n[0] + m[0], my = n[1] + m[1];
      const reach = EDGE * 2 / Math.max(.8, mx * mx + my * my); // mitre, kept short at sharp corners
      return [point.x + mx * reach, point.y + my * reach] as const;
    });
    const y = FLOOR_Y + LAYER * 2;
    list.forEach((a, i) => {
      const next = (i + 1) % count; const b = list[next];
      quad('floorEdge', [[a.x, y, a.y], [b.x, y, b.y], [inner[next][0], y, inner[next][1]], [inner[i][0], y, inner[i][1]]]);
      // Side of the slab, a little lighter or darker by direction so that corners show.
      quad('floorSide', [[a.x, FLOOR_Y, a.y], [b.x, FLOOR_Y, b.y], [b.x, base, b.y], [a.x, base, a.y]], .9 + .1 * Math.abs(normals[i][1]));
    });
  }
  for (const [x1, y1, x2, y2] of data.doors ?? []) {
    const length = Math.hypot(x2 - x1, y2 - y1) || 1; const nx = -(y2 - y1) / length * EDGE * 2, ny = (x2 - x1) / length * EDGE * 2; const y = FLOOR_Y + LAYER * 3;
    quad('floor', [[x1 + nx, y, y1 + ny], [x2 + nx, y, y2 + ny], [x2 - nx, y, y2 - ny], [x1 - nx, y, y1 - ny]]);
  }
  const withoutTrees = kinds.length;
  (data.trees ?? []).forEach(([x, z], index) => tree(x, z, TREE_SIZE[index % TREE_SIZE.length], index));
  /** A six-sided trunk and crown: about 40 triangles, shaded by direction instead of lit. */
  function tree(x: number, z: number, size: number, index: number) {
    const SIDES = 6;
    const ringAt = (y: number, radius: number, twist: number) => Array.from({ length: SIDES }, (_, i) => { const angle = (i + twist) / SIDES * Math.PI * 2; return [x + Math.cos(angle) * radius * size, base + y * size, z + Math.sin(angle) * radius * size] as const; });
    const band = (kind: GroundKind, low: readonly (readonly [number, number, number])[], high: readonly (readonly [number, number, number])[], light: number) => {
      for (let i = 0; i < SIDES; i++) { const next = (i + 1) % SIDES; const facing = Math.sin((i + .5) / SIDES * Math.PI * 2 + index); quad(kind, [low[i], low[next], high[next], high[i]], light + .06 * facing); }
    };
    band('treeTrunk', ringAt(0, 3.4, 0), ringAt(.3, 2.8, 0), .95);
    const twist = index * .37; const levels = [ringAt(.2, 9, twist), ringAt(.36, 19, twist), ringAt(.58, 17, twist), ringAt(.76, 7, twist)];
    band('treeCrown', levels[0], levels[1], .78); band('treeCrown', levels[1], levels[2], .94); band('treeCrown', levels[2], levels[3], 1.08);
    for (let i = 1; i < SIDES - 1; i++) for (const corner of [0, i, i + 1]) vertex('treeCrown', ...levels[3][corner], 1.16);
  }

  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3));
  geometry.setAttribute('color', new Float32BufferAttribute(new Float32Array(positions.length), 3));
  geometry.computeBoundingSphere();
  return { geometry, kinds: Uint8Array.from(kinds), shades: Float32Array.from(shades), vertexCount: kinds.length, withoutTrees };
}

/** Writes a theme's colours into the model. */
export function paintGround(model: GroundModel, palette: Record<GroundKind, string>) {
  const colours = GROUND_KINDS.map(kind => new Color(palette[kind]));
  const attribute = model.geometry.getAttribute('color'); const out = attribute.array as Float32Array;
  model.kinds.forEach((kind, i) => { const { r, g, b } = colours[kind]; const shade = model.shades[i]; out[i * 3] = r * shade; out[i * 3 + 1] = g * shade; out[i * 3 + 2] = b * shade; });
  attribute.needsUpdate = true;
}
