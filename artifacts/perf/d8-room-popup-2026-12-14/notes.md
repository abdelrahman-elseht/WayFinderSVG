# D8: room pop-up replaces the side panel

Build: production, `apps/web/.next-d8`, headed Chrome on the GTX 1660 Ti, 1920x1080 inner window, no CPU throttle.
Scripts that made the evidence: `scripts/` (shots-normal.mjs, shots-follow.mjs, record-follow.mjs, analyze-clip.py).

## Files
- `shots/before*.png` old side panel, same rooms (baseline build).
- `shots/normal-*.png` en small (G-36), large (G-05), left edge, top edge; ar small, large, left edge, right edge; high contrast; dark + text size 2.
- `shots/follow-{en,ar}-{far,mid,near}.png` label, growing, full card (G-29 Lounge).
- `video/follow-en-growth-clip.mp4` 60 fps screen recording of the approach (ffmpeg gdigrab), `video/reduced-motion-clip.mp4`.
- `video/follow-en.frames.json`, `video/follow-en.timeline.json` (per-frame popup style log from the page).

## Design
- Card anchors to the projected block: roof ring and ground ring are projected with the camera that is being drawn; anchor = top-centre of the on-screen extents. Placement order: above, below, beside (reading side first, so left first in RTL); the previous side is kept while it still fits within 12 px (no flicker). If nothing fits the card is clamped on screen and the tail is dropped (`data-pinned`). It never covers the block's own label because the tail tip stops at the extent edge and the card sits outside the extents.
- Card is landscape (640 px, two columns). The portrait 340 px card was 681 px tall and could never sit above a block.
- Bounds: workspace, minus 24 px next to the directory toggle, minus the route captions/scrubber when present.
- Map canvas keeps full width. The old `.has-selection .map-canvas` inset and the collapse toggle are removed (the resize cost about 150 ms of GPU wait, D006/D033).
- Per frame the driver writes only `transform` (translate3d + scale) and `opacity` on four elements, from the existing render loop (priority 0 in normal view; from `FollowCamera` in Follow view, after its camera update). No React state per frame, no layout properties, no drei Html, no raycast. Writes happen only when the camera or target changed (normal view) or while a damper is unsettled.
- Shadow is `0 2px 8px` on the plate only (the 45 px detail-card shadow is removed in the pop-up).

## Follow growth
- Driver: remaining route length in plan units (`sourceLength * (1 - reveal)`, same ref the playback uses). far = min(880, 0.8 * routeLength), near = min(130, 0.6 * far). `growth = 1 - smoothstep(near, far, remaining)`.
- G-29 route is about 1560 units, so the window is 880 to 130 (measured on the scrubber: label until about 0.45, card full at about 0.8).
- Look from growth g: scale 0.42 to 1 (smoothstep), label opacity fades out over g 0.03..0.33, plate fades in over 0.12..0.42, content over 0.25..0.8. So the label dissolves into an empty plate, then the content appears. Scale is about the tail tip on the block edge.
- Placement is decided at full size, so the side cannot change just because the card is small. Outputs go through critically damped followers (smoothTime 0.09 s), Follow view only; snap on first frame, a new target, or a jump of 360 px or more.
- Scrubbing back reverses the same curves.
- Reduced motion: model has scale 1 and a cross-fade (smoothstep .4..6), but the app never starts Follow view under reduced motion (`followViewOn = followView && !reducedMotion`), so that branch is unreachable today. `video/reduced-motion-clip.mp4` therefore shows the normal-view pop-up with the route shown at once (no growth).

## Frame evidence (no throttle, real GPU)
- Page side: 185 rAF frames in the 3.08 s growth window = 60.0 fps, interval median 17 ms, p95 18 ms, max 47 ms; 163 of 185 frames changed the pop-up style (the rest are settled frames).
- Video side (gdigrab 60 fps on a 2560x1440 desktop, cropped 1920x1080): 161 captured frames in 3.08 s (52.3 fps); ffmpeg mpdecimate distinct frames 158 default thresholds (51.3 fps), 161 strict (52.3 fps). Every captured frame differed, so the 52 fps is the capture ceiling (gdigrab misses frames), not the page. Whole 4.68 s clip: 233 strict / 219 default distinct of 236.

## Removed
Side panel layout, details toggle and collapse state, `.has-selection`/`.has-room-details`/`.details-collapsed` rules (globals, kiosk, a11y-modes), canvas narrowing on select.

## Not verified / open
- e2e specs are updated (`tests/e2e/wayfinding.qa.spec.ts`) but not run (no browser-test run against a dev server in this slice).
- The Follow card can overlap the route arrow; a very large block (Auditorium) gets a pinned card without a tail.
- Colour-mode tail and plate rely on adding them to the `filter:url(#a11y-dom)` list in a11y-modes.css.
