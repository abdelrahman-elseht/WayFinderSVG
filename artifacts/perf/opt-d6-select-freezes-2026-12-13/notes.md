# Notes D6 (select freezes)

## Changes
- components/DestinationDetails.tsx: thumbnail `<image href>` = `mapRasterFor(floor.mapAsset)?.url ?? floor.mapAsset` (owner decision). lib/source-drawing-preload.ts (D5) removed; its WayfindingApp hooks removed. tests/integration/destination-details.test.tsx expects the raster URL.
- components/map-render/floorWarmup.ts: `warmRoutePrograms` keeps its scene alive (materials mirror RouteLine/RouteEndpointPin) instead of disposing it.
- docs/DECISIONS.md D033.

## Attribution (traces/, 3x CPU)
- D5 same-floor selection (d5-sel-same.json): click task 84 ms; one 190 ms main task = `GetGLError` wait on a 168 ms GPU raster (`RendererRasterWorker`, DoEndRaster). With `.room-preview{display:none}` (d5-sel-nothumb.json) both are gone, so the wait is the first GPU paint of the vector thumbnail, not `setSize`. A second selection is cheap. Browse click itself paid the 237 ms SVG parse (d5-browse.json).
- A hidden same-markup copy painted ahead (dashed outline, clipped box) absorbed it (prewarm-exp.mjs), a plain SVG copy did not. That was dropped when the owner chose the AVIF thumbnail.
- D6 same-floor (d6a-sel-same.json): no GPU spike, tasks <= 41 ms except the click task 73 ms (React render ~30 + layout ~20).
- Route programs (link-log.mjs): D5 Go here links 4 programs (traces/d5-links.txt), D6 0 (d6-links.txt). Cause: dispose of the warm materials deleted the programs.
- Network (net-check.mjs): select + Go here requests only the AVIF, 0 master.svg. Console: only /favicon.ico 404 as before.
- Cross floor: harness `locator.click()` scrolls the page 91 px for a room on 01, repainting the whole page (GPU raster 100-120 ms before the click), in D5 and D6. With dispatchEvent click (no scroll, 4 traces each): D5 tasks 108-156 ms, D6 60-95 ms. With the card or thumbnail hidden D6 still shows 0-158 ms GPU raster waits on 01, so the remainder is not the thumbnail; cause not isolated.

## Harness numbers
compare.md (5 runs, plus S3/S4 10 runs). S8 10-run rerun (runs/d5-s8, runs/d6-s8): longest task after selecting median D5 83 ms, D6 135.5 ms (D6 65-252): the scroll artifact above dominates, so this is a harness regression on paper, not on a real tap. Pixel diffs: shots/pixdiff.txt.
