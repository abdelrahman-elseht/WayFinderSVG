// Owns: the mesh of a floor's roof logos (D130): one quad per logo and zoom tier over one texture, so a floor's logos are one draw call however many there are.
// Does not own: placement (roofTextLayout.ts), the pictures (roofLogoAtlas.ts) or when it is built and which tier shows (RoofLogos.tsx).
import * as THREE from 'three';
import type { RoofLabelLayout } from './roofTextLayout';
import type { LogoAtlas } from './roofLogoAtlas';

const SCALE = 100;
/** Level with the roof names (roofNamesModel.ts): the two never overlap. */
const ROOF_LIFT = .03;
const vertexShader = `attribute float aFade; varying vec2 vUv; varying float vFade;
void main(){ vUv = uv; vFade = aFade; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;
// The texture is premultiplied, and its colours go to the screen as they are: a brand's colour is not lit or remapped.
const fragmentShader = `uniform sampler2D map; varying vec2 vUv; varying float vFade;
void main(){ vec4 c = texture2D(map, vUv) * vFade; if (c.a < .02) discard; gl_FragColor = c; }`;

export interface RoofLogosModel { geometry: THREE.BufferGeometry; material: THREE.ShaderMaterial; tierRanges: { start: number; count: number }[]; setFade(blockId: string, fade: number): void; dispose(): void }

export function buildRoofLogosModel(tiers: readonly (readonly RoofLabelLayout[])[], topOf: (id: string) => number | undefined, center: readonly [number, number], atlas: Pick<LogoAtlas, 'texture' | 'cells'>): RoofLogosModel {
  const position: number[] = [], uv: number[] = [], index: number[] = []; const tierRanges: RoofLogosModel['tierRanges'] = []; const vertices = new Map<string, number[]>();
  for (const layouts of tiers) {
    const start = index.length;
    for (const { id, logo } of layouts) {
      const cell = logo && atlas.cells.get(logo.url); const top = topOf(id); if (!cell || top === undefined) continue;
      const base = position.length / 3;
      for (const [x, y] of logo.quad) position.push((x - center[0]) / SCALE, top + ROOF_LIFT, (y - center[1]) / SCALE);
      uv.push(cell.u0, cell.v0, cell.u1, cell.v0, cell.u1, cell.v1, cell.u0, cell.v1);
      index.push(base, base + 1, base + 2, base, base + 2, base + 3);
      vertices.set(id, [...(vertices.get(id) ?? []), base]);
    }
    tierRanges.push({ start, count: index.length - start });
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(position, 3)); geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  const fade = new Float32Array(position.length / 3).fill(1); const fadeAttribute = new THREE.BufferAttribute(fade, 1); geometry.setAttribute('aFade', fadeAttribute);
  geometry.setIndex(index); geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e4);
  geometry.setDrawRange(tierRanges[0]?.start ?? 0, tierRanges[0]?.count ?? 0);
  const material = new THREE.ShaderMaterial({ uniforms: { map: { value: atlas.texture } }, vertexShader, fragmentShader, transparent: true, premultipliedAlpha: true, depthWrite: false, toneMapped: false, side: THREE.DoubleSide });
  return {
    geometry, material, tierRanges,
    setFade(id, value) { const bases = vertices.get(id); if (!bases) return; for (const base of bases) fade.fill(value, base, base + 4); fadeAttribute.needsUpdate = true; },
    dispose() { geometry.dispose(); material.dispose(); }, // the texture belongs to the atlas
  };
}
