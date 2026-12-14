# D8b: room pop-up restyled to mockup v5 (NAID blue)

Reference: `artifacts/perf/d8-room-popup-2026-12-14/mockups/popup-option-a-v5.html`. Decision record: `docs/DECISIONS.md` D035.
Build: production, `apps/web/.next-d8b`, headed Chrome on the real GPU (GTX 1660 Ti), 1920x1080 inner window, no CPU throttle.
Two servers on the same build: :3951 with the real content, :3952 with a throwaway content store (`E:\tmp\waysvg\d8b-content.json`, env `WAYFINDING_CONTENT_STORE`) that gives G-05, G-29 and G-36 a real-looking description and a non-placeholder sign-language entry, so the sign tile and the More toggle show. The real data has no sign video outside placeholders (placeholders are hidden by design) and only placeholder descriptions. Both servers are stopped.

## What changed
- `room-popup/RoomPopupCard.tsx` (new): card markup. Hero 196 px (photo slot `content.image`, else the source-drawing crop via `SourceThumbnail hero`), name 22 px, "code · floor" 13 px, 36 px white close circle, description clamped to 3 lines with a More/Less toggle (shown only when the text is really cut off, `aria-expanded`), 96 px navy sign tile (opens the existing dialog, same `data-testid`, accessible name still "Sign language description"), Start here / Go here row 1 : 1.35.
- `room-popup/RoomPopup.tsx`: plate now wraps the card; label is the brand pill with the floor letter; `bridge.unit` (card zoom) measured on resize.
- `room-popup/room-popup.css`: rewritten. `room-popup/popupModel.ts`: mockup constants (minScale .36, label swell 1.35, 6 px rise, phases), `unit` option in `placeCard`, `floorBadge`, growth window 340 to 90 plan units.
- `map-render/RoomPopupDriver.tsx`: label scale, content rise, `data-pop` for the normal-view open; still transform and opacity only, written from the loop.
- `DestinationDetails.tsx`: `SourceThumbnail` got an optional `hero` aspect (crop widened and sliced to the slot, no caption). The CMS preview is untouched.
- `app/globals.css`: brand tokens. `a11y-modes.css`: high-contrast rules for the new elements (old `.room-popup-plate` border rule replaced by tokens). `packages/i18n`: `signLanguageShort`, `showMore`, `showLess` (en, ar).
- Tests: `room-popup-model.test.ts` (unit option, label swell, rise, floorBadge, new look), `room-popup.test.tsx` (hero, actions order, photo slot, ar, More toggle), `a11y-css-tokens.test.ts` (room-popup.css has no loose hex, font stack or px font size; brand tokens present), `app-state.qa.test.tsx` (sign tile text is now the short caption, the full phrase is its aria-label).

## Tokens
- Brand (`globals.css :root`): `--brand #1A4D9C`, `--brand-light #6F8FCB`, `--brand-navy #0F2E63`, `--brand-soft #E7EDF7`. Used by the pop-up only.
- Pop-up (`room-popup.css :root`): sizes `--rp-w 320`, `--rp-hero-h 196`, `--rp-r-card 24`, `--rp-r-tile 16`, `--rp-r-btn 14`, `--rp-r-tail 3`, `--rp-btn-h 52`, `--rp-tile 96`, `--rp-close 36`, `--rp-play 34`, `--rp-badge 26`, `--rp-audio-h 40`, spacing `--rp-pad 16`, `--rp-gap 12`, `--rp-gap-s 10`, `--rp-gap-m 14`, tail `--rp-tail 18`, `--rp-tail-lift 12`, `--rp-pill-lift 8`, `--rp-pill-tail 12`; font sizes `--rp-fs-title 22`, `-meta 13`, `-body 14`, `-btn 16`, `-cap 10`, `-pill 14`, `-code 12`; colours `--rp-ink #1c2541`, `--rp-muted #5d6785` (the mockup's own pair; the app's `--muted` is 4.1:1 on white), `--rp-scrim`, `--rp-shadow 0 4px 12px`, `--rp-pill-shadow`, `--rp-open 160ms`.
- Zoom: `--rp-zoom = --qa-scale (1.75 from 2560 px) x --a11y-text`. Card width and tail follow it.

## Evidence (this folder)
- `shots/normal-*.png`: small (G-36), large (G-05), left edge, top edge, ar small/large/left/right, high contrast, text size 2, dark. `shots/compare-*.png`: each next to the mockup tap scene. `shots/real-content/`: the same on the real content (no sign tile, placeholder descriptions).
- `shots/follow-{en,ar}-{far,mid,near}.png` and `shots/compare-follow-*.png` against the mockup follow scene at 10%, 43% and 70% of its cycle. G-29 Lounge. far = label (scale .36), mid = scale .84 with the body at 30%, near = full card.
- `shots/follow-morph-contact-sheet.png`: 8 frames of the morph from the video. `shots/tap-open-contact-sheet.png`: tap-to-open.
- `video/follow-en-growth-clip.mp4` (4.35 s, label hold, morph, full card), `video/tap-en-clip.mp4` (3.2 s tap on the Lounge block). Raw 60 fps captures and timelines are beside them.
- Scripts: `scripts/` (shots-normal, shots-follow, mockup-shots, compare.py, record-follow, record-tap, analyze-clip.py, checks.mjs).

## Numbers
- Follow morph, page side (rAF log): label to full card = 817 ms (plate invisible to body at 99%), 50 rAF frames, 49 of them changed the style, median interval 17 ms, max 18 ms.
- Follow morph, video side (gdigrab 60 fps, capture ceiling about 50 fps here): 41 captured frames in the 0.817 s morph, 41 distinct (ffmpeg mpdecimate strict and default). Whole 4.3 s clip: 218 captured, 218 strict, 182 default distinct.
- Normal tap-to-open: CSS animation, 160 ms, opacity and `translateY(8px) scale(.97)` to rest. Video: 12 captured frames in the 0.30 s window around the open, 12 distinct. The page's rAF was sparse during the open (frames at 74, 85, 116, 222 ms after the click: React and map work on the main thread); the animation runs on the compositor and the video shows no stall.
- Behaviour check on the build (`scripts/checks.mjs`): focus lands on the card on open, Escape closes it, focus returns to the directory item; reduced motion: `data-reduced` set and the open animation is `rp-fade` (opacity only), normal is `rp-open`; console errors: only `/favicon.ico` 404, as before (D8 also filtered it).
- Tests: typecheck exit 0; room-popup integration 8, room-popup-model 19, destination-details 7, a11y-keyboard-nav 9, a11y-quick-actions 18, app-state.qa 8, a11y-css-tokens 6, i18n 21, all passed, each file run on its own.

## Differences from the mockup (and why)
1. Extra rows the mockup does not show: the audio controls (Listen / Stop), a notes block (partial-route notes, and a status line when the outline is not source-confirmed). They are existing actions and hard-gate disclosures (AGENTS.md), so they stay; they add about 100 px of height. Say if you want the audio row folded into the sign tile area or moved.
2. Hero is the source-drawing crop on a light background with the navy scrim, not the mockup's blue gradient (no photos yet). It reads lighter at the top of the scrim than the mockup.
3. The sign tile appears only when the room has a real sign-language recording; the real data has none yet, so the real-content shots have a full-width description.
4. The tail is white, as in the mockup; on the white map background it is hard to see (it shows against blocks).
5. The card sits beside the block more often than above it: with the hero the card is 435 to 470 px tall, so "above" rarely fits at 1080p. Same placement rules as D8.
6. Dark and yellow colour modes run the plate (hero photo included) through the existing `a11y-dom` colour filter; the hero image is re-coloured there.

## Not verified
- 4K / 2560 px zoom (`--qa-scale` 1.75): the CSS and the `bridge.unit` placement are covered by a unit test and the text-size screenshot (zoom 1.3), but no 4K screenshot was taken.
- Playwright e2e specs (`tests/e2e`) were not run.
- Real photographs: none exist, so the photo path (`img.rp-photo`) is covered by the integration test only.
- High-contrast and text-size shots were taken in en only; ar was checked in normal contrast.

## v2 (user follow-up)
Screenshots: `shots/v2/` (normal en small, large, ar small, G-06 with a route note, follow en near, plus `report.json` with side and height per case). Script: `scripts/v2-shots.mjs`. Same production build, headed Chrome, 1920x1080, throwaway content store as above.

- Audio row removed from the card (Listen/Stop, the "audio unavailable" line). Voice is the header/bottom-strip and accessibility-panel control plus the new toggle below.
- Mute toggle: 36 px round icon button (lucide `Volume2`/`VolumeX` SVG) on the hero, inline-start (top-left in en, top-right in ar), same `.rp-round` style as the close button. It reads and writes `a11yStore.voiceMuted`, the one state the header mute button and the accessibility panel use; `WayfindingApp` mutes the speech service from it, so nothing is duplicated. Names "Mute voice" / "Unmute voice" ("كتم الصوت" / "إلغاء كتم الصوت"), `aria-pressed`. Hidden when `settings.voiceEnabled` is false (CMS), disabled when speech is unsupported.
- Notes: partial-route notes, navigation note and the outline-status line moved under the More disclosure. Collapsed: one muted line "Route note available" (ar: "تتوفر ملاحظة عن المسار") only when the room has a partial-route or navigation note. The outline-status line has no collapsed hint; every GF room is `candidate` or `unknown` (none `confirmed`), so More appears on every card and the status line is inside it.
- Tail and edge: 1 px `--brand-light` border on the card (`--popup-bw 1px`, `--popup-line var(--brand-light)`) and on the two outer tail edges; high contrast still goes to 2 px black.
- Heights (card, border box, 320 wide, 1080p): 391 px for G-36 (no route note, collapsed, More shown); 413 px for G-06 (route note hint line, collapsed). With text size 2 (zoom 1.3) 508 px. Was 470 px in v1.
- Placement, same cases as the v1 shots (11 normal-view shots): v1 above 0, beside 11 (right 8, left 3). v2 above 8, below 1, beside 2 (G-05 large, text size 2); counting G-06 and follow near: above 8 of 13.
- Tests (each run alone): typecheck exit 0; room-popup 11 (adds: no hint without notes, hint then notes after More in ar, mute updates the shared store both ways and follows outside changes, hidden when voice is off in the CMS); room-popup-model 19; a11y-keyboard-nav 9; app-state.qa 8 (the old replay/stop assertions now check the card toggle and the header button stay in sync and both call `setMuted`); a11y-css-tokens 6.
- Not re-run: e2e specs, 4K, destination-details and quick-actions tests (the card change does not touch them).
