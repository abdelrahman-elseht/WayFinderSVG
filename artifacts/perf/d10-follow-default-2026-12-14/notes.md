# D10: Follow view default, view switch, minimized card

Verification: jsdom Vitest and tsc only (see tests.txt). No browser, no Playwright, no benchmark, so the camera snap and the chip's look on the real canvas are not checked on screen.

## Changes (file:line)
- `apps/web/components/WayfindingApp.tsx`: 186 `followView` defaults to true plus `cardExpanded`; 427 `followViewOn = followView && !reducedMotion && !lowReach` (the `?follow=1` effect is removed, so the param is ignored); 517 `selectRoom` sets `cardExpanded`; 536 `resetKiosk` sets `followView` back to true; 607 `routeInProgress` (playing, paused, scrubbing) and `followRoom` also covers `complete`; 659 the switch passed to `RouteScrubber` as `trailing`; 664 `minimized` / `onExpand` / `destinationLabel && !cardExpanded` passed to `RoomPopup`. The old side-panel toggle is removed.
- `apps/web/components/RouteScrubber.tsx`: optional `trailing` slot at the inline end of the bar.
- `apps/web/components/room-popup/RoomPopup.tsx` (+ `popupBridge.ts`, `RoomPopupDriver.tsx:91`): `minimized` publishes `bridge.minimized`; the driver keeps growth 0 (label only) when Follow view is not driving the growth; the label renders as a `<button data-testid="room-popup-chip">` with aria-label "name, code. Show room details".
- `apps/web/components/map-render/FollowCamera.tsx:42,102`: the first chase frame after mount snaps `k` to 1, so there is no pass through the whole-route overview.
- `apps/web/app/kiosk.css` (`.view-switch`), `room-popup.css` (chip), `packages/i18n/src/index.ts` (`viewFollow`, `viewFollowUnavailable`, `popupExpand`, en and ar), `room-popup/INDEX.md`, `docs/DECISIONS.md` D039.

## Goals
1. Follow default: a route starts with `followView` true and the switch pressed (same floor, cross floor after the escalator choice and on the next floor, after playback-reset then play). Tests: follow-default.test.tsx, multifloor-wayfinding.test.tsx. Met in jsdom; the camera snap itself is unverified on screen. Reduced motion stays normal view with the switch disabled and an sr-only note.
2. One switch on the route bar next to the scrubber (visible during any route, not inside the side panel). `aria-pressed`, en/ar label, native button (keyboard), RTL via logical properties. Holds across routes, resets on `resetKiosk` (reset button and idle reset). Met.
3. Card: whole on tap/select, chip while playing, paused or scrubbing, whole on `complete`; click and Enter/Space on the chip open it; a new phase collapses it again. Met in jsdom.
4. Tokens only; no transitions added; no per-frame React state (the chip uses the existing label element positioned by the render loop).

## Judgement calls
- Switch sits inside the scrubber bar: the bar already shows for every route and is what the visitor uses; it is hidden in Low reach, which has its own strip.
- Low reach forces the normal view: the pad camera is disabled while the chase camera is mounted (`PadCamera disabled={followMounted}`).
- Label is a stable "Follow view" with aria-pressed (an on/off state), not a label that flips between two names.
- In Follow view the existing growth into the card near arrival is kept; the chip is the same pill as the Follow label.
- `?follow=1` is now ignored (redundant), no `?follow=0`.
- Not covered: pausing in Follow view eases the camera back to the overview (existing behaviour).
