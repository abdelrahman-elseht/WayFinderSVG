## 2026-12-12 Routing performance (slice A): exact-output speedups

Decision: speed up `findRoute`, the route smoother and the published-bundle path without changing any route output.

Changes
- `packages/routing/src/index.ts`: Dijkstra uses a binary min-heap with ties broken by discovery order (same choice as the old linear scan); the graph fingerprint is computed without allocation; `prepare()` no longer `structuredClone`s the graph; start/end safety is memoised per prepared graph. The result is still copied once on return because callers may mutate it.
- `packages/routing/src/visual-route.ts`: `createRouteSmoother` copies only walls/areas/floor constraints instead of cloning the whole graph; anchors and protected points use a grid-bucket index with the same 1e-7 equality and earliest-match rule; simplification is stack-based instead of repeated `splice`.
- `apps/web/lib/multi-floor-navigation.ts`: `multiFloorNavigation` and `routeGraphForTransition` are memoised on graph identity.
- `apps/web/lib/public-navigation-bundle.ts`: public bundle, map bundle, revision hash and per-floor directories are memoised per bundle (`publicFloorDirectories`).
- `apps/web/app/page.tsx` (other agent's file, edited earlier in this slice): the diagnostic graph is a dynamic import used only in diagnostic mode. The API route `[floorId]/route.ts` already imports it lazily; its `diagnosticBundle` parameter type was widened to `FloorBundle['contents']` to fix a type error.

Evidence (artifacts/perf/slice-a-routing-2026-12-12/)
- Parity: 15356 cases (all single-floor endpoint pairs on GF/01/02, accessible on and off, plus cross-floor pairs at stride 3). 0 differences against output captured from the reconstructed old code (route hash, distance, status, smoothed route).
- findRoute median/p95 ms, before to after: GF 12.30/18.00 to 0.91/1.44; 01 34.32/54.39 to 2.34/3.08; 02 57.21/80.31 to 1.34/1.82; cross-floor 72.91/111.22 to 4.64/5.30. See `speed.md` and `bench-extras-after.json` for smoother creation and cold-route timings.
- Known failures unrelated to this slice: see PROGRESS.md.
