# Slice B status (2026-12-13): verification done

All code done; evidence in this folder. Dev server on 3913 was stopped. Nothing committed. `npm run build` not run.

- Numbers: `after.json`, `compare.md` (same-floor commits 0.30/100 ms, same-floor 9.5 fps, cross-floor 6.6 fps, floor switch 2923/1614 ms, 0 master.svg, 1 raster request per floor).
- Extra fix: WayfindingApp precomputes route smoothing for all loaded parts when the route is set (cross-floor stall of 2.7 s on floor change removed).
- `geometry-reuse.json`: revisits build 0 new geometry. Dev/test only `window.__blockGeometryStats`.
- `pixel-diff/diff.json`: idle/selected en/ar vs `roof-border/before-*`: raw 0.73-1.02 %, 0.12-0.19 % after removing thin roof outlines (intentional removal). No before image of the old renderer exists for a mid-playback frame, so that was not compared. Label positions use the same projection formula as drei Html and line up in the crop (`residual-crop-before-after.png`).
- `no-flash/`: video, frames, `check.json`, `check-page.json`: no flat map frame, 1 raster request on reload.
- `ui-flow/`: 3 passing runs (12 checks each, 0 console errors) plus videos.
- `typecheck.log` (0 errors), `vitest.log` (9 files, all pass, run one at a time).
- `.map-drawing-preview` CSS removed.
- Still not done: MapTransitionMarkers.tsx (not mounted) and RoomBlockPreview Html label (admin) keep drei Html; admin-floor-view test failure is outside this slice.

---

# Earlier notes (before verification)

# Slice B (render loop) progress - stopped on request

Dev server (port 3913) stopped. No file is half-edited. Nothing committed. `npm run build` not run.

## Before numbers (dev server, 6x CPU, 1920x1080, 1 run, `before.json`)
Taken before any edit. Dev build, so absolute numbers are slower than production; compare only with an "after" taken the same way.
- Same-floor playback: 4.4 fps (rAF), 284 React commits in a 21 s window; first 5 s: 159 commits = 3.18 per 100 ms (255 of them in drei `<Html>` roots).
- Cross-floor playback: 0.7 fps, 316 commits in 11.2 s (3.3 per 100 ms).
- Floor switch to 01 (first): 13474 ms; GF back: 5638 ms; 01 again: 7330 ms; GF again: 2450 ms. Commits per switch 167-214.
- master.svg requests at cold load: 1 (the GF SVG).
- "After" numbers: NOT measured.

## Done (code written, not all verified)
- Item 1/2: `apps/web/components/WayfindingApp.tsx`. Per-frame progress lives in refs (`liveProgress`, `liveReveal`); React state updates only at part changes, start, pause, end, stop. Stable `EMPTY_POINTS`/`EMPTY_PARTS`. Progress bar written directly via ref. Passes `visualRoute`, `reveal`, `liveReveal` to FloorMap (replaces `visibleRoute`/`playbackProgress`).
- `initialBundle` is now `useMemo`ed in WayfindingApp. Reason: with the legacy `floorData/graph/contents` props the old code made a new object each render, so `directories` changed each render and `useEffect(() => setRevisionOverrides(new Map()), [directories])` looped forever (visual-playback test ran out of memory). Existing bug in the uncommitted user code, not caused by this slice.
- Item 16 and the flash bug: the flat `<img className="map-drawing-preview">` is removed from WayfindingApp; `apps/web/app/page.tsx` `preload(...)` line and its import are removed. `readyDrawing` is kept and exposed as `data-drawing-ready` on `[data-testid="floor-map"]`. NOT verified: that the AVIF is fetched once (no double fetch), and the no-flash video was not recorded. A frame-strip/video at 6x is still needed in `no-flash/`. The now-unused `.map-drawing-preview` CSS in globals.css was left.
- Items 9-12, 14: new folder `apps/web/components/map-render/` (with INDEX.md): `routeReveal.ts`, `RouteLine.tsx` (three-stdlib Line2, shared preallocated geometry, instanceCount + tip vertex, arrow mesh), `blockGeometryCache.ts` (ref-counted content-keyed cache of extrude and outline geometry), `BorderLine.tsx`, `labelModel.ts`, `MapLabelLayer.tsx` (one DOM layer portalled into the canvas wrapper, memoised items), `MapLabelProjector.tsx` (single useFrame projection, direct style writes, `compact-marker` classList toggling, no allocation per frame, skips when the camera is unchanged).
- `FloorMap.tsx` rewritten around them: `MapLabels`, drei `Html` and drei `Line` removed; stable `select` callback and `onSelectBlock` (BlockShape memo works); frameloop is `always` while `playbackPhase === 'playing'`; Scene follows the camera from the route tip written by RouteLine; `RouteOverlay` keeps its old static `route` API (builds a static visual route) and adds `visual/reveal/liveReveal/playing/tip`.
- Roof lines (user decision, latest): BlockShape draws outlines (solid and dashed candidate) only when `forcedColors` is true; no lines at all in normal mode, selection shows through roof colour only. Palette untouched.
- Tests updated: `tests/integration/map-label-render.test.tsx` (rewritten for the layer/projector, 4 tests), `visual-playback.qa.test.tsx` and `multifloor-wayfinding.test.tsx` (use `visualRoute/reveal/liveReveal` helpers, overall progress read from the progress bar).
- Test results (run one file at a time): map-label-render 4/4, visual-playback.qa 2/2, multifloor-wayfinding 5/5, route-endpoint-pin 14/14, route-endpoint-pin-idle 1/1, app-state.qa 8/8, destination-details 7/7. admin-floor-view 1 failed ("Build source candidate" button not found); it was already listed as uninvestigated in the handoff, cause not found here. No test for blockGeometryCache or routeReveal was written.
- `npm run typecheck`: only error is `apps/web/app/api/navigation/[floorId]/route.ts(67,30)` (another agent's area). My files are clean. typecheck.log and vitest.log were NOT saved to the evidence folder.
- Playwright UI flow (`ui-flow.mjs`, video in `ui-flow/video/`): the run before the final tweaks passed block click, gradual playback (progress rose 0.04..1.00 in ~30 samples, route pixels 292 -> 1448 -> 2285, camera/label layer moved at 27 positions), keyboard selection, floor switch to 01 (47 labels), Arabic/RTL, no console errors. Cross-floor check failed once and passed once (sampling too slow at 6x); the sampling was rewritten (page-side interval) and the last rerun was killed by me. So the cross-floor check is unconfirmed after the rewrite. Results of the last complete run: `ui-flow/ui-flow-results.json` (may be stale/mixed).
- Roof/tick evidence in `roof-border/`: `before-*` (borders on) and `after-*` (no lines) idle and selected screenshots, en and ar, plus zoom crops; `noink-*` has the ground drawing hidden.

## Vertical ticks on block side faces (finding)
Not line objects. With the map ink layer hidden (`roof-border/noink-faces-crop.png`) the ticks remain: they are narrow gaps/notches between neighbouring block footprints and small slots in footprint polygons, so the background shows through the side faces (e.g. the gap in the Lounge G-29 front face). With ink on, the wall/door symbols of the drawing sit right at the base and look like extra ticks. They are footprint geometry/seams, so nothing was removed or hacked. Not changed.

## Playback-jump bug (user report)
Cause: while this slice was half applied, WayfindingApp already sent `visualRoute/reveal/liveReveal` but FloorMap still read `visibleRoute` (undefined, defaulted to the full route), so the full route drew at once. FloorMap is now finished and the UI flow shows gradual playback and camera follow. The separate "before-fix" video was NOT captured (the broken state no longer exists and git stash/checkout are forbidden). `playback-bug/` folder not created; `ui-flow/video/` and `ui-flow/playback-samples.json` serve as the after-fix evidence. The check is in `ui-flow.mjs` ("playback progress rises gradually", "drawn route pixels grow gradually", "camera follows").

## Not done
- After-measurement (commits per 100 ms, fps same/cross-floor, floor switch and revisit time, master.svg count, AVIF single request) with `measure.mjs`. NOTE: `measure.mjs` waits for `.map-drawing-preview` to disappear, which no longer exists; change `mapReady` to wait for `[data-testid="floor-map"][data-drawing-ready="true"] canvas` before rerunning.
- Pixel diff idle en/ar and mid-playback frame before vs after (`pixel-diff/`). No "before" screenshots of the original code (drei labels/lines) exist; only the roof-border before/after pair (the roof lines were removed deliberately and are excluded from the 0.5% target).
- Line-object count before/after for roofs (before: 1 solid line per block + 1 dashed per candidate block, each its own LineGeometry; after: 0 in normal mode). Not counted numerically.
- `no-flash/` video and request counts; `playback-bug/` videos.
- Floor-switch geometry reuse proof (`blockGeometryStats` exists in `blockGeometryCache.ts`; nothing reads it yet).
- Not applied: MapTransitionMarkers.tsx (not mounted anywhere in the app, still uses drei Html); RoomBlockPreview's single Html label (admin only).
- Behaviour differences to check by eye: labels no longer hide when behind the camera (never happens with this orthographic camera); label wrappers start `display:none` until the first frame positions them.
- typecheck.log, vitest.log, DECISIONS.md/known-issues note for the module.

## Verify commands
```
set TEMP=E:\tmp\waysvg & set TMP=E:\tmp\waysvg
npm run typecheck                      # expect only the api/navigation/[floorId]/route.ts error (other agent)
npx vitest run tests/integration/map-label-render.test.tsx      # one file per run; never the full suite
npx vitest run tests/integration/visual-playback.qa.test.tsx
npx vitest run tests/integration/multifloor-wayfinding.test.tsx
npx vitest run tests/integration/route-endpoint-pin.test.tsx
npx next dev apps/web --hostname 127.0.0.1 -p 3913     # stop by PID when done
node artifacts/perf/slice-b-render-2026-12-12/ui-flow.mjs --out artifacts/perf/slice-b-render-2026-12-12/ui-flow --video artifacts/perf/slice-b-render-2026-12-12/ui-flow/video
node artifacts/perf/slice-b-render-2026-12-12/measure.mjs --out after.json   # after fixing mapReady as noted
node artifacts/perf/slice-b-render-2026-12-12/shoot.mjs --dir <dir> --tag <tag>
```
