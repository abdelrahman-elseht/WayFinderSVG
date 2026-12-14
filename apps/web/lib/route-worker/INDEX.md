# route-worker

Runs the kiosk's speculative route preparation (route, transition choices, smoothed parts) in a dedicated Web Worker, so selecting a room never blocks the main thread (D032). Nothing here changes what a route is: the worker runs the same `findRoute`, `createRouteSmoother`, `multiFloorNavigation` code.

- `route-worker-core.ts`: pure. Message protocol, per-floor graph store, the `speculate` generator (mirrors `speculationSteps` in `../route-prep.ts`), single active job with cancel between units. Runs in the worker, in vitest and as the parity reference.
- `route-worker.ts`: the worker entry (postMessage + fetch of `/api/navigation/<floor>`). Started by `new Worker(new URL(...))` in the client.
- `route-worker-client.ts`: page side. Starts the worker, has it load each floor graph once (it fetches the payload itself, no graph is serialised on the main thread), compares its graph fingerprint with the page graph's, posts jobs, and primes `../route-prep.ts` caches (`primeRoute`, `primeSmoothedPart`) with the results. Any failure calls `onUnavailable` and the caller runs the old main-thread idle path. Exposes `window.__routeWorkerStats` (counts of verified graphs, jobs, mismatches).

Test: `tests/unit/route-worker.test.ts` (200 same-floor + 200 cross-floor pairs equal the main-thread path).
