// Owns: turning roof text layouts into one GPU model per floor+language: a single-channel glyph atlas drawn with canvas text
// (Arabic shaping and RTL via canvas direction), one merged quad geometry with a draw range per zoom tier, and the text measurer.
// Does not own: where text goes (roofTextLayout.ts), ink colours (roofInk.ts) or React/camera wiring (RoofNames.tsx).
import * as THREE from 'three';
import { turnQuad, turnRoofQuads, type TurnQuad } from './mapTurn';
import type { LineMetrics, MeasureLine, RoofLabelLayout, TextDir } from './roofTextLayout';

export const ATLAS_FONT_PX = 64;
const ATLAS_PAD = 4;
const ATLAS_MAX_WIDTH = 2048;
const FALLBACK_FONT = '"Segoe UI", system-ui, Tahoma, sans-serif';
const SCALE = 100;
const ROOF_LIFT = .03; // above block top (block mesh sits at .02): lifts text off the roof plane without a visible gap

const fontFamily = () => (typeof document !== 'undefined' && getComputedStyle(document.documentElement).getPropertyValue('--font-ui').trim()) || FALLBACK_FONT;
export const atlasFont = () => `700 ${ATLAS_FONT_PX}px ${fontFamily()}`;

/** Canvas based measurer: ink metrics rounded to whole atlas pixels, so layout and atlas agree exactly. */
export function createCanvasMeasure(): { measure: MeasureLine; context: CanvasRenderingContext2D } {
  const canvas = document.createElement('canvas');
  const context = canvas.getContext('2d')!;
  const cache = new Map<string, LineMetrics>();
  const measure: MeasureLine = (text, dir) => {
    const key = `${dir}|${text}`; const hit = cache.get(key); if (hit) return hit;
    context.font = atlasFont(); context.direction = dir; context.textAlign = 'left'; context.textBaseline = 'alphabetic';
    const m = context.measureText(text);
    const result = { width: Math.ceil(m.actualBoundingBoxLeft + m.actualBoundingBoxRight) / ATLAS_FONT_PX, ascent: Math.ceil(m.actualBoundingBoxAscent) / ATLAS_FONT_PX, descent: Math.ceil(m.actualBoundingBoxDescent) / ATLAS_FONT_PX };
    cache.set(key, result); return result;
  };
  return { measure, context };
}

export interface RoofBlockStyle { top: number; ink: string }
export interface RoofNamesModel {
  geometry: THREE.BufferGeometry; texture: THREE.Texture; material: THREE.ShaderMaterial;
  /** Index range (start, count) per zoom tier; lower tiers are listed first. */
  tierRanges: { start: number; count: number }[];
  setInk(blockId: string, ink: string): void;
  /** Follow view: fades the text of one block with its roof (1 = fully shown). */
  setFade(blockId: string, fade: number): void;
  /** D-academy-5: turns over the labels that would read upside down from this camera direction. True when something moved. */
  turn(azimuth: number): boolean;
  stats: { quads: number; atlasWidth: number; atlasHeight: number; atlasBytes: number; strings: number };
  dispose(): void;
}

const vertexShader = `attribute vec3 aInk; attribute float aFade; varying vec2 vUv; varying vec3 vInk; varying float vFade;
void main(){ vUv = uv; vInk = aInk; vFade = aFade; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;
const fragmentShader = `uniform sampler2D map; varying vec2 vUv; varying vec3 vInk; varying float vFade;
void main(){ float a = texture2D(map, vUv).r * vFade; if (a < .02) discard; gl_FragColor = vec4(vInk, a); }`;

const inkBytes = (hex: string): [number, number, number] => { const n = parseInt(hex.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };

export function buildRoofNamesModel(tiers: RoofLabelLayout[][], style: (id: string) => RoofBlockStyle | undefined, center: readonly [number, number], measureContext: { measure: MeasureLine; context: CanvasRenderingContext2D }): RoofNamesModel {
  // 1. unique strings -> atlas rectangles (shelf packing)
  const entries = new Map<string, { text: string; dir: TextDir; w: number; h: number; ascent: number; abl: number; x: number; y: number }>();
  const { context } = measureContext;
  for (const layouts of tiers) for (const layout of layouts) for (const line of layout.lines) {
    const key = `${line.dir}|${line.text}`; if (entries.has(key)) continue;
    context.font = atlasFont(); context.direction = line.dir; context.textAlign = 'left'; context.textBaseline = 'alphabetic';
    const m = context.measureText(line.text);
    const ascent = Math.ceil(m.actualBoundingBoxAscent); const descent = Math.ceil(m.actualBoundingBoxDescent); const abl = Math.ceil(m.actualBoundingBoxLeft);
    const inkW = Math.ceil(m.actualBoundingBoxLeft + m.actualBoundingBoxRight);
    entries.set(key, { text: line.text, dir: line.dir, w: inkW + 2 * ATLAS_PAD, h: ascent + descent + 2 * ATLAS_PAD, ascent, abl, x: 0, y: 0 });
  }
  const list = [...entries.values()].sort((a, b) => b.h - a.h || b.w - a.w);
  const total = list.reduce((sum, e) => sum + e.w * e.h, 0);
  let width = 512; while (width < ATLAS_MAX_WIDTH && width * width < total * 1.6) width *= 2;
  let x = 0; let y = 0; let rowH = 0;
  for (const e of list) {
    if (x + e.w > width) { x = 0; y += rowH; rowH = 0; }
    e.x = x; e.y = y; x += e.w; rowH = Math.max(rowH, e.h);
  }
  const height = Math.max(4, y + rowH);
  // 2. draw: white glyphs on opaque black, uploaded as one channel
  const canvas = document.createElement('canvas'); canvas.width = width; canvas.height = height;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#000'; ctx.fillRect(0, 0, width, height);
  ctx.fillStyle = '#fff'; ctx.font = atlasFont(); ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
  for (const e of list) { ctx.direction = e.dir; ctx.fillText(e.text, e.x + ATLAS_PAD + e.abl, e.y + ATLAS_PAD + e.ascent); }
  const texture = new THREE.CanvasTexture(canvas);
  texture.format = THREE.RedFormat; texture.colorSpace = THREE.NoColorSpace;
  texture.generateMipmaps = true; texture.minFilter = THREE.LinearMipmapLinearFilter; texture.magFilter = THREE.LinearFilter; texture.anisotropy = 4;
  texture.needsUpdate = true;

  // 3. geometry: one quad per line, tiers back to back
  const quadCount = tiers.reduce((sum, layouts) => sum + layouts.reduce((s, l) => s + l.lines.length, 0), 0);
  const position = new Float32Array(quadCount * 12); const uv = new Float32Array(quadCount * 8); const ink = new Uint8Array(quadCount * 12);
  const index = new Uint32Array(quadCount * 6);
  const blockVertices = new Map<string, number[]>();
  const tierRanges: { start: number; count: number }[] = [];
  const turning: TurnQuad[] = [];
  let quad = 0;
  for (const layouts of tiers) {
    const start = quad * 6;
    for (const layout of layouts) {
      const blockStyle = style(layout.id); if (!blockStyle) continue;
      const rgb = inkBytes(blockStyle.ink);
      for (const line of layout.lines) {
        const e = entries.get(`${line.dir}|${line.text}`)!;
        const u0 = (e.x + ATLAS_PAD) / width; const u1 = (e.x + e.w - ATLAS_PAD) / width;
        const vTop = 1 - (e.y + ATLAS_PAD) / height; const vBottom = 1 - (e.y + e.h - ATLAS_PAD) / height;
        const uvs = [u0, vTop, u1, vTop, u1, vBottom, u0, vBottom];
        const base = quad * 4;
        for (let k = 0; k < 4; k++) {
          const o = (base + k) * 3;
          position[o] = (line.quad[k][0] - center[0]) / SCALE; position[o + 1] = blockStyle.top + ROOF_LIFT; position[o + 2] = (line.quad[k][1] - center[1]) / SCALE;
          ink[o] = rgb[0]; ink[o + 1] = rgb[1]; ink[o + 2] = rgb[2];
          uv[(base + k) * 2] = uvs[k * 2]; uv[(base + k) * 2 + 1] = uvs[k * 2 + 1];
        }
        index.set([base, base + 1, base + 2, base, base + 2, base + 3], quad * 6);
        turning.push(turnQuad(position, base, layout));
        const list2 = blockVertices.get(layout.id) ?? []; list2.push(base); blockVertices.set(layout.id, list2);
        quad++;
      }
    }
    tierRanges.push({ start, count: quad * 6 - start });
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(position, 3));
  geometry.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  const inkAttribute = new THREE.BufferAttribute(ink, 3, true);
  geometry.setAttribute('aInk', inkAttribute);
  const fade = new Float32Array(quadCount * 4).fill(1);
  const fadeAttribute = new THREE.BufferAttribute(fade, 1);
  geometry.setAttribute('aFade', fadeAttribute);
  geometry.setIndex(new THREE.BufferAttribute(index, 1));
  geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e4);
  geometry.setDrawRange(tierRanges[0]?.start ?? 0, tierRanges[0]?.count ?? 0);
  const material = new THREE.ShaderMaterial({ uniforms: { map: { value: texture } }, vertexShader, fragmentShader, transparent: true, depthWrite: false, toneMapped: false, side: THREE.DoubleSide });
  return {
    geometry, texture, material, tierRanges,
    turn(azimuth) {
      const moved = turnRoofQuads(position, turning, azimuth, center, SCALE);
      if (moved) geometry.getAttribute('position').needsUpdate = true;
      return moved;
    },
    setInk(blockId, hex) {
      const bases = blockVertices.get(blockId); if (!bases) return;
      const [r, g, b] = inkBytes(hex);
      for (const base of bases) for (let k = 0; k < 4; k++) { const o = (base + k) * 3; ink[o] = r; ink[o + 1] = g; ink[o + 2] = b; }
      inkAttribute.needsUpdate = true;
    },
    setFade(blockId, value) {
      const bases = blockVertices.get(blockId); if (!bases) return;
      for (const base of bases) fade.fill(value, base, base + 4);
      fadeAttribute.needsUpdate = true;
    },
    stats: { quads: quadCount, atlasWidth: width, atlasHeight: height, atlasBytes: Math.round(width * height * 4 / 3), strings: list.length },
    dispose() { geometry.dispose(); texture.dispose(); material.dispose(); },
  };
}
