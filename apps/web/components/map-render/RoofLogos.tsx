'use client';
// Owns: the logos on a floor's roofs in the scene (D130): asks for their pictures once the map stands still, then shows them all as one mesh, on the same zoom tier as the names.
// The names already leave the room for them, so nothing moves when they appear. Never raycast: a touch reaches the block.
// The atlas is drawn for the roof colours of the colour mode, so a change of colours draws it again. The selected block's logo gets an outline there if it needs one.
// Does not own: placement (roofTextLayout.ts), pictures (roofLogoAtlas.ts), geometry (roofLogosModel.ts) or the tier (RoofNames.tsx).
import { useEffect, useRef, type MutableRefObject } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import type { Group } from 'three';
import type { Point } from '@wayfinding/map-engine';
import { cancelIdle, enqueueIdle } from '../../lib/idle-queue';
import { registerFadeTarget } from './followFade';
import type { RoofLabelLayout } from './roofTextLayout';
import type { RoofLogosModel } from './roofLogosModel';
import type { LogoAtlas } from './roofLogoAtlas';
import { drawnAzimuth } from './RoofNames';

/** Loaded with the first logo, after the map shows. */
type Tools = Pick<typeof import('./roofLogoAtlas'), 'holdLogoAtlas'> & Pick<typeof import('./roofLogosModel'), 'buildRoofLogosModel'> & Pick<typeof import('three'), 'Mesh'>;
let tools: Tools | null = null;

export function RoofLogos({ tiers, topOf, roofOf, selectedId, selectedRoof, center, tier, active, ready }: {
  tiers: readonly (readonly RoofLabelLayout[])[]; /** Stable for the same tiers. */ topOf: (id: string) => number | undefined;
  /** The roof colour of a block in this colour mode; stable for the same colours. */ roofOf: (id: string) => string; selectedId: string | null; selectedRoof: string; center: Point; tier: MutableRefObject<number>; active: boolean; ready: boolean;
}) {
  const group = useRef<Group>(null); const shown = useRef<{ model: RoofLogosModel; tier: number } | null>(null);
  const { invalidate, gl, scene, camera } = useThree();
  const stats = useRef<unknown>(null);
  const selection = useRef({ id: selectedId, roof: selectedRoof }); selection.current = { id: selectedId, roof: selectedRoof };
  // The floor on show comes before the preparation of the other floors.
  const first = useRef(active); first.current = active;
  useEffect(() => {
    if (!ready) return;
    const parent = group.current!; const key = `roof-logo-start:${parent.uuid}`;
    let over = false; let release = () => {}; let clear = () => {};
    const show = ({ buildRoofLogosModel, Mesh }: Tools, atlas: LogoAtlas) => {
      const model = buildRoofLogosModel(tiers, topOf, center, atlas, roofOf); model.setSelected(selection.current.id, selection.current.roof); const mesh = new Mesh(model.geometry, model.material);
      mesh.name = 'roof-logos'; mesh.renderOrder = 6; mesh.frustumCulled = false; mesh.raycast = () => {};
      parent.add(mesh); shown.current = { model, tier: -1 }; stats.current = atlas.stats;
      const unregister = registerFadeTarget((id, opacity) => { model.setFade(id, opacity); invalidate(); });
      clear = () => { unregister(); parent.remove(mesh); model.dispose(); shown.current = null; };
      invalidate();
    };
    const hold = (loaded: Tools) => {
      const held = loaded.holdLogoAtlas(tiers.flatMap(layouts => layouts.flatMap(({ id, logo }) => logo ? [[logo.url, roofOf(id)] as const] : [])), first.current); release = held.release;
      if (held.built) show(loaded, held.built);
      else void held.atlas.then(atlas => { if (!over && atlas) show(loaded, atlas); }).catch(() => {}); // no logos is a map without decoration, never an error
    };
    if (tools) hold(tools);
    else enqueueIdle({ key, step: () => {
      void Promise.all([import('./roofLogoAtlas'), import('./roofLogosModel'), import('three')]).then(([{ holdLogoAtlas }, { buildRoofLogosModel }, { Mesh }]) => {
        tools = { holdLogoAtlas, buildRoofLogosModel, Mesh }; if (!over) hold(tools);
      }).catch(() => {});
      return true;
    } }, first.current);
    return () => { over = true; cancelIdle(key); clear(); release(); invalidate(); };
  }, [tiers, topOf, roofOf, center, ready, invalidate]);
  useEffect(() => { shown.current?.model.setSelected(selectedId, selectedRoof); invalidate(); }, [selectedId, selectedRoof, invalidate]);
  useFrame(() => {
    const now = shown.current; if (!active || !now) return;
    now.model.turn(drawnAzimuth(camera)); // writes only when a logo has to move (D173)
    if (now.tier === tier.current) return;
    now.tier = tier.current; const range = now.model.tierRanges[Math.min(tier.current, now.model.tierRanges.length - 1)];
    now.model.geometry.setDrawRange(range.start, range.count);
  });
  // Dev/test only.
  useEffect(() => {
    if (!active || process.env.NODE_ENV === 'production') return;
    (window as unknown as { __roofLogos?: unknown }).__roofLogos = {
      shown: () => (shown.current?.model.geometry.drawRange.count ?? 0) / 6, stats: () => stats.current, layouts: (index = 0) => tiers[index],
      drawCalls: () => { const parent = group.current!; const render = () => { gl.render(scene, camera); return gl.info.render.calls; }; const withLogos = render(); parent.visible = false; const without = render(); parent.visible = true; invalidate(); return withLogos - without; },
    };
  }, [active, tiers, gl, scene, camera, invalidate]);
  return <group ref={group} name="roof-logos" dispose={null} />;
}
