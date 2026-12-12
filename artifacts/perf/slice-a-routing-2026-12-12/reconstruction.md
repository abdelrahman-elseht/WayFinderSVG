# Reconstructed "before" routing copy (before-src/)

Rebuilt from `git diff HEAD -- packages/routing/src/*`, not by touching working files.
- `index.ts` = `git show HEAD:packages/routing/src/index.ts` (clean at HEAD before slice A; every hunk in the working diff is slice A).
- `geometry-safety.ts` = current file (git shows no diff against HEAD).
- `visual-route.ts` = HEAD version + the ONE non-slice-A hunk kept (`preservePolyline` option: signature line and `enabled = !preservePolyline && ...`). It is the only visual-route hunk used by an unrelated uncommitted edit (WayfindingApp.tsx passes `preservePolyline: floorId === '02'`).

| visual-route.ts hunk (vs HEAD) | Decision | Reason |
|---|---|---|
| `createPointIndex`, `cloneRings` helpers | reverted (absent) | slice A (b) |
| `createRouteSmoother(input, { preservePolyline })` signature + `enabled = !preservePolyline && ...` | KEPT | user edit, not slice A |
| `structuredClone(input)` replaced by partial copy | reverted (structuredClone restored) | slice A (a) |
| `incident` map push instead of spread | reverted (spread form) | slice A micro-opt |
| anchors list with copied points + `createPointIndex` | reverted (linear `anchors.find`) | slice A (b) |
| `protectedPoints.some` -> grid index | reverted (linear scan) | slice A (b) |
| stack-based simplification | reverted (splice loop) | slice A (c) |
| `candidate.points = ...` assignment | reverted (`splice(0, len, ...)`) | slice A (d) |
| `vertices.slice(i-1,i+2)` destructuring -> indexed reads | reverted | slice A micro-opt |

Verified: the only diff between HEAD and before-src/visual-route.ts is the two preservePolyline lines.
