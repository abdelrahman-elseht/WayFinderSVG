# D9 Low reach mode, evidence (2026-12-14)

Dev server (`next dev`, distDir `.next-d9`, throwaway stores under `E:\tmp\waysvg\stores`), headed Chrome on the real GPU. No performance measurement was run.
Spec: `tests/e2e/low-reach.spec.ts`, config `tests/e2e/low-reach.playwright.config.ts` (7 tests, all pass, about 100 s).

## Done lines
- Reach check (`reach-check.json`, `reach-check-summary.txt`): 282 of 282 visible, enabled, focusable elements sit entirely in the strip (0 exceptions). States: idle, room selected, route playing, route section, a11y panel open at 1920x1080 en, 1920x1080 ar and 1080x1920 en, plus the route-choice dialog open (1920x1080 en). Visible part measured with a 9x9 hit-test grid per element.
- Stepping (`stepping-report.json`): GF 54 of 54, 01 54 of 54, 02 25 of 25 (expected = public rooms in data, reached = distinct positions announced; wrap back to 1 verified).
- Pointer-only flow (`flow-pointer/`, `flow-pointer-taps.json`): toggle on, step, select, Go here, stop, floor 01, step, select, Go here, route-choice dialog (docked in the strip), scrub drag to 60 percent, toggle off. Every tap target was checked to lie inside the strip, except the first toggle tap and the toggle-off tap which are on the toggle (bottom start corner).
- Keyboard-only flow (`flow-keyboard/`, `flow-keyboard-focus.json`): same journey with Tab, Enter, Space and arrow keys; each target showed a focus ring (the search field shows it on its wrapper).
- CMS (`cms/`, `cms-strip-height.json`): 72 rejected (Save and Publish disabled); 36 saved as draft, kiosk still 45 percent; after Publish the kiosk strip is 36 percent of 1080.
- Screenshots (`screenshots/en`, `screenshots/ar`): mode off, on idle, room stepped, card docked, route playing, a11y panel open, high contrast, text size up; `screenshots/portrait-1080x1920-card-docked.png`.
- Video `pad-and-stepping.mp4`: pad zoom, pan (tap and hold), rotate, back to start, then 7 room steps, one back, select.
- Console: 0 errors in the flows. The only error on any load, with or without Low reach, is `GET /favicon.ico` 404 (existing, filtered in the spec).

## Tests (each file run on its own)
low-reach-stepping 8, low-reach-pad-model 7, low-reach (integration) 12, low-reach-pad 6, room-popup 11, a11y-keyboard-nav 9, a11y-quick-actions 18, app-state.qa 8, a11y-css-tokens 8, kiosk-settings-store 8, multifloor-wayfinding 5, a11y-settings-model 12, a11y-store 6. `tsc --noEmit` exit 0. `validate:data` and `test:data` pass.

## Notes and limits
- The strip, rail and sections are CSS-docked; nothing is fixed outside the strip except the toggle (bottom start corner, over the rail).
- At the 30 percent minimum on a 1080 px screen the rail scrolls.
- The Follow-view floating label is not shown in Low reach; the card buttons are in the strip.
- Pad rotation is limited to 60 degrees either side. Selecting a room recentres the camera, as before. During playback the auto-follow resumes 1.5 s after the last pad use.
- Highlight of corridor/circulation rooms is not visible on the map (those blocks are not drawn); stepping still announces them.
- Accessible only changes routing, not the list, so stepping equals the directory result.
- Fix found on the way: the CMS panel imported limits from the server-only settings store, which made Turbopack fail the /cms bundle; limits now live in `apps/web/lib/kiosk-settings-limits.ts`.
- Not run: NVDA with the Orbit Reader (no hardware here), the full vitest suite, `npm run build`, 4K viewport screenshots.

## Follow-up: CMS curation of the stepper (D037), evidence in `curation/`
- Defaults (`curation/default-stepping-report.json`): GF 15, 01 23, 02 4 rooms stepped (laboratory + restroom + office), 0 circulation rooms on every floor. The Rooms list still shows 54 / 54 / 25.
- Publish path (`curation/publish-path.json`, screenshots `cms-section-en-*.png`, `kiosk-stepper-*.png`, `kiosk-excluded-room-found-by-search.png`): excluded G-15 Translation Room (office), included G-06 Storage (service). Draft saved: the kiosk walk was unchanged. After Publish: the 15-room lap skips G-15 and reaches G-06; searching "Translation" still lists G-15 and opens its card. 0 console errors (favicon 404 filtered) on kiosk and CMS.
- Flows that stepped to "Lounge" now use "Av Studio" (Lounge is category other, so it is not in the default walk; it is still found by search).
- Tests: kiosk-settings-store 12, low-reach-stepping 9, low-reach-curation 7 (new), low-reach integration 15, low-reach-rooms-editor 3 (new), a11y-keyboard-nav 9, app-state.qa 8; tsc exit 0. E2E: 9 of 9 pass.
