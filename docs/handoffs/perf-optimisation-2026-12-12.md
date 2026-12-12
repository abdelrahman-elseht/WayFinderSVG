# Continuation prompt: kiosk performance optimisation (2026-12-12, second handoff)

Paste everything below the line into a new Claude Code session opened in `F:\projects\WaySvgOpt`.

---

You are continuing a performance optimisation of this wayfinding kiosk app on branch `opt/optimisation01`. Read `AGENTS.md`, `apps/web/AGENTS.md`, then this file. Reply to the user in English, short and clear (the user often writes in Egyptian Arabic).

## How to work (user's rules)
- You are only the orchestrator. Implementation goes to Sonnet subagents (Agent tool, model sonnet, effort medium). Read-only exploration, browser use, measurement and fast test runs go to Haiku subagents (model haiku, effort high). Run independent slices in parallel; never let two agents edit the same file at once.
- Every brief states: a measurable goal, exact scope / out of scope, and checkable evidence in a named folder under `artifacts/perf/`.
- Verify delegated work yourself (read the diff, rerun checks, look at evidence numbers) before reporting.
- Never write to C:. Set TEMP/TMP to `E:\tmp\waysvg` before tests/Playwright.
- The working tree has many uncommitted user changes: never git checkout/reset/stash/clean.
- `npm run build` runs a prebuild that overwrites the tracked `apps/web/public/maps/B03/01/master.svg`. Back it up before any build and restore it after. Committed sha256: `2f4336069efcbd85fbb9d54507fd0cd208d8bd9adca4641a7bccbde2894df0a8`.
- The full `npx vitest run` dies with heap OOM; run targeted files, and `tests/integration/live-data.qa.test.ts` separately with `NODE_OPTIONS=--max-old-space-size=8192`.
- Near 98% of the 5-hour usage limit (get_usage tool), update this file.

## Commit and push (user asked, pending)
The user asked to commit and push to GitHub (origin `abdelrahman-elseht/WayFinderSVG`, branch `opt/optimisation01`) **after slices A and B finish and are verified**, so the commit is not half-edited. Last commit on GitHub: `00e70af` (2026-11-30) "Preserve floor 01 navigation authoring data". Exclude from the commit: `.tmp-*.json`, `.data/navigation/*.lock` and untracked `.data/navigation/*` drafts/backups, `.playwright-cli/`, `apps/web/.next-*/`, and the large trace `artifacts/perf/baseline-2026-12-12/trace-route.json` (rest of `artifacts/perf` is fine). Include the floor 02 source pack `maps/B03/02` (33 MB, source drawings) and the other untracked floor-02 data/scripts/tests.

## Target (user decisions)
- Local kiosk, Windows, 1920x1080 (also 4K), mouse, weak CPU. Mobile/network throttling irrelevant.
- Behaviour must stay the same, tested through the UI (Playwright: click block, start route, playback, floor switch, cross-floor, Arabic/RTL, keyboard).
- Decisions are recorded in `docs/DECISIONS.md` D016 (map raster, 35 KB), D017 (Segoe UI system font, weights 400/700, pin still when idle), D018 (plain roofs, door notches, roof names, edge cut).

## Baseline
`artifacts/perf/baseline-2026-12-12/` (`baseline.md`, `measure.mjs` rerunnable: `--url --viewport --dpr --runs --out-dir --plan`). Throttled 6x, 1920x1080 medians: map ready 7.2 s; same-floor playback 17 fps; cross-floor playback 8.7 fps; floor switch 5.7 s; pan p5 10 fps; tap to route 3.3 s; 3D chunk 924 KB raw / 245 KB gzip.

## State at this handoff

### DONE and verified by the orchestrator
- **Map raster (35 KB).** AVIFs GF 34,939 B, 01 35,560 B, 02 35,740 B, made from the cleaned `master.display.svg`. Ink inside the cut: 0. Corridor columns kept: 217/217, 146/146, 7/7. Original master.svg hashes unchanged. Loader check (AVIF vs SVG fallback) diff 1.30% / 0.21% / 0.18%, orientation OK. Decode at 6x: SVG 843-1601 ms vs AVIF 103-138 ms. D016 updated. Evidence: `artifacts/perf/map-raster-2026-12-12/`. The admin-floor-view test failure is pre-existing (it looks for a "Build source candidate" button that no longer exists in source).
- **Slice D (fonts, icons, pin).** All @fontsource imports and the 4 font packages removed; `--font-ui: "Segoe UI",system-ui,Tahoma,sans-serif` in globals.css used everywhere; weights 400/700 only. Font requests on the main screen: before en 5 files 145,584 B / ar 12 files 345,100 B; after 0. lucide already tree-shakes (no change). RouteEndpointPin: idle invalidate 120 per 2 s down to 0; the pin bobs only during playback (user approved). Typecheck passes; 25/25 related tests. Evidence: `artifacts/perf/slice-d-fonts-pin-2026-12-12/`.

### STOPPED MID-WORK (user said stop; agents told to finish the current edit and write PROGRESS.md)
- **Slice A (routing, items 3-8).** Read `artifacts/perf/slice-a-routing-2026-12-12/PROGRESS.md` first. The approach the user approved: rebuild the pre-optimisation `visual-route.ts` in a temp copy (user's own edits kept, only the slice-A changes reverted: structuredClone, grid index, stack simplification, splice assignment; documented in `reconstruction.md`) plus HEAD `index.ts`, capture `parity-before.json` from it, and compare with the new code. Done line: 0 mismatches over all single-floor pairs on GF/01/02 (accessible on/off) plus cross-floor pairs; median findRoute at least 3x faster on GF and 01. Also: lazy diagnostic import in `apps/web/app/api/navigation/[floorId]/route.ts`; `decisions-entry.md` written in the evidence folder for the orchestrator to paste into DECISIONS.md. Check whether `public-navigation-bundle.test.ts` (2) and `map-blocks.test.ts` (1) failures are pre-existing. Files: `packages/routing/src/**`, `apps/web/lib/multi-floor-navigation.ts`, `navigation-store.ts`, `public-navigation-bundle.ts`, the api route, routing tests.
- **Slice B (render loop).** Read `artifacts/perf/slice-b-render-2026-12-12/PROGRESS.md` first. Files: `WayfindingApp.tsx`, `FloorMap.tsx`, `MapTransitionMarkers.tsx`, `RouteEndpointPin.tsx`, `page.tsx` (preload line only), new components. Items: 1 (playback progress in a ref, driven in useFrame), 2 (stable empty constant), 9 (route line as three Line2 with a preallocated buffer), 10 (stable onSelect), 11/18 (one DOM overlay for labels instead of about 50 drei Html; but see the roof-names feature below, which replaces the tags), 12 (no per-frame allocation), 14 (block geometry cached per floor), 16. Plus three user-reported items:
  1. **BUG:** route playback now jumps straight to the destination instead of animating (likely item 1 mid-edit; with frameloop="demand" a ref-driven animation must invalidate() each frame while playing). Fix it so it matches the old duration, easing, line reveal, camera follow and cross-floor sequence. Add a Playwright check that progress rises gradually. Save videos before/after the fix.
  2. **Flash on load:** on refresh a flat 2D SVG preview shows before the 3D map (`WayfindingApp` `<img src={mapAsset}>` about line 365, plus `page.tsx` `preload(mapAsset)` about line 59). Remove the preview entirely (plain background while loading), with one map-image request. Evidence: a hard-reload video at 6x with no flat frame.
  3. **Plain roofs:** remove every roof line in normal mode: the ink border (FloorMap BlockShape about line 119), the orange dashed candidate border (about line 120) and the selection outline (selection shows by colour). Keep the lines only in forced-colors mode. Also find what draws the short vertical ticks on block faces near the bottom edge and report it. Remove them if they are objects on the block. Palette colours must not change (`palette.ts` was checked: unchanged except the user's `secondFloorRoute`).
  Done lines: React commits at most 1 per 100 ms during playback; playback fps at least 2x before; a revisit floor switch reuses cached geometry; 0 master.svg requests; idle and mid-playback pixel diff under 0.5% (excluding the intended roof change); the Playwright UI flow passes.

**Slice B report at stop (not yet verified by the orchestrator):**
- **Code written:** items 1, 2, 9-12, 14 and 16. There is a new module `apps/web/components/map-render/` (Line2 route line, geometry cache, one DOM label layer).
- **Fixed:** the playback-jump bug was its own half-finished edit and is fixed. The flat preview and its preload were removed. Roof lines now draw only in forced-colors mode.
- **Vertical ticks:** these are footprint gaps/notches in the geometry, not line objects, so nothing was changed. They may disappear once door notches and the edge cut are done.
- **Extra fix:** `initialBundle` is memoised, which fixed an infinite effect loop that caused the visual-playback test to run out of memory.
- **Before numbers (dev server, 6x):**
  - same-floor playback 4.4 fps, 3.18 commits per 100 ms;
  - cross-floor playback 0.7 fps;
  - floor switch 13.5 s, revisit 7.3 s.
- **Tests:** targeted files pass. The Playwright UI flow passes except the cross-floor check, which is unconfirmed after a rewrite.
- **Still to do:**
  - All after-numbers. `measure.mjs` must wait for `[data-testid="floor-map"][data-drawing-ready="true"] canvas`, because `.map-drawing-preview` no longer exists.
  - Pixel diffs.
  - The no-flash video.
  - Proof of geometry reuse (`blockGeometryStats`).
  - The cross-floor UI check.
  - Saving `typecheck.log` and `vitest.log`.
- **Typecheck:** fails at `apps/web/app/api/navigation/[floorId]/route.ts(67,30)`, which is slice A's file.

### NOT STARTED (in this order)
1. Verify A and B, then **commit and push** (see above).
2. **Door notches and roof names** (D018; `FloorMap.tsx`, after B):
   - Cut a door-width notch into each raised block's wall and roof edge at its door node (graph nodes with `type: 'door'` and `roomId`). Counts: GF 44, 01 42, 02 17 door nodes, all `status: candidate`, one per room. Circulation rooms have none and get no notch. Room details text keeps saying the door location is unconfirmed.
   - Draw room names flat on the roof (not floating) with the system font in a canvas texture/atlas (0 KB fonts; Arabic shaping and RTL through canvas). They replace the floating HTML tags. Small blocks show the room code only. Clicking the roof still selects the room. Keep keyboard and screen-reader access through an accessible list or the existing directory.
3. **Slice C**: parse the floor graph JSON (1.5-3.6 MB) in a Web Worker and strip unused fields; shrink the 924 KB 3D chunk (bundle analyzer).
4. **Measure**: a Haiku agent reruns `measure.mjs` on a fresh production build (back up and restore the 01 SVG) at 6x, 1080p and 4K, and compares with the baseline. Then run `npm run validate:data`, `npm run test:data`, `npm run typecheck`, the targeted vitest files, and the Playwright UI flow.
5. **Edge cut (last, user chose the end)**: in the map raster, also remove the wall lines hugging every block and the building's outer envelope line. Keep door gaps at the source door nodes (entrance doors on the envelope). Keep corridors, open areas and corridor columns. Files: `scripts/integration/map_cut_mask.py`, `map-raster.mjs`, then `npm run raster:maps`; the original SVG hashes must stay unchanged; send the user before/after crops. Then the **zoom pixelation** the user reported (2048x1024 raster): measure and show the options, a larger raster (bytes over 35 KB), a zoom limit, or swapping to the SVG at close zoom. The user decides.
6. **Leftovers**: add `@jsquash/avif` as a devDependency (stop resolving it from F:\projects\Compression); fix the round-buffer artefacts at concave corners (try a mitre join); update the stale admin-floor-view test label; find out why the full vitest run hits OOM.
