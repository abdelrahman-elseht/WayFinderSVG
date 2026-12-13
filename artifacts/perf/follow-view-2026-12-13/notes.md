# Follow view prototype (2026-12-13)

## What it does
- Toggle "Follow view" / "عرض المتابعة" in the playback controls (button, aria-pressed, Enter/Space). Off by default; `?follow=1` turns it on.
- On and playing: a PerspectiveCamera (fov 50, pitch 40 deg, 6 units from a focus point 1.3 ahead of the arrow, so the arrow sits in the lower third) rides behind the route tip. Heading = direction to the route point 250 plan units ahead, low-passed (rate 3.2/s); camera position damped (7/s). Frame-rate independent.
- Blocks on the sight line camera to arrow fade to 30% (material opacity, 10/s). Same meshes, no extra draw call. Blocks are made `transparent` once when the camera mounts (one shader variant), restored on unmount.
- Cross-floor: the tip is invalid during the transition part, so the camera blends back toward the overview, the existing floor switch happens, then it settles behind the arrow on the new floor (heading re-seeded).
- End / pause / toggle off: blend (rate 4/s, smoothstep) to an overview pose that is a 10 deg lens backed off to frame the same ground as the orthographic camera, so the cut to the real orthographic camera is seamless. Then FollowCamera unmounts.
- Reduced motion: button disabled with a visible note; ortho behaviour unchanged (check: reduced-motion-check.json).
- Off: FollowCamera is lazy and never mounted; no code or per-frame work. The old ortho "follow the tip" pan is skipped only when Follow view is on.

## Files
New: `apps/web/components/map-render/followCameraModel.ts` (pure maths), `FollowCamera.tsx`, `tests/unit/follow-camera-model.test.ts` (10 tests). Edited: `FloorMap.tsx` (prop `followView`, lazy mount, OrbitControls `enabled`), `WayfindingApp.tsx` (state, `?follow=1`, button, bilingual strings inline in the local copy), `map-render/INDEX.md`.

## Design choices
- Render takeover (useFrame priority 1, `gl.render(scene, ownCamera)`) instead of swapping the default camera: the ortho zoom/frame effects in Scene and slice C's KioskCanvas are untouched.
- Endpoint pins billboard to the default camera's quaternion; while following, that quaternion is lent the chase camera's and given back each frame / on unmount.
- Occlusion is a pure segment-vs-prism test on block footprints (bbox reject, then polygon), not a raycast.

## Rough edges
- Clicks/hover during follow raycast with the orthographic camera, so picking is wrong; OrbitControls are disabled while it is mounted.
- Roof text does not fade with its block; doors and pins are not occlusion-tested.
- Camera constants are tuned on GF/01 by eye (block height 0.65, building about 17 units); no per-floor tuning, no zoom buttons while following.
- The faded blocks switch to the transparent pass while mounted: sorting by object centre, possible rare popping between overlapping blocks.
- Cross-floor at 6x CPU: 16.5 fps vs 24.7 off (p95 frame gap 184 vs 83 ms): first frames on the new floor rebuild the fade list and compile the transparent variant. A full build should pre-warm (`renderer.compile`) at mount.
- Headless Chromium uses SwiftShader (software GL), so the fps numbers are GPU-bound and 6x CPU throttle changes them little; they are not kiosk numbers. 4K not measured.
- Route end: the arrow rides to the destination, then eases back; no arrival pause or destination highlight.
- Heading look-ahead is in plan units, not metres (no metric scale exists).

## A full build still needs
Pre-warmed shaders; picking through the chase camera or pointer lock during follow; zoom/tilt controls; fading roof text and pins; per-floor tuning and a kiosk GPU measurement at 1080p and 4K; admin/CMS setting for default on; Arabic copy review by the owner.
