# room-popup

The room pop-up (D034, look from D035 / mockup v5): a card that floats on the map beside the selected block, replacing the right-hand side panel. In Follow view it starts as a brand-blue label pill above the destination and grows into the full card as the camera approaches.

- `RoomPopupCard.tsx`: the card markup: photo hero (`content.image`, else the source-drawing crop) with name, code and floor, close button, description with a 3-line More toggle, sign-language tile, notes, audio controls, Start here / Go here. Not used by the CMS preview (that keeps `../DestinationDetails.tsx`).
- `RoomPopup.tsx`: DOM only. Shell, card (plate wrapping `RoomPopupCard`), pointer tail, Follow label pill. Measures workspace and card on resize, publishes target and layout to the bridge, moves focus into the card on open and back to the opener on close, closes on Escape (unless a dialog is open), docks the card like the old panel if no map frame places it (no WebGL).
- `popupBridge.ts`: the plain mutable object shared by `RoomPopup`, the render loop and `../map-render/FollowCamera.tsx`. React writes it on open/close/measure; the loop reads it every frame. No React state per frame.
- `popupModel.ts`: pure maths, unit-tested (`tests/unit/room-popup-model.test.ts`): `placeCard` (above, below, then beside; reading side first; previous side kept near a boundary; always inside the bounds), `approachGrowth` (remaining route length in plan units to 0..1, smoothstep), `popupLook` (scale, opacities, label swell, content rise after the mockup's morph; reduced motion cross-fades only), `floorBadge` (the letter in the label circle), `smoothDamp` (critically damped follow).
- `room-popup.css`: static look and the quick normal-view open animation. Sizes, radii, font sizes and the muted/ink pair are tokens in its `:root` block; the brand colours live in `app/globals.css`. No big blur shadow, no per-frame layout property.

Boundaries: the per-frame projection and style writes live in `../map-render/RoomPopupDriver.tsx` (transform and opacity only). Card content stays in `../DestinationDetails.tsx` (shared with the CMS preview). Selection and playback state stay in `../WayfindingApp.tsx`.
- Low reach (D036): the floating `RoomPopup` is not mounted; `RoomPopupCard` is reused unchanged inside `components/low-reach/DockedRoomCard.tsx`.
- Minimized card (D039): while a route is in progress `RoomPopup` gets `minimized`; the label pill becomes the `room-popup-chip` button (opens the card via `onExpand`) and the loop holds growth 0 unless Follow view drives it.
