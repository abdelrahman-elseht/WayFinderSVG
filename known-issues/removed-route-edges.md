# Route edges removed to pass the data check

**Symptom:** on a fresh install the ground-floor toilets G-41 and G-42 (and Copy Room, Archives Room, Garbage Chute, Control Room, Stairs 3) showed no route from the default start.

**Cause:** commit d037f11 (2026-12-13) deleted 5 GF and 6 floor 01 edges whose geometry leaves the walkable area, so `npm run validate:data` and the build passed. The app had always accepted them at runtime (`allowUnsafeGeometry` for GF and 01). Floor 01 at runtime still had them through `.data/navigation/B03-GF.json.01`; GF had no snapshot, so it lost them.

**Fix (D040):** edges restored; the pipeline check uses the runtime rule for GF and 01 (`GEOMETRY_TOLERANT_FLOORS` in `scripts/integration/pipeline.mjs`).

**Still open:** fix the geometry in the admin editor instead of tolerating it.

| Floor | Edge | Outside walkable area (map units) | Wall contacts |
| --- | --- | --- | --- |
| GF | B03-GF-v2-e-5cf783aaf80e | 15.9 | 0 |
| GF | B03-GF-v2-e-d3b96842a549 | 15.9 | 0 |
| GF | B03-GF-v2-e-5d1937f7d3db | 5.1 | 2 |
| GF | B03-GF-v2-e-994dd8c00017 | 2.2 | 0 |
| GF | B03-GF-v2-e-9d44af61d9ee | 0.6 | 0 |
| 01 | B03-01-e0223 | 50.3 | 0 |
| 01 | B03-01-e0147 | 1.6 | 0 |
| 01 | B03-01-e0151 | 0.9 | 0 |
| 01 | B03-01-e0130 | 0.7 | 0 |
| 01 | B03-01-e0150 | 0.3 | 0 |
| 01 | B03-01-e0140 | 0.2 | 0 |

**Check before changing graph data:** count edges against the previous commit and route from the default start to every room; a drop in either is a regression.
