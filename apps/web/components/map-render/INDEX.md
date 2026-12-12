# map-render

Per-frame rendering helpers for the 3D floor map (`../FloorMap.tsx`). Nothing here owns data, routing or playback timing.

- `routeReveal.ts`: pure arc-length reveal of a `VisualRoute` (no allocation per frame). Unit test: `tests/unit/route-reveal.test.ts`.
- `RouteLine.tsx`: route underlay + core as three `Line2` objects sharing one preallocated geometry; progress only changes `instanceCount` and the tip vertex.
- `blockGeometryCache.ts`: ref-counted cache of block extrude and outline geometries, keyed by content, so a floor switch reuses geometry. Dev/test builds expose its hit counters as `window.__blockGeometryStats`; unit test: `tests/unit/block-geometry-cache.test.ts`.
- `BorderLine.tsx`: block outline `Line2` on a cached geometry.
- `labelModel.ts`: label text, anchor height and the shared registry that links the DOM layer to the projector.
- `MapLabelLayer.tsx`: one DOM layer (portal into the canvas wrapper) holding every map label; memoised items.
- `MapLabelProjector.tsx`: R3F `useFrame` that projects labels, writes their transforms and toggles `compact-marker` without React state.
