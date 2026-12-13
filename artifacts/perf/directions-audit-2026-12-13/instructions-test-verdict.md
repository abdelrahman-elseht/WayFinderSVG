# Verdict: tests/unit/instructions.test.ts, destination side case

Failure: `expected 'وجهتك على اليمين.' to be 'وجهتك على اليسار.'` (actual = right, expected = left).

## Verdict

**The code is wrong, and the specific defect is a cache collision in `packages/routing/src/index.ts`, not the turn logic. The test expectation is correct.**

## Geometry of the case

Synthetic corner, mutated after one prior `findRoute` call:

- Corridor a(0,0) to b(10,0): heading east.
- Door c moved to (10,-10); edge b-c geometry `[[10,0],[10,-10]]`.
- In SVG y-down coordinates, y=-10 is up on screen (north). Walking east, north is on the left.
- Turn at b: heading_in = atan2(0,10) = 0 deg, heading_out = atan2(-10,0) = -90 deg, delta = -90 deg, which is a left turn (cross product = 10*(-10) - 0*0 = -100 < 0).
- Expected: `destination-left`, Arabic `وجهتك على اليسار.` (the test's expectation).

## Measured

| Case | Route points returned | Instruction | Arabic text |
|---|---|---|---|
| A. Fresh graph, mutated geometry, no prior call | (0,0),(10,0),(10,-10) | destination-left | وجهتك على اليسار. |
| B. Repo code, one prior call, then mutated | (0,0),(10,0),(10,10) (stale) | destination-right | وجهتك على اليمين. |
| C. Same as B on a copy with the numeric hash changed | (0,0),(10,0),(10,-10) | destination-left | وجهتك على اليسار. |

Case B reproduces the reported failure. The returned points still show the old node at (10,10), so the route and instructions are from the pre-mutation graph.

## Root cause

`graphFingerprint()` in `packages/routing/src/index.ts` keys `routeCache` and `preparedCache` by a 32-bit hash of the graph. `hashValue` hashes a number by XOR-ing its two 32-bit halves of the IEEE-754 bits into an FNV-style state. A pure sign flip (x to -x) changes only bit 31 of the Float64 high word, and that difference survives the multiply and XOR steps unchanged. Two sign flips therefore cancel, and the fingerprint is identical.

Measured fingerprints (copy of the module, instrumented, no repo edits):

| Mutation (after one prior call) | Fingerprint | Result |
|---|---|---|
| Original graph | d5aa1bf7 | - |
| Node c y 10 to -10 only (one sign flip) | 55aa1bf7 | recomputed (changes bit 31 only), no route because the edge geometry no longer ends at the node |
| Node c y and edge b-c y, both 10 to -10 (two sign flips, the test) | d5aa1bf7 | **same as original, stale result returned** |
| Node c y 10 to 11 (magnitude change) | 44361bf7 | recomputed correctly |

Because the fingerprint matches, `findRoute` returns the cached route from before the mutation (`routeCache`), and the prepared adjacency is reused (`preparedCache`). Calls with a new cache key (for example `{ unsafeGeometry: true }`) recompute correctly, which confirms the staleness is in the cache.

## Why it matters

In the app, graphs are normally static, so this is unlikely to show to visitors through sign-only edits. It is still a correctness defect: any editor or host that mutates a graph in place, and flips coordinate signs in pairs, can receive stale routes and stale instructions. Coordinates in the B03 drawings are positive, so the current data is not affected.

## Fix verified on a copy (not applied to the repo)

Replacing the numeric branch of `hashValue` with a hash of `String(value)` (in `E:\tmp\waysvg\routing-fixcheck`) makes case C correct. The remaining assertions of this test file were not run through vitest, since that writes a results cache under `node_modules/.vite`. They depend on the same routing code, so they should be re-run after the fix.

Suggested fix for the owner: hash numbers through `String(value)` (verified above), then add a regression test that mutates a graph in place after a prior call with a sign-only pair of changes and asserts the new route.
