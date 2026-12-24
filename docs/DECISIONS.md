# Decisions

## D058 - Smaller route data: walls at 0.1 units and brotli for /api/navigation (2026-12-16)

User choice 2026-12-16: shrink the route data the visitor page loads after the first map frame. Measured on the served payloads: 663 KB gzip for the three floors (GF 137, 01 331, 02 195), most of it wall segments written with float32 noise (633.09009).

- `publicNavigationBundle` sends wall points rounded to `PUBLIC_WALL_DECIMALS` = 1. Nodes, edges and navigable areas keep full precision: rounding navigable areas folds thin polygon edges, `validConstraints` then rejects floor 02 and every route there fails. The admin editor and stored data keep the source walls.
- Check: room-to-room routes on the merged three-floor graph (both the source and rounded walls) give the same status and edges, and same-floor smoothed lines match within 1e-6. `public-navigation-bundle.test.ts` samples every 199th door pair; `WALL_ROUNDING_STEP=1` runs every pair.
- `/api/navigation/<floor>` sends brotli (quality 11, text mode) when the request accepts it. Building it takes one to two seconds per floor, so it runs once per published bundle in the background and gzip is served until it is ready; `Vary: Accept-Encoding` stays.
- Result on the served payloads: 312 KB brotli (GF 95, 01 122, 02 96), 417 KB with gzip only. Nothing on screen changes.

## D057 - Block colours by room type from the NAID identity; changing rooms and public places get their own types (2026-12-16)

User choice 2026-12-16: the six-colour palette (option 1 of two mockups), built from the logo blue #1A4D9C, logo teal #19756F and logo gold.

- `Room.category` gains `changing` (F-12, F-13) and `public` (GF: Auditorium, Vip Salon, Cafeteria, Exhibition Room, Reception, Clinic, Lounge, Prayer Room; 01: Library, Prayer Room). Validator, i18n ("Changing room" / "غرفة تغيير الملابس", "Public space" / "مكان عام"), the directory filter and both generators (`generate.py`, `floor_01.py`) know them.
- `categoryColors`: laboratory #A9C1E8, office #E1E9F6, restroom #9FD2CB, changing #D3ECE8, public #EBCB7E, service #D9DCE0, circulation #F0F3F5, other #E6EAF0 (work spaces such as incubators and office areas, near the office colour), classroom #C9D7EF (no rooms yet). Navy roof text reaches at least 6.5:1 on each; directory swatches (`categorySwatchColors`, `kiosk.css`) reach 4.5:1. Blue against gold stays apart for every colour-vision type; the pale office, changing and service colours are close in lightness, and the roof names tell them apart.
- A CMS block colour (`presentation.blockColor` or a colour group) still wins over the type colour.
- Low reach stepping: stored settings keep exactly six category switches. `changing` follows `restroom` and `public` follows `other`, so stepping is unchanged from before the split.
- Loading: colours are constants in the bundle; nothing new is fetched.

## D056 - Lab names and descriptions from the academy content sheet; Chairman and Secretary swapped; changing rooms are not toilets (2026-12-16)

User request 2026-12-16: fill the CMS from the academy's lab sheet ("Website Content File", tab "Labs - Rawan /Hind"), swap Secretary and Chairman on the second floor, and show no toilet icon on changing rooms. Keep loading optimised.

- All 15 sheet rows matched a room by code (G-43, G-45, G-47, F-11, F-20, F-33, F-34, F-35, F-36, F-50, F-51, F-52, F-54, F-55, S-11). `Room.name` takes the sheet's English and Arabic names (trimmed, otherwise as written); the drawing names stay in `aliases`, so search by the old names still works. A `confirmed` provenance entry names the sheet. The sheet's Images column was empty.
- Descriptions go into `content/B03/{GF,01,02}.json` with `placeholder: false`. Carriage returns and trailing spaces are removed; line breaks inside a description (lists of similar labs) are kept and shown by the pop-up's `pre-wrap`.
- Lab rooms with no row in the sheet keep placeholder content: G-46, G-50, F-21, F-25, F-32.
- Second floor: S-18 is now Chairman and S-20 Secretary (name and the English alias). S-20's navigation note no longer says "chairman".
- F-12 and F-13 (changing rooms) are category `other`, so the toilet insignia (`landmarkInstances.ts`, category `restroom`) is not drawn on them; `floor_01.py` no longer maps "CHANGING ROOM" to restroom. Side effect: Low reach stepping skips them by default, like other `other` rooms.
- Published navigation snapshots carry their own copy of the floor data (the committed Floor 01 snapshot `.data/navigation/B03-GF.json.01` included). `navigation-store.ts` now takes `name`, `aliases`, `category` and `navigationNote` from the canonical floor data by room id, so a name or category correction shows without republishing; geometry and graph stay as published. Tested in `published-navigation-caching.test.ts`.
- Generator: `scripts/semantic-map/floors/*.json` translations still hold the drawing names. Re-running the generator would put them back, so carry these names over first.
- CMS store: `.data/content-overrides/B03-{GF,01}.json`, when present on a server, fully replaces the canonical content for that floor; a server that already saved CMS content shows its saved text until these descriptions are entered there. Floor 02 (S-11) has no CMS editor yet; its text lives in `content/B03/02.json`.
- Loading: names and descriptions arrive with the floor bundle the kiosk already loads; opening a room makes no new network request (the pop-up drawing crop is the floor raster the map already downloaded, served from the browser cache, checked with CDP).

## D055 - CMS switches hide Braille and sign language (2026-12-15)

User request 2026-12-15: hide Braille and sign language for now, through the CMS, until they are fixed.

- Two new kiosk settings, `brailleEnabled` and `signsEnabled` (DATA_CONTRACTS "Kiosk settings"), shown in the CMS "Kiosk directions" panel as "Braille option" and "Sign language option". Both default to off, so the options are hidden until someone turns them on and publishes.
- Off hides that switch in the visitor accessibility panel; with both off the "Braille and signs" section is hidden. QuickActions also turns the option off if the visit had it on, so the kiosk never shows Braille cells or sign pictures the CMS has disallowed.
- The code (braille.ts, sign-tokens.ts, AltText, the sign pictures) stays as it is. The per-room sign-language video button in the room card is a separate feature and is not affected.

## D054 - Sign language under every screen label (2026-12-15)

User request 2026-12-15: with Sign language on, titles, room names, modes and buttons stayed text only. The user chose signs on all the text.

- `SignLabel` (AltText.tsx) shows a label's fingerspelling under its text when Sign language is on, and the plain text otherwise. It loads the same lazy renderer as the route text, so nothing extra loads while Sign language is off. Braille stays on the route text only (D053).
- Covered: header (brand, building, reset), directory heading, welcome, tabs, room names and categories, start and destination labels, route buttons, playback and Follow view buttons, the floor switch, Low reach, the room card title and its two buttons, and every title, option and switch name in the accessibility panel.
- Left as text: hint sentences under the panel options, room descriptions and notes, dropdown options (native selects cannot hold pictures), the vertical directory tab (the pictures break its rotated layout) and counts (digits would repeat).
- The pictures are capped at about 1.35 em (18 to 34 px) and wrap inside their own label (`.alt-ui`, alt-text.css). The screen is busy with signs on everywhere; that is the trade the user chose.

## D053 - Farther touch zoom-out, zoom in Follow view, text size that shows (2026-12-15)

User request 2026-12-15: touch zoom-out stopped before the - button did; after using the route bar the map could not be zoomed out; the text size buttons and the other accessibility options seemed to do little; check Braille and sign language.

- Zoom range: `MIN_ZOOM_OF_FIT` (FloorMap.tsx) is .6 of the whole-building fit, the same as the - button (zoom state .6), so pinch, wheel and buttons stop at one place. The overview zoom applied from the buttons is clamped to the controls' range, so a pinch after a button press never jumps. Roof names keep their per-tier layout (smaller on screen when zoomed out, never hidden, D041); blocks are geometry and the drawing texture is mipmapped, so both stay sharp.
- Follow view zoom: while Follow view draws (playing, paused, or after releasing the route bar) OrbitControls are off by design (D041), which left no way to zoom. `FollowZoomInput` now turns the wheel and a two-finger pinch (ghost contacts under `PINCH_MIN_GAP` ignored) into a distance multiplier of the chase camera (`FOLLOW_ZOOM_LIMITS` .5 to 5, `chasePose(..., distanceScale)`); the + and - buttons step it through `zoomNudge` (also at the overview zoom limits) and the accessibility zoom presets move it by the same ratio. Reset sets it back to 1.
- Text size: the accessibility panel's own tokens (`--qa-p-*`, `--qa-panel-w`), the map's zoom buttons and the roof names (cap multiplied by the text scale, `RoofLabelInput.textScale`, still inside their own roof) now follow the setting, as do the header, directory, room card, captions and route bar already did. The open directory drawer and the route bar inset grow with the zoomed directory so its tab stays visible.
- Braille and sign language: kept and working. Both are shown under the route captions, the step list and the destination line, so they appear only once a route plays or the directory's Navigate tab is open. Sign language is fingerspelling only (no licensed word signs, `public/sign/INDEX.md`).
- Route captions with Braille or signs on (user request 2026-12-15: the caption covered most of the map at 175% text): the current step's sign pictures are capped at 30 caption units (about the text height) and its Braille is 0.8 em; the next step shows its text only, its pictures and Braille appear when it becomes the current step (`alt-text.css`). The step list and the destination line keep the full size.
- Tests: `tests/unit/follow-camera-model.test.ts`, `tests/unit/roof-text-layout.test.ts`.

## D052 - Decorative atrium railing (2026-12-15)

Floor 01 draws two cached meshes after the floor drawing paints. The glass and metal follow the source-backed edges of the void east of the Library F-31 escalator. The [void data file](../data/buildings/B03/01.void.json) lists the synthetic chords in `openEdges`, leaving gaps with posts where each railing run stops. The glass, rail height and post spacing are illustrative. The railing makes no routing or accessibility claim. A floor without a source void file has no railing.

## D043 - B03 map landmarks (2026-12-14)

The map draws one shared instanced model per kind after paint. Counts from the floor JSON files, in restroom / escalator / lift order, are GF 4 / 2 / 5, 01 6 / 2 / 5 and 02 2 / 0 / 2. No stair models are added.

- Restroom icons use the notched block polygon and available roof text quads. The category includes F-12 and F-13 changing rooms. Those rooms and F-23 use their source display footprints.
- All restroom roofs share one white side-view toilet bowl and tank on a dark badge. The room name identifies whom the facility serves.
- Escalator rails and lift casings use the long axis and extents of each MapFeature polygon. The escalator's low end faces the GF landing and the high end faces the 01 landing. Heights and finishes are illustrative.
- Lift panels face the approach inferred for each bank. Cars 1 and 2–3 face G-31 and G-53 on GF, F-37 and F-58 on 01. Cars 4–5 face G-09 and the western lift landing on 01. Both 02 cars face the S-04 landing. Individual door coordinates are unavailable. These display choices imply no access or route changes.

## D044 - B03 seating evidence and decoration (2026-12-14)

The source audit required a recognizable seat or bench footprint in a GF circulation area, with paths identifying its position, extent and facing. The two original sheets yielded zero qualifying symbols.

| Floor | Supported seating symbols | Sofa placements | Source review |
| --- | ---: | ---: | --- |
| GF | 0 | 8 user placements in 4 L groups | 32 exclusions: 8 paired door swings, 5 lift cabins, 6 toilet-area fixtures or marks, 2 exterior structure edges, and 11 wall or opening details. |
| 01 | Not reviewed | 0 | Outside the requested scope. |
| 02 | Not reviewed | 0 | Outside the requested scope. |

The decorative placements follow sofa-layout-sketch.jpg and are editable in the [GF seating inventory](../data/buildings/B03/GF.seating.json). The two 7 groups sit below-left of their columns as drawn. The middle and bottom V groups are mirrored to the camera-facing side because the columns obscure the sketch-side positions. Sofas may sit outside the navigable-area union because they are decoration. Each 40 ? 18 footprint clears every route edge by at least 4 drawing units, clears every column by at least 2 units, and avoids rooms, door drawings and wall segments. The drawings have no metre calibration.

## D049 - Bottom row, floor-change notice, silent idle reset, large route-choice cards (2026-12-15)

User requests 2026-12-15.

- **Bottom row.** The floor switcher moved from the header to the bottom-right of the map (`FloorSwitch.tsx`, same test ids and labels, native select). One row (`.map-bottom-row`) at the height of Low reach: Low reach and the accessibility button at the start, the floor switcher at the end, the route dock between them (captions directly above the route bar, bar and Follow view button on the row). The row starts after `--qa-gutter` (the existing token that clears both buttons) and every height uses `--lr-t`, so it scales with 4K and the a11y text size. With the directory drawer open the row starts after the drawer (`--directory-expanded-width` now lives on `.wayfinding-app`, `data-directory-open`), so the drawer never covers the bar or the captions; the notice title is centred over the map area beside it. The scrubber track is 7.7 (was 7) units thick. In Low reach the header, and with it the switcher, stays hidden (the map pane has its own floor buttons) and the route bar stays in the strip.
- **Floor-change notice.** When playback reaches a floor change (the moment the map switches floors; with the escalator ride, the ride start) the page is dimmed and "Going to <floor>" shows with "You can drag back if you missed something" and a down arrow at the route bar (`FloorChangeNotice.tsx`; the hint and the arrow sit just above the caption box, centred on the route bar, while the title is centred over the map area beside an open directory drawer, strings `floorNoticeGoing`, `floorNoticeHint`). Chosen defaults: playback pauses while it shows; it ends after 4 s (`FLOOR_NOTICE_MS`, user decision: 2 s was too short) with a 250 ms fade, then playback continues from the same progress; a tap anywhere or any non-modifier key ends it early and continues; touching the route bar removes it at once and playback continues from where the drag ends. Once per floor change per playback (key = route and part index; cleared when a route starts), never at the route start, never while scrubbing, so dragging back across the mark does not show it again. The route bar row (captions included) and the Low reach strip are raised above the overlay (`data-floor-notice` on the app) so they stay undimmed. The overlay is `aria-hidden`, takes no focus, and the text is announced through the existing `live-status` polite region. Arabic uses the project floor names; direction follows the language. Reduced motion: no fade (the setting and the media query). Colours, radii and sizes come from the existing `--ink`, `--white`, `--qa-*` tokens.
- **Idle reset.** The "Are you still there?" dialog is gone (`IdleDialog.tsx`, its strings, CSS and the 20 s warning time removed). After `IDLE_MS` (90 s, x3 with extended timeouts) without input the kiosk resets in place, silently: the same reset "Start over now" did (accessibility options off, route cleared, start view). A playing route and the floor-change notice count as activity. The reset path never closes, exits, reloads, navigates or leaves fullscreen (asserted in tests/integration/a11y-quick-actions.test.tsx).
- **Route-choice dialog.** Two large cards (about 2x the previous height, sizes follow `--k`), each with a picture of the map's own model: the escalator and the silver lift, rendered by `scripts/assets/render-transition-icons.mjs` from `landmarkModels.ts` into `apps/web/public/transition/*.webp` (static, no runtime WebGL). Pictures have empty alt; labels, floor text, disabled state and keyboard behaviour unchanged.

## D048 - Escalator ride at a floor change (2026-12-14)

User request 2026-12-14 (mockup `artifacts/perf/d14-escalator-ride-2026-12-14/mockup.html`): when a cross-floor route uses an escalator, playback rides along it instead of stopping at its edge.

- Visual only. The graph, route computation, route data, distances and step text are unchanged. Lifts and stairs keep the instant switch. Nothing is inferred about the real escalator: direction is the route's floor order (floor `level` of from and to), never a casing property.
- Plan: `routePlaybackPlan(graph, route, rideFor?)` inserts one `ride` part (1500 ms, `RIDE_MS`) between the floor part and the `transition` part when `rideFor` resolves a ride, and sets `ride` on the preceding floor part. The ride part keeps the floor being left, so the floor switch happens after it, as before. Without a resolver (reduced motion, floors not loaded) the plan is today's plan.
- Casing: matched by the node's transition id (`B03-transition-escalator-west` to `B03-GF-escalator-west`), else the casing within 60 units of the node, else no ride. The GF node is nearer the east casing, so the id wins. A ride is also dropped when the arrival point is more than 150 units from the landing it would start at.
- Geometry (`map-render/escalatorRide.ts`): the model rises toward its -Z end (low landing at +Z, D043). Up starts at the low landing and ends at the high one; down the reverse. Ends lie on the casing's long axis, 80% of its half length (the tread run of the model). The route line is extended with the ride (`extendWithRide`, memoised per visual), vertices on the ride sit on the tread heights, and the arrow follows them. Reveal is time-mapped: the floor part reveals up to `share` of the extended line, the ride the rest, so the ride always takes 1500 ms whatever its length.
- Timeline: the ride is a part, so the scrubber, floor marks, caption plan (`planSteps`, only floor parts stretch) and keyboard seeks use it unchanged; the escalator step caption stays current through the ride. `playbackPlanPosition` returns `reveal` (drawn-line fraction) next to `partProgress` (time fraction).
- Not done: the Follow camera follows the tip in plan (x, z); it does not tilt with the ride height. The next floor's part starts at its own escalator node as before (the two floors' drawings are offset, so the jump between floors remains).
- Live-app fix (same day): the ride was in the plan but not visible. The escalator model is a transparent mesh and the route line was opaque, so the transparent pass painted the treads over the line (renderOrder only sorts within a pass). The route line and arrow materials are now transparent (opacity 1, no depth write), so renderOrder 20+ draws them after the escalator. Follow camera: a part change while chasing (ride end, floor switch, landing part) no longer drops to the overview; the pose cuts to the new place with the same zoom and tilt, aims at the landing node during the 200 ms landing part, and the heading damps toward the next route.
- Lanes and landing join (user change, same day): the two casings of a side-by-side pair are the two lanes, the same on every floor. Seen from the bottom landing facing up, up uses the right casing and down the left (`laneCasing`; since D094 only for landings without a direction); the ride runs on that casing's centre line, entered and left along its axis (30 unit lead pieces). The drawn route is joined to the lane: at the end of the floor part before the ride and at the start of the next floor's part (which starts at that floor's same lane, opposite end), the route's first 140 units are searched for the point nearest the lane axis ahead of the landing, so a hook (out and back) is cut off (`joinAtStart`, `landWith`). A join piece that crosses a wall segment (the project polyline validator, walls only) is refused and today's line is kept. Drawn line only: arc stations are rescaled so lengths, durations and step timing are unchanged; no graph, route or text change. Not applied under reduced motion (no ride part).
- Tests: `tests/unit/escalator-ride.test.ts`, `tests/unit/escalator-ride-render.test.ts` (materials), `tests/integration/escalator-ride-real-data.test.tsx` (real GF and 01 data through the transition dialog).


Switch at ride start (follow-up): the floor now changes when the marker enters the escalator and the ride is played on the DESTINATION floor's lane (up = right lane on 01, down = left lane on GF; heights: up rises 0 to 1 along the 01 model, down falls 1 to 0 from the top of the GF model). Plan: floor(old), ride(new floor), floor(new); the 200 ms transition part is gone when a ride exists, so nothing stops between ride and route, and the floor mark and caption sit at the ride start. The ride and the floor part after it are one drawn line (rideVisual: lead-in, entry, exit, then the route joined at the exit with a hook cut off, refused across walls). Cause of the old cut: the switch happened at the END of the ride, where FollowCamera reset its chase (k to .15, chaseReady false) and eased back from the overview. Now a running chase is carried (chaseMode hold/line, carryOnChange snap), so the pose relative to the tip is unchanged and there is no overview. Every floor of the route is warmed (front of the idle queue) when the route is set, so the switch is a visibility flip. No crossfade was added: the layers are already built, so there is no content swap to hide. Dev hook: window.__follow.pose().

Align on the escalator (v4): carrying the pose relative to the TIP was not enough, because the tip itself jumped (old floor: still on the approach; new floor: at the lead-in) and the heading was each floor's route heading. Now the old floor part ends at that floor's own lane entry (same lane, same end of the casing; drawn through a 30 unit lead on the lane axis, refused across walls: leaveVisual), the ride starts exactly at the entry on the new floor (no lead-in piece), the camera heading eases to the lane heading over the last 150 plan units of the old line (leaveHeading, exact at the end) and is held on the lane axis for the whole ride, so the escalator keeps its place and heading on screen across the switch. Up ride on the destination floor now runs from just under the floor line (level -.35) to floor height (FLOOR_LEVEL), down from the top of the GF model to floor height; nothing drops after the exit. The room pop-up measures its approach against the walk after the ride (routeLengthOf); the ride length used to inflate it, so the G-24 card opened early.

Atomic switch (v5): the camera used the tip written by RouteLine's own frame and learned of a floor or visual change in an effect, and it snapped to the desired pose, dropping the lag the drawn pose had behind the tip, so the first frames on the new floor could show a stale or intermediate camera and the escalator moved on screen. The per-frame chase is now one pure step (followChase.ts) called in the frame that uses the new visual: it computes the tip from that visual and the reveal, detects the change and moves the drawn pose with the tip (offset to the tip, zoom, tilt and heading unchanged, no blend on that frame). The heading eases to the lane heading over the last 300 plan units of the old line and is exactly the lane heading over the last 120 (about .5 s), held through the ride. The G-24 card needed no change: the walk after the ride is 210 units, so the card grows over .8 of it by the existing approachGrowth rule for short routes (a flat route that short does the same).

The real cause of the v6 cut (found with a dev probe in the real app): WayfindingApp wrote the new part's reveal into liveReveal in its rAF tick, but React (and R3F's own async root render) handed the map the new part's visual one or more frames later, so the map drew the OLD floor line with the NEW part's reveal (about 0): the tip and camera jumped back to the start of the old line, then jumped again when the new visual arrived. Reveal and visual are now matched: liveReveal carries the index of the part it belongs to, every visual is keyed with its part (keyVisual), and effectiveReveal gives a finished visual 1 while playback is already in a later part. The carry anchors on the escalator entry (the end of the old line, the start of the ride) instead of the tip, so the entry keeps its screen position at the switch. Dev hook window.__switchLog records floor, entry and tip screen positions and the route line state per drawn frame. Measured in the real app (1920x1080, SwiftShader, 40 to 140 ms frames): entry jump at the switch 0 px, heading unchanged, line drawn on the first new-floor frame, tip moves by the walk during the commit gap (38 to 45 px at 41 to 48 ms).

Ride visibility on 01 (v7): the escalator model rises above the floor on every floor and its transparent material wrote depth, so a ride line at floor height (up on 01 starts just under it and ends at floor height) was hidden under the treads for about 1.5 s. The escalator material no longer writes depth (its pieces are already ordered back to front inside the one mesh), so the route line and arrow draw over and under the treads from the first frame. Heights stay as decided (up: under the floor line to floor height, down: top of the model to floor height), so there is no drop after the exit. Dev: window.__pixelProbe = true makes FollowCamera read the drawn pixels around the tip into __switchLog.
## D047 - Ground Floor kiosk model: decoration only (2026-12-14)

User decision 2026-12-14: the kiosk model is decoration only. The start point and routing are unchanged: no graph node, edge or kiosk record is added, the default origin and reset button behave as before, and the Main Entrance planning default stands.

`GF.kiosk.json` records only the placement: centre `[2318.5, 1220]`, rotation -90 (screen faces +x, towards the sofas), footprint 40 x 24 drawing units (2x the first 20 x 12; height is scaled 1.2x so it stays under the 0.65 column height). It sits between the escalator and the sofas, set back toward the escalator by one third of the earlier gap (112.5 to 75 units). `tests/unit/kiosk-placement.test.ts` checks that it clears rooms, walls, columns, sofas, lifts and the escalator, stays at least 4 units from every route edge, and uses one shared geometry and material of at most 200 triangles.

## D046 - B03 freestanding concrete columns (2026-12-14)

Four GF concrete outlines share a closed rectangular footprint of about 22.7 × 14.2 drawing units. Three are in the hall and one is inside AV Studio G-47. The original concrete outline supplies the centre, size and rotation. Short trim around the hall outlines does not connect them to partitions. The nested façade symbols and wall, void and escalator edge outlines were excluded after reviewing the linework. Floors 01 and 02 have zero matching freestanding outlines in the supplied master drawings.

Each floor has an audit file under `data/buildings/B03/`. A shared 12-triangle box follows the block height and is drawn as one instance batch on floors with columns. Run `node scripts/integration/extract-columns.mjs --check` to verify the extracted footprints.

- D001: Both drawings are sections of B03 Ground Floor, never separate floors.
- D002: Use native PDF vector extraction and explicit affine transforms; rendering PNGs is for QA only.
- D003: Evidence gates geometry and navigation. Uncertain outlines, doors, scale, kiosk placement and accessibility remain unknown/candidate.
- D004: Canonical contract uses normalized 2D master coordinates and separates content, semantic geometry and graph.
- D005: Next.js/React/TypeScript and orthographic React Three Fiber; static JSON data initially, replaceable adapters later.
- D006: Browser SpeechSynthesis is behind TTSService, with honest unsupported/language-voice states.
- D007: Agent ownership is exclusive. Independent QA reviews features it did not author. Source unknowns must be distinguished from implementation defects.
- D008: Six text anchors and 474 coincident architectural primitives establish the sheet translation (+1033.29,-28.35); the shared coordinate frame retains the source viewBox origin.
- D009: The schedule provides 54 stable directory entries; source-name/code conflicts persist in provenance and review records. Candidate contours are visually distinguished, unresolved contours use markers.
- D010: Routes are fail-closed on unconfirmed nodes/edges, unknown restrictions, obstacles, out-of-area geometry, and inconsistent floor metadata. A positive synthetic test is not a verified B03 route.
- D011: Next 16.3.5 / React 19.2.8 and Vitest 4.1.11 selected after dependency compatibility/security checks; lockfile records installed versions.
- D012: Source processing uses a repository-local Python virtual environment with pinned direct dependencies. The browser map rasterizes the already-extracted SVG only as a rendering texture; source ingestion and semantic extraction remain vector-based, with no raster tracing.
- D013: User revision enables explicit drawing-based planning. Candidate geometric provenance and current access confirmation are separate; computationally valid source routes no longer require a blanket administrative gate. Closed links, invalid geometry and unknown accessibility under the accessible-only filter remain excluded.
- D014: The source Main Entrance is a named planning default, not an inferred physical kiosk. Room notes and partial flags qualify suite/perimeter and exterior endpoints; never relabel an approach as exact arrival.
- D015: Orthographic room meshes use visible illustrative height, textured tops, shaded sides and rims. Circulation stays low so routes remain legible; no full viewBox slab is presented as a building footprint.
- D016: Map texture is a build-time display derivative of master.svg, not the SVG itself. scripts/integration/map-raster.mjs (run by prepare/all) writes master.display.svg (original wrapped in a mask that clears the raised room-block and equipment footprints plus the wall-thickness gaps between them (footprint union closed in polygon space with a radius derived from measured gaps vs the narrowest corridor, scripts/integration/map_cut_mask.py), selection shared with the runtime in components/blockFootprint.ts; flat circulation blocks keep their drawing) and renders it in headless Chromium at 2048x1024 to master.raster.avif (ink colour plus alpha coverage, AVIF via the Compression app's @jsquash/avif settings, at most RASTER_BYTE_BUDGET = 35,840 bytes per floor (35 KB; user decision 2026-12-12: visually identical to the 46 KB candidate; one-value switch in map-raster.mjs), content-hash revision in apps/web/lib/map-raster-manifest.json). master.svg stays byte-identical as provenance, is the runtime fallback if the raster fails, and the admin editor still draws it. Block roofs are plain colour and sample no texture. The cut is display-only: no geometry, routing or access claim changes. Quality at this budget is lossy (see artifacts/perf/map-raster-2026-12-12).
- D017: Kiosk UI uses the Windows system font only (--font-ui: "Segoe UI", system-ui, Tahoma, sans-serif in apps/web/app/globals.css) for en and ar; no web fonts are shipped (user decision 2026-12-12). Weights are 400 and 700 only (500 maps to 400, 600 to 700). The route endpoint pin bobs only while the canvas already renders continuously (route playback); on an idle map it rests at hover height so the on-demand canvas does no idle redraws (user decision 2026-12-12).
- D018 (user decisions 2026-12-12, planned): Block roofs are one plain colour with no lines in normal mode (no ink border, no dashed candidate border, no selection outline; selection shows by roof colour; forced-colors mode keeps outlines). Candidate geometry/door status stays in room details text. Each raised block gets a notch (depth 10 drawing units, a design value: metersPerUnit is null; width and position from the source door opening segment projected onto the block's own footprint edge, not from the door node) (all are candidate; no doors invented; circulation areas get none). Rooms whose opening is not on their own footprint edge, or that have no source opening, are skipped (known-issues/door-notch-skipped-rooms.md). Implemented 2026-12-13: GF 36, 01 39, 02 17 notched; the raster edge-cut still ignores notches. Room names are drawn flat on the roof with the system font (texture, 0 KB fonts) and replace the floating HTML tags; small blocks show the code only; roof click still selects. The map raster also drops wall lines around blocks and the outer envelope, keeping door gaps (last step).
- D019 (2026-12-12): Routing speedups must not change output. findRoute uses a binary min-heap with discovery-order ties (same choice as the old scan), an allocation-free graph fingerprint, no graph structuredClone, and memoised start/end safety; the route smoother copies only walls/areas/floor constraints and indexes anchors on a grid with the old 1e-7 equality; multi-floor graphs, public bundles, revisions and directories are memoised per input identity; the diagnostic graph is a dynamic import used only in diagnostic mode. Parity: 0 differences over 15,356 cases (all single-floor pairs on GF/01/02, accessible on/off, cross-floor at stride 3) against the reconstructed old code. Median findRoute: GF 12.3 to 0.9 ms, 01 34.3 to 2.3 ms, 02 57.2 to 1.3 ms, cross-floor 72.9 to 4.6 ms. Evidence: artifacts/perf/slice-a-routing-2026-12-12. Fix 2026-12-13: the first typed fingerprint XORed the two halves of each float64 into one 32-bit state, so two sign flips cancelled and findRoute returned a stale cached route after in-place graph edits; it now mixes every 32-bit word through two sequential multiply/xorshift lanes (64-bit key) and tests/unit/graph-fingerprint.test.ts covers the collision class. Evidence: artifacts/perf/route-fingerprint-fix-2026-12-13.
- D020 (2026-12-12): Map render loop keeps playback progress in refs written per frame (React state changes only at part, start, pause, end); the route line is one preallocated Line2; block extrude/outline geometry is cached per content key and reused on floor revisits; room labels are one DOM layer projected in a single useFrame instead of per-label drei Html; route smoothing for every playback part runs once when the route is set. The flat 2D preview image and its preload are removed (plain background until the 3D canvas is ready). Playback duration and easing are unchanged. Measured on next dev, 1920x1080, 6x CPU: commits per 100 ms 3.18 to 0.30, same-floor playback 4.4 to 9.5 fps, cross-floor 0.7 to 6.6 fps, first floor switch 13.5 to 2.9 s, revisit 7.3 to 1.6 s, 0 master.svg requests. Evidence: artifacts/perf/slice-b-render-2026-12-12.
D021 (2026-12-13): Room names are drawn flat on each block roof (replaces the floating HTML labels): canvas text in a one-channel atlas per floor+language, one merged mesh, never raycast, hidden in forced-colors. Text sits in the largest inscribed rectangle of the footprint along its dominant edge direction, wraps to at most 3 lines, and shows name+code, name, code only, or nothing by a legibility minimum (smaller-axis em 9 px, maximum 14 px, bold 700 system font; Arabic renders regular on Windows). Layout is computed at three zoom tiers (1x, 1.7x, 3x of the default fit) with hysteresis, so tiny blocks gain text when zoomed in; below 0.78x names are hidden. Ink is brand navy, white or black, whichever first reaches WCAG 4.5:1 on the roof colour (selected and hovered roofs included). Keyboard and screen-reader access stays in the room directory and the aria-live announcement. Evidence: artifacts/perf/roof-names-2026-12-13.

D022 (2026-12-13, user request): Per-room CMS controls for roof names in `RoomContent.presentation.roofText` (optional, backwards compatible): text colour (default automatic; a custom colour under 4.5:1 on the roof or hover roof shows the ratios and a warning in the CMS, saving stays allowed; the custom colour applies to the normal and hover roofs only, and while the room is selected its roof text is always white #FFFFFF, user decision 2026-12-13; the CMS says so in English and Arabic), show/hide (hidden: no roof text, room stays in the directory and selectable), what to show (`name`, `code`, `both`; default automatic) and size (`smaller` 0.8x, `normal`, `larger` 1.25x on the maximum font size only). Fallbacks when a choice cannot fit at the legibility minimum (9 px): `name` = wrapped/shrunk name, else code, else nothing; `both` = name+code, else name alone, else code, else nothing; `code` = code or nothing. Size never lowers a font below the minimum and every glyph quad is still verified inside the footprint. The CMS block preview now renders the real roof text (same layout and ink code, planned at the kiosk's default 1080p zoom, tier 0 only) instead of the floating HTML sticker, and the unused `.map-label`, `.map-pin` and `cms-block-sticker` CSS was removed. Evidence: artifacts/perf/cms-roof-controls-2026-12-13.

D023 (2026-12-13, user choice "door leaf, half open", revised the same day to double doors in royal blue): Each notched block gets one display double door standing in its notch: two thin panels (1.75 drawing units thick, 90% of block height), each half the notch span actually cut (exposed by `roomDoorNotch` in `blockFootprint.ts`), hinged at the two outer ends of the opening and both swung outward 30 degrees, symmetrically. All leaves of a floor (2 per door: GF 72, 01 78, 02 34) are one InstancedMesh (one draw call, no per-frame work, no depth write so the route line draws over it); clicking either leaf selects its room. The double-door form, hinges and swing are illustrative only, not source facts: floor 01 review data carries arc/leaf path ids, GF and 02 carry none, so no floor uses them; room details keep saying the door location is unconfirmed. Swing order, applied to the pair: both outward, else both inward, else both closed in the notch mouth; a swing is rejected when either leaf overlaps any block or equipment footprint by more than 0.3 square units. Colour `mapPalette.door` #3949AB, royal blue (forced-colors: #000000). It is 1.55:1 against the navy selected roof, so the two leaves of the selected room take the lighter `mapPalette.doorSelected` #7986CB (3.5:1 against that roof) through the per-instance colour of the same mesh: no extra draw call. Evidence: artifacts/perf/door-leaves-double-2026-12-13 (earlier single-leaf version: artifacts/perf/door-leaves-2026-12-13).

D024 (2026-12-13): Kiosk 3D bundle. The kiosk map canvas is `map-render/KioskCanvas.tsx` (fiber `createRoot` with a 12-class catalogue) instead of the stock `<Canvas>`, which called `extend(THREE)`. `three` resolves to `three/src/Three.js` through `turbopack.resolveAlias` in `next.config.mjs` (one ESM file per class, so Turbopack drops unused classes; the prebuilt `build/three.core.js` was kept whole, 375 KB). `MapTransitionMarkers.tsx` (no importer) was deleted; drei is already reduced to `OrbitControls` (1 KB), RoomBlockPreview was already a dynamic import used only by the CMS and now owns its own chunk (stock Canvas, full three) that the kiosk page does not load. Production build, kiosk page: 3D-bearing JS 944.5 KB raw / 252.8 KB gzip to 776.1 KB / 215.4 KB (-17.8% / -14.8%); three, fiber, drei and three-stdlib bytes in those chunks 882.9 KB to 562.4 KB (-36%); all JS loaded 1,500 KB to 1,332 KB. Main-thread script time at 6x did not move beyond run noise (evaluate about 0.8 s, long tasks 11 to 12 before map ready). The 25% raw target is met only by the library-bytes measure, not by chunk size; what remains is the WebGL renderer (three about 386 KB) and fiber (147 KB). Floor 01 `/api/navigation/01` parses in about 55 ms at 6x (one long task of 55 to 62 ms; GF 21 ms and 02 32 ms give none); a Web Worker prototype still left a 50 to 78 ms task on the main thread (structured-clone receive), so no worker was added and no fields were stripped (user decision). Evidence: artifacts/perf/slice-c-bundle-2026-12-13.
D025 (2026-12-13, user request): Route scrubber and finished Follow view. (1) A draggable preview bar (`RouteScrubber.tsx`, pure maths `scrubberModel.ts`) sits at the bottom of the map canvas whenever a route exists: slider role with bilingual label and value text ("Floor GF, 40%"), track hit area 64 px, thumb 44 px, floor changes marked on the track with the new floor id (start floor labelled too). Pointer events with pointer capture (touch and mouse, `touch-action: none` on the bar only); a tap jumps; Arrow keys 2%, PageUp/PageDown 10%, Home/End. Dragging pauses playback, writes the same refs the frame loop writes (liveProgress, liveReveal, sidebar bar, thumb), so route line, arrow, camera, Follow view and the shown floor follow the finger across floor boundaries both ways; React hears only about the start, the end and part (floor) changes. On release it resumes from that point at the same pace (a fix in the playback loop: resume and pause no longer restart the clock; the old `max` hid it). Playback glides the thumb with Web Animations on the compositor (no per-frame JS; ARIA text at 5 Hz); direct per-frame style writes cost about 14% fps at 6x CPU in the same-floor test. Direction follows the sidebar `<progress>`: in Arabic progress grows from the right edge, and Left/Right keys follow the screen. The bar's width does not depend on the details card, so the track does not move under the finger when the floor (and the card) changes. Reduced motion: scrubbing still works (user driven); no easing is added. (2) Follow view: while mounted, the chase camera replaces the canvas pointer `compute`, so clicks and hover raycast through the camera that is drawn; roof text (per-vertex `aFade`) and door leaves (per-instance `aFade`, material now transparent) fade with their block through `followFade.ts`; block meshes created while Follow view is on (a floor change) are transparent from the start and the fade list is rebuilt without re-flagging materials; the chunk is fetched when the toggle is first turned on, not before. Fade is rare on corridor routes (no block on the sight line), so it is proven with a dev hook that holds blocks faded. Dev/test hooks (`window.__playback`, `__routeTip`, `__follow`, `__roofNames.center`) exist only outside production. Evidence: artifacts/perf/scrubber-follow-2026-12-13.
D026 (2026-12-13, user request; turns and timing replaced by D154): Simplified steps, timed captions and voice. (1) Steps: `apps/web/lib/route-steps.ts` turns the source instructions into fewer steps shared by the side panel, captions and voice. Turns closer than 20 map units are one turn (angles add); a net turn under 30 degrees is dropped; left/right comes only from the sign of the source turn angle, never invented. Start and enter-corridor stay only when they add meaning; lift/stairs/escalator, destination and arrival always stay; no landmarks or metres (the source has none). Median steps per route 21 to 9 (p90 32 to 13), 0 left/right changes against the source, 0 dropped vertical or destination steps. (2) Timing: a caption is announced ahead of the arrow (speech estimate at 2.5 words/s plus 300 ms latency, plus 500 ms lead), stays at least 900 ms, and never goes back. Speech lengths are estimates, not measured voice times. (3) Voice: turns, lifts, destination and arrival (value 3 or more) have priority; start and enter-corridor are spoken only if they fit without moving a priority cue. Required cues under 1 s apart are one utterance ("Left, then right", at most 4). Where cues would collide, floor parts slow by at most 25% (never past the 9000 ms part cap, never a pause), and only when voice is active; with voice off playback timing is unchanged. Cues never overlap: 0 overlaps over 16,578 routes in each language. Priority cues spoken: 91.4% en, 90.3% ar; the rest stay as captions. (4) CMS: `captionsEnabled` and `voiceEnabled` (default both on) are building-level draft/published switches edited in the CMS Kiosk settings panel and read by the kiosk from the published copy; a missing or corrupt store falls back to the defaults. Lock and atomic-write helpers moved from content-store.ts to `lib/atomic-file.ts` unchanged and are shared with `kiosk-settings-store.ts`. (5) Size: added client JS estimated 4765 B gzip against the 4096 B budget (route-steps 3298, captions 657, app wiring 789, en+ar strings 758, minus 403 removed from the app); NOT within budget, accepted until a server-side step build is decided. Evidence: artifacts/perf/captions-voice-2026-12-13 (notes.md lists stale files).
D027 (2026-12-13, user request, supervisor requirement; overrides the "not recommended" items of docs/research/accessibility-quick-actions-2026-12-13.md): Accessibility quick actions, slice 1. A 64 px round button sits in the lower start corner of the map area (left in English, right in Arabic; the legend, scrubber, captions and welcome card start after it, so nothing overlaps; the panel opens upward from it). The panel is a lazy chunk with a section registry (`apps/web/components/a11y/sections.tsx`, slice 2 appends Braille and sign-language sections). Options: text size (5 steps, 100 to 175%, regions scaled with CSS zoom), map zoom presets, contrast (standard, high through the existing forced-colors palette path, dark, yellow on black), colour vision (protanopia, deuteranopia, tritanopia, monochrome; daltonize matrices from Machado 2009 simulation plus an error shift, an aid and not a cure), focus mask with drag handle and pointer follow, guide line, dyslexia spacing and optional Verdana/Tahoma, simple view, current-step highlight, visitor captions and caption size (hidden when the CMS switch is off), voice mute and speech rate (wired to `TTSService.setRate` and to the step timing estimate; rate 1 is byte-identical to before), reduced motion, larger targets (56 px), reach mode (header and footer swap, controls anchored low), more time (x3 idle, 40 s warning), reset all. Per-visitor state is in `sessionStorage` only; a 90 s idle timer (only while there is something to reset) warns for 20 s with a countdown and "I'm still here", then resets the options and the kiosk. Map colours are swapped in JS through `useMapTheme()` (default theme is the shipped palette by identity); the 3D canvas never gets a CSS or SVG filter; the DOM regions beside the canvas get one SVG filter only in dark, yellow or colour modes; the drawing's ink is lightened in a shader in dark themes. Screen reader and Braille display contract (Orbit Reader 20 with NVDA/Narrator): every control has an aria-label of at most 36 characters, state in aria-checked, each change announced once through one polite live region; no display code. Also fixed: the captions strip and scrubber overlapped the zoom buttons. Measured: always-loaded JS about 2.8 KB gzip stub plus up to 2.7 KB of edits to existing files (upper bound), always-loaded CSS 2.1 KB gzip; lazy JS 6.7 KB gzip (8.4 KB with colour modes), lazy CSS 1.7 KB. Same-floor playback at 6x, software GL: off 17.0 fps; focus mask with blur 3.9 fps (-77%, the backdrop blur is CPU work on software GL); mask without blur about -7% (2 runs, noise level). Not met or open: high contrast hides roof names (forced-colors behaviour); text size does not change roof label size; Arabic wording needs review by an Arabic reader; blur cost on the real kiosk GPU is unmeasured; no true before/after fps baseline (no checkout of the previous commit). Evidence: artifacts/perf/a11y-quick-actions-2026-12-13.
D028 (2026-12-13, user request, supervisor requirement; overrides the "Unicode Braille on screen" and "not recommended" items of docs/research/accessibility-quick-actions-2026-12-13.md): Braille and sign-language options, slice 2 of the quick actions. (1) Two per-visitor switches in a new panel section "Braille and signs": "Show Braille" and "Sign language" (aria-labels 12 and 13 characters, state announced, in reset all and the idle reset because they live in the same store). (2) Braille: `components/a11y/braille.ts` turns caption, next step, step list and destination name into Unicode Braille cells under the real text: English UEB grade 1 and Arabic Unified Arabic Braille grade 1, mappings copied from the liblouis tables en-ueb-g1, en-ueb-chardefs and ar-ar-g1-core (sources in the file header); capital sign and capital word, number sign, grade 1 indicator after digits, lam-alef, shadda before the letter, table punctuation. Characters not in the tables (UEB "?" and quotes, "/", tatweel) are output unchanged and counted. The Braille line is always `dir="ltr"` (Arabic Braille is written left to right) and `aria-hidden`; the real text stays for screen readers and the Orbit Reader 20. (3) Signs: `sign-tokens.ts` shows a word sign where `public/sign/manifest.json` has a licensed picture, else fingerspells the word (26 ASL letter pictures, public domain; 30 Arabic sign alphabet cells from a Commons chart, CC BY-SA 4.0), else shows the plain character. No licensed word-sign picture exists for any direction word, so all 12 are fingerspelled and listed under `missingWords`; nothing was drawn. Filler words are dropped; the real text is kept visually hidden for screen readers. A room `signLanguageVideo` is unchanged. A "needs a Deaf reviewer" note is in docs/KNOWN_ISSUES.md (CMS section), not on the kiosk. (4) Cost: zero extra work off (two booleans per rendered text, no import, no fetch); on, one lazy chunk (about 2.5 KB gzip JS, 0.4 KB CSS, always-loaded stub 0.35 KB gzip), the manifest once (1.2 KB gzip), pictures one by one (56 files, 71 KB total, largest 2.4 KB); conversion only on a step change. (5) Not met or open: Deaf review, Egyptian-specific alphabet check, Braille not read on a display, Arabic wording unreviewed, no per-step profiling. Evidence: artifacts/perf/a11y-braille-sign-2026-12-13.
D029 (2026-12-13, user request, supervisor requirement): Keyboard and Orbit Reader 20 access, slice 3. Input model from docs/research/orbit-reader-20-screen-reader-2026-12-13.md: under NVDA the display sends Tab, Shift+Tab, Enter, Space, Escape, arrows and typed text, so the app needs nothing else (no single-letter keys, no role="application"). (1) New always-loaded `components/a11y/KeyboardNav.tsx` (+ `kb-nav.css`, strings `kb*` in packages/i18n): three skip links first in the tab order ("Search destination", "Directions", "Accessibility menu", 18 characters at most, Arabic equivalents), then a region that is clipped away until focus is inside it and then shows as a fixed readable panel. (2) Search: a labelled text input ("Find destination") over all public rooms of every floor, matches as a list of plain buttons (max 8) with a polite count ("1 match", "No matches"); Enter in the field selects a single match or focuses the first; Up/Down move between input and matches; Escape clears and returns to the field; Arabic and English text. A button list, not a combobox, as the research fallback (aria-activedescendant on a braille display is unverified). (3) Choosing a room calls the same goToRoom as the map and details panel, moves focus to a short summary ("Auditorium, G-05. Route ready.") and, once the route is ready, shows "Start route". The summary is announced again when the route becomes ready or fails. (4) Directions: a focusable region (heading, current-step line, Next/Previous/Repeat/Where am I, step list with aria-current="step"). `goToStep` in WayfindingApp moves playback through the scrubber's own refs (begin scrub, seek, end scrub), so scrubber, caption, map and the step marker follow, and stays paused; stepping while playing announces "Paused.". Each press announces "Step n of N: text" once through a polite region of its own; once a visitor steps by keyboard the captions strip stops announcing (aria-live off) so nothing is read twice. Auto-play for sighted visitors is unchanged. The old sidebar step list is aria-hidden because the panel list replaces it for assistive tech. (5) Focus: after a kiosk reset (idle or button) focus goes to the search field and "Session reset" is announced; if the focused element of the panel is removed (route cleared, floor change) focus goes to the summary or the search field. The idle dialog now also closes on Escape (same as "I'm still here") and returns focus to where it was. Not autofocused on page load: the first Tab reaches the skip links; autofocus on load is left to the device test. (6) Cost: no dependency; component about 2.0 KB gzip JS plus about 0.8 KB gzip strings for both languages (about 2.8 KB), 0.6 KB gzip CSS, about 0.3 KB glue in WayfindingApp; no timers, no per-frame work, renders only on typing, a step press or a route change. (7) Not met or open: nothing verified on a real Orbit Reader 20 with NVDA (checklist in artifacts/perf/a11y-orbit-keyboard-2026-12-13/notes.md); the long accessibility-menu label "Accessibility options" is 21 characters; room names in match buttons can exceed 20 characters; Arabic wording unreviewed. Evidence: artifacts/perf/a11y-orbit-keyboard-2026-12-13.
D030 (2026-12-13, optimisation slice D2): floor-switch and route-choice cost at 3x CPU, real GPU, 1080p, 5 interleaved runs, medians (baseline to after). S3 first switch to first frame 1164 to 462 ms; S2 longest task 444 to 265, long-task sum 842 to 585, switch to first frame 441 to 379, frames over 50 ms 7 to 7; cross-floor choice to route visible 659 to 482; same-floor tap to route visible 1228 to 806 (not an animation: fetch + compute); S1 unchanged or better. With a visitor-like wait (3 s after load, 2.5 s on the dialog) S3 first frame is 166 ms with 0 long tasks and S2 route visible 225, longest task 152, sum 278. Done lines NOT met in the harness default: S3 sum (780 vs 260, cold-load tasks fall in the window), S2 longest/sum/frames/first-frame, S5 (482 vs 220). Changes: (1) content-store caches the normalised canonical state when no store file exists (the /api/navigation request fell from 0.75 s to 13 ms; the page TTFB from 1.2 s to 35 ms); (2) after first map frame, all floors' payloads are fetched into memory (not into state, so route graphs keep their floors) and parsed/smoothers built in idle slices (lib/idle-queue.ts, floor-bundle-prefetch.ts, route-smoother-cache.ts); (3) idle warm of other floors: block geometry, roof layouts for all 3 tiers, roof model plus GPU texture, map texture (map-render/floorWarmup.ts), route/pin programs compiled once with compileAsync; the 400 ms roof re-plan is now idle-sliced or skipped; (4) the transition dialog and the chosen route share one findRoute result, and its parts are pre-smoothed while the dialog is open; only the active part is smoothed at the click; (5) KioskCanvas calls configure (renderer resize) only when size or frameloop changes. 1080p floor 01 screenshot after switch: 0 differing pixels. Open: about 200 ms of native GL time at the first render of a new floor remains (candidate: keep floors mounted, D4); harness acts before idle work finishes. Evidence: artifacts/perf/opt-d2-floor-switch-2026-12-13.

## D045 - B03 display drawing without doors, block outlines or lift shafts (2026-12-14)

The display raster (`master.display.svg`, from `master.svg`) drops drawing that the 3D blocks and lift or escalator models already show. `master.svg` is not changed; the three source hashes are unchanged.

- Door symbols are removed: the swing arcs and leaves listed in each floor's review file (GF 111 arcs and 111 leaves, 01 64 and 64, 02 73 arcs and 32 leaves), door-layer symbols up to 60 units across (A-DOOR, A-DOOR-INT, A-DOOR-STEP, A-GLAZING-DOOR-*), and curved door swings within 8 units of a raised block edge.
- Drawing within 6.5 units of a raised block footprint edge (wall faces measured at 0, about 3.0 and about 5.8 units) is removed when the whole path lies there, or clipped when only part does. Within 8.5 units of a lift or escalator footprint (its minimum rotated rectangle), the same applies; 8.5 covers the landing outlines on 02, which sit 7.6 to 8.2 units out. The closing radius of the cut mask is not used: it is half a corridor (13 to 33 units), so it would remove corridor walls.
- 3D columns (`GF.columns.json`, footprints rotated by their `rotation`) get the 6.5 wall-face margin, the same as block edges. The sofa patches (`GF.seating.json` placements, 40 x 18 rectangles) are cleared exactly, with no margin. GF's sofa patches contain no drawing, so they remove nothing. The rotation is read as the SVG `rotate()` convention with `size[0]` along the local x-axis; that is an assumption, not checked against the 3D model.
- Facade and glazing layers are removed when they hug a block, as the brief asks to keep facade only where it is not under or around a block or model. Far facade is kept. GF loses 270 facade edits (169 removed, 101 clipped; mostly A-GLAZING-6700).
- Rules: `scripts/integration/map_display_filter.py`. Counts and ids per floor: `data/buildings/B03/<floor>.display-removed.review.json` (schema 2, categories doors, blockEdges, underAroundBlocksClipped, liftsEscalators, liftsEscalatorsClipped). Raster settings version 8 (7 and 8 come from this follow-up).
- The 3D block outlines are drawn only in forced-colors mode (`BlockOutlines.tsx`), so no dark edge lines were removed from the 3D blocks in normal mode.
- Follow-up 2026-12-15 (user screenshots: leftover double-line frame between G-50 and Reception, escalator-foot brackets, Security Room bracket, short lines by columns and sofas): the display margin for drawing near 3D blocks, lifts and escalators, 3D columns and sofa patches is 16 drawing units (15 requested, plus 1 so a clipped remainder never starts on the 15-unit boundary), for every floor and every layer. Walls at 6.5 units, the earlier margin, are no longer the limit. Sofa patches now have the same 16-unit margin (they had none).
- Round 2 (2026-12-15, user: the spots still showed brackets, ticks, dashes, the double-line frame and short lines by columns): the building interior is cleared. Every piece inside the filled building outline is removed or clipped, whatever its layer (partitions, frames, glazing, brackets, ticks, dashes, dots), except outer envelope linework. The filled outline is the closed union (radius 12) of the navigable areas, rooms, blocks, lifts and escalator footprints, columns and sofas, with holes filled. The envelope band is measured from the navigable areas and rooms only: linework with at least 80 % of its length within 12 units of that outline keeps the 6.5 / 8.5 unit wall-face margins; it is removed only where it hugs a block or lift, or lies beyond the band inside the outline. Outside the outline the 16-unit display margin applies. The outline is an approximation, not a verified envelope; it does not cover the lift and stair core of 01 (see the gap below).
- Superset of HEAD: each path's new rule contains HEAD's region (16 units against 6.5 away from the outline; the same margins for envelope pieces), so no HEAD removal comes back. Checked per floor by tests/unit/map-display-filter.test.ts against `git show HEAD:` of the review JSON: every HEAD removed id is still removed, and every removed or clipped id is still removed or clipped. Per path no display drawing grew against HEAD's display SVG.
- Removed and clipped paths (HEAD, then now): GF 5,375 and 378, then 5,766 and 166; 01 2,971 and 226, then 3,164 and 123; 02 2,896 and 331, then 4,121 and 228. Interior removals are attributed to the largest-share region in the review files, so the `interior` count is lower than the total added.
- Measured ink (luminance below 200 for screenshots, alpha 128 and up for AVIF). Raster, per floor, outside the 12-unit band of the outline, inside the building: GF 0, 01 5, 02 0 pixels (HEAD: 5,251, 4,583, 7,896). Close-ups (named spots and four seeded random per floor, 2 px per drawing unit): interior ink beyond the band is 0 at GF-open-area, 2 at GF-sofa-column-hall, 12 at GF-escalator-foot and 13 at GF-random-1, 3 to 10 at other GF crops, and 26 to 30 at 01 crops (fringe pixels at the band edge; 0 at the raster level for GF and 02). Ink outside the building outline is kept by design (the facade mark ring, the envelope, the GF south-east service yard) and counted separately in the crop measurement.
- Gap, not fixed: 01-lifts is not clean. The lift and stair core at drawing x 2090 to 3050, y 1290 to 1600 (double-line frame, brackets, escalator ticks) lies outside the outline because the 01 rooms and navigable areas do not enclose it. Those lines are kept until 01 has room or navigable data for the core. Inventing that geometry was not allowed.
- Default view (1920x1080), BEFORE (HEAD) against AFTER, dilated 2 px: new ink 0 px on GF, 01 and 02; ink removed 5,752, 8,252 and 4,320 px. Diff images: diff-new-GF.png, diff-new-01.png, diff-new-02.png.
- Raster settings version 9. AVIF sizes, HEAD then now: GF 35,576 to 35,532 bytes, 01 35,304 to 35,091, 02 35,617 to 33,153 (budget 35,840). Master SVG hashes unchanged (GF 3d86edac, 01 2f433606, 02 98457a99).
- Evidence: artifacts/perf/d16-edges-2026-12-15: before-/after-app-default-<floor>.png (full default view), before-/after-<spot>.png for the five named spots, before-/after-<floor>-random-<n>.png (four seeded close-ups per floor). An earlier after capture reused the before route on a second page and showed another floor's raster; fixed by a fresh page per view.
- Round 4 and 5 (2026-12-15, user: the double-line frame with bracket posts on floor 01 is the edge of the open area east of the Library F-31 escalator, between the escalator and Recording Rooms 1 to 3 (F-14 to F-16)). Round 4 traced a different area (near Stair 02) and was undone. Round 5: the frame is exempt from the interior, block and lift rules within 60 units of the void outline (`VOID_EDGE_DISTANCE`); only the 14 listed source paths are exempt. Outline: `data/buildings/B03/01.void.json` (`01-void-east-escalator`, 56 vertices, area 99,734.3 units, traced from 14 source paths and one closing chord; edges 0 and 8 on the escalator side have no railing line and are `openEdges`). Restored: 14 whole outlines, 2,509.3 units in total, listed in `01.display-removed.review.json` under `restored` with reason "void edge, user 2026-12-15". Floor 02: no void at this position (the east-escalator frame has no counterpart; the 02 stair opening is not confirmed as a void), nothing restored. GF: nothing restored. AVIF 01 35,126 bytes (budget 35,840). Evidence: `artifacts/perf/d16-edges-2026-12-15/void2-{before,after}.png` (app default view, fresh page, 1920x1080 crop), `void2-01-overlay.png` (polygon on the display drawing, open edges dashed blue).

## D031 - Batched floor blocks, mounted floor layers, speculative route preparation (2026-12-13)

Status: accepted, partly met. Evidence: artifacts/perf/opt-d3-batching-2026-12-13 (compare.md, notes.md).

- Each floor's blocks are one merged BufferGeometry (map-render/BlockBatch.tsx, blockBatchModel.ts): vertex colours for selection, hover, theme and forced colours, a per-vertex fade attribute for follow view, picking by faceIndex to block. Forced-colour outlines are 3 merged line objects (BlockOutlines.tsx). Idle draw calls: GF 107 to 5, 01 105 to 5 (dev build). Picking: 45/45 GF, 44/44 01 rooms, 0 wrong (floor 02: 16/19, 3 have no unoccluded roof point, 0 wrong). 1080p pixel diff vs D2: 0 px for idle GF, 01, 02, hover, high contrast, dark, deuteranopia; at most 12 px with a 1 level channel delta in selected states; follow view 582 px (0.03%), at pin bob animation and the faded-block edge, not a layout change.
- Warmed floors stay mounted as hidden FloorLayers (floorLayers.ts, FloorLayer.tsx); only the shown one is pickable and animated. Resident GF+01+02: 5 draw calls, 6 textures, 12 geometries.
- Speculative route preparation (lib/route-prep.ts, effect in WayfindingApp.tsx): once a destination is selected and 250 ms have passed, idle slices route, smooth each part and (cross floor) warm the other floor; results are cached by RouteResult identity and are the same objects the normal path uses (tests/unit/route-speculation.test.ts). Never runs on hover. Go here tap to route visible after a 1.5 s dwell, median: same floor 765 to 195 ms, cross floor 731 to 513 ms.
- Not met: S1 task ms per frame 4.76 to 5.15 (goal 1.7; rAF JS 1.9 to 1.6 ms, draws per frame in playback 46 to 16; the rest is GPU driver and native time under 3x throttle); S2 switch 381 to 335 ms (goal 150); S3 474 to 463 ms (goal 390); Go here to route <= 100 ms; no long task over 50 ms when selecting a room (S7 max 406 ms, smoothing of a part is one 100+ ms unit).

## D032 - Route worker, source-drawing preload (2026-12-13)

Status: accepted, partly met. Evidence: artifacts/perf/opt-d5-route-worker-2026-12-13 (compare.md, notes.md, tests/, runs/).

- Speculative route preparation (D031) now runs in a dedicated Web Worker (lib/route-worker/): the same `findRoute`, `multiFloorNavigation`, transition choices, `routePlaybackPlan` and `createRouteSmoother` code, run as a generator of small units (`speculate` in route-worker-core.ts, mirrors `speculationSteps`). The worker fetches each floor's `/api/navigation/<floor>` payload itself, so no graph is serialised on the main thread, and replies with the compact `{ route, parts[{ floorId, key, visual }] }` per routed graph. The page compares the worker graph's fingerprint with its own graph (1-3 ms per floor); any mismatch, load error, worker error or missing Worker runs the old main-thread idle path instead, so the worker can only be faster, never different. Results enter the `findRouteCached` / `smoothPartCached` caches (`primeRoute`, `primeSmoothedPart`; an existing main-thread entry wins), so the real path is unchanged and reads them. A newer job or cancel stops the running one between units; the worker graph warm-up starts 1.5 s after the map is ready (starting at once made the first floor switch about 55 ms slower), a selected room does not wait for it.
- The remaining main-thread freeze when selecting a room was not routing: the details card's "Drawing detail" thumbnail is an `<image href>` of the 1 MB floor SVG, and the browser parses it in one piece (about 240 ms at 3x CPU) the first time. Opening the room directory (Browse) now reads the active floor's drawing into a retained `Image` (lib/source-drawing-preload.ts); the card's thumbnail then costs about 20 ms. A room picked without opening Browse (map tap, destination dropdown) still pays the parse once.
- Parity: tests/unit/route-worker.test.ts runs the worker core on structured-cloned copies of the real GF/01/02 graphs for 200 same-floor and 200 cross-floor pairs (accessible filter mixed in) and compares route, instructions, transition set and every smoothed part with the main-thread computation: 0 differences. packages/routing is unchanged; the full route-parity harness compare against parity-after.json: see notes.md.
- Measured (3x CPU, GTX 1660 Ti, 1080p, production builds, 5 runs, medians, D3 then D5): longest task within 1.5 s after selecting a room, same floor 430 to 151 ms, cross floor 204 to 55 ms; task count 5 to 3 and 7 to 1; cross-floor Go here to dialog 192 to 139 ms, to route visible 507 to 446 ms; same-floor Go here to route visible 194 to 229 ms (cache hit in both, noise and cold JIT of functions the worker now runs first). S1/S2/S3/S4 within noise (S2 task ms/frame +5% over 15 runs, one more frame over 50 ms). Worker heap about 14 MB (3 graphs, 3 smoothers).
- Not met: longest task after selecting 50 ms (what is left is the card opening: React render and layout about 75 ms, a rAF frame with a shader link wait about 65 ms, and the canvas resize when the card narrows the map, a synchronous GPU wait of about 150 ms in `renderer.setSize`); same-floor Go here <= 100 ms (the click task is about 85 ms of React and layout plus a first-use shader link of the route line in the next frame; the harness adds its own polling); cross-floor <= 150 ms (the transition choice still renders the new floor); direct Go here without a selection window got slower, 733 to 864 ms, because the selection no longer freezes the page for 250 ms and the tap now comes before the speculative job could run (the work is done on the main thread, as before).

## D033 - Room card thumbnail from the pre-rendered raster, kept route programs (2026-12-13)

Status: accepted, partly met. Evidence: artifacts/perf/opt-d6-select-freezes-2026-12-13 (compare.md, notes.md, traces/, shots/, tests/).

- Supersedes the source-drawing preload of D032 (lib/source-drawing-preload.ts removed). The room card's "Drawing detail" `<image>` now uses the build-time AVIF (`mapRasterFor(floor.mapAsset)` in lib/map-raster.ts), falling back to `floor.mapAsset` only for a floor without a raster. Same viewBox crop, polygon and classes. No `master.svg` request happens during select and Go here (traces/d6-net.txt). Decision by the project owner; the thumbnail is visibly softer and lighter than the vector drawing (shots/card-*-before-after.png).
- Attribution that changed the picture: the first-selection freeze was two costs, the 1 MB SVG parse on the main thread (about 240 ms at 3x CPU) and the first GPU raster of the vector thumbnail (130-170 ms in the GPU process, which blocks WebGL commands: the map's `GetGLError` wait). It was not `setSize`: with the thumbnail hidden the wait is gone, and a hidden warm copy of the same markup moves the cost out of the tap. With the raster the same-floor selection has no GPU spike.
- Route programs: `warmRoutePrograms` compiled and then disposed its materials, and three deletes a program when its last material is disposed, so it warmed nothing. The warm scene is now kept alive and mirrors RouteLine / RouteEndpointPin materials; the first Go here links 0 programs (traces/d6-links.txt, D5: 4).
- Not changed: the canvas resize when the card narrows the map (not the cause of the GPU wait in the same-floor flow). Remaining after selecting: the click task (React render and layout, about 70 ms at 3x CPU) and, on a cross-floor selection, a 60-150 ms GPU raster wait that also occurs with the card hidden.

## D034 - Room details pop-up on the map instead of the side panel (look superseded by D035)

- The right-hand `DestinationDetails` panel is replaced by a card that floats above the selected block (`components/room-popup/`). Same content and controls; the map canvas no longer narrows on selection, so no resize and no collapse toggle.
- Anchor: roof and ground outline projected with the drawn camera; the card goes above, else below, else beside, clamped on screen. Position, scale and opacity are written to element style from the render loop (`RoomPopupDriver`, and `FollowCamera` in Follow view). No per-frame React state, no drei Html, no raycast, no big blur shadow.
- Follow view: a compact label over the destination grows into the card with remaining route length (smoothstep, critically damped), shrinks again when scrubbing back.
- Accessibility: focus moves into the card on open and returns to the opener on close, Escape closes (not over a dialog), RTL mirrors, the card stays normal DOM with the same headings, a11y colour modes cover plate and tail.
- Reduced motion: Follow view is off under reduced motion in the app, so the cross-fade branch in the model is not reached today.
- Evidence: `artifacts/perf/d8-room-popup-2026-12-14/notes.md`.

## D035 - Pop-up restyled to mockup v5, NAID blue (2026-12-14)

- The user rejected the D8 look and approved `artifacts/perf/d8-room-popup-2026-12-14/mockups/popup-option-a-v5.html`. Placement, anchoring, clamping, focus and Escape from D034 are unchanged; the look, the card markup and the Follow morph are new.
- Tokens: `--brand #1A4D9C`, `--brand-light #6F8FCB`, `--brand-navy #0F2E63`, `--brand-soft #E7EDF7` in `globals.css :root`, used by the pop-up only. The route line, the map and the rest of the app keep their colours (a separate decision). Pop-up sizes, radii, font sizes and the muted/ink pair are tokens in the `:root` block of `room-popup/room-popup.css`; `tests/unit/a11y-css-tokens.test.ts` checks that file has no other hex colour, font stack or px font size.
- Card: 320 px at 1080p times a zoom of `--qa-scale` (the app's 4K factor, 1.75 from 2560 px) and the text-size setting. The tail gap and tail inset follow the measured zoom (`bridge.unit`). Hero 196 px with the source-drawing crop (`SourceThumbnail hero`) until a room has a photo; `content.image` is the photo slot and fills the hero with `object-fit: cover`, no layout change.
- `RoomPopupCard.tsx` replaces `DestinationDetails` inside the pop-up (the CMS preview keeps `DestinationDetails`). Dropped from the pop-up: eyebrow, category row, inline sign-language video (the navy tile opens the existing dialog), "Drawing detail" caption. Kept: every action and label in en and ar, the partial-route and navigation notes, the geometry status line when the outline is not source-confirmed, the audio controls.
- Normal view opens the whole card at once: 160 ms fade and scale from .97 (CSS animation on the plate, started by the loop with `data-pop`; opacity only under reduced motion, also with the OS setting).
- Follow view morph follows the mockup's grow phase: card scale .36 to 1 about the tail tip, plate in over the first 40%, label fades and swells to 1.35, body fades in last with a 6 px rise. The growth window is 250 plan units of remaining route (340 to 90), about one second at normal playback (was 750 units, about three seconds).
- Evidence: `artifacts/perf/d8b-popup-design-2026-12-14/notes.md`.

## D036 - Low reach mode: every touch control in a bottom strip (2026-12-14)

- For wheelchair users and people of short stature. A fixed toggle (`LowReachToggle`, bottom start corner, mirrored in ar, `aria-pressed`) and a switch in the accessibility panel set `a11yStore.lowReach` (session storage, cleared by the idle reset). It is separate from the older `reachMode` option, which is untouched.
- Mode on: the header, directory panel, map buttons, floor select and floating pop-up are hidden; `components/low-reach/LowReachStrip` holds a rail (language, start over, accessibility button, toggle) and four sections: Rooms (search, category, accessible only, list), Map (pad, room stepper, floors), Route (play, stop, step back/forward, mute, captions, caption size, the existing scrubber) and Room (the same `RoomPopupCard` docked in `.lr-dock`). The map stays above and tappable. Dialogs (route choice, sign language, idle warning), the accessibility panel and keyboard-help panels dock inside the strip by CSS.
- Strip height is the CMS setting `lowReachStripHeight` (percent of screen height, 30 to 60, default 45; draft/publish like the other kiosk settings, D026). The canvas is resized once, by the strip padding, when the mode toggles. At 30 percent on a 1080 px screen the rail scrolls.
- Pad (`map-render/PadCamera`, `padModel`, `padBridge`): pan, zoom, rotate and back-to-start move the existing camera and OrbitControls target through the render loop (eased 280 ms; reduced motion is instant; holding repeats after 350 ms) inside the existing zoom limits (now shared constants), pan clamped to the floor, rotation to 60 degrees either side. No second camera system and no per-frame React state. Pad use pauses the Follow-view auto camera for 1.5 s.
- Room stepping (`lib/room-stepping.ts`, `low-reach/useLowReach`): previous/next/select over the directory result in its current order (search and category respected), wrapping. The highlight is a pinned hover in `BlockBatch` (`setPinned`, same look as hover), the camera pans only if the room is outside the comfortable view, and the position is announced in the live region ('Highlighted: name, code. 3 of 54.'). Rooms have no per-room accessibility field, so the accessible-only switch changes routing only and the stepping list equals the directory.
- Sizes and tokens: `low-reach.css :root` (72 px targets, 12 px gaps at 1080p, times `--qa-scale` and the text-size setting); the `a11y-css-tokens` test covers the file. Colour modes filter the strip like other DOM regions; the scrubber inside the strip is filtered once, not twice.
- Not in Low reach: the Follow-view floating label (the card buttons are in the strip instead).
- Evidence: `artifacts/perf/d9-low-reach-2026-12-14/notes.md`.

## D037 - CMS curation of the Low reach room stepper (2026-12-14)

- Previous/Next in Low reach (D036) no longer walks every room: only basics by default, because corridors and service rooms are clutter. Default per floor: laboratory, restroom, office on; circulation, service, other off. There is no staff-only field in the data, so a per-room override (include, exclude or follow category) lets the admin hide a staff room or add a specific one.
- It is kiosk curation, stored as `lowReachStepping` in the kiosk settings store (draft/published, same API and revision as D026), not in data/ or content/. The store validates known floors (GF, 01, 02), the six categories and that override ids exist on that floor; older store files read as the defaults. The admin body limit is now 30000 characters.
- Resolver: `lib/low-reach-curation.ts` (client safe, override then category). The kiosk steps the directory result of the current floor narrowed by the published curation, so search and the category filter still apply. The Rooms section (search and list) is never curated: every room stays findable and openable.
- Floor change clears the highlight, so the next press goes to the first curated room. An empty curated floor keeps Previous and Next visible but disabled, with the reason in the stepper text and `aria-describedby`.
- CMS: `LowReachRoomsEditor` in the kiosk settings panel (floor tabs, category switches with counts, searchable room list with a 3-state radio group per room, live 'N rooms will be stepped on this floor').
- Fix on the way: the limits module (`lib/kiosk-settings-limits.ts`) stays client safe; the curation room list (`lib/low-reach-room-ids.ts`) is server only and reaches the panel as a prop.
- Evidence: `artifacts/perf/d9-low-reach-2026-12-14/curation/`.

## D038 - Cross-floor selection and dialog smoothness (2026-12-14)

- Cause of the long GPU raster waits on the first cross-floor taps: a cold GPU shader compile (`DoEndRasterCHROMIUM` of 100-130 ms with shader cache misses). The tab button's animated `box-shadow` was transitioned on the Go here tap, so the shadow shader compiled at dialog time. Fix: `.mode-tabs button` no longer transitions `box-shadow` (the active tab still gets its shadow, without animation). A persistent browser profile (the kiosk) already shows 0-6 ms here; the gain is for a fresh profile and the first use after a cache clear.
- Forced layouts moved out of the tap tasks (each cost 17-35 ms at 3x CPU inside one click task): the room pop-up measures through a ResizeObserver plus rAF for the card the visitor just opened (`measurePending` makes the loop wait), the card's description clamp check uses the ResizeObserver, focus moves in the next frame (pop-up card, transition dialog, and the dialog's focus restore). A pop-up for a selected room mounts in a deferred render (`useDeferredValue`); a cross-floor `goToRoom` swaps the panel inside `startTransition`; the address-bar `floor=` update runs in an idle slice.
- Choice preparation: `lib/choice-prep.ts` caches playback parts, steps, plan and stretched parts per route result and input set. While the transition dialog is open, one idle job per available option fills it in small units (`choice:<id>`, cancelled when the dialog closes or its inputs change). A result is matched on route object, graph, floor-name source, partial/note flags, language, voice and speech rate, so a stale or other-option result is never read. Test: `tests/unit/choice-prep.test.ts`.
- Route style (own change, same slice): the route is one colour on every floor (the floor 02 blue `secondFloorRoute` is removed from the palette and colour modes) and the line is thicker: core 8 px, underlay 14 px at 1080p instead of 5/10, scaled by `--qa-scale` so it grows at 4K. Before/after shots: `artifacts/perf/opt-d7-cross-floor-2026-12-13/route-style/`.
- Measured (3x CPU, 1080p, real GPU, production builds, median of 5, S8 cold): longest task after selecting a cross-floor room 57 to 0 ms (goal 50); Go here to dialog 110 to 91 ms (goal 100); no long task while the dialog is open; choice to route 203 to 191 ms (goal 100, NOT met). Pixel diff of idle, selected, dialog and route shots against the base build: 0 px. Evidence and the unmet lines: `artifacts/perf/opt-d7-cross-floor-2026-12-13/` (`compare.md`, `notes.md`).
- Unresolved: floor-switch-to-first-frame mid playback (S2) measures about 85-110 ms on rebuilt trees against 65 ms on the base build, and still about 85 ms with every D7 behaviour change reverted; see `notes.md`.

## D039 - Follow view is the default; the card is minimized during a route (2026-12-14)

- Follow view (the chase camera) is the view of every route. The first chase frame snaps to the chase pose (`FollowCamera` `intro`), so there is no whole-route overview before it.
- One switch, `view-switch` in the route scrubber bar (`data-testid="follow-view-toggle"`, `aria-pressed`, en/ar via `viewFollow`), turns it off for normal view. The choice holds for later routes and returns to Follow at the kiosk reset (`resetKiosk`, idle reset). The old side-panel toggle and `?follow=1` are gone. Reduced motion and Low reach keep the normal view (Low reach: the pad moves the camera).
- While a route plays, is paused or is scrubbed, the destination card is the compact pill (in normal view a button, `room-popup-chip`) instead of the full card. A tap on the room or on the chip, or arrival (`complete`), opens the full card. The card state follows the phase: a phase change collapses it again.
- Evidence: `artifacts/perf/d10-follow-default-2026-12-14/`.

## D040 - No route edge is dropped to pass the data check (2026-12-14)

- Commit d037f11 deleted 5 ground-floor and 6 floor 01 corridor edges from `data/buildings/B03/GF.graph.json` and `01.graph.json` so that `npm run validate:data` (and the build's prebuild) passed. That cut 7 ground-floor rooms, including toilets G-41 and G-42, off from the default start. All 11 edges are restored in their original order; GF routing from the default start again matches the version before 2026-12-13 (46 of 54 rooms).
- User decision: keep every route. `scripts/integration/pipeline.mjs` validates GF and 01 with `allowUnsafeGeometry`, the same rule the app already applies at runtime (`apps/web/lib/navigation-store.ts`, every floor except 02). Floor 02 stays strict. The geometry of these edges (parts outside the walkable area, one GF edge touching walls) is a known issue to fix in the admin editor, not by deleting edges.
- Record: `known-issues/removed-route-edges.md`.
## D042 - Kiosk screen: the map takes the whole screen below a slim header (2026-12-14)

- Real-kiosk feedback: the map must be as big as possible and nothing may sit on it. Removed from the map screen: the legend, the bottom status strip (floor / kiosk / accessibility line), the Floor overview block, the Select-a-room card, the dotted background and the map margins. The map canvas is the whole area under the header (94% of the viewport at 1920x1080; it was 53%).
- Header carries the floor name (the floor switch, `data-testid="floor-select"`) and the reset button. On the user's explicit instruction (2026-12-14) the status and notice texts were deleted, not moved: "Outlines under review", "Source-based floor plan", "Kiosk position not configured" and the physical accessibility status line. This overrides the earlier plan to keep them in a header disclosure and departs from the hard gate in AGENTS.md on keeping candidate/unknown status visible; the per-room geometry status and partial-route notes inside the room pop-up card are untouched. In the map area only the map, the route scrubber, the captions, the room pop-up and the edge controls remain.
- The directory is a drawer over the map, closed by default (tab with the label on the inline-start edge). It no longer takes layout width.
- Route scrubber and captions (revised, same day): about 30% smaller (46 px bar at 1 unit instead of 74) and back to the full map width. They sit in one `.route-dock` on the bottom edge: the captions directly above the scrubber, same width, 6 px apart. The dock is lifted above the Low reach button and the accessibility button (its bottom = 2 gaps + one button height) instead of being inset, so the bar keeps the full width and never touches the corner buttons. One unit `--k` (1, 1.35 from 2400 px, 1.8 from 3400 px wide; capped at 1.12 for the dock) scales header, scrubber and captions; the zoom buttons sit at the vertical middle of the inline-end edge. In Low reach the dock dissolves and the strip scrubber and bottom captions are unchanged.
- Room pop-up: sized to the screen (`fitZoom`: 1 at 1080 px of height, at most 22% of the width), so the default content shows with no inner scroll. Placement is a general search (`placeFree`): the card is tried on all four sides of the block at 9 sideways shifts, all touching the block edge (36 candidates, so also beside corners). Each must lie inside the bounds (header, scrubber and captions excluded). Cost = overlap area with every other block outline (projected with the drawn camera) + 1000 x overlap with edge controls and the open directory drawer + a small distance cost, so the nearest empty spot wins and ties go to the closer one. A card touching the block keeps the tail (the leader line was removed 2026-12-15, see the follow-up below). The previous candidate is kept within a small tolerance in Follow view; with a still camera the result is a pure function of the inputs, so it does not move. If nothing fits, the old side order places the card clamped on screen. The old fixed order stays in the model (`placeCard`) as that fallback and as the dev-probe baseline.
- Follow-up (user 2026-12-15: card always beside the block, no leader): `placeFree` now samples only candidates touching the block edge: 4 sides x 9 sideways shifts, slid into the bounds, with the tail kept on the block's edge. No far candidates, no leader line (`Placement.leader`, the driver code, `.room-popup-leader` and the probe `far` are deleted). The overlap cost only chooses among the near candidates and may overlap neighbouring blocks. When no touching candidate fits, `placeCard` (clamped, tail kept) places it.
- Accessibility panel: above the Low reach button (z-index 99 over 98) and anchored above both corner buttons; sections flow in columns and rows are compact (panel tokens `--qa-p-*`), so it fits without scrolling.
- Evidence: `artifacts/perf/d11-kiosk-2026-12-14/layout/`.

## D041 - Roof names always show, tight default view, camera holds (2026-12-14)

- Label policy: the room name is never dropped for the code. `layoutRoofLabel` relaxes the legibility minimum (`NAME_MIN_SCALES`, 1 down to 0.14 of `MIN_EM_PX`) until some name layout fits the roof; the code alone is used only for a block without a name. Roof text is no longer hidden by zoom (`HIDE_BELOW` removed); zoom tiers still re-lay the text larger when zoomed in. GF 45/45 and floor 01 44/44 labelled blocks show their name at the default view and at minimum zoom (before: 26/45 and 17/44 at 1080p, 0 shown at minimum zoom).
- Default view: `buildingFit` (sceneModel.ts) projects every block's roof and base under the fixed camera; the camera targets the centre of that box and fills `FIT_FILL` = 92% of the canvas. The roof layout planner (`defaultRefPx`) and the warm-up use the same extent, so the layouts match the view. The CMS block preview keeps the viewBox based extent (`viewBoxExtent`). Zoom cannot go below 0.6 of this fit (0.9 before D053), so a little room shows around the whole building at the farthest view.
- Camera: (1) leaving the scrubber, or pausing, keeps the Follow camera where it is (`followActive` includes `paused`; `FollowCamera` stops requesting frames once converged); before, release eased back to the overview within 120 ms. (2) The camera object passed to the canvas is a stable constant, so fiber's `configure` (run on every frameloop or size change) no longer re-applies `zoom: 25` and the start position. (3) A canvas resize keeps the visitor's zoom (scaled with the canvas) instead of resetting to the fit. (4) `PinchGuard`: a second touch within 64 CSS px of the first is a ghost contact, not a pinch. One-finger pan could not be reproduced as a zoom change in a simulated 30 drag run (0% drift before and after); items 2 to 4 are the candidate causes, not a confirmed single cause.
- Quality: canvas `dpr` [1, 2] (was [1, 1.25]); roof text atlas 64 px (was 40).
- Evidence: `artifacts/perf/d11-kiosk-2026-12-14/map/`.
- Follow-up 2 (final: names on their own roof, no callouts, 2026-12-14; replaces the growth pass and a short-lived callout design, `roofLabelGrow.ts` and `roofCallouts.ts` are deleted): every name is drawn inside its own roof polygon and never over another block's roof. All roofs of the floor (rooms, corridors, equipment) are obstacles (`Obstacle`, `obstaclesFor`; a roof at another height is tested shifted along the screen's up direction, `blockersFor`; cells under another roof are removed from the fit grid, boxes are re-checked with `quadOverlapsPolygon`). Size: as large as fits, `MAX_EM_PX` 28, no size floor (`MIN_EM_PX` 3, about 2 px cap): a name that only fits small at the default view is drawn small and the per-tier re-layout makes it grow with zoom. Name wrapped onto up to 5 lines (word per line included), code dropped before the name shrinks, a name is never replaced by its code. Orientation: horizontal reading preferred; a steep (more than 50 degrees on screen) baseline is used only when its font is at least 1.3x the flat one, and a third grid along the screen horizontal exists when both edge directions are steep. No leader lines or callouts exist in the scene.

## D050 - Destination block pulse (2026-12-15)

User request 2026-12-15: the selected destination room block keeps pulsing in the selection blue for the whole route playback and after arrival, until the route is cleared or another room is selected.

- `WayfindingApp` passes `pulseId` (the route destination while playback is playing, paused or complete, and no other room is selected) and `reducedMotion` to `FloorMap`, then `FloorLayer`. Only the shown floor pulses, so a route that starts on another floor pulses once the destination floor is displayed. The block is drawn selected even if its pop-up was closed.
- `BlockBatch.tsx` writes the pulse into the selected block's own vertex colours (roof and walls) inside the one merged mesh: no extra draw call, no per-frame allocation, and only those two vertex ranges are uploaded (a repaint or hover write forces one whole-buffer upload). The value is `selectionPulse` in `map-render/selectionPulse.ts`: a cosine between the theme's selection colour and a lighter tint of it (`PULSE_TINT` .09 toward white in linear light, about #5573A0 on the default navy, white roof name contrast about 4.9:1), 1.4 s per cycle, updated at about 30 Hz by an interval that also keeps the on-demand scene redrawing after arrival (this costs continuous rendering while a destination is shown). Reduced motion and forced colours: no pulse, the plain selection colour.
- Checked in the dev server at 1080p (G-24, same floor): the roof colour moves between #0B356F and about #5573A0 during playback and after arrival (screenshots `artifacts/perf/d15-bottom-bar-2026-12-15/pulse-a.png`, `pulse-b.png`), and returns to the room colour after a reset. Tests: `tests/unit/selection-pulse.test.ts`, `tests/integration/destination-pulse.test.tsx`.

## D051 - Start changes wait for Go; an explicit start survives floor changes (2026-12-15)

- A route is computed and played only while `routeArmed` in `WayfindingApp`. Choosing a destination (select, "Go here", keyboard) arms it. Every start change (`changeStart`: Starting point select, room card "Start here", "Use default starting point") stops playback, disarms it and keeps the destination in its select; a "Go" button (`route-go`, Navigate tab) arms it again. A cross-floor route choice dialog therefore opens only after an explicit Go.
- `changeFloor` no longer clears `customStartId`: the start is cleared only by the start controls or Reset. The destination, route and selection are still cleared on a manual floor switch.
- Tests: `tests/integration/start-point-state.test.tsx`.

## D059 - CMS uploads are compressed in the browser; media caching stays on hashed immutable URLs (2026-12-21)

User request 2026-12-21: when an image is uploaded in the CMS, compress it in the browser with maximum optimisation so images and videos do not make the kiosk page heavy; decide on caching.

- **Where:** `CmsEditor.upload()` calls `compressForUpload` (`apps/web/lib/media-compress/`) before the existing `/api/admin/content/upload` POST. The encoders are dynamic imports, so they load on the first upload only: nothing is added to the kiosk bundle and the CMS first load grows by 3.3 KB of glue (route-bundle stats: `/` 660,642 -> 660,742 B, `/cms` 530,794 -> 534,103 B uncompressed first-load JS; the AVIF worker and the 772 KB mediabunny chunk are not in either).
- **Images (field `image` and `poster`), first version, superseded by the amendment at the end of D059:** decode with `createImageBitmap(file, { imageOrientation: 'from-image' })` (EXIF orientation baked in), downscale with high-quality smoothing, never upscale, then AVIF in a Web Worker (`@jsquash/avif`, single-thread build, WASM served as a hashed static asset) with the Compression app settings (`AVIF_OPTIONS` in `constants.ts`, same as `scripts/integration/map-raster.mjs`, speed 6) and a binary search of quality 30..80 for the highest quality within the byte budget. If even quality 30 is over budget the quality-30 result is kept (a floor beats an unbounded size; it is flagged internally, the file still uploads).
  - Cap 1600 px longest side for images: the widest displayed size is the room card hero, `POPUP.cardW` 320 x `fitZoom` max 2.4 = 768 CSS px wide (hero 196 x 2.4 = 470 px tall); 2 x 768 = 1536, rounded to 1600 for a 2x-density panel. The detail panel image is `max-height: 240px`. Posters: 1280 px (the sign-language dialog is at most 760 CSS px wide and the video it fronts is at most 1280 px wide).
  - Budgets: 120 KB images, 80 KB posters (`IMAGE_BYTE_BUDGET`, `POSTER_BYTE_BUDGET`). One file holds every constant.
  - Fallbacks, in order: AVIF worker -> WebP (`OffscreenCanvas.convertToBlob` / `canvas.toBlob`, same quality search, 45..90; a browser that silently returns PNG counts as "no WebP") -> the original file. The original is also uploaded when the result is not strictly smaller. The CMS line says which happened and why.
- **Videos (sign language), first version, superseded by D158:** `mediabunny` (WebCodecs): fit in 1280x720 (720x1280 portrait), at most 30 fps, about 1.2 Mbps video, 64 kbps audio. MP4/H.264 when the browser can encode it, else WebM VP9/VP8; audio AAC (MP4) or Opus, dropped with a logged and displayed note when no encoder exists. No WebCodecs, an unsupported codec, a failed re-encode, or a result that is not smaller means the original is uploaded (still bound by the 20 MB server cap, which is unchanged).
- **Server:** `image/avif` -> `.avif` is allowed; the signature check requires a leading ISO BMFF `ftyp` box (size within the file and at most 4 KB) whose major or compatible brands include `avif` or `avis`. Same-origin, size, hash-name, nosniff and admin checks are unchanged.
- **Caching (decision):** uploaded media is served from content-hashed names (`/api/media/<sha256>.<ext>`) with `Cache-Control: public, max-age=31536000, immutable`, so the browser HTTP cache is already correct and a changed file is a new URL. Kept as is. No service worker: the hashed immutable URLs and the HTTP cache already give the repeat-visit benefit, and a service worker adds update and invalidation risk on an unattended kiosk. Markup: card and detail images use `decoding="async"` (the hero is immediately visible, so it is not lazy); the in-panel image under the description is `loading="lazy"`; the in-page sign-language video uses `preload="none"` when it has a poster (otherwise `metadata`) and the dialog player keeps `preload="metadata"` (its loading indicator waits for `loadeddata`), so opening a card never downloads a full video.
- **Not changed, reported:** files under `apps/web/public` that are not content-hashed (`/academy-logo.webp`, `/transition/*.webp`, `/sign/**`) are served by Next with `public, max-age=0` (revalidated on each load). `/maps/**` is `max-age=86400` and immutable with `?v=`. These are outside this task.
- Tests: `tests/unit/media-compress.test.ts` (size math, quality search, fallback, keep-original, status text), `tests/unit/media-upload.test.ts` (AVIF allowlist and signature), `tests/integration/cms-editor.test.tsx` (upload flow).

### D059 amendment (2026-12-21): SSIM-gated rendition at the kiosk's slot size

Images use NexTapCodex's quality model; the long-side caps and byte budgets of the first version are replaced.**

- **Why:** the first version (binary search of AVIF quality 30..80 to a 120 KB / 80 KB budget, longest side 1600 / 1280, 4:2:2) stored ~118 KB per photo. The user asked for ~30 KB on average with the highest quality, using the approach of their other project (NexTapCodex release/staging 0268f0a, `workers/phase1-foundation/src/browser-media/`).
- **Ported (header comments name the source file):** `ssim.ts` (`structuralSimilarity`: luma, 8x8 blocks), `quality-search.ts` (`searchQuality` grid walk, `searchRescueQuality`, `estimateCapLevel`), `avif-worker.ts` (the stages: SSIM-gated search, rescue, last resort; decode of each candidate with the browser's own decoder for the comparison), `image.ts` (WebP with the same gate). New in WayFinder: `refineLowest` (bisects the 4 untested levels between grid steps: 2 more encodes, ~10 % smaller files), `fitSlot`, the `selectRendition` fallback ladder, the poster slot.
- **Rule:** the stored file is the smallest AVIF whose SSIM against the resized original is >= `SSIM_FLOOR` and whose size is <= the slot cap. Ladder (`selectRendition`): AVIF under cap -> WebP (same floor, same cap) -> AVIF under the larger rescue cap (levels 0..90 reusing the files already encoded; if still below the floor, the best level is re-encoded once at speed 5) -> last resort (quality 30,25,..,0 until it fits, any SSIM) -> (no AVIF at all) WebP last resort -> the original. The original is also kept when the result is not strictly smaller. A result below the floor is flagged in the status note ("below the quality floor ... to fit N KB").
- **Constants (`constants.ts`):** `SSIM_FLOOR` **0.96** (NexTap: 0.95; measured on NexTap's 14 photo samples at this slot, mean stored file 24 KB at 0.95, 30 KB at 0.96, 38 KB at 0.97, so 0.96 spends the 30 KB target on quality); AVIF `{ speed 6 (rescue re-encode 5), subsample 1 = 4:2:0, tune 2 = SSIM, enableSharpYUV, qualityAlpha -1, bitDepth 8 }` (jsquash 2.1.1: subsample 0/1/2/3 = 4:0:0/4:2:0/4:2:2/4:4:4, verified from the `av1C` box of real encodes; v1 used 4:2:2); grid 20..80 step 5 starting at 50, refinement on.
- **Slot size (no crop, no upscale):** `IMAGE_SLOT` 1152 x 705 box, long side <= 1152, cap 48 KiB, rescue cap 72 KiB; `POSTER_SLOT` 960 x 540, cap 36 KiB, rescue 52 KiB. The picture is scaled to just cover the box (the hero uses `object-fit: cover`, the detail panel `contain`, so the file is never cropped) and bounded by the long side (a portrait photo is shown as a landscape slice). Measured boxes (Chromium, density 1): floating card hero 320x196 x fitZoom = 320x196 at 1920x1080, 640x392 at 4K, 768x470 at the 2.4 maximum; low-reach dock hero 663x359 at 1920x1080, 904x221 at 1080x1920, 1344x756 at 3840x2160; sign-language player 712x400. 1152 = 1.5 x the 768 maximum floating hero (1.74x the 1080p dock hero; 1.17x short of the 4K dock hero). No `devicePixelRatio` logic exists anywhere in `apps/web`, so CSS px = device px is assumed. The 4:2:2 -> 4:2:0 and 1600 -> 1152 changes are the main saving.
- **Measured (headless Chromium 1:1 harness on the real `compressImage`, 20 images: NexTap's 14 photo samples + 3 large noisy/EXIF test images + 3 generated; v1 numbers from the previous implementation on the same files):** mean 97.6 KB -> 32.6 KB (median 114 -> 32 KB); the 14 NexTap samples 102.8 -> 30.1 KB (SSIM vs resized original 0.99 -> 0.961, every typical photo >= 0.96); worst cases are synthetic per-pixel noise (3 files, 66-70 KB, SSIM 0.89, flagged degraded; v1 stored 118 KB for them). Encode time is similar to v1 (one photo 5-11 s in this slow sandbox, up to 18-23 s for noise/fine detail; 6-10 encodes). The SSIM gate decodes each candidate in the worker, so a photo costs ~2x the encodes of v1.
- **Not done:** NexTap's blurred preview (`blur-preview.ts`): the content contract has no field for it (docs/DATA_CONTRACTS.md), and the data contract is unchanged. Video (`video.ts`) untouched.
- Tests: `tests/unit/media-compress.test.ts` (constants, `fitSlot`, fallback ladder, SSIM), `tests/unit/media-compress-search.test.ts` (grid search, refinement, rescue, last resort with fake encoder tables).

## D060 - The CMS is one Content studio with a sticky bar and three tabs (2026-12-21)

User request 2026-12-21: tidy the CMS page order so it is easy to use (the kiosk settings sat above the content header, two identical Save draft / Publish pairs, uploads far from their URL fields).

- **One sticky global bar** (`CmsEditor.tsx`): title, floor select (GF and 01 only, `isCmsFloorId` still governs), status and error line, an "Unsaved changes" marker, the Navigation editor link and the content Save draft / Publish. Tabs under it: **Rooms**, **Floor colours**, **Kiosk settings** (`CmsTabs.tsx`: `role=tablist/tab/tabpanel`, `aria-selected`, roving `tabindex`, Arrow/Home/End keys). The active tab is `?tab=rooms|colours|kiosk` (default rooms, `floorId` kept); the server page reads it, the client writes it with `history.replaceState`.
- **All panels stay mounted** and are hidden with the `hidden` attribute, so a tab switch loses neither unsaved edits, nor upload status, nor the kiosk draft. The content dirty flag is a snapshot compare of `{ contents, colorGroups }` with the last loaded or saved snapshot (so editing a value back to the original clears it). The kiosk panel reports its own unsaved state (draft differs from the last saved draft) to the tab strip.
- **Rooms tab:** room list (sticky, scrolls on its own) + editor in the order Text (description, placeholder, sticker label with "Use source name" beside it, roof name controls), Colour (assign category, block colour, precedence note, "Manage colour categories" link) and Media (Image: upload + URL + alt together; Sign-language video: upload + URL + poster upload + poster URL + caption JSON + transcript together; upload note last) + the sticky preview column. **Floor colours tab:** the category list and "New category" (same state and handlers, so the content Save/Publish still carries them). **Kiosk settings tab:** `KioskSettingsPanel` then `LowReachRoomsEditor`; its buttons are "Save kiosk settings" / "Publish kiosk settings" with a note that kiosk settings apply to all floors and publish separately; the low reach heading is "Stepping categories".
- **Bilingual labels:** every label, heading and button is "English / عربي" with the English first and unchanged (`Bi` in `CmsFields.tsx` keeps the Arabic in its own `lang="ar"` run). Status and error messages stay English.
- **Not changed:** save/publish/upload handlers, API routes, stores, revision logic, the media-compress modules, the kiosk app, the map and data. No control was removed (checked by a control inventory of the old and new page).
- Small behaviour fix: the kiosk "Save kiosk settings" button is also enabled when the draft differs from the last saved draft, so a draft that was changed back to the published values can be saved over the stored draft.
- Tests: `tests/integration/cms-tabs.test.tsx` (new); `cms-editor.test.tsx` and `tests/e2e/low-reach.spec.ts` updated for the tabs (`/cms?tab=kiosk`) and the " / Arabic" suffixes.

## D061 - Lists offer destinations only, block names are written one way, floor and room are chosen in one place per UI (2026-12-21)

User request 2026-12-21: (1) the side panel and Low reach each get ONE place that chooses the floor and the block (the floor switch inside the main map stays); (2) corridors, stairs, lobbies, storage, IT and service rooms are not offered in lists; (3) the writing on the blocks is unified ("Stairs" not "STAIRS", "VIP" not "Vip").

- (Floor selector and side panel replaced on the kiosk by D162.)
- **Floor selector.** Side panel, Browse tab: `BrowseFloors.tsx`, segmented buttons (bilingual floor name over the floor id, `aria-pressed`, real buttons, so Tab and Enter/Space work) above search, category filter and the list. It calls the same `changeFloor` as the map's `FloorSwitch`; one `floorId` state, so both always agree. `FloorSwitch` is untouched. Low reach: the `lr-floors` group (`lr-floor-<id>` test ids kept) moved from `MapPane` to the top of `RoomsPane`'s filter column, so floor and room are chosen in the Rooms section; `MapPane` keeps the pad and the stepper. Every control is still inside the strip (D036), 72 px targets. The filter column now scrolls on its own when it is taller than the strip. `changeFloor` is unchanged (clears destination, selection and route, D051 keeps an explicit start).
- **Hide rules.** `lib/listing-visibility.ts`: one `HIDE_RULES` table (id, description, whole-word case-insensitive pattern on `name.en`), `isListedDestination(room)`, `listedRooms`, `withSelectedRoom`. Hidden: corridors (incl. SERVICE CORRIDOR), stairs (Stair, Stairs, STAIR nn), lobbies (Lobby, Elevator Lobby), storage/store, IT room, archives, pantry, valve room, garbage chute, copy room, electrical/Elect room, kitchen/kitchenette (amendment below). Listed on purpose: Main Entrance (default start), HVAC Cabinet, Control Room, AV Control Room, Services, Service, Service Room, toilets, offices, labs, public places, changing rooms. Result: GF 54 -> 30, 01 54 -> 31, 02 25 -> 13 listed rooms (59 of 133 hidden); Navigate start and destination selects offer 75 options (default + 30 + 31 + 13).
- **Amendment 2026-12-21:** Kitchen (G-20) and Kitchenette (S-25) are hidden too, at the user's request (one new `kitchen` rule, pattern `kitchen(ette)?`). Counts before the amendment were GF 31, 01 31, 02 14 (57 hidden) and 77 select options. Both blocks stay on the map and a tap still opens their cards; map, data, content and routing are untouched. Tests: `listing-visibility.test.ts` (rule cases, G-20 and S-25 hidden, new totals), `listing-and-floors.test.tsx` and `low-reach.test.tsx` (counts; the include-override test now uses G-19 Service), e2e `wayfinding.qa.spec.ts` and `low-reach.spec.ts` updated, not run.
- **Where applied** (`WayfindingApp.tsx`): Browse list, search results, category options and count (`listedFloorRooms`); Navigate start and destination selects (`withSelectedRoom(allRooms, current value)`: a start or destination chosen by tapping a hidden block still shows in its select); `KeyboardNav` rooms; Low reach Rooms list, its count and stepping (`steppable` is filtered from the listed result). **Not touched:** the map (every block, roof name and tap-to-open-card), `public` in data, routing, graph, transition choice dialog, the CMS pages. The CMS curation list (`LowReachRoomsEditor`) still shows every public room: an "include" override on a hidden room now has no effect (the stepper walks listed rooms only); left as is because the settings store validates override ids against that list.
- **Display names.** `lib/display-name.ts` `displayName(name, language)` / `roomName(room, language)`: English Title Case; acronyms from `ACRONYMS` always as written (VIP, IT, AV, HVAC, WC, IoT, VR, XR, AI, 3D, ATM, UPS, CCTV); small words (and, of, the, for, in, on, to, with) lower case except first; room codes (G-05) and numbers kept; Stair/STAIR nn -> "Stairs n" (no leading zero); hyphenated words capitalised per part; Arabic unchanged. Data files are not rewritten (the pipeline regenerates them). A sticker label or roof text typed in the CMS is shown as typed (`roomLabelText`). Used by: roof labels (`labelModel`), Browse and Low reach rows, room card title and alternate name, `RoomBlockPreview`, `DestinationDetails` drawing label, sign-language dialog, card speech text, selects, start label of the transition dialog, destination alt text, live-status and Low reach announcements, keyboard matches. Search already ignores case. Route instruction text does not embed room names (generic wording), so nothing to change there.
- Tests: `tests/unit/listing-visibility.test.ts`, `tests/unit/display-name.test.ts`, `tests/integration/listing-and-floors.test.tsx`; assertions that encoded the old behaviour (counts 54/25, LIBRARY, ELEVATOR LOBBY, flows starting at lobby/stairs/storage through selects, the `storage` keyboard search) updated; e2e helper `tests/e2e/helpers/tap-room.ts` reaches hidden rooms by tapping their block.

## D062 - Room photographs are static, content-hashed files under /media/rooms (2026-12-21)
- The photographs are real pictures supplied by the user, so they do not break the "never invent photographs" gate; their provenance is recorded in `content/B03/photo-sources.json`. Originals stay outside the repository (identified by SHA-256 and Drive file id); only the compressed AVIF is committed.
- Photos are produced by the CMS compression pipeline, so a CMS upload of the same picture gives the same quality rule (SSIM >= 0.96 at the 1152x705 slot). They are committed as static files (`/media/rooms/<code>.<hash10>.avif`) and referenced from `RoomContent.image`; the validator accepts any safe local path, so no contract change. A CMS edit can still replace `image` with an `/api/media/<hash>.avif` upload.
- Caching: the name carries a prefix of the file hash, so a new photo is a new URL; `next.config.mjs` serves `/media/rooms/:path*` with `public, max-age=31536000, immutable` (the rest of `apps/web/public` keeps Next's default `max-age=0`).
- `imageAlt` is the factual "Photo of the <room name>" / "صورة <Arabic room name>" taken from the room's data name; no claim about equipment or accessibility is made. Three approved pictures (F-36, F-51, F-54) show a single device (a bench power supply, a laptop, a braille display) rather than the room; their alt text says only "Photo of the ..." and the user may want to swap them for room views.

## D063 - The floor-change notice owns the whole tap that ends it (2026-12-21)

User report (real kiosk): GF start, Bionics and Rehabilitation Lab (F-11, 01), Go here, escalator; after the floor change the card of the Library (F-31, the block beside the escalator landing) opened instead of Bionics and the route carried on.

- **Cause (not a lost destination).** `destinationId` and the route were never touched. The tap that ended the "Going to <floor>" notice (D049) reached the map: `FloorChangeNotice.onPointerDown` ended the notice at once and the closing notice had `pointer-events: none` (kiosk.css `.floor-notice.is-closing`), so the browser delivered that tap's click to the map canvas under the finger; react-three-fiber fires a click on the block under it when an earlier pointer-down on that floor's block mesh is still in `initialHits` (the visitor's own tap on Bionics); `BlockBatch` `onClick` -> `FloorMap onSelect` -> `selectRoom(Library)`; the selected card wins over the destination card (`popupRoom = selected ?? followRoom`). Which block opened depended only on where the finger was; at the escalator landing the camera centres the route, so it was the Library.
- **Fix.** The notice still ends at pointer-down (route continues, fade starts), but now stays the target of that tap until its click arrives (`is-held` keeps `pointer-events: auto`; `onClick` is swallowed; a finger held past the fade keeps it mounted; `FLOOR_NOTICE_CLICK_GRACE_MS` bounds a tap that sends no click). Only the tap that ends the notice is held; a press during the fade, the 4 s timer and keys behave as before. No change to selection, destination, floor-change (D051) or routing code.
- **Not a regression of 2026-12-21:** the notice dates from D049; the same repro gives the Library card at 7fe3031.
- Tests: `tests/integration/transition-keeps-destination.test.tsx` (GF to F-11 by escalator and lift, F-55, 01 to GF; wait, quick tap, long press; the notice's click hold). Related, not changed: `TransitionChoiceDialog` closes on backdrop `onMouseDown` (tap outside = cancel), which can send the rest of that tap to the map in the same way (logged in KNOWN_ISSUES).

## D064 - Shops, points, ads, offers, closures and venue settings live in one venue file (2026-12-22)

Phase 0 of `specs/004-mall-kiosk-features/spec-plan.md` (P8). The shape is in docs/DATA_CONTRACTS.md "Venue file".

- **One file, one draft, one Publish**, beside the existing room content and kiosk settings files, which are unchanged.
- **Closures sit next to draft and published, not inside them.** They must take effect at once and must not send out, or make stale, a colleague's half-finished shop. So they have no draft and are outside the revision.
- **One file per section** (`lib/venue/*.ts`, `components/admin/venue/tabs/*.tsx`), so the features can be built side by side. All tabs are registered already; `ready: false` hides those not built.
- **Problems are collected, not thrown**, and carry their section and record, so the CMS can mark the tab and the field.
- **The studio bar follows the open tab**: on a venue tab its Save draft / Publish belong to the venue file. One pair of buttons at a time (D060).
- **Media must be uploaded files**, never another site: a screen has to work without the internet.

## D065 - The address decides whether a page is a screen, and a screen updates itself while nobody uses it (2026-12-22)

Sections 4.1 and 4.3 of `specs/004-mall-kiosk-features/spec-plan.md`.

- **Screen:** `/?screen=<id>`, or `/` on localhost (the current `kiosk.cmd` setup). Everything else is a visitor page, always including `/q/...` and `/r`. A visitor page never resets by itself. The host name is read in the browser (`usePageRole()`), because behind a proxy the server can see `localhost` for every visitor.
- **Consequence:** a big screen that opens the map by an IP address or a host name must add `?screen=<id>`, or it no longer resets by itself.
- **Reset returns to what a fresh load shows** (`homeFloorId`: the floor of the screen's point, then `WAYFINDING_FLOOR_ID`, then GF) and removes `?floor=` from the address, keeping `screen`. Otherwise the next refresh would bring back the last visitor's floor.
- **Updates:** a screen asks `GET /api/venue` 5 s after it starts and then every 5 minutes. New code: full reload. Floors, room content or kiosk settings: `router.refresh()`. Only the venue file: the data in the answer is used, no refresh. It waits until no choice of a visitor is on screen and 20 s have passed since the last touch. A failed or odd answer changes nothing.
- **Last seen is kept in memory.** Every running screen reports again within 5 minutes of a server restart, and the CMS says since when the server has been listening.

## D066 - Wrong sign-ins wait, the account is never locked; stale store locks clear themselves (2026-12-22)

- **Sign-in** (`lib/admin-auth.ts`, used by `proxy.ts` and `/cms`): 5 wrong attempts in 15 minutes are answered at once, then each waits 0.5 s, 1 s, 2 s, up to 10 s. Counted for the whole server, because an address can be faked and a building can share one. A right password does not clear the count. While 20 wrong attempts wait, no password is looked at (429), so guessing in parallel gains nothing: about 2 guesses a second at most. The cost: during such a flood staff see 429 too, until it stops.
- **Password length:** 5 characters still work so existing installs are not locked out; the CMS warns under 12. With `WAYFINDING_PUBLIC_SERVER=1` 12 are required.
- **Locks** (`lib/atomic-file.ts`): the lock file holds a token and a time. One older than 30 s (or from the future, after a clock change) is taken over, by one waiter at a time. Holders finish within milliseconds. A holder removes only its own lock.

## D067 - Similar places: a real match or none (2026-12-22)

T804, plan section 11 rule 7. Code: `similarCandidates()` in `lib/similar-places.ts`. Rules: `docs/mall/closures.md`.

- **Type first, then category, but not every category is a kind.** "Other" mixes the skylight, recording rooms and the Chairman's office, so a closed phone shop in it led there. Now it leads nowhere and the message stands alone.
- **Rooms drawn as service, office or circulation are never offered**: they are staff rooms and private offices, yet lists show some of them (HVAC cabinet, control room, D061), and a coffee shop in "service" would have led to one. The lists themselves are unchanged.
- **No finer categories**: that would change the data format and every filter for this one message. (D163 adds a staff-edited visitor list; similar places still go by type and `Room.category`.)

## D070 - A point without a block is linked to the nearest corridor, and only the points of a route join its graph (2026-12-22)

Feature 2 of `specs/004-mall-kiosk-features/spec-plan.md` (T201 to T203).

- **Link** (`packages/routing/src/attach-point.ts`, `apps/web/lib/point-linking.ts`): a straight line to the nearest corridor edge that keeps 1 drawing unit from every wall, in the full and in the rounded walls (D058), inside the walkable areas, on all floors. The edge itself must pass too. Door edges are never cut, nor the lift connector that lift routes remove by id. Only paths joined to a lift, an escalator or the default start count: the GF drawing holds 26 path pieces that lead nowhere.
- **Room-to-room routes cannot change:** points are not added to the floor graph. `lib/point-graph.ts` attaches only the points that one route starts or ends at, to a copy; a route between two rooms gets the graph object it always had. Cutting edges for everybody would have added "Continue straight" lines to existing directions. The page and the route worker call the same function; a job carries the points with their links.
- **No claims:** new nodes and edges are `candidate`, a link's accessibility is `unknown`, so "Verified accessible routes only" finds no route to a point.
- Tests: `tests/unit/attach-point.test.ts`, `tests/unit/point-graph.test.ts`.

## D071 - The server works out links on Publish and checks them again whenever it sends the venue (2026-12-22)

`apps/web/lib/venue-points.ts`. A draft point has no trusted link; Publish computes it and refuses an active point without one. Paths can be redrawn in `/admin` later, so `GET /api/venue` and the page check every point against the paths published now: a point is linked again, or left out until staff move it. The venue file is not rewritten for that. The Points tab runs the same check in the browser and names the points visitors do not see.

## D072 - A point is a place like a room (2026-12-22)

`apps/web/lib/places.ts` gives a point the shape of a room (no polygon, its floor's name in place of a code), so selects, search, keyboard, Low reach, card and speech need no second path. Its name shows exactly as typed. A point with a type (ATM, exit, desk...) or with neither a QR sticker nor a screen is listed and has a marker; a bare QR or screen point is only a place to start from. A typed search in the directory now covers all floors and names the floor beside each result; the untyped list stays on the floor shown. A screen starts, and starts again after a reset, at the point that carries its `screenId`.

## D080 - A screen left alone starts over after 20 s; replaces the 90 s timer of D049 (2026-12-22)

Feature 1 of `specs/004-mall-kiosk-features/spec-plan.md` (T101 to T103, T108).

- **One rule set** (`lib/idle-controller.ts`): a pure state machine on one timeout, run by `components/idle/ScreenIdle.tsx` on a screen only. The wait is the venue's `idleSeconds`, times 3 with "More time". It always runs, also with nothing to reset, because ads follow it.
- **Counted from** the last input, or from the arrival of a route. A playing route and the floor-change notice hold it.
- **A sign-language video and the spoken room card hold it too**, and the count starts when they end. Not in the plan: at 20 s (it was 90) a visitor would be cut off in the middle of a video they started. A hold ends after 3 minutes, so a voice that never reports its end cannot keep a screen busy.
- **Mouse moves under 4 px are not a person**: a resting mouse jitters, and browsers send a move of zero when the page changes under the pointer, which would end the ads at once.
- **Two resets.** `startOver()` (idle) puts back everything, language included, and takes no focus. `resetKiosk()` (the button) keeps language, mode and options as before. KeyboardNav and QuickActions are remounted by the idle reset.
- A screen also **starts** in `defaultLanguage`, so a reset and a fresh load agree.

## D081 - Ads: a loop that never goes blank, files kept on the screen, a wake that keeps its whole gesture (2026-12-22)

T104 to T107.

- **Loop** (`lib/ad-loop.ts`, no DOM): the next ad is drawn out of sight before the current one ends. A file that fails, or is not ready in 15 s, is skipped while the current ad stays. If all others fail they are tried again after 30 s. With nothing to show the clean page shows. At most three files are held, each released once.
- **Files** (`lib/ad-cache.ts`): Cache Storage, fetched one at a time at low priority after the first map frame. A lost network changes nothing for ads already fetched. Files of removed ads are deleted.
- **Whole picture, black bars** (`object-fit: contain`): an advertiser's text is never cropped.
- **Waking.** `ScreenIdle` tells the layer what ended it, in the update that closes it. React renders between two listeners of one native event, so a layer that listened for the touch itself was already gone, and the tap reached the map (found in Chrome, not visible in jsdom). An empty sheet stays until the click or key-up arrives, 10 s at most.
- **Nothing runs behind the ads:** the canvas uses `frameloop: 'never'` and the idle queue pauses, 2 s after the ads cover the page so the start view is finished first. One frame is drawn on waking.

## D082 - Ad picture slot 1920 x 1080, ad video stays at 720p (2026-12-22)

T412. At most 200 KB (320 KB when the quality floor needs it), same search as D059. Portrait 1080 x 1920 is kept whole. A 4K screen enlarges both. A video whose re-encode is not smaller is stored as uploaded (D059), so a very small 1080p file can stay 1080p.

## D083 - Media is streamed and answers `Range` (2026-12-22)

T413. Safari plays no video without `206`. `/api/media/[name]` reads 64 KB at a time as the client takes them and closes the file when the client leaves. One range per request; several are answered with the whole file, as the standard allows. A name is never reused, so it is its own `ETag`.

## D090 - A shop's logo has its own small slot: whole, transparent, 192 px (2026-12-22)

T404 of `specs/004-mall-kiosk-features/spec-plan.md`. Code: `lib/media-compress/logo.ts`, `components/PlaceLogo.tsx`.

- **Slot:** 192 px square, twice the largest size on screen. The logo is fitted whole, never cropped or enlarged, and its transparency is kept.
- **Lossless first.** A lossless WebP is taken when it fits the cap. Otherwise AVIF 4:4:4 at the highest quality that fits. Cap and qualities were changed by D150: 5000 bytes, 85 down to 20. The photo search (smallest file over a similarity limit) is not used: on flat art it ended near quality 16, with ragged edges that the average score hid.
- **Similarity is measured on white and on black, on blocks with detail only**, because an empty background would hide damage to the mark.
- **A big flat original is always replaced**, also when its file is small: the screen pays for its pixels in memory.
- Lists load a logo only when its row is near the screen; closed lists load none.
- **Not on roofs.** The plan allows that only if it costs nothing on the kiosk, which cannot be measured here.

## D091 - Shops are applied to the floor data once, so no reader knows about them (2026-12-22)

T401 to T403. Code: `lib/apply-places.ts`.

- `applyPlaces()` turns a block with a shop record into an ordinary room (name, category, aliases, text, photo) before the lists, search, roofs, card, speech and route steps read it. A new reader gets shops for free, and none can forget them.
- **Nothing of the previous occupant is left**: an empty field stays empty; the old aliases, sticker label and availability go; the route note is renamed, or replaced by a plain one when it cannot be told without the old name. The drawing's name and category stay in `Room.place.drawing` for the CMS and the block height.
- **A name shows exactly as typed**: no title case, no hiding rules. One language is enough; it then shows in both.
- **Same input, same object.** Results are remembered by the bundle and the floor's shops, a floor without shops returns its own object, and the route graph is never copied. The map's and the router's caches keep working: map ready takes the same time with 0 and with 54 shops.
- The CMS edits every floor, 02 included; each floor except GF has its own content file (`<store>.01`, `<store>.02`).

## D092 - One function says whether a room may be a destination (2026-12-22)

T405. Code: `lib/destination-block.ts`.

- `destinationBlock(room)` answers `coming-soon`, `vacant`, `unavailable` or null. The destination select, the card (also in Low reach), the keyboard search and `goToRoom` all ask it. Links into the app must ask it too.
- **Blocked rooms stay findable**: they are listed with a mark, the card says why, and the button is disabled. An empty block leaves the lists, has no name on its roof and does nothing when tapped.
- **A blocked room can be a start**: a visitor may be standing at its door. This changes the older note in DEPLOYMENT.md.
- Consequence: G-28 Clinic, marked unavailable since the drawing data was made, is no longer a destination.

## D093 - Quick buttons: route every candidate the way "Go here" does (2026-12-22)

T501 to T504. Code: `lib/nearest-place.ts`, `lib/quick-places.ts`, `components/quick/`. How to use: `docs/mall/quick-buttons.md`.

- **Each candidate is routed on the real route's graph and options** instead of one combined search: floor 02 uses another graph and stricter checks, and there are only a few candidates per type. The answer cannot disagree with the route then drawn, and its result is already cached.
- **A press is "Go here"**: it calls the same function, so lift choice, captions, voice and reset behave the same.
- **When nothing is reachable** the press still goes to one candidate, so the route panel gives its honest reason.
- **Hidden while a route plays** (on phones: while one is open), so the row never competes with the route.
- **Low reach**: beside the section buttons, so every section has them.
- **Demo places are a command, not data**: `npm run demo:seed` and `demo:remove` (`scripts/demo/`). This is the one exception to "never invent positions" in AGENTS.md, asked for by the product owner, for demo records only, each named DEMO.

## D094 - One landing per lift and escalator, and one place that builds a journey's graphs (2026-12-22)

T808 to T811. Code: `split_vertical_landings.py`, `lib/multi-floor-navigation.ts`, `lib/journey.ts`. How it works: `docs/mall/closures.md`.

- **Each lift links only its own landings**, so a route leaves by the lift it entered and one lift can close alone. The hand-written lift pairs and the "unverified connector" exception are gone: every new link to a corridor passes the strict wall check.
- **An escalator is one-way** (`transitionDirection`, joined by the floors' `level`), taken from the landing, never from "the right side goes up". That lane rule stays only for landings without a direction.
- **The visitor chooses "lift" or "escalator", not which one**: the router takes the one with the shorter walk. The choice, the worker's messages and the scanned address (`v=`) hold the type.
- **All routing asks `journeyOf()`**: page, idle preparation, worker, quick buttons, similar places, CMS. None can forget a closure or a point.

## D095 - Closures close edges at the end, and apply at once (2026-12-22)

T801 to T805, T807. Code: `packages/routing/src/apply-closures.ts`, `lib/closure-status.ts`, `components/venue/VenueProvider.tsx`.

- **An area, not a list of paths**: it still holds after paths are renamed or cut by a point. It is applied last, after floors and points are joined, and closes the joined lift link itself. Marking one landing would drop the pair.
- **No revision in the caches**: other closures give another graph object, and every kept result belongs to its graph object.
- **Maintenance is blamed only when it is the cause**: each way is compared with the same journey without closures.
- **A running route is never changed silently**: it keeps the closures it was drawn with until the visitor accepts the new one.
- **Closures reach every page within a minute, everything else waits** for an idle screen as before (D065). A visitor's phone takes closures only.
- The smoothed line keeps out of closed areas too; otherwise it could cut a corner through one.

## D096 - The CMS says what a closure cuts off before it is made (2026-12-22)

T806. Code: `lib/closure-impact.ts`, `lib/closure-targets.ts`, `components/admin/venue/closures/`.

- Worked out in the browser on the published paths, from every published screen and QR sticker and from the Main Entrance, which every screen without a position uses.
- A strong warning does not forbid: staff may have to close the hall a screen stands in. The button then says "Close anyway".
- The same check of what can close runs on the server, so a stale CMS page cannot store a closure that does nothing.
- No confirmation step: closing is undone by one press on Reopen.

## D100 - A scanned address carries ids only, and is checked against what is published (2026-12-22)

T304, T305. Code: `lib/route-link.ts`, `lib/phone-entry.ts`, `components/AppPage.tsx`.

- `/r` holds the whole route, `/q/<pointId>` one point. Nothing is kept on the server, and the phone calculates the route with the screen's own code.
- Both are pages. A bad id is dropped with a notice. "You are here" is said only for a published sticker point that is still the start.
- A lift or escalator that no longer exists, or is not usable, brings the route-choice dialog back instead of a silent other way.
- `/q` uses the phone's first choice of Arabic or English; `/r` uses the language of the screen.

## D101 - A phone layout is a visitor page in a small window; its steps move by hand (2026-12-22)

T302, T303, T308 to T310. Code: `components/phone/`, `components/FlatMap.tsx`.

- The role still comes from the address alone (D065). Size only decides the layout of a visitor page. All phone CSS needs `[data-phone]`.
- The phone counts its own steps. Taking the step from the playback skipped one of two turns that are close together.
- A phone says nothing aloud unless its button is pressed.
- The unfinished destination is kept only on the phone, for 2 hours.

## D102 - QR codes are made on our machine and printed only from published data (2026-12-22)

T306, T307, T421, T422. Code: `lib/qr.ts`, `lib/print-code.ts`, `app/cms/print/page.tsx`.

- New package: `qrcode-generator` 2.0.4 (MIT, no dependencies), approved by the product owner. Only `lib/qr.ts` imports it.
- Error correction M on a screen (fewer squares, read from farther), Q in print (survives damage).
- The print page checks again on the server, so an old address cannot print a blocked code.

## D110 - Offers follow the venue's day by the server's clock, worked out on the page (2026-12-22)

T901, T902. Code: `lib/live-offers.ts`, `components/venue/useVenueDay.ts`. How it works: `docs/mall/offers.md`.

- **The page decides what is live, not the server**: a screen that is offline at midnight still ends an offer, and the answer of `/api/venue` (and its ETag) does not change at midnight.
- **The clock is the server's**: the page brings it, and the `Date` header of every answer corrects it, a 304 included. The page keeps only the difference to the device's clock.
- **One function per question**: `offerPhase` (days) and `offerBlock` (why not) serve visitors, marks and CMS, so the CMS cannot say "shows" when it does not.
- **A switched-off shop's offers never leave the server.** Offers that are coming do: the page needs them to start on time, so a future offer is not a secret after Publish.
- The switch stays in `roomTags` (D064), off is stored as no entry.

## D111 - An offer is "Go here" with a picture (2026-12-22)

T903 to T905. Code: `components/offers/`, `components/admin/venue/tabs/OffersTab.tsx`.

- A touch calls `goToRoom`, so closures, the lift choice, voice, reset and counting need nothing of their own.
- One list component for the directory, Low reach, the phone and the CMS preview: staff see exactly what visitors see.
- The mark carries the section's own name, so NAID's marks say "Events" when the section does.
- Order is changed within Now, Coming or Ended: visitors only ever see one group.
- The building's default room tags moved to `lib/venue/default-room-tags.json`, so the demo command can add its switches without losing them.

## D112 - An offers button in the bottom row of a big screen (2026-12-22)

Asked for by the product owner: the directory is closed at first, so nobody saw that there are offers. Code: `components/quick/QuickPlaces.tsx`.

- It opens the directory on the offers tab instead of a second list, and moves the keyboard focus there.
- It stands before Toilets, has the mall's own name for the section, and is there only while an offer is live, also when no quick place is published.
- Low reach and the phone already show their way to the offers next to the quick buttons, so they get no second one.

## D120 - Usage is counted by hour, never by person (2026-12-22)

- Counts per UTC hour, type, item and source in month files (docs/mall/analytics.md). Numbers D120 to D129 are kept for this feature so parallel mall branches do not clash.
- One limit for everybody, none per address: phones on one Wi-Fi share it, and no address is read.
- Writes are synchronous, once a minute and on shutdown, so no lock is needed inside the one server process.

## D121 - Reports read the hours in the venue's time zone (2026-12-22)

- Stored in UTC and converted only in the report, so daylight saving or a corrected zone does not spoil old numbers.

## D122 - What one visit and one route are (2026-12-22)

- A screen counts a visit on the first input after it opened or was reset; a phone at most once in 2 hours.
- A route counts once per chosen destination: replay, a new start or another lift is not a second count.
- A quick button counts once per press, by type; the route it draws is counted as a route too.

## D130 - Logos on roofs: laid out with the name, one texture per floor (2026-12-22)

Asked for by the product owner. How it works and the numbers: `docs/mall/roof-logos.md`.

- **One layout for name and logo**, not a logo put into what the name leaves over: the name is made as large as fits, so little is left. Blocks without a logo keep exactly the layout they had.
- **Flat on the roof** like the names, not a sign that turns to the visitor: a standing sign covers the block behind it.
- **A plate behind every logo**: replaced by D152, which shows the logo alone.
- **The switch and a place's own logo live in `roomTags`** (D064). On is stored as no entry, so logos already uploaded appear without work.
- Pictures are drawn into one canvas in the browser. The server does nothing new and no package was added.

## D140 - The map stands on a 3D floor made from the drawing, not on the drawing (2026-12-22)

- Asked for by Sara with a picture of another mall map. Built from the building outline and the voids; nothing is copied from that map. How: docs/mall/map-ground.md.
- One unlit mesh per floor with a colour per corner: one draw call, as the drawing plane was, and no texture. The data is in the map's code, so the floor never arrives after the blocks. "Map ready" now means that the shown floor is in a frame.
- Walls between rooms are not drawn. Areas behind walls without a block get a darker tone, so that no closed room looks like a way through.
- The garden is decoration, on GF only, and left out of phones (trees), high contrast and forced colours. No street map, cars or shop icons: the kiosk works without internet, and those were not taken as part of the request.
- Replaces the ink plane, `floorTextures.ts` and `ink-invert.ts` (D027, D030, D031 mention them). The drawing files, their raster and every admin map stay.

## D150 - A stored logo is under 5 KB: clean the soft edges, then take the highest quality that fits (2026-12-22)

Asked for by the product owner. Code: `lib/media-compress/clean-edges.ts`, `logo.ts`. Replaces the 12 KB and 20 KB caps of D090.

- **Why logos were large:** a canvas stores colours multiplied by their transparency. Read back, the soft edge pixels of a one-colour logo differ slightly from each other. Nobody sees it, but AVIF paid about half the file for it.
- **The fix:** an edge pixel takes its neighbour's colour when that moves no visible colour by more than 2 of 255 levels; otherwise it keeps its own. Transparency is never changed. Similarity is still measured against the logo before cleaning.
- **One cap, 5000 bytes, for every logo**, photo-like ones included: those lose quality instead of growing.
- Measured at 192 px, best AVIF under the cap, before and after: one-colour script mark quality 40 to 85 (similarity 0.992 to 0.999), small text 75 to 85, several colours 3.0 to 2.4 KB. Photo-like and half-transparent logos are unchanged at quality 80.
- The size stays 192 px (D130). Photos, posters and ads are not touched.
- No logo of a real brand is kept in this public repository: tests draw their own.

## D151 - The card's voice pauses and continues from the same word (2026-12-22)

Asked for by the product owner: Stop forgot the place and Play began again. Code: `components/room-popup/cardSpeech.ts`, `RoomPopupCard.tsx`.

- The button is Pause, then Continue. The highlighted word stays marked and speech goes on from the start of that word.
- **Continue is a new utterance from that word**, not `speechSynthesis.resume()`, which is unreliable on Android and with network voices.
- A pause belongs to its text: another room, another language, closing or a route ends it. Muting keeps it. After a pause, a language switch stays silent until Play is pressed. A paused card does not keep a screen from resetting.
- Rewind shows a circular arrow instead of "previous track", the same way round in Arabic. It still goes one sentence back.
- Route playback already paused and continued in place; it is now covered by tests. Stop in Low reach still ends the route's playback, beside its own Pause.

## D152 - Logos stand alone, and on the card like a profile picture (2026-12-22)

Asked for by the product owner. Replaces the plate of D130 and the white box of D091. How it looks: `docs/mall/roof-logos.md`.

- An outline of the logo's own shape, only where it would vanish on its roof. Without it a white logo on a pale roof is invisible.
- The outline is part of the texture, so a floor still has one texture and one draw call. The same logo on two roof colours can take two places in it. A selected block's outline is drawn by the shader.
- The card of a shop with a logo has a header like a social media profile: a 68 px circle on the photo's edge, the name (16 px) and place beside it. It stands outside the part that scrolls. The first tries, a bare logo with a shadow and an 88 px circle with a shadow, were rejected.
- The circle is white, and #17212B for a logo that vanishes on white. No contour in it: around a coloured logo it looked like dirt.
- Everything in the header uses the tokens in `room-popup.css :root`; `a11y-css-tokens.test.ts` fails on a raw size, weight or colour in `place-logo.css`. The header and the text below it share one edge on each side.
- Arabic and English have the same size, weight and line height. The font stays the device's own (D017).

## D153 - Pause and Continue on the route bar (2026-12-22)

(On the main screen the button now stands in the route card and says Done at the end: D164.)

Agreed with the product owner: the only Pause of a route was in the side panel, which is closed when a visitor taps a block and then Go here.

- The button stands beside Follow view and does what the panel's button does. Low reach and phones keep their own controls.
- It says Pause, Continue, or Play after Stop. Its width is the same for all three, so the slider does not move. At the end of the route it is disabled.
- During the floor-change notice, Enter and Space belong to this button; any other key still ends the notice.
- The Arabic name of the pause button now starts with the words on it, for voice control.

## D154 - Directions follow the walked line, never ahead of the arrow (2026-12-22)

User report: "it says right where it should be left, and turn where one should go on". Replaces points (1) and (2) of D026 on turns and timing.
- Cause 1: the 01 graph has fragments of 0.2 to 1 unit where corridor edges meet, in random directions. The step list added up their angles past 180 degrees, so sides flipped, false turns appeared and real ones vanished. The graph and the drawn line are correct and unchanged.
- Cause 2: a step was announced by its reading time ahead of the arrow. On a route of about 5 s that is often one turn too early, in both languages. The Arabic wording was not at fault.
- Turns (`cornersOf`, `turnsOf` in `apps/web/lib/route-steps.ts`): the line is simplified at 15 units; bends of one sign that are close add up; under 30 degrees is nothing, under 45 is slight. A sideways step narrower than a corridor (74 units, the smallest median free width of the three floors) is not announced. Neither is a walk out to a junction and straight back. The turn into the room's door is said once, as "destination on the left/right".
- Timing (`planSteps`): a step comes up only after the arrow has passed the one before, and by its own point at the latest. The arrival comes only at the end. The voice follows the same rule, may trail its corner by 0.4 s, and the arrival cue may wait up to 2.5 s for the cue before it.
- A turn that has been taken does not stay up: "Continue straight." is shown until the next step is due. A caption keeps its 0.9 s minimum.
- `packages/routing` instructions, route search and graph data are unchanged. Tests: `tests/unit/route-steps-geometry.test.ts` measures the line on its own, on every floor and across floors, in both languages.

## D155 - A pause lets the destination card finish opening (2026-12-22)

Pausing a route while the destination card is opening in Follow view lets the card finish opening (about 1 s); a card that has not begun stays the small label. It stays open on Continue; dragging the route bar gives it back to the arrow. Test: `tests/unit/room-popup-paused.test.ts`.

## D156 - The voice finishes what it says, and says the floor change (2026-12-22)

User report: the voice is cut, above all at a floor change; the floor notice should be spoken as it is written; Arabic is silent on a PC with Chrome.
- Cause of the cut: closing the room card's voice stopped all speech, also when the card was silent, and a floor change closes it. Also, each cue cancelled the cue before it, and speech lengths are only estimates.
- The route has its own voice (`apps/web/lib/route-voice.ts`). A card stops only its own speech. Stop, reset, mute, language, a drag of the route bar and a new route silence the route explicitly.
- A cue waits for the one before it: the arrow holds where the next cue starts, 4 s at most. No hold when muted, without a voice, or with reduced motion.
- The floor notice is spoken after the current cue: its title and its hint, from the same text keys as the screen. The notice stays until the sentence ends (4 to 12 s). A tap or key ends both at once.
- No installed voice for the language: nothing is spoken and nothing is held; the card's voice buttons are off, and the Accessibility panel says "No Arabic voice is installed on this device." A voice installed later is picked up.
- Tests: `tests/integration/route-voice-app.test.tsx`, `tests/unit/audio-voices.test.ts`. One assertion in `tests/unit/audio.test.ts` changed: a language without a voice is no longer sent to another language's voice.

## D157 - Several pictures and videos on a card (2026-12-22)

- A room or a shop holds up to 8 pictures and videos in order (`media`, `packages/map-engine/src/media.ts`). The first is the cover. One picture alone is still stored the old way, so old files and exports keep working.
- They are shown in the card itself: swipe or arrows, and a tap opens the large view, which grows out of the card. A tap outside closes it.
- "More" opens the long description in the same place; the card does not jump to another corner.

## D158 - Videos keep their quality and get the smallest file that allows it (2026-12-22, amends D059)

- Replaces the fixed 720p, 1.2 Mbps setting, which looked soft on busy scenes. The CMS tries bitrates on short samples of each video and takes the lowest one whose pictures match the source (SSIM mean at least 0.985, worst 5% at least 0.98).
- Size: at most 1920x1080 and 60 frames per second, never enlarged; sign language 1280x720. Two files: H.264, which plays everywhere, and an AV1 or VP9 copy for browsers that can play it (`sources`).
- The original is kept when it already plays everywhere at a modest bitrate, or when a new file would not be 15% smaller.
- The server accepts 60 MB for one video (20 MB for a picture). The encoding runs in the editor's browser and can be cancelled.

## D159 - Fewer buttons on the room card (2026-12-22)

- One main button, "Go there". Under it one row of four icons with their names: Listen, Sign language, Start again, Start from there. Before, seven buttons of similar weight competed. "There" and not "here": the visitor is not at the place yet.
- The text is still highlighted word by word while it is read. Opening the sign-language video pauses the voice; closing it does not start the voice again.

## D160 - The CMS does not lose what was typed (2026-12-22)

- Leaving the studio with unsaved work (floor change, Navigation editor) asks: Save draft, Discard or Stay. Closing the tab shows the browser's own question.
- Editing several rooms writes nothing until "Apply to N rooms", and that can be undone. A field the rooms do not share says "Different in each room" instead of showing the first room's value.
- A value typed but not applied counts as unsaved. It stays when the selection changes or bulk mode is left, and it holds back Save draft and Publish until Apply or Cancel.

## D161 - Arrival, phone route and small fixes (2026-12-22)

- The last step says "You have arrived at {name}." on the screen and in the voice. The note about an unverified approach stays, under it. A partial route never says "arrived".
- Phone: the route header stays in view, a floor change names both floors ("Now: X, next: Y"), and the quick buttons go to two rows on narrow phones.
- After a reset, focus goes to the search only when the reset was pressed by keyboard or a screen reader.

## D162 - The main screen: map first, search on top (2026-12-22, replaces the side panel and the floor selector of D061)

Chosen by the product owner from drawings (main screen 1A, search panel C). Code: `components/search/`, `components/language/`; layout and tokens in `search.css`.

- The map fills the screen: it is drawn behind the bars and the directions panel, and its view (default, route, follow) is framed in the free part between them. At the top a search field with "All places"; at the bottom one row: Low reach and Accessibility, quick places, floor buttons. The side panel and its tab are gone.
- **Language:** both names, English and العربية, always visible opposite the logo, on every screen. One component, `LanguageSwitch`.
- **Search panel:** the floor choice is a dropdown in the field, beside the close button. Categories are one row that slides and never wraps; a category's own sub-categories get a second row when it has some. Places stand three across (two or one on narrow screens) under floor headings, the visitor's floor first.
- **The dropdown filters the list only.** The buttons at the bottom change the map. The panel opens on "All floors", so nobody misses a place because it is on another floor.
- **Small picture of the place:** photo, else logo, else the piece of the floor drawing with the room dark, else a dot. Nothing is invented for a place without a photo.
- "Reset route / start" shows only when there is something to reset.
- **After "Go there"** the written directions open at the side by themselves, from 1024 px wide. Closed by the visitor, they stay closed for that route. The route card replaced this (D164).
- Escape, the close button and a tap on the map close the panel, and the keyboard goes back to the field.
- Categories still come from `Room.category` through `lib/place-categories.ts`. The names and groups that staff can edit come next; that will reverse "No finer categories" in D067.

## D163 - Staff edit the visitor's categories (2026-12-23, changes "No finer categories" of D067 for the lists)

Asked for by the product owner (categories and sub-categories in the search; drawing cms4-06). Code: `lib/venue/categories.ts`, `lib/place-categories.ts`, the Categories tab of the CMS.

- **A separate list, not `Room.category`.** The drawing's category still drives colours, heights, stepping and similar places. The list only decides what visitors see and search in the place panel and the Low reach choices.
- **A section of the venue file**, so it has the same draft, revision, Publish and problems as shops and offers. Publishing from the tab also publishes the other unpublished venue changes, and the tab says which.
- **Nothing saved, nothing changes.** The CMS starts from the list visitors see now; the first change saves the whole list. Deleting every category brings the automatic list back.
- **After that the list is staff's.** A new shop or point stands in no category until staff add it; search still finds it, and the tab says how many there are.
- **Search by name** takes the staff names and still the built-in words, so no word that found a place before stops finding it.
- **No icons** (the drawing had an icon choice): the visitor panel shows none. **Order** by dragging the handle or with the arrow keys on it (`components/admin/useReorder.ts`, meant for pictures and videos too).
- The tab is the first one with its own language switch and its own Publish and Save for later; the studio bar shows no second pair there. The other tabs keep their look.

## D164 - On the way: one card at the bottom (2026-12-23, replaces the route bar of D153 and the directions beside the map of D162)

Chosen by the product owner from a drawing (route screen 2A). Main kiosk screen only; Low reach and phones keep their own route screens. Code: `components/route-card/`.

- **One card** holds what were the caption strip, the route bar and the directions panel. Its top edge is the progress line: the same slider as before (drag, keys, floor marks, right to left), with a touch area of 56 px. The thumb shows on touch, focus and hover.
- It shows the arrow, "To {place} · Step n of m", the current step large, "Then:", and three buttons: **Pause / Continue / Play** (one width, D153), **Whole map** (replaces Follow view; the choice still holds until the kiosk resets) and **End**. Step texts and arrival wording are those of D154 and D161.
- **All steps** opens upwards in the same card: the list with the current step, the notes and the distance. The partial-route and detour lines are on the card without opening anything.
- **On arrival:** Done (same as End), Play again, Whole map. With reduced motion there is no Play again and no Whole map: the route is already whole.
- **One height for every step:** all steps lie unseen on top of each other in the card. Enlarged text moves the buttons to their own row; the large step text stops growing at 76 design px, and on narrow screens at a share of the width, so the card stays on the screen.
- **The screen belongs to the route:** the search field, quick places and the header's Reset are gone; End replaces Reset. Floor buttons and zoom show in Whole map only. To change start or destination: End, then the search field ("Start: … Change").
- **End** clears the route and returns to the default view. A starting point the visitor chose stays, as with "Clear route".
- **Removed:** the Stop and Reset playback buttons (drag to the start, Play again or End instead), the second mute button of the panel (the header has one) and the docked panel.
- The card's room is measured and left free below the map (`--route-room`), so the route is framed above it.

Changed after the first review:

- The progress line runs the full width of the card and follows its rounded corners. The thumb stays inside the card at both ends. The keyboard ring is on the thumb, not on the 56 px touch area.
- Place, current step and "Then:" stand together as one group beside the arrow. "Step n of m" never breaks; a long place name ends in "...".
- All steps: every row has its number and they share one left edge.
- Enlarged text makes the card tighter (smaller arrow, buttons one touch target high with the icon beside the word). On a wide but short screen the card takes the whole width.
- **The step sentence is never cut and never scrolls** (the hidden last line of the partial route holds the word "not"). A sentence over 44 characters is drawn at three quarters of the step size, at every text setting (`longStep` in `RouteCaptions.tsx`, `--rc-long`).
- A note under a step is never larger than the "Then:" line, and on narrow screens with enlarged text the three buttons stay in one row, so the card stays under the header.
- **A whole room card or none above the route card.** Where name, place, More and the action row do not fit, only the small label shows, and it cannot be pressed; where not even the label fits, it goes too.
- **All steps stays under the header.** The list gets the height that is free and scrolls inside it. Where that is less than about three rows, it takes the step's place (the current row is highlighted); the toggle, the buttons and the partial-route lines stay. Opening it does not move the map.
- With enlarged text, and in Arabic, the last line of the step leaves a quarter of its own size above the buttons, so the dots under Arabic letters stay clear of them.
- On the main screen an open room card lies in front of the search bar.
- The room card stays clear of the Low reach and Accessibility buttons, and the destination label stays under the header and above the route card.
- High contrast: chosen and hovered buttons are drawn in the accent colour with white text, at least 7:1.
- **On arrival the destination's room card has no "Go there"** (decided by the product owner): the route card's Play again replaces it. Also at the end of a partial route and with reduced motion. It comes back when the route is no longer complete, and after End or Done. Keyboard focus moves to the card's next button. Low reach and phones are not changed by this.

## D165 - Accessibility is one question with seven cards (2026-12-23, replaces the panel layout of D042)

- The panel is "What would help you?": Done, the language switch, a row with text size, voice and directions as text, seven cards (wheelchair, pale colours, mix up colours, bright light, can hardly see, hard to hear, simpler) and "More options" with every other setting. Cards use existing modes only.
- Several cards can be on. Pale colours plus bright light is the dark mode; "can hardly see" wins the colours over both. Turning a card off undoes only what it set; a change made by hand stays (`a11y/cards-model.ts`).
- Lift rule: with the wheelchair card on, a route between floors takes the lift without asking (`liftOnly` in `lib/journey.ts`, so the page, nearest place and similar places agree). A closed or unmapped lift is said; the escalator is never used instead. Low reach alone does not turn the rule on. On a phone the card is only the lift rule. No wheelchair-accessibility claim is made; the partial-route note stays. Closing Low reach takes the card off: see D175.
- A chosen or hovered card is the dark blue (`--sel`), flat, smaller when pressed.

## D166 - The staff pages: a side menu and three numbered steps, starting with Shops and Rooms (2026-12-23)

The product owner approved drawings of the Content studio. This is the first part: the frame, Shops and Rooms; Offers, Ads and Closures followed (below). The other pages keep their old content inside the new frame.

- The top tab row is a light menu at the side; below 1200 px it opens from a "Menu" button. Old `/cms?tab=` addresses work. The interface language (English or Arabic) is switched in the header and remembered on that browser; content fields stay English and Arabic side by side.
- Shops and Rooms are three steps: choose, change, check and publish. A later step is only a heading until it is reached. "Publish" and "Save for later" appear once there is something to do. Secondary settings are one line each, one open at a time. The preview is the visitor's own card, inert; while "Name and colour on the map" is open a room shows its block instead.
- What "publish" sends is unchanged: a room's Publish sends the floor's room content; a shop's Publish sends the whole venue draft, and the page names other sections that would go with it.
- Pictures and videos are ordered by dragging a tile or with the arrow keys (`useReorder.ts`); the order is the visitor card's order and the first is the cover. The Earlier and Later buttons are gone.
- Several rooms at once: only the settings switched on change, after one "Change N rooms" button (it replaces one Apply per field), with Undo. Switching a setting off forgets what was typed for it.
- A shop may have its own sign-language video (`places[].signLanguageVideo`, uploads only). A room's video describes the room and is still never shown for a shop. Data without the field loads as before.
- A shop's or room's categories are shown in its page and changed on the Categories page, which publishes with the venue draft.
- Hover on the step pages and the menu is a light tint on pointer devices only, so it never looks chosen (as D168). The leave question uses the studio's one interface language.
- Map colours is three steps: choose a floor's colour (or add one); change its name and colour, choose its rooms, or delete it (refused while a room has it); check a flat plan of the floor, drawn from the rooms' own outlines, and publish. Publishing sends the floor's room content, as before, and "You changed" says when room texts would go with it.
- Kiosk is two steps. The four switches are on the page; the Low reach panel size (slider and number) and the rooms for Next and Previous are one line each. The closed rooms line names the Ground floor's kinds of rooms and how many rooms are set one by one. Its Publish stays separate from room content.
- Settings is two steps with one line per setting. The ad switches stay on the page, and the short-password warning is shown in full without opening anything. Its Publish sends the whole venue draft (shops, points, offers, ads and settings), and the page says so.

Categories (D166): the same three steps in the shared frame (it had its own). Order by mouse, finger or arrow keys, in both reading directions; groups and places as before. Step 3 shows the visitor's own category row (`search/CategoryList.tsx`), inert, with the chosen category's group buttons and first three places. The drawing's icon choice is not built: a category has no icon and visitors see none.

Points (D166): choose (floor, type filter; points visitors cannot reach are listed first, from every floor; the others under their floor), place and describe on the drawing, then check and publish. The "cannot be reached" warning stays in the list, beside the form and in step 3, and publishing is still refused. The QR code appears in step 3 only while "Has a QR sticker" is on. Deleting and the screen name are one line each.

**Offers.** Three steps. The list is grouped under Now, Coming and Ended; an offer whose shop is gone or may not show offers stays in the list with the reason. "Add an offer" asks for the shop first, so no offer exists without one. Details, order and delete are one line each. The preview shows the card in the interface language only. A publish that also sends other pages' changes says so (`venue/VenueFinish.tsx`).

**Ads.** Two steps. Grouped Playing and Not playing; order by dragging a handle or with the arrow keys, inside a group, with `useReorder` (the same as the other ordered lists). Pressing an ad opens its name, seconds, stop or play, delete and a video's picture for phones. The two ad switches are one line, "Where ads show". "Play all" runs the playing ads once in the preview. The Up and Down buttons are gone.

**Closures.** Choose (lift, escalator, part of a corridor; "Closed now" with Reopen, a new day and Show on the drawing), mark it and give the reason and last day, then see what could not be reached and press "Close it now". No Publish: it works at once, as before. Nothing is preselected, and the close button appears only once something is chosen. The overdue notice on every page follows the interface language on step pages.

**Home** (`?tab=home`, and `/cms` with no `tab`) is the first page and the first menu item. It shows the usual next actions, then "Needs you" (overdue closures; offers that do not show or end within seven days; rooms without text, per floor; a short password) and "Not published yet" (venue draft, room content and colour groups of every floor, kiosk settings). Only facts the studio has: the other floors and the kiosk settings are read from their admin routes, and nothing claims "all done" until that read succeeded. A line opens its page, and for shops, offers, ads and rooms of the open floor the item. It has no Save or Publish of its own and shows no dates of change (none are stored).

**Reports** uses the same frame without steps, one language at a time, with the same figures, ranges, Refresh and CSV download. A period with nothing counted shows the totals and one sentence instead of empty tables. There was no print option before and none was added.

## D167 - Low reach shows one view at a time (2026-12-23, replaces the three section buttons of D036)

- The strip shows one of: find a place, the place's card, the way, move the map, offers. Each has its own way back; there are no Rooms / Map / Route sections.
- The bottom row stays in place: Full screen, Accessibility, Start over, sound, Move the map, floors. The Low reach button reads Full screen while the mode is on.
- Find has the same categories, sub-categories, quick places and pictures as the main search, and keeps the "Verified accessible routes only" filter.
- Lift or escalator is chosen on the place's card, in Low reach and on the main screen: the card changes to the question and back. Lift comes first. Low reach alone asks; the wheelchair card goes by lift without asking (D165).
- The way is the main screen's route card. When no route can be made, it gives the reason.
- On an upright screen the step, its buttons and the lift or escalator choice stand at the bottom, within reach; the list of steps fills the space above.
- In Low reach "Whole map" puts the view back once; it does not become Follow the route.

## D168 - Quick places follow the floor on screen and ask before leaving it (2026-12-23)

- A quick button goes to the place of its type on the floor shown, by the shortest walk from the start. The route still starts at the kiosk.
- When that floor has none to reach, the bar becomes a question: one button (go to the nearest) when the nearest to the visitor and to the shown floor are the same place, else two, and a close button. Nothing is drawn until a choice.
- A quick press made while a chosen floor is still loading waits for that floor and then acts on it, unless the visitor does something else first.
- Exits are never asked about: the press goes to the nearest one from the start, as before.
- The phone page has no quick buttons, so nothing changes there.
- Also: the place card shows no scroll bar (a fade while text continues), More opens as speech starts and the highlight never moves backwards; the accessibility panel has one Reset in its header, a universal-access icon, and the wheelchair icon is Low reach's; the route card's button reads Whole map or Follow the route without a pressed state; hover never looks like the chosen state.

## D169 - A real preview before Publish (2026-12-23)

- Step 3 of the step pages has "Preview" beside "Save for later". It first saves every unsaved draft (room content, venue, kiosk settings) and opens only if that worked.
- `/cms/preview` (same sign-in as `/cms`, not indexed) draws the visitor app itself, not a copy, from the drafts: room content and colour groups of all floors, the venue draft as Publish would prepare it, the draft kiosk settings. Closures are immediate, so they are the real ones.
- Drafts are answered only by `/api/admin/preview` and `/api/admin/preview/navigation/<floor>` (`no-store`, sign-in checked by `proxy.ts` and again in the route). Published addresses are unchanged. A draft that cannot be read shows a sentence, never the published map.
- The preview counts nothing, plays no idle ads, never starts over, and does not read or write the visitor's accessibility settings, saved route or closed phone ad.
- The dialog (`components/admin/preview/VisitorPreview.tsx`) shows it in a same-origin frame at 1080x1920, 1920x1080 or 390x844, scaled to fit. Map paths that are not saved yet (graph and floor data) are handed to the frame with `postMessage` and shaped on the server like published ones; nothing is written.

## D170 - Map paths editor in the studio frame: jobs and three steps beside the map (2026-12-23)

- `/admin` keeps its route and uses the studio's menu, header, one interface language and steps. Step 1 chooses the floor and one of five jobs (move, join, fix, walking area, lift or escalator); pressing a point or path starts "Move a path". Step 2 shows only that job's controls. Step 3 gives the check in plain words, a trial walk, then Publish and Save for later once something changed. Saved drafts, layers, exact numbers and expert tools are closed groups. No function was removed.
- Ctrl+S saves for later only. Publishing is only the Publish button.
- Leaving a floor or the page with unsaved work asks first (`leave-guard.tsx`). A saved draft no longer counts as unsaved.
- A typed position applies on Enter or on leaving the field.
- The "Move" tool was removed: it behaved exactly as "Select".
- Server requests, stored data, geometry logic and safety checks are unchanged. 
- Step 3 has the visitor preview (D169). It shows the paths as the check rebuilds them, with the floor data Publish would send; a change that was not checked is checked first. Nothing is saved by it.

## D171 - Phone search: categories first (2026-12-23)

- Search takes the whole screen under the header: field with the floor choice and close, the accessible-routes box, the visitor categories as buttons two across (one across with enlarged text) and "All places".
- A category or "All places" opens its places of every floor, the visitor's floor first, with Back; sub-categories as on the big screen. Typing searches everything; clearing returns to where the visitor was.
- The keyboard no longer opens by itself: opening puts the focus on a hidden heading.
- The floor buttons that stood in the search also moved the map. The floor choice now only filters the list; the map's floor switch, seen once search is closed, moves the map.
- The floor choice, sub-categories and place rows are the big screen's parts; the big screen and Low reach are unchanged.
- The accessible-routes box affects routes only, as before; it does not filter the lists.

## D172 - Labs have three built-in groups (2026-12-23, approved by the owner)

- While staff have published no category list of their own (D163), Labs has three groups: Rehabilitation, Computers and electronics, Engineering. Their rooms are in `apps/web/lib/place-category-groups.ts`; `Room.category` and the map data do not change. F-25 and F-32, and any lab added later, show under All only.
- A published staff list replaces them completely. The CMS Categories page starts from the built-in list with the groups, so the first staff edit keeps them.

## D173 - The visitor can turn the map (2026-12-23)

- Turning is about the vertical axis only (the tilt is fixed), all the way round, about the middle of the free part of the map.
- A two-finger twist turns after 9 degrees, so a pinch does not; dragging with the right button turns; one "Turn the map" button (45 degrees a press) is the one-finger and keyboard way. Reset brings back the default direction. No compass. The flat fallback map does not turn and has no button.
- Roof names that would read upside down are turned by 180 degrees, with an 8 degree margin; roof logos also turn by quarter turns. Vertices are rewritten only when a label changes; draw calls are unchanged (`map-render/mapTurn.ts`).
- Low reach's turn buttons lose the 60 degree limit: its reason was upside-down names.
- The "Turn the map" button refits: while the whole building is in view (no own zoom or pan, no route or chosen room) the eased step also sets the zoom and centre of the default view seen from the new direction (same free area and margin, `homeView` in `map-render/mapTurn.ts`). It fills the free part, so on a tall screen the building grows when turned upright (user, 2026-12-24). A twist or right-button drag never zooms, and a press after one still refits (`onlyTurned`: up to 10% of finger wobble). Otherwise the button only turns. Floor changes and +/- go on from what is on screen; Reset gives the default view. Low reach's turn buttons only turn.
- A press that travelled more than 10 px is a drag and chooses nothing.

## D174 - Narrow screens: one quick bar, pairs behind one button (2026-12-24, the user's choice)

Kiosk page at 800 px wide or less; not Low reach, `/r` or the route screen.
- One white bar. A quick kind with two published types (toilets men/women, security/information; `QUICK_KINDS`) is one button whose two choices open above it. Up to 4 buttons in one row, 5-6 in rows of 3, 7-8 in rows of 4. The data allows 6, so there is no "More".
- Above the bar: the floor switch upright at the inline start (G, 1, 2; G lowest), Accessibility alone at the inline end. Low reach does not exist on a screen in the hand (600 px wide or less, or a phone on its side): it brings a big screen's top within reach (the user, 2026-12-24). The wheelchair card stays and means "always by lift"; zoom without a pinch is "Map zoom" in the panel. From 601 to 800 px the button is not shown, but the wheelchair card starts Low reach.
- Zoom, turn and reset are not shown; the keyboard still reaches them. The reset button alone shows above Accessibility once the visitor has moved, zoomed or turned the map.
- The route screen follows the same places: the card alone at the bottom with its buttons in one row, the floors (Whole map) and Accessibility above it; both step aside while the list of steps is open. The "Going to ... Floor" message is smaller there, and the header's reset button is its icon with the name kept for screen readers.

## D175 - The wheelchair choice and Low reach end together; the phone's wheelchair button (2026-12-24, the user's choice)

- Kiosk: the wheelchair card turns Low reach on; closing Low reach (its "Full screen" button or the switch in the panel) also takes the card off. A card that is on always means "always by lift", without the lift or escalator question. This replaces the earlier rule that the lift rule stayed after Low reach was closed. Low reach alone still never sets the lift rule.
- A screen in the hand (D174, and the phone page `/r`): a wheelchair button is always on the map, above Accessibility. One tap turns the same card on, another off, and a short sentence says so.

## D176 - Narrow kiosk page: the place card is a bottom sheet (2026-12-24, the user's choice)

Kiosk page at 600 px wide or less; not Low reach, `/r` or the route screen. Wider screens are unchanged.
- The card stands at the bottom, full width: picture, name, one floor line with "More", then Go there, Listen and Start from there in one row (they wrap with large text). The description and route notes show under More, and a closed card still says "Route note available"; the card then grows up to the search bar and scrolls. Listen opens More as before.
- The quick bar is hidden while it is open; floors, wheelchair button, Accessibility and reset stand above it, and step aside when it is too tall.
- A picked place does not pull the map off the whole-building view; the name pill marks its block, and the map is framed above the card.

## D177 - A phone on its side: one screen, the card at the side (2026-12-24, the user's choice)

Kiosk page wider than 600 px, at most 500 px high, with a finger (`(max-height: 500px) and (pointer: coarse)`); not Low reach or `/r`.
- The page is exactly one screen high. Header and search bar are compact. The narrow screen's controls (D174) stand in one line along the map's bottom: floors G/1/2, the quick bar, then wheelchair above Accessibility.
- The place card is D176's sheet standing at the inline end, under the header (320-340 px; half the screen with enlarged text). The quick bar hides; floors and the two buttons stay on the map part.
- The route card is a panel at the same side; "All steps" opens inside it. On the narrowest (720 px or less) the main button's word goes under its icon.
- Every other size is unchanged.

## D178 - A baseline of B03 before the automatic-map work (2026-12-24, plan task U001)

- The starting commit is `80a9abf` (`claude/wonderful-cerf-crhvdn`).
- `scripts/baseline/` records the routes, the failing tests and (not run yet) pictures of each floor. How to run it and what the columns mean: `scripts/baseline/README.md`.
- The output is kept outside the repository, because it describes the client's building.
- The routes are measured by running the app's own loading, search and line-drawing code in Node, not a copy of its rules.

## D179 - Client drawings leave the repository (2026-12-24, plan task U006)

- The B03 PDF files, the source packs, the full extraction, the alignment and the pictures of the sheets are in a private folder outside the repository. What moved, what stays and why: `docs/PRIVATE_DRAWINGS.md`.
- Tools find them through `WAYFINDING_DRAWINGS_DIR` and stop with a clear message without it. The app, the build and `npm test` do not need them.
- `npm run check:drawings` fails when a folder to be delivered holds a drawing. A copy is delivered without git history, because the history is unchanged and still holds them.
- `master.svg` stays: the floor picture for visitors is made from it and the CMS shows it.
- `/admin`, floor 01, "Check the change" after moving a corridor line: without the drawings it shows what Save publishes, not a rebuilt network.
