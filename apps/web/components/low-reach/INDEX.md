# low-reach

Low reach mode (D036): every control a visitor needs sits in a strip along the bottom of the screen, for wheelchair users and people of short stature who cannot reach the top of a tall kiosk screen. State is the `lowReach` field of the a11y store (`../a11y/settings-model.ts`), so the existing idle reset turns it off. The strip height is the CMS kiosk setting `lowReachStripHeight` (percent of screen height, 30 to 60, default 45; `../../lib/kiosk-settings-store.ts`), set on the app root as `--lr-strip-pct`.

- `FindPane.tsx` also holds the "Verified accessible routes only" toggle at the end of the category row. On an upright screen the way view lists all steps and stands on the bottom row (low-reach.css).
- `LowReachToggle.tsx`: the fixed corner button (inline-start side), always visible, `aria-pressed`.
- `LowReachStrip.tsx`: the strip shell: rail (language, start over, slots for the toggle and the quick actions button), section buttons, the open section.
- `RoomsPane.tsx`: the floor buttons (the one place that chooses floor and room in Low reach, D061), search, category, accessible-routes switch, room list. `MapPane.tsx`: pad, stepper. `RoutePane.tsx`: playback, steps, voice, captions, scrubber slot. `DockedRoomCard.tsx` (also gets the card's Rewind / Pause-Play buttons, word highlight and the 20/80 Start / Go row from the shared card): the selected room's `RoomPopupCard` docked in the strip.
- `MapPad.tsx`: the 3x3 pad (pan, zoom, turn, start view) with press-and-hold, and the Previous / Next / Select room stepper.
- `useLowReach.ts`: active section, stepping highlight, announcement text.
- `low-reach.css`: tokens (`:root` block) and layout. Hides the normal chrome while the mode is on (`.wayfinding-app[data-low-reach]`), docks the quick-actions panel, the route-choice dialog, the sign-language dialog, the idle dialog and the keyboard panel inside the strip. Checked by `tests/unit/a11y-css-tokens.test.ts`.

Outside this folder: `../map-render/PadCamera.tsx` + `padModel.ts` + `padBridge.ts` (the camera work, in the render loop), `../../lib/room-stepping.ts` (order), `BlockBatch.setPinned` (the stepping highlight), the quick-actions button, kept in the map workspace and moved into the rail's slot by CSS only (`../a11y/QuickActions.tsx` adds a hidden text label).

Boundaries: no routing, no data, no extra 3D drawing. In this mode the floating room pop-up and the Follow view label are not mounted (the card lives in the strip). Tests: `tests/unit/low-reach-*.test.ts`, `tests/integration/low-reach.test.tsx`, `tests/e2e/low-reach.spec.ts`.
- Stepping list (D037): the app passes the directory result narrowed by the published per-floor curation (`lib/low-reach-curation.ts`); this folder only renders the stepper and its disabled reason.
