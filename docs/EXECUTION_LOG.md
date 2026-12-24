# Execution DAG and acceptance log

## Phase 0 — requirements and audit
User-requested agents A–G run in isolated contexts with explicit ownership. Root owns contract approval and acceptance. Three specialist slots run alongside the orchestrator; agents are staggered as dependencies resolve.

Source files are two one-page CAD vector PDFs. Initial audit found display rotation 270 degrees and overlapping source labels. Source schedule lists G-01 through G-54; conflicting plan labels must remain flagged.

Contract v1 approved before service implementation. A publishes source vectors and alignment; B consumes these for semantic geometry. E implements bilingual/search/audio against Room contract. C implements graph algorithms against NavigationGraph contract using isolated synthetic fixtures. D consumes semantic contract and E/C APIs. F integrates modules without redesign. G independently validates source, geometry and user journeys.

## DAG
```
request -> contracts + source audit
                    |-> A: vector ingestion -> B: semantic inventory/geometry -> D: UI
                    |-> E: i18n/search/audio -------------------------------> D
                    |-> C: routing/instructions --------------------------> F
                                                      D + data + services -> F
                                                                          -> G
                                                                          -> production build/docs
```

## Evidence gates
No uncalibrated metres, invented kiosk nodes, fabricated room photos, silently guessed room polygons, or unverified accessible routes. Conflicting schedule/plan tags persist in provenance and review inventory. Candidate geometry can be displayed with a review marker; it cannot certify a physical route.

## Current accepted milestones
- Empty repository inspected; skeleton and typed data contracts created.
- Original PDFs visually inspected.
- Six alignment anchors agree within 0.00011 drawing units.
- Both source vector/text JSON files and merged SVG published for semantic processing.
- Routing and bilingual services delegated against frozen contracts.
- A deterministic extraction and overlap validation accepted; originals unchanged.
- E service implementation accepted: 36 search, language and audio unit checks passed.
- B published 54 semantic rooms, 39 candidate contours, 15 marker-only records; partial candidate graph retained with source evidence.
- G initial review: source and service checks passed; three router safety regressions reported to C.
- C corrected those defects; 64 targeted routing/geometry tests passed.
- D delivered kiosk interface and passed initial production build/typecheck; F integrating reproducibility/validation and G running final browser/visual/accessibility review.

## Resumed user revision

The previous agents stopped on rate limits after successful browser runs. Their saved final counts were 108 unit/integration, 18 data rejection, 370 source checks and 8 production browser tests, including a second unchanged visual run. QA_REPORT and some handoffs had not yet been updated, so their stage-1 prose is stale evidence of documentation interruption, not the latest test outcome.

| Phase | Saved outcome | Remaining work on resumption |
| --- | --- | --- |
| 0–1 Audit/contracts/ingestion | Implemented, original PDFs preserved, deterministic aligned vectors | Preserve outputs and update revised routing contract |
| 2 Semantic map | 54 rooms, 39 candidate contours, 15 source markers | Expand actual door/approach and circulation topology |
| 3 2.5D renderer | Functional but visually too flat | Noticeable low-rise volumes, shaded sides and walls |
| 4–5 Rooms/bilingual/audio | Implemented and browser tested | Regression testing with active route UX |
| 6–7 Graph/routing/directions | Algorithm tested, only three B03 edges; live graph unusable | Complete drawing-based graph and real journeys |
| 8 Kiosk origin | Null physical kiosk correctly retained but planning blocked | Explicit named main-entrance planning default; never fake kiosk position |
| 9 Independent QA | Previous limited behavior passed, report write interrupted | Positive real B03 journeys, topology and raised-map visual review |
| 10 Build/deployment | Optimized build and docs existed | Rebuild revised app, refresh actual QA/limitations |

All new delegated tasks use the user-selected Astra Medium. Current graph, scene and routing specialists own separate modules. Integration and independent QA follow their bounded handoffs.

## R2 integrated acceptance — 20 September 2026

- Phases 0–2: original source extraction/alignment retained; deterministic semantic regeneration passed. The completed drawing graph has 149 nodes, 148 edges and 745 navigable areas serving 54 mapped approach references.
- Phases 3–5: raised room volumes, shaded sides, retained source linework and selected-room elevation accepted; bilingual rooms, search, audio and RTL remain integrated. Route framing and partial-route screenshots were independently inspected.
- Phases 6–8: drawing-based routes and geometry-generated directions are active, without an administrative confirmation gate. Main Entrance is the named planning default; custom starts/reset work. All 2,916 ordered approach pairs pass the actual router. Physical kiosk coordinates and metric scale remain unknown.
- Phase 9: 1,296 independent source/geometry assertions pass; the final full Vitest invocation passes all 116 tests in eight files. TypeScript and all 21 malformed-data rejection checks pass. All nine production browser tests pass, including six unchanged visual baselines, real English/Arabic journeys, accessibility, speech and partial-route cases. See the final independent QA report.
- Phase 10: optimized Next.js production build passes, including data validation and canonical asset preparation. Production preview runs at http://localhost:3001; deployment and repeatable pipeline instructions are in README.md and DEPLOYMENT.md.

Source coverage exception: G-06, G-17 and G-23 have explicitly partial exterior approaches because the supplied sheets omit their final ground connections. G-21, G-28 and G-40 use qualified suite entrances. Connected approach coverage does not mean 54 exact physical door arrivals. No architectural gap, measured height, metre scale or accessible route was invented to satisfy coverage.

## Floor expansion preparation - 10 October 2026

- Added `memory.md` as the compact repository map and `docs/FLOOR_ONBOARDING.md` as the repeatable source-to-route runbook for future B03 floors.
- Kept the local `AGENTS.md` focused on conditional document pointers and hard route/evidence gates so routine turns do not load the full project history.
- Recorded the current seams that still require implementation before F1/F2 can be registered: GF-specific source/semantic generators, the GF-only server import and single-floor UI, and floor-scoped obstacle evidence for constrained cross-floor routing.
- Added verified source-evidence packs for First Floor (`B03_First_Floor`, floor `01`, 59 scheduled rooms across two aligned sheets) and Second Floor (`B03_Second_Floor`, floor `02`, 27 scheduled rooms from the supplied Part 02 sheet only). Their PDFs remain unchanged and their deterministic rebuild/validation metadata is retained.
- Added `docs/handoffs/B03_FLOOR_01_02_SPEC_PLANS_HANDOFF.md`, which gives a parallel-worktree planning agent two single-file Floor 01/02 plans with goals, acceptance criteria, source mappings, broad phases/tasks, routing guardrails, and e2e/Playwright/Chrome DevTools AXI screenshot evidence requirements.
- F1/F2 runtime semantic bundles, registry imports, multi-floor UI, and floor-scoped cross-floor constraints remain implementation work; no placeholder route data or unverified floor connection was added.

## Room card speech controls, highlight and 80/20 actions - 21 December 2026

Branch `opt/optimisation01-tts-reach` (user prompt: Rewind/Stop buttons, 80/20 Go here / Start here, text highlight synced with speech and tap-to-seek, speech covering the text under More). Applies to both the floating `RoomPopup` and the low reach `DockedRoomCard`, which share `RoomPopupCard`.

- F5: the spoken text is built in one place (`apps/web/components/room-popup/cardSpeech.ts`, `buildCardSpeech`): name, code, the full description and the notes that appear under More (outline status, partial-route title, the room's own route note, the partial-route explanation), in the card language and in the same order as on screen. `WayfindingApp` speaks that text and the card renders its highlighted words from the same parts, so spans and speech share the same strings and offsets.
- F2: Rewind and Stop/Play buttons sit in the card hero next to the mute toggle (hidden when voice is off in the CMS, disabled without audio support or while muted). Rewind jumps to the start of the previous sentence (first sentence or a stopped card: the beginning); Stop cancels speech and clears the highlight, then becomes Play. Card speech still never runs while a route is playing or after the journey started.
- F4: `TTSService.speak` gained optional `startAt`, `onStart`, `onBoundary`, `onEnd` (contract in DATA_CONTRACTS.md). The browser adapter reports `boundary` word events and falls back to a time estimate (marked `estimated`) when none arrive. Words are `data-testid="tts-word"` spans with `data-spoken`/`data-current`; the card carries `data-tts-state="playing|stopped"`. Tapping a word restarts speech from it; More opens by itself when speech reaches a clamped word or a note. Reduced motion removes the fade transition.
- F3: `.rp-actions` is `1fr : 4fr` (Start here 20%, Go here 80%) in both modes; the Start here label wraps and uses a smaller font.
- Tests: `tests/unit/audio-boundary.test.ts`, `tests/unit/card-speech.test.ts`, `tests/integration/room-popup-tts.test.tsx`; `room-popup.test.tsx` and `app-state.qa.test.tsx` were adjusted for word spans and the extra `speak` options argument.
- Known limit: highlight accuracy depends on browser boundary support (see KNOWN_ISSUES.md).

## Go here again no longer hides the route - 21 December 2026

Branch `opt/optimisation01-tts-reach`. Bug: after Low reach (or normal) Go here on a room, Go here on the same room again left `playbackPhase` at `idle` with the line hidden until Play was pressed, because the route start effect in `WayfindingApp.tsx` depends on `routeKey` and the key is unchanged. `goToRoom` now increments `routeRequest` (an effect dependency), so a repeated request restarts or completes the route like the first Go here; no extra work in the tap beyond one state set (D038/D048 unaffected). Floor-change and idle-reset clearing are unchanged. Regression: `tests/integration/route-rerequest.test.tsx` (normal, reduced motion, Low reach). Details in KNOWN_ISSUES.md.

## CMS media compression in the browser - 21 December 2026

Branch `opt/optimisation01-cms-media` (user request: compress CMS uploads in the browser with maximum optimisation, decide on caching). Decision record: D059.

- New `apps/web/lib/media-compress/` (constants, pure plan/search logic, AVIF Web Worker + client, image and video pipelines, lazy entry `index.ts`); `CmsEditor.upload()` and `UploadField` show per-field progress and the "Uploaded: 3.4 MB -> 96 KB (AVIF, 1600x900)" line.
- Dependencies: `@jsquash/avif` 2.1.1 (encoder, same settings as the Compression app and `map-raster.mjs`), `mediabunny` 1.66.8 (WebCodecs video).
- Server: `image/avif` allowed with an ISO BMFF `avif`/`avis` brand check; media route regex updated.
- Kiosk markup: `decoding="async"` on card/detail images, lazy under-description image, `preload="none"` with a poster for the in-page video.
- Verified in Chromium against `next build` + `next start` and `next dev`: see D059 and the task report for the measured sizes.


## CMS reorganised into the Content studio (sticky bar + tabs) - 21 December 2026

Branch `opt/optimisation01-cms-media` (user request: make the CMS page order easy to use). Decision record: D060.

- New `CmsFields.tsx` (`Bi`, `BiNote`, `LocalizedFields`, `UploadField`), `CmsTabs.tsx` + `cms-tab-ids.ts` (ARIA tabs, tab ids usable from the server page), `cms-studio.css`; `CmsEditor.tsx` now renders the sticky bar, the three tab panels (all mounted, inactive ones `hidden`) and takes the kiosk settings as a prop; `app/cms/page.tsx` reads `?tab=`.
- `KioskSettingsPanel.tsx`: scope note, relabelled buttons, unsaved marker, `onUnsavedChange`; `LowReachRoomsEditor.tsx`: "Stepping categories", Arabic on the floor buttons and room state.
- Tests: `tests/integration/cms-tabs.test.tsx` added; `cms-editor.test.tsx` and `tests/e2e/low-reach.spec.ts` (`/cms?tab=kiosk`) adapted.
- Rooms tab height at 1440x900: 5919 px before, 3143 px after. Evidence in the session scratchpad (`evidence/cms-after`, `evidence/cms-before`).

- 2026-12-21: CMS image compression v2 (D059 amendment). Ported NexTapCodex's SSIM-gated AVIF search into `apps/web/lib/media-compress/` (new `ssim.ts`, `quality-search.ts`; rewritten `avif-worker.ts`, `avif-client.ts`, `avif-protocol.ts`, `image.ts`, `constants.ts`; `plan.ts` gets `fitSlot` and `selectRendition`). Slot sizes measured from the kiosk CSS (floating hero, low-reach dock hero, sign-language player). Mean stored image on NexTap's 14 samples 102.8 KB -> 30.1 KB at SSIM >= 0.96. `compressForUpload` signature and `CompressionOutcome` shape are unchanged (optional `quality`, `ssim`, `speed`, `stage`, `degraded`, `encodes` added). Checked in Chromium through `next dev --webpack`: lazy worker chunk and wasm asset only on upload, AVIF 1.6 MB -> 33 KB, poster 960x540, WebP fallback (wasm blocked) 33 KB, no console errors.

## Floor selector in one place, hidden non-destination rooms, one name format - 21 December 2026

Branch `opt/optimisation01-search-labels`. Decision record: D061.

- New `components/BrowseFloors.tsx` (side panel Browse floor buttons), `lib/listing-visibility.ts` (hide rules), `lib/display-name.ts` (name formatter). Low reach floor buttons moved from `MapPane` to `RoomsPane`. Lists show GF 31, 01 31, 02 14 rooms (were 54, 54, 25; amended below to GF 30, 01 31, 02 13); the map still draws every block and a tap opens its card.
- Amendment (same day, user request): Kitchen (G-20) and KITCHENETTE (S-25) hidden through a new `kitchen` rule in `lib/listing-visibility.ts`. Lists now GF 30, 01 31, 02 13; Navigate selects 75 options (was 77). Map, data, routing untouched. Unit/integration tests and the two e2e count specs updated (e2e not run); the low-reach include-override test now uses G-19 Service.
- Tests added: `listing-visibility`, `display-name`, `listing-and-floors`; existing unit/integration/e2e assertions that encoded the old lists and upper-case names updated, e2e helper `tap-room.ts`.
- Checked in Chromium against `next build` + `next start` (1920x1080, throwaway stores): counts, panel and map switch in sync, Low reach floor buttons in Rooms, Stairs 3 block tap then Start here shows in the select, a cross-floor route still opens the transition dialog, no console errors.

## Real room photographs for 25 rooms - 21 December 2026
- User supplied the academy photo set (Google Drive folder "NaidData", one Arabic-named subfolder per room) and approved one picture for each of 25 rooms (GF 9, 01 15, 02 1). Skipped on purpose: the facade/exterior folder (no room), the IT-room door, and three door-only pictures (G-50, G-46, G-45).
- Each original JPEG (4464x2976 or 6240x4160, 2.2-6.6 MB, EXIF orientation upper-left) was run through the real `compressForUpload(file, 'image')` pipeline (`apps/web/lib/media-compress`, D059 amendment) in headless Chromium: 25 of 25 AVIF at the primary stage, none degraded, 1152x768, SSIM 0.9602-0.9629 (floor 0.96), 4.2-25.5 KB (total 278.5 KB, mean 11.1 KB, median 10.5 KB) from 116.2 MB of originals.
- Files: `apps/web/public/media/rooms/<code>.<sha256 prefix 10>.avif` (content-hashed), `content/B03/{GF,01,02}.json` (`image` and `imageAlt` of the 25 rooms only), provenance `content/B03/photo-sources.json` (room id, Drive folder name and id, original file name and id, original SHA-256, output file, bytes, dimensions, quality, SSIM, stage, date), `apps/web/next.config.mjs` (Cache-Control for `/media/rooms/:path*`), `tests/unit/room-photos.test.ts` (30 tests).
- Verified: `npm run validate:data`, `npm run test:data`, `npm run typecheck`, room-photos / content-store / map-content-presentation / kiosk-catalogue / destination-details / room-popup tests; dev server: the cards of G-05, G-07, G-18 and F-55 show the photo and its alt text, `/media/rooms/*` is served `Cache-Control: public, max-age=31536000, immutable`.

## Wrong card after a floor change on a cross-floor route - 21 December 2026
- Report: GF start, destination Bionics and Rehabilitation Lab (F-11, First Floor), Go here, escalator; on arrival the Library (F-31) card opened. Reproduced in Chromium with touch (dev build, 1080x1920): the tap that dismisses "Going to First Floor" selected the block under the finger (Library), while the destination select, route and playback stayed on F-11. Same result at 7fe3031 (card "LIBRARY"), so it is not from today's list/label commits.
- Cause and fix: D063 (`FloorChangeNotice` stays the target of the tap that ends it; `.floor-notice.is-closing.is-held` in kiosk.css).
- Test: `tests/integration/transition-keeps-destination.test.tsx` (6 of 7 failed before the fix, all pass after); `floor-change-notice.test.tsx` unchanged and passing.

## Logos under 5 KB, round logo on the card, circular rewind, a real pause - 22 December 2026
- Branch `claude/wonderful-cerf-crhvdn` from `feat/mall-kiosk-features` 6eff7c3 (after `feat/map-ground` and `feat/map-roof-logos`). Decisions D150 to D152; open points in `KNOWN_ISSUES.md`.
- New `lib/media-compress/clean-edges.ts`; the AVIF worker can encode other pixels than it measures against (logos only). `cardSpeech.ts` has a `paused` state and `pause()`.
- The plate behind logos is gone on the map and in lists; the card of a shop with a logo has a social media style header (`place-logo.css`, `logoTone.ts`, `RoomPopupCard.tsx`).
- Muting a paused card keeps its place; switching the language of a paused card no longer starts the voice.
- Older faults fixed on the way: the room drawing on the phone card was 24 px wide; More was indented on the phone and Low reach cards.
- Measured: a one-colour script mark of 187,684 bytes (PNG, 2000 x 1319) is stored as 3,670 bytes (AVIF, 192 x 192). The three invented logos of the browser test: 3,146, 4,078 and 4,993 bytes. A route paused at 52.2% stood still for 3 s and went on from there.
- Tests: `tests/e2e/logo-and-card-audio.qa.spec.ts` 3 of 3, `roof-logos.qa.spec.ts` 5 of 5 (on fresh demo data: it counts `.webp` files only). Type check, `validate:data`, `test:data` (31) and the production build pass. Full Vitest (1,632 tests): 29 fail, against 28 on 6eff7c3. The extra one, `content-store` "isolates GF and 01 drafts", took 5.06 s with a 5 s limit (4.27 s on 6eff7c3); with a 30 s limit the whole file passes on both, and its code is unchanged.
- Route bar button (D153), after that full run: `route-toggle.test.tsx` 6 of 6, the related suites, type check and production build pass. On the production build a route paused at 76% stood still for 2 s and went on from there. In `next dev` the bar stays at 0% during the first playback; the production build does not do this.
- Not checked: a real screen, a real phone, a real voice.

## Directions follow the walked line - 22 December 2026
- Branch `claude/wonderful-cerf-crhvdn`. Decisions D154 and D155; open points in `KNOWN_ISSUES.md` under Directions.
- Changed: `apps/web/lib/route-steps.ts` (turns from the line's shape, new timing, "Continue straight."), `RouteCaptions.tsx`, `WayfindingApp.tsx` (voice follows its own time, waiting arrival cue), the room card's pause (`RoomPopupDriver.tsx`, `popupModel.ts`, `popupBridge.ts`, `RoomPopup.tsx`, `FollowCamera.tsx`).
- Measured before and after on 2,326 routes (GF, 01, 02, GF to 01 by lift and escalator), about 10,600 turns before: wrong side 446 to 0; turn where the line runs on 451 to 0; long stretches in different directions with no step between them 230 to 0; another step on screen at the moment of the turn about 60% to 0%; the opposite side on screen about 28% to 0%; arrival about 0.5 s early to never early. English and Arabic alike.
- A turn already taken stayed on screen for up to 7.7 s; now 0.9 s at most (median 0.33 s).
- With voice on, the longest route playback grows from 17.1 s to 18.2 s; the median does not change. Priority cues spoken: 97.7%.
- `tests/unit/route-steps.test.ts`: four assertions that compared turns with the source instructions, or let a voice cue decide a late caption, were removed or narrowed, because the source instructions are what was wrong. `route-steps-geometry.test.ts` checks against the drawn line instead.
- Type check, production build, `validate:data` and `test:data` pass. Full Vitest: 1,661 tests, 29 fail, against 28 on 6eff7c3; the extra one is the known `content-store` time limit (20 of 20 with 30 s). Production build in a browser: a Ground Floor route and routes to the First Floor by lift and escalator, in both languages; a route paused while the card was opening shows the whole card.
- Not checked: a real screen, a real phone, a real voice. The browser specs in `tests/e2e` were not run for this change.

## The voice is not cut, and the floor change is spoken - 22 December 2026
- Branch `claude/wonderful-cerf-crhvdn`. Decision D156; open points in `KNOWN_ISSUES.md`.
- Before, production build, stand-in voice at 2 words per second: the lift cue was cut the moment the floor notice opened, and two later cues were cut by the next one. After: no cue cut on a lift route in English and an escalator route in Arabic (1.7 words per second); the floor sentence follows the cue, and the notice closes about 0.1 to 0.2 s after it ends.
- With only an English voice installed, the Arabic card's voice buttons are off and the Accessibility panel gives the reason.
- Type check and production build pass. Full Vitest: 1,687 tests, 33 fail, against 28 on 6eff7c3. The five extra ones ran into the 5 s limit while browsers ran beside the suite; with a 30 s limit those files pass 59 of 59, at about the same speed as on a69470e.
- Not checked: a real voice, a real kiosk, a real phone. The browser specs in `tests/e2e` were not run for this change.

## Room card, gallery, videos and CMS safeguards - 22 December 2026
- Branch `claude/wonderful-cerf-crhvdn`. Decisions D157 to D161; open points in `KNOWN_ISSUES.md`.
- Type check, production build, `validate:data` and `test:data` pass. Full Vitest: 1,807 tests, 21 fail, against 28 of 1,598 on 6eff7c3; none is new (the 2 `navigation-authoring` cases are an old failure that did not load in that run).
- Production build in a browser, English and Arabic, no page errors: card at 1920x1080 and 3840x2160, arrival sentence, reset, ads, phone at 390 and 340 px, Low reach in both orientations, bulk edit and the leave question in the CMS.
- Videos through the CMS, all 5 browser tests pass. Quality measured again with ffmpeg on all 120 frames of each file (SSIM of luma against the source, 1 = identical):

  | 5 s clip, 1080p | Source | H.264 | AV1 | Mean, H.264 / AV1 | Worst 5%, H.264 / AV1 | Upload time |
  | --- | --- | --- | --- | --- | --- | --- |
  | calm | 7.0 MB | 1.4 MB | 0.7 MB | 0.990 / 0.991 | 0.985 / 0.985 | 47 s |
  | busy | 13.4 MB | 8.5 MB | 3.6 MB | 0.990 / 0.991 | 0.988 / 0.989 | 67 s |

  Times are on a small cloud machine with other work running.
- Not checked: a real voice, a real kiosk or phone, Safari, a card with a sign-language video in the browser.

## Main screen - 23 December 2026
- Branch `claude/wonderful-cerf-crhvdn`. Decision D162; open points in `KNOWN_ISSUES.md`.
- Type check, production build, `validate:data` and `test:data` pass. Full Vitest: 1,843 tests, 21 fail, against 28 of 1,598 on 6eff7c3; none is new.
- Production build in a browser, English and Arabic, no page errors: 1920x1080, 3840x2160, 1366x768, 1080x1920, 820x1180, phone 390 and 320. Search, categories, floor filter, closing, keyboard, Low reach, Accessibility and reduced motion pass.
- Found there and fixed: the card of a room past the screen's edge stood off screen (`placeCard` checked one bound per side, older than this work), and the zoomed map stopped at a line under the search bar (it is now drawn behind the bars, D162).
- Not checked: a real kiosk or phone, Safari, a real voice.

## Categories edited by staff - 23 December 2026
- Branch `claude/wonderful-cerf-crhvdn`. Decision D163; open points in `KNOWN_ISSUES.md`.
- Type check, `validate:data` and `test:data` pass. Full Vitest: 1,871 tests, 21 fail, against 28 of 1,598 on 6eff7c3; none is new.
- Browser, development server: rename, add with two groups, one place in two categories, order by mouse, touch events and keyboard, publish, the visitor's panel, search in both languages, Low reach choices, delete, leaving with unsaved text. CMS at 1920, 1366 and 820 px wide in both languages.

## Low reach redesign and fixes from the kiosk test - 23 December 2026
- Branch `claude/wonderful-cerf-crhvdn`. Decisions D167 and D168; open points in `KNOWN_ISSUES.md`.
- Type check, `validate:data`, `test:data` and the production build pass. Full Vitest: 1,931 tests, 23 failed; one was a test that read the old pressed state of Whole map (updated, passes), the other 22 are the known map-data failures. After the last edits (question layout, waiting quick press) the related files were run again, not the full suite.
- Browser, production build, English 1920x1080 and Arabic 1080x1920: Low reach on, floor question with a floor that loads 2.5 s late, lift or escalator on the card, the way, Whole map, End, Low reach off.

## CMS pages finished - 23 December 2026
- Branch `claude/wonderful-cerf-crhvdn`. Decision D166; open points in `KNOWN_ISSUES.md`. Home, Categories, Points, Offers, Ads, Closures, Map colours, Kiosk, Settings and Reports join Shops and Rooms in the same frame. Only the map paths editor keeps its old look.
- Type check, `validate:data`, `test:data` and the production build pass. Full Vitest: 1,954 tests, 22 fail, all known map-data failures. After it only unused styles and one unused context were removed; the CMS tests were run again.
- Browser, production build with throwaway data: all 12 pages opened in English at 1366 px and Arabic at 820 px with no page error, failed request or sideways scroll.
- Not checked: a real video upload, a visitor's screen after an ad or a closure, the browser specs in `tests/e2e`.

## Map paths editor and visitor preview - 23 December 2026
- Branch `claude/wonderful-cerf-crhvdn`. Decisions D169 and D170; open points in `KNOWN_ISSUES.md`.
- Type check, `validate:data`, `test:data` and the production build pass. Full Vitest: 1,967 tests, 22 fail, all known map-data failures. `admin_editor_test.py`: 11 of 11, against 4 errors before.
- Browser, production build with throwaway data, English 1366x768 and Arabic 820x1180: a point moved, a floor change asks first, the preview takes a route on the unpublished paths, the public paths change only after Publish.
- Not checked: a real kiosk, drawing an area and placing a lift in a browser, high contrast in the editor.

## Phone search with categories - 23 December 2026
- Decision D171; the phone place card fix is in `KNOWN_ISSUES.md`. Browser, production build: 390x844 English and Arabic, 320x640 English and 150% text: category, place, card, lift, route.
- Not checked: a real phone, a screen reader, forced colours.

## Lab groups and turning the map - 23 December 2026
- Decisions D172 (lab groups) and D173 (turning). Checked in a production build: 1366x768 English, 1080x1920 Arabic, phone 390x844; floor and language change while turned, reset, reduced motion, after a route.
- The "Going to ... Floor" message is one group above the route card: the same gaps between title, hint, arrow and card on every screen (the hint ran into the title on sideways screens).
- Not checked: real touch hardware.

## Narrow screen buttons - 24 December 2026
- D174. Production build at 390x844 and 360x640, English and Arabic; 1366x768 and 1080x1920 home identical to the previous commit. Rows of 6 and 8 were checked by adding buttons in the page, not from data. Not checked: a real phone, touch pinch and twist, a screen reader, forced colours.
- D175: the phone's wheelchair button and the end of the wheelchair card with Low reach. In a browser: button on = no lift or escalator question, off = the question; on a kiosk, card on, then "Full screen" = card off and the question back. `closures-visitor.test.tsx` set up "lift rule without Low reach" by closing Low reach, which D175 ends; it now sets it as a phone does, with the same checks.

## Place sheet on narrow screens - 24 December 2026
- D176. Production build at 390x844 and 360x640, English and Arabic, largest text, forced colours, no WebGL; 768x1024 and 1366x768 keep the floating card. Not checked: a real phone, a screen reader.
- With the largest text the sheet scrolls inside; on 360x640 the small actions (and in the lift question the two choices) need that scroll.
- D176 follow-up: at 360 px the name pill stays inside the screen when its font arrives late, and the header fits (the brand name gives way to "start over" at 375 px or less).

## A phone on its side - 24 December 2026
- D177. Production build at 844x390, 667x375 and 932x430, English and Arabic: home, two choices, list, search, card, More, lift question, route, steps, Whole map, floor-change message, after End; no page scroll, no overlaps. Text at 175% at 844x390. `/r` at 844x390 unchanged by eye. Not checked: a real phone, a screen reader, forced colours, dark and yellow themes at this size.
- With the largest text the panels scroll inside: "Go there" and the lift question's choices need that scroll, and the route step does when it is long.


## Older browser specs brought up to date - 24 December 2026
- `low-reach`, `admin-editor`, `floor-01-admin-editor` and `floor-02` follow the screens of D061, D164, D167 and D170; only tests and their helpers changed (`helpers/paths-editor.ts` is new). Stepped-room counts come from the floor data.
- Changed in meaning: a mouse-free Enter chooses a line handle on First; approaches on upper floors can be moved (commit 6d4af54), with GF still checked unchanged; "Publish" shows only for a change (D170); the second lift car replaces the lobby's map label (D021); the First Floor journey ends at a listed room (D061).
- Production build for the editor and `floor-02`, development server for `low-reach`; software rendering, no real GPU or kiosk.
- After the phone work (D174 to D177) the kiosk page at 2160x3840, home and place card, is pixel for pixel the same as before D174.
