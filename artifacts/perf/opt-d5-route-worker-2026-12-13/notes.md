# Notes D5 (route worker)

## What changed
- lib/route-worker/ (new): route-worker-core.ts (protocol, graph store, `speculate` generator), route-worker.ts (worker entry), route-worker-client.ts (page side), INDEX.md.
- lib/route-prep.ts: `partCacheKey`, `primeRoute`, `primeSmoothedPart`, `speculationFloorIds` (the worker feeds the same caches the real path reads).
- components/WayfindingApp.tsx: speculation effect posts to the worker (falls back to `speculationSteps` in idle slices when there is no worker, it fails, or a route graph is supplied); loaded floors are warmed in the worker 1.5 s after map ready; Browse mode preloads the floor drawing.
- lib/source-drawing-preload.ts (new): see "Attribution" 2.
- packages/routing unchanged. Bundling: Next 16 / Turbopack compiles `new Worker(new URL('./route-worker.ts', import.meta.url))` to a `turbopack-worker-*.js` chunk (checked in the build output and by the worker starting in Chrome).

## Attribution of the long tasks after selecting a room (Chrome trace, 3x CPU, production build)
1. Route speculation (D3): one unsliceable 100+ ms smoothing unit, plus findRoute prepare and the smoother build. Now in the worker (job takes about 0.5 s in the worker; main thread only receives messages and fills two Maps).
2. Not routing: the room card's "Drawing detail" thumbnail is an `<image href="/maps/B03/GF/master.svg">`; the browser parses the 1 MB SVG in `SVGImage::DataChanged` in one main-thread task (242 ms at 3x CPU) on the first selection. Present in D2 too (S7 244 ms before any speculation existed). `createImageBitmap` cannot decode SVG (InvalidStateError), so the parse cannot leave the main thread. A retained `Image` created when Browse opens makes the later `<image>` cost 22 ms (scripts/svg-experiment.mjs, also with the cache disabled).
3. Still there after D5 (trace-same.json, trace-cross.json): click handler 75 ms (React render + layout), rAF frame 66 ms (shader link wait `GetProgramiv`), and one 130-150 ms task: `MessagePort::Accept` with `GLES2::GetGLError` / `CheckFramebufferStatus` waiting on the GPU, i.e. the canvas resize (`.has-selection .map-canvas` narrows the map, KioskCanvas calls `configure` -> `setSize`). Changing that is a layout/UX decision and was not made here.
4. Go here with the result cached (trace-go-same.json): click task 84 ms (React 45 + layout 27 + style), next frames 44 and 33 ms with 18-20 ms shader link waits (route line programs are not the ones `warmRoutePrograms` precompiles, first use links them). Playwright's visible-wait and evaluate round trips add the rest of the harness number.

## Why S5 (direct Go here, no wait after selecting) is slower than D3
In D3 the selection froze the page for about 500 ms (SVG parse and resize) before the harness could click Go here; the speculative job (250 ms debounce) had finished its route and smoothing by then. Now the page answers at once, the harness taps about 185 ms after selecting (D3: 650 ms), nothing is prepared, and the main thread computes (profile s1-go.cpuprofile: smoothPartCached 439 ms, findRoute prepare 70 ms, smoother build 55 ms at 3x with the profiler on). Same code as before; the extra time is the missing head start. A visitor who reads the card for a second or more is in the S7 case.

## Worker memory and graphs
Worker JS heap (DevTools protocol, after GC, worker-memory.txt): 13.6 MB after loading 3 graphs and building 3 smoothers, 13.7 MB after a same-floor job, 14.1 MB after a cross-floor job. The page verifies each worker graph with `graphFingerprint` (stats on `window.__routeWorkerStats`: 3 graphs verified, 0 mismatches, jobs done 1, failed 0 in worker-smoke.mjs).
Graph delivery: the worker fetches the same URL the page used (`/api/navigation/<floor>?revision=...`), so no 1.7 MB graph is structured-cloned on the main thread; verification catches any difference (draft content, a revision change between the two fetches) and falls back to the main-thread path.

## Console errors
worker-smoke.mjs (headed Chrome, select + Go here): the only console error is `GET /favicon.ico 404`, identical on the D3 build (port 3944). No errors from the worker.

## Startup cost found and fixed
Starting the worker warm-up at map ready made the first floor switch (S3) about 55 ms slower (473 vs 394 ms median over 10 runs, D3 394); delaying the background warm-up to 1.5 s after ready gives 404 ms (10 runs). Raw: runs/d5-before-delay, runs/d5-dwell-before-delay (kept), runs/d5-s34-*, runs/d3-s34-*.

## Harness notes
- Same harness as D3 (scripts/measure3x-d5.mjs is a copy of measure3x-d3.mjs, unchanged), D3 production build on :3944 and D5 on :3945, run back to back; extra runs: S34 x10 and S2 x15 per build (runs/*-s34-*, runs/*-s2-*).
- Evidence scripts: worker-smoke.mjs, worker-memory.mjs, timeline.mjs, loaf.mjs, trace-select.mjs + trace-sum.mjs, profsum.mjs, longtasks.mjs, s1-tap.mjs, svg-experiment.mjs, run-sets.sh, run-sets2.sh, run-tests.sh, compare.mjs.
