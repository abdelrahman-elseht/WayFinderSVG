# map-render

Per-frame rendering helpers for the 3D floor map (`../FloorMap.tsx`). Nothing here owns data, routing or playback timing.

- `routeReveal.ts`: pure arc-length reveal of a `VisualRoute` (no allocation per frame). Unit test: `tests/unit/route-reveal.test.ts`.
- `RouteLine.tsx`: route underlay + core as three `Line2` objects sharing one preallocated geometry; progress only changes `instanceCount` and the tip vertex.
- `blockGeometryCache.ts`: ref-counted cache of block extrude and outline geometries, keyed by content, so a floor switch reuses geometry. Dev/test builds expose its hit counters as `window.__blockGeometryStats`; unit test: `tests/unit/block-geometry-cache.test.ts`.
- `BorderLine.tsx`: block outline `Line2` on a cached geometry.
- `labelModel.ts`: which blocks get a roof name (corridor policy), its text (CMS sticker label, else room name) and the CMS `roofText` options (hide, content, size, custom ink) passed to the layout.
- `roofTextLayout.ts`: pure fit logic: dominant edge direction, grid inscribed rectangle, orientation (never upside down), 1-3 line wrapping, name+code / code-only / none by legibility minimum. Unit test: `tests/unit/roof-text-layout.test.ts`.
- `roofPlan.ts`: zoom tiers (layout recomputed at 1x, 1.7x, 3x of the default-fit zoom), px limits (min 9, max 14) and the per floor+language layout cache.
- `roofNamesModel.ts`: canvas text measurer, one-channel glyph atlas (Arabic shaping and RTL via canvas `direction`), merged quad geometry with a draw range per tier.
- `roofInk.ts`: WCAG contrast, ink colour per roof colour and the CMS custom-colour contrast report (`roofTextContrast`). Unit test: `tests/unit/roof-ink.test.ts`.
- `RoofNames.tsx`: the single roof-text mesh (also used by the CMS block preview with `fixedTier`) (one draw call, never raycast), tier switch with hysteresis, selection/hover ink, disposal; hidden in forced-colors. Dev/test builds expose `window.__roofNames` (laid-out labels, projection, draw calls). Tests: `tests/integration/map-label-render.test.tsx`, idle check in `tests/integration/route-endpoint-pin-idle.test.tsx`.
- `doorLeafModel.ts`: pure plan-coordinate double doors, two half-span leaves per door notch (`roomDoorNotch`) hinged at the outer ends (illustrative, not a source fact); the pair swings outward / inward / closed together, picked by a footprint collision check; instance matrices. Unit tests: `tests/unit/door-leaf-model.test.ts`, `tests/unit/door-leaf-collision.test.ts`.
- `DoorLeaves.tsx`: the leaves of a floor (2 per door) as one InstancedMesh (one draw call, click on either leaf selects the room, no per-frame work, forced-colors colour, lighter per-instance shade on the selected room's leaves). Dev/test builds expose `window.__doorLeaves`. Test: `tests/integration/door-leaves.test.tsx`.
