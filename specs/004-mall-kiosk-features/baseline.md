# Baseline before the mall features (T001)

Measured 2026-12-22 on `99a7466` (same code as `opt/optimisation01` `c8b6e24`), cloud machine, 4 CPUs, Node 22.24. Compare against this list: only a failure that is not here is new.

| Check | Result |
| --- | --- |
| `npm run typecheck` | passes |
| `npm run validate:data`, `npm run test:data` | pass |
| `npm run build` | passes, 6 "Dynamic filesystem access" warnings |
| `npm test` | 30 failing cases plus 2 files that cannot load, listed below |
| Home page HTML | 47.3 KB uncompressed, about 35 ms on the server after the first request |
| First-load JS and CSS | 14 files, 261.6 KB with gzip |

Known failing Vitest cases, by file:

- `tests/integration/admin-floor-view.test.tsx`: 1
- `tests/integration/availability-contract.qa.test.ts`: 2
- `tests/integration/edited-runtime-graph.test.ts`: 1
- `tests/integration/escalator-ride-real-data.test.tsx`: 2
- `tests/integration/floor-01-route-quality.test.ts`: 1
- `tests/integration/floor-01.qa.test.ts`: cannot load (an edge of the 01 graph crosses outside the navigable areas)
- `tests/integration/live-data.qa.test.ts`: 2
- `tests/integration/map-blocks.test.ts`: 1
- `tests/integration/navigation-v2-routing.qa.test.ts`: 2
- `tests/integration/visual-corners.qa.test.ts`: 4
- `tests/integration/visual-route.qa.test.ts`: 2
- `tests/unit/low-reach-curation.test.ts`: 1
- `tests/unit/map-display-filter.test.ts`: 5
- `tests/unit/map-raster.test.ts`: 3
- `tests/unit/navigation-authoring.test.ts`: cannot load (needs the Python package `shapely`)
- With the Python packages installed (`.venv`), that file loads and 2 of its 6 tests fail (GF, 01: "loads serialized masks"), and `tests/qa/admin_editor_test.py` has 4 errors (`KeyError: None`). Same on `feat/mall-kiosk-features` 893c3a2, seen in phase 6.
- `tests/unit/public-navigation-bundle.test.ts`: 1
- `tests/unit/validator-segment-cuts.test.ts`: 2

`tests/unit/content-store.test.ts` can also pass its 5 s limit when the machine is busy; it passes when run alone.

Browser tests (Chrome for Testing 159, software rendering, `next dev`):

- `wayfinding.qa`, `floor-01.qa`, `floor-02.qa` and `floor-picker.qa` failed before this work too. They look for the Browse button, which has been inside the collapsed directory panel since the panel became closed by default, so they need rewriting before they can protect anything.
- `low-reach.spec.ts`, run test by test in headless mode: the reach check, the pointer journey and the CMS strip height pass. Room stepping and both curation tests fail. The keyboard journey does not finish in 170 s with software rendering.

After phase 0 every one of these results is the same, and a 1920x1080 screenshot of the start page is identical byte for byte. HTML +0.6 KB, first-load JS +1.9 KB with gzip, `GET /api/venue` 4 ms (304).
