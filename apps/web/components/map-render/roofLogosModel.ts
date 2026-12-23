// Owns: the mesh of a floor's roof logos (D130): one quad per logo and zoom tier over one texture, so a floor's logos are one draw call however many there are.
// Each quad takes the atlas cell drawn for its roof's colour. A selected roof is a passing state, so its outline is not another cell: the shader draws it for that block.
// Does not own: placement (roofTextLayout.ts), the pictures (roofLogoAtlas.ts) or when it is built and which tier shows (RoofLogos.tsx).
import * as THREE from 'three';
import type { RoofLabelLayout } from './roofTextLayout';
import { turnQuad, turnRoofQuads, type TurnQuad } from './mapTurn';
import { OUTLINE_DARK, cellKey, outlineFor, type LogoAtlas } from './roofLogoAtlas';

const SCALE = 100;
/** Level with the roof names (roofNamesModel.ts): the two never overlap. */
const ROOF_LIFT = .03;
const vertexShader = `attribute float aFade; attribute float aRing; varying vec2 vUv; varying float vFade; varying float vRing;
void main(){ vUv = uv; vFade = aFade; vRing = aRing; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;
// The texture is premultiplied, and its colours go to the screen as they are: a brand's colour is not lit or remapped.
// vRing: 0 as drawn, 1 a light outline, 2 a dark one, put under the logo from the logo's own transparency.
const fragmentShader = `uniform sampler2D map; uniform vec2 line; uniform vec3 dark; varying vec2 vUv; varying float vFade; varying float vRing;
void main(){ vec4 c = texture2D(map, vUv);
  if (vRing > .5) { float a = 0.0; for (int i = 0; i < 12; i++) { float t = float(i) * .5235988; vec2 o = vec2(cos(t), sin(t)) * line; a = max(a, max(texture2D(map, vUv + o).a, texture2D(map, vUv + o * .5).a)); }
    c += (1.0 - c.a) * vec4((vRing > 1.5 ? dark : vec3(1.0)) * a, a); }
  c *= vFade; if (c.a < .02) discard; gl_FragColor = c; }`;

export interface RoofLogosModel { geometry: THREE.BufferGeometry; material: THREE.ShaderMaterial; tierRanges: { start: number; count: number }[]; setFade(blockId: string, fade: number): void; /** D173: keeps each logo beside its name and upright from this camera direction. */ turn(azimuth: number): boolean; /** The selected block and its roof colour now, or null. */ setSelected(blockId: string | null, roof?: string): void; dispose(): void }

export function buildRoofLogosModel(tiers: readonly (readonly RoofLabelLayout[])[], topOf: (id: string) => number | undefined, center: readonly [number, number], atlas: Pick<LogoAtlas, 'texture' | 'cells' | 'solid' | 'line'>, roofOf: (id: string) => string): RoofLogosModel {
  const turnable: [number, RoofLabelLayout][] = []; const position: number[] = [], uv: number[] = [], index: number[] = []; const tierRanges: RoofLogosModel['tierRanges'] = []; const vertices = new Map<string, number[]>(); const urls = new Map<string, string>();
  for (const layouts of tiers) {
    const start = index.length;
    for (const layout of layouts) { const { id, logo } = layout;
      const solid = logo && atlas.solid.get(logo.url); const cell = solid && atlas.cells.get(cellKey(logo.url, outlineFor(solid, roofOf(id)))); const top = topOf(id); if (!logo || !cell || top === undefined) continue;
      urls.set(id, logo.url);
      const base = position.length / 3; turnable.push([base, layout]);
      for (const [x, y] of logo.quad) position.push((x - center[0]) / SCALE, top + ROOF_LIFT, (y - center[1]) / SCALE);
      uv.push(cell.u0, cell.v0, cell.u1, cell.v0, cell.u1, cell.v1, cell.u0, cell.v1);
      index.push(base, base + 1, base + 2, base, base + 2, base + 3);
      vertices.set(id, [...(vertices.get(id) ?? []), base]);
    }
    tierRanges.push({ start, count: index.length - start });
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(position, 3)); geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  const placed = geometry.getAttribute('position') as THREE.BufferAttribute; const points = placed.array as Float32Array; const turning: TurnQuad[] = turnable.map(([base, layout]) => turnQuad(points, base, layout));
  const fade = new Float32Array(position.length / 3).fill(1); const fadeAttribute = new THREE.BufferAttribute(fade, 1); geometry.setAttribute('aFade', fadeAttribute);
  const ring = new Float32Array(position.length / 3); const ringAttribute = new THREE.BufferAttribute(ring, 1); geometry.setAttribute('aRing', ringAttribute); let ringed: string | null = null;
  const paint = (id: string, value: number) => { for (const base of vertices.get(id) ?? []) ring.fill(value, base, base + 4); ringAttribute.needsUpdate = true; };
  geometry.setIndex(index); geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e4);
  geometry.setDrawRange(tierRanges[0]?.start ?? 0, tierRanges[0]?.count ?? 0);
  const material = new THREE.ShaderMaterial({ uniforms: { map: { value: atlas.texture }, line: { value: new THREE.Vector2(...atlas.line) }, dark: { value: new THREE.Color().setStyle(OUTLINE_DARK, THREE.LinearSRGBColorSpace) } }, vertexShader, fragmentShader, transparent: true, premultipliedAlpha: true, depthWrite: false, toneMapped: false, side: THREE.DoubleSide });
  return {
    geometry, material, tierRanges,
    turn(azimuth) { const moved = turnRoofQuads(points, turning, azimuth, center, SCALE, true); if (moved) placed.needsUpdate = true; return moved; },
    setFade(id, value) { const bases = vertices.get(id); if (!bases) return; for (const base of bases) fade.fill(value, base, base + 4); fadeAttribute.needsUpdate = true; },
    setSelected(id, roof) {
      if (ringed) paint(ringed, 0);
      ringed = id;
      const solid = id ? atlas.solid.get(urls.get(id) ?? '') : undefined; if (!id || !solid || !roof) return;
      const tone = outlineFor(solid, roof); paint(id, tone ? tone === OUTLINE_DARK ? 2 : 1 : 0);
    },
    dispose() { geometry.dispose(); material.dispose(); }, // the texture belongs to the atlas
  };
}
