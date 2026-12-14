# Notes D3+D4

## A. Batching and floor layers (no WayfindingApp.tsx change)
Files: map-render/BlockBatch.tsx, BlockOutlines.tsx, FloorLayer.tsx, blockBatchModel.ts, blockColours.ts, floorLayers.ts, floorTextures.ts, floorWarmup.ts, sceneModel.ts, DoorLeaves.tsx, RoofNames.tsx, FollowCamera.tsx, followFade.ts, FloorMap.tsx; lib/public-rooms.ts.
Per-frame hooks: RoofNames skips unchanged zoom, drawing-ready useFrame removed. Invalidate-only-on-change during playback not applicable (route animates every frame). Pin change guards not done.
Hidden-layer roof re-plan now waits 600 ms for the canvas size to settle (FloorLayer.tsx).
Pixel states: scripts/pixel.mjs, results pixel/diff/diff.json. Follow view differences are the bobbing pins (time dependent) and block fade edges.

## B. Speculative route preparation (touches WayfindingApp.tsx)
Changes in WayfindingApp.tsx only: imports from lib/route-prep (findRouteCached, smoothPartCached, speculationSteps, verticalTransitionOptions), smoothFor uses smoothPartCached, rooms use publicRoomsFor, and the 'speculate' effect (250 ms debounce, idle slices, cancelIdle on change). Logic lives in lib/route-prep.ts.
Open: smoothing of one route part is a single 100+ ms unit, so selecting a room still causes long tasks (S7 max 406 ms vs 244 before). Slicing smoothing needs a change in packages/routing (out of scope).
Measured with scripts/measure3x-d3.mjs (S7, S8) and runs/*; S1 profile: profiles/.

## Checks run
tsc 0 errors; validate:data, test:data pass; 13 related vitest files each alone pass (tests/*.log). Public master.svg and manifest checked unchanged after builds.
